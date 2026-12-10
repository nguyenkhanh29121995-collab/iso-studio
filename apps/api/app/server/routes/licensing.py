"""Routes for /api/licensing… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.

Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as
`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch
matched the route."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route):
    if route == "/api/product/health":
        from .services.backup import BackupService
        from .services.license import LicenseService
        integrity_ok, integrity_message = BackupService(APP_PATHS).integrity_check()
        migrations = []
        try:
            migrations = store.all("SELECT version,name,applied_at,checksum,execution_status FROM schema_migrations ORDER BY version")
        except Exception:
            pass
        return self._json({"ok": True, "version": "1.0.0", "storage": store.kind,
                           "dataDir": str(APP_PATHS.root), "databaseIntegrity": {"ok": integrity_ok, "message": integrity_message},
                           "migrations": migrations, "license": LicenseService(APP_PATHS).status(),
                           "runtime": _request_capacity_snapshot(),
                           "observability": OBSERVABILITY.snapshot(include_events=False),
                           "retention": RETENTION_SERVICE.snapshot() if RETENTION_SERVICE is not None else None})
    return NOT_HANDLED


def get_2(self, route):
    if route == "/api/license/status":
        from .services.license import LicenseService
        return self._json({"ok": True, "license": LicenseService(APP_PATHS).status()})
    return NOT_HANDLED


def get_3(self, route):
    if route == "/api/features":
        counts = {}
        uid = current_user_id()
        for table in ("collection_versions", "mocks", "scripts",
                      "variables", "monitors", "monitor_runs"):
            counts[table] = store.all("SELECT COUNT(*) AS count FROM %s WHERE user_id = ?"
                                      % table, (uid,))[0]["count"]
        return self._json({"ok": True, "counts": counts})
    return NOT_HANDLED


def post_1(self, route):
    if route in ("/api/license/activate", "/api/license/import", "/api/license/deactivate"):
        license_gate_reset()                               # V109: the write gate re-reads the license next time
    if route == "/api/license/activate":
        from .services.license import LicenseService
        data = self._read_json()
        try:
            state = LicenseService(APP_PATHS).activate(str(data.get("licenseKey") or "").strip())
            return self._json({"ok": True, "license": state})
        except Exception as exc:
            return self._json({"ok": False, "error": str(exc)}, 400)

    if route == "/api/license/import":
        from .services.license import LicenseService
        data = self._read_json() or {}
        try:
            state = LicenseService(APP_PATHS).import_entitlement(str(data.get("license") or ""))
            return self._json({"ok": True, "license": state})
        except Exception as exc:                       # noqa: BLE001
            return self._json({"ok": False, "error": str(exc)}, 400)

    if route == "/api/license/deactivate":
        from .services.license import LicenseService
        return self._json({"ok": True, "license": LicenseService(APP_PATHS).deactivate()})
    return NOT_HANDLED
