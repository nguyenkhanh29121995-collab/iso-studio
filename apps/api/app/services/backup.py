from __future__ import annotations

import os
import re
import shutil
import sqlite3
import tempfile
import time
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .application_data import ApplicationDataPaths


class BackupError(RuntimeError):
    pass


_SAFE_REASON = re.compile(r"[^a-z0-9_-]+")


class BackupService:
    """Consistent SQLite backup/restore with validation and retention."""

    RETENTION = {"daily": 7, "weekly": 4, "migration": 3, "update": 3, "manual": 20, "restore": 3, "import": 3}

    def __init__(self, paths: ApplicationDataPaths):
        self.paths = paths.ensure()

    @staticmethod
    def _connect(path: Path) -> sqlite3.Connection:
        return sqlite3.connect(str(path), timeout=15)

    @staticmethod
    def _replace_with_retry(source: Path, target: Path, attempts: int = 8) -> None:
        """Atomically replace *target*, tolerating short-lived Windows file locks."""
        last_error: OSError | None = None
        for attempt in range(attempts):
            try:
                os.replace(source, target)
                return
            except PermissionError as exc:
                last_error = exc
                if attempt >= attempts - 1:
                    break
                time.sleep(0.05 * (attempt + 1))
        if last_error is not None:
            raise last_error

    @staticmethod
    def _unlink_best_effort(path: Path, attempts: int = 5) -> None:
        """Cleanup must never mask the original backup/restore exception."""
        for attempt in range(attempts):
            try:
                path.unlink(missing_ok=True)
                return
            except PermissionError:
                if attempt >= attempts - 1:
                    return
                time.sleep(0.05 * (attempt + 1))
            except OSError:
                return

    def integrity_check(self, path: Path | None = None) -> tuple[bool, str]:
        target = Path(path or self.paths.database)
        if not target.exists():
            return True, "database does not exist yet"
        try:
            # sqlite3.Connection.__exit__ commits/rolls back but does NOT close
            # the handle. Explicit closing is required for Windows file semantics.
            with closing(self._connect(target)) as con:
                row = con.execute("PRAGMA integrity_check").fetchone()
            message = str(row[0] if row else "unknown")
            return message.lower() == "ok", message
        except Exception as exc:
            return False, str(exc)

    def create(self, reason: str = "manual", source: Path | None = None) -> dict[str, Any]:
        source = Path(source or self.paths.database)
        if not source.exists():
            raise BackupError("workspace.db does not exist yet")
        ok, detail = self.integrity_check(source)
        if not ok:
            raise BackupError(f"Refusing to back up a database that failed integrity_check: {detail}")
        safe_reason = _SAFE_REASON.sub("-", reason.lower()).strip("-") or "manual"
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")
        target = self.paths.backups / f"workspace-{stamp}-{safe_reason}.db"
        tmp = target.with_suffix(".tmp")
        try:
            # IMPORTANT: sqlite Connection context manager does not close the file.
            # Keep both handles inside explicit closing() blocks so Windows can rename
            # the temporary backup immediately after sqlite3_backup finishes.
            with closing(self._connect(source)) as src, closing(self._connect(tmp)) as dst:
                src.backup(dst)
                dst.commit()
            self._replace_with_retry(tmp, target)
            self.prune(safe_reason)
            return {"path": str(target), "name": target.name, "reason": safe_reason,
                    "size": target.stat().st_size, "createdAt": datetime.now(timezone.utc).isoformat()}
        finally:
            self._unlink_best_effort(tmp)

    def list(self) -> list[dict[str, Any]]:
        rows = []
        for path in sorted(self.paths.backups.glob("workspace-*.db"), key=lambda p: p.stat().st_mtime, reverse=True):
            stat = path.stat()
            rows.append({"path": str(path), "name": path.name, "size": stat.st_size,
                         "modifiedAt": datetime.fromtimestamp(stat.st_mtime, timezone.utc).isoformat()})
        return rows

    def ensure_periodic(self) -> list[dict[str, Any]]:
        """Create bounded automatic daily/weekly safety copies when due."""
        created: list[dict[str, Any]] = []
        if not self.paths.database.exists():
            return created
        now = datetime.now(timezone.utc)
        by_reason: dict[str, list[Path]] = {}
        for reason in ("daily", "weekly"):
            by_reason[reason] = sorted(self.paths.backups.glob(f"workspace-*-{reason}.db"), key=lambda p: p.stat().st_mtime, reverse=True)
        daily_due = not by_reason["daily"] or (now.timestamp() - by_reason["daily"][0].stat().st_mtime) >= 24 * 3600
        weekly_due = not by_reason["weekly"] or (now.timestamp() - by_reason["weekly"][0].stat().st_mtime) >= 7 * 24 * 3600
        if daily_due:
            created.append(self.create("daily"))
        if weekly_due:
            created.append(self.create("weekly"))
        return created

    def prune(self, reason: str) -> None:
        keep = self.RETENTION.get(reason, 10)
        matches = sorted(self.paths.backups.glob(f"workspace-*-{reason}.db"), key=lambda p: p.stat().st_mtime, reverse=True)
        for old in matches[keep:]:
            old.unlink(missing_ok=True)

    def restore(self, selected: str | os.PathLike[str]) -> dict[str, Any]:
        source = Path(selected).expanduser().resolve()
        if not source.exists() or not source.is_file():
            raise BackupError("Selected backup does not exist")
        ok, detail = self.integrity_check(source)
        if not ok:
            raise BackupError(f"Selected backup failed integrity_check: {detail}")
        current_backup = None
        if self.paths.database.exists():
            current_backup = self.create("restore")
        fd, tmp_name = tempfile.mkstemp(prefix="workspace-restore-", suffix=".db", dir=self.paths.root)
        os.close(fd)
        tmp = Path(tmp_name)
        try:
            shutil.copy2(source, tmp)
            ok, detail = self.integrity_check(tmp)
            if not ok:
                raise BackupError(f"Restored copy failed integrity_check: {detail}")
            self._replace_with_retry(tmp, self.paths.database)
        finally:
            self._unlink_best_effort(tmp)
        return {"restored": str(source), "safetyBackup": current_backup}
