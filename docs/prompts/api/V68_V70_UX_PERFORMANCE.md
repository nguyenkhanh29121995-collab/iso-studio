# V68 – V70 — Steps 1–3 of the UI/UX plan

## Step 1 — P0 fixes + performance (V68/V69)
**Response body could disappear.** The pane is header + `#resPanel` + stored responses; toolbar, error hint
and stored responses were fixed-height, so in a short pane the code box was squeezed to 0 px.
- The body box (Pretty/Tree/Table/Raw/Preview) keeps ≥ 120 px.
- *Stored responses* collapse to a one-line header (click to open; remembered). Open, the list is capped
  at 160 px / 38 % and scrolls.
- The request pane gives way first (down to 170 px); the response keeps ≥ 260 px unless you collapse it.
**Truncated names.** Side-panel titles ellipsize without pushing the action icons out; truncated tree
items and tab titles get the full name as a tooltip.
**Performance** (profiled with CDP: time was dominated by style/paint, not JS):
- Cursor spotlight: the glow and rim-light are two tiny layers moved by `transform`; the panel is no
  longer repainted on every mouse move.
- Grain texture: pre-rendered 13 KB WebP tile instead of an SVG `feTurbulence` filter.
- Long responses: code rows use `content-visibility:auto` — off-screen rows skip layout/paint.
- Built-stylesheet `:has()` selectors (radio labels, command palette, code language menu, schema panel)
  are rewritten in place to equivalent state classes, so DOM changes no longer re-check large subtrees.
- Drag-state rules with a universal subject (`body.col-resizing *` …) re-styled the whole document at the
  start/end of every splitter/column/flow drag (~200 ms with a large response). Rewritten to target only
  the resizing panes; the drag cursor is carried by a full-window shield instead of inherited styles.

## Step 2 — P2 layout (V69)
- Request tabs shrink with ellipsis before overflowing; the active tab is scrolled into view; the tab strip
  edges fade when more tabs are hidden.
- Header compacts at ≤ 1500 px (workspace caption, Offline label) and ≤ 1320 px (local-server pill → dot,
  workspace name) instead of clipping text.
- The resolved-URL line only appears when the URL contains `{{variables}}`.

## Step 3 — P3 foundations + P4 features (V69/V70)
- **Stale bundles fixed:** `/assets/*` is served `immutable` for a year, so patched bundles with the same
  name never reached browsers. `tools/version_dist_assets.py vNN` renames every tagged asset and rewrites
  all references (index.html, dynamic imports, chunk imports). Now `index-v70.js` etc.
  A real `npm run build` (content hashes) makes the tool unnecessary.
- **Visual regression tests:** `tests/check_visual_regression.py` compares Dark 1600, Orbit 1600 and
  Orbit 1280 with stored baselines (`tests/visual_baseline/`, machine-specific; `--update` to refresh).
- **Paste a cURL into the URL bar** → imported into a new draft tab with the runtime's own importer
  (method, URL, params, headers, auth, body). `window.__AEW.importCurl` exposed (source, Classic, bundle).
- **Auto-named tabs:** an unsaved "Untitled request" is named after method + path while you type
  (`GET /…/42/items`); a name you typed yourself is never changed; it becomes the Save default.
- Already present in the runtime (no change needed): variable hover tooltip, unresolved-variable checks
  before sending, cURL import dialog.

## Not done here (needs a working frontend build on your machine)
Folding the helper layers (`ui-fixes`, `request-pro-next`, `ui-polish`, `theme-orbit`) into
`workspace.css`/runtime with design tokens, a content-hashed build, Monaco editors for Script/Schema,
masking secret variables, empty-workspace onboarding.

## Tests
New: `check_v69_ux.py` (9/9), `check_visual_regression.py` (4/4), `check_v70_p4.py` (4/4).
Cache keys: `ui-polish.js?v=v70`, `theme-orbit.js?v=v70`, bundle `index-v70.js`.

## V71 — follow-up
- **Stored responses keep their original look** (always listed, runtime styling; the V69 one-line collapse
  and its toggle are removed). In a very short pane the list simply yields height to the body box first
  (header row always visible).
- **The response pane can be dragged all the way down again** (to its header) and collapses on release,
  as before. The V69 floors (response ≥ 260 px, request shrinking first) are removed.
- The body box keeps 120 px while the pane has room; the Pretty/Tree/Raw/Preview scroll-box layout no longer
  depends on a JS flag arriving a frame later (direct-child `:has` on `#resPanel`, cheap).
- Orbit: the *default* split (until you drag the splitter yourself) is 34 % (28 % on windows ≤ 800 px tall)
  for the request pane, because this theme adds breadcrumb/URL/tab rows above it — laptop windows show the
  body by default.
- `#resPanel` uses `overflow:clip` in body views, so in a very short pane it cannot be scrolled even
  programmatically (focus/scrollIntoView) — the toolbar never shifts.
- Tests: visual-regression baselines refreshed (default split); `check_v51_editor_resize.py` now expects the
  response to go down to its header (was a 100 px floor); `check_v65_ui_details.py` accepts `clip`;
  `check_v69_ux.py` 10/10.
Cache keys `ui-polish.js?v=v71b`, `theme-orbit.js?v=v71`.
