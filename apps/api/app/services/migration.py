from __future__ import annotations

import hashlib
import inspect
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterable, Sequence

from .application_data import ApplicationDataPaths
from .backup import BackupService


class MigrationError(RuntimeError):
    pass


@dataclass(frozen=True)
class Migration:
    version: int
    name: str
    statements: Sequence[str]

    @property
    def checksum(self) -> str:
        payload = (self.name + "\n" + "\n-- statement --\n".join(self.statements)).encode("utf-8")
        return hashlib.sha256(payload).hexdigest()


class MigrationService:
    """Version/checksum migration boundary around the legacy schema.

    Migration 1 intentionally snapshots the proven SCHEMA as a baseline. Future
    schema changes belong in explicit Migration objects rather than being silently
    appended to startup code.
    """

    TABLE_SQL = """CREATE TABLE IF NOT EXISTS schema_migrations(
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL,
        checksum TEXT NOT NULL,
        execution_status TEXT NOT NULL DEFAULT 'SUCCESS')"""

    def __init__(self, store, legacy_schema: Sequence[str], paths: ApplicationDataPaths):
        self.store = store
        self.paths = paths.ensure()
        self.backups = BackupService(self.paths)
        self.migrations = [
            Migration(1, "legacy_schema_baseline", tuple(legacy_schema)),
            Migration(2, "commercial_1_0_safety_model", (
                """CREATE TABLE IF NOT EXISTS entity_versions(
                    revision_id TEXT PRIMARY KEY, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL,
                    version INTEGER NOT NULL, snapshot TEXT NOT NULL, change_source TEXT NOT NULL, created_at TEXT NOT NULL)""",
                "CREATE INDEX IF NOT EXISTS ix_entity_versions_entity ON entity_versions(entity_type, entity_id, version)",
                """CREATE TABLE IF NOT EXISTS workflow_run(
                    id TEXT PRIMARY KEY, flow_id TEXT NOT NULL, status TEXT NOT NULL, started_at TEXT, finished_at TEXT,
                    current_node_id TEXT, resumable INTEGER DEFAULT 0, error TEXT, metadata TEXT DEFAULT '{}')""",
                """CREATE TABLE IF NOT EXISTS workflow_run_node(
                    id TEXT PRIMARY KEY, run_id TEXT NOT NULL, node_id TEXT NOT NULL, attempt INTEGER DEFAULT 1,
                    status TEXT NOT NULL, input_snapshot TEXT, output_snapshot TEXT, variables_before TEXT, variables_after TEXT,
                    started_at TEXT, finished_at TEXT, duration_ms INTEGER, error TEXT)""",
                "CREATE INDEX IF NOT EXISTS ix_workflow_run_node_run ON workflow_run_node(run_id, node_id)",
                """CREATE TABLE IF NOT EXISTS workflow_snapshot(
                    id TEXT PRIMARY KEY, run_id TEXT NOT NULL, node_id TEXT, snapshot TEXT NOT NULL, created_at TEXT NOT NULL)""",
                """CREATE TABLE IF NOT EXISTS update_history(
                    id TEXT PRIMARY KEY, from_version TEXT, to_version TEXT, channel TEXT, status TEXT NOT NULL,
                    backup_path TEXT, detail TEXT, created_at TEXT NOT NULL)""",
                """CREATE TABLE IF NOT EXISTS license_events(
                    id TEXT PRIMARY KEY, event_type TEXT NOT NULL, plan TEXT, device_id_hash TEXT, detail TEXT, created_at TEXT NOT NULL)""",
            )),
            Migration(3, "request_transport_settings", (
                "ALTER TABLE request_settings ADD COLUMN minimum_tls_version TEXT DEFAULT ''",
                "ALTER TABLE request_settings ADD COLUMN custom_ca_path TEXT DEFAULT ''",
                "ALTER TABLE request_settings ADD COLUMN client_cert_path TEXT DEFAULT ''",
                "ALTER TABLE request_settings ADD COLUMN client_key_path TEXT DEFAULT ''",
                "ALTER TABLE request_settings ADD COLUMN proxy_url TEXT DEFAULT ''",
                "ALTER TABLE request_settings ADD COLUMN max_response_bytes INTEGER DEFAULT 5242880",
            )),
            # V12: everything the Runner console shows for a finished run (network/TLS, timeline,
            # redirects, sent headers, status text, script results/logs) as one JSON column.
            Migration(4, "run_item_details", (
                "ALTER TABLE run_items ADD COLUMN details TEXT DEFAULT ''",
            )),
            # V12: which request a history row was sent from, for the per-request Response History.
            Migration(5, "history_request_key", (
                "ALTER TABLE history ADD COLUMN request_key TEXT DEFAULT ''",
                "CREATE INDEX IF NOT EXISTS idx_history_request_key ON history(user_id, request_key, created_at)",
            )),
            # V12: collection-level settings for the Collection tab (description, auth, scripts,
            # pinned environments) as one JSON column.
            Migration(6, "collection_meta", (
                "ALTER TABLE collections ADD COLUMN meta TEXT DEFAULT ''",
            )),
            # V17: how a run ended (done / stopped) and a free-text comment, for Collection › Runs.
            Migration(7, "run_status_comment", (
                "ALTER TABLE runs ADD COLUMN status TEXT DEFAULT ''",
                "ALTER TABLE runs ADD COLUMN comment TEXT DEFAULT ''",
            )),
            # V103/V105: Postman's initial value (shared / exported, what "Reset" returns to) next to the current
            # value. NULL = the same as the current value (rows from before). V103 put this ALTER in the legacy
            # baseline list, which existing databases never run again — so it never reached them
            # ("column initial_value of relation variables does not exist" on PostgreSQL).
            Migration(8, "variables_initial_value", (
                "ALTER TABLE variables ADD COLUMN initial_value TEXT",
            )),
            # V113: restore points of each user's workspace (collections, folders, requests, environments) —
            # taken while working, before big removals and before a restore; compressed JSON, secrets as vault refs.
            Migration(9, "workspace_history", (
                """CREATE TABLE IF NOT EXISTS workspace_history(
                    id TEXT PRIMARY KEY, user_id TEXT, rev INTEGER, created_at TEXT NOT NULL, reason TEXT,
                    label TEXT, summary TEXT, size INTEGER, snapshot TEXT NOT NULL)""",
                "CREATE INDEX IF NOT EXISTS ix_workspace_history_user_time ON workspace_history(user_id, created_at)",
            )),
            # Iso Studio: the studio's accounts live in the Diagram engine. external_id = that account's id
            # (this engine's own id is kept: every row and vault secret is keyed by it); email comes along.
            Migration(10, "studio_accounts", (
                "ALTER TABLE users ADD COLUMN external_id TEXT",
                "ALTER TABLE users ADD COLUMN email TEXT",
                "CREATE UNIQUE INDEX IF NOT EXISTS ux_users_external_id ON users(external_id)",
                # a workspace member is the account itself (its id), not the name typed when it was added
                "ALTER TABLE workspace_members ADD COLUMN member_user_id TEXT",
                "UPDATE workspace_members SET member_user_id = (SELECT u.id FROM users u WHERE LOWER(u.username) = LOWER(workspace_members.username))"
                " WHERE member_user_id IS NULL",
            )),
            # The Knowledge panel lists one user's notes newest first and their links in the order they were made
            # (routes/knowledge.py): both served from an index instead of reading and sorting every row.
            Migration(11, "knowledge_list_order", (
                "CREATE INDEX IF NOT EXISTS ix_knowledge_notes_user_updated ON knowledge_notes(user_id, updated_at DESC)",
                "CREATE INDEX IF NOT EXISTS ix_knowledge_links_user_created ON knowledge_links(user_id, created_at)",
            )),
        ]

    def _validate_plan(self) -> None:
        versions = [m.version for m in self.migrations]
        if versions != sorted(versions) or len(set(versions)) != len(versions):
            raise MigrationError(f"Migration versions must be unique and ordered: {versions}")
        if versions and versions[0] != 1:
            raise MigrationError("Migration history must start at version 1")
        for previous, current in zip(versions, versions[1:]):
            if current != previous + 1:
                raise MigrationError(f"Migration version gap: {previous} -> {current}")

    @staticmethod
    def _is_duplicate_column_error(exc: Exception) -> bool:
        # PostgreSQL duplicate_column SQLSTATE and SQLite's stable error text.
        sqlstate = getattr(exc, "sqlstate", None) or getattr(exc, "pgcode", None)
        if sqlstate == "42701":
            return True
        text = str(exc).lower()
        return "duplicate column" in text or "already exists" in text and "column" in text

    def _run_unstaged(self, stmt: str) -> None:
        """A migration statement, without the Store's cache staging (stand-in stores have none)."""
        try:
            takes_flag = "cache_managed" in inspect.signature(self.store.run).parameters
        except (TypeError, ValueError):
            takes_flag = False
        if takes_flag:
            self.store.run(stmt, cache_managed=True)
        else:
            self.store.run(stmt)

    def _ensure_table(self) -> None:
        self.store.run(self.TABLE_SQL)

    def applied(self) -> dict[int, dict]:
        self._ensure_table()
        return {int(row["version"]): row for row in self.store.all(
            "SELECT version,name,applied_at,checksum,execution_status FROM schema_migrations ORDER BY version")}

    def apply(self) -> None:
        self._validate_plan()
        self._ensure_table()
        applied = self.applied()
        for version, row in applied.items():
            if str(row.get("execution_status") or "SUCCESS").upper() != "SUCCESS":
                raise MigrationError(
                    f"Migration {version} is recorded with status {row.get('execution_status')}; manual recovery is required")
        pending = [m for m in self.migrations if m.version not in applied]
        for migration in self.migrations:
            row = applied.get(migration.version)
            if row and row.get("checksum") != migration.checksum:
                # Migration 1 is the legacy bootstrap snapshot. Historically its
                # checksum was derived from the mutable SCHEMA list, so legitimate
                # application upgrades changed the checksum even though the user's
                # database was valid. Treat v1 as backward-compatible and enforce
                # checksum immutability only for explicit versioned migrations (v2+).
                if migration.version == 1 and row.get("name") == "legacy_schema_baseline":
                    print(
                        "[migration] legacy baseline checksum differs; accepting existing "
                        "database and continuing with versioned migrations. "
                        f"database={row.get('checksum')} code={migration.checksum}"
                    )
                    continue
                raise MigrationError(
                    f"Migration {migration.version} checksum mismatch. Database={row.get('checksum')} code={migration.checksum}")
        if not pending:
            return
        # PostgreSQL deployments should use their own server backup policy; local
        # SQLite gets an automatic, application-owned safety copy.
        if self.store.kind == "sqlite" and self.paths.database.exists() and self.paths.database.stat().st_size:
            self.backups.create("migration")
        for migration in pending:
            try:
                with self.store.transaction():
                    pg = self.store.kind == "postgres"
                    for stmt in migration.statements:
                        is_alter = stmt.lstrip().upper().startswith("ALTER TABLE")
                        # V115.1: on PostgreSQL a failed statement aborts the whole transaction
                        # ("current transaction is aborted…"), so an ignorable duplicate column
                        # made every later statement fail and a NEW PostgreSQL database could not
                        # be set up at all. Each ALTER gets its own savepoint to roll back to.
                        if pg and is_alter:
                            self.store.run("SAVEPOINT aew_migration_stmt")
                        try:
                            # migrations run before the cache holds anything: nothing to stage, and staging
                            # cannot read every statement (a sub-select's WHERE in an UPDATE broke it)
                            self._run_unstaged(stmt)
                            if pg and is_alter:
                                self.store.run("RELEASE SAVEPOINT aew_migration_stmt")
                        except Exception as stmt_exc:
                            # Additive migrations may meet a column that already
                            # exists in a pre-versioned database. Ignore *only* the
                            # precise duplicate-column condition; swallowing every
                            # ALTER error can hide syntax, permission or corruption
                            # failures and falsely mark the migration successful.
                            if is_alter and self._is_duplicate_column_error(stmt_exc):
                                if pg:
                                    self.store.run("ROLLBACK TO SAVEPOINT aew_migration_stmt")
                                continue
                            raise
                    self.store.run(
                        "INSERT INTO schema_migrations(version,name,applied_at,checksum,execution_status) VALUES(?,?,?,?,?)",
                        (migration.version, migration.name, datetime.now(timezone.utc).isoformat(), migration.checksum, "SUCCESS"),
                    )
            except Exception as exc:
                raise MigrationError(f"Migration {migration.version} ({migration.name}) failed: {exc}") from exc
