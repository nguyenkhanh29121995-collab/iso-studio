# V38 UI Fix

Base: V37. Scope: the UI defects found by a real-browser sweep of V37 (1500×950 and
1280×720, dark and light themes). Backend and P0–P7 behaviour are unchanged.

| # | Defect in V37 | Fix |
|---|---|---|
| 1 | Workspace Settings button did nothing (`undefined is not iterable`): the production bundle's rail label table had no `knowledge` entry. | Bundle now falls back to a generic label, as `workspaceRuntime.js` already did. |
| 1b | Storage / Data Safety / License / Diagnostics tabs never attached: the enhancement ran in a microtask **before** the modal was created. | `workspace-settings-enhancement.js` runs after the click handlers (`setTimeout` 0 and 60 ms). |
| 2 | With a right drawer open on a 1280 px screen, Docs covered the right rail and Headers/Test Results/Timing disappeared; at 1500 px Timing was cut off under Diff. | URL-bar actions become icon-only (with tooltips) when the centre column is under 820 px; the response header puts tabs on their own row when everything does not fit. |
| 3 | Code Laboratory stayed on "Loading..." without internet (Monaco is loaded from jsDelivr); Engineering Center editors likewise. | Monaco failure is detected (script error, loader rejection, or 15 s timeout). Code Laboratory then shows the built-in renderer; Engineering Center editors become textareas. |
| 4 | AI Tests editor: strings, keywords, numbers, comments not coloured (CSS only targeted `.code-lines`/`.ai-code-body`). | Token colours added for the generated-tests editor. |
| 5 | AI Debug lists had no bullets or numbering; gap above the first heading. | List styles restored; first-child margin removed. |
| 6 | Environments drawer: selector cut to "S…", Delete on its own row, key column ~50 px, ✓/× stacked. | Drawer row wraps sensibly; column widths adjusted only when the drawer is under 440 px, so manual column resizing still works on wider drawers. |
| 7 | Engineering Center ignored Escape and backdrop clicks; the resize grip covered the last card. | Escape (outside Monaco/open dropdowns) and backdrop click close it; the content area gets bottom padding. |

## Files

- `frontend/public/ui-fixes.js` (new, mirrored to `frontend-dist/`): layout CSS, Monaco
  fallback, Engineering Center keyboard/backdrop. Uses ResizeObserver rather than CSS
  container queries, because container queries would make `.main` the containing block
  for fixed-position dropdowns. Added to `FRONTEND_ROOT_ASSETS` in `app/_legacy.py`.
- `request-pro-next.js`: CSS for items 4 and 5.
- `workspace-settings-enhancement.js`: item 1b.
- Bundle: `index-v38.js` (item 1) and `EngineeringCenter-…-v38.js` (item 3). All chunks
  renamed `-v38` because `/assets/*` is served as `immutable`.
- Source parity: `EngineeringCenter.tsx` has the same textarea fallback; `workspaceRuntime.js`
  already had the settings fallback.

## Tests

- `tests/check_v38_ui.py` (new, Playwright): 15 checks, one or more per defect. The Monaco
  CDN is blocked inside the test so the offline path is exercised on any machine.
  All 14 original checks fail on V37 and pass on V38.
- `tests/check_v37_build_integrity.py`: now compares every helper script URL between the
  source and dist `index.html`, and includes `ui-fixes.js` in the parity check.

## Known limits

- The Monaco fallback is read-only for Code Laboratory (as before, it is a generated
  snippet) and a plain textarea in Engineering Center: no syntax colouring offline.
- If Monaco needs more than 15 s to load on a slow proxy, the fallback is used for the
  rest of the session. Reload once the network is available.
- A real `npm ci && npm run build` is still recommended to fold these into hashed bundles.

After deploying: stop old Python processes, restart, hard refresh (Ctrl+F5).
