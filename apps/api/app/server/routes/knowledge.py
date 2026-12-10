"""Routes for /api/knowledge… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.

Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as
`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch
matched the route."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route, qs):
    if route == "/api/knowledge/notes":
        uid = current_user_id()
        rows = store.all("SELECT id, type, title, body, tags, created_at, updated_at"
                         " FROM knowledge_notes WHERE user_id = ? ORDER BY updated_at DESC", (uid,))
        for r in rows:
            try:
                r["tags"] = json.loads(r.pop("tags") or "[]")
            except (TypeError, ValueError):
                r["tags"] = []
            # GET is read-only. Never regenerate Markdown here; otherwise a
            # deleted note's .md source is recreated during F5/load.
            try:
                candidates = _knowledge_note_md_candidates(uid, str(r["id"]))
                r["file_path"] = (os.path.relpath(candidates[0], _knowledge_vault_dir(uid)).replace(os.sep, "/")
                                  if candidates else None)
            except Exception:
                r["file_path"] = None
        return self._json({"ok": True, "notes": rows})

    if route == "/api/knowledge/vault":
        uid = current_user_id()
        root = _knowledge_vault_dir(uid)
        files = []
        for base, _dirs, names in os.walk(root):
            for name in names:
                if name.lower().endswith(".md"):
                    full = os.path.join(base, name)
                    files.append({"path": os.path.relpath(full, root).replace(os.sep, "/"),
                                  "size": os.path.getsize(full), "updated_at": datetime.fromtimestamp(os.path.getmtime(full), LOCAL_TZ).isoformat(timespec="seconds")})
        return self._json({"ok": True, "root": root, "files": sorted(files, key=lambda x: x["path"].lower())})

    if route == "/api/knowledge/graph":
        uid = current_user_id()
        root_note_id = str((qs.get("noteId") or [""])[0] or "").strip() or None
        notes = store.all("SELECT id, type, title, body FROM knowledge_notes WHERE user_id = ?", (uid,))
        requests = store.all("SELECT id, name, method, url FROM requests WHERE user_id = ?", (uid,))
        links = store.all("SELECT id, from_kind, from_id, to_kind, to_id, relation FROM knowledge_links WHERE user_id = ?", (uid,))
        node_map = {}
        nodes = []
        for n in notes:
            key = "note:" + str(n["id"])
            node_map[key] = n
            nodes.append({"id": key, "kind": "note", "type": n["type"], "label": n["title"]})
            for title in re.findall(r"\[\[([^\]|]+)(?:\|[^\]]*)?\]\]", n.get("body") or ""):
                title = title.strip().lower()
                target = next((x for x in notes if x["title"].strip().lower() == title), None)
                if target and target["id"] != n["id"]:
                    links.append({"id": "wiki:%s:%s" % (n["id"], target["id"]), "from_kind": "note", "from_id": n["id"], "to_kind": "note", "to_id": target["id"], "relation": "wiki_link"})
        for r in requests:
            node_map["request:" + str(r["id"])] = r
            nodes.append({"id": "request:" + str(r["id"]), "kind": "request", "type": "request", "label": r["name"] or r["url"] or "Request", "method": r["method"], "url": r["url"]})
        edges = []
        for l in links:
            a, b = "%s:%s" % (l["from_kind"], l["from_id"]), "%s:%s" % (l["to_kind"], l["to_id"])
            if a in node_map and b in node_map:
                is_wiki = l["relation"] == "wiki_link"
                edges.append({"id": l["id"], "source": a, "target": b, "relation": l["relation"],
                             "relType": "WIKI_LINK" if is_wiki else "EXPLICIT_REFERENCE",
                             "strength": 0.8 if is_wiki else 1.0,
                             "relSource": "markdown" if is_wiki else "manual"})
        # A graph scoped to one note is that note plus whatever it's
        # directly connected to — never the rest of the knowledge base.
        # This is the actual root-cause fix for unrelated APIs/notes
        # showing up in a note's own canvas: this endpoint used to hand
        # back every note and every request unconditionally, with
        # nothing here ever consulting which note the caller actually
        # opened the canvas for.
        if root_note_id:
            root_key = "note:" + root_note_id
            if root_key not in node_map:
                return self._json({"ok": True, "nodes": [], "edges": [], "rootId": root_key})
            scoped_edges = [e for e in edges if e["source"] == root_key or e["target"] == root_key]
            keep_ids = {root_key}
            for e in scoped_edges:
                keep_ids.add(e["source"]); keep_ids.add(e["target"])
            return self._json({"ok": True, "nodes": [n for n in nodes if n["id"] in keep_ids],
                               "edges": scoped_edges, "rootId": root_key})
        return self._json({"ok": True, "nodes": nodes, "edges": edges})

    if route == "/api/knowledge/links":
        # Every link the user has, not scoped to one note/request per
        # call — the same flat-list-then-filter-on-the-client shape this
        # app already uses for flows and collections. Fine at the scale
        # a single person's own knowledge base actually reaches; worth
        # revisiting with a from/to-scoped query only if that stops
        # being true.
        uid = current_user_id()
        rows = store.all("SELECT id, from_kind, from_id, to_kind, to_id, relation, created_at"
                         " FROM knowledge_links WHERE user_id = ? ORDER BY created_at", (uid,))
        return self._json({"ok": True, "links": rows})
    return NOT_HANDLED


def post_1(self, route):
    if route == "/api/knowledge/notes":
        data = self._read_json()
        uid = current_user_id()
        if data.get("delete"):
            nid = str(data["delete"])
            owned = store.all("SELECT id FROM knowledge_notes WHERE id = ? AND user_id = ?", (nid, uid))
            if not owned:
                return self._json({"ok": False, "error": "No such note."}, 404)
            with store.transaction():
                # Tombstone first: even if an old .md file is still present,
                # the next sync must not recreate this note.
                store.run("INSERT INTO knowledge_tombstones (user_id, note_id, deleted_at) VALUES (?,?,?) "
                          "ON CONFLICT (user_id, note_id) DO UPDATE SET deleted_at = ?",
                          (uid, nid, now_iso(), now_iso()))
                store.run("DELETE FROM knowledge_notes WHERE id = ? AND user_id = ?", (nid, uid))
                store.run("DELETE FROM knowledge_links WHERE user_id = ? AND "
                          "((from_kind='note' AND from_id=?) OR (to_kind='note' AND to_id=?))",
                          (uid, nid, nid))
            _knowledge_delete_md(uid, nid)
            return self._json({"ok": True, "deletedId": nid})
        is_update = bool(data.get("id"))
        nid = data.get("id") or uuid.uuid4().hex
        if is_update:
            owned = store.all("SELECT id FROM knowledge_notes WHERE id = ? AND user_id = ?", (nid, uid))
            if not owned:
                return self._json({"ok": False, "error": "No such note."}, 404)
        title = (data.get("title") or "").strip()
        if not title:
            return self._json({"ok": False, "error": "A note needs a title."}, 400)
        row = {"id": nid, "user_id": uid, "type": data.get("type") or "document",
              "title": title, "body": data.get("body") or "",
              "tags": json.dumps(data.get("tags") or []), "updated_at": now_iso()}
        if not is_update:
            row["created_at"] = now_iso()
        store.upsert("knowledge_notes", "id", row)
        try:
            _knowledge_write_md(uid, {"id": nid, "type": row["type"], "title": title, "body": row["body"],
                                      "tags": data.get("tags") or []})
        except Exception:
            pass
        return self._json({"ok": True, "id": nid})

    if route == "/api/knowledge/vault":
        data = self._read_json()
        uid = current_user_id()
        if not data.get("sync"):
            return self._json({"ok": False, "error": "Use sync=true to import Markdown."}, 400)
        # Same-process concurrency gate. Repeated clicks while syncing are
        # acknowledged without starting another import/rebuild.
        with _KNOWLEDGE_SYNC_LOCK:
            if uid in _KNOWLEDGE_SYNCING:
                return self._json({"ok": True, "syncing": True, "ignored": True, "imported": 0, "created": 0, "updated": 0, "unchanged": 0})
            _KNOWLEDGE_SYNCING.add(uid)
        try:
            root = _knowledge_vault_dir(uid)
            imported = created = updated = unchanged = skipped_deleted = 0
            existing = {str(r["id"]): r for r in store.all("SELECT id, type, title, body, tags, created_at FROM knowledge_notes WHERE user_id = ?", (uid,))}
            tombstones = {str(r["note_id"]) for r in store.all("SELECT note_id FROM knowledge_tombstones WHERE user_id = ?", (uid,))}
            seen_ids = set()
            for base, _dirs, names in os.walk(root):
                for name in names:
                    if not name.lower().endswith(".md"):
                        continue
                    path = os.path.join(base, name)
                    try:
                        raw = Path(path).read_text(encoding="utf-8")
                    except Exception:
                        continue
                    fm, body = {}, raw
                    if raw.startswith("---\n"):
                        endfm = raw.find("\n---", 4)
                        if endfm >= 0:
                            front = raw[4:endfm]
                            body = raw[endfm+4:].lstrip("\n")
                            for line in front.splitlines():
                                if ":" not in line: continue
                                k,v=line.split(":",1); k=k.strip(); v=v.strip()
                                if k=="tags":
                                    try: fm[k]=json.loads(v.replace("'", '"'))
                                    except Exception: fm[k]=[x.strip().strip('"') for x in v.strip("[]").split(",") if x.strip()]
                                else: fm[k]=v
                    nid = str(fm.get("id") or "").strip()
                    if not nid:
                        # Files written by this app always carry an id. For
                        # external Markdown, derive a stable id from path so
                        # repeated syncs remain idempotent.
                        nid = hashlib.sha256(os.path.relpath(path, root).replace(os.sep, "/").encode("utf-8")).hexdigest()[:32]
                    if nid in tombstones:
                        skipped_deleted += 1
                        continue
                    if nid in seen_ids:
                        continue
                    seen_ids.add(nid)
                    title = str(fm.get("title") or os.path.splitext(name)[0]).strip()
                    ntype = str(fm.get("type") or "document").strip()
                    tags = fm.get("tags") or []
                    if not isinstance(tags,list): tags=[str(tags)]
                    old = existing.get(nid)
                    old_tags = []
                    if old:
                        try: old_tags=json.loads(old.get("tags") or "[]")
                        except Exception: old_tags=[]
                    if old and _knowledge_content_hash(old.get("body"), old.get("title"), old.get("type"), old_tags) == _knowledge_content_hash(body, title, ntype, tags):
                        unchanged += 1
                        imported += 1
                        continue
                    row={"id":nid,"user_id":uid,"type":ntype,"title":title,"body":body,"tags":json.dumps(tags),"updated_at":now_iso()}
                    if old:
                        store.upsert("knowledge_notes","id",row); updated += 1
                    else:
                        row["created_at"]=now_iso(); store.upsert("knowledge_notes","id",row); created += 1
                    # An explicit external reappearance is an intentional
                    # restore only when the tombstone was explicitly cleared;
                    # ordinary sync never clears tombstones.
                    imported += 1
            return self._json({"ok": True, "syncing": False, "imported": imported, "created": created, "updated": updated, "unchanged": unchanged, "skipped_deleted": skipped_deleted})
        finally:
            with _KNOWLEDGE_SYNC_LOCK:
                _KNOWLEDGE_SYNCING.discard(uid)

    if route == "/api/knowledge/links":
        data = self._read_json()
        uid = current_user_id()
        if data.get("delete"):
            store.run("DELETE FROM knowledge_links WHERE id = ? AND user_id = ?", (data["delete"], uid))
            return self._json({"ok": True})
        from_kind, from_id = data.get("fromKind"), data.get("fromId")
        to_kind, to_id = data.get("toKind"), data.get("toId")
        if not (from_kind and from_id and to_kind and to_id):
            return self._json({"ok": False, "error": "A link needs both ends."}, 400)
        lid = uuid.uuid4().hex
        store.upsert("knowledge_links", "id", {
            "id": lid, "user_id": uid, "from_kind": from_kind, "from_id": from_id,
            "to_kind": to_kind, "to_id": to_id,
            "relation": data.get("relation") or "related_to", "created_at": now_iso()})
        return self._json({"ok": True, "id": lid})
    return NOT_HANDLED
