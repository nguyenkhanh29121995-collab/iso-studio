# V99 History freeze fix

Fixes a UI freeze introduced by V98 when entering/opening History.

## Root causes

1. `MutationObserver` watched the whole document and called `renderLoadMore()` synchronously. That function assigned `textContent` on every callback, producing another `childList` mutation. While History was visible this could become a self-triggering microtask loop and peg the UI thread.
2. A History snapshot always started in `pretty` view. For a large stored JSON response, the first `renderAll()` could synchronously parse/format the multi-MB response before V97's periodic large-response guard ran, freezing the UI.

## Fix

- DOM observer updates are coalesced through one `requestAnimationFrame`.
- History paging controls mutate DOM only when label/disabled state actually changes.
- Polling fallback is reduced to 1.5s and only schedules an idempotent refresh.
- History responses larger than 1 MiB open in `raw` before the first render.
- Existing History snapshot data is preserved; switching to Pretty remains a user action.
- Cache keys bumped to `v9-freeze-fix`.
