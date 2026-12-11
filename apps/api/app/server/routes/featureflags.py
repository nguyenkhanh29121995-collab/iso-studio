"""V110 — feature flags: the state every page applies, its realtime long-poll, and the admin API.

  GET  /api/feature-flags                 state for this user (+ the registry with ?registry=1 or a stale ?have=<hash>)
  GET  /api/feature-flags/watch?v=&wait=  held until the version differs from v (max 30 s), then the new state
  GET  /api/admin/feature-flags           admins: registry + state + recent changes
  POST /api/admin/feature-flags           admins: {"set": {key: bool}, "adminBypass": bool, "enableAll": bool}
  POST /api/admin/system                  admins (V111): {"set": {<system settings>}} or {"action": "signOutUsers"}

Functions run in the app._legacy namespace (routes/__init__.py: bind)."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route, qs):
    if route == "/api/feature-flags":
        snap = FEATURE_FLAGS.snapshot(current_user())
        have = (qs.get("have") or [""])[0]
        if (qs.get("registry") or [""])[0] in ("1", "true") or (have and have != snap["registryHash"]):
            snap["registry"] = FEATURE_FLAGS.public_registry()
        return self._json(snap)

    if route == "/api/feature-flags/watch":
        version = (qs.get("v") or [""])[0]
        try:
            wait_ms = max(0, min(30000, int((qs.get("wait") or ["25000"])[0])))
        except ValueError:
            wait_ms = 25000
        # V113: also wake when this user's workspace revision differs from the one the page reports (w)
        uid = current_user_id()
        try:
            seen = int((qs.get("w") or [""])[0])
        except (TypeError, ValueError):
            seen = None
        store.workspace_rev(uid)                          # make sure the revision is loaded (cached afterwards)
        moved = (lambda: store._ws_rev.get(uid, seen) != seen) if seen is not None else None
        snap = FEATURE_FLAGS.wait_change(version, wait_ms / 1000.0, current_user(), also=moved)
        if isinstance(snap, dict):
            snap = dict(snap, wsRev=store._ws_rev.get(uid))
        # V111: signed out while waiting (Sign out all users, idle timeout) — the page goes to the sign-in screen now
        token = self._cookie(SESSION_COOKIE)
        if token and not DESKTOP_TOKEN and not studio_mode() and not session_for(token):
            return self._json({"ok": False, "error": "Not signed in.", "authRequired": True}, 401)
        return self._json(snap)

    if route == "/api/admin/feature-flags":
        if not is_admin():
            return self._json({"ok": False, "error": "Only administrators can manage features."}, 403)
        return self._json(FEATURE_FLAGS.admin_snapshot(current_user(), sessions=session_summary()))
    return NOT_HANDLED


def post_1(self, route):
    if route == "/api/admin/feature-flags":
        if not is_admin():
            return self._json({"ok": False, "error": "Only administrators can manage features."}, 403)
        data = self._read_json() or {}
        changes = data.get("set") or {}
        if not isinstance(changes, dict):
            return self._json({"ok": False, "error": "\"set\" must be an object of feature: true/false."}, 400)
        try:
            snap = FEATURE_FLAGS.update({str(k): bool(v) for k, v in changes.items()},
                                        admin_bypass=data.get("adminBypass"),
                                        enable_all=bool(data.get("enableAll")), user=current_user())
        except ValueError as exc:
            return self._json({"ok": False, "error": str(exc)}, 400)
        snap["sessions"] = session_summary()
        return self._json(snap)

    if route == "/api/admin/system":                     # V111: maintenance, announcement, access, limits…
        if not is_admin():
            return self._json({"ok": False, "error": "Only administrators can change system settings."}, 403)
        data = self._read_json() or {}
        if data.get("action") == "signOutUsers":
            n = sign_out_non_admins()
            FEATURE_FLAGS.note_action("signOutUsers", current_user(), count=n)
            snap = FEATURE_FLAGS.admin_snapshot(current_user(), sessions=session_summary())
            snap["signedOut"] = n
            return self._json(snap)
        try:
            snap = FEATURE_FLAGS.update_system(data.get("set") or {}, current_user())
        except ValueError as exc:
            return self._json({"ok": False, "error": str(exc)}, 400)
        snap["sessions"] = session_summary()
        return self._json(snap)
    return NOT_HANDLED
