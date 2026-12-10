"""Routes for /api/workspace… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.

Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as
`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch
matched the route."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route, qs=None):
    if route == "/api/workspace":
        started = time.perf_counter()
        body, rev = store.load_workspace_json()      # V114: built and serialised once per workspace state
        elapsed = round((time.perf_counter() - started) * 1000, 2)
        OBSERVABILITY.observe("workspace.load_ms", elapsed)
        head = json.dumps({"ok": True, "rev": rev, "serverMs": elapsed})[:-1].encode("utf-8")
        return self._json(None, raw=head + b', "data": ' + body + b"}")
    if route == "/api/workspace/changes":
        # V113: what changed since the revision a page has — only the differing collections / environments
        # when that revision is still known, the whole workspace otherwise
        try:
            since = int((qs or {}).get("since", [""])[0])
        except (TypeError, ValueError):
            since = None
        out = {"ok": True}
        out.update(_workspace_changes(store, since))
        return self._json(out)
    if route == "/api/workspace/history":
        from app.services.workspace_history import WorkspaceHistory
        return self._json({"ok": True, "items": WorkspaceHistory(store).list(current_user_id())})
    if route == "/api/workspace/rev":
        # V112: a cheap "has anything changed?" for pages in other windows / on other devices
        return self._json({"ok": True, "rev": store.workspace_rev()})
    return NOT_HANDLED


def get_2(self, route, qs):
    if route == "/api/variables":
        scope_id = (qs.get("collection") or [None])[0]
        uid = current_user_id()
        return self._json({"ok": True,
            "global": store.all("SELECT * FROM variables WHERE scope = 'global'"
                                " AND user_id = ? ORDER BY name", (uid,)),
            "collection": store.all("SELECT * FROM variables WHERE scope = 'collection'"
                                    " AND scope_id = ? AND user_id = ? ORDER BY name",
                                    (scope_id, uid))
                          if scope_id else [],
            "merged": variables_for(scope_id)})
    return NOT_HANDLED


def get_3(self, route, qs):
    if route == "/api/versions/diff":
        cid = (qs.get("collection") or [""])[0]
        result = compare_versions(cid, (qs.get("from") or [""])[0],
                                  (qs.get("to") or ["current"])[0])
        if not result:
            return self._json({"ok": False, "error": "Version not found."}, 404)
        result["versions"] = store.all(
            "SELECT id, version, label, created_at FROM collection_versions"
            " WHERE collection_id = ? AND user_id = ? ORDER BY version DESC LIMIT 50",
            (cid, current_user_id()))
        result["fromId"] = (qs.get("from") or [""])[0]
        result["toId"] = (qs.get("to") or ["current"])[0]
        return self._json({"ok": True, **result})

    if route == "/api/versions":
        cid = (qs.get("collection") or [""])[0]
        uid = current_user_id()
        return self._json({"ok": True,
            "versions": store.all("SELECT id, version, label, request_count, created_at"
                                  " FROM collection_versions WHERE collection_id = ?"
                                  " AND user_id = ? ORDER BY version DESC LIMIT 50", (cid, uid)),
            # Versions view: only entries written by "Save version" (the automatic V12+ edit log has its
            # own Changelog tab with structured details).
            "changelog": store.all("SELECT action, target_type, target_name, detail,"
                                   " created_at FROM changelog WHERE collection_id = ?"
                                   " AND version_id IS NOT NULL"
                                   " AND user_id = ? ORDER BY created_at DESC LIMIT 200",
                                   (cid, uid))})
    return NOT_HANDLED


def get_4(self, route, qs):
    if route == "/api/schemas":
        return self._json({"ok": True,
            "schemas": store.all("SELECT * FROM schemas WHERE request_id = ? AND user_id = ?",
                                 ((qs.get("request") or [""])[0], current_user_id()))})
    return NOT_HANDLED


def get_5(self, route, qs):
    if route.startswith("/api/docs/request/"):
        # Matched before /api/docs/ below — the generic handler would treat
        # the word "request" as a collection id and 404.
        rid = route.rsplit("/", 1)[-1]
        content = render_request_docs(rid)
        if content is None:
            return self._json({"ok": False, "error": "No such request."}, 404)
        col = store.all("SELECT collection_id FROM requests WHERE id = ?", (rid,))
        store.run("INSERT INTO docs (id, collection_id, request_id, format, content,"
                  " user_id, generated_at) VALUES (?,?,?,?,?,?,?)",
                  (uuid.uuid4().hex, col[0]["collection_id"] if col else None, rid,
                   "markdown", content, current_user_id(), now_iso()))
        return self._json({"ok": True, "content": content, "format": "markdown"})

    if route.startswith("/api/docs/spec/req/"):
        # Structured spec for ONE request (the per-request docs modal).
        # Matched before /api/docs/spec/ for the same reason the markdown
        # route above must precede /api/docs/.
        rid = route.rsplit("/", 1)[-1]
        spec = build_request_spec(rid, current_user_id())
        if spec is None:
            return self._json({"ok": False, "error": "No such request."}, 404)
        return self._json({"ok": True, "spec": spec})

    if route.startswith("/api/docs/spec/"):
        cid = route.rsplit("/", 1)[-1]
        col = store.load_collection(cid)
        if not col:
            return self._json({"ok": False, "error": "No such collection."}, 404)
        return self._json({"ok": True, "spec": build_docs_spec(col, current_user_id())})

    if route.startswith("/api/docs/"):
        cid = route.rsplit("/", 1)[-1]
        fmt = (qs.get("format") or ["markdown"])[0]
        col = store.load_collection(cid)
        if not col:
            return self._json({"ok": False, "error": "No such collection."}, 404)
        content = render_docs(col, fmt)
        store.run("INSERT INTO docs (id, collection_id, format, content, user_id,"
                  " generated_at) VALUES (?,?,?,?,?,?)",
                  (uuid.uuid4().hex, cid, fmt, content, current_user_id(), now_iso()))
        if (qs.get("download") or [""])[0]:
            payload = content.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/markdown" if fmt == "markdown" else "text/html")
            self.send_header("Content-Disposition",
                             'attachment; filename="%s.%s"'
                             % (re.sub(r"[^\w.-]+", "_", col["name"]),
                                "md" if fmt == "markdown" else "html"))
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            return self.wfile.write(payload)
        return self._json({"ok": True, "content": content, "format": fmt})
    return NOT_HANDLED


def get_6(self, route, qs):
    if route.startswith("/api/collections/") and route.endswith("/changelog"):
        cid = route[len("/api/collections/"):-len("/changelog")]
        one = lambda k: (qs.get(k) or [""])[0]
        return self._json(dict(ok=True, **store.collection_changelog(
            cid, current_user_id(), limit=one("limit") or 50, before=one("before") or None,
            action=one("action") or None, q=one("q") or None)))
    if route.startswith("/api/collections/") and route.endswith("/overview"):
        cid = route[len("/api/collections/"):-len("/overview")]
        return self._json(dict(ok=True, **store.collection_overview(cid, current_user_id())))
    return NOT_HANDLED


def get_7(self, route, qs):
    if route == "/api/export":
        # Legacy GET: the whole collection base64-encoded in the URL. Large collections (long
        # docs, many requests) exceed the request-line limit ("URI too long"), so the app now
        # POSTs it (see do_POST); ?id= exports the stored copy.
        if qs.get("id"):
            data = store.load_collection((qs.get("id") or [""])[0])
            if not data:
                return self._json({"ok": False, "error": "No such collection."}, 404)
        else:
            data = json.loads(base64.b64decode((qs.get("c") or [""])[0]).decode("utf-8"))
        doc = json.dumps(export_collection(data, self._export_variables(data)), indent=2).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Disposition",
                         'attachment; filename="%s.postman_collection.json"'
                         % re.sub(r"[^\w.-]+", "_", data.get("name", "collection")))
        self.send_header("Content-Length", str(len(doc)))
        self.end_headers()
        return self.wfile.write(doc)
    return NOT_HANDLED


def post_1(self, route):
    if route == "/api/export":
        body = self._read_json() or {}
        data = body.get("collection") or (store.load_collection(body.get("collectionId") or "") if body.get("collectionId") else None)
        if not isinstance(data, dict):
            return self._json({"ok": False, "error": "No collection to export."}, 400)
        doc = json.dumps(export_collection(data, self._export_variables(data)), indent=2, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Disposition", 'attachment; filename="%s.postman_collection.json"'
                         % (re.sub(r"[^\w.-]+", "_", data.get("name", "collection")) or "collection"))
        self.send_header("Content-Length", str(len(doc)))
        self.end_headers()
        return self.wfile.write(doc)
    return NOT_HANDLED


def post_2(self, route):
    if route in ("/api/workspace/history", "/api/workspace/history/restore"):
        # V113: restore points — create one now, or put the workspace back to one
        from app.services.workspace_history import WorkspaceHistory
        if is_viewing_as():
            return self._json({"ok": False, "error": "Read-only while viewing another user's workspace."}, 403)
        uid = current_user_id()
        hist = WorkspaceHistory(store)
        data = self._read_json() or {}
        if route == "/api/workspace/history":
            hid = hist.take(uid, store.load_workspace(hydrate=False), store.workspace_rev(uid), "manual", data.get("label") or "")
            return self._json({"ok": True, "id": hid})
        snap = hist.get(uid, data.get("id"))
        if snap is None:
            return self._json({"ok": False, "error": "That restore point no longer exists."}, 404)
        current = store.load_workspace(hydrate=False)
        hist.take(uid, current, store.workspace_rev(uid), "before-restore")      # a restore can be undone
        info = {}
        store.save_workspace({"collections": snap.get("collections") or [], "envs": snap.get("envs") or {},
                              "env": snap.get("env"), "ui": current.get("ui") or {}, "_noHistory": True}, result=info)
        return self._json({"ok": True, "rev": info.get("rev")})
    if route == "/api/workspace/patch":
        try:
            started = time.perf_counter()
            payload = self._read_json()
            if isinstance(payload, dict) and FEATURE_FLAGS.read_only_for(current_user()):
                payload = {k: v for k, v in payload.items() if k in ("ui", "seq", "baseRev", "page")}   # V111: read-only keeps UI state only
            result = store.patch_workspace_fast(payload)
            elapsed = round((time.perf_counter() - started) * 1000, 2)
            OBSERVABILITY.observe("workspace.patch_ms", elapsed)
            result["serverMs"] = elapsed
            return self._json(result)
        except Exception as e:                             # noqa: BLE001
            print("workspace patch failed:", e)
            return self._json({"ok": False, "error": str(e)}, 500)

    if route == "/api/workspace":
        # V90: a save names the workspace it came from (X-AEW-Workspace-Owner). When an admin switches between
        # "View as <user>" and their own workspace the page reloads; a save sent by the OLD page at that moment
        # arrived under the NEW identity and overwrote that workspace with the other one. Refuse it instead.
        owner = self.headers.get("X-AEW-Workspace-Owner")
        if owner and str(owner) != str(current_user_id()):
            return self._json({"ok": False, "error": "This page belongs to another workspace (user switched) — not saved.", "stale": True}, 409)
        try:
            started = time.perf_counter()
            warnings = []
            info = {}
            body = self._read_json()
            try:
                sent_base = int(body.get("baseRev")) if isinstance(body, dict) and body.get("baseRev") is not None else None
            except (TypeError, ValueError):
                sent_base = None
            outcome = store.save_workspace(body, warnings=warnings, result=info)
            elapsed = round((time.perf_counter() - started) * 1000, 2)
            OBSERVABILITY.observe("workspace.save_ms", elapsed)
            if outcome == "conflict":
                # V112: saved on top of an older revision — another window, device or server-side action changed
                # the workspace since this page loaded it. Nothing was written; the page merges with this and
                # saves again (frontend/public/workspace-merge.js).
                answer = {"ok": False, "conflict": True, "rev": info.get("rev"),
                          "error": "The workspace was changed in another window — merging."}
                answer.update(_workspace_changes(store, sent_base))   # the body can be read once only
                return self._json(answer, 409)
            result = {"ok": True, "serverMs": elapsed}
            if "rev" in info:
                result["rev"] = info["rev"]
            if outcome == "merged":
                result["merged"] = True
            if outcome == "needFull":
                result["needFull"] = True       # V114: a collection delta that could not be applied — nothing stored
                result.pop("rev", None)
            if outcome == "stale":
                result["stale"] = True          # V109: nothing was stored — the page re-sends its collections next time
            elif outcome == "ui":
                result["uiOnly"] = True
            if warnings:
                result["warnings"] = warnings
            return self._json(result)
        except Exception as e:                             # noqa: BLE001
            print("workspace save failed:", e)
            return self._json({"ok": False, "error": str(e)}, 500)
    return NOT_HANDLED


def post_3(self, route):
    if route == "/api/import/wsdl":
        # V104: a WSDL (pasted / a file's text, or a URL such as https://host/Service.svc?wsdl) → a collection
        from .services.wsdl_import import to_collection, WsdlError
        data = self._read_json() or {}
        url = str(data.get("url") or "").strip()
        text = data.get("text")
        if not url and not (isinstance(text, str) and text.strip()):
            return self._json({"ok": False, "error": "Give the WSDL as a URL or as its text."}, 400)
        hdrs = data.get("headers") if isinstance(data.get("headers"), dict) else {}
        try:
            coll, count = to_collection(text=text if isinstance(text, str) and text.strip() else None,
                                        url=url or None, name=(data.get("name") or "").strip() or None,
                                        verify_ssl=data.get("verifySsl") is not False, headers=hdrs)
        except WsdlError as e:
            return self._json({"ok": False, "error": str(e)}, 400)
        except Exception as e:                      # noqa: BLE001
            return self._json({"ok": False, "error": "Could not read the WSDL: %s" % e}, 400)
        return self._json({"ok": True, "collection": coll, "operations": count})

    if route == "/api/import":
        try:
            doc = self._read_json()
            # A Postman environment export has no "item" (that's what makes
            # something a collection) and instead carries its variables in
            # "values" — importing it through import_collection() used to
            # silently produce an empty, pointless collection since nothing
            # in an environment export matches what that function looks for.
            if isinstance(doc, dict) and isinstance(doc.get("values"), list) and "item" not in doc:
                env_name = doc.get("name") or "Imported environment"
                variables = [{"on": bool(v.get("enabled", True)), "k": str(v.get("key", "")),
                              "v": str(v.get("value", "")), "d": ""}
                             for v in doc["values"] if isinstance(v, dict) and v.get("key")]
                return self._json({"ok": True,
                                   "environment": {"name": env_name, "variables": variables}})
            return self._json({"ok": True, "collection": import_collection(doc)})
        except Exception as e:                             # noqa: BLE001
            return self._json({"ok": False, "error": "Not a Postman collection: %s" % e}, 400)
    return NOT_HANDLED


def post_4(self, route):
    if route == "/api/openapi/parse":
        # Wizard steps 2-3 (Parse, Preview) — reads and validates the
        # document but writes nothing; a person can back out here with
        # nothing to undo.
        data = self._read_json()
        text, fmt = data.get("text") or "", (data.get("format") or "json").lower()
        try:
            doc = parse_minimal_yaml(text) if fmt == "yaml" else json.loads(text)
            parsed = parse_openapi(doc)
        except MiniYamlError as e:
            return self._json({"ok": False, "error": "Could not parse YAML: %s" % e}, 400)
        except ValueError as e:
            return self._json({"ok": False, "error": str(e)}, 400)
        return self._json({"ok": True, "preview": openapi_preview(parsed)})

    if route == "/api/openapi/import":
        # Wizard step 5 (Import) — the actual mapping. Nothing is written
        # to the database here: like import_workflow(), this returns
        # data for the CLIENT to fold into its own state and save through
        # the normal save_workspace() path — writing straight to the
        # requests/schemas tables here would be invisible to that path's
        # own full-sync prune step, which deletes anything the next
        # autosave doesn't mention.
        data = self._read_json()
        text, fmt = data.get("text") or "", (data.get("format") or "json").lower()
        try:
            doc = parse_minimal_yaml(text) if fmt == "yaml" else json.loads(text)
            parsed = parse_openapi(doc)
        except MiniYamlError as e:
            return self._json({"ok": False, "error": "Could not parse YAML: %s" % e}, 400)
        except ValueError as e:
            return self._json({"ok": False, "error": str(e)}, 400)
        name = (data.get("collectionName") or "").strip() or (parsed["info"] or {}).get("title") or "Imported API"
        collection, schemas_to_save, warnings = openapi_to_collection(parsed, name)
        return self._json({"ok": True, "collection": collection,
                           "schemasToSave": schemas_to_save, "warnings": warnings})

    if route == "/api/openapi/export":
        data = self._read_json()
        collection = data.get("collection") or {}
        fmt = (data.get("format") or "json").lower()
        server_url = data.get("serverUrl") or ""
        uid = current_user_id()

        request_ids = []

        def collect_ids(items):
            for it in items or []:
                if it.get("folder"):
                    collect_ids(it.get("items"))
                elif it.get("id"):
                    request_ids.append(it["id"])

        collect_ids(collection.get("items"))

        schemas_by_request, metadata_by_request = {}, {}
        if request_ids:
            marks = ",".join("?" * len(request_ids))
            for row in store.all(
                    "SELECT request_id, kind, spec FROM schemas WHERE user_id = ?"
                    " AND request_id IN (%s)" % marks, [uid] + request_ids):
                schemas_by_request.setdefault(row["request_id"], {})[row["kind"]] = row["spec"]
            for row in store.all(
                    "SELECT request_id, description, tags FROM request_metadata WHERE user_id = ?"
                    " AND request_id IN (%s)" % marks, [uid] + request_ids):
                try:
                    tags = json.loads(row["tags"] or "[]")
                except (TypeError, ValueError):
                    tags = []
                metadata_by_request[row["request_id"]] = {"description": row["description"], "tags": tags}

        # Client-side metadata already carried on each item (from
        # load_workspace()) is the freshest copy — including any edit
        # not yet auto-saved — and wins over the database's own copy
        # where both exist.
        def collect_meta(items):
            for it in items or []:
                if it.get("folder"):
                    collect_meta(it.get("items"))
                elif it.get("metadata"):
                    rid = it["id"]
                    metadata_by_request[rid] = {**metadata_by_request.get(rid, {}), **it["metadata"]}

        collect_meta(collection.get("items"))

        doc, warnings = export_openapi(collection, schemas_by_request, metadata_by_request, server_url)
        if fmt == "yaml":
            body, content_type, ext = dump_minimal_yaml(doc).encode("utf-8"), "application/yaml", "yaml"
        else:
            body, content_type, ext = json.dumps(doc, indent=2).encode("utf-8"), "application/json", "json"

        if data.get("preview"):
            return self._json({"ok": True, "warnings": warnings,
                               "text": body.decode("utf-8"), "format": fmt})
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Disposition", 'attachment; filename="%s.openapi.%s"' %
                         (re.sub(r"[^\w.-]+", "_", collection.get("name", "api")), ext))
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        return self.wfile.write(body)

    if route == "/api/variables/patch":
        # V101: pm.collectionVariables.set / pm.globals.set from a script — only the named variables change.
        data = self._read_json()
        try:
            n = patch_variables(data.get("scope", "collection"), data.get("collectionId") or None,
                                data.get("set") or {}, data.get("unset") or [])
        except ValueError as e:
            return self._json({"ok": False, "error": str(e)}, 400)
        return self._json({"ok": True, "changed": n})

    if route == "/api/variables":
        data = self._read_json()
        scope = data.get("scope", "global")
        scope_id = data.get("collectionId") or None
        if scope == "collection" and not scope_id:
            return self._json({"ok": False,
                               "error": "Collection variables need a collection."}, 400)
        uid = current_user_id()
        variables_has_initial_value()          # decided before the transaction (a failed probe would abort it)
        try:
            # One transaction: the old rows are only gone if the new ones are written. Before V107 a failing
            # INSERT (PostgreSQL without the initial_value column) left the scope EMPTY — every save wiped the
            # global / collection variables, so {{vars}} in the body never resolved.
            with store.transaction():
                # `scope_id IS ?` is fine in SQLite but is a syntax error in PostgreSQL (IS only takes
                # NULL/TRUE/FALSE). Both branches are scoped to user_id too — without it, saving your own global
                # variables deleted every other signed-in user's as well.
                if scope_id is None:
                    store.run("DELETE FROM variables WHERE scope = ? AND scope_id IS NULL"
                              " AND user_id = ?", (scope, uid))
                else:
                    store.run("DELETE FROM variables WHERE scope = ? AND scope_id = ?"
                              " AND user_id = ?", (scope, scope_id, uid))
                seen, saved = set(), 0
                for v in data.get("variables") or []:
                    name = str(v.get("name", "")).strip()
                    if not name or name.lower() in seen:
                        continue          # a repeat would break the unique index
                    seen.add(name.lower())
                    cur = "" if v.get("value") is None else str(v.get("value"))
                    # V103: initial value; a client that does not send it keeps both the same
                    ini = cur if v.get("initialValue") is None else str(v.get("initialValue"))
                    insert_variable_row((uuid.uuid4().hex, scope, scope_id, name, cur,
                                         0 if v.get("enabled") is False else 1,
                                         1 if v.get("secret") else 0, uid, now_iso()), ini)
                    saved += 1
        except Exception as e:                             # noqa: BLE001
            print("variables not saved:", e)
            return self._json({"ok": False, "error": "%s: %s" % (type(e).__name__, e)}, 500)
        return self._json({"ok": True, "saved": saved, "scope": scope,
                           "merged": variables_for(scope_id)})

    if route == "/api/schemas":
        data = self._read_json()
        rid, kind = data.get("requestId"), data.get("kind", "response")
        uid = current_user_id()
        if not rid:
            return self._json({"ok": False, "error": "Save the request first."}, 400)
        spec = data.get("spec") or ""
        if not spec.strip():
            store.run("DELETE FROM schemas WHERE request_id = ? AND kind = ? AND user_id = ?",
                     (rid, kind, uid))
            SCHEMA_CACHE["stamp"] = 0.0
            return self._json({"ok": True, "removed": True})
        try:
            json.loads(spec)
        except ValueError as e:
            return self._json({"ok": False, "error": "Not valid JSON: %s" % e}, 400)
        store.upsert("schemas", "id", {"id": "%s-%s" % (rid, kind), "request_id": rid,
                                       "kind": kind, "spec": spec, "user_id": uid,
                                       "enabled": 1, "updated_at": now_iso()})
        SCHEMA_CACHE["stamp"] = 0.0                    # take the new one straight away
        return self._json({"ok": True})

    if route == "/api/validate":
        data = self._read_json()
        try:
            payload = json.loads(data.get("body") or "null")
            schema = json.loads(data.get("schema") or "{}")
        except ValueError as e:
            return self._json({"ok": False, "error": str(e)}, 400)
        errors = validate_schema(payload, schema)
        return self._json({"ok": True, "valid": not errors, "errors": errors})

    if route == "/api/versions":
        data = self._read_json()
        cid = data.get("collectionId")
        workspace = store.load_workspace()
        col = next((c for c in workspace["collections"] if c["id"] == cid), None)
        if not col:
            return self._json({"ok": False, "error": "No such collection."}, 404)
        return self._json({"ok": True, **snapshot_collection(col, data.get("label", ""))})

    if route.startswith("/api/docs/ai/"):
        cid = route.rsplit("/", 1)[-1]
        data = self._read_json()
        col = store.load_collection(cid)
        if not col:
            return self._json({"ok": False, "error": "No such collection."}, 404)
        apply_ai = bool(data.get("apply")) if ("apply" in data or "preview" in data) else True
        settings = ai_settings_for_feature("docs", data.get("provider"), data.get("model"))
        result = generate_docs_ai_descriptions(
            col, current_user_id(), settings=settings,
            proposal=data.get("proposal") if isinstance(data.get("proposal"), dict) else None,
            apply=apply_ai,
            dom_contract=data.get("domContract") if isinstance(data.get("domContract"), dict) else None)
        return self._json({"ok": True, **result})

    if route.startswith("/api/docs/overlay/req/"):
        # Documentation edits typed in the docs UI: summary, description,
        # per-parameter / per-field prose. Stored as one JSON overlay row so
        # the requests themselves are never touched by the docs editor.
        rid = route.rsplit("/", 1)[-1]
        data = self._read_json()
        docs_overlay_save(current_user_id(), "req:" + rid, data.get("overlay") or {})
        return self._json({"ok": True})

    if route.startswith("/api/docs/overlay/col/"):
        cid = route.rsplit("/", 1)[-1]
        data = self._read_json()
        docs_overlay_save(current_user_id(), "col:" + cid, data.get("overlay") or {})
        return self._json({"ok": True})

    if route == "/api/versions/restore":
        data = self._read_json()
        uid = current_user_id()
        rows = store.all("SELECT * FROM collection_versions WHERE id = ? AND user_id = ?",
                         (data.get("versionId"), uid))
        if not rows:
            return self._json({"ok": False, "error": "No such version."}, 404)
        snapshot = json.loads(rows[0]["snapshot"])
        workspace = store.load_workspace()
        cols = [snapshot if c["id"] == snapshot["id"] else c
                for c in workspace["collections"]]
        if not any(c["id"] == snapshot["id"] for c in workspace["collections"]):
            cols.append(snapshot)
        store.save_workspace({"collections": cols, "envs": workspace["envs"],
                              "env": workspace["env"], "seq": None})
        store.run("INSERT INTO changelog (id, collection_id, version_id, action,"
                  " target_type, target_id, target_name, detail, user_id, created_at)"
                  " VALUES (?,?,?,?,?,?,?,?,?,?)",
                  (uuid.uuid4().hex, snapshot["id"], rows[0]["id"], "restored",
                   "collection", snapshot["id"], snapshot.get("name", ""),
                   "restored version %d" % rows[0]["version"], uid, now_iso()))
        return self._json({"ok": True, "collection": snapshot})
    return NOT_HANDLED
