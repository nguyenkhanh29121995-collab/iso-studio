"""Routes for /api/monitoring… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.

Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as
`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch
matched the route."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route):
    if route == "/api/metrics":
        return self._json({"ok": True, **metrics_summary()})
    return NOT_HANDLED


def get_2(self, route, qs):
    if route == "/api/mocks":
        # The mocks a person MANAGES are private; the /mock/<path> a tool calls
        # to actually exercise one is deliberately public — see route_is_public.
        return self._json({"ok": True,
            "mocks": store.all("SELECT * FROM mocks WHERE user_id = ? ORDER BY created_at DESC",
                               (current_user_id(),)),
            "base": "http://%s:%d/mock/" % (LAN_IP or "localhost", PORT)})

    if route == "/api/monitor-events":
        after = int((qs.get("after") or ["0"])[0])
        uid = current_user_id()
        rows = store.all("SELECT * FROM monitor_events WHERE seq > ? AND user_id = ?"
                         " ORDER BY seq LIMIT 300", (after, uid))
        top = store.all("SELECT COALESCE(MAX(seq), 0) AS m FROM monitor_events"
                        " WHERE user_id = ?", (uid,))
        return self._json({"ok": True, "events": rows,
                           "last": top[0]["m"] if top else 0})

    if route == "/api/notifications":
        after = (qs.get("after") or [""])[0]
        try:
            page = max(1, int((qs.get("page") or ["1"])[0]))
        except (TypeError, ValueError):
            page = 1
        try:
            limit = min(10, max(1, int((qs.get("limit") or ["10"])[0])))
        except (TypeError, ValueError):
            limit = 10
        uid = current_user_id()
        if after:
            rows = store.all("SELECT * FROM notifications WHERE user_id = ? AND created_at > ?"
                             " ORDER BY created_at DESC LIMIT ?", (uid, after, limit))
        else:
            offset = (page - 1) * limit
            # Fetch one extra row so the client can know whether another page exists.
            rows = store.all("SELECT * FROM notifications WHERE user_id = ?"
                             " ORDER BY created_at DESC LIMIT ? OFFSET ?", (uid, limit + 1, offset))
        has_more = len(rows) > limit
        rows = rows[:limit]
        unseen = store.all("SELECT COUNT(*) AS n FROM notifications WHERE seen = 0"
                           " AND user_id = ?", (uid,))
        return self._json({"ok": True, "items": rows,
                           "unseen": unseen[0]["n"] if unseen else 0,
                           "page": page, "limit": limit, "hasMore": has_more,
                           "now": now_iso()})

    if route == "/api/monitors":
        uid = current_user_id()
        return self._json({"ok": True,
            "monitors": store.all("SELECT * FROM monitors WHERE user_id = ?"
                                  " ORDER BY created_at DESC", (uid,)),
            "runs": store.all("SELECT * FROM monitor_runs WHERE user_id = ?"
                              " ORDER BY started_at DESC LIMIT 50", (uid,))})
    return NOT_HANDLED


def post_1(self, route):
    if route == "/api/mocks":
        data = self._read_json()
        uid = current_user_id()
        if data.get("delete"):
            store.run("DELETE FROM mocks WHERE id = ? AND user_id = ?", (data["delete"], uid))
            return self._json({"ok": True})
        mid = data.get("id") or uuid.uuid4().hex
        existing = store.all("SELECT hits, created_at FROM mocks WHERE id = ? AND user_id = ?",
                             (mid, uid))
        if data.get("id") and not existing:
            return self._json({"ok": False, "error": "No such mock."}, 404)
        body = data.get("body") or ""
        try:
            # Store it formatted, so whatever reads it later — this panel, a diff,
            # a colleague looking at the table — gets something readable.
            body = json.dumps(json.loads(body), indent=2, ensure_ascii=False)
        except (TypeError, ValueError):
            pass
        store.upsert("mocks", "id", {
            "id": mid, "name": data.get("name") or data.get("path"),
            "collection_id": data.get("collectionId"), "request_id": data.get("requestId"),
            "method": (data.get("method") or "GET").upper(),
            "path": (data.get("path") or "").lstrip("/"),
            "status": int(data.get("status") or 200),
            "headers": json.dumps(data.get("headers") or {"Content-Type": "application/json"}),
            "body": body, "delay_ms": int(data.get("delayMs") or 0),
            "enabled": 0 if data.get("enabled") is False else 1,
            # An edit must not reset the counter or the creation time.
            "hits": existing[0]["hits"] if existing else 0,
            "user_id": uid,
            "created_at": existing[0]["created_at"] if existing else now_iso()})
        return self._json({"ok": True, "id": mid,
                           "url": "http://%s:%d/mock/%s" % (LAN_IP or "localhost", PORT, data.get("path", ""))})
    return NOT_HANDLED


def post_2(self, route):
    if route == "/api/monitors":
        data = self._read_json()
        uid = current_user_id()
        if data.get("delete"):
            store.run("DELETE FROM monitors WHERE id = ? AND user_id = ?",
                     (data["delete"], uid))
            return self._json({"ok": True})
        if data.get("runNow"):
            rows = store.all("SELECT * FROM monitors WHERE id = ? AND user_id = ?",
                             (data["runNow"], uid))
            if rows:
                run_monitor(rows[0], manual=True)
            return self._json({"ok": True})
        if "toggle" in data:
            store.run("UPDATE monitors SET enabled = ?, next_run_at = ?"
                      " WHERE id = ? AND user_id = ?",
                      (1 if data.get("enabled") else 0,
                       (now_local() + timedelta(
                           seconds=int(data.get("intervalSeconds") or 60))
                        ).isoformat(timespec="seconds"), data["toggle"], uid))
            return self._json({"ok": True})
        mid = data.get("id") or uuid.uuid4().hex
        if data.get("id"):
            owned = store.all("SELECT id FROM monitors WHERE id = ? AND user_id = ?",
                              (mid, uid))
            if not owned:
                return self._json({"ok": False, "error": "No such monitor."}, 404)
        interval = max(15, int(data.get("intervalSeconds") or 3600))
        store.upsert("monitors", "id", {
            "id": mid, "name": data.get("name") or "Monitor",
            "collection_id": data.get("collectionId"),
            "request_ids": json.dumps(data.get("requestIds") or []),
            "environment": data.get("environment"),
            "interval_seconds": interval,
            "delay_ms": int(data.get("delayMs") or 0),
            "retries": int(data.get("retries") or 0),
            "enabled": 0 if data.get("enabled") is False else 1,
            "last_run_at": None,
            "next_run_at": (now_local() +
                            timedelta(seconds=interval)).isoformat(timespec="seconds"),
            "last_status": "waiting", "running": 0, "last_error": None,
            "total_runs": 0, "failing_streak": 0, "user_id": uid, "created_at": now_iso()})
        if data.get("runNow") is None and data.get("startNow"):
            rows = store.all("SELECT * FROM monitors WHERE id = ? AND user_id = ?", (mid, uid))
            if rows:
                run_monitor(rows[0], manual=True)
        return self._json({"ok": True, "id": mid})

    if route == "/api/notifications":
        data = self._read_json()
        uid = current_user_id()
        if data.get("clear"):
            store.run("DELETE FROM notifications WHERE user_id = ?", (uid,))
        else:
            store.run("UPDATE notifications SET seen = 1 WHERE user_id = ?", (uid,))
        return self._json({"ok": True})
    return NOT_HANDLED
