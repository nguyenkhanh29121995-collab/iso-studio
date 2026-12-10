# Storage Engine implementation

Implemented desktop storage selection under **Settings → Storage**.

- Local SQLite or PostgreSQL storage engine.
- PostgreSQL host, port, database, username, SSL mode and CA certificate are stored in `storage.json` under the Tauri app data directory.
- PostgreSQL password is stored in the OS credential vault through Rust `keyring` (macOS Keychain / Windows Credential Manager / Linux Secret Service).
- Password is never passed on the sidecar command line. Tauri injects `DATABASE_URL` into the sidecar environment.
- PostgreSQL startup is strict: a failed PostgreSQL connection does not silently fall back to SQLite.
- Startup recovery offers: Retry PostgreSQL, Work Offline with SQLite, Cancel startup.
- Test Connection is side-effect free (`SELECT 1` only).
- Explicit SQLite → PostgreSQL and PostgreSQL → SQLite migration actions reuse the application's storage schema/copy logic.
- Choosing Work Offline is session-only; it does not overwrite the configured PostgreSQL engine.

Validation performed in this workspace:

- `python3 -m py_compile app/_legacy.py` passes.
- SQLite storage probe smoke test passes and does not bootstrap users.
- `node --check frontend/src/runtime/workspaceRuntime.js` passes.
- Full Tauri compile was not available because this execution environment has no `cargo` binary.
- Frontend package build could not be completed because dependencies were not installed and `npm ci` timed out in the execution environment.
