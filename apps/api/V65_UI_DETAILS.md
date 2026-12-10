# V65 — Stable sidebar icons, response scrolls inside its code box, uncut shadows

## 1. Import / + New flicker on every sidebar click
Every click on a collection or request makes the runtime rebuild the side-panel header, recreating
`#importCol` / `#newCol` as plain text buttons ("Import", "+ New"). They only became icons after the helper
tagged them (`data-aew-ico`) on the next animation frame, and the style change was transitioned — so the
buttons flashed text → icon each time. Measured at re-render time in V64: `12px` text, 37 px / 35 px wide.

Fix: the icon look is matched by id (`#importCol`, `#newCol`, `#envSidebarAdd`, `#flowSidebarImport`,
`#flowSidebarAdd`, `#knowledgeSidebarAdd`) in both `ui-polish.js` and the Orbit theme, so the rebuilt
buttons are icons from their very first style; the base icon style has no transitions. The data attribute
is still set for accessible names and tooltips. Measured now at re-render time: `0px`, 28 × 28 — always.

## 2. Response scrollbar inside the code wrap
Pretty / Raw (`.code`) and Preview (`pre.out`) grew to their full height and `#resPanel` scrolled, so the
scrollbar sat on the panel edge outside the code box and the toolbar scrolled away. `#resPanel` now becomes
a flex column for those views (as Tree and Table already were): toolbar and hints stay fixed, the code box
fills the rest and scrolls itself, with a slim scrollbar inside its rounded border.

## 3. Rounded shadows cut straight (Orbit)
`.main` and `.body` were `overflow:hidden`; `.request-workspace` fills `.main` exactly and the rails sit at
the edges of `.body`, so their soft rounded drop shadows were clipped by those rectangles and ended in straight
lines at the corners. The wrappers now let shadows through (`overflow:visible`, no paint containment on
`.main`); panels still clip their own content and `#root` clips at the window edge.

Files: `ui-polish.js`, `theme-orbit.js` (public = dist), cache keys `v65`.
Test: `tests/check_v65_ui_details.py` 5/5.

## V66 — the panel never scrolls; every body view uses the code-wrap scrollbar
V65 still showed a `#resPanel` scrollbar in two situations:
- **Tree** view had no box of its own — its scroller spanned the whole panel, so the scrollbar sat on the
  panel edge. It is now a code-wrap box (same background, border and radius as Pretty/Raw) that scrolls itself.
- In a short response pane the toolbar plus the three-line error hint (4xx/5xx) left the code box almost no
  height, so the panel overflowed and scrolled again. The panel is now always a non-scrolling flex column for
  Pretty / Tree / Table / Raw / Preview (toolbar and hint fixed, the box takes the rest), and the hint is a
  single line (full text in its tooltip, actions on the right), aligned with the box.
Test: `check_v65_ui_details.py` 6/6 (Pretty, Tree, Raw, Preview with the error hint shown). Cache keys `v66`.
Also: the active-tab gap in the card edge is re-measured when tab widths change without a class change
(title edited, dirty dot, font load) via a ResizeObserver; `check_v62_request_tabs.py` waits a frame before
measuring (it was flaky ~40% because it read the value in the same frame as the change).
