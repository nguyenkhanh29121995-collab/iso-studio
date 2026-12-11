# V61 — Smoother, higher-FPS galaxy background

V60 removed the live blur over the sky. With nothing re-blurring it any more, the sky no longer needs to
be throttled — V60's throttles are what now made it look choppy:
- galaxy drift `steps(1000)` over 200 s ≈ 5 fps, star twinkle `steps(12)` ≈ 2 fps (visible opacity jumps),
  star parallax `steps(1300)` ≈ 5 fps;
- the constellation canvas redrawn ~14 fps on the main thread.

## Changes
1. **Galaxy, star twinkle and star parallax run continuously** (ease-in-out / linear instead of `steps()`).
   They animate only `transform` / `opacity` on their own layers inside the isolated `#orbitSky`, so the
   compositor (GPU) plays them at the display refresh rate with no main-thread work.
2. **Constellation network renders in a Web Worker on an OffscreenCanvas** (`theme-orbit-sky-worker.js`,
   same-origin file so it is allowed by the desktop CSP) at the display refresh rate; it never competes
   with clicks, typing or drags. Motion is time-based (same speed at 30/60/120 fps). If a frame keeps
   costing > 9 ms the worker drops itself to 30 fps and retries full rate later. Cursor position is sent at
   most once per frame.
3. Fallback when OffscreenCanvas / workers are unavailable: the same drawing on the main thread at
   ~30 fps (was 14), also time-based.
4. Unchanged from V60: the sky freezes during drags / wheel scrolling / window resize / open dialogs,
   pauses when the tab is hidden, the theme is off or "lite" effects are active, and respects
   `prefers-reduced-motion`.

`window.__AEW_ORBIT_SKY__` shows the live renderer state (`renderer`, `fps`, `mode`, canvas size).

## Files
`frontend/public/theme-orbit.js` = `frontend-dist/theme-orbit.js` (cache key `v61`), new
`theme-orbit-sky-worker.js` (public + dist, whitelisted in `FRONTEND_ROOT_ASSETS`).
Visual diff against V60 (static frame): mean 0.03/255.

## Tests
`tests/check_v60_sky_performance.py` 14/14 (adds: worker renderer, 1× canvas, fps ≥ 24 in headless
software rendering, no stepped sky timing, paused state reported while dragging).
Note: the test sandbox has 1 CPU core and no GPU, so compositor animations are rasterised in software
there; on a normal desktop (GPU compositing, worker on another core) the sky costs the main thread
essentially nothing.
