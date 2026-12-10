# P3 — Folding the helper layers back into the source (requires a working frontend build)

## Why
The shipped UI is the built bundle plus ~3,300 lines of runtime helpers that patch it from outside:
`ui-fixes.js` (189), `request-pro-next.js` (1,008), `ui-polish.js` (912), `theme-orbit.js` (1,198), and a
few edits made directly inside `frontend-dist/assets/index-*.js`. Most UI bugs of the last versions came from
these layers fighting each other (`!important` chains, rules written against DOM they do not own, a helper
re-writing built CSS at run time, one frame of un-styled DOM before a helper reacts). This cannot be fixed
further without a build: the source (`frontend/src`) has to become the single place where UI is defined.

## Blocker in this sandbox
`frontend/node_modules` in the package is a set of empty stubs and there is no network, so `npm ci` /
`npm run build` cannot run here. On a dev machine: `cd frontend && npm ci && npm run build`.

## Order of work (each step: build → `python3 tools/run_checks.py` → `tests/check_visual_regression.py`)
1. **Build baseline.** Rebuild unchanged source; note every difference to today's `frontend-dist` (the
   helpers keep working on top). Commit the fresh `frontend-dist` — its content-hashed file names also end the
   "immutable asset, same name" cache problem for good (`tools/version_dist_assets.py` becomes unnecessary).
2. **Runtime patches → source.** Move the edits made in `index-*.js` (V51 save warnings, V67 expandable
   long lines, `__AEW` hooks) — they already exist in `workspaceRuntime.js`, so the rebuild picks them up.
3. **Pure-CSS parts → `workspace.css`**, grouped by component, without `!important`:
   - response area (V36/V65/V66/V69: scroll box, compact hint, stored-responses strip, min heights),
   - tabs (V62/V69), sidebar icon buttons (V52.5/V65), fields, toasts, tooltips.
   Delete each rule from the helper in the same commit; the visual test must stay green.
4. **State classes → runtime.** Replace what helpers compute on every mutation (`aew-scrollbox`,
   `aew-checked`, `aew-no-vars`, `aew-fade-l/r`, tab-gap variables, sidebar width mapping) with classes/styles
   the runtime sets when it renders; drop the helper MutationObservers.
5. **Orbit theme → `themes/orbit.css` + `orbitSky.ts`** (the sky, worker, spotlight). The theme file keeps only
   tokens and component skins; layout rules move to the base CSS so every theme gets them.
6. **Delete** `ui-fixes.js`, then the polish/theme helpers once empty; keep `request-pro-next.js` features by
   porting them to React/runtime modules one at a time.

## Safety net already in place
- `tests/check_visual_regression.py` (baselines per machine: run once with `--update` on the dev machine).
- Functional checks for everything moved: v51–v69 test files in `tests/`.
