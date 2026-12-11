# V50 — Schema tools functional fix

## Root causes

1. Request-schema buttons were injected dynamically by `request-pro-next.js`, but their click handling depended on delegated listeners attached to `#reqPanel`. With React re-rendering/replacing the request panel, the visible controls could exist while the original delegated listener was no longer the reliable owner of the actions.
2. **Validate current body** validated only the schema already persisted in `/api/schemas`. It ignored the schema currently being edited. Therefore a newly entered/changed schema could appear to do nothing until it had first been saved.
3. Validation silently returned `true` for missing/unsupported request body modes and for missing schemas, giving the user no feedback.
4. **Generate body from schema** generated a preview modal and required a second click before applying the body. The generated body also was not surfaced clearly as the active request body.
5. There was no **Generate schema from body** action even though the Schema workspace is expected to support working in both directions.
6. The helper script was still loaded with the old `?v=v45` cache key, so a new desktop/web build could continue using an older cached `request-pro-next.js`.

## Changes

- Schema controls now bind directly to their generated panel, while the delegated handler remains as a fallback.
- **Validate current body** uses the JSON Schema currently visible in the editor first. It does not require saving before validating.
- Validation now reports meaningful errors for:
  - empty body;
  - non-Raw body;
  - non-JSON body;
  - invalid body JSON;
  - invalid schema JSON;
  - missing schema.
- Added **Generate schema from body**:
  - object properties;
  - required keys;
  - arrays;
  - strings / integers / numbers / booleans / null;
  - lightweight format detection for date, date-time, e-mail and HTTP(S) URI;
  - string examples where appropriate.
- **Generate body from schema** now applies the generated JSON directly to the active request (`raw` + `json`) and preserves the existing request model.
- Schema example generation supports `example`, `default`, `enum`, object, array, numeric, boolean and null types.
- **Save request schema** still supports an empty editor as an explicit schema removal.
- Existing response-schema tools remain intact:
  - Insert example;
  - Save response schema;
  - Check current response.
- Bumped the static helper URL to `request-pro-next.js?v=v50` in React, production dist and Classic UI to prevent stale-cache execution.

## Regression boundary

No splitter / AI Dock layout code was changed in V50. The V48/V49 drag direction, pointer capture, Stored Responses overflow fix and true AI Dock collapse logic are preserved.

## Verification

- `node --check frontend/public/request-pro-next.js` — PASS
- `node --check frontend-dist/request-pro-next.js` — PASS
- `python tests/check_server.py` — PASS (8/8 server/integration groups)
- A dedicated browser regression test was added as `tests/check_v50_schema_tools.py`. The execution environment blocks Chromium navigation to local HTTP with `ERR_BLOCKED_BY_ADMINISTRATOR`, so interactive browser execution could not be completed here; the test remains in the package for execution on the normal development machine/CI environment.
