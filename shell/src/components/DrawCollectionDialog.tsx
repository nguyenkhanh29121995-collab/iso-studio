import { Network, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveVars } from '../api';
import { ask, mount } from '../bridge';
import { drawnMaps, rememberMap } from '../maps';
import { plural, t } from '../i18n';
import { go } from '../router';
import { setState, toast, useStudio, type ApiCollection } from '../store';
import { IsoCube } from './IsoCube';

/** Hosts and resources the map will show — the same grouping the Diagram module draws. */
function preview(c: ApiCollection, vars: Record<string, string>) {
  const hosts = new Set<string>(), resources = new Set<string>();
  for (const r of c.requests) {
    const url = resolveVars(r.url, vars, c.variables);
    let host = '', path = '/';
    try { const u = new URL(/^[a-z]+:\/\//i.test(url) ? url : 'http://' + url.replace(/^\/+/, '')); host = u.host; path = u.pathname; } catch { host = url.split('/')[0]; }
    hosts.add(host || '?');
    const seg = path.split('/').filter(Boolean).find((p) => !/^(api|v\d+(\.\d+)?)$/i.test(p) && !/^[{:<]/.test(p) && !/^\d+$/.test(p));
    resources.add(host + '|' + (seg || '/'));
  }
  return { hosts: hosts.size, resources: resources.size };
}

/** "Draw a collection": an API collection becomes an isometric API map in the Diagram module — the client,
 *  one block per host, one table per resource listing its calls. The blocks link back to the requests. */
export function DrawCollectionDialog() {
  const collections = useStudio((s) => s.collections) ?? [];
  const environments = useStudio((s) => s.environments);
  const active = useStudio((s) => s.activeEnvironment);
  useStudio((s) => s.lang);
  const preset = useStudio((s) => s.drawPick);
  const [pick, setPick] = useState(() => (preset && collections.some((c) => c.id === preset) ? preset : collections.find((c) => c.requests.length)?.id ?? collections[0]?.id ?? ''));
  const [env, setEnv] = useState(active ?? '');
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const close = () => setState({ dialog: null, drawPick: null });
  useEffect(() => { panel.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus(); }, []);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);

  const chosen = collections.find((c) => c.id === pick);
  const vars = environments.find((e) => e.id === env)?.variables ?? {};
  const pv = useMemo(() => (chosen ? preview(chosen, vars) : null), [chosen, vars]);

  const existing = chosen ? drawnMaps()[chosen.id] : undefined;

  /** Redraw the map this collection already has, in its own project (keeps the project's other pages). */
  async function update() {
    if (!chosen || !existing || busy) return;
    setBusy(true);
    mount('draw');
    go('draw');
    const collection = {
      id: chosen.id, name: chosen.name, environment: env || undefined,
      requests: chosen.requests.map((r) => ({ id: r.id, name: r.name, method: r.method, url: resolveVars(r.url, vars, chosen.variables), folder: r.folder })),
    };
    const answer = await ask<{ type: string; ok?: boolean; id?: string; name?: string }>('draw', { type: 'studio:refresh-map', diagramId: existing.diagramId, collection }, 20000);
    setBusy(false);
    close();
    if (answer?.ok) { rememberMap(chosen.id, { diagramId: answer.id || existing.diagramId, name: answer.name || existing.name, at: Date.now() }); toast(t('Map updated: {calls}', { calls: plural(chosen.requests.length, 'call') }), { tone: 'ok' }); }
    else toast(t('That map is gone. Draw a new one.'), { tone: 'error' });
  }

  async function draw() {
    if (!chosen || busy) return;
    setBusy(true);
    mount('draw');
    go('draw');
    const collection = {
      id: chosen.id, name: chosen.name, environment: env || undefined,
      requests: chosen.requests.map((r) => ({ id: r.id, name: r.name, method: r.method, url: resolveVars(r.url, vars, chosen.variables), folder: r.folder })),
    };
    const answer = await ask<{ type: string; id?: string; name?: string }>('draw', { type: 'studio:draw-collection', collection }, 20000);
    setBusy(false);
    close();
    if (answer?.id) {
      rememberMap(chosen.id, { diagramId: answer.id, name: answer.name || chosen.name, at: Date.now() });
      toast(t('Drew {name}: {calls}', { name: chosen.name, calls: plural(chosen.requests.length, 'call') }), {
        tone: 'ok', action: { label: t('Back to API'), run: () => go('api', ['collection', chosen.id]) },
      });
    } else toast(t('The Diagram module did not answer. Open Draw and try again.'), { tone: 'error' });
  }

  return (
    <div className="overlay" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dc-h" ref={panel}>
        <header>
          <IsoCube tone="draw" icon={Network} size={34} />
          <div>
            <h2 id="dc-h">{t('Draw a collection')}</h2>
            <p className="muted">{t('Turns a collection into an isometric API map: the client, each host, and a table per resource listing its calls. Every block links back to its requests.')}</p>
          </div>
          <button type="button" className="icon-btn" onClick={close} aria-label={t('Close')}><X size={18} /></button>
        </header>
        <div className="dialog-body">
          <div className="pick-list" role="radiogroup" aria-label={t('Collection')}>
            {collections.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={pick === c.id} className={'pick' + (pick === c.id ? ' on' : '')} onClick={() => setPick(c.id)} disabled={!c.requests.length}>
                <IsoCube tone="api" size={26} />
                <span className="pick-txt"><b>{c.name}</b><small>{plural(c.requests.length, 'request')}{c.folders ? ` · ${plural(c.folders, 'folder')}` : ''}</small></span>
              </button>
            ))}
          </div>
          <label className="field inline">
            <span>{t('Fill {{variables}} from')}</span>
            <select value={env} onChange={(e) => setEnv(e.target.value)}>
              <option value="">{t('No environment')}</option>
              {environments.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </label>
          {existing && <p className="preview">{t('This collection already has a map ({name}). Update it to keep its project and other pages, or draw a new one.', { name: existing.name })}</p>}
          {pv && chosen && <p className="preview">{t('The map will show {calls} on {hosts} and {resources}.', { calls: plural(chosen.requests.length, 'call'), hosts: plural(pv.hosts, 'host'), resources: plural(pv.resources, 'resource') })}</p>}
        </div>
        <footer>
          <button type="button" className="btn" onClick={close}>{t('Cancel')}</button>
          {existing
            ? <>
                <button type="button" className="btn" onClick={() => void draw()} disabled={!chosen || busy}>{t('Draw a new map')}</button>
                <button type="button" className="btn primary" onClick={() => void update()} disabled={!chosen || busy}><Network size={16} /> {busy ? t('Drawing…') : t('Update map')}</button>
              </>
            : <button type="button" className="btn primary" onClick={() => void draw()} disabled={!chosen || busy}><Network size={16} /> {busy ? t('Drawing…') : t('Draw map')}</button>}
        </footer>
      </div>
    </div>
  );
}
