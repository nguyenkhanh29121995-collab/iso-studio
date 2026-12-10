"""Routes for /api/runs… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.

Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as
`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch
matched the route."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route, qs):
    if route == "/api/runs":
        limit = int((qs.get("limit") or ["200"])[0])
        cid = (qs.get("collection") or [""])[0]
        uid = current_user_id()
        if cid:
            rows = store.all("SELECT * FROM runs WHERE collection_id = ? AND user_id = ?"
                             " ORDER BY started_at DESC LIMIT ?", (cid, uid, limit))
            return self._json({"ok": True, "runs": store.collection_runs_view(rows, uid)})
        else:
            rows = store.all("SELECT * FROM runs WHERE user_id = ?"
                             " ORDER BY started_at DESC LIMIT ?", (uid, limit))
        return self._json({"ok": True, "runs": store.with_run_durations(rows, uid)})

    if route.startswith("/api/run-export/"):
        run_id = route[len("/api/run-export/"):]
        meta = store.run_meta(run_id)
        if not meta:
            return self._json({"ok": False, "error": "No such run."}, 404)
        payload = json.dumps({"run": meta, "items": store.run_items(run_id)},
                             indent=2, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Disposition",
                         'attachment; filename="%s-run-results.json"'
                         % re.sub(r"[^\w.-]+", "_", meta.get("collection_name") or "run"))
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        return self.wfile.write(payload)
    return NOT_HANDLED


def get_2(self, route, qs):
    if route.startswith("/api/run/"):
        run_id = route.rsplit("/", 1)[-1]
        uid = current_user_id()
        with RUNS_LOCK:
            live = RUNS.get(run_id)
            # A run in memory has no query-level filter (it is a plain dict by
            # id), so ownership is checked by hand here — otherwise anyone who
            # learned or guessed a run id could watch it live, mid-run.
            if live and live.get("userId") != uid:
                live = None
            if live:
                seen = int((qs.get("from") or ["0"])[0])
                payload = {"ok": True, "status": live["status"],
                          "done": live["done"], "total": live["total"],
                          "items": live["items"][seen:],
                          "meta": store.run_meta(run_id),
                          "options": live.get("options"), "stopReason": live.get("stopReason")}
                if live["status"] != "running":
                    payload["variables"] = {"environment": live.get("envChanges") or {},
                                            "removed": live.get("envRemoved") or []}
                if live.get("mode") == "performance":
                    payload["performance"] = performance_summary(run_id)
                return self._json(payload)
        meta = store.run_meta(run_id)
        if not meta:
            return self._json({"ok": False, "error": "No such run."}, 404)
        if (meta.get("source") or "") == "Performance":
            return self._json({"ok": True, "status": "done", "stored": True,
                               "done": meta["total"], "total": meta["total"], "items": [],
                               "meta": meta, "performance": performance_summary(run_id)})
        items = store.run_items(run_id)
        return self._json({"ok": True, "status": "done", "stored": True,
                           "done": len(items), "total": meta["total"], "items": items,
                           "meta": meta})
    return NOT_HANDLED


def post_1(self, route):
    if route.startswith("/api/run-comment/"):
        run_id = route.rsplit("/", 1)[-1]
        text = str((self._read_json() or {}).get("comment") or "")[:500]
        try:
            store.run("UPDATE runs SET comment = ? WHERE id = ? AND user_id = ?", (text, run_id, current_user_id()))
        except Exception as exc:                           # noqa: BLE001
            return self._json({"ok": False, "error": str(exc)}, 500)
        return self._json({"ok": True})

    if route.startswith("/api/run-tasks/"):
        parts = route.split("/")
        run_id, task_id = (parts[3], parts[4]) if len(parts) >= 5 else ("", "")
        data = self._read_json() or {}
        with RUNS_LOCK:
            live = RUNS.get(run_id)
            slot = live and live.get("userId") == current_user_id() and (live.get("tasks") or {}).get(task_id)
            if slot:
                slot["result"] = {k: data.get(k) for k in ("environment", "variables", "collectionVariables", "globals",
                                                            "skipRequest", "nextRequest", "nextRequestSet",
                                                            "tests", "logs", "error", "requestUrl", "requestHeaders")}
        if slot:
            slot["event"].set()
        return self._json({"ok": bool(slot)})

    if route.startswith("/api/run-scripts/"):
        data = self._read_json() or {}
        saved = store.save_run_scripts(route.rsplit("/", 1)[-1], data.get("items") or [])
        return self._json({"ok": True, "saved": saved})
    return NOT_HANDLED


def post_2(self, route):
    if route.startswith("/api/run-stats/"):
        run_id = route[len("/api/run-stats/"):]
        data = self._read_json()
        store.run("UPDATE runs SET all_tests = ?, passed_tests = ?, failed_tests = ?,"
                 " avg_time_ms = ? WHERE id = ? AND user_id = ?",
                 (data.get("allTests", 0), data.get("passedTests", 0),
                  data.get("failedTests", 0), data.get("avgTimeMs", 0),
                  run_id, current_user_id()))
        return self._json({"ok": True})

    if route == "/api/run":
        cfg = self._read_json()
        if not cfg.get("requests"):
            return self._json({"ok": False, "error": "Nothing selected to run"}, 400)
        # Captured here, on the request's own thread, because _execute() and
        # _execute_performance() both run on a background thread that does not
        # inherit REQUEST_USER — current_user_id() would read as nobody there.
        cfg["userId"] = current_user_id()
        run_id, total = start_run(cfg, store)
        print("Run %s started — %d call(s)" % (run_id[:6], total))
        return self._json({"ok": True, "runId": run_id, "total": total})

    if route.startswith("/api/run-stop/"):
        with RUNS_LOCK:
            live = RUNS.get(route.rsplit("/", 1)[-1])
            if live and live.get("userId") == current_user_id():
                live["stop"] = True
        return self._json({"ok": True})
    return NOT_HANDLED
