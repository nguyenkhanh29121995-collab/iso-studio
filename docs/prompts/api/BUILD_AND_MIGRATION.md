# Rebuilding the frontend, and folding the helper scripts into React

Everything below needs network access, so it runs on your machine, not in this session.

## 1. Rebuild (first time in a while)

```bash
cd frontend
npm ci                 # node_modules in the zip is empty on purpose
npm run extract        # regenerates src/runtime/workspaceRuntime.js from postman-clone.html
npm run build          # writes ../frontend-dist (emptyOutDir: true)
cd ..
python tools/run_checks.py          # all checks, ~4 min with Playwright
python tools/run_checks.py --fast   # static/backend only, ~10 s
```

What the build changes on purpose:
- `frontend-dist/assets/*` gets fresh hashed names; the `-v43` names disappear. That is
  fine: `index.html` is rewritten by Vite and is served with `no-store`.
- `App.tsx` now imports the runtime dynamically (V43), so `workspaceRuntime` becomes its
  own chunk (~960 KB raw). The shell paints before it arrives instead of after.

What to check afterwards:
- `python tests/check_v37_build_integrity.py` — module graph resolves, one entry, every
  asset parses, `frontend/public` matches `frontend-dist`.
- `python tests/check_v43_startup.py` — helper scripts deferred, Engineering Center loaded
  on demand, history quota-safe.
- Hard refresh (Ctrl+F5) once after deploying.

Known regression after a rebuild: `lazyWithRetry`'s cache-busting `?retry=n` only exists in
the hand-patched bundle; Vite cannot express it for source imports, so "Retry" on a failed
chunk falls back to "Reload app". See `frontend/src/components/ErrorBoundary.tsx`.

## 2. Folding the helper scripts into React

Today seven classic scripts patch the DOM after React renders. They work, but they are the
main reason each fix has to be applied twice (source and hand-patched bundle).

| Script | Size | What it owns | Suggested target |
|---|---|---|---|
| `request-pro-next.js` | 73 KB | response tools dock (AI Tests/Debug/Diff), test tokenizer, response history, Send validation, OAuth refresh, Schema panel | split: `studio/ResponseTools/*` (React) + `runtime/testTokenizer.ts` + `runtime/responseHistory.ts` |
| `ui-fixes.js` | 10 KB | layout classes, Monaco offline fallback, Engineering Center Esc/backdrop, error-card stacking | fold CSS into `styles/workspace.css`; behaviour into the matching components |
| `workspace-settings-enhancement.js` | 15 KB | Storage / Data Safety / License / Diagnostics tabs in Workspace settings | `workspace/SettingsModal.tsx` |
| `script-sandbox.js` | 15 KB | worker-based script sandbox | keep as a worker asset, import from React |
| `docs-ai-enhancement.js` | 8 KB | docs generation helpers | `studio/Docs*` |
| `desktop-api-proxy.js` | 1 KB | pywebview bridge shim | `desktop/bridge.ts` |
| `request-pro.js` | 2 KB | legacy shim | delete once the above lands |
| `commercial-1.0.js` | 15 KB | unused | delete now |

Suggested order, one PR each, with `tools/run_checks.py` green in between:
1. `desktop-api-proxy.js` and `request-pro.js` (smallest, no UI).
2. `ui-fixes.js` CSS → `workspace.css`; keep its JS until the components exist.
3. `workspace-settings-enhancement.js` → a real settings component.
4. `request-pro-next.js` last, in three steps: tokenizer, response history, then the dock UI.

Rule of thumb while migrating: every behaviour that moves into React should keep its
`check_v3x/v4x` test passing unchanged — those tests drive the browser, not the source, so
they are the safety net for the move.

## 3. Still open after V43
- git + CI (`tools/run_checks.py` is the entry point).
- Bundle Monaco and the web fonts for offline/desktop use.
- Keyring fallback: without OS credential storage the workspace is not persisted, and
  history/last-response writes then fail with a foreign-key error.
- Remove `commercial-1.0.js`; consolidate the 30+ patch notes into one CHANGELOG.
