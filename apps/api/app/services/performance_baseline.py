from __future__ import annotations

import os
import platform
import threading
from dataclasses import dataclass
from typing import Any


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, str(default)))
    except (TypeError, ValueError):
        return float(default)


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except (TypeError, ValueError):
        return int(default)


@dataclass(frozen=True)
class PerformanceThresholds:
    request_queue_p95_ms: float = 50.0
    request_worker_p95_ms: float = 30_000.0
    db_read_p95_ms: float = 50.0
    db_write_p95_ms: float = 100.0
    persistence_queue_p95_ms: float = 250.0
    ai_queue_p95_ms: float = 1_000.0
    rejected_ratio_max: float = 0.01

    @classmethod
    def from_env(cls) -> "PerformanceThresholds":
        return cls(
            request_queue_p95_ms=_env_float("API_WORKSPACE_GATE_REQUEST_QUEUE_P95_MS", 50),
            request_worker_p95_ms=_env_float("API_WORKSPACE_GATE_REQUEST_WORKER_P95_MS", 30000),
            db_read_p95_ms=_env_float("API_WORKSPACE_GATE_DB_READ_P95_MS", 50),
            db_write_p95_ms=_env_float("API_WORKSPACE_GATE_DB_WRITE_P95_MS", 100),
            persistence_queue_p95_ms=_env_float("API_WORKSPACE_GATE_PERSIST_QUEUE_P95_MS", 250),
            ai_queue_p95_ms=_env_float("API_WORKSPACE_GATE_AI_QUEUE_P95_MS", 1000),
            rejected_ratio_max=_env_float("API_WORKSPACE_GATE_REJECTED_RATIO", 0.01),
        )

    def as_dict(self) -> dict[str, float]:
        return {
            "requestQueueP95Ms": self.request_queue_p95_ms,
            "requestWorkerP95Ms": self.request_worker_p95_ms,
            "dbReadP95Ms": self.db_read_p95_ms,
            "dbWriteP95Ms": self.db_write_p95_ms,
            "persistenceQueueP95Ms": self.persistence_queue_p95_ms,
            "aiQueueP95Ms": self.ai_queue_p95_ms,
            "rejectedRatioMax": self.rejected_ratio_max,
        }


def _metric_p95(snapshot: dict[str, Any], name: str) -> float | None:
    metric = ((snapshot or {}).get("metrics") or {}).get(name)
    if not isinstance(metric, dict) or int(metric.get("count") or 0) <= 0:
        return None
    try:
        return float(metric.get("p95") or 0.0)
    except (TypeError, ValueError):
        return None


def evaluate_runtime(
    observability: dict[str, Any],
    request_executor: dict[str, Any] | None = None,
    persistence_executor: dict[str, Any] | None = None,
    ai_executor: dict[str, Any] | None = None,
    thresholds: PerformanceThresholds | None = None,
) -> dict[str, Any]:
    thresholds = thresholds or PerformanceThresholds.from_env()
    checks: list[dict[str, Any]] = []

    metric_checks = [
        ("request.queue_wait_ms", thresholds.request_queue_p95_ms),
        ("request.worker_ms", thresholds.request_worker_p95_ms),
        ("db.read_ms", thresholds.db_read_p95_ms),
        ("db.write_ms", thresholds.db_write_p95_ms),
        ("persistence.queue_wait_ms", thresholds.persistence_queue_p95_ms),
        ("ai.queue_wait_ms", thresholds.ai_queue_p95_ms),
    ]
    for name, maximum in metric_checks:
        actual = _metric_p95(observability, name)
        checks.append({
            "name": name,
            "kind": "p95",
            "actual": actual,
            "limit": maximum,
            "status": "no-data" if actual is None else ("pass" if actual <= maximum else "fail"),
        })

    for label, snap in (
        ("request", request_executor),
        ("persistence", persistence_executor),
        ("ai", ai_executor),
    ):
        if not isinstance(snap, dict):
            continue
        accepted = max(0, int(snap.get("accepted") or 0))
        rejected = max(0, int(snap.get("rejected") or 0))
        denominator = accepted + rejected
        ratio = (rejected / denominator) if denominator else 0.0
        checks.append({
            "name": f"{label}.rejected_ratio",
            "kind": "ratio",
            "actual": round(ratio, 5),
            "limit": thresholds.rejected_ratio_max,
            "status": "pass" if ratio <= thresholds.rejected_ratio_max else "fail",
        })

    failures = [item for item in checks if item["status"] == "fail"]
    observed = [item for item in checks if item["status"] != "no-data"]
    return {
        "status": "fail" if failures else ("pass" if observed else "no-data"),
        "checks": checks,
        "failureCount": len(failures),
        "thresholds": thresholds.as_dict(),
    }


def recommended_runtime(cpu_count: int | None = None, storage_kind: str = "unknown") -> dict[str, Any]:
    cpu = max(2, int(cpu_count or os.cpu_count() or 4))
    request_workers = min(32, max(4, cpu * 2))
    request_queue = request_workers * 4
    persist_workers = 1 if storage_kind == "sqlite" else min(4, max(2, cpu // 4))
    pg_pool = min(24, max(6, request_workers // 2 + 2))
    return {
        "detected": {
            "cpuCount": cpu,
            "platform": platform.system(),
            "pythonThreads": threading.active_count(),
            "storage": storage_kind,
        },
        "recommended": {
            "API_WORKSPACE_REQUEST_WORKERS": request_workers,
            "API_WORKSPACE_REQUEST_QUEUE": request_queue,
            "API_WORKSPACE_PERSIST_WORKERS": persist_workers,
            "API_WORKSPACE_PERSIST_QUEUE": max(128, request_workers * 8),
            "API_WORKSPACE_AI_WORKERS": min(4, max(2, cpu // 4)),
            "API_WORKSPACE_AI_QUEUE": 24,
            "API_WORKSPACE_PG_POOL_MAX": pg_pool,
        },
        "note": (
            "SQLite intentionally keeps one serialized writer while WAL permits concurrent reads."
            if storage_kind == "sqlite"
            else "PostgreSQL pool size should be validated against the server connection budget."
        ),
    }
