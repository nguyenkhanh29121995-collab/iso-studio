from __future__ import annotations

import os
import random
import threading
import time
from concurrent.futures import Future, ThreadPoolExecutor, TimeoutError as FutureTimeoutError
from dataclasses import dataclass
from typing import Any, Callable, Tuple

from .observability_runtime import OBSERVABILITY


class AIExecutorBusy(RuntimeError):
    pass


class AICircuitOpen(RuntimeError):
    pass


class AIExecutionTimeout(RuntimeError):
    pass


@dataclass(frozen=True)
class AIExecutorSnapshot:
    workers: int
    queue_capacity: int
    active: int
    queued: int
    accepted: int
    completed: int
    failed: int
    rejected: int
    timeouts: int
    open_circuits: int

    def as_dict(self) -> dict[str, int]:
        return {
            "workers": self.workers,
            "queueCapacity": self.queue_capacity,
            "active": self.active,
            "queued": self.queued,
            "accepted": self.accepted,
            "completed": self.completed,
            "failed": self.failed,
            "rejected": self.rejected,
            "timeouts": self.timeouts,
            "openCircuits": self.open_circuits,
        }


class BoundedAIExecutor:
    """Dedicated bounded executor for all remote AI provider calls.

    AI latency/rate limits must not consume the interactive request pool. The
    executor also owns a small provider-scoped circuit breaker and bounded retry
    loop for transient provider failures.
    """

    TRANSIENT_MARKERS = (
        "429", "rate limit", "too many requests", "temporarily", "timeout",
        "timed out", "502", "503", "504", "service unavailable", "could not reach",
        "connection reset", "connection refused", "try again",
    )

    def __init__(self, workers: int | None = None, queue_capacity: int | None = None):
        self.workers = max(1, int(workers or os.getenv("API_WORKSPACE_AI_WORKERS", "3")))
        self.queue_capacity = max(0, int(queue_capacity if queue_capacity is not None else os.getenv("API_WORKSPACE_AI_QUEUE", "24")))
        self.timeout_seconds = max(5.0, float(os.getenv("API_WORKSPACE_AI_TIMEOUT_SECONDS", "70")))
        self.max_retries = max(0, int(os.getenv("API_WORKSPACE_AI_RETRIES", "2")))
        self.failure_threshold = max(1, int(os.getenv("API_WORKSPACE_AI_CIRCUIT_FAILURES", "3")))
        self.cooldown_seconds = max(5.0, float(os.getenv("API_WORKSPACE_AI_CIRCUIT_COOLDOWN_SECONDS", "30")))
        self._permits = threading.BoundedSemaphore(self.workers + self.queue_capacity)
        self._executor = ThreadPoolExecutor(max_workers=self.workers, thread_name_prefix="api-ai")
        self._lock = threading.Lock()
        self._active = 0
        self._queued = 0
        self._accepted = 0
        self._completed = 0
        self._failed = 0
        self._rejected = 0
        self._timeouts = 0
        self._circuits: dict[str, dict[str, float | int]] = {}

    @classmethod
    def _transient(cls, error: str | None) -> bool:
        low = str(error or "").lower()
        return any(marker in low for marker in cls.TRANSIENT_MARKERS)

    def _circuit_state(self, provider: str) -> dict[str, float | int]:
        return self._circuits.setdefault(provider, {"failures": 0, "openUntil": 0.0})

    def _ensure_circuit_closed(self, provider: str) -> None:
        now = time.monotonic()
        with self._lock:
            state = self._circuit_state(provider)
            open_until = float(state.get("openUntil") or 0.0)
            if open_until > now:
                raise AICircuitOpen(
                    f"AI provider '{provider}' is temporarily paused after repeated failures. "
                    f"Retry in {max(1, int(open_until - now))}s."
                )
            if open_until:
                state["openUntil"] = 0.0
                state["failures"] = 0

    def _record_success(self, provider: str) -> None:
        with self._lock:
            state = self._circuit_state(provider)
            state["failures"] = 0
            state["openUntil"] = 0.0

    def _record_failure(self, provider: str) -> None:
        with self._lock:
            state = self._circuit_state(provider)
            failures = int(state.get("failures") or 0) + 1
            state["failures"] = failures
            if failures >= self.failure_threshold:
                state["openUntil"] = time.monotonic() + self.cooldown_seconds

    def submit(self, provider: str, fn: Callable[[], Tuple[Any, str | None]]) -> Future:
        provider = str(provider or "default")
        self._ensure_circuit_closed(provider)
        if not self._permits.acquire(blocking=False):
            with self._lock:
                self._rejected += 1
            OBSERVABILITY.increment("ai.rejected")
            raise AIExecutorBusy("AI queue is full; try again after another AI task finishes.")
        queued_at = time.perf_counter()
        with self._lock:
            self._queued += 1
            self._accepted += 1

        def wrapped():
            OBSERVABILITY.observe("ai.queue_wait_ms", (time.perf_counter() - queued_at) * 1000.0)
            run_started = time.perf_counter()
            with self._lock:
                self._queued = max(0, self._queued - 1)
                self._active += 1
            try:
                last_value, last_error = None, None
                for attempt in range(self.max_retries + 1):
                    last_value, last_error = fn()
                    if not last_error:
                        self._record_success(provider)
                        return last_value, None
                    if attempt >= self.max_retries or not self._transient(last_error):
                        self._record_failure(provider)
                        return last_value, last_error
                    # Short jittered exponential backoff; bounded so UI actions do
                    # not disappear into minute-long hidden retry loops.
                    time.sleep(min(2.0, 0.25 * (2 ** attempt)) + random.uniform(0.0, 0.15))
                return last_value, last_error
            except Exception:
                self._record_failure(provider)
                with self._lock:
                    self._failed += 1
                raise
            finally:
                OBSERVABILITY.observe("ai.worker_ms", (time.perf_counter() - run_started) * 1000.0)
                with self._lock:
                    self._active = max(0, self._active - 1)
                    self._completed += 1
                self._permits.release()

        try:
            return self._executor.submit(wrapped)
        except Exception:
            with self._lock:
                self._queued = max(0, self._queued - 1)
                self._rejected += 1
            self._permits.release()
            raise

    def execute(self, provider: str, fn: Callable[[], Tuple[Any, str | None]], timeout: float | None = None):
        future = self.submit(provider, fn)
        try:
            return future.result(timeout=self.timeout_seconds if timeout is None else max(1.0, float(timeout)))
        except FutureTimeoutError as exc:
            with self._lock:
                self._timeouts += 1
            OBSERVABILITY.increment("ai.timeouts")
            self._record_failure(str(provider or "default"))
            future.cancel()
            raise AIExecutionTimeout(
                f"AI provider did not finish within {int(self.timeout_seconds if timeout is None else timeout)}s."
            ) from exc

    def snapshot(self) -> AIExecutorSnapshot:
        now = time.monotonic()
        with self._lock:
            open_circuits = sum(1 for state in self._circuits.values() if float(state.get("openUntil") or 0.0) > now)
            return AIExecutorSnapshot(
                workers=self.workers,
                queue_capacity=self.queue_capacity,
                active=self._active,
                queued=self._queued,
                accepted=self._accepted,
                completed=self._completed,
                failed=self._failed,
                rejected=self._rejected,
                timeouts=self._timeouts,
                open_circuits=open_circuits,
            )

    def shutdown(self, wait: bool = False) -> None:
        self._executor.shutdown(wait=wait, cancel_futures=not wait)
