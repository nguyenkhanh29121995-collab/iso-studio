# API Engineering Workspace 1.0 — Commercial Architecture

## Product boundary

The macOS commercial build has three runtime layers:

1. **Tauri shell** — application/window lifecycle, native dialogs, Keychain, storage selection, startup recovery and future signed updater integration.
2. **React frontend** — UI only. It does not own secrets or entitlement decisions.
3. **Python sidecar** — workspace API, discovery, workflow runtime, Git/AI/data processing and the authoritative server-side entitlement gate.

Mutable user data is never packaged in the `.app` or `.dmg`.

## Application data

On macOS Tauri passes `app_data_dir` to the sidecar as `--data-dir`. The canonical path is:

`~/Library/Application Support/com.apiengineering.workspace/`

Layout:

- `workspace.db` — primary local SQLite database.
- `backups/` — migration/update/manual/restore safety copies.
- `logs/` — desktop and sidecar logs.
- `config/` — non-secret configuration and license metadata.
- `cache/` — rebuildable data.
- `recovery/sessions/` — atomic crash-recovery snapshots.
- `diagnostics/` — redacted diagnostic bundles.

PostgreSQL credentials are stored by the Tauri shell in the OS credential vault. AI BYOK secrets are stored via the OS credential vault and removed from `workspace_settings` during migration-on-read.

## Database safety

`MigrationService` owns schema version/checksum validation. The existing proven schema is migration `1 / legacy_schema_baseline`; future schema changes must be represented as explicit numbered migrations rather than silently appended to startup behavior.

SQLite migration flow:

1. Open local database.
2. Ensure `schema_migrations` exists.
3. Validate checksums of already applied migrations.
4. Create a consistent SQLite backup before pending migrations.
5. Execute migration in a transaction where supported.
6. Record version/name/timestamp/checksum/status.
7. Continue startup only after migration succeeds.

A migration exception terminates sidecar startup. Tauri remains open on the Recovery UI so the user can export diagnostics or restore the latest backup.

## Backup / restore

`BackupService` uses SQLite's online backup API instead of copying a live WAL database file. Every backup is validated by `PRAGMA integrity_check`. Restore validates the selected file, creates a safety backup of the current workspace, atomically swaps the DB file, and requires an engine restart.

Retention defaults:

- Daily: 7
- Weekly: 4
- Migration: 3
- Update: 3
- Restore: 3
- Manual: 20

## Crash recovery

The normal workspace autosave remains the source of truth. In addition, a recovery snapshot is atomically written after two seconds of inactivity. It contains tabs/drafts/environment/UI state and is stored outside the database so a database startup failure does not destroy the user's last editing session.

## Licensing

The sidecar enforces read-only mode. Frontend controls are not authoritative.

Default unlicensed behavior:

- first run starts a 14-day trial;
- after trial expiry, writes are rejected while reads, backup, restore, diagnostics and activation remain available;
- workspace data is never deleted because of license state.

Production activation expects:

- `API_WORKSPACE_LICENSE_SERVER`
- `API_WORKSPACE_LICENSE_PUBLIC_KEY` — URL-safe base64 Ed25519 public key

The server returns a signed entitlement. The client verifies its signature, device binding and expiry before accepting it. Offline grace is derived from the signed entitlement.

## Diagnostics

Diagnostic bundles include system/app/database/migration metadata and redacted logs. Passwords, auth headers, bearer tokens, API keys and cookies are masked before writing the ZIP.

## Startup failure boundary

The Tauri loading window is independent of the sidecar. If the sidecar fails, the window remains visible and exposes:

- Retry PostgreSQL (when applicable)
- Work Offline with SQLite (explicit, never automatic)
- Restore Latest Backup
- Export Diagnostics
- Open Logs
- Cancel Startup

This boundary is intentionally native so a broken database or Python startup does not remove the recovery path.
