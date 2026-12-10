from __future__ import annotations

import json
import os
import platform
import re
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .application_data import ApplicationDataPaths
from .backup import BackupService
from .observability_runtime import OBSERVABILITY

_SECRET_RE = re.compile(r"(?i)(authorization|api[-_]?key|access[-_]?token|refresh[-_]?token|password|cookie|secret)(\s*[:=]\s*)([^\s,;]+)")
_BEARER_RE = re.compile(r"(?i)Bearer\s+[A-Za-z0-9._~+/=-]{8,}")


def redact(text: str) -> str:
    # Redact bearer values before generic Authorization handling; otherwise the
    # generic pattern could consume only the word "Bearer" and leave the token.
    text = _BEARER_RE.sub("Bearer ***REDACTED***", text)
    return _SECRET_RE.sub(lambda m: f"{m.group(1)}{m.group(2)}***REDACTED***", text)


class DiagnosticsService:
    def __init__(self, paths: ApplicationDataPaths, app_version: str = "1.0.0"):
        self.paths = paths.ensure(); self.app_version = app_version

    def export(self, store=None, runtime=None, retention=None) -> dict[str, Any]:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
        target = self.paths.diagnostics / f"diagnostic-{stamp}.zip"
        integrity = BackupService(self.paths).integrity_check()
        migrations = []
        if store is not None:
            try: migrations = store.all("SELECT version,name,applied_at,checksum,execution_status FROM schema_migrations ORDER BY version")
            except Exception: migrations = []
        system = {"platform": platform.platform(), "macOSVersion": platform.mac_ver()[0], "architecture": platform.machine(), "python": sys.version.split()[0]}
        application = {"version": self.app_version, "dataDir": str(self.paths.root), "generatedAt": datetime.now(timezone.utc).isoformat()}
        counts = {}
        if store is not None:
            for table in ("history", "metrics_samples", "access_log", "execution_traces", "monitor_events"):
                try:
                    rows = store.all(f"SELECT COUNT(*) AS n FROM {table}")
                    counts[table] = int((rows[0] if rows else {}).get("n") or 0)
                except Exception:
                    pass
        database = {"integrityOk": integrity[0], "integrityMessage": integrity[1], "migrations": migrations, "rowCounts": counts}
        observability = OBSERVABILITY.snapshot(include_events=True)
        runtime = runtime or {}
        retention = retention or {}
        max_log_bytes = max(65536, int(os.getenv("API_WORKSPACE_DIAGNOSTIC_LOG_BYTES", "1048576")))
        manifest = {
            "format": 2, "generatedAt": application["generatedAt"],
            "redacted": True, "logTailBytes": max_log_bytes,
            "files": ["system.json", "application.json", "database.json", "runtime.json", "observability.json", "retention.json"],
        }
        with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("manifest.json", json.dumps(manifest, indent=2))
            zf.writestr("system.json", json.dumps(system, indent=2))
            zf.writestr("application.json", json.dumps(application, indent=2))
            zf.writestr("database.json", json.dumps(database, indent=2, default=str))
            zf.writestr("runtime.json", json.dumps(runtime, indent=2, default=str))
            zf.writestr("observability.json", json.dumps(observability, indent=2, default=str))
            zf.writestr("retention.json", json.dumps(retention, indent=2, default=str))
            seen = set()
            for log_dir in (self.paths.logs, self.paths.root):
                for p in log_dir.glob("*.log"):
                    if p.resolve() in seen:
                        continue
                    seen.add(p.resolve())
                    try:
                        raw = p.read_bytes()
                        raw = raw[-max_log_bytes:]
                        text = raw.decode("utf-8", errors="replace")
                        zf.writestr(f"logs/{p.name}", redact(text))
                    except Exception:
                        pass
        return {"path": str(target), "name": target.name, "size": target.stat().st_size, "format": 2}
