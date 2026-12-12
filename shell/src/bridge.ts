/**
 * The shell's side of the module bridge. Each module runs in an iframe on the same origin
 * (/app/?studio=1 and /diagram/?studio=1) and talks to the shell with postMessage; see
 * apps/api/frontend/public/studio-bridge.js and apps/diagram/src/state/studio.ts for the other side.
 */
import type { MessageFor, ShellMessage } from './studioMessages';
import { getState, setState, toast, type DiagramMeta } from './store';
import { t } from './i18n';

export type App = 'api' | 'draw';
type Msg = { type: string; [k: string]: unknown };
/** what the shell may send to a frame: the contract (contracts/studio-messages.json), typed */
type Outgoing<A extends App> = { [K in MessageFor<A>]: ShellMessage<K> }[MessageFor<A>];

const frames: Partial<Record<App, HTMLIFrameElement>> = {};
const queue: Record<App, object[]> = { api: [], draw: [] };
const waiting = new Map<string, (m: Msg) => void>();
/** other parts of the shell that listen to the modules (maps.ts) */
const handlers = new Set<(app: App, m: Msg) => void>();
export function onModuleMessage(fn: (app: App, m: Msg) => void) { handlers.add(fn); return () => { handlers.delete(fn); }; }
/** performance.timeOrigin of the page that last said studio:ready, per module */
const readyPage: Partial<Record<App, number>> = {};
/** After a frame load: if this page is not the one that said ready, wait for it to say so. */
export function noteFrameLoad(app: App, el: HTMLIFrameElement) {
  let t0: number | undefined;
  try { t0 = el.contentWindow?.performance.timeOrigin; } catch { t0 = undefined; }
  if (t0 !== undefined && readyPage[app] !== t0) setState((s) => ({ ready: { ...s.ready, [app]: false } }));
}
let seq = 0;

export const moduleUrl = (app: App) => {
  const theme = getState().resolvedTheme;
  return app === 'api'
    ? `/app/?studio=1&theme=${theme === 'ink' ? 'studio-ink' : 'studio'}&lang=${getState().lang}`
    : `/diagram/?studio=1&theme=${theme === 'ink' ? 'dark' : 'paper'}&lang=${getState().lang}`;
};

export function registerFrame(app: App, el: HTMLIFrameElement | null) {
  if (!el) { delete frames[app]; return; }
  frames[app] = el;
}

/** Send now when the module is ready, otherwise as soon as it is. */
export function send<A extends App>(app: A, m: Outgoing<A>) {
  const w = frames[app]?.contentWindow;
  if (w && getState().ready[app]) w.postMessage(m, location.origin);
  else queue[app].push(m);
}

/** Send and wait for the answer that carries the same reqId. */
export function ask<T extends Msg, A extends App = App>(app: A, m: Outgoing<A>, timeoutMs = 8000): Promise<T | null> {
  const reqId = `r${++seq}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => { waiting.delete(reqId); resolve(null); }, timeoutMs);
    waiting.set(reqId, (answer) => { clearTimeout(timer); resolve(answer as T); });
    send(app, { ...m, reqId } as Outgoing<A>);
  });
}

/** Ensure the module's frame exists (it is created the first time a module is needed). */
export function mount(app: App) {
  if (!getState().mounted[app]) setState((s) => ({ mounted: { ...s.mounted, [app]: true } }));
}

export function pushTheme() {
  const theme = getState().resolvedTheme;
  send('api', { type: 'studio:theme', theme: theme === 'ink' ? 'studio-ink' : 'studio' });
  send('draw', { type: 'studio:theme', theme: theme === 'ink' ? 'dark' : 'paper' });
}
export const pushLang = () => { const lang = getState().lang; send('draw', { type: 'studio:lang', lang }); send('api', { type: 'studio:lang', lang }); };

function appOf(source: MessageEventSource | null): App | null {
  for (const app of ['api', 'draw'] as App[]) if (frames[app]?.contentWindow === source) return app;
  return null;
}

/** Messages from the modules. */
export function installBridge(onNavigate: (href: string) => void) {
  addEventListener('message', (e: MessageEvent<Msg>) => {
    if (e.origin !== location.origin || !e.data || typeof e.data.type !== 'string') return;
    const app = appOf(e.source);
    if (!app) return;
    const m = e.data;
    if (typeof m.reqId === 'string' && waiting.has(m.reqId)) { waiting.get(m.reqId)!(m); waiting.delete(m.reqId); }
    switch (m.type) {
      case 'studio:ready': {
        if (typeof m.t0 === 'number') readyPage[app] = m.t0;
        setState((s) => ({ ready: { ...s.ready, [app]: true } }));
        const w = frames[app]?.contentWindow;
        for (const q of queue[app].splice(0)) w?.postMessage(q, location.origin);
        pushTheme();
        if (app === 'api') pushLang();
        if (app === 'draw') { pushLang(); const d = m.doc as { id: string; name: string } | undefined; if (d) setState({ openDiagram: { id: d.id, name: d.name } }); void refreshLocalDiagrams(); }
        break;
      }
      case 'studio:doc': setState({ openDiagram: { id: String(m.id), name: String(m.name) } }); void refreshLocalDiagrams(); break;
      case 'studio:navigate': if (typeof m.href === 'string') onNavigate(m.href); break;
      // a module's own Sign out (the diagram editor's account menu): end the session of both engines
      case 'studio:sign-out': void import('./session').then((x) => x.signOutEverywhere()); break;
      // the admin panel shown for the studio's admin page was closed inside the module (Escape): leave the page
      case 'studio:admin-exit': if (getState().route.module === 'admin') void import('./router').then((x) => x.go('home')); break;
      case 'studio:theme-changed': {
        const next = m.theme === 'dark' ? 'ink' : 'paper';
        if (next !== getState().resolvedTheme) { setState({ theme: next, resolvedTheme: next }); pushTheme(); }
        break;
      }
      case 'studio:opened': if (m.ok === false) toast(m.kind === 'request' ? t('That request is no longer in the workspace') : t('That collection is no longer in the workspace'), { tone: 'error' }); break;
    }
    handlers.forEach((fn) => fn(app, m));
  });
}

/* ------------------------------------------------------------------ diagrams: this browser + the Diagram engine */
let cloud: DiagramMeta[] = [];
export function setCloudDiagrams(list: DiagramMeta[]) { cloud = list; merge([]); }
let local: DiagramMeta[] = [];
function merge(next: DiagramMeta[] | null) {
  if (next) local = next;
  const byId = new Map<string, DiagramMeta>();
  for (const d of cloud) byId.set(d.id, d);
  for (const d of local) { const c = byId.get(d.id); byId.set(d.id, c ? { ...d, updatedAt: Math.max(c.updatedAt, d.updatedAt), where: 'both' } : d); }
  setState({ diagrams: [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt) });
}
let refreshing = false;
export async function refreshLocalDiagrams() {
  if (!getState().ready.draw || refreshing) return;
  refreshing = true;
  try {
    const r = await ask<{ type: string; items?: { id: string; name: string; pages: number; updatedAt: number }[] }>('draw', { type: 'studio:list-projects' });
    if (r?.items) merge(r.items.map((p) => ({ id: p.id, name: p.name, pages: p.pages, updatedAt: p.updatedAt, where: 'local' as const })));
  } finally { refreshing = false; }
}

/* ------------------------------------------------------------------ keyboard: the studio's own shortcuts work inside a module too */
export type Shortcut = 'palette' | 'home' | 'api' | 'draw';
export function shortcutOf(e: KeyboardEvent): Shortcut | null {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') return 'palette';
  if (e.ctrlKey && e.altKey && !e.shiftKey && !e.metaKey) {
    if (e.code === 'Digit1') return 'home';
    if (e.code === 'Digit2') return 'api';
    if (e.code === 'Digit3') return 'draw';
  }
  return null;
}
/** Attach the studio shortcuts to a module's window (same origin), ahead of the module's own handlers. */
export function captureKeys(win: Window | null, run: (s: Shortcut) => void) {
  if (!win) return;
  try {
    win.addEventListener('keydown', (e) => {
      const s = shortcutOf(e);
      if (!s) return;
      e.preventDefault(); e.stopImmediatePropagation();
      run(s);
    }, true);
  } catch { /* not same-origin: nothing to attach */ }
}

/** After a reload of the API frame: is it showing the server's sign-in page (the session ended)? */
export function frameSignedOut(el: HTMLIFrameElement): boolean {
  try {
    const d = el.contentDocument;
    if (!d) return false;
    return !d.getElementById('root') && !!d.querySelector('input[type="password"]');
  } catch { return false; }
}
