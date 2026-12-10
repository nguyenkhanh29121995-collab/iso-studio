// Dev harness: the CURRENT runtime (workspaceRuntime.js) mounted on the classic page's DOM, bundled with
// esbuild — lets Playwright tests exercise runtime UI (flows, debugger, drag) without a full Vite build.
import { mountWorkspaceRuntime } from '../../frontend/src/runtime/workspaceRuntime.js';
import { createViewRegistry } from '../../frontend/src/runtime/viewRegistry.ts';
function start() { window.__RT = mountWorkspaceRuntime(createViewRegistry()); window.__RT_READY = true; }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
