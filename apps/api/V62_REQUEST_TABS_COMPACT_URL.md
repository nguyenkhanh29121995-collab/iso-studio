# V62 — Request tabs: one clean rounded shape; compact URL row

## Tabs (Orbit theme)
Causes found:
- Each active tab carried two 14×14 px pseudo-element "concave feet" painted outside its box. With only
  4 px between tabs they covered the neighbouring tab's lower corners with square patches — corners looked
  uneven and the fill read as a rectangle behind the rounded border.
- The active tab was 6 px taller than the others (50 vs 44) and had an inset orange line only on its top
  and left edges, so its two corners looked different.
- The active tab tried to hide the card's top border by overlapping it by 1–2 px, but the horizontally
  scrolling tab strip clips anything below it, so a line stayed under the "active" tab.
- Card gradients started at the padding box, so the transparent top border showed the repeated *bottom*
  of the gradient: a dark 1 px seam under the active tab (most visible on Flow tabs).

Fix: all tabs 40 px, 12 px top radius on both sides, flat bottom, 1 px border on three sides, fill clipped
to the padding box (`overflow:hidden`), no pseudo-elements; the active tab uses the card's top colour and
a symmetric highlight. The card's top edge is drawn by a 1 px layer with a gap measured exactly under the
active tab (`--o-tab-l / --o-tab-w`, updated on tab change, strip scroll and resize) for request cards and
Flow panes; card gradients start at the border edge.

## Compact URL row
URL field, method selector and Send share one 40 px row (was 50/50/42); method 118 px wide at 14 px
(was 170 px at 17 px), URL text 14 px (was 16.5 px), crumbs/sub-tabs slightly tighter.

Files: `theme-orbit.js` (public = dist, cache key `v62b`). Test: `tests/check_v62_request_tabs.py` 9/9.

## V64 — no notch under an inactive first tab
Tabs always start at the card's left edge, but the card's top-left corner was only squared while the *first*
tab was active. With another tab active, the inactive first tab sat on top of an 18 px rounded corner and a
curved sliver of sky showed between them. The card (request crumbs and Flow pane, incl. their edge/streak
layers) now always has a square top-left corner, so the first tab's left border continues straight into the
card's. Test: `check_v62_request_tabs.py` 10/10. Cache key `theme-orbit.js?v=v64`.
