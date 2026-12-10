from __future__ import annotations

import collections
import math
import os
import threading
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any


def _pct(values: list[float], percentile: float) -> float:
    if not values:
        return 0.0
    values = sorted(values)
    if len(values) == 1:
        return round(values[0], 2)
    pos = (len(values) - 1) * percentile
    lo = int(math.floor(pos)); hi = int(math.ceil(pos))
    if lo == hi:
        return round(values[lo], 2)
    value = values[lo] + (values[hi] - values[lo]) * (pos - lo)
    return round(value, 2)


@dataclass(frozen=True)
class MetricSnapshot:
    count: int
    avg: float
    minimum: float
    maximum: float
    p50: float
    p95: float
    p99: float

    def as_dict(self) -> dict[str, Any]:
        return {
            "count": self.count,
            "avg": self.avg,
            "min": self.minimum,
            "max": self.maximum,
            "p50": self.p50,
            "p95": self.p95,
            "p99": self.p99,
        }


class RuntimeObservability:
    """Lock-light in-memory operational telemetry.

    This deliberately keeps only bounded windows. It must never become a second
    database or add visible request latency. Persistent request metrics remain in
    metrics_samples; this layer is for current-process p50/p95/p99 and diagnostics.
    """

    def __init__(self, sample_limit: int | None = None, event_limit: int | None = None):
        self.sample_limit = max(100, int(sample_limit or os.getenv("API_WORKSPACE_OBS_SAMPLES", "5000")))
        self.event_limit = max(50, int(event_limit or os.getenv("API_WORKSPACE_OBS_EVENTS", "500")))
        self._lock = threading.RLock()
        self._metrics: dict[str, collections.deque[float]] = {}
        self._counters: collections.Counter[str] = collections.Counter()
        self._events: collections.deque[dict[str, Any]] = collections.deque(maxlen=self.event_limit)
        self.started_at = datetime.now(timezone.utc).isoformat()

    def observe(self, name: str, value_ms: float) -> None:
        try:
            value = float(value_ms)
        except (TypeError, ValueError):
            return
        if value < 0 or not math.isfinite(value):
            return
        with self._lock:
            bucket = self._metrics.get(name)
            if bucket is None:
                bucket = collections.deque(maxlen=self.sample_limit)
                self._metrics[name] = bucket
            bucket.append(value)

    def increment(self, name: str, amount: int = 1) -> None:
        with self._lock:
            self._counters[name] += int(amount)

    def event(self, kind: str, **data: Any) -> None:
        safe: dict[str, Any] = {"at": datetime.now(timezone.utc).isoformat(), "kind": str(kind)}
        for key, value in data.items():
            if key.lower() in {"authorization", "cookie", "password", "token", "secret", "body", "headers"}:
                continue
            if isinstance(value, (str, int, float, bool)) or value is None:
                safe[key] = value
        with self._lock:
            self._events.append(safe)

    def _metric_snapshot(self, values: collections.deque[float]) -> MetricSnapshot:
        items = list(values)
        if not items:
            return MetricSnapshot(0, 0, 0, 0, 0, 0, 0)
        return MetricSnapshot(
            count=len(items),
            avg=round(sum(items) / len(items), 2),
            minimum=round(min(items), 2),
            maximum=round(max(items), 2),
            p50=_pct(items, 0.50),
            p95=_pct(items, 0.95),
            p99=_pct(items, 0.99),
        )

    def snapshot(self, include_events: bool = False) -> dict[str, Any]:
        with self._lock:
            metrics = {name: self._metric_snapshot(values).as_dict() for name, values in self._metrics.items()}
            payload: dict[str, Any] = {
                "startedAt": self.started_at,
                "sampleLimit": self.sample_limit,
                "metrics": metrics,
                "counters": dict(self._counters),
            }
            if include_events:
                payload["recentEvents"] = list(self._events)
            return payload


OBSERVABILITY = RuntimeObservability()
