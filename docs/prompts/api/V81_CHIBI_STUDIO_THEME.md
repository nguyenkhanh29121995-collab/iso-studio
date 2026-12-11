# V81 — Chibi 3D "Studio" theme

## Why

In V80 the Chibi theme stacked three CSS layers: the Orbit-derived dark base, the V79 pastel layer and the V80 "clean" pass. Many base rules carry hard-coded dark colours behind `#id` and `:is(#id …)` selectors, which outranked V80. The visible results were:

- the active sub-tab label was white on white;
- `#reqPanel`, search fields and dropdowns had dark inset shadows;
- the sidebar Import/New buttons stayed dark;
- Send and the rail logo showed a mirror reflection;
- toasts had dark text on a dark background.

## What changed

`frontend/public/theme-chibi.js` only.

- **Old layers replaced.** The V79 and V80 layers are removed and replaced by one V81 "Studio" layer that matches the reference design:
  - `#f3f5f9` page and white cards;
  - pink Send, navy Save / Diff / AI Debug / AI Tests, outlined Code / Docs;
  - pink ink under active tabs and green count badges;
  - light request editor and dark navy response code;
  - pink-tint active item in Pretty/Tree/Table;
  - pink Wrap pill and a stored-responses row.
- **Specificity.** V81 rules use the prefix `html[data-theme="chibi"]:not(#aew-chibi-k):not(#aew-chibi-k2)`. The two `:not(#id)` add two ids of specificity, so the layer outranks every base rule without editing the Orbit-derived base.
- **Reflections.** Base reflections are cancelled with a transparent reflect mask, because Chromium ignores `-webkit-box-reflect:none` in this cascade.
- **Artwork.** Added a chibi fox logo, a pink mascot above the "Build / Test / Ship / with joy." tagline, and a pink rail badge. All are inline SVG data URIs, with no new asset files.
- **Logo colour.** The logo shows "API" dark and "Studio" pink. JS measures the first word and writes only the CSS variable `--k-api-w`; the React-owned text is never modified.
- **Unchanged.** Layout geometry and behaviour are the same as Orbit: labelled rail, breadcrumb, tab gap, sliding ink and sidebar drag mapping.
- **Version.** `?v=v81` in `frontend/index.html` and `postman-clone.html`.

## Validation

- `node --check frontend/public/theme-chibi.js` passed.
- Rendered with headless Chromium against the running backend at 1760×920. States covered:
  - Body / Params / Headers / Scripts tabs;
  - Pretty / Tree / Table response views;
  - theme menu, environment menu and command palette;
  - Environments, History, Flows and Knowledge views.
- A computed-style scan for leftover dark or orange surfaces outside code areas returns no hits. The only matches are the intentional logo gradient and the icon masks.
- `frontend-dist/` in the archive is still the old v70 build. Rebuild the frontend (`npm run build` / the usual build script) so the React UI picks up the new file.

## V81.2 — response toolbar and divider fix

- **Duplicate divider.** The line under the request and response sub-tabs appeared twice. `.req-tabs-head` / `.res-head` draw a full-width divider, and the `.subtabs` strip inside drew its own. The strip border has been removed, so one divider remains.
- **Toolbar buttons.** Wrap, Copy and ⋯ were squashed to 20px tall. Wrap and Copy are now 32px pills, and ⋯ is a 32×32 square button.
- **Version.** Cache-bust bumped to `?v=v81b`.

## V82 — Chibi 3D "puffy" pass

Layout is unchanged from V81. This pass adds the chibi character:

- **Page.** Pastel pink / lavender / blue gradient with a light sprinkle of stars and dots. It is an inline SVG pattern, with no new asset files.
- **Cards.** Rounder cards (22px) with a 2px white rim and a soft lilac drop edge.
- **Puffy 3D buttons.** Each button has a coloured bottom edge (pink, navy or white) and presses down on click.
  - Applies to Send, Save, Diff, AI Debug, AI Tests, Wrap, Copy, Code, Docs, the sidebar buttons and the avatar.
- **Method badges.** HTTP methods show as candy pills in the tree, the request tabs and the method button. The colour is taken from each method's own colour through `color-mix`.
- **Navigation rail.** Icons sit in white bubbles. The active item is a pink 3D bubble with a white icon, and icons bounce slightly on hover.
- **Tabs.**
  - The active request tab has a rounded bubble top with a pink tint.
  - The sub-tab ink is a 3px pill with a small heart.
  - Status and count badges are rounded with a 3D edge.
- **Code and editors.** The response code panel is rounded with a dark 3D edge. The request editor is rounded.
- **Menus.** Menus, toasts and modals are rounded with a white rim.
- **Mascot and logo.**
  - The mascot bobs gently and blinks every ~4s; the blink is SMIL inside the SVG.
  - The fox logo wiggles on hover.
  - The 200 status pill pops in.
- **Motion.** All motion is inside `@media (prefers-reduced-motion:no-preference)`, so it switches off when reduced motion is enabled.
- **Version.** Cache-bust bumped to `?v=v82`.

## V83 — mascot-only corner + more chibi

- **Bottom-left corner.** The "Build / Test / Ship / with joy." text is removed; only the mascot remains, centred under the rail. It hops when hovered.
  - `ensureTagline()` no longer writes text.
  - An element left over from an older version is emptied on the next refresh.
- **Cat ears.** Pink cat ears sit on the rail badge and the avatar; the avatar's ears wiggle on hover.
- **Page pattern.** Paw prints are added to the sparkle pattern.
- **Empty response panel.** A sleeping mascot with floating "z z z" appears above "Send the request to see the response."
- **Request in flight.** A bouncing mascot replaces the orange ring spinner.
- **Send button.** The paper-plane icon flutters on hover.
- **Small touches.** Candy-pink scrollbars, rounded checkboxes and pink tree carets.
- **Motion.** All motion stays behind `prefers-reduced-motion`.
- **Version.** Cache-bust bumped to `?v=v83`.

## V84 — Settings next to the mascot

- **What changed.** The Settings button now sits right above the mascot in the bottom-left corner.
  - Previously the rail stopped 104px short of the bottom, which was room for the old 4-line tagline.
  - It now stops 60px short, which is just the mascot's height.
  - Settings is still pushed to the bottom by `.rail-spacer`, so it now lands a few pixels above the mascot.
- **Scope.** The change applies only when the mascot is visible (≥1201px wide and ≥761px tall). On smaller screens the mascot is hidden and the rail uses the full height, as before.
- **Version.** Cache-bust bumped to `?v=v84`.

## V85 — method colours, status colours, stored-response row

- **Method menu colours.** Each option in the method menu now shows its own colour: GET green, POST pink, PUT blue, PATCH violet, DELETE red, HEAD teal, OPTIONS fuchsia.
  - Cause: the generic menu rule forced every option dark.
  - Each option also gets a coloured dot. Hover and the selected state use a tint of the method's colour, and the selected option shows ✓.
- **Status pill colours.** The status pill in the response head and in Stored responses now follows the real status: green for 2xx, amber for 3xx, red for 4xx/5xx.
  - Cause: V81 hard-coded both pills green, overriding the colour the runtime sets inline.
  - Tint, rim and 3D edge are now derived from `currentColor`.
- **Stored-response row.** The row is now a symmetric pill: equal rounding on both ends, 44px tall, with the status chip on the left and a pill-shaped View button on the right. The button no longer touches or breaks the rim.
- **Version.** Cache-bust bumped to `?v=v85`.

## V86 — light account menu, no jump when leaving a flow

- **Popups that were still navy.** The following were still painted navy by the base layer; they now match the other white chibi menus:
  - the account menu, bell panel, theme menu, tab overflow menu, "more" (⋯) menu and dropdown menus;
  - the help and pro dialogs, the engineering overlay, the tooltip and the test dock;
  - the "+ New" / Import buttons in the Environments, Flows and Knowledge sidebars.
- **Account menu.** Items are dark text, pink on hover; Sign out is red. The avatar button no longer gets a grey square on hover or while the menu is open, so the cat ears stay visible.
- **Whole request card jumped.** Clicking a request tab while a flow was open made the whole request card jump down.
  - Cause: `renderCrumbs()` removed the breadcrumb while a special tab was open and re-inserted it one animation frame after the URL bar reappeared, so the card jumped 46px.
  - Fix: the breadcrumb now stays in the DOM and CSS hides it together with the URL bar (`.chibi-crumbs:has(+ .urlbar.special-hidden)`). Measured frame-by-frame: the card lands in its final position on the first frame.
- **Tab label jumped 1px.** The active tab's label also moved 1px.
  - Cause: inactive tabs had a 1px border and the active tab a 2px border with no bottom border.
  - Fix: every tab now uses the same 2px border (bottom transparent), so the label no longer moves.
- **Version.** Cache-bust bumped to `?v=v86`.

## V88 — readable request body editor and key/value table

- **Raw body editor.** The editor (`#bodyEditor`, `.code-editor`) is not an `.editor`, so it had picked up the dark-surface JSON palette on a white background. The result was light-blue keys, pale-pink strings and near-invisible punctuation.
  - It now has its own light palette:
    - keys: indigo, bold;
    - strings: deep pink;
    - numbers: green;
    - booleans and null: violet;
    - punctuation: slate.
  - Surface: soft lilac, 16px corners. Line numbers are readable and the hovered line is highlighted.
  - Focus border: pink instead of orange.
  - `{{variables}}` in the body are chips: teal when defined, red when unresolved.
- **Key/value table.** This covers the request body Table view and the response Table view.
  - The key column is tinted lilac, with a divider line and bold indigo text; the Key header matches.
  - Values are plain white cells.
  - Edit fields only show a border on hover or focus. The textarea resize grips are hidden.
  - "+ Add a field" is a pink pill button, and the delete icon turns red on hover.
  - Note: rows are appended without a `<tbody>`, so these selectors do not use `tbody`.
- **Version.** Cache-bust bumped to `?v=v88`.
