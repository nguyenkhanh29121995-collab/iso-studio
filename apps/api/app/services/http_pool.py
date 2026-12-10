from __future__ import annotations

import http.client
import os
import threading
import time
from collections import OrderedDict
from dataclasses import dataclass
from typing import Callable, Hashable


@dataclass(frozen=True)
class HttpPoolSnapshot:
    created: int
    reused: int
    discarded: int
    cached: int

    def as_dict(self) -> dict[str, int]:
        return {
            "created": self.created,
            "reused": self.reused,
            "discarded": self.discarded,
            "cached": self.cached,
        }


class ThreadLocalHttpConnectionPool:
    """Small keep-alive cache scoped to request worker threads.

    http.client connections are not thread-safe, so a process-wide pool would need
    exclusive checkout bookkeeping. The request executor already reuses a fixed set
    of worker threads; keeping a tiny LRU on each worker gives connection/TLS reuse
    without cross-thread socket sharing or lock contention.

    Only direct HTTP/HTTPS calls should be pooled. Proxy tunnels, truncated bodies,
    explicit Connection: close responses, cancellation, and errors must discard the
    socket instead of returning it to the cache.
    """

    def __init__(self, per_thread_limit: int | None = None):
        self.per_thread_limit = max(
            1,
            int(per_thread_limit or os.getenv("API_WORKSPACE_HTTP_POOL_PER_THREAD", "8")),
        )
        self._local = threading.local()
        self._metrics_lock = threading.Lock()
        self._created = 0
        self._reused = 0
        self._discarded = 0

    def _cache(self) -> "OrderedDict[Hashable, http.client.HTTPConnection]":
        cache = getattr(self._local, "connections", None)
        if cache is None:
            cache = OrderedDict()
            self._local.connections = cache
        return cache

    @staticmethod
    def _usable(conn: http.client.HTTPConnection) -> bool:
        sock = getattr(conn, "sock", None)
        return sock is not None and getattr(sock, "fileno", lambda: -1)() >= 0

    def acquire(
        self,
        key: Hashable,
        factory: Callable[[], http.client.HTTPConnection],
        *,
        timeout: float | int | None = None,
    ) -> tuple[http.client.HTTPConnection, bool]:
        cache = self._cache()
        conn = cache.pop(key, None)
        if conn is not None and self._usable(conn):
            if timeout is not None:
                conn.timeout = timeout
                try:
                    conn.sock.settimeout(timeout)
                except Exception:
                    pass
            with self._metrics_lock:
                self._reused += 1
            return conn, True
        if conn is not None:
            try:
                conn.close()
            except Exception:
                pass
            with self._metrics_lock:
                self._discarded += 1
        created = factory()
        with self._metrics_lock:
            self._created += 1
        return created, False

    def release(self, key: Hashable, conn: http.client.HTTPConnection, *, reusable: bool) -> None:
        if not reusable or not self._usable(conn):
            try:
                conn.close()
            except Exception:
                pass
            with self._metrics_lock:
                self._discarded += 1
            return
        cache = self._cache()
        previous = cache.pop(key, None)
        if previous is not None and previous is not conn:
            try:
                previous.close()
            except Exception:
                pass
        cache[key] = conn
        cache.move_to_end(key)
        while len(cache) > self.per_thread_limit:
            _, old = cache.popitem(last=False)
            try:
                old.close()
            except Exception:
                pass
            with self._metrics_lock:
                self._discarded += 1

    def discard(self, key: Hashable, conn: http.client.HTTPConnection | None = None) -> None:
        cache = self._cache()
        cached = cache.pop(key, None)
        for item in (conn, cached):
            if item is None:
                continue
            try:
                item.close()
            except Exception:
                pass
        with self._metrics_lock:
            self._discarded += 1

    def clear_current_thread(self) -> None:
        cache = self._cache()
        for conn in cache.values():
            try:
                conn.close()
            except Exception:
                pass
        cache.clear()

    def snapshot(self) -> HttpPoolSnapshot:
        cached = 0
        cache = getattr(self._local, "connections", None)
        if cache is not None:
            cached = len(cache)
        with self._metrics_lock:
            return HttpPoolSnapshot(
                created=self._created,
                reused=self._reused,
                discarded=self._discarded,
                cached=cached,
            )
