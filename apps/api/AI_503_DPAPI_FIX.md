# AI settings 503 / Windows secure-vault fix

## Root cause
Commercial secret-storage hardening made Python `keyring` mandatory. On some Windows/local `py app.py` environments the package imports successfully but its selected credential backend cannot store a password. `POST /api/ai/settings` therefore returned `503 SECRET_STORAGE_UNAVAILABLE`.

A separate frontend regression allowed delegated `#aiSaveSettings` handlers to accumulate if the workspace runtime was mounted more than once, so one click could emit many identical POST requests.

## Fix
- Keep OS `keyring` as the primary vault.
- On Windows, fall back to CryptProtectData/CryptUnprotectData (DPAPI) when keyring is unusable.
- Persist only DPAPI ciphertext under the application config directory (`secure-secrets.dpapi.json`).
- Never write plaintext AI keys to workspace.db or normal config JSON.
- Opportunistically migrate DPAPI fallback values back into keyring when the primary backend becomes healthy.
- Make AI Save/Clear delegated handlers idempotent with jQuery event namespaces.
- Disable Save while the request is in flight and surface backend errors.

## Verification
- `python3 tests/check_server.py`: 8/8 PASS
- `python3 tests/check_discovery.py`: PASS (13 endpoints)
