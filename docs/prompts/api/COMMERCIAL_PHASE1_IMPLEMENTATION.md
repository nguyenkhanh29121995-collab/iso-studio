# Commercial Phase 1 implementation status

This source tree is the commercialization foundation for **API Engineering Workspace 1.0.0**. It intentionally separates items that are implemented in code from release gates that require external credentials, production services or real-device validation.

## Implemented in this revision

### Data safety / storage
- canonical macOS app-data layout under Tauri `app_data_dir`;
- versioned/checksummed `schema_migrations` table;
- legacy schema registered as migration 1;
- commercial workflow/version/run tables as migration 2;
- SQLite backup before pending migration;
- automatic daily/weekly backup with retention;
- manual backup/list/restore APIs and UI;
- restore integrity validation + safety backup + forced engine restart;
- SQLite `integrity_check` in health/backup path;
- mutable `workspace.db` removed from source package and ignored by Git.

### Crash/startup recovery
- atomic `recovery/sessions/desktop.json` journal;
- normal workspace autosave remains active;
- Tauri startup window survives sidecar failure;
- Recovery UI actions: restore latest backup, export diagnostics, open logs, cancel;
- PostgreSQL failure remains explicit: Retry / Work Offline / Cancel, no silent fallback.

### Desktop architecture/startup
- commercial source routes Tauri frontend assets directly from the app bundle;
- API traffic is proxied from native assets to the loopback Python sidecar via a random per-launch token;
- CORS/preflight is scoped to desktop-token mode;
- macOS sidecar build changed to PyInstaller `--onedir` fixed runtime + tiny Tauri launcher, avoiding per-launch `_MEI*` extraction;
- sidecar logs moved under `logs/` and storage config under `config/`.

### Security / BYOK
- PostgreSQL password remains in OS credential vault and off command-line argv;
- built-in AI keys moved from `workspace_settings` to OS credential vault;
- custom AI provider keys moved from DB to OS credential vault;
- legacy AI keys migrate-on-read and are scrubbed from database metadata;
- saved AI secrets are no longer revealable in full;
- diagnostic bundles redact common auth/password/token/cookie patterns and never include `workspace.db`.

### Trial / personal license client
- 14-day first-run trial;
- signed Ed25519 entitlement verifier;
- resettable installation/device fingerprint uses random installation ID plus device context, not one hardware value;
- expiry/grace/read-only states;
- write enforcement is in Python/backend, not frontend;
- expiry never deletes data;
- activation/deactivation client API and Product Settings UI.

### Diagnostics
- health endpoint with storage, integrity, migration and license state;
- redacted diagnostic ZIP;
- Product Settings diagnostics UI;
- startup recovery diagnostics works before Store construction.

### Distribution/release foundation
- app/package versions normalized to 1.0.0;
- Tauri updater artifacts enabled at bundle time;
- macOS signing/notarization/stapling script;
- Apple hardened-runtime entitlements file;
- per-architecture CI/release example;
- signed updater manifest generator;
- release/data-safety checklist;
- architecture/data ownership/feature inventory/user guide/legal placeholders.

## External configuration required before commercial release

The following cannot be truthfully completed from source code alone:

1. **Apple signing/notarization** — requires your Apple Developer ID certificate/team and Notary credentials.
2. **Production updater** — requires the final Tauri updater public key, private signing key in CI, HTTPS artifact host and stable/beta/internal endpoints.
3. **Production license server** — requires `API_WORKSPACE_LICENSE_SERVER`, an Ed25519 signing key held only by the server, and the matching `API_WORKSPACE_LICENSE_PUBLIC_KEY` bundled/configured for the client.
4. **Billing/device portal** — external service/domain/account decisions are required.
5. **Closed beta crash-free rate** — must be measured with real users/devices.
6. **Final legal documents** — drafts require legal review.

## Existing feature work still requiring acceptance hardening

The repository already contains Spring discovery, workflow debugging, Git integration, AI proposals/undo/redaction and test tooling. They have not been represented here as “production complete” merely because code exists. The release checklist still requires the requested 20 Spring fixtures, 80–120 backend tests, 40–60 frontend tests, 20–30 E2E tests, real Apple Silicon/Intel smoke tests, update rollback exercise and beta metrics.

## Build note

The supplied ZIP intentionally does **not** include `frontend/node_modules`. Tauri's `tools/build_tauri_frontend.cjs` runs locked `npm ci --include=dev` when dependencies are absent, then compiles TypeScript/Vite. This avoids the partial `node_modules` state that previously caused `Cannot find type definition file for 'vite/client'`.
