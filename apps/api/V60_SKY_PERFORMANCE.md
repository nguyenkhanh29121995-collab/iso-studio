# V60 — Galaxy background kept, app smooth again

## Analysis (v59)
Runtime audit of the Orbit theme at 1600×900:
- **13 live `backdrop-filter` surfaces**, several nested (sidebar → rail + panel; window frame → tab row,
  crumbs, URL bar, resolved line, request pane, response pane) with 8–18 px blur.
- Under them an **always-moving sky**: galaxy drift, two twinkling/parallax star layers, mouse parallax
  transitions and a full-screen constellation canvas redrawn ~15×/s (1.5× DPR, `mix-blend-mode: screen`,
  polled by a 60 Hz `requestAnimationFrame` loop).
- Every sky frame and every drag/resize frame invalidated all 13 blurs → the GPU re-blurred most of the
  screen continuously. Paint-driven animations that never stop (AI button borders, status-pill sheen,
  focused URL rim) added continuous repaints; a root-level `:has(.overlay.show)` rule made every DOM
  change (typing) re-check the whole sky subtree.

## Fix (look unchanged — screenshot diff vs v59: mean 0.4/255, 0.08% of pixels)
1. No live blur over the sky: backdrop-filter removed from all persistent surfaces (menus, command
   palette, toasts and the modal scrim *while shown* keep theirs). The window frame, the only translucent
   surface where the blur was visible, gets a denser tint (.52 → .76).
2. Sky isolated: `contain: strict` + own compositing layer; canvas at 1× backing store, normal blending,
   paced by a ~14 fps timer instead of 60 Hz polling, stopped when the tab is hidden.
3. **Interaction-aware sky**: dragging (splitters, sidebars, grips, flow nodes, selections, native
   drag & drop), wheel scrolling, window resize and open dialogs set `o-busy` / `o-modal`; the sky freezes
   on its current frame (nothing disappears) and canvas, parallax and spotlight pause, resuming ~0.3 s after
   the interaction ends. Drag frames therefore only pay for the app's own layout.
4. Always-on paint animations stepped (URL focus rim, AI button border, status-pill sheen) and paused
   while busy; root `:has()` replaced by a class toggled from the existing refresh.

## Measured (headless Chromium, software rendering — relative numbers)
| Scenario | v59 | v60 |
|---|---|---|
| Idle frame rate | 8.9 fps | 46 fps |
| URL focused, idle | 8.4 fps | 44–54 fps |
| Hover across the UI | 10 fps | 19 fps |
| Splitter drag: avg / p90 frame | 176–265 / 283–367 ms | 53–57 / 83 ms |

## Files
`frontend/public/theme-orbit.js` = `frontend-dist/theme-orbit.js`; cache key `theme-orbit.js?v=v60`
(React dev index, production index, Classic UI). New test `tests/check_v60_sky_performance.py` (11/11).
Full suite 39/42: `check_v41_response_tools`, `check_v44_response_tools_splitter` and
`check_v52_theme_orbit` fail identically on the unmodified v59 package (the last one because of v53–v59
changes to spotlight/materialize/rim animations, not because of V60).
