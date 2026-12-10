from __future__ import annotations

import os
import threading
import time
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass
from typing import Any, Callable

from .observability_runtime import OBSERVABILITY


class PersistenceExecutorBusy(RuntimeError):
    pass


@dataclass(frozen=True)
class PersistenceSnapshot:
    workers: int
    queue_capacity: int
    active: int
    queued: int
    accepted: int
    completed: int
    failed: int
    rejected: int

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
        }


class BoundedPersistenceExecutor:
    """Small bounded pool for non-critical request side effects.

    History and last-response writes should not extend remote API latency. They are
    offloaded after the result is ready, but the queue is bounded so a broken DB
    cannot consume unbounded memory. Callers may choose a synchronous fallback when
    submit() raises PersistenceExecutorBusy.
    """

    def __init__(self, workers: int | None = None, queue_capacity: int | None = None):
        self.workers = max(1, int(workers or os.getenv("API_WORKSPACE_PERSIST_WORKERS", "2")))
        self.queue_capacity = max(
            0,
            int(queue_capacity if queue_capacity is not None else os.getenv("API_WORKSPACE_PERSIST_QUEUE", "256")),
        )
        self._permits = threading.BoundedSemaphore(self.workers + self.queue_capacity)
        self._executor = ThreadPoolExecutor(max_workers=self.workers, thread_name_prefix="api-persist")
        self._lock = threading.Lock()
        self._active = 0
        self._queued = 0
        self._accepted = 0
        self._completed = 0
        self._failed = 0
        self._rejected = 0

    def submit(self, fn: Callable[..., Any], /, *args: Any, **kwargs: Any) -> Future:
        if not self._permits.acquire(blocking=False):
            with self._lock:
                self._rejected += 1
            OBSERVABILITY.increment("persistence.rejected")
            raise PersistenceExecutorBusy("Persistence queue is full")
        queued_at = time.perf_counter()
        with self._lock:
            self._queued += 1
            self._accepted += 1

        def wrapped():
            OBSERVABILITY.observe("persistence.queue_wait_ms", (time.perf_counter() - queued_at) * 1000.0)
            run_started = time.perf_counter()
            with self._lock:
                self._queued = max(0, self._queued - 1)
                self._active += 1
            try:
                return fn(*args, **kwargs)
            except Exception:
                with self._lock:
                    self._failed += 1
                raise
            finally:
                OBSERVABILITY.observe("persistence.worker_ms", (time.perf_counter() - run_started) * 1000.0)
                with self._lock:
                    self._active = max(0, self._active - 1)
                    self._completed += 1
                self._permits.release()

        try:
            future = self._executor.submit(wrapped)
            future.queued_at = queued_at  # type: ignore[attr-defined]
            return future
        except Exception:
            with self._lock:
                self._queued = max(0, self._queued - 1)
                self._rejected += 1
            self._permits.release()
            raise

    def snapshot(self) -> PersistenceSnapshot:
        with self._lock:
            return PersistenceSnapshot(
                workers=self.workers,
                queue_capacity=self.queue_capacity,
                active=self._active,
                queued=self._queued,
                accepted=self._accepted,
                completed=self._completed,
                failed=self._failed,
                rejected=self._rejected,
            )

    def shutdown(self, wait: bool = False) -> None:
        self._executor.shutdown(wait=wait, cancel_futures=not wait)
