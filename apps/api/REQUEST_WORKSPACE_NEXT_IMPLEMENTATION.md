# Request Workspace Next

This increment builds on Request Workspace Pro without replacing the existing request engine.

## Implemented

### Postman-style script compatibility
- `pm.sendRequest(url|spec, callback)` is available in pre-request and test scripts.
- `pm.cookies.get/has/toObject` is available.
- Existing `pm.test`, `pm.expect`, `pm.variables`, `pm.environment`, `pm.collectionVariables`, request/response helpers remain available.
- Imported pre-request and post-response scripts continue to use the same runtime.

### Request schema-aware workflow
- Response schema remains supported.
- A separate request-body schema can be stored (`kind=request`).
- JSON bodies are validated before Send when a request schema exists.
- The Schema panel can validate the current body and generate an example body from examples/defaults/enums/types.

### Response Diff
- Keeps bounded local response snapshots per request.
- Compares the latest two response bodies.
- JSON is diffed by property/index path; text falls back to a root-level comparison.

### OAuth 2.0 advanced
- Client credentials, authorization code and refresh-token token exchange.
- PKCE authorization URL generation.
- Stores returned refresh token/expiry in the request auth state.
- Refresh button and best-effort automatic refresh before Send when expiry is known.

### AI request engineering
- AI Debugger sends redacted request/response context through the existing `/api/ai/chat` privacy boundary.
- AI Test Generator generates `pm.test` / `pm.expect` JavaScript and appends it to the Tests script only after user review/apply.

## Runtime compatibility
The source runtime and the shipped `frontend-dist` bundle are both patched. `request-pro.js` and `request-pro-next.js` are also loaded as public runtime enhancements so `py app.py` receives these features without requiring a local Vite rebuild first.

## Security notes
- The server-side AI endpoint still performs credential/session redaction.
- The AI debugger also masks obvious credential headers client-side before submission.
- This is a broader Postman-compatible scripting surface, but it is still the existing in-app JavaScript runtime; it is not yet a hardened OS-process sandbox with memory/process isolation.
