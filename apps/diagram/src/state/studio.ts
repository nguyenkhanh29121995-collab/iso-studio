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
 *   here → shell   studio:ready {app, doc}
 *                  studio:doc {id, name, pages}    the open project changed
 *                  studio:navigate {href}          a studio: link was followed (studio:api/request/<id>…)
 */
import { createDocument, createEdge, createNode, createPage } from '../core/model';
import type { DiagramDocument, DiagramNode } from '../core/types';
import { t } from '../i18n';
import { env, fit, newProject, openProject } from './actions';
import { runCommand } from './commands';
import { listProjects, saveProject } from './persistence';
import { useEditor } from './store';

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
export function collectionDiagram(c: StudioCollection): DiagramDocument {
  const doc = createDocument(c.name || t('API map'));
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
      const table = createNode('table', COL_X, cursorY + height / 2, L, {
        transform: { width: TABLE_W, height },
        text: { title: res, subtitle: `${rows.length} ${rows.length === 1 ? t('call') : t('calls')}` },
        // the call (method + path, no query) and the request's own name (without the folder path in front)
        columns: rows.map((r) => ({ name: `${r.method.toUpperCase().padEnd(6, ' ')} ${r.url.split('?')[0]}`, type: shortName(r.name) })),
        link: `studio:api/collection/${c.id}`,
        tooltip: rows.map((r) => `${r.method.toUpperCase()} ${r.url} — ${r.name}`).join('\n'),
        data: { source: 'iso-studio', collectionId: c.id, resource: res },
        style: { fill: '#fffdf8' },
      });
      tables.push(table);
      cursorY += height + GAP_Y;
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
      data: { source: 'iso-studio', host },
    });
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
    data: { source: 'iso-studio' },
  });
  nodes.unshift(client);
  for (const { node } of hostNodes) edges.unshift(createEdge(client.id, node.id, L, { router: hostNodes.length > 1 ? 'curved' : 'straight', source: { nodeId: client.id, portId: 'e' }, target: { nodeId: node.id, portId: 'w' }, label: node.text.subtitle?.split(' · ')[0], style: { color: EDGE, width: 2.4, flow: true, flowSpeed: 1 } }));

  page.nodes = nodes;
  page.edges = edges;
  doc.pages = [page];
  return doc;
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

export function installStudioBridge() {
  if (!STUDIO) return;
  const docInfo = () => { const d = st().doc; return { id: d.id, name: d.name, pages: d.pages.length }; };
  let last = '', theme = st().settings.theme;
  addEventListener('message', (e: MessageEvent<Msg>) => {
    if (e.origin !== location.origin || e.source !== window.parent || !e.data || typeof e.data.type !== 'string') return;
    const m = e.data;
    switch (m.type) {
      case 'studio:theme': {
        const next = m.theme === 'dark' ? 'dark' : 'paper';
        theme = next;
        st().setSettings({ theme: next });
        document.documentElement.dataset.theme = next;
        break;
      }
      case 'studio:lang': if (m.lang === 'en' || m.lang === 'vi') st().setSettings({ language: m.lang }); break;
      // the shell shows another module: stop drawing until this one is back on screen
      case 'studio:visibility': env.renderer?.setPaused(m.visible === false); break;
      case 'studio:list-projects': void listProjects().then((items) => post({ type: 'studio:projects', reqId: m.reqId, items, current: docInfo() })); break;
      case 'studio:open-project': if (typeof m.id === 'string' && m.id !== st().doc.id) void openProject(m.id); break;
      case 'studio:new-project': void newProject(typeof m.template === 'string' ? m.template : 'blank'); break;
      case 'studio:command': {
        if (typeof m.id !== 'string') break;
        if (DIALOGS.has(m.id)) st().set({ dialog: m.id as never });
        else runCommand(m.id);
        break;
      }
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
