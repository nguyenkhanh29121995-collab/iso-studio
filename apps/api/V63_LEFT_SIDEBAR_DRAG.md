# V63 — Left sidebar resizes smoothly in the Orbit theme

## Cause
The Orbit theme gave `#leftSidebar` a minimum open width (330 px, 280 px ≤1200 px wide, 240 px ≤900 px)
to make room for its wider labelled rail. The runtime's drag handler kept shrinking the sidebar's inline
width down to its 50 px floor, but the min-width held the panel still, so the cursor moved on while nothing
moved. On release below 58 px the runtime collapsed the sidebar — which looked like an automatic jump to 0.
(The base themes and the right sidebar have no such floor, so they tracked the cursor.)

A second, smaller jump: before the first resize the runtime sets no inline width, so the panel showed its
natural content width (~335 px) while the drag started from the stored `sidebarWidth` (270 px) — ~30 px jump
on the first drag.

## Fix (theme-orbit.js only)
- Removed the three min-width floors.
- The visible width is now a continuous function of the runtime width W (`--o-sbw-vis`, updated by a
  MutationObserver on the sidebar's own style, i.e. in the same frame as the drag):
  V = W + E for normal widths (E = labelled rail + gap − 50, so the content width equals the base theme's);
  between W = 58 and 58 + 2E it eases linearly to the rail width F; below 58 it stays at F.
  The panel therefore follows the cursor down to the rail and collapsing on release changes nothing visually.
- Before the first resize, W is taken from the runtime's stored `sidebarWidth`, so the first drag starts
  exactly where the panel is.
- Side panel content clips cleanly while narrow (`min-width:0; overflow-x:hidden`).

Measured: cursor → sidebar edge stays within 4–7 px while shrinking, reaches the rail before release,
0 px change on collapse, grows smoothly when dragged open again.
Test: `tests/check_v63_left_sidebar_drag.py` 6/6. Cache key `theme-orbit.js?v=v63`.
