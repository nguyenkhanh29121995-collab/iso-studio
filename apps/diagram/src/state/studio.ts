/**
 * Iso Studio host mode — this app running inside the studio shell (/diagram/?studio=1, an iframe on the
 * same origin as the shell and the API workspace).
 *
 * The shell owns the things both modules share: theme, language, account and navigation. It talks to this
 * app with window.postMessage (same origin only):
 *
 *   shell → here   studio:theme {theme}            paper | dark
 *                  studio:lang {lang}              en | vi
 *                  studio:visibility {visible}     the module is on screen or not (drawing pauses while it is not)
 *                  studio:list-projects {reqId}    → studio:projects {reqId, items}
 *                  studio:open-project {id}
 *                  studio:new-project {template}
 *                  studio:command {id}             any id of state/commands.ts (palette, dbml…) or a dialog
 *                                                  (templates, import, projects, export, share, versions…)
 *                  studio:draw-collection {reqId, collection}   → studio:drawn {reqId, id, name}
 *                  studio:refresh-map {reqId, collection, samples?, results?}   redraw the map page of that
 *                                                  collection in place (one undo step) → studio:refreshed
 *                  studio:run-progress {collectionId, results}  paint run results as they come in
 *                  studio:focus-request {diagramId?, requestId}  open the map and select the request's table
 *                  studio:admin {section}          the studio's one admin panel shows this module's section here
 *                                                  (full page, without this panel's own menu and close button)
 *                  studio:admin-close              the studio's admin panel moved on: close it here
 *   here → shell   studio:ready {app, doc}
 *                  studio:doc {id, name, pages, collectionId?}  the open project changed
 *                  studio:navigate {href}          a studio: link was followed (studio:api/request/<id>…)
 *                  studio:map-action {action, collectionId}     refresh | run | open (from the map bar)
 *                  studio:sign-out                 the person signed out here: the shell signs out of both engines
 *                  studio:admin-exit               the admin panel shown for the shell was closed here (Escape)
 */
import { createDocument, createEdge, createNode, createPage } from '../core/model';
import { command } from '../core/history';
import type { DiagramDocument, DiagramNode, DiagramPage } from '../core/types';
import { t } from '../i18n';
import { env, fit, newProject, openProject } from './actions';
import { runCommand } from './commands';
import { listProjects, saveProject } from './persistence';
import { useEditor } from './store';
import { useCloud } from './cloud';
import { swapTheme } from './themeSwap';

export const STUDIO_BUILD = !!(import.meta as unknown as { env?: Record<string, string> }).env?.VITE_STUDIO;
export const STUDIO = (() => {
  try { return new URLSearchParams(location.search).get('studio') === '1' && window.parent !== window; } catch { return false; }
})();

type Msg = { type: string; [k: string]: unknown };
/** dialogs the shell may open directly (anything else goes through state/commands.ts) */
const DIALOGS = new Set(['templates', 'import', 'projects', 'export', 'share', 'versions', 'account', 'shortcuts']);
const st = () => useEditor.getState();
const post = (m: Msg) => { try { window.parent.postMessage(m, location.origin); } catch { /* the shell went away */ } };

/** Theme and language from the address, before the first paint (the shell keeps them in step afterwards). */
export function applyStudioParams() {
  const q = new URLSearchParams(location.search);
  const theme = q.get('theme'), lang = q.get('lang');
  const patch: Partial<ReturnType<typeof st>['settings']> = {};
  if (theme === 'paper' || theme === 'dark') patch.theme = theme;
  if (lang === 'en' || lang === 'vi') patch.language = lang;
  if (Object.keys(patch).length) st().setSettings(patch);
  document.documentElement.dataset.studio = '1';
}

/** Progress of the last "Run all" the shell is doing for a map (painted by StudioMapBar). */
export interface MapRun { collectionId: string; done: number; total: number; ok: number; finished: boolean }
export let mapRun: MapRun | null = null;
const runListeners = new Set<() => void>();
export const onMapRun = (fn: () => void) => { runListeners.add(fn); return () => { runListeners.delete(fn); }; };
function setMapRun(r: MapRun | null) { mapRun = r; runListeners.forEach((f) => f()); }
export function requestMapAction(action: 'refresh' | 'run' | 'open', collectionId: string) {
  if (action === 'run') setMapRun({ collectionId, done: 0, total: 0, ok: 0, finished: false });
  post({ type: 'studio:map-action', action, collectionId });
}

/** A studio: link on a shape (Open link, present mode click actions) goes to the shell. */
export function followStudioLink(link: string): boolean {
  if (!link.startsWith('studio:')) return false;
  if (STUDIO) post({ type: 'studio:navigate', href: link });
  else st().notify(t('This link opens in Iso Studio'));
  return true;
}

/* ------------------------------------------------------------------ API collection → diagram */

export interface StudioRequest { id: string; name: string; method: string; url: string; folder?: string }
export interface StudioCollection { id: string; name: string; environment?: string; requests: StudioRequest[] }
/** one request's last run: HTTP status (0 = no answer), time, and the error if it never got an answer */
export interface StudioResult { status: number; ms: number; error?: string }
/** top-level fields of a JSON response (the first item of its list, if it is a list) */
export interface StudioField { name: string; type: string }
export interface MapExtras { samples?: Record<string, StudioField[]>; results?: Record<string, StudioResult> }

const METHOD_ORDER = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
/** connectors in a teal that reads on the paper and on the dark theme alike */
const EDGE = '#2e8790';

function parseUrl(raw: string): { host: string; path: string; secure: boolean } {
  const s = raw.trim();
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : 'http://' + s.replace(/^\/+/, ''));
    return { host: u.host || 'unknown host', path: decodeURIComponent(u.pathname) || '/', secure: u.protocol === 'https:' };
  } catch {
    const m = /^(?:[a-z]+:\/\/)?([^/?#]*)([^?#]*)/i.exec(s);
    return { host: m?.[1] || 'unknown host', path: m?.[2] || '/', secure: /^https:/i.test(s) };
  }
}
const shortName = (name: string) => { const n = name.split(' / ').pop()!.trim(); return n.length > 26 ? n.slice(0, 25) + '…' : n; };
const resourceOf = (path: string) => {
  const seg = path.split('/').filter(Boolean).find((p) => !/^(api|v\d+(\.\d+)?)$/i.test(p) && !/^[{:<]/.test(p) && !/^\d+$/.test(p));
  return seg ? '/' + seg : '/';
};

/** One page: the client, one block per host, one table per resource listing its calls. Each table links back
 *  to the collection and each host to its first request, so the diagram is also a map into the API workspace. */
export function collectionDiagram(c: StudioCollection, extras: MapExtras = {}): DiagramDocument {
  const doc = createDocument(c.name || t('API map'));
  doc.pages = [collectionPage(c, extras)];
  return doc;
}

const okStatus = (r?: StudioResult) => !!r && !r.error && r.status >= 200 && r.status < 400;
/** "Sign in · 200 · 120 ms" — the request's name, then how its last run went */
const callNote = (name: string, r?: StudioResult) => !r ? shortName(name) : `${shortName(name)} · ${r.error || !r.status ? t('no answer') : r.status} · ${Math.round(r.ms)} ms`;
const singular = (res: string) => {
  const w = res.replace(/^\//, '') || 'root';
  const one = /ies$/i.test(w) ? w.slice(0, -3) + 'y' : /(ss|us)$/i.test(w) ? w : w.replace(/s$/i, '');
  return one.charAt(0).toUpperCase() + one.slice(1);
};
/** ok when every call answered 2xx/3xx, down when any failed; the meter is the share that passed */
function runState(ids: string[], results?: Record<string, StudioResult>): Pick<DiagramNode, 'status' | 'meter'> {
  const ran = ids.map((id) => results?.[id]).filter(Boolean) as StudioResult[];
  if (!ran.length) return { status: undefined, meter: null };
  const ok = ran.filter((r) => okStatus(r)).length;
  return { status: ok === ran.length ? 'ok' : 'down', meter: Math.round((ok / ran.length) * 100) };
}

/** The map page alone, so a map can be redrawn in place when its collection changes. */
export function collectionPage(c: StudioCollection, extras: MapExtras = {}): DiagramPage {
  const { samples = {}, results } = extras;
  const page = createPage(t('API map'));
  const L = page.layers[0].id;
  page.background = { color: '', grid: true, gridSize: 10 };

  const hosts = new Map<string, { secure: boolean; resources: Map<string, StudioRequest[]> }>();
  for (const r of c.requests) {
    const u = parseUrl(r.url);
    const h = hosts.get(u.host) ?? { secure: u.secure, resources: new Map() };
    const key = resourceOf(u.path);
    h.resources.set(key, [...(h.resources.get(key) ?? []), { ...r, url: u.path }]);
    hosts.set(u.host, h);
  }

  const ROW = 26, HEAD = 46, TABLE_W = 360, GAP_Y = 54, COL_X = 900, HOST_X = 500, CLIENT_X = 150;
  const SCHEMA_W = 270, SCHEMA_X = COL_X + TABLE_W / 2 + 150 + SCHEMA_W / 2, MAX_FIELDS = 12, SCHEMA_EDGE = '#8a9a5b';
  const schemas: DiagramNode[] = [];
  const schemaEdges: ReturnType<typeof createEdge>[] = [];
  const nodes: DiagramNode[] = [];
  const edges = [];
  let cursorY = 0;
  const hostNodes: { node: DiagramNode; mid: number }[] = [];
  for (const [host, h] of hosts) {
    const startY = cursorY;
    const tables: DiagramNode[] = [];
    for (const [res, list] of [...h.resources].sort((a, b) => a[0].localeCompare(b[0]))) {
      const rows = [...list].sort((a, b) => (METHOD_ORDER.indexOf(a.method.toUpperCase()) - METHOD_ORDER.indexOf(b.method.toUpperCase())) || a.url.localeCompare(b.url));
      const height = HEAD + rows.length * ROW;
      const ids = rows.map((r) => r.id);
      const table = createNode('table', COL_X, cursorY + height / 2, L, {
        transform: { width: TABLE_W, height },
        text: { title: res, subtitle: `${rows.length} ${rows.length === 1 ? t('call') : t('calls')}` },
        // the call (method + path, no query) and the request's own name (without the folder path in front)
        columns: rows.map((r) => ({ name: `${r.method.toUpperCase().padEnd(6, ' ')} ${r.url.split('?')[0]}`, type: callNote(r.name, results?.[r.id]) })),
        link: `studio:api/collection/${c.id}`,
        tooltip: rows.map((r) => `${r.method.toUpperCase()} ${r.url} — ${r.name}`).join('\n'),
        data: { source: 'iso-studio', collectionId: c.id, resource: res, requestIds: ids.join(',') },
        style: { fill: '#fffdf8' },
        ...runState(ids, results),
      });
      if (!table.meter && table.meter !== 0) delete table.status;   // not run yet: no status badge
      tables.push(table);
      // what the resource returns: the fields of the first JSON answer among its calls (GET first)
      const sampled = rows.find((r) => samples[r.id]?.length);
      let blockH = height;
      if (sampled) {
        const fields = samples[sampled.id];
        const shown = fields.slice(0, MAX_FIELDS);
        const sh = HEAD + (shown.length + (fields.length > shown.length ? 1 : 0)) * ROW;
        const schema = createNode('table', SCHEMA_X, cursorY + sh / 2, L, {
          transform: { width: SCHEMA_W, height: sh },
          text: { title: singular(res), subtitle: t('fields from the response') },
          columns: [...shown.map((f) => ({ name: f.name, type: f.type })), ...(fields.length > shown.length ? [{ name: t('+{n} more', { n: fields.length - shown.length }), type: '' }] : [])],
          tooltip: t('From the answer of {name}', { name: sampled.name }),
          data: { source: 'iso-studio', collectionId: c.id, schemaOf: res },
          style: { fill: '#f6fbf4' },

        });
        delete schema.status;   // createNode gives every block a green status; a field list has none
        schemas.push(schema);
        schemaEdges.push(createEdge(table.id, schema.id, L, { router: 'straight', source: { nodeId: table.id, portId: 'e' }, target: { nodeId: schema.id, portId: 'w' }, style: { color: SCHEMA_EDGE, width: 1.6, dash: 'dashed' } }));
        blockH = Math.max(height, sh);
      }
      cursorY += blockH + GAP_Y;
    }
    const mid = (startY + cursorY - GAP_Y) / 2;
    const first = [...h.resources.values()][0]?.[0];
    const count = [...h.resources.values()].reduce((n, l) => n + l.length, 0);
    const hostNode = createNode('gateway', HOST_X, mid, L, {
      // a long host name gets a wider block instead of breaking in the middle of a word
      transform: host.length > 18 ? { width: Math.min(320, Math.round(host.length * 8.6) + 40) } : undefined,
      text: { title: host, subtitle: `${h.secure ? 'HTTPS' : 'HTTP'} · ${count} ${count === 1 ? t('call') : t('calls')}` },
      link: first ? `studio:api/request/${first.id}` : undefined,
      tooltip: t('Open the first request of this host in the API workspace'),
      data: { source: 'iso-studio', host, collectionId: c.id },
      ...runState([...h.resources.values()].flat().map((r) => r.id), results),
    });
    if (!hostNode.meter && hostNode.meter !== 0) delete hostNode.status;
    nodes.push(hostNode, ...tables);
    hostNodes.push({ node: hostNode, mid });
    for (const table of tables) {
      // the table is named after its resource already: no label on its connector (labels crowded the curves)
      // host's right side → the table's left side: a fan that never cuts across the tables stacked above
      edges.push(createEdge(hostNode.id, table.id, L, { router: 'curved', source: { nodeId: hostNode.id, portId: 'e' }, target: { nodeId: table.id, portId: 'w' }, style: { color: EDGE, width: 2, flow: true, flowSpeed: 0.8 } }));
    }
    cursorY += GAP_Y;
  }
  const totalMid = hostNodes.length ? (hostNodes[0].mid + hostNodes[hostNodes.length - 1].mid) / 2 : 0;
  const client = createNode('desktop', CLIENT_X, totalMid, L, {
    text: { title: t('Iso Studio'), subtitle: c.environment ? `${t('Environment')}: ${c.environment}` : t('API workspace') },
    link: `studio:api/collection/${c.id}`,
    data: { source: 'iso-studio', collectionId: c.id, collectionName: c.name },
  });
  nodes.unshift(client);
  for (const { node } of hostNodes) edges.unshift(createEdge(client.id, node.id, L, { router: hostNodes.length > 1 ? 'curved' : 'straight', source: { nodeId: client.id, portId: 'e' }, target: { nodeId: node.id, portId: 'w' }, label: node.text.subtitle?.split(' · ')[0], style: { color: EDGE, width: 2.4, flow: true, flowSpeed: 1 } }));

  page.nodes = [...nodes, ...schemas];
  page.edges = [...edges, ...schemaEdges];
  return page;
}

/** The page of this document drawn from a collection (its blocks carry data.collectionId), if any. */
export function mapPageOf(doc: DiagramDocument, collectionId?: string): DiagramPage | undefined {
  return doc.pages.find((p) => p.nodes.some((n) => n.data?.source === 'iso-studio' && n.data?.collectionId && (!collectionId || n.data.collectionId === collectionId)));
}
export function mapCollectionOf(page?: DiagramPage): { id: string; name: string } | null {
  const n = page?.nodes.find((x) => x.data?.source === 'iso-studio' && x.data?.collectionId);
  if (!n) return null;
  const client = page!.nodes.find((x) => x.data?.collectionName);
  return { id: n.data.collectionId, name: client?.data.collectionName || '' };
}

/** Paint run results onto an existing map page (status badge, meter, "· 200 · 120 ms" on every call). */
export function paintResults(page: DiagramPage, results: Record<string, StudioResult>): DiagramPage {
  const byResource = new Map<string, string[]>();
  const nodes = page.nodes.map((n) => {
    const ids = n.data?.requestIds?.split(',').filter(Boolean);
    if (!ids?.length || !n.columns) return n;
    const host = page.edges.find((e) => e.target.nodeId === n.id)?.source.nodeId;
    if (host) byResource.set(host, [...(byResource.get(host) ?? []), ...ids]);
    const columns = n.columns.map((col, i) => ({ ...col, type: callNote(col.type.split(' · ')[0], results[ids[i]]) }));
    return { ...n, columns, ...runState(ids, results) };
  });
  return { ...page, nodes: nodes.map((n) => byResource.has(n.id) ? { ...n, ...runState(byResource.get(n.id)!, results) } : n) };
}

/** Redraw the collection's map page in this document, keeping its id and name: one undo step. */
function replaceMapPage(c: StudioCollection, extras: MapExtras): boolean {
  const old = mapPageOf(st().doc, c.id);
  if (!old) return false;
  const fresh = collectionPage(c, extras);
  st().run(command(t('Update from collection'), (doc) => ({ ...doc, pages: doc.pages.map((p) => p.id === old.id ? { ...fresh, id: old.id, name: old.name } : p) })));
  if (st().pageId !== old.id) st().setPage(old.id);
  setTimeout(() => fit(), 120);
  return true;
}

/** Show where a request lives on its collection's map: open the project, select the table listing it. */
async function focusRequest(diagramId: string | undefined, requestId: string, collectionId: string) {
  env.renderer?.setPaused(false);
  if (diagramId && st().doc.id !== diagramId) await openProject(diagramId);
  const page = mapPageOf(st().doc, collectionId || undefined);
  if (!page) { st().notify(t('This project has no map of that collection')); return; }
  if (st().pageId !== page.id) st().setPage(page.id);
  const table = page.nodes.find((n) => n.data?.requestIds?.split(',').includes(requestId));
  if (table) st().select([table.id]);
  setTimeout(() => fit(), 150);
}

async function openAsNewProject(doc: DiagramDocument) {
  env.renderer?.setPaused(false);
  try { await saveProject(st().doc); } catch { /* the open one stays in its last saved state */ }
  st().setDoc(doc);
  try { st().set({ saveState: await saveProject(doc) }); } catch { st().set({ saveState: 'error' }); }
  st().set({ mode: '3d' });
  setTimeout(() => fit(), 120);
}

/* ------------------------------------------------------------------ bridge */

/* ------------------------------------------------------------------ the studio's one admin panel */

/** True while the shell shows this module's admin panel inside its own admin page. */
let adminForShell = false;
/** The shell shows this module's frame (studio:visibility). */
let onScreen = true;
/** The 3D view draws only when someone can see it: the frame is on screen and the full-page admin panel does not
 *  cover it. Behind the admin panel it kept drawing (flowing connectors every frame, a full pass 4× a second),
 *  which made scrolling and typing in the panel stutter. */
function syncDrawing() { env.renderer?.setPaused(!onScreen || st().dialog === 'admin'); }
function setAdminForShell(on: boolean) {
  adminForShell = on;
  if (on) document.documentElement.dataset.studioAdmin = '1'; else delete document.documentElement.dataset.studioAdmin;
}
function installAdminBridge() {
  useEditor.subscribe((s, prev) => {
    if (s.dialog === prev.dialog) return;
    if (s.dialog === 'admin' || prev.dialog === 'admin') queueMicrotask(syncDrawing);
    // the admin panel was opened from inside this module (account dialog, a command…): administrators have one
    // admin panel, the studio's — go there instead (a group manager keeps "Manage my groups" here)
    if (s.dialog === 'admin' && !adminForShell && useCloud.getState().user?.admin) {
      s.set({ dialog: prev.dialog === 'admin' ? null : prev.dialog });
      post({ type: 'studio:navigate', href: 'studio:admin/draw-overview' });
      return;
    }
    // closed here (Escape) while the shell shows it: the shell leaves its admin page
    if (prev.dialog === 'admin' && adminForShell) { setAdminForShell(false); post({ type: 'studio:admin-exit' }); }
  });
}
function showAdminForShell(section: string) {
  setAdminForShell(true);
  try { localStorage.setItem('isodraw.admin.section', section); } catch { /* private browsing */ }
  dispatchEvent(new CustomEvent('studio:admin-section', { detail: section }));
  if (st().dialog !== 'admin') st().set({ dialog: 'admin' });
}
function closeAdminForShell() {
  const was = adminForShell;
  setAdminForShell(false);
  if (was && st().dialog === 'admin') st().set({ dialog: null });
}
/** Inside the shell's admin page, Users (the studio's accounts, kept by this engine) is the shell's own menu item:
 *  going there from inside this panel moves the shell's menu, which then shows the section here. */
export function adminSectionElsewhere(section: string): boolean {
  if (!adminForShell || section !== 'users') return false;
  post({ type: 'studio:navigate', href: 'studio:admin/users' });
  return true;
}

export function installStudioBridge() {
  if (!STUDIO) return;
  installAdminBridge();
  const docInfo = () => { const d = st().doc; return { id: d.id, name: d.name, pages: d.pages.length, collectionId: mapCollectionOf(mapPageOf(d))?.id }; };
  let last = '', theme = st().settings.theme, running = false;
  addEventListener('message', (e: MessageEvent<Msg>) => {
    if (e.origin !== location.origin || e.source !== window.parent || !e.data || typeof e.data.type !== 'string') return;
    const m = e.data;
    switch (m.type) {
      case 'studio:theme': {
        const next = m.theme === 'dark' ? 'dark' : 'paper';
        theme = next;
        swapTheme(() => { st().setSettings({ theme: next }); document.documentElement.dataset.theme = next; });
        break;
      }
      case 'studio:lang': if (m.lang === 'en' || m.lang === 'vi') st().setSettings({ language: m.lang }); break;
      // the shell shows another module: stop drawing until this one is back on screen
      case 'studio:visibility': onScreen = m.visible !== false; syncDrawing(); break;
      case 'studio:list-projects': void listProjects().then((items) => post({ type: 'studio:projects', reqId: m.reqId, items, current: docInfo() })); break;
      case 'studio:open-project': if (typeof m.id === 'string' && m.id !== st().doc.id) void openProject(m.id); break;
      case 'studio:new-project': void newProject(typeof m.template === 'string' ? m.template : 'blank'); break;
      case 'studio:admin': showAdminForShell(typeof m.section === 'string' ? m.section : 'overview'); break;
      case 'studio:admin-close': closeAdminForShell(); break;
      case 'studio:command': {
        if (typeof m.id !== 'string') break;
        if (DIALOGS.has(m.id)) st().set({ dialog: m.id as never });
        else runCommand(m.id);
        break;
      }
      case 'studio:refresh-map': {
        const c = m.collection as StudioCollection | undefined;
        if (!c || !Array.isArray(c.requests)) break;
        void (async () => {
          // the shell may name the map's project: open it first (an "Update map" from the Home dialog)
          if (typeof m.diagramId === 'string' && st().doc.id !== m.diagramId) { env.renderer?.setPaused(false); await openProject(m.diagramId); }
          const ok = replaceMapPage(c, { samples: m.samples as MapExtras['samples'], results: m.results as MapExtras['results'] });
          post({ type: 'studio:refreshed', reqId: m.reqId, ok, id: st().doc.id, name: st().doc.name });
        })();
        break;
      }
      case 'studio:run-progress': {
        const page = mapPageOf(st().doc, String(m.collectionId));
        if (!page || !m.results) break;
        if (m.progress) setMapRun({ ...(m.progress as MapRun), collectionId: String(m.collectionId) });
        if (!running) { st().begin(t('Run results')); running = true; }
        const painted = paintResults(page, m.results as Record<string, StudioResult>);
        st().preview(command(t('Run results'), (doc) => ({ ...doc, pages: doc.pages.map((p) => p.id === page.id ? painted : p) })));
        break;
      }
      case 'studio:run-done':
        if (running) { st().cancel(); running = false; }
        if (m.progress) setMapRun({ ...(m.progress as MapRun), collectionId: String(m.collectionId), finished: true });
        else if (mapRun) setMapRun({ ...mapRun, finished: true });
        break;
      case 'studio:focus-request': void focusRequest(typeof m.diagramId === 'string' ? m.diagramId : undefined, String(m.requestId || ''), String(m.collectionId || '')); break;
      case 'studio:draw-collection': {
        const c = m.collection as StudioCollection | undefined;
        if (!c || !Array.isArray(c.requests)) break;
        const doc = collectionDiagram(c);
        void openAsNewProject(doc).then(() => { post({ type: 'studio:drawn', reqId: m.reqId, id: doc.id, name: doc.name }); st().notify(t('Drew {n} call(s) from {name}', { n: c.requests.length, name: c.name })); });
        break;
      }
    }
  });
  useEditor.subscribe((s) => {
    // the theme changed in this app's own Settings: the shell (and the API workspace) follow
    if (s.settings.theme !== theme) { theme = s.settings.theme; post({ type: 'studio:theme-changed', theme: theme === 'dark' ? 'dark' : 'paper' }); }
    const key = s.doc.id + '\u0000' + s.doc.name + '\u0000' + s.doc.pages.length;
    if (key === last) return;
    last = key;
    post({ type: 'studio:doc', ...docInfo() });
  });
  post({ type: 'studio:ready', app: 'draw', doc: docInfo(), t0: performance.timeOrigin });
}
