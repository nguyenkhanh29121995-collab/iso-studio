# Feature inventory — commercial 1.0 scope

Status values: Stable / Partially Working / Prototype / Not Working / Deprecated / Candidate for Removal.

| Feature | Frontend entry | Backend / runtime | Data | External dependency | v1 status |
|---|---|---|---|---|---|
| REST API Client | RequestWorkspace + workspaceRuntime | `/api/send/start`, request worker | requests/history/responses | network | Stable candidate |
| Collections | Left sidebar | `/api/workspace` | collections/folders/requests | — | Stable candidate |
| Environments | Left sidebar | `/api/workspace` | environments/variables | — | Stable candidate |
| API Documentation | Request/Docs UI | docs routes | docs | optional AI | Partially Working |
| API Tests | Request tests | runner/assertions | scripts/run items | network | Stable candidate |
| Spring API Discovery | Engineering Center | `app/engineering/discovery.py` | discovery metadata | javalang/TS adapters | Partially Working |
| Workflow Debugger | WorkflowStudio | runner/workflow routes | flows/runs | network/AI | Partially Working |
| Git Sync | Engineering Center | engineering integrations | project metadata | git | Partially Working |
| AI BYOK | AI panels | AI provider runtime | metadata only; keys in Keychain | provider APIs | Partially Working |
| Storage selection | Product Settings | Tauri + sidecar | config | SQLite/PostgreSQL | Implemented |
| Versioned DB migration | startup | MigrationService | schema_migrations | SQLite/Postgres | Implemented baseline |
| Automatic/manual backup | Product Settings | BackupService | backups/ | SQLite | Implemented |
| Restore | Product Settings/recovery | BackupService | workspace.db | SQLite | Implemented |
| Crash recovery journal | workspace runtime | RecoveryService | recovery/sessions | — | Implemented foundation |
| Trial/license | Product Settings | LicenseService | config + signed entitlement | license server | Client implemented; server required |
| Diagnostic bundle | Product Settings/recovery | DiagnosticsService | diagnostics/ | — | Implemented |
| Signed auto-update | Tauri/release pipeline | updater release infra | — | update host/signing key | Release infrastructure required |
| macOS signing/notarization | release scripts | codesign/notarytool | — | Apple Developer account | Scripted; credentials required |
| Onboarding/docs | future first-run UI | docs | — | — | Partial |
