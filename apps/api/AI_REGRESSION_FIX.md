# AI regression fix

This patch fixes regressions introduced by the Commercial 1.0 secret-storage refactor.

## Fixed

- AI settings/save no longer terminate the HTTP connection on credential-vault failures.
- `requirements-optional.txt` now installs `keyring`, matching the dependency set used by the common local/build workflow.
- Built-in AI keys remain outside `workspace.db` and use macOS Keychain / Windows Credential Manager through `keyring`.
- Chat and Conversations are no longer hidden merely because the selected provider has no key yet.
- AI bootstrap has a recoverable error state instead of remaining stuck on Loading when one request fails.
- Custom-provider name normalization is null-safe.
- Additional old-data `.toLowerCase()` paths are null-safe.
- The currently served `frontend-dist` bundle receives the critical Chat/Conversation/null-safety fixes as well as the React source.

## Validation

- `python3 -m py_compile app/_legacy.py app/services/secrets.py`
- `node --check frontend/src/runtime/workspaceRuntime.js`
- `node --check frontend-dist/assets/index-B1sbqm3G.js`
- `python3 tests/check_server.py` => 8/8 passed
- `python3 tests/check_discovery.py` => 13 endpoints
- HTTP probe without keyring: GET `/api/ai/settings` => 200; POST save => structured 503 JSON rather than `ERR_EMPTY_RESPONSE`.
