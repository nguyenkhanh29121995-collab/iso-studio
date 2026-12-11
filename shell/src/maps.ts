/**
 * API maps: the link between a collection in the API module and the map drawn from it in the Diagram module.
 *
 *   Draw → shell   studio:map-action {action: refresh | run | open, collectionId}   (the map bar)
 *                  studio:doc {…, collectionId}                                     a map is open: remember it
 *   API  → shell   studio:show-on-map {collectionId, requestId}                     ("Map" in the request bar)
 *   shell → API    studio:maps {collectionIds}                                      which collections have a map
 *                  studio:run-collection {reqId, id}  → studio:run-started {reqId, runId, requests} | {error}
 *   shell → Draw   studio:refresh-map, studio:run-progress, studio:run-done, studio:focus-request
 *
 * "Run all" uses the API module's own collection runner (same auth, variables and scripts as a Send); the shell
 * follows /api/run/<id> and passes each answer's status and time to the map, then the fields of JSON answers.
 */
import { resolveVars } from './api';
import { ask, mount, onModuleMessage, send, type App } from './bridge';
import { plural, t } from './i18n';
import { go } from './router';
import { refreshData } from './session';
import { getState, setState, toast } from './store';

const MAPS_KEY = 'isostudio.drawnMaps';
export interface DrawnMap { diagramId: string; name: string; at: number }
export function drawnMaps(): Record<string, DrawnMap> {
  try { return JSON.parse(localStorage.getItem(MAPS_KEY) || '{}') as Record<string, DrawnMap>; } catch { return {}; }
}
export function rememberMap(collectionId: string, m: DrawnMap) {
  try { localStorage.setItem(MAPS_KEY, JSON.stringify({ ...drawnMaps(), [collectionId]: m })); } catch { /* private mode */ }
  pushMaps();
}
/** the API module shows "Map" on requests of these collections */
export function pushMaps() { send('api', { type: 'studio:maps', collectionIds: Object.keys(drawnMaps()) }); }

/** The collection as the Diagram module draws it: variables filled from the environment (default: the active one). */
export function collectionPayload(collectionId: string, environmentId?: string | null) {
  const s = getState();
  const c = s.collections?.find((x) => x.id === collectionId);
  if (!c) return null;
  const envId = environmentId === undefined ? s.activeEnvironment : environmentId;
  const env = s.environments.find((e) => e.id === envId || e.name === envId);
  const vars = env?.variables ?? {};
  return {
    id: c.id, name: c.name, environment: env?.name || undefined,
    requests: c.requests.map((r) => ({ id: r.id, name: r.name, method: r.method, url: resolveVars(r.url, vars, c.variables), folder: r.folder })),
  };
}

export interface Field { name: string; type: string }
export interface Result { status: number; ms: number; error?: string }
const typeOf = (v: unknown) => v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v;
/** Top-level fields of a JSON answer — of its first item when it is a list, or a list inside an envelope
 *  ({products: [...], total: 3} → the product's fields). */
export function fieldsOf(body: string): Field[] {
  let v: unknown;
  try { v = JSON.parse(body); } catch { return []; }
  // an envelope is small: the list plus paging (total, skip, limit…); a record with one list inside it is not
  if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length <= 6) {
    const lists = Object.values(v as Record<string, unknown>).filter((x) => Array.isArray(x) && x.length && x[0] && typeof x[0] === 'object' && !Array.isArray(x[0]));
    if (lists.length === 1) v = (lists[0] as unknown[])[0];
  }
  if (Array.isArray(v)) v = v.find((x) => x && typeof x === 'object' && !Array.isArray(x));
  if (!v || typeof v !== 'object') return [];
  return Object.entries(v as Record<string, unknown>).slice(0, 40).map(([name, x]) => ({ name, type: typeOf(x) }));
}

interface RunItem { seq: number; iteration?: number; status?: number; time?: number; error?: string | null; body?: string; contentType?: string }
let running: string | null = null;

async function runCollection(collectionId: string) {
  if (running) { toast(t('A run is already going'), { tone: 'info' }); return; }
  const payload = collectionPayload(collectionId);
  if (!payload) { toast(t('That collection is no longer in the workspace'), { tone: 'error' }); return; }
  running = collectionId;
  mount('api');
  try {
    const started = await ask<{ type: string; runId?: string; requests?: { id: string; name: string }[]; error?: string }>('api', { type: 'studio:run-collection', id: collectionId }, 20000);
    if (!started?.runId || !started.requests) throw new Error(started?.error || t('The API module did not answer'));
    const ids = started.requests.map((r) => r.id);
    const results: Record<string, Result> = {};
    const samples: Record<string, Field[]> = {};
    const progress = () => {
      const done = Object.keys(results).length;
      const ok = Object.values(results).filter((r) => !r.error && r.status >= 200 && r.status < 400).length;
      return { done, total: ids.length, ok };
    };
    let status = 'running', from = 0;
    for (let tries = 0; status === 'running' && tries < 900; tries++) {
      await new Promise((r) => setTimeout(r, tries ? 700 : 250));
      const res = await fetch(`/api/run/${encodeURIComponent(started.runId)}`, { credentials: 'same-origin', cache: 'no-store' });
      const d = await res.json().catch(() => null) as { status?: string; items?: RunItem[] } | null;
      if (!res.ok || !d) throw new Error(t('Could not follow the run'));
      status = d.status || 'done';
      const items = d.items ?? [];
      for (const it of items.slice(from)) {
        const id = ids[(it.seq || 1) - 1];
        if (!id) continue;
        results[id] = { status: it.status || 0, ms: it.time || 0, error: it.error || undefined };
        // only successful answers describe the resource (a 401 body describes the error)
        if (it.body && (it.status || 0) >= 200 && (it.status || 0) < 300 && /json/i.test(it.contentType || 'json')) { const f = fieldsOf(it.body); if (f.length) samples[id] = f; }
      }
      from = items.length;
      send('draw', { type: 'studio:run-progress', collectionId, results: { ...results }, progress: progress() });
    }
    const p = progress();
    send('draw', { type: 'studio:run-done', collectionId, progress: p });
    await refreshData();
    const fresh = collectionPayload(collectionId);
    if (fresh) await ask('draw', { type: 'studio:refresh-map', collection: fresh, results, samples }, 20000);
    toast(t('{ok} of {total} calls OK', { ok: p.ok, total: p.total }), { tone: p.ok === p.total ? 'ok' : 'error', action: { label: t('Open the run'), run: () => go('api', ['collection', collectionId]) } });
  } catch (e) {
    send('draw', { type: 'studio:run-done', collectionId });
    toast(e instanceof Error ? e.message : String(e), { tone: 'error' });
  } finally { running = null; }
}

async function refreshMap(collectionId: string) {
  await refreshData();
  const c = collectionPayload(collectionId);
  if (!c) { toast(t('That collection is no longer in the workspace'), { tone: 'error' }); return; }
  const a = await ask<{ type: string; ok?: boolean }>('draw', { type: 'studio:refresh-map', collection: c }, 20000);
  if (a?.ok) toast(t('Map updated: {calls}', { calls: plural(c.requests.length, 'call') }), { tone: 'ok' });
  else toast(t('The Diagram module did not answer. Open Draw and try again.'), { tone: 'error' });
}

/** From a request in the API module to its table on the map. */
function showOnMap(collectionId: string, requestId: string) {
  const m = drawnMaps()[collectionId];
  if (!m) {
    toast(t('This collection has no map yet'), { tone: 'info', action: { label: t('Draw a collection'), run: () => setState({ dialog: 'draw-collection', drawPick: collectionId }) } });
    return;
  }
  mount('draw');
  go('draw');
  send('draw', { type: 'studio:focus-request', diagramId: m.diagramId, collectionId, requestId });
}

export function installMaps() {
  onModuleMessage((app: App, m) => {
    if (app === 'draw' && m.type === 'studio:map-action' && typeof m.collectionId === 'string') {
      if (m.action === 'run') void runCollection(m.collectionId);
      else if (m.action === 'refresh') void refreshMap(m.collectionId);
      else if (m.action === 'open') go('api', ['collection', m.collectionId]);
    }
    if (app === 'draw' && (m.type === 'studio:doc' || m.type === 'studio:ready')) {
      const d = (m.type === 'studio:ready' ? m.doc : m) as { id?: string; name?: string; collectionId?: string } | undefined;
      if (d?.id && d.collectionId && drawnMaps()[d.collectionId]?.diagramId !== d.id) rememberMap(d.collectionId, { diagramId: d.id, name: d.name || '', at: Date.now() });
    }
    if (app === 'api' && m.type === 'studio:ready') pushMaps();
    if (app === 'api' && m.type === 'studio:show-on-map' && typeof m.collectionId === 'string') showOnMap(m.collectionId, String(m.requestId || ''));
  });
}
