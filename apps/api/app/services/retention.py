from __future__ import annotations

import os
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from .observability_runtime import OBSERVABILITY


class RetentionService:
    """Best-effort bounded retention for operational data.

    Cleanup is intentionally incremental and infrequent. Failure to delete stale
    data must never stop the application or a user request.
    """

    # V103: 0 = keep forever. "runs" (Collection Runner results) were never cleaned up before; they stay
    # forever unless the admin picks a period in Settings › Data Safety › Data retention.
    DEFAULT_DAYS = {
        "history": 30,
        "runs": 0,
        "metrics_samples": 14,
        "access_log": 7,
        "execution_traces": 14,
        "engineering_audit": 30,
        "monitor_events": 30,
        "workflow_debug_snapshots": 14,
    }

    LABELS = {
        "history": "Request history",
        "runs": "Collection runs (results)",
        "monitor_events": "Monitor results",
        "execution_traces": "Execution traces",
        "workflow_debug_snapshots": "Flow debugger snapshots",
        "metrics_samples": "Performance metrics",
        "engineering_audit": "Engineering audit log",
        "access_log": "Server access log",
    }
    TIME_COLUMN = {"runs": "started_at", "execution_traces": "started_at"}
    POLICY_KEY = "__retention_policy__"
    CHOICES = (0, 1, 3, 7, 14, 30, 60, 90, 180, 365)

    def __init__(self, store, paths=None):
        self.store = store
        self.paths = paths
        self.interval_seconds = max(60, int(os.getenv("API_WORKSPACE_RETENTION_INTERVAL_SECONDS", "1800")))
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._lock = threading.Lock()
        self.last_run: dict[str, Any] | None = None

    def _env_days(self, table: str):
        raw = os.getenv("API_WORKSPACE_RETENTION_%s_DAYS" % table.upper())
        try:
            return max(0, int(raw)) if raw not in (None, "") else None
        except ValueError:
            return None

    def stored_policy(self) -> dict[str, int]:
        """V103: what the admin chose in Settings (workspace_settings row, app-wide)."""
        import json
        try:
            rows = self.store.all("SELECT value FROM workspace_settings WHERE name = ?", (self.POLICY_KEY,))
            data = json.loads(rows[0]["value"]) if rows and rows[0].get("value") else {}
            return {k: max(0, int(v)) for k, v in data.items() if k in self.DEFAULT_DAYS}
        except Exception:
            return {}

    def save_policy(self, policy: dict) -> dict[str, int]:
        import json
        clean = {}
        for k, v in (policy or {}).items():
            if k not in self.DEFAULT_DAYS:
                continue
            try:
                n = int(v)
            except (TypeError, ValueError):
                continue
            if n < 0 or n > 3650:
                raise ValueError("%s: days must be 0 (keep forever) to 3650" % k)
            clean[k] = n
        merged = dict(self.stored_policy()); merged.update(clean)
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        if self.store.all("SELECT name FROM workspace_settings WHERE name = ?", (self.POLICY_KEY,)):
            self.store.run("UPDATE workspace_settings SET value = ?, updated_at = ? WHERE name = ?",
                           (json.dumps(merged), now, self.POLICY_KEY))
        else:
            self.store.run("INSERT INTO workspace_settings (name, value, updated_at) VALUES (?,?,?)",
                           (self.POLICY_KEY, json.dumps(merged), now))
        return merged

    def _days(self, table: str) -> int:
        """Days to keep; 0 = forever. Environment variable > Settings > default."""
        env = self._env_days(table)
        if env is not None:
            return env
        stored = self.stored_policy()
        if table in stored:
            return stored[table]
        return int(self.DEFAULT_DAYS.get(table, 30))

    def stats(self) -> list[dict[str, Any]]:
        """Rows and oldest entry per category, for the Settings page."""
        out = []
        for table, label in self.LABELS.items():
            col = self.TIME_COLUMN.get(table, "created_at")
            row = {"key": table, "label": label, "days": self._days(table), "default": self.DEFAULT_DAYS.get(table, 30),
                   "env": self._env_days(table) is not None, "rows": None, "oldest": None}
            try:
                r = self.store.all(f"SELECT COUNT(*) AS n, MIN({col}) AS oldest FROM {table}")
                if r:
                    row["rows"] = int(r[0].get("n") or 0); row["oldest"] = r[0].get("oldest")
            except Exception:
                pass
            out.append(row)
        return out

    @staticmethod
    def _cutoff(days: int) -> str:
        # Workspace timestamps are normalized to Asia/Ho_Chi_Minh so lexical SQL
        # comparisons stay valid across SQLite and PostgreSQL.
        local_tz = ZoneInfo(os.getenv("API_WORKSPACE_TIMEZONE", "Asia/Ho_Chi_Minh"))
        return (datetime.now(local_tz) - timedelta(days=days)).isoformat(timespec="seconds")

    def _cleanup_table(self, table: str, column: str) -> int:
        if self._days(table) <= 0:
            return 0                               # keep forever
        cutoff = self._cutoff(self._days(table))
        try:
            before = self.store.all(f"SELECT COUNT(*) AS n FROM {table} WHERE {column} < ?", (cutoff,))
            count = int((before[0] if before else {}).get("n") or 0)
            if count:
                self.store.run(f"DELETE FROM {table} WHERE {column} < ?", (cutoff,))
            return count
        except Exception:
            return 0

    def _cleanup_files(self, directory: Path, pattern: str, keep: int, max_age_days: int) -> int:
        if not directory.exists():
            return 0
        files = sorted(directory.glob(pattern), key=lambda p: p.stat().st_mtime, reverse=True)
        cutoff = time.time() - max_age_days * 86400
        removed = 0
        for idx, path in enumerate(files):
            if idx < keep and path.stat().st_mtime >= cutoff:
                continue
            try:
                path.unlink()
                removed += 1
            except OSError:
                pass
        return removed

    def run_once(self) -> dict[str, Any]:
        started = time.perf_counter()
        trace_cutoff = self._cutoff(self._days("execution_traces") or 36500)
        try:
            old_traces = self.store.all("SELECT COUNT(*) AS n FROM execution_traces WHERE started_at < ?", (trace_cutoff,))
            trace_count = int((old_traces[0] if old_traces else {}).get("n") or 0) if self._days("execution_traces") > 0 else 0
            if trace_count:
                self.store.run("DELETE FROM execution_spans WHERE trace_id IN (SELECT id FROM execution_traces WHERE started_at < ?)", (trace_cutoff,))
                self.store.run("DELETE FROM execution_traces WHERE started_at < ?", (trace_cutoff,))
        except Exception:
            trace_count = 0
        runs_deleted = 0
        if self._days("runs") > 0:                  # V103: Collection Runner results, items first
            run_cutoff = self._cutoff(self._days("runs"))
            try:
                old = self.store.all("SELECT COUNT(*) AS n FROM runs WHERE started_at < ?", (run_cutoff,))
                runs_deleted = int((old[0] if old else {}).get("n") or 0)
                if runs_deleted:
                    self.store.run("DELETE FROM run_items WHERE run_id IN (SELECT id FROM runs WHERE started_at < ?)", (run_cutoff,))
                    self.store.run("DELETE FROM runs WHERE started_at < ?", (run_cutoff,))
            except Exception:
                runs_deleted = 0
        deleted = {
            "runs": runs_deleted,
            "history": self._cleanup_table("history", "created_at"),
            "metrics": self._cleanup_table("metrics_samples", "created_at"),
            "accessLog": self._cleanup_table("access_log", "created_at"),
            "executionTraces": trace_count,
            "engineeringAudit": self._cleanup_table("engineering_audit", "created_at"),
            "monitorEvents": self._cleanup_table("monitor_events", "created_at"),
            "workflowDebugSnapshots": self._cleanup_table("workflow_debug_snapshots", "created_at"),
        }
        if self.paths is not None:
            try:
                deleted["diagnosticFiles"] = self._cleanup_files(self.paths.diagnostics, "diagnostic-*.zip", 10, 30)
            except Exception:
                deleted["diagnosticFiles"] = 0
            try:
                deleted["recoveryFiles"] = self._cleanup_files(self.paths.recovery, "*", 20, 14)
            except Exception:
                deleted["recoveryFiles"] = 0
        elapsed = round((time.perf_counter() - started) * 1000, 2)
        result = {"at": datetime.now(timezone.utc).isoformat(), "deleted": deleted, "durationMs": elapsed}
        with self._lock:
            self.last_run = result
        OBSERVABILITY.observe("retention.run_ms", elapsed)
        OBSERVABILITY.increment("retention.runs")
        return result

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            return {
                "intervalSeconds": self.interval_seconds,
                "policyDays": {table: self._days(table) for table in self.DEFAULT_DAYS},
                "choices": list(self.CHOICES),
                "lastRun": self.last_run,
            }

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        def loop():
            # Delay initial cleanup so startup remains responsive.
            if self._stop.wait(min(30, self.interval_seconds)):
                return
            while not self._stop.is_set():
                try:
                    self.run_once()
                except Exception:
                    OBSERVABILITY.increment("retention.failures")
                if self._stop.wait(self.interval_seconds):
                    break
        self._thread = threading.Thread(target=loop, daemon=True, name="api-retention")
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
