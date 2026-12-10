# Collection Variables performance fix

## Root cause

The collection module warmed `/api/variables` for every collection after startup:

```js
a.state.collections.forEach(c => loadVars(c.id));
```

With 7 collections this produced 7 GET calls immediately. In addition, `varsFor()` could be reached several times during the same render before the first fetch completed, because the cache only stored completed responses. That allowed duplicate requests for the same collection. A POST to `/api/variables` also refreshed every collection, causing another N-request burst.

## Fix

- Variables are now loaded lazily for only the active request/collection.
- `VARS_INFLIGHT` shares one Promise per collection so concurrent render calls cannot duplicate the same GET.
- A 60-second cache TTL avoids repeated reads during normal re-renders.
- Opening a request or collection proactively warms only that collection.
- A collection-variable POST invalidates/refreshes only the affected collection.
- A global-variable POST invalidates all caches but immediately reloads only the active collection.

Expected startup behavior: 0 variable calls when no request/collection needs them, or normally 1 call for the restored active collection rather than one call per collection.

## Collection tab UX

- Sticky collection header and section tabs.
- More compact two-column Overview layout.
- Request list is placed in a bordered scroll area.
- Added instant request filter by request name, method, URL, or folder path.
- Improved responsive right-side metadata panel.
