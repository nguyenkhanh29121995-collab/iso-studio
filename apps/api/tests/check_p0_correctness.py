#!/usr/bin/env python3
"""P0 correctness regression checks: transactions, migrations, admission guard."""
from __future__ import annotations

import contextlib
import sys
import tempfile
import threading
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import _legacy
from app.services.application_data import ApplicationDataPaths
from app.services.migration import Migration, MigrationError, MigrationService


class FakeCursor:
    def __init__(self, conn):
        self.conn = conn
    def execute(self, sql, params=()):
        self.conn.executed.append((self.conn.autocommit, sql, tuple(params)))
    def executemany(self, sql, rows):
        self.conn.executed.append((self.conn.autocommit, sql, tuple(tuple(x) for x in rows)))
    def close(self):
        pass


class FakePgConnection:
    def __init__(self):
        self.autocommit = True
        self.commits = 0
        self.rollbacks = 0
        self.executed = []
    def cursor(self):
        return FakeCursor(self)
    def commit(self):
        self.commits += 1
    def rollback(self):
        self.rollbacks += 1


def fake_pg_store():
    store = _legacy.Store.__new__(_legacy.Store)
    store.kind = "postgres"
    store.conn = FakePgConnection()
    store.lock = threading.RLock()
    store._in_tx = False
    store._tx_undo = None
    store._sql = lambda sql: sql
    store._table_from_sql = lambda sql: "demo"
    store._bump = lambda table: None
    store._cache_restore = lambda *args: None
    store._stage_raw_mutation_cache = lambda *args: []
    return store


def check_postgres_commit_transaction():
    store = fake_pg_store()
    with store.transaction():
        assert store.conn.autocommit is False, "autocommit must be disabled inside PG transaction"
        store.run("INSERT INTO demo(id) VALUES(?)", (1,), cache_managed=True)
        store.run("UPDATE demo SET id=? WHERE id=?", (2, 1), cache_managed=True)
    assert store.conn.commits == 1, store.conn.commits
    assert store.conn.rollbacks == 0
    assert store.conn.autocommit is True, "autocommit must be restored"
    assert all(flag is False for flag, *_ in store.conn.executed), store.conn.executed


def check_postgres_rollback_transaction():
    store = fake_pg_store()
    try:
        with store.transaction():
            store.run("INSERT INTO demo(id) VALUES(?)", (1,), cache_managed=True)
            raise RuntimeError("boom")
    except RuntimeError as exc:
        assert str(exc) == "boom"
    else:
        raise AssertionError("transaction exception was swallowed")
    assert store.conn.commits == 0
    assert store.conn.rollbacks == 1
    assert store.conn.autocommit is True


def check_nested_transaction_single_commit():
    store = fake_pg_store()
    with store.transaction():
        with store.transaction():
            store.run("INSERT INTO demo(id) VALUES(?)", (1,), cache_managed=True)
    assert store.conn.commits == 1
    assert store.conn.autocommit is True


class FakeMigrationStore:
    kind = "postgres"
    def __init__(self, rows):
        self.rows = list(rows)
        self.statements = []
    def run(self, sql, params=()):
        self.statements.append((sql, tuple(params)))
    def all(self, sql, params=()):
        if "FROM schema_migrations" in sql:
            return list(self.rows)
        return []
    @contextlib.contextmanager
    def transaction(self):
        yield


def check_legacy_checksum_compatibility():
    old_checksum = "3372186289d9a7e906aebbf72af9229866858c8e5db13a0498cfc9a88011f0b2"
    row = {"version": 1, "name": "legacy_schema_baseline", "applied_at": "x",
           "checksum": old_checksum, "execution_status": "SUCCESS"}
    store = FakeMigrationStore([row])
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        service = MigrationService(store, ("CREATE TABLE demo(id INTEGER)",), ApplicationDataPaths(Path(td)))
        service.apply()  # old v1 checksum must not block explicit v2/v3 migrations
    inserted_versions = [p[0] for sql, p in store.statements if sql.startswith("INSERT INTO schema_migrations")]
    assert 2 in inserted_versions and 3 in inserted_versions, inserted_versions


def check_migration_plan_guards():
    service = MigrationService.__new__(MigrationService)
    service.migrations = [Migration(1, "a", ()), Migration(3, "c", ())]
    try:
        service._validate_plan()
    except MigrationError:
        pass
    else:
        raise AssertionError("migration gap was accepted")
    assert MigrationService._is_duplicate_column_error(Exception("duplicate column name: foo"))
    assert not MigrationService._is_duplicate_column_error(Exception("permission denied"))


def check_request_capacity_guard():
    from app.services.request_executor import BoundedRequestExecutor, RequestExecutorBusy
    import threading
    release = threading.Event()
    executor = BoundedRequestExecutor(workers=2, queue_capacity=0)
    try:
        f1 = executor.submit(lambda: release.wait(2))
        f2 = executor.submit(lambda: release.wait(2))
        try:
            executor.submit(lambda: None)
        except RequestExecutorBusy:
            pass
        else:
            raise AssertionError("bounded executor accepted work beyond capacity")
        snap = executor.snapshot().as_dict()
        assert snap["active"] + snap["queued"] == 2, snap
    finally:
        release.set()
        try:
            f1.result(timeout=2)
            f2.result(timeout=2)
        except Exception:
            pass
        executor.shutdown(wait=True)


def main():
    checks = [
        check_postgres_commit_transaction,
        check_postgres_rollback_transaction,
        check_nested_transaction_single_commit,
        check_legacy_checksum_compatibility,
        check_migration_plan_guards,
        check_request_capacity_guard,
    ]
    for check in checks:
        check()
        print("PASS", check.__name__)
    print(f"P0 correctness: {len(checks)}/{len(checks)} PASS")


if __name__ == "__main__":
    main()
