# Data ownership — v1.0

| Data | Authority | Durable location | Backup required | Secret |
|---|---|---|---|---|
| Collections / requests / history | Python storage | `workspace.db` | Yes | No |
| Environments / non-secret variables | Python storage | `workspace.db` | Yes | No |
| Secret variables | Secret vault boundary | OS credential vault where supported | No plaintext backup | Yes |
| Workspace/UI state | Python storage + recovery journal | DB + `recovery/sessions` | Yes | No |
| Workflow definitions/runs | Python storage | `workspace.db` | Yes | potentially sensitive |
| Discovery metadata | Python storage | `workspace.db` | Yes | No |
| Docs/tests | Python storage | `workspace.db` | Yes | No |
| Git configuration | Python storage/config | DB/config | Yes | credentials excluded |
| AI provider metadata | Python storage | `workspace.db` | Yes | No |
| AI API keys | SecretStorageService | macOS Keychain | No plaintext backup | Yes |
| PostgreSQL password | Tauri | macOS Keychain | No plaintext backup | Yes |
| License metadata/cache | LicenseService | `config/` | Yes | signed entitlement only |
| Logs | app/sidecar | `logs/` | Diagnostic only | redacted on export |
| Crash recovery | RecoveryService | `recovery/sessions/` | Temporary | may contain drafts |
