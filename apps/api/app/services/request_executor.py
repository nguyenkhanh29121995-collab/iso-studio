from __future__ import annotations

import os
import threading
import time
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass
from typing import Any, Callable

from .observability_runtime import OBSERVABILITY


class RequestExecutorBusy(RuntimeError):
    pass


@dataclass(frozen=True)
class RequestExecutorSnapshot:
    workers: int
    queue_capacity: int
    active: int
    queued: int
    accepted: int
    completed: int
    rejected: int

    def as_dict(self) -> dict[str, int]:
        return {
            "workers": self.workers,
            "queueCapacity": self.queue_capacity,
            "active": self.active,
            "queued": self.queued,
            "accepted": self.accepted,
            "completed": self.completed,
            "rejected": self.rejected,
        }


class BoundedRequestExecutor:
    """Bounded worker pool for interactive API calls.

    ThreadPoolExecutor itself has an unbounded work queue. A semaphore in front of
    submit() bounds running + queued tasks so a stalled target cannot grow memory
    indefinitely. The executor is process-wide and reused by all request tabs.
    """

    def __init__(self, workers: int | None = None, queue_capacity: int | None = None):
        cpu = os.cpu_count() or 4
        self.workers = max(2, int(workers or os.getenv("API_WORKSPACE_REQUEST_WORKERS", min(16, max(4, cpu * 2)))))
        self.queue_capacity = max(0, int(queue_capacity if queue_capacity is not None else os.getenv("API_WORKSPACE_REQUEST_QUEUE", "64")))
        self._permits = threading.BoundedSemaphore(self.workers + self.queue_capacity)
        self._executor = ThreadPoolExecutor(max_workers=self.workers, thread_name_prefix="api-request")
        self._lock = threading.Lock()
        self._active = 0
        self._queued = 0
        self._accepted = 0
        self._completed = 0
        self._rejected = 0

    def submit(self, fn: Callable[..., Any], /, *args: Any, **kwargs: Any) -> Future:
        if not self._permits.acquire(blocking=False):
            with self._lock:
                self._rejected += 1
            OBSERVABILITY.increment("request.rejected")
            raise RequestExecutorBusy("API request executor queue is full")
        queued_at = time.perf_counter()
        with self._lock:
            self._queued += 1
            self._accepted += 1

        def wrapped():
            queue_wait_ms = (time.perf_counter() - queued_at) * 1000.0
            OBSERVABILITY.observe("request.queue_wait_ms", queue_wait_ms)
            run_started = time.perf_counter()
            with self._lock:
                self._queued = max(0, self._queued - 1)
                self._active += 1
            try:
                return fn(*args, **kwargs)
            finally:
                OBSERVABILITY.observe("request.worker_ms", (time.perf_counter() - run_started) * 1000.0)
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

    def snapshot(self) -> RequestExecutorSnapshot:
        with self._lock:
            return RequestExecutorSnapshot(
                workers=self.workers,
                queue_capacity=self.queue_capacity,
                active=self._active,
                queued=self._queued,
                accepted=self._accepted,
                completed=self._completed,
                rejected=self._rejected,
            )

    def shutdown(self, wait: bool = False) -> None:
        self._executor.shutdown(wait=wait, cancel_futures=not wait)
