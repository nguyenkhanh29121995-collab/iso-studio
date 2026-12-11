# V47 — AI dock horizontal splitter direction fix

## Problem
When AI Debug, AI Tests, or Diff was docked, `.pane-req` was forced to about 112–120px. The horizontal splitter still used the normal formula `startReqH + delta`, so dragging downward increased the request pane height.

## Fix
- Detect the AI response dock for the entire drag lifetime using `.pane-res.aew-split` + `#aewTestDock`.
- While the AI dock is open, invert only the request/response splitter delta: downward drag now reduces `.pane-req`; upward drag increases it.
- Use the rendered request-tab header height as the request pane floor while the AI dock is open, instead of the normal 120px floor, so the request pane can actually shrink below 120px without hiding its tab header.
- Normal request/response mode keeps the existing splitter direction and 120px minimum.
- Preserve the V46 behavior that releases `.aew-dock-max` on a real drag without a visual jump.
- Updated the React runtime, classic parity HTML, and the current production bundle.
