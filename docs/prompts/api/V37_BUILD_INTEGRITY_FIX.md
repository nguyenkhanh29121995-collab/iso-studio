# V37 Build Integrity Fix

Base: V36 (`api-engineering-workspace-react-v36-response-ui-fixed`). V36 response UI
features (Markdown AI Debug, syntax-highlighted AI Tests editor, contained Timing view)
are preserved unchanged except for the fixes below.

## Critical fixes

1. **Blank screen in a clean browser (present since the scan-progress hotfix, 2026-09-21).**
   `EngineeringCenter-*.js` had been hand-patched in minified form and lost an operator:
   `Math.round(10+_.9)` → SyntaxError. React.lazy rejected, and with no error boundary the
   whole React tree unmounted. Browsers that still had the old file cached under the same
   `immutable` name did not see it; a new machine, incognito window, cleared cache or fresh
   desktop install got an empty page. Fixed to `10+_*.9` (matches `EngineeringCenter.tsx`).

2. **Main bundle loaded twice.** V35/V36 copied the entry to `index-v35-response-runtime.js`
   but lazy chunks still imported `./index-B1sbqm3G.js`. Opening Monaco snippets, Metrics,
   Workflow Studio or Engineering Center executed the app a second time (second React copy,
   second `createRoot`, second runtime mount). The entry is now `index-v37.js`; every chunk
   that imports it was rewritten and renamed with a `-v37` suffix so the `immutable` cache
   cannot serve old copies. Stale `index-B1sbqm3G.js` / `index-v35-response-runtime.js` removed.

## Response helper fixes (`request-pro-next.js`)

- Timing fallback only renders while the active tab is still `timing` (the 0 ms / 40 ms
  timers could overwrite Body/Headers after a quick tab switch).
- "Append to Tests" writes to and marks dirty the tab that opened the generator, not the
  temporary snapshot copy returned by `ctxWithResponse()`.
- Generated-tests editor: `wrap="off"` on the textarea and `overflow:hidden` on the
  highlight layer so caret and highlight stay aligned and no ghost scrollbar shows.

## Source / build parity

`frontend/public` now matches `frontend-dist` for all helper scripts (including the
previously missing `desktop-api-proxy.js` and the newer `desktop-loading.html`), and
`frontend/index.html` uses the same cache-bust values. Running `npm run build` no longer
silently reverts V35/V36/V37 helper fixes.

Not done (needs a real build with network access): the V36 Timing redesign in
`workspaceRuntime.js` and `workspace.css` is still not compiled into the production bundle.
Production shows it through the helper override. A clean `npm ci && npm run build` will
fold it in and produce hashed chunk names again; after that, run the tests below.

## Tests

- `tests/check_v37_build_integrity.py` (new, 17 checks): module graph resolves, single entry
  URL, every asset parses with `node --check`, public/dist parity, helper guards.
  Run against V36 it reports 11 failures, including the two critical bugs.
- `tests/check_v37_browser.py` (new, optional, needs Playwright + Chromium): real browser,
  clean cache. Verifies the app renders, no re-mount on lazy load, Timing layout and tab-switch
  race, AI Debug Markdown safety, AI Tests apply + dirty flag. V36 fails it (blank screen).
- Existing tests updated to locate the entry bundle from `index.html` instead of a hard-coded
  name; the two discovery tests no longer need `PYTHONPATH=.`.

After deploying: stop old Python processes, restart, then hard refresh (Ctrl+F5).
