# Canvas login implementation

The authentication screen shown before React mounts is served by `LOGIN_PAGE_HTML` in `app/_legacy.py`. It has been redesigned as a split login / animated space-canvas layout while preserving `/api/login`, `X-Desktop-Token`, session flow and redirect semantics.

A matching React source component is included at:

- `frontend/src/auth/LoginPage.tsx`
- `frontend/src/auth/LoginPage.css`

The current application intentionally keeps the pre-React login boundary so unauthenticated users cannot mount the workspace runtime before a valid session exists.

Validation performed:

- `python3 -m py_compile app/_legacy.py`
- `python3 tests/check_server.py` -> 8/8
- `python3 tests/check_discovery.py` -> 13 endpoints

The container used to package this source could not complete `npm ci` because `zustand@4.5.7` was not present in the local npm cache and external dependency installation timed out. The production `frontend-dist` from the previous verified package is therefore retained. The new login still renders immediately because it is served before React/Vite assets are mounted.
