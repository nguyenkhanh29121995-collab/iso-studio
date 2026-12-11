import { ArrowUpRight, Braces, Database, FileInput, LayoutTemplate, Network, Radar, Search, Send, Shapes } from 'lucide-react';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { mount } from '../bridge';
import { dateLine, greeting, plural, t, timeAgo } from '../i18n';
import { go } from '../router';
import { setState, useStudio, type ApiCollection, type DiagramMeta } from '../store';
import { drawnMaps } from '../maps';
import { Bench, type BenchBlock, type BenchZone } from './Workbench';

const METHOD_CLASS = (m: string) => 'm m-' + (['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(m) ? m.toLowerCase() : 'other');

function shortUrl(u: string) {
  try { const x = new URL(u); return x.host + x.pathname + (x.search.length > 1 ? x.search : ''); } catch { return u.replace(/^https?:\/\//, ''); }
}

/** Blocks for the hero: collections on the left lot (height = number of requests), diagrams on the right
 *  (height = number of pages), a dashed path from a collection to the map drawn from it. */
function benchFor(collections: ApiCollection[], diagrams: DiagramMeta[]) {
  // a lot has six places: with more, the five that matter most stand and the sixth says how many are left
  // (collections with a map first, then the largest; diagrams most recently changed first)
  const maps = drawnMaps();
  const LOT = 6;
  const rankedCols = [...collections].sort((a, b) => (maps[b.id] ? 1 : 0) - (maps[a.id] ? 1 : 0) || b.requests.length - a.requests.length);
  const rankedDiags = [...diagrams].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const cols = rankedCols.slice(0, collections.length > LOT ? LOT - 1 : LOT), diags = rankedDiags.slice(0, diagrams.length > LOT ? LOT - 1 : LOT);
  const at = (i: number, gx0: number) => ({ gx: gx0 + (i % 2) * 2.1, gy: 0.8 + Math.floor(i / 2) * 2.1 });
  const blocks: BenchBlock[] = [];
  const more = (n: number, i: number, gx0: number, key: string, noun: 'collection' | 'diagram') => blocks.push({
    key, ...at(i, gx0), size: 1, height: 14, tone: 'ghost', label: t('+{n} more', { n }), title: t('{list} — search them all', { list: plural(n, noun) }),
    onOpen: () => setState({ paletteOpen: true }),
  });
  cols.forEach((c, i) => blocks.push({
    key: 'c:' + c.id, ...at(i, 0.75), size: 1, height: 16 + Math.min(c.requests.length, 18) * 3.4, tone: 'api',
    label: c.name, sub: String(c.requests.length), title: `${c.name} — ${plural(c.requests.length, 'request')}`,
    onOpen: () => go('api', ['collection', c.id]),
  }));
  diags.forEach((d, i) => blocks.push({
    key: 'd:' + d.id, ...at(i, 6.2), size: 1, height: 16 + Math.min(d.pages, 6) * 9, tone: 'draw',
    label: d.name, sub: d.pages > 1 ? String(d.pages) : undefined, title: `${d.name} — ${plural(d.pages, 'page')}`,
    onOpen: () => go('draw', ['project', d.id]),
  }));
  if (collections.length > LOT) more(collections.length - cols.length, cols.length, 0.75, 'c:more', 'collection');
  if (diagrams.length > LOT) more(diagrams.length - diags.length, diags.length, 6.2, 'd:more', 'diagram');
  if (!cols.length) blocks.push({ key: 'c:new', gx: 1.8, gy: 1.8, size: 1, height: 18, tone: 'ghost', label: t('Add a collection'), onOpen: () => go('api', ['do', 'import']) });
  if (!diags.length) blocks.push({ key: 'd:new', gx: 7.3, gy: 1.8, size: 1, height: 18, tone: 'ghost', label: t('New diagram'), onOpen: () => go('draw', ['new', 'blank']) });
  const links = cols.flatMap((c) => { const m = maps[c.id]; return m && diags.some((d) => d.id === m.diagramId) ? [{ from: 'c:' + c.id, to: 'd:' + m.diagramId }] : []; });
  const rows = Math.max(Math.ceil(Math.min(collections.length, LOT) / 2), Math.ceil(Math.min(diagrams.length, LOT) / 2), 2);
  const zones: BenchZone[] = [
    { gx: 0.3, gy: 0.3, w: 4.4, h: rows * 2.1 + 0.1, label: t('API collections') },
    { gx: 5.7, gy: 0.3, w: 4.4, h: rows * 2.1 + 0.1, label: t('Diagrams') },
  ];
  return { blocks, links, zones, floor: { w: 10.4, h: rows * 2.1 + 0.9 } };
}

/** Phones: the workbench is too small for name tags — the lists under it carry the names. */
const narrowQuery = typeof matchMedia !== 'undefined' ? matchMedia('(max-width: 760px)') : null;
const useNarrow = () => useSyncExternalStore(
  (fn) => { narrowQuery?.addEventListener('change', fn); return () => narrowQuery?.removeEventListener('change', fn); },
  () => !!narrowQuery?.matches, () => false);

export function Home() {
  const narrow = useNarrow();
  const user = useStudio((s) => s.user);
  const collections = useStudio((s) => s.collections);
  const diagrams = useStudio((s) => s.diagrams);
  const history = useStudio((s) => s.history);
  const health = useStudio((s) => s.health);
  const drawReady = useStudio((s) => s.ready.draw);
  const diagramAccount = useStudio((s) => s.diagramAccount);
  useStudio((s) => s.lang);

  // the Diagram module starts in the background: its projects (kept in this browser) fill the list, and
  // opening it later is instant
  // (when the browser is idle — later on a phone, and not at all when the user asked to save data)
  useEffect(() => {
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const wait = narrowQuery?.matches ? 2500 : 900;
    let idle = 0;
    const id = setTimeout(() => {
      const ric = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (ric) idle = ric(() => mount('draw'), { timeout: 4000 }); else mount('draw');
    }, wait);
    return () => { clearTimeout(id); if (idle) (window as Window & { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback?.(idle); };
  }, []);

  const cols = collections ?? [];
  const diags = diagrams ?? [];
  const requests = cols.reduce((n, c) => n + c.requests.length, 0);
  const bench = useMemo(() => benchFor(cols, diags), [cols, diags]);
  const recent = (history ?? []).slice(0, 6);
  const fallback = recent.length ? [] : cols.flatMap((c) => c.requests.map((r) => ({ ...r, collection: c.name }))).slice(0, 6);
  const name = (user?.displayName || user?.username || '').split(/\s+/)[0];
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';

  return (
    <main className="home" aria-label={t('Home')}>
      <div className="home-inner">
        <header className="home-head">
          <div>
            <h1>{greeting(name)}</h1>
            <p className="muted">{dateLine()}</p>
          </div>
          <button type="button" className="search-field" onClick={() => setState({ paletteOpen: true })}>
            <Search size={16} /><span>{t('Search requests, diagrams and actions')}</span><kbd>{mod} ⇧ K</kbd>
          </button>
        </header>

        <div className="home-top">
          <section className="bench-card" aria-labelledby="bench-h">
            <div className="bench-head">
              <div>
                <h2 id="bench-h">{t('Your workbench')}</h2>
                <p className="muted">{[plural(cols.length, 'collection'), plural(requests, 'request'), plural(diags.length, 'diagram')].join('  ·  ')}</p>
              </div>
              <button type="button" className="btn primary" onClick={() => setState({ dialog: 'draw-collection' })} disabled={!cols.length}>
                <Network size={16} /> {t('Draw a collection')}
              </button>
            </div>
            <Bench width={900} cell={68} blocks={bench.blocks} links={bench.links} zones={bench.zones} floor={bench.floor} labelled={!narrow} />
            <p className="bench-note muted">{t('Block height shows size: requests in a collection, pages in a diagram. A dashed path joins a collection to the map drawn from it.')}</p>
          </section>

          <section className="card start" aria-labelledby="start-h">
            <h2 id="start-h">{t('Start something')}</h2>
            <div className="start-list">
              <StartRow icon={Send} tone="api" title={t('New request')} hint={t('A blank request in the API workspace')} onClick={() => go('api', ['do', 'new-request'])} />
              <StartRow icon={FileInput} tone="api" title={t('Import a collection')} hint={t('Postman, OpenAPI, cURL or WSDL')} onClick={() => go('api', ['do', 'import'])} />
              <StartRow icon={Radar} tone="api" title={t('Find APIs in a project')} hint={t('Spring Boot, Express, NestJS, FastAPI, Laravel…')} onClick={() => go('api', ['do', 'engineering'])} />
              <StartRow icon={Shapes} tone="draw" title={t('New diagram')} hint={t('A blank 3D isometric page')} onClick={() => go('draw', ['new', 'blank'])} />
              <StartRow icon={LayoutTemplate} tone="draw" title={t('Diagram from a template')} hint={t('Architecture, flowchart, loan journey…')} onClick={() => go('draw', ['do', 'templates'])} />
              <StartRow icon={Database} tone="draw" title={t('Database diagram')} hint={t('DBML code and a live canvas')} onClick={() => go('draw', ['do', 'dbml'])} />
            </div>
          </section>

        </div>

        <div className="home-grid">
          <section className="card" aria-labelledby="req-h">
            <div className="card-head">
              <h2 id="req-h">{recent.length ? t('Recent requests') : t('Requests')}</h2>
              <button type="button" className="link" onClick={() => go('api')}>{t('Open API')} <ArrowUpRight size={14} /></button>
            </div>
            {history === null && collections === null ? <Skeleton rows={4} /> : recent.length ? (
              <ul className="rows">
                {recent.map((h) => (
                  <li key={h.id}>
                    <button type="button" className="row" onClick={() => go('api', ['do', 'history'])}>
                      <span className={METHOD_CLASS(h.method)}>{h.method}</span>
                      <span className="row-main mono">{shortUrl(h.url)}</span>
                      {h.status != null && <span className={'status s' + String(h.status)[0]}>{h.status}</span>}
                      <span className="row-meta">{timeAgo(h.at)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : fallback.length ? (
              <ul className="rows">
                {fallback.map((r) => (
                  <li key={r.id}>
                    <button type="button" className="row" onClick={() => go('api', ['request', r.id])}>
                      <span className={METHOD_CLASS(r.method)}>{r.method}</span>
                      <span className="row-main">{r.name}</span>
                      <span className="row-meta">{r.collection}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <Empty text={t('No requests yet. Create one or import a collection.')} />}
          </section>

          <section className="card" aria-labelledby="diag-h">
            <div className="card-head">
              <h2 id="diag-h">{t('Diagrams')}</h2>
              <button type="button" className="link" onClick={() => go('draw')}>{t('Open Draw')} <ArrowUpRight size={14} /></button>
            </div>
            {!drawReady && !diags.length ? <Skeleton rows={3} /> : diags.length ? (
              <ul className="rows">
                {diags.slice(0, 6).map((d) => (
                  <li key={d.id}>
                    <button type="button" className="row" onClick={() => go('draw', ['project', d.id])}>
                      <span className="row-icon draw"><Network size={14} /></span>
                      <span className="row-main">{d.name}</span>
                      <span className="row-meta">{plural(d.pages, 'page')} · {timeAgo(d.updatedAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <Empty text={t('No diagrams yet. Start from a template or draw a collection.')} />}
          </section>
        </div>

        <footer className="engines" aria-label={t('Engines')}>
          <Engine name={t('API engine')} up={health?.api.up} ms={health?.api.ms} />
          <Engine name={t('Diagram engine')} up={health?.diagram.up} ms={health?.diagram.ms} note={diagramAccount === 'ok' ? t('signed in') : diagramAccount === 'off' ? t('this browser only') : undefined} />
          <span className="engines-gw mono">{t('Gateway')} {health?.gateway.version ?? '…'}</span>
        </footer>
      </div>
    </main>
  );
}

function StartRow({ icon: Icon, tone, title, hint, onClick }: { icon: typeof Braces; tone: 'api' | 'draw'; title: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" className="start-row" onClick={onClick}>
      <span className={'start-ico ' + tone}><Icon size={17} /></span>
      <span className="start-txt"><b>{title}</b><small>{hint}</small></span>
    </button>
  );
}
function Engine({ name, up, ms, note }: { name: string; up?: boolean; ms?: number; note?: string }) {
  return (
    <span className="engine">
      <i className={up === undefined ? 'dot' : up ? 'dot ok' : 'dot bad'} />
      <b>{name}</b>
      <span className="muted">{up === undefined ? t('checking…') : up ? (ms != null ? `${t('running')} · ${ms} ms` : t('running')) : t('not reachable')}{note ? ` · ${note}` : ''}</span>
    </span>
  );
}
function Skeleton({ rows }: { rows: number }) {
  return <div className="skeleton" aria-busy="true">{Array.from({ length: rows }, (_, i) => <span key={i} style={{ width: `${88 - i * 11}%` }} />)}</div>;
}
function Empty({ text }: { text: string }) { return <p className="empty muted">{text}</p>; }
