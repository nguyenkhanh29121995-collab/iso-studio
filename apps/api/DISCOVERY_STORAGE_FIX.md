# Discovery 22% + Storage visibility fix

## Discovery model phase

The UI percent reserves 0-10% for browser file reads and scales backend progress into 10-100%. Backend model resolution at 13% therefore rendered as ~22% and previously emitted no intermediate progress while `_java_models` worked.

Changes:
- Java/Kotlin model candidates are indexed first.
- Brace matching is computed once per source file in a linear pass.
- Model resolution reports processed/total files continuously.
- Recursive/nested schema expansion has depth and node budgets so pathological DTO graphs cannot expand without bound.
- `tests/check_discovery_performance.py` covers 500 cross-linked DTOs.

## Storage selector

The source Settings modal previously rendered Storage only when `desktopBridge.runtime() === "tauri"`, and the prebuilt commercial frontend shim used native IPC only. This made the database selector unavailable when launching with `py app.py`.

Changes:
- Settings -> Storage renders in browser/dev and Tauri modes.
- Browser/dev mode uses `/api/storage/config`, `/api/storage/test`, and `/api/storage/migrate`.
- Password stays in the OS credential vault through `keyring`; it is never stored in storage.json or passed in argv.
- `py app.py` honors the saved storage engine on its next startup.
- PostgreSQL is strict when selected; no implicit SQLite fallback.
- `psycopg[binary]` is now included in `requirements-optional.txt`, which is the dependency file used by the supplied build command.
- Rust and Python now share the same credential-vault service/account, with Rust retaining a legacy read fallback.
