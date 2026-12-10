"""Routes for /api/flows… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.

Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as
`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch
matched the route."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route):
    if route == "/api/flows":
        uid = current_user_id()
        rows = store.all("SELECT id, name, request_ids, settings, graph, created_at, updated_at, user_id FROM flows WHERE user_id = ? ORDER BY created_at DESC", (uid,))
        for r in rows:
            try:
                r["requestIds"] = json.loads(r.pop("request_ids") or "[]")
            except (TypeError, ValueError):
                r["requestIds"] = []
            try:
                r["settings"] = json.loads(r.pop("settings") or "{}")
            except (TypeError, ValueError):
                r["settings"] = {}
            try:
                r["graph"] = json.loads(r.pop("graph") or "{}")
            except (TypeError, ValueError):
                r["graph"] = {}
        return self._json({"ok": True, "flows": rows})
    return NOT_HANDLED


def post_1(self, route):
    if route == "/api/flows/import":
        try:
            doc = self._read_json()
            collection, flow_payload = import_workflow(doc)
            return self._json({"ok": True, "collection": collection, "flow": flow_payload})
        except Exception as e:                             # noqa: BLE001
            return self._json({"ok": False, "error": "Not a valid workflow file: %s" % e}, 400)
    return NOT_HANDLED


def post_2(self, route):
    if route == "/api/flows":
        data = self._read_json()
        uid = current_user_id()
        if data.get("delete"):
            store.run("DELETE FROM flows WHERE id = ? AND user_id = ?", (data["delete"], uid))
            return self._json({"ok": True})
        if data.get("duplicate"):
            src = store.all("SELECT * FROM flows WHERE id = ? AND user_id = ?", (data["duplicate"], uid))
            if not src:
                return self._json({"ok": False, "error": "No such flow."}, 404)
            new_id = uuid.uuid4().hex
            store.upsert("flows", "id", {
                "id": new_id, "user_id": uid, "name": (src[0]["name"] or "Flow") + " copy",
                "request_ids": src[0]["request_ids"], "settings": src[0]["settings"],
                "graph": src[0].get("graph"), "created_at": now_iso(), "updated_at": now_iso()})
            return self._json({"ok": True, "id": new_id})
        is_update = bool(data.get("id"))
        fid = data.get("id") or uuid.uuid4().hex
        if is_update:
            owned = store.all("SELECT id FROM flows WHERE id = ? AND user_id = ?", (fid, uid))
            if not owned:
                return self._json({"ok": False, "error": "No such flow."}, 404)
        row = {"id": fid, "user_id": uid, "name": data.get("name") or "Flow",
               "request_ids": json.dumps(data.get("requestIds") or []),
               "updated_at": now_iso()}
        # Only touches settings/graph when the caller actually sent one — a
        # plain rename posts without either, and upsert() only SETs columns
        # present in this dict, so leaving one out here is what keeps that
        # kind of save from wiping out the other one set earlier.
        if "settings" in data:
            row["settings"] = json.dumps(data.get("settings") or {})
        if "graph" in data:
            row["graph"] = json.dumps(data.get("graph") or {})
        # created_at=None on an update would blank it out via upsert's REPLACE
        # semantics, so fill it back in from what's already there rather than
        # ever losing the original timestamp on a rename or step edit.
        if not is_update:
            row["created_at"] = now_iso()
        store.upsert("flows", "id", row)
        return self._json({"ok": True, "id": fid})
    return NOT_HANDLED


def post_3(self, route):
    if route in ("/api/flows/debug/replay", "/api/flows/debug/resume"):
        data = self._read_json()
        uid = current_user_id()
        run_id = str(data.get("runId") or "")
        node_id = str(data.get("nodeId") or "")
        snapshots = store.all("SELECT workflow_id,input_data FROM workflow_debug_snapshots WHERE user_id = ? AND run_id = ? AND (? = '' OR node_id = ?) ORDER BY sequence_no DESC LIMIT 1",
                              (uid, run_id, node_id, node_id))
        if not snapshots:
            return self._json({"ok": False, "error": "No debugger snapshot is available for that run/node."}, 404)
        snapshot = snapshots[0]
        try:
            debug_input = json.loads(snapshot.get("input_data") or "{}")
        except (TypeError, ValueError):
            debug_input = {}
        request_id = debug_input.get("requestId")
        flow_rows = store.all("SELECT * FROM flows WHERE id = ? AND user_id = ?", (snapshot.get("workflow_id"), uid))
        if not flow_rows or not request_id:
            return self._json({"ok": False, "error": "The original workflow or request no longer exists."}, 409)
        try:
            request_ids = json.loads(flow_rows[0].get("request_ids") or "[]")
            settings = json.loads(flow_rows[0].get("settings") or "{}")
        except (TypeError, ValueError):
            request_ids, settings = [], {}
        if route.endswith("/replay"):
            selected_ids = [request_id]
        else:
            try:
                selected_ids = request_ids[request_ids.index(request_id):]
            except ValueError:
                selected_ids = [request_id]
        specs = flow_specs(selected_ids, uid)
        if not specs:
            return self._json({"ok": False, "error": "No executable requests remain for replay/resume."}, 409)
        cfg = {"name": "%s · %s" % (flow_rows[0]["name"], "Replay" if route.endswith("/replay") else "Resume"),
               "flowId": flow_rows[0]["id"], "iterations": 1,
               "delayMs": max(0, int(settings.get("delayMs") or 0)), "stopOnFailure": bool(settings.get("stopOnFailure")),
               "retries": 0, "env": {}, "data": None, "source": "flow", "userId": uid,
               "requests": specs, "debugOriginRunId": run_id, "debugOriginNodeId": node_id}
        new_run_id, total = start_run(cfg, store)
        return self._json({"ok": True, "runId": new_run_id, "total": total,
                           "mode": "replay" if route.endswith("/replay") else "resume",
                           "fromNodeId": node_id, "originRunId": run_id})

    if route == "/api/flows/run":
        data = self._read_json()
        uid = current_user_id()
        rows = store.all("SELECT * FROM flows WHERE id = ? AND user_id = ?", (data.get("id"), uid))
        if not rows:
            return self._json({"ok": False, "error": "No such flow."}, 404)
        try:
            request_ids = json.loads(rows[0]["request_ids"] or "[]")
        except (TypeError, ValueError):
            request_ids = []
        try:
            settings = json.loads(rows[0]["settings"] or "{}")
        except (TypeError, ValueError):
            settings = {}
        specs = flow_specs(request_ids, uid)
        if not specs:
            return self._json({"ok": False, "error": "Nothing to run — every step is either disabled or points at a deleted request."}, 400)
        cfg = {"name": rows[0]["name"], "flowId": rows[0]["id"], "iterations": 1,
               "delayMs": max(0, int(settings.get("delayMs") or 0)),
               "stopOnFailure": bool(settings.get("stopOnFailure")),
               "retries": 0, "env": {}, "data": None,
               "source": "flow", "userId": uid, "requests": specs}
        run_id, total = start_run(cfg, store)
        return self._json({"ok": True, "runId": run_id, "total": total})

    if route == "/api/flows/last-run":
        data = self._read_json()
        uid = current_user_id()
        fid = data.get("id")
        # config carries the full cfg JSON (see store.start_run), including the
        # flowId this run started from — reusing that instead of adding a
        # dedicated column, since this is the only place that ever needs to
        # look a run up by which flow made it.
        runs_ = store.all("SELECT * FROM runs WHERE source = 'flow' AND user_id = ?"
                          " ORDER BY started_at DESC LIMIT 30", (uid,))
        match = None
        for r in runs_:
            try:
                if json.loads(r.get("config") or "{}").get("flowId") == fid:
                    match = r
                    break
            except (TypeError, ValueError):
                continue
        if not match:
            return self._json({"ok": True, "run": None})
        items = store.all("SELECT seq, status, time_ms, error FROM run_items"
                          " WHERE run_id = ? ORDER BY seq", (match["id"],))
        return self._json({"ok": True, "run": {
            "id": match["id"], "startedAt": match["started_at"], "finishedAt": match.get("finished_at"),
            "okCount": match.get("ok_count"), "failCount": match.get("fail_count"), "items": items}})
    return NOT_HANDLED
