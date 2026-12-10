# Storage auto-selection

Default startup policy:

1. `--sqlite` forces SQLite for that process/session.
2. Otherwise the app loads a configured PostgreSQL connection (or `DATABASE_URL` / `--db`).
3. If no PostgreSQL config exists it probes the historical local default `postgresql://postgres:postgres@localhost:5432/apiclient`.
4. If a PostgreSQL driver is installed and the connection succeeds, PostgreSQL is used.
5. If the driver is missing or connection fails, startup continues with local SQLite.
6. `API_WORKSPACE_REQUIRE_POSTGRES=1` remains available for strict deployments where fallback is not allowed.

The Tauri sidecar follows the same policy. `Work Offline with SQLite` remains an explicit SQLite override for the current session.

Switching engines does not silently copy data. Use Settings → Storage migration actions to move data between SQLite and PostgreSQL.
