# V40 Error Boundaries

Base: V39. One change: failures in the React shell are isolated instead of blanking
the whole application.

## Why
React unmounts the entire tree when rendering throws and nothing catches it. A lazy
chunk that fails to download or parse counts as a render error. That is how one
missing `*` in the Engineering Center chunk produced a blank page in V35/V36, and
V39 still showed a blank page if any one feature chunk failed to download
(verified: with the Engineering Center chunk blocked, V39 renders 0 elements in
`#root`, V40 renders the full workspace).

## What
| Where | Boundary | On failure |
|---|---|---|
| Engineering Center, Metrics Studio, Workflow Studio | one each | small card (bottom right): name, error, **Retry**, **Reload app**, **Copy details**, dismiss |
| Code Laboratory (Monaco) | silent | switches to the built-in offline viewer at once (no 15 s wait) |
| Whole app | app-level | recovery screen with the error, **Reload**, **Copy details** |

- `lazyWithRetry` makes Retry re-run the import. React.lazy and the browser both cache
  a failed import; in the shipped bundle each retry appends `?retry=<n>` to the chunk
  URL, so a transient network failure recovers without reloading. (Vite cannot express
  that for source imports; after an `npm run build`, Retry re-imports without the query
  and "Reload app" is the fallback for fetch errors. Documented in `ErrorBoundary.tsx`.)
- Every caught error is logged to the console, kept in `window.__AEW_COMPONENT_ERRORS__`
  (last 20) and dispatched as `aew:component-error`.
- Multiple cards stack; they stay clear of the right rail.

## Files
- Source: `frontend/src/components/ErrorBoundary.tsx` (new), `studio/StudioEnhancements.tsx`,
  `studio/MonacoSnippet.tsx`, `main.tsx`. Syntax-checked with TypeScript 6; a full type
  check needs `npm ci`.
- Bundle: equivalent `AewEB` / `aewLazy` in `index-v40.js`; chunks renamed `-v40`
  (immutable cache). Styles in `ui-fixes.js`.

## Tests
`tests/check_v40_error_boundary.py`: 4 static checks + 6 browser checks with injected
failures (chunk download failure + Retry recovery, render-time exception, Monaco chunk
failure, root failure).
