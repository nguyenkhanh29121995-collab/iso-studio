# V51 — UI polish (quick wins, no frontend rebuild required)

All changes live in a new helper `ui-polish.js` (public + dist identical, `?v=v51`, loaded by
the React dev index, the production index and Classic UI; whitelisted in
`FRONTEND_ROOT_ASSETS`). It never replaces React-owned nodes: icons are swapped with CSS masks,
labels are attributes, new UI is only appended into runtime-rendered containers.
**Fold it into `workspace.css` / `workspaceRuntime.js` on the next frontend rebuild.**

| Area | Before | After |
|---|---|---|
| Resolved URL | `{{baseUrl}}` value cut at 180px (`https://jsonplaceholder.ty…`) | Chip fits its text exactly (canvas-measured, no trailing gap; max 70%), the path ellipsizes, full URL in tooltip |
| Header icons | Two identical gears (environment editor, proxy settings) | Environment editor uses a sliders icon |
| Text size | 11 sizes incl. 7/8/9/10px labels | Floor 11px; decorative 7px "REQUEST ORBIT" label removed |
| Hit targets / a11y | 7 buttons < 24px, 1 unnamed button, rail icons title-only | All ≥ 24px, all named (`aria-label`), visible focus ring |
| Right rail | Always visible | Hide/show (button in rail, edge tab, Alt+Shift+R), remembered; auto-hidden below 1100px |
| Empty response | One line of text in half the screen | Last run from response history (status/time/when) + shortcut row |
| Body = none | Hint only | One-click Raw / form-data / urlencoded |
| Key/Value tables | 18% / 52% / 30% | 28% / 47% / 25% (only while untouched; user-resized widths kept) |
| Responsive | One breakpoint | ≥1400 full · 1100–1400 compact header · <1100 minimal |
| Consistency | Send button slanted clip-path, radii 0/8/9px | Shared radius token, Send uses it |
| Light themes | Accent links 2.7:1, variable value / "local server" low contrast | Darker text variants for light, paper, ghlight, solarized-light |
| Unsaved tab close | × discards silently (deliberately no confirm) | × still closes immediately, then an 8 s **Undo** toast restores the tab with its changes |
| Shortcuts | Ctrl+Enter, Ctrl+S, Ctrl+K/P, Ctrl+W/T | + Ctrl+L (URL), Alt+1…8 (request tabs; V92 — sections moved to Alt+Shift+1…8), Ctrl+Alt+←/→ (tabs), Ctrl+/ (shortcut list), Alt+Shift+R (rail) |

Runtime hook: `window.__AEW` now also exposes `renderAll`, `saveNow`, `queueSave`
(src, Classic and the built bundle). The V51 editor grips use `queueSave`, so a split set with a
grip now reaches the database immediately (previous V51 limitation removed).

## Not done here (needs a working frontend build)
- Replacing the textarea editors (Pre-request, Post-response, Schema) with Monaco.
- A real design-token system in `workspace.css` replacing the override layers.

## Tests
- `tests/check_v51_ui_polish.py` — 19/19 (Chromium).
- `tests/check_v51_editor_resize.py` — 10/10 (adds "split survives a reload").
- Full `tools/run_checks.py`: 38/40; the two failures are identical on the unmodified V50 package.
- Classic UI verified: loads, polish ready, runtime hooks present.

## V51.2 — groups 1, 2, 3, 7

| Group | Change |
|---|---|
| 1 Response | Status pill moved first and enlarged; response toolbar 63px → 39px; Download / Save response moved into a "⋯" menu (Wrap, Copy stay visible); header stays one row when it fits and wraps tabs onto a second row (never hides a tab) when it doesn't; actionable hint for 0/4xx/5xx with buttons (Authorization, Body, Schema, Headers, Settings, Environment, Response headers, AI Debug), dismissible per response |
| 2 Colours | Semantic roles: accent orange = actions · variables teal (`--var-ok`, darker on light themes) · unsaved amber (`--warn`) · active environment green (`--ok`, header dot and sidebar row now agree) · errors red |
| 3 Tooltips | Instant (70 ms) tooltips for both rails, header icon buttons and URL-bar buttons, positioned beside the rail, with keyboard hints; native `title` moved to `aria-label` so the slow browser tooltip does not double up; also shown on keyboard focus |
| 7 Notifications | One stack (bottom-right, above the footer, clear of the rail): runtime `#toast` messages are captured into it with a level from their colour (errors 9 s, warnings 7 s, success 3.2 s, pause on hover, × to close), repeats are counted (×2) instead of stacked, max 4; Undo-close uses the same stack; `window.AEWNotify(msg,{level,actions,timeout})` for other helpers. Blocking dialogs (request validation) stay dialogs. |

Found while testing (not changed): the runtime send crashes with
"Cannot read properties of undefined (reading 'trim')" when a request body is `{mode:'raw'}` without a
`raw` field (possible with imported/legacy data). Candidate for P2.

Tests: `check_v51_ui_polish.py` 29/29. Full suite 38/40 (same two pre-existing failures).

## V51.3 — Flow tab overlapped by the request/response UI

Cause: the runtime hides the request UI on Flow/special tabs with `.special-hidden{display:none!important}`
(specificity 0,1,0). Two helper rules forced a display value with `!important` and won:
`.pane-res.aew-split{display:grid!important}` (0,2,0 — whenever the AI dock was open) and V51
`.resolved{display:flex!important}` (same specificity, loaded later). So the response pane, the AI
dock and the resolved-URL line stayed on top of the flow canvas.

Fix: `.special-hidden.special-hidden.special-hidden{display:none!important}` safety net (0,3,0) in
`ui-polish.js`, `.pane-res.aew-split.special-hidden{display:none!important}` in `request-pro-next.js`,
and `.resolved:not(.special-hidden)` for the resolved-URL rule. Also: flow toolbar buttons no longer
wrap ("+ Block" on two lines). Test: `check_v51_ui_polish.py` 31/31 (flow ↔ request with the AI dock open).
