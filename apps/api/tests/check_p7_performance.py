from __future__ import annotations

import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.services.observability_runtime import RuntimeObservability
from app.services.performance_baseline import PerformanceThresholds, evaluate_runtime, recommended_runtime


def check_gate_pass_and_fail():
    obs = RuntimeObservability(sample_limit=100, event_limit=50)
    for value in (1, 2, 3, 4, 5):
        obs.observe("request.queue_wait_ms", value)
        obs.observe("db.read_ms", value)
    snap = {"accepted": 100, "rejected": 0}
    good = evaluate_runtime(obs.snapshot(), snap, snap, snap,
                            PerformanceThresholds(request_queue_p95_ms=10, db_read_p95_ms=10))
    assert good["status"] == "pass", good
    bad = evaluate_runtime(obs.snapshot(), {"accepted": 1, "rejected": 2}, None, None,
                           PerformanceThresholds(request_queue_p95_ms=1, rejected_ratio_max=0.01))
    assert bad["status"] == "fail", bad
    print("PASS performance gate pass/fail")


def check_recommendation():
    sqlite = recommended_runtime(cpu_count=8, storage_kind="sqlite")
    postgres = recommended_runtime(cpu_count=8, storage_kind="postgres")
    assert sqlite["recommended"]["API_WORKSPACE_REQUEST_WORKERS"] >= 4
    assert sqlite["recommended"]["API_WORKSPACE_PERSIST_WORKERS"] == 1
    assert postgres["recommended"]["API_WORKSPACE_PG_POOL_MAX"] >= 6
    print("PASS runtime sizing recommendation")


def check_cli_smoke():
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        output = Path(td) / "report.json"
        proc = subprocess.run([
            sys.executable, str(ROOT / "tools" / "perf_baseline.py"),
            "--workers", "4", "--queue", "12", "--tasks", "12", "--task-ms", "2",
            "--rounds", "1", "--sqlite-seconds", "0.2", "--soak-seconds", "0.5",
            "--json", str(output), "--no-gate",
        ], cwd=ROOT, capture_output=True, text=True, timeout=30)
        assert proc.returncode == 0, proc.stderr + proc.stdout
        data = output.read_text(encoding="utf-8")
        assert '"load"' in data and '"sqlite"' in data and '"soak"' in data and '"gate"' in data
    print("PASS synthetic load/soak CLI")


def check_runtime_wiring():
    source = (__import__("sys").path.insert(0, str(ROOT / "tests")) or __import__("_source").server_source(ROOT))
    assert 'route == "/api/performance/baseline"' in source
    assert '"databaseConcurrency"' in source
    assert 'db.pool_wait_ms' in source
    assert 'db.pool_exhausted' in source
    print("PASS runtime performance wiring")


if __name__ == "__main__":
    checks = [check_gate_pass_and_fail, check_recommendation, check_cli_smoke, check_runtime_wiring]
    for check in checks:
        check()
    print(f"P7 performance: {len(checks)}/{len(checks)} PASS")
