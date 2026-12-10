"""V112: keep-everything merge of two workspace versions (server side).

Used when a save reaches the server on top of a newer workspace and nobody can be asked: the last save a page
sends while it is closing (a keepalive request whose answer is never read). Without the common starting point
a real three-way merge is impossible (the page does that itself, see frontend/public/workspace-merge.js), so
this one never deletes anything:

  * everything the stored workspace has stays;
  * every collection / folder / request of the closing page is written on top (its version wins for the items
    it has), new ones are added where the page had them;
  * environments: the page's variables win per environment, environments only the server has stay.

The price is that something deleted in another window can come back — never that someone's work disappears.
"""
import copy


def _is_folder(node):
    spec = node.get("req") or {}
    return bool(node.get("folder") or ("method" not in spec and "url" not in spec))


def _index(collections):
    """id -> (node, parent id, position) for every collection, folder and request."""
    out = {}

    def walk(items, parent):
        for pos, it in enumerate(items or []):
            if not isinstance(it, dict) or not it.get("id"):
                continue
            out[it["id"]] = (it, parent, pos)
            if _is_folder(it):
                walk(it.get("items"), it["id"])

    for pos, c in enumerate(collections or []):
        if isinstance(c, dict) and c.get("id"):
            out[c["id"]] = (c, None, pos)
            walk(c.get("items"), c["id"])
    return out


def union_merge(mine, theirs):
    """mine: the payload a page is saving; theirs: what the server stores now. Returns a payload to save."""
    mine = mine if isinstance(mine, dict) else {}
    theirs = theirs if isinstance(theirs, dict) else {}
    result = copy.deepcopy(theirs.get("collections") or [])
    have = _index(result)
    mine_cols = mine.get("collections") or []

    def strip(node):
        out = {k: copy.deepcopy(v) for k, v in node.items() if k != "items"}
        if _is_folder(node) or "items" in node:
            out["items"] = []
        return out

    def place(node, parent_id, pos):
        """Write the page's version of *node* (without its children) into the merged tree."""
        nid = node["id"]
        if nid in have:
            target = have[nid][0]
            kids = target.get("items")
            target.clear()
            target.update(strip(node))
            if kids is not None:
                target["items"] = kids
            return target
        holder = have.get(parent_id, (None,))[0] if parent_id else None
        siblings = holder.setdefault("items", []) if holder is not None else None
        fresh = strip(node)
        if siblings is None:                            # a new collection, or a parent nobody has any more
            if parent_id is None:
                result.insert(min(pos, len(result)), fresh)
            elif result:
                result[0].setdefault("items", []).append(fresh)
            else:
                return None
        else:
            siblings.insert(min(pos, len(siblings)), fresh)
        have[nid] = (fresh, parent_id, pos)
        return fresh

    def walk(items, parent_id):
        for pos, it in enumerate(items or []):
            if not isinstance(it, dict) or not it.get("id"):
                continue
            place(it, parent_id, pos)
            if _is_folder(it):
                walk(it.get("items"), it["id"])

    for pos, c in enumerate(mine_cols):
        if isinstance(c, dict) and c.get("id"):
            place(c, None, pos)
            walk(c.get("items"), c["id"])

    envs = dict(theirs.get("envs") or {})
    envs.update(mine.get("envs") or {})
    out = dict(mine)
    out["collections"] = result
    out["envs"] = envs
    out["env"] = mine.get("env") if mine.get("env") in envs else theirs.get("env")
    return out


# ---- V113: what changed between two revisions (conflict answers and window sync send only this) ---------- #
import json as _json
import threading as _threading
import zlib as _zlib

_VIEW_KEYS = {"open", "examples", "lastResponse"}


def _canon(value):
    # empty / false values count as absent: the page sends {"id","name","req"} where the database gives back
    # the same item with "folder": false, "metadata": {} — that is not a change
    if isinstance(value, dict):
        return {k: _canon(v) for k, v in value.items()
                if k not in _VIEW_KEYS and not str(k).startswith("_") and v not in (None, False, "", [], {})}
    if isinstance(value, list):
        return [_canon(v) for v in value]
    return value


def signature(value):
    return _json.dumps(_canon(value), sort_keys=True, separators=(",", ":"), default=str)


def core_of(ws):
    ws = ws if isinstance(ws, dict) else {}
    return {"collections": ws.get("collections") or [], "envs": ws.get("envs") or {}, "env": ws.get("env")}


class RevisionCache:
    """The last few workspace versions of each user, compressed, in memory only (never written anywhere)."""
    KEEP = 12

    def __init__(self):
        self.lock = _threading.Lock()
        self.data = {}                                    # uid -> {rev: compressed json}
        self.marks = {}                                   # V114: (uid, rev) -> per-collection signatures

    def put(self, uid, rev, ws):
        with self.lock:
            if rev in (self.data.get(uid) or {}):
                return                                    # V114: every load of the same revision re-packed it
        try:
            blob = _zlib.compress(_json.dumps(core_of(ws), default=str, separators=(",", ":")).encode("utf-8"), 1)
        except Exception:                                 # noqa: BLE001
            return
        with self.lock:
            revs = self.data.setdefault(uid, {})
            revs[rev] = blob
            for old in sorted(revs)[:-self.KEEP]:
                revs.pop(old, None)
                self.marks.pop((uid, old), None)

    def has(self, uid, rev):
        with self.lock:
            return rev in (self.data.get(uid) or {})

    def signatures(self, uid, rev, ws=None):
        """V114: {"cols": {id: signature}, "envs": {name: signature}} of a revision, worked out once — a delta
        used to sign every collection of both versions on every request (~70 ms for 6 000 requests)."""
        with self.lock:
            hit = self.marks.get((uid, rev))
        if hit is not None:
            return hit
        if ws is None:
            ws = self.get(uid, rev)
            if ws is None:
                return None
        core = core_of(ws)
        out = {"cols": {c.get("id"): signature(c) for c in core["collections"] if isinstance(c, dict)},
               "envs": {k: signature(v) for k, v in (core["envs"] or {}).items()}}
        with self.lock:
            if rev in (self.data.get(uid) or {}):
                self.marks[(uid, rev)] = out
        return out

    def get(self, uid, rev):
        with self.lock:
            blob = (self.data.get(uid) or {}).get(rev)
        if blob is None:
            return None
        try:
            return _json.loads(_zlib.decompress(blob).decode("utf-8"))
        except Exception:                                 # noqa: BLE001
            return None


def delta(base, current, base_marks=None, current_marks=None):
    """Collections / environments of *current* that differ from *base* (whole collections), plus the order.
    *base_marks* / *current_marks*: RevisionCache.signatures() of the two, when known (V114)."""
    base, current = core_of(base), core_of(current)
    old = (base_marks or {}).get("cols") if base_marks else {c.get("id"): signature(c) for c in base["collections"] if isinstance(c, dict)}
    now = (current_marks or {}).get("cols") or {}
    sig = lambda c: now.get(c.get("id")) or signature(c)
    changed = [c for c in current["collections"] if isinstance(c, dict) and old.get(c.get("id")) != sig(c)]
    benv, cenv = base["envs"] or {}, current["envs"] or {}
    old_env = (base_marks or {}).get("envs") if base_marks else {k: signature(v) for k, v in benv.items()}
    now_env = (current_marks or {}).get("envs") or {}
    return {
        "order": [c.get("id") for c in current["collections"] if isinstance(c, dict)],
        "collections": changed,
        "envs": {k: v for k, v in cenv.items() if k not in old_env or old_env[k] != (now_env.get(k) or signature(v))},
        "removedEnvs": [k for k in benv if k not in cenv],
        "env": current["env"],
    }
