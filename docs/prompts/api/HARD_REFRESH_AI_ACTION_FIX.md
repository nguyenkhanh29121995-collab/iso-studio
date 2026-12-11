# Hard refresh and AI action fix

## Root cause
`frontend-dist/index.html` references several runtime companion scripts at the web root:

- `/desktop-api-proxy.js`
- `/commercial-1.0.js`
- `/docs-ai-enhancement.js`
- `/request-pro.js`
- `/request-pro-next.js`

The Python server previously served only `/assets/*`. The companion scripts therefore failed after a hard refresh. This was especially visible in Tauri because the desktop API proxy disappeared, and in Request Workspace because AI Debug / AI Tests / Diff buttons remained rendered by React but had no action handlers.

## Fix
- Explicit allow-list for root frontend runtime assets.
- Root frontend runtime assets are public static files, just like Vite assets.
- Correct JavaScript content type and no-cache revalidation.
- Hardened delegated Request Pro actions with `closest(...)`.
- Exposes `window.__AEW_PRO_ACTIONS__` for diagnostics.
- `document.documentElement.dataset.aewRequestNext = 'ready'` confirms that the runtime enhancement loaded.
- Server regression test now requests every runtime companion script after login/hard refresh.
