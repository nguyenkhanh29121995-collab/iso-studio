"""V113: restore points of a user's workspace.

A restore point is the workspace's collections / folders / requests / environments at one moment, compressed (zlib,
base64), with credentials kept as vault references (never written out in plain text). They are taken
  * while working — at most one every 10 minutes, when something changed;
  * before a save that removes a collection or more than 5 requests (the "I deleted the wrong thing" case);
  * before a restore (so a restore can be undone);
  * on request (Workspace settings › Data Safety › Create restore point).
50 per user are kept, none older than 30 days.
"""
import base64
import json
import time
import uuid
import zlib

EVERY_SECONDS = 10 * 60
KEEP = 50
MAX_AGE_DAYS = 30
BIG_REMOVAL = 5


def _walk(items, out):
    for it in items or []:
        if not isinstance(it, dict):
            continue
        spec = it.get("req") or {}
        if it.get("folder") or ("method" not in spec and "url" not in spec):
            out["folders"] += 1
            _walk(it.get("items"), out)
        else:
            out["requests"] += 1
            out["ids"].add(it.get("id"))


def counts(ws):
    out = {"collections": 0, "folders": 0, "requests": 0, "ids": set()}
    for c in (ws or {}).get("collections") or []:
        if isinstance(c, dict):
            out["collections"] += 1
            out["ids"].add(c.get("id"))
            _walk(c.get("items"), out)
    out["envs"] = len((ws or {}).get("envs") or {})
    return out


def pack(core):
    return base64.b64encode(zlib.compress(json.dumps(core, separators=(",", ":"), default=str).encode("utf-8"), 6)).decode("ascii")


def unpack(blob):
    return json.loads(zlib.decompress(base64.b64decode(blob)).decode("utf-8"))


def removal_size(current, incoming):
    """How much an incoming full save removes from the current workspace: (collections, requests)."""
    a, b = counts(current), counts(incoming)
    cur_cols = {c.get("id") for c in (current or {}).get("collections") or [] if isinstance(c, dict)}
    new_cols = {c.get("id") for c in (incoming or {}).get("collections") or [] if isinstance(c, dict)}
    return len(cur_cols - new_cols), max(0, a["requests"] - b["requests"])


class WorkspaceHistory:
    def __init__(self, store):
        self.store = store

    def last_time(self, uid):
        rows = self.store.all("SELECT created_at FROM workspace_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 1", (uid,))
        if not rows:
            return 0.0
        try:
            import calendar
            return float(calendar.timegm(time.strptime(rows[0]["created_at"][:19], "%Y-%m-%dT%H:%M:%S")))
        except Exception:                                  # noqa: BLE001
            return 0.0

    def take(self, uid, secured_core, rev, reason, label=""):
        c = counts(secured_core)
        summary = {"collections": c["collections"], "folders": c["folders"], "requests": c["requests"], "envs": c["envs"]}
        blob = pack({"collections": secured_core.get("collections") or [], "envs": secured_core.get("envs") or {},
                     "env": secured_core.get("env")})
        hid = uuid.uuid4().hex
        stamp = time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime()) + "Z"
        self.store.run("INSERT INTO workspace_history (id, user_id, rev, created_at, reason, label, summary, size, snapshot)"
                       " VALUES (?,?,?,?,?,?,?,?,?)",
                       (hid, uid, int(rev or 0), stamp, reason, (label or "")[:120], json.dumps(summary), len(blob), blob))
        self.prune(uid)
        return hid

    def prune(self, uid):
        rows = self.store.all("SELECT id, created_at FROM workspace_history WHERE user_id = ? ORDER BY created_at DESC", (uid,))
        cutoff = time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(time.time() - MAX_AGE_DAYS * 86400))
        for i, r in enumerate(rows):
            if i >= KEEP or (r.get("created_at") or "") < cutoff:
                self.store.run("DELETE FROM workspace_history WHERE id = ?", (r["id"],))

    def list(self, uid):
        rows = self.store.all("SELECT id, rev, created_at, reason, label, summary, size FROM workspace_history"
                              " WHERE user_id = ? ORDER BY created_at DESC", (uid,))
        for r in rows:
            try:
                r["summary"] = json.loads(r.get("summary") or "{}")
            except ValueError:
                r["summary"] = {}
        return rows

    def get(self, uid, hid):
        rows = self.store.all("SELECT snapshot FROM workspace_history WHERE id = ? AND user_id = ?", (hid, uid))
        return unpack(rows[0]["snapshot"]) if rows else None
