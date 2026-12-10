"""Routes for /api/search… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.

Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as
`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch
matched the route."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route, qs):
    if route == "/api/search":
        return self._json({"ok": True, **workspace_search((qs.get("q") or [""])[0])})

    if route == "/api/global-search":
        return self._json({"ok": True, **global_search((qs.get("q") or [""])[0])})
    return NOT_HANDLED
