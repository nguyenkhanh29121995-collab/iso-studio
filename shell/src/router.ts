/** Hash routes: #/home, #/api, #/api/request/<id>, #/api/collection/<id>, #/draw,
 *  #/draw/project/<id>, #/draw/new/<template>, #/settings, #/admin/<item> (admin.ts; the old #/api/admin leads there). Opening a module creates its frame once. */
import { mount, send } from './bridge';
import { getState, setState, type ModuleId, type Route } from './store';

const MODULES: ModuleId[] = ['home', 'api', 'draw', 'settings', 'admin'];

export function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  const module = (MODULES.includes(parts[0] as ModuleId) ? parts[0] : 'home') as ModuleId;
  return { module, sub: module === parts[0] ? parts.slice(1) : [] };
}

export function go(module: ModuleId, sub: string[] = []) {
  const next = '#/' + [module, ...sub].map(encodeURIComponent).join('/');
  if (location.hash === next) apply(parse(next)); else location.hash = next;
}

/** A studio: link from a diagram (studio:api/request/<id>, studio:draw/project/<id>). */
export function follow(href: string) {
  const path = href.replace(/^studio:\/*/, '');
  const r = parse('#/' + path);
  go(r.module, r.sub);
}

/** One-shot routes (new…, do…) become the module's plain address, so a reload does not run them again. */
function settle(module: ModuleId) {
  try { history.replaceState(null, '', '#/' + module); } catch { /* sandboxed */ }
  setState({ route: { module, sub: [] } });
}

function apply(r: Route) {
  // the studio has one admin panel (an old link to the API workspace's one leads there)
  if (r.module === 'api' && r.sub[0] === 'admin') { try { history.replaceState(null, '', '#/admin/users'); } catch { /* sandboxed */ } r = { module: 'admin', sub: ['users'] }; }
  setState({ route: r });
  if (r.module === 'api') {
    mount('api');
    const [kind, id] = r.sub;
    if (kind === 'request' && id) send('api', { type: 'studio:open-request', id });
    else if (kind === 'collection' && id) send('api', { type: 'studio:open-collection', id });
    else if (kind === 'do' && id) { send('api', { type: 'studio:command', id }); settle('api'); }
  }
  if (r.module === 'draw') {
    mount('draw');
    const [kind, id] = r.sub;
    if (kind === 'project' && id && id !== getState().openDiagram?.id) send('draw', { type: 'studio:open-project', id });
    else if (kind === 'new') { send('draw', { type: 'studio:new-project', template: id || 'blank' }); settle('draw'); }
    else if (kind === 'do' && id) { send('draw', { type: 'studio:command', id }); settle('draw'); }
  }
}

export function installRouter() {
  addEventListener('hashchange', () => apply(parse(location.hash)));
  apply(parse(location.hash));
}
