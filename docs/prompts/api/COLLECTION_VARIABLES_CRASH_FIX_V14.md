# V14 — Collection variables startup crash/freeze fix

## Root cause

V13 correctly deduplicated the HTTP request to `/api/variables`, but `varsFor()` could be called many times during a single `renderAll()` pass. Each call attached its own `.then(() => renderAll())` to the same in-flight Promise. When the one HTTP request completed, all callbacks fired together and triggered a render storm, making the desktop WebView freeze or crash.

## Fix

- Keep request deduplication with `VARS_INFLIGHT`.
- Add `VARS_RENDER_PENDING`, keyed by collection id.
- Allow only one UI refresh callback while variables for a collection are loading.
- Coalesce the refresh through `requestAnimationFrame`.
- Guard `renderAll` and swallow rejected refresh callbacks so variable loading can never crash startup.

The lazy loading behavior from V13 remains: the app no longer fetches variables for every collection at startup.
