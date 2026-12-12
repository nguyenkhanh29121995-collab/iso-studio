"""Routes for /api/knowledge…: read the request, call the Knowledge use case, answer in JSON. No SQL and no
files here (application/knowledge.py, infrastructure/knowledge_*.py).

Unlike the other route groups, this one does not run in _legacy.py's globals (it is not in routes.GROUPS).
What it needs is given to install() by the composition: the service, and how to know who is signed in."""
from . import NOT_HANDLED
from ...application.knowledge import KnowledgeError, KnowledgeService

_service: KnowledgeService | None = None
_current_user_id = None


def install(service, current_user_id):
    global _service, _current_user_id
    _service, _current_user_id = service, current_user_id


def _answer(self, fn):
    try:
        return self._json({"ok": True, **fn()})
    except KnowledgeError as e:
        return self._json({"ok": False, "error": str(e)}, e.status)


GET_ROUTES = ("/api/knowledge/notes", "/api/knowledge/vault", "/api/knowledge/graph", "/api/knowledge/links")


def get_1(self, route, qs):
    if route not in GET_ROUTES:
        return NOT_HANDLED
    uid = _current_user_id()
    if route == "/api/knowledge/notes":
        return _answer(self, lambda: {"notes": _service.list_notes(uid)})
    if route == "/api/knowledge/vault":
        return _answer(self, lambda: _service.vault_files(uid))
    if route == "/api/knowledge/graph":
        root = str((qs.get("noteId") or [""])[0] or "").strip() or None
        return _answer(self, lambda: _service.graph(uid, root))
    return _answer(self, lambda: {"links": _service.list_links(uid)})


def post_1(self, route):
    if route not in ("/api/knowledge/notes", "/api/knowledge/vault", "/api/knowledge/links"):
        return NOT_HANDLED
    data = self._read_json()
    uid = _current_user_id()
    if route == "/api/knowledge/notes":
        if data.get("delete"):
            nid = str(data["delete"])
            return _answer(self, lambda: (_service.delete_note(uid, nid), {"deletedId": nid})[1])
        return _answer(self, lambda: {"id": _service.save_note(uid, data)})
    if route == "/api/knowledge/vault":
        if not data.get("sync"):
            return self._json({"ok": False, "error": "Use sync=true to import Markdown."}, 400)
        return _answer(self, lambda: _service.sync_vault(uid))
    if data.get("delete"):
        return _answer(self, lambda: (_service.delete_link(uid, data["delete"]), {})[1])
    return _answer(self, lambda: {"id": _service.save_link(uid, data)})
