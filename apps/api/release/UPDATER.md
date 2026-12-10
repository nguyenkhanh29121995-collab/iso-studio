# Signed updater deployment

Tauri updater is intentionally not pointed at a fake production endpoint in source control. Before release, configure the production updater plugin with the public updater key and channel endpoint. Private signing keys stay in CI secrets.

Required channel URLs:

- `/update/stable/latest.json`
- `/update/beta/latest.json`
- `/update/internal/latest.json`

The publishing job must only upload a manifest after the updater artifact signature exists. `scripts/generate_update_manifest.py` also records SHA-256 for independent integrity/audit metadata.

Release flow:

1. Build signed application/updater artifact.
2. Create automatic `update` DB backup.
3. Generate manifest from the signed artifact.
4. Publish artifact and manifest atomically where possible.
5. Client downloads and verifies the updater signature before installation.
6. New version launches and applies versioned DB migration.
7. If startup fails, Recovery UI provides restore/diagnostics; executable rollback is handled by release/install infrastructure.

Do not commit the Tauri updater private key or Apple signing credentials.
