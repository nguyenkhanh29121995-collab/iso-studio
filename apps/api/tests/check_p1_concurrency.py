#!/usr/bin/env python3
"""P1 concurrency regression checks."""
from __future__ import annotations

import queue
import sqlite3
import sys
import tempfile
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import _legacy
from app.services.request_executor import BoundedRequestExecutor, RequestExecutorBusy


def check_executor_parallelism():
    ex = BoundedRequestExecutor(workers=3, queue_capacity=3)
    started = time.perf_counter()
    try:
        fs = [ex.submit(lambda: time.sleep(0.22)) for _ in range(3)]
        for f in fs:
            f.result(timeout=2)
    finally:
        ex.shutdown(wait=True)
    elapsed = time.perf_counter() - started
    assert elapsed < 0.55, f"requests serialized instead of parallel: {elapsed:.3f}s"


def check_executor_bound():
    ex = BoundedRequestExecutor(workers=2, queue_capacity=1)
    gate = threading.Event()
    futures = []
    try:
        for _ in range(3):
            futures.append(ex.submit(lambda: gate.wait(2)))
        try:
            ex.submit(lambda: None)
        except RequestExecutorBusy:
            pass
        else:
            raise AssertionError("executor accepted work above workers + queue capacity")
        snap = ex.snapshot().as_dict()
        assert snap["active"] + snap["queued"] == 3, snap
        assert snap["rejected"] >= 1, snap
    finally:
        gate.set()
        for f in futures:
            f.result(timeout=2)
        ex.shutdown(wait=True)


def _sqlite_test_store(db_path: str):
    store = _legacy.Store.__new__(_legacy.Store)
    store.kind = "sqlite"
    store.lock = threading.RLock()
    store._sqlite_write_lock = threading.RLock()
    store._workspace_lock = threading.RLock()
    store._db_local = threading.local()
    return store


def check_sqlite_thread_local_reads_during_write():
    old_path = _legacy.SQLITE_FILE
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        db = str(Path(td) / "workspace.db")
        _legacy.SQLITE_FILE = db
        seed = sqlite3.connect(db)
        seed.execute("PRAGMA journal_mode=WAL")
        seed.execute("CREATE TABLE demo(id INTEGER PRIMARY KEY, value TEXT)")
        seed.execute("INSERT INTO demo(value) VALUES('before')")
        seed.commit()
        seed.close()

        store = _sqlite_test_store(db)
        writer_ready = threading.Event()
        release_writer = threading.Event()
        reader_done = threading.Event()
        result = {}

        def writer():
            conn = store._sqlite_thread_connection()
            with store._sqlite_write_lock:
                conn.execute("BEGIN IMMEDIATE")
                conn.execute("INSERT INTO demo(value) VALUES('pending')")
                writer_ready.set()
                release_writer.wait(2)
                conn.commit()

        def reader():
            assert writer_ready.wait(1)
            conn = store._sqlite_thread_connection()
            result["conn_id"] = id(conn)
            result["count"] = conn.execute("SELECT COUNT(*) FROM demo").fetchone()[0]
            reader_done.set()

        wt = threading.Thread(target=writer)
        rt = threading.Thread(target=reader)
        wt.start(); rt.start()
        assert reader_done.wait(1), "WAL reader blocked behind writer"
        # Reader sees the last committed snapshot while writer transaction is open.
        assert result["count"] == 1, result
        release_writer.set()
        wt.join(2); rt.join(2)
        assert not wt.is_alive() and not rt.is_alive()
    _legacy.SQLITE_FILE = old_path


class FakeCursor:
    def execute(self, *_args, **_kwargs):
        return None
    def close(self):
        return None


class FakePgConnection:
    def __init__(self, name: str):
        self.name = name
        self.autocommit = True
        self.closed = False
        self.commits = 0
        self.rollbacks = 0
    def cursor(self):
        return FakeCursor()
    def commit(self):
        self.commits += 1
    def rollback(self):
        self.rollbacks += 1
    def close(self):
        self.closed = True


def check_postgres_transactions_are_thread_local():
    store = _legacy.Store.__new__(_legacy.Store)
    store.kind = "postgres"
    store.lock = threading.RLock()
    store._sqlite_write_lock = threading.RLock()
    store._db_local = threading.local()
    store._pg_pool = queue.LifoQueue(maxsize=2)
    c1, c2 = FakePgConnection("a"), FakePgConnection("b")
    store._pg_pool.put(c1); store._pg_pool.put(c2)
    store._pg_pool_created = 2
    store._pg_pool_max = 2
    store._pg_pool_timeout = 1
    store._pg_pool_lock = threading.Lock()
    store._cache_restore = lambda *args: None

    barrier = threading.Barrier(2, timeout=1)
    seen = []
    seen_lock = threading.Lock()

    def worker():
        with store.transaction():
            conn = store._tx_conn()
            with seen_lock:
                seen.append(conn.name)
            barrier.wait()
            time.sleep(0.05)

    t1 = threading.Thread(target=worker)
    t2 = threading.Thread(target=worker)
    t1.start(); t2.start(); t1.join(2); t2.join(2)
    assert not t1.is_alive() and not t2.is_alive(), "transactions serialized/deadlocked"
    assert sorted(seen) == ["a", "b"], seen
    assert c1.commits == 1 and c2.commits == 1


def main():
    checks = [
        check_executor_parallelism,
        check_executor_bound,
        check_sqlite_thread_local_reads_during_write,
        check_postgres_transactions_are_thread_local,
    ]
    for check in checks:
        check()
        print("PASS", check.__name__)
    print(f"P1 concurrency: {len(checks)}/{len(checks)} PASS")


if __name__ == "__main__":
    main()
