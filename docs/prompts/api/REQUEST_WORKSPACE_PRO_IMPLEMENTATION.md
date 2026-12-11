# Request Workspace Pro implementation

This build closes the main production gaps in the REST request workspace without replacing the existing request engine.

## Newly exposed / hardened

- Per-request timeout, redirect policy and redirect limit.
- Cookie jar reuse through the Python engine.
- TLS verification, minimum TLS version, custom CA and mTLS certificate/key paths.
- Per-request HTTP/HTTPS proxy configuration.
- Response protection with a configurable preview byte limit.
- DNS / connect / TTFB / download timing and redirect-chain response tab.
- Dynamic variables: `{{$timestamp}}`, `{{$isoTimestamp}}`, `{{$guid}}`, `{{$randomUUID}}`, `{{$randomInt}}`.
- Pre-send validation for missing URL, unresolved variables, invalid JSON and duplicate Content-Type.
- OAuth 2.0 token acquisition UI for the existing token endpoint, plus Bearer application to requests.
- Secret redaction in the backend request console for auth headers, cookies, API keys, tokens and password-like JSON fields.
- Existing cancellation/background-job isolation retained.
- Existing cURL import/export, multi-language code generation, autosave recovery, saved response examples and Postman pre-request/post-response script import retained.

## Large responses

The Python engine no longer buffers an unlimited body for preview. `maxResponseBytes` defaults to 5 MiB. Responses beyond the configured preview size are truncated for display and marked `truncated=true`; the UI shows an explicit warning.

## Tests

Run:

```bash
python tests/check_server.py
python tests/check_discovery.py
python tests/check_request_workspace_pro.py
```
