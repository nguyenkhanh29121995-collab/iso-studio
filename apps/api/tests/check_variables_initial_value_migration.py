"""V106: `variables.initial_value` must reach databases created before V103.

V103 put `ALTER TABLE variables ADD COLUMN initial_value TEXT` in the legacy baseline list (migration 1), which
an existing database never runs again, so PostgreSQL said "column initial_value of relation variables does not
exist" when a script kept a variable. It is now versioned migration 8.
"""
from __future__ import annotations

import contextlib
import sqlite3
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app import _legacy  # noqa: E402
from app.services.application_data import ApplicationDataPaths  # noqa: E402
from app.services.migration import MigrationService  # noqa: E402


class PgAt7:
    """A PostgreSQL database already at migration 7 (an install from before V106)."""
    kind = "postgres"

    def __init__(self, service_for_checksums):
        self.rows = [{"version": m.version, "name": m.name, "applied_at": "x", "checksum": m.checksum,
                      "execution_status": "SUCCESS"} for m in service_for_checksums.migrations if m.version <= 7]
        self.statements = []

    def run(self, sql, params=()):
        self.statements.append(sql)

    def all(self, sql, params=()):
        return list(self.rows) if "FROM schema_migrations" in sql else []

    @contextlib.contextmanager
    def transaction(self):
        yield


def check_versioned_migration():
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        paths = ApplicationDataPaths(Path(td))
        probe = MigrationService(PgAt7.__new__(PgAt7), _legacy.SCHEMA, paths)
        assert not any("initial_value" in s for s in _legacy.SCHEMA), "must not live in the baseline list"
        store = PgAt7(probe)
        MigrationService(store, _legacy.SCHEMA, paths).apply()
    assert "ALTER TABLE variables ADD COLUMN initial_value TEXT" in store.statements, store.statements


def check_sqlite_old_db_gains_column():
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        db = Path(td) / "old.db"
        con = sqlite3.connect(db)
        con.execute("CREATE TABLE variables (id TEXT PRIMARY KEY, scope TEXT, scope_id TEXT, name TEXT, value TEXT,"
                    " enabled INTEGER, secret INTEGER, user_id TEXT, updated_at TEXT)")
        con.commit()
        con.close()

        class Lite:
            kind = "sqlite"

            def __init__(self):
                self.con = sqlite3.connect(db)
                self.con.row_factory = sqlite3.Row

            def run(self, sql, params=()):
                self.con.execute(sql, params)

            def all(self, sql, params=()):
                return [dict(r) for r in self.con.execute(sql, params).fetchall()]

            @contextlib.contextmanager
            def transaction(self):
                yield
                self.con.commit()

        store = Lite()
        svc = MigrationService(store, ("CREATE TABLE IF NOT EXISTS demo(id INTEGER)",), ApplicationDataPaths(Path(td)))
        svc.migrations = [m for m in svc.migrations if m.version in (1, 8)]   # baseline + the new column
        svc._validate_plan = lambda: None
        svc.apply()
        cols = [r["name"] for r in store.all("PRAGMA table_info(variables)")]
        assert "initial_value" in cols, cols
        svc.apply()  # idempotent: nothing pending the second time


def main():
    check_versioned_migration()
    check_sqlite_old_db_gains_column()
    print("check_variables_initial_value_migration: OK")


if __name__ == "__main__":
    main()
