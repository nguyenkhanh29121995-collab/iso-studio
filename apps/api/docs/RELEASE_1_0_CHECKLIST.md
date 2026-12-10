# 1.0 Release Gate

A release build must not be promoted until every unchecked production-dependent item below is verified on real hardware.

## Data safety
- [x] Version/checksum migration table exists.
- [x] SQLite migration creates a safety backup.
- [x] Integrity check API exists.
- [x] Manual backup and restore are available.
- [x] Restore creates a backup of the current workspace.
- [x] Crash recovery journal exists outside the DB.
- [ ] Upgrade tests from three real historical DB fixtures pass.

## Startup
- [x] Sidecar failure leaves the Tauri recovery window open.
- [x] Recovery can restore latest backup/export diagnostics/open logs.
- [x] PostgreSQL never silently falls back to SQLite.
- [ ] Warm startup <5 s on production signed build.
- [ ] First startup <12 s on Apple Silicon and Intel.

## Security
- [x] PostgreSQL password is stored in OS credential vault and not argv.
- [x] Built-in/custom AI provider keys migrate out of DB into OS credential vault.
- [x] Diagnostic export redacts common credentials/tokens.
- [x] Entitlement is enforced server-side in read-only mode.
- [ ] Security suite confirms all supported AI flows redact secrets/PII.

## Distribution
- [ ] Apple Silicon build signed/notarized/stapled.
- [ ] Intel build signed/notarized/stapled.
- [ ] Gatekeeper assessment succeeds on clean Macs.
- [ ] No Python/Node/Rust/Homebrew required on end-user Mac.

## Update
- [ ] Production updater endpoint and public key configured.
- [ ] Update artifacts signed.
- [ ] v1 -> next version update + migration + data retention verified.
- [ ] Rollback procedure exercised.

## Licensing
- [x] 14-day local trial state exists.
- [x] Expiry transitions to read-only, never deletes data.
- [x] Signed entitlement client and offline grace logic exist.
- [ ] Production license service endpoints deployed.
- [ ] Activation/deactivation/renew/revoke/device reset tested end-to-end.

## Quality
- [ ] 80–120 backend tests.
- [ ] 40–60 frontend tests.
- [ ] 20–30 E2E tests.
- [ ] 20 Spring fixture projects, >95% route detection.
- [ ] 10–20 beta users for 1–2 weeks.
- [ ] >=99.5% crash-free sessions.
- [ ] Privacy Policy / EULA / OSS Licenses / Third-party notices approved.
