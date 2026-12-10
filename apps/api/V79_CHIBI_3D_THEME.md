# V79 — Chibi 3D Theme

## Scope

Adds a new `Chibi 3D` theme while leaving `Orbit 3D` unchanged.

### Reused Orbit layout/behaviour

- Floating 3D workspace layout
- Labelled left navigation rail
- Request-tab/card geometry and active-tab gap
- Breadcrumb above the URL bar
- Request/response split behaviour
- Sliding active sub-tab indicator
- Response status animation
- Rounded panel shadows
- Continuous time-based background motion
- Background stays alive during normal click, middle-click, wheel and scroll
- Heavy drag/modal/resize interactions may temporarily reduce expensive effects

### Chibi visual layer

- Pastel pink / lavender / sky-blue palette
- Soft toy-like panel depth and rounded shadows
- Pastel planet system, sun, stars and sky assets
- Chibi mascot decoration in the left rail footer
- Soft 3D navigation buttons and Send button
- Light workspace shell with dark high-contrast code/editor surfaces
- Chibi-specific scrollbar, status, dropdown and modal styling

## Files added

- `frontend/public/theme-chibi.js`
- `frontend/public/theme-chibi-sky-worker.js`
- `frontend/public/theme-chibi-galaxy.webp`
- `frontend/public/theme-chibi-stars.webp`
- `frontend/public/theme-chibi-grain.webp`

## Integration changes

- Registered `chibi` in React and Classic theme registries.
- Loaded `/theme-chibi.js?v=v79` in React and Classic HTML entry points.
- Added Chibi root assets to the backend hard-refresh allow-list.
- Updated parity/theme-count tests and parity manifest to include Orbit + Chibi.

## Validation performed

- `node --check frontend/public/theme-chibi.js` — passed.
- `node --check frontend/public/theme-chibi-sky-worker.js` — passed.
- `python -m py_compile app/_legacy.py` — passed.
- Static registry/asset checks — passed.

Frontend Vitest/build was not completed in the packaging environment because the project archive did not contain `node_modules` and `npm ci` did not complete in the available environment. No test pass is claimed for that step.
