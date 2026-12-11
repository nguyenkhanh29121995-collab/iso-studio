# V51 — P1 (part 1): workspace save no longer depends on the credential vault; Classic UI restored

## 1. Workspace save failed completely when the OS credential vault was unavailable

Root cause: `_secure_workspace_payload()` moves request credentials (auth token/password/
API key/client secret/refresh token, proxy & client-key passwords) into the OS vault before
persistence. If the vault could not be created or written (no keyring backend, locked
Keychain, broken Credential Manager, Linux without Secret Service), it raised, and
`POST /api/workspace` returned 500. Result: *every* change — collections, tabs,
environments — was lost on reload, although only a credential was at risk.
Same for `/api/recovery/session`, so the crash-recovery journal failed too.

Fix (`app/_legacy.py`):
- Vault construction/write failures are caught. Secrets are already replaced by
  `REQUEST_SECRET_MARKER` in the payload, so plaintext still never reaches the DB.
- The marker is kept (not blanked): a vault that is only temporarily failing keeps its link
  to a value it already holds.
- A failed vault delete is ignored (an orphaned entry is referenced by nothing).
- The route returns `{"ok": true, "warnings": [{"code": "SECRET_STORAGE_UNAVAILABLE", "count": N, "error": "..."}]}`.
- UI (React src, built bundle, Classic): shows one warning toast per distinct situation —
  "Saved — but N credential(s) could not be stored… will be empty after reload" — instead of
  "Could not save your changes".

## 2. Classic UI (`/classic`) did not start at all

Root cause: a cache-bust edit appended `<script src="/script-sandbox.js">` and
`<script src="/request-pro-next.js?v=…">` to the *first* `</body>` in `postman-clone.html`,
which is inside the export-HTML template literal. A browser ends an inline `<script>` at the
first literal `</script>`, so the 820 KB runtime was cut mid-file → `Unexpected end of input`.
Fix: removed the two tags from the template; they remain at the real document end.

Also found (not changed): Classic loads jQuery from cdnjs, so it does not work offline.

## Tests
- `tests/check_v51_vault_unavailable_save.py` (4/4): no vault, failing vault write, failing
  delete, route/UI contract.
- `tests/check_v51_classic_integrity.py` (3/3): splits inline scripts exactly like the HTML
  tokenizer and runs `node --check` on each; fails on the original V50 file.
- Browser: React and Classic both save and show the warning (verified with Chromium).
- Full `tools/run_checks.py`: 37/39. The two failures (`check_v41_response_tools`,
  `check_v44_response_tools_splitter`) are identical on the unmodified V50 package → P2.
