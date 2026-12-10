# API Engineering Workspace 1.0 — User Guide

## Installing on macOS

Download the signed/notarized DMG for your Mac architecture, open it, and drag **API Engineering Workspace** to **Applications**. The commercial build contains its own runtime; Python, Node.js, Rust, npm, Cargo and Homebrew are not end-user prerequisites.

Application data lives separately under `~/Library/Application Support/com.apiengineering.workspace/`. Replacing or deleting the `.app` does not delete that directory.

## First workspace

Open the application and use Collections to create or import your first API workspace. Environment values belong in Environments. Provider passwords/API keys are stored through the OS credential vault where the commercial security boundary supports them.

## Spring Boot discovery

Open **Engineering Center → API Discovery**, register or choose the backend source folder, then scan. Large scans show real phase/file progress. Re-scan registered projects uses incremental fingerprints and parser filtering to avoid reparsing unchanged/unrelated files.

## Requests

Create a request, choose method/URL, configure params/auth/headers/body/scripts/tests and Send. Outbound HTTP work runs as a background request job so a slow or hung target API does not block the rest of the application. Cancel terminates the request token.

## Backup and restore

Open **Product Settings → Data Safety** (and, in rebuilt source UI, **Settings → Data Safety**).

- **Backup Workspace** creates a consistent SQLite backup after `integrity_check`.
- **Restore** validates the selected backup, creates a safety copy of the current workspace, restores atomically, then restarts the engine.

Never copy a live `workspace.db`/WAL pair by hand as a backup strategy.

## Crash/startup recovery

If startup fails, the native Tauri recovery window remains open. It can restore the latest backup, export diagnostics, or open logs even when normal workspace startup failed.

Regular editing is persisted by the workspace autosave mechanism and a separate recovery journal is written under `recovery/sessions/`.

## License

The first run creates a 14-day trial. A production personal license uses a signed entitlement. Expiration never deletes workspace data; the sidecar changes mutating APIs to read-only while backup/restore/diagnostics/activation remain available.

## AI BYOK

Built-in and custom provider keys are stored in the OS credential vault in the commercial runtime. Older plaintext keys in `workspace_settings` are migrated to the vault on first read and scrubbed from the DB. Saved secrets are no longer revealable in full; replace a key when necessary.

## Diagnostics

Use **Product Settings → Diagnostics → Export Diagnostic Bundle**. The ZIP contains system/app/database/migration metadata and redacted logs. It intentionally excludes `workspace.db` and masks common passwords, cookies, authorization headers and tokens.

## Uninstalling

Deleting **API Engineering Workspace.app** uninstalls the application executable only. It does **not** remove your workspace data. To permanently remove data, explicitly delete `~/Library/Application Support/com.apiengineering.workspace/` after making any backup you want to keep.
