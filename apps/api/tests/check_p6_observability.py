from __future__ import annotations

import json
import os
import sqlite3
import tempfile
import sys
import time
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services.application_data import ApplicationDataPaths
from app.services.diagnostics import DiagnosticsService
from app.services.observability_runtime import RuntimeObservability
from app.services.retention import RetentionService


class SQLiteStore:
    kind = "sqlite"
    def __init__(self, path: str):
        self.conn = sqlite3.connect(path)
        self.conn.row_factory = sqlite3.Row
    def all(self, sql, params=()):
        cur = self.conn.execute(sql, params)
        return [dict(r) for r in cur.fetchall()]
    def run(self, sql, params=()):
        self.conn.execute(sql, params); self.conn.commit()


def check_percentiles():
    obs = RuntimeObservability(sample_limit=100, event_limit=10)
    for value in range(1, 101):
        obs.observe("request.remote_ms", value)
    snap = obs.snapshot()
    metric = snap["metrics"]["request.remote_ms"]
    assert metric["count"] == 100
    assert 49 <= metric["p50"] <= 51
    assert 94 <= metric["p95"] <= 96
    assert 98 <= metric["p99"] <= 100
    print("PASS percentile p50/p95/p99")


def check_bounded_events():
    obs = RuntimeObservability(sample_limit=100, event_limit=50)
    for i in range(80):
        obs.event("request.completed", index=i, authorization="secret")
    events = obs.snapshot(include_events=True)["recentEvents"]
    assert len(events) == 50
    assert events[-1]["index"] == 79
    assert "authorization" not in events[-1]
    print("PASS bounded/redacted runtime events")


def check_retention():
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        store = SQLiteStore(os.path.join(td, "retention.db"))
        tables = [
            ("history", "created_at"), ("metrics_samples", "created_at"),
            ("access_log", "created_at"), ("engineering_audit", "created_at"),
            ("monitor_events", "created_at"), ("workflow_debug_snapshots", "created_at"),
        ]
        for table, col in tables:
            store.run(f"CREATE TABLE {table}(id TEXT PRIMARY KEY, {col} TEXT)")
        store.run("CREATE TABLE execution_traces(id TEXT PRIMARY KEY, started_at TEXT)")
        store.run("CREATE TABLE execution_spans(id TEXT PRIMARY KEY, trace_id TEXT)")
        old = "2020-01-01T00:00:00+07:00"; new = "2099-01-01T00:00:00+07:00"
        for table, col in tables:
            store.run(f"INSERT INTO {table}(id,{col}) VALUES(?,?)", (table+"-old", old))
            store.run(f"INSERT INTO {table}(id,{col}) VALUES(?,?)", (table+"-new", new))
        store.run("INSERT INTO execution_traces(id,started_at) VALUES(?,?)", ("old-trace", old))
        store.run("INSERT INTO execution_traces(id,started_at) VALUES(?,?)", ("new-trace", new))
        store.run("INSERT INTO execution_spans(id,trace_id) VALUES(?,?)", ("old-span", "old-trace"))
        paths = ApplicationDataPaths.from_env(td).ensure()
        result = RetentionService(store, paths).run_once()
        assert result["deleted"]["history"] == 1
        assert not store.all("SELECT * FROM execution_spans WHERE trace_id='old-trace'")
        assert store.all("SELECT * FROM execution_traces WHERE id='new-trace'")
        print("PASS retention cleanup + trace span cleanup")


def check_diagnostic_bundle():
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        paths = ApplicationDataPaths.from_env(td).ensure()
        paths.logs.joinpath("workspace.log").write_text("Authorization: Bearer abcdefghijklmnopqrstuvwxyz\npassword=supersecret\nOK\n", encoding="utf-8")
        item = DiagnosticsService(paths, "test").export(None, runtime={"request": {"active": 2}}, retention={"lastRun": None})
        with zipfile.ZipFile(item["path"]) as zf:
            names = set(zf.namelist())
            for expected in ("manifest.json", "runtime.json", "observability.json", "retention.json"):
                assert expected in names
            log = zf.read("logs/workspace.log").decode()
            assert "abcdefghijklmnopqrstuvwxyz" not in log
            assert "supersecret" not in log
            assert "REDACTED" in log
            manifest = json.loads(zf.read("manifest.json"))
            assert manifest["format"] == 2 and manifest["redacted"] is True
        print("PASS diagnostic bundle v2 + redaction")


def check_wiring():
    source = __import__("sys").path.insert(0, "tests") or __import__("_source").server_source()
    assert 'route == "/api/observability"' in source
    assert 'route == "/api/maintenance/retention/run"' in source
    assert 'OBSERVABILITY.observe("db.read_ms"' in source
    assert 'OBSERVABILITY.observe("request.remote_ms"' in source
    print("PASS API/DB/request observability wiring")


if __name__ == "__main__":
    checks = [check_percentiles, check_bounded_events, check_retention, check_diagnostic_bundle, check_wiring]
    for check in checks:
        check()
    print(f"P6 observability: {len(checks)}/{len(checks)} PASS")
