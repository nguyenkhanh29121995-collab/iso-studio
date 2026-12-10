import { Braces, CornerDownLeft, Database, FileInput, Folder, House, LayoutTemplate, LogOut, Moon, Network, Radar, Search, Send, Settings, Shapes, ShieldCheck, Sun, TerminalSquare } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { pushTheme } from '../bridge';
import { plural, t } from '../i18n';
import { go } from '../router';
import { signOutEverywhere } from '../session';
import { getState, setState, useStudio } from '../store';

interface Item { id: string; group: string; title: string; sub?: string; icon: ReactNode; hint?: string; keywords?: string; run: () => void }

/** Subsequence match with a bonus for word starts and runs; 0 = no match. */
/** Match quality: the query as one piece scores highest (more at the start of a word); otherwise its letters
 *  must start words or follow each other ("nr" → New Request, "dbml"), so scattered letters across a long
 *  name ("prod" inside "Playground") do not count. */
function score(q: string, text: string) {
  if (!q) return 1;
  const s = text.toLowerCase();
  const boundary = (i: number) => i === 0 || /[\s/._:-]/.test(s[i - 1]);
  const hit = s.indexOf(q);
  if (hit >= 0) return 100 + (boundary(hit) ? 20 : 0) - hit * 0.05 - s.length * 0.01;
  let at = 0, total = 0;
  for (let k = 0; k < q.length; k++) {
    const ch = q[k];
    let i = k > 0 && s[at] === ch ? at : -1;
    if (i < 0) for (let j = s.indexOf(ch, at); j >= 0; j = s.indexOf(ch, j + 1)) if (boundary(j)) { i = j; break; }
    if (i < 0) return 0;
    total += i === at && k > 0 ? 3 : 2;
    at = i + 1;
  }
  return total - s.length * 0.01;
}

const METHOD = (m: string) => <span className={'m m-' + (['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(m) ? m.toLowerCase() : 'other')}>{m}</span>;

/** "Search everything" — modules, actions, collections, requests and diagrams in one list. */
export function CommandPalette() {
  const collections = useStudio((s) => s.collections) ?? [];
  const diagrams = useStudio((s) => s.diagrams) ?? [];
  const user = useStudio((s) => s.user);
  const theme = useStudio((s) => s.resolvedTheme);
  useStudio((s) => s.lang);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const close = () => setState({ paletteOpen: false });
  useEffect(() => { input.current?.focus(); }, []);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [
      { id: 'go-home', group: t('Go to'), title: t('Home'), icon: <House size={16} />, hint: 'Ctrl Alt 1', run: () => go('home') },
      { id: 'go-api', group: t('Go to'), title: t('API workspace'), icon: <Braces size={16} />, hint: 'Ctrl Alt 2', run: () => go('api') },
      { id: 'go-draw', group: t('Go to'), title: t('Diagrams'), icon: <Network size={16} />, hint: 'Ctrl Alt 3', run: () => go('draw') },
      { id: 'go-settings', group: t('Go to'), title: t('Settings'), icon: <Settings size={16} />, run: () => go('settings') },
      { id: 'new-request', group: t('Actions'), title: t('New request'), sub: t('API workspace'), icon: <Send size={16} />, run: () => go('api', ['do', 'new-request']) },
      { id: 'import', group: t('Actions'), title: t('Import a collection'), sub: t('Postman, OpenAPI, cURL or WSDL'), icon: <FileInput size={16} />, run: () => go('api', ['do', 'import']) },
      { id: 'engineering', group: t('Actions'), title: t('Find APIs in a project'), sub: t('Engineering Center'), icon: <Radar size={16} />, keywords: 'discovery scan spring', run: () => go('api', ['do', 'engineering']) },
      { id: 'api-palette', group: t('Actions'), title: t('Commands of the API workspace'), sub: 'Ctrl K', icon: <TerminalSquare size={16} />, run: () => go('api', ['do', 'palette']) },
      { id: 'draw-collection', group: t('Actions'), title: t('Draw a collection'), sub: t('Make an API map from a collection'), icon: <Network size={16} />, keywords: 'diagram map architecture', run: () => setState({ dialog: 'draw-collection' }) },
      { id: 'new-diagram', group: t('Actions'), title: t('New diagram'), sub: t('Diagrams'), icon: <Shapes size={16} />, run: () => go('draw', ['new', 'blank']) },
      { id: 'templates', group: t('Actions'), title: t('Diagram from a template'), sub: t('Diagrams'), icon: <LayoutTemplate size={16} />, run: () => go('draw', ['do', 'templates']) },
      { id: 'dbml', group: t('Actions'), title: t('Database diagram'), sub: 'DBML', icon: <Database size={16} />, run: () => go('draw', ['do', 'dbml']) },
      { id: 'draw-palette', group: t('Actions'), title: t('Commands of the diagram editor'), sub: 'Ctrl K', icon: <TerminalSquare size={16} />, run: () => go('draw', ['do', 'palette']) },
      { id: 'theme', group: t('Actions'), title: theme === 'ink' ? t('Switch to Paper') : t('Switch to Ink'), sub: t('Theme of the whole studio'), icon: theme === 'ink' ? <Sun size={16} /> : <Moon size={16} />, keywords: 'dark light theme', run: () => { const next = theme === 'ink' ? 'paper' : 'ink'; setState({ theme: next, resolvedTheme: next }); pushTheme(); } },
      ...(user?.role === 'admin' ? [{ id: 'admin', group: t('Actions'), title: t('Admin panel'), sub: t('Users, features, system'), icon: <ShieldCheck size={16} />, run: () => go('api', ['admin']) }] : []),
      { id: 'sign-out', group: t('Actions'), title: t('Sign out'), icon: <LogOut size={16} />, run: () => void signOutEverywhere() },
    ];
    for (const c of collections) {
      out.push({ id: 'c:' + c.id, group: t('Collections'), title: c.name, sub: plural(c.requests.length, 'request'), icon: <Folder size={16} />, run: () => go('api', ['collection', c.id]) });
      for (const r of c.requests) out.push({ id: 'r:' + r.id, group: t('Requests'), title: r.name, sub: `${c.name}${r.folder ? ' / ' + r.folder : ''}`, icon: METHOD(r.method), keywords: r.url + ' ' + r.method, run: () => go('api', ['request', r.id]) });
    }
    for (const d of diagrams) out.push({ id: 'd:' + d.id, group: t('Diagrams'), title: d.name, sub: plural(d.pages, 'page'), icon: <Network size={16} />, run: () => go('draw', ['project', d.id]) });
    return out;
  }, [collections, diagrams, user, theme, getState().lang]);

  const shown = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return items.filter((i) => !i.id.startsWith('r:')).slice(0, 40);
    const hits = items.map((i) => ({ i, s: Math.max(score(query, i.title), score(query, (i.keywords || '') + ' ' + (i.sub || '')) * 0.6) }))
      .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 40);
    // one block per kind (requests, collections…), the kind with the best match first
    const groups = new Map<string, typeof hits>();
    for (const h of hits) groups.set(h.i.group, [...(groups.get(h.i.group) ?? []), h]);
    return [...groups.values()].flat().map((x) => x.i);
  }, [q, items]);
  useEffect(() => { setSel(0); }, [q]);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [sel]);

  const run = (i?: Item) => { if (!i) return; close(); setTimeout(i.run, 0); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((v) => Math.min(shown.length - 1, v + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((v) => Math.max(0, v - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); run(shown[sel]); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  };

  let lastGroup = '';
  return (
    <div className="overlay palette-overlay" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label={t('Search everything')} onKeyDown={onKey}>
        <div className="palette-input">
          <Search size={18} />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search requests, collections, diagrams and actions')}
            role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={shown[sel] ? 'pi-' + shown[sel].id : undefined} />
          <kbd>Esc</kbd>
        </div>
        <div className="palette-list" id="palette-list" role="listbox" ref={list}>
          {shown.length === 0 && <p className="empty muted">{t('Nothing matches “{q}”.', { q })}</p>}
          {shown.map((i, n) => {
            const head = i.group !== lastGroup ? (lastGroup = i.group) : null;
            return (
              <div key={i.id}>
                {head && <div className="palette-group">{head}</div>}
                <div id={'pi-' + i.id} role="option" aria-selected={n === sel} className={'palette-item' + (n === sel ? ' on' : '')} onMouseMove={() => setSel(n)} onClick={() => run(i)}>
                  <span className="pi-icon">{i.icon}</span>
                  <span className="pi-text"><b>{i.title}</b>{i.sub && <small>{i.sub}</small>}</span>
                  {i.hint ? <kbd>{i.hint}</kbd> : n === sel ? <CornerDownLeft size={15} className="pi-enter" /> : null}
                </div>
              </div>
            );
          })}
        </div>
        <footer className="palette-foot muted"><span><kbd>↑</kbd><kbd>↓</kbd> {t('move')}</span><span><kbd>Enter</kbd> {t('open')}</span><span><kbd>Esc</kbd> {t('close')}</span></footer>
      </div>
    </div>
  );
}
