"""Routes for /api/history… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.

Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as
`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch
matched the route."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route, qs):
    if route == "/api/history/search":
        like = "%%%s%%" % (qs.get("q") or [""])[0].lower()
        method = (qs.get("method") or [""])[0].upper()
        status = (qs.get("status") or [""])[0]
        sql = ("SELECT id, method, url, status, time_ms, created_at FROM history"
               " WHERE user_id = ? AND (lower(url) LIKE ? OR lower(method) LIKE ?)")
        args = [current_user_id(), like, like]
        if method:
            sql += " AND method = ?"; args.append(method)
        if status:
            sql += " AND status >= ? AND status < ?"
            args += [int(status), int(status) + 100]
        sql += " ORDER BY created_at DESC LIMIT 300"
        return self._json({"ok": True, "items": store.all(sql, tuple(args))})

    if route == "/api/history/export":
        rows = store.all("SELECT method, url, status, time_ms, req_headers, req_body,"
                         " res_headers, res_body, created_at FROM history"
                         " WHERE user_id = ? ORDER BY created_at DESC LIMIT 500",
                         (current_user_id(),))
        payload = json.dumps(rows, indent=2).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Disposition", 'attachment; filename="history.json"')
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        return self.wfile.write(payload)
    return NOT_HANDLED


def get_2(self, route, qs):
    if route == "/api/history/request":
        one = lambda k: (qs.get(k) or [""])[0]
        try:
            limit = int(one("limit") or 30)
        except ValueError:
            limit = 30
        try:
            page = store.request_history(one("key") or None, one("method") or None, one("url") or None,
                                         limit=limit, cursor=one("cursor") or None)
        except Exception:                                  # noqa: BLE001 — not migrated yet
            page = store.request_history(None, one("method") or None, one("url") or None,
                                         limit=limit, cursor=one("cursor") or None, tagged=False) if one("url") else \
                {"items": [], "hasMore": False, "nextCursor": None}
        return self._json(dict(ok=True, **page))
    return NOT_HANDLED


def get_3(self, route, qs):
    if route in ("/api/history/timeline", "/api/history/days"):
        flt = {k: (qs.get(k) or [""])[0] for k in ("q", "method", "status", "kind")}
        if route == "/api/history/days":
            return self._json({"ok": True, "days": store.history_days(flt)})
        try:
            limit = int((qs.get("limit") or ["50"])[0])
        except (TypeError, ValueError):
            limit = 50
        page = store.history_timeline(flt, limit=limit, cursor=(qs.get("cursor") or [""])[0] or None,
                                      day=(qs.get("day") or [""])[0] or None)
        return self._json(dict(ok=True, **page))
    if route == "/api/history":
        try:
            limit = int((qs.get("limit") or ["100"])[0])
        except (TypeError, ValueError):
            limit = 100
        before = (qs.get("before") or [""])[0] or None
        # store.history() clamps to 500; ask for at most 499 so the +1 probe that
        # decides hasMore is never clamped away (limit=500 used to report hasMore=False).
        limit = max(1, min(limit, 499))
        rows = store.history(limit=limit + 1, before=before)
        has_more = len(rows) > limit
        rows = rows[:limit]
        next_cursor = rows[-1].get("created_at") if has_more and rows else None
        return self._json({"ok": True, "items": rows, "hasMore": has_more,
                           "nextCursor": next_cursor})
    if route.startswith("/api/history/") and route not in ("/api/history/search", "/api/history/export",
                                                           "/api/history/timeline", "/api/history/days",
                                                           "/api/history/request"):
        hid = route.rsplit("/", 1)[-1]
        uid = current_user_id()
        rows = store.all("SELECT id, method, url, status, time_ms, req_headers, req_body,"
                         " res_headers, res_body, created_at FROM history"
                         " WHERE id = ? AND user_id = ?", (hid, uid))
        if not rows:
            return self._json({"ok": False, "error": "That history entry is gone."}, 404)
        row = rows[0]
        for key in ("req_headers", "res_headers"):
            try:
                row[key] = json.loads(row.get(key) or "{}")
            except (TypeError, ValueError):
                row[key] = {}
        return self._json({"ok": True, "entry": row})
    return NOT_HANDLED


def post_1(self, route):
    if route == "/api/history/bulk-delete":
        data = self._read_json() or {}
        try:
            removed = store.history_bulk_delete(ids=data.get("ids"), run_ids=data.get("runIds"),
                                                day=data.get("day") or None, flt=data.get("filter") or {})
        except ValueError as exc:
            return self._json({"ok": False, "error": str(exc)}, 400)
        return self._json({"ok": True, "removed": removed})
    return NOT_HANDLED
