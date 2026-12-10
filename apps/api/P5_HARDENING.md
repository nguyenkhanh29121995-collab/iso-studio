# P5 — AI, Script Runtime, and Secret Hardening

P5 is deliberately security- and isolation-focused. It preserves the P0–P4 behavior while moving slow/untrusted work away from critical runtime resources and removing long-lived credentials from persistent workspace JSON.

## Dedicated AI execution pool

All provider calls now go through `BoundedAIExecutor` (`app/services/ai_executor.py`). The AI pool is separate from the interactive request executor and persistence executor.

Defaults:

- `API_WORKSPACE_AI_WORKERS=3`
- `API_WORKSPACE_AI_QUEUE=24`
- `API_WORKSPACE_AI_TIMEOUT_SECONDS=70`
- `API_WORKSPACE_AI_RETRIES=2`
- `API_WORKSPACE_AI_CIRCUIT_FAILURES=3`
- `API_WORKSPACE_AI_CIRCUIT_COOLDOWN_SECONDS=30`

Transient provider failures (rate-limit, 502/503/504, connection/timeout style failures) receive bounded jittered exponential retries. Repeated provider failures open a short provider-scoped circuit breaker. `/api/product/health` exposes the AI executor snapshot through `runtime.ai`.

## Script isolation

Pre-request and post-response/test scripts prefer `frontend/public/script-sandbox.js` (also shipped as `/script-sandbox.js` in `frontend-dist`).

The compatibility sandbox:

- executes in a dedicated Web Worker rather than the workspace main thread;
- terminates the worker when the configured time budget is exceeded (default 3000 ms, hard capped at 15 s);
- limits nested `pm.sendRequest` calls (default 5, hard capped at 20);
- bridges `pm.sendRequest` through the local controlled `/api/send` path;
- disables direct `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `importScripts`, nested Worker creation and direct DOM/storage APIs inside the worker;
- supports `pm.test`, `pm.expect`, `pm.variables`, `pm.environment`, `pm.collectionVariables`, `pm.cookies` and callback-style `pm.sendRequest`;
- returns environment/request mutations to the host after execution instead of sharing the live DOM/runtime object.

This is a strong browser isolation boundary for accidental/malicious workspace scripts, but it is not advertised as a formally verified hostile-code VM. A future commercial hardening step can replace the worker evaluator with a dedicated embedded JavaScript engine with memory quotas.

## Request credential vaulting

Before workspace/recovery persistence, the following request fields are moved to `SecretStorageService` and replaced by a marker in SQLite/PostgreSQL/recovery JSON:

- bearer/OAuth access token;
- Basic password;
- API-key value;
- OAuth client secret;
- OAuth refresh token;
- OAuth authorization code;
- proxy password;
- encrypted mTLS private-key password.

Secrets are hydrated only when the workspace/recovery payload is loaded back for the signed-in user. Existing old plaintext rows are migrated opportunistically on the next workspace save.

AI provider keys already used the OS credential vault. P5 additionally removes the plaintext "reveal saved key" API behavior: administrators can replace or clear a key, but the server does not return an existing saved key to browser JavaScript.

## Regression coverage

`tests/check_p5_hardening.py` verifies:

1. request credentials are absent from persisted request JSON;
2. collection and draft-tab recovery payloads are redacted and rehydrated;
3. AI executor capacity is bounded;
4. transient AI retry and circuit-breaker behavior;
5. script sandbox assets/worker timeout/direct-network restrictions;
6. saved AI keys cannot be revealed through the API.

P0–P4 regression suites continue to pass after the P5 changes.
