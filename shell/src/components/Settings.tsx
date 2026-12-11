import { Check, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { pushLang, pushTheme } from '../bridge';
import { t } from '../i18n';
import { go } from '../router';
import { refreshData, signOutEverywhere } from '../session';
import { resolveTheme, setState, useStudio, type ThemeChoice } from '../store';

const THEMES: { id: ThemeChoice; label: string; hint: string }[] = [
  { id: 'paper', label: 'Paper', hint: 'Cream paper, ink lines' },
  { id: 'ink', label: 'Ink', hint: 'Dark, for long sessions' },
  { id: 'system', label: 'Match system', hint: 'Follows your computer' },
];

function Swatch({ theme }: { theme: 'paper' | 'ink' | 'split' }) {
  if (theme === 'split') {
    return (
      <span className="swatch-split">
        <Swatch theme="paper" />
        <span className="swatch-half"><Swatch theme="ink" /></span>
      </span>
    );
  }
  const c = theme === 'ink'
    ? { paper: '#1c1b18', panel: '#24231f', line: '#3a372f', ink: '#ece7db', spine: '#121110' }
    : { paper: '#f4f1e9', panel: '#fbf9f4', line: '#ddd6c7', ink: '#2b2a27', spine: '#2b2a27' };
  return (
    <svg viewBox="0 0 120 72" className="swatch" aria-hidden="true">
      <rect width="120" height="72" rx="6" fill={c.paper} />
      <rect width="18" height="72" rx="6" fill={c.spine} />
      <rect x="12" width="6" height="72" fill={c.spine} />
      <polygon points="9,12 13,9.7 17,12 13,14.3" fill="#b9e08d" />
      <rect x="24" y="8" width="88" height="10" rx="3" fill={c.panel} stroke={c.line} />
      <rect x="24" y="24" width="40" height="40" rx="4" fill={c.panel} stroke={c.line} />
      <rect x="70" y="24" width="42" height="18" rx="4" fill={c.panel} stroke={c.line} />
      <rect x="70" y="46" width="42" height="18" rx="4" fill={c.panel} stroke={c.line} />
      <polygon points="36,44 44,40 52,44 44,48" fill="#dcd5ff" stroke={c.ink} strokeWidth=".8" />
      <polygon points="36,44 44,48 44,55 36,51" fill="#b3a8f0" stroke={c.ink} strokeWidth=".8" />
      <polygon points="52,44 44,48 44,55 52,51" fill="#c9c0f9" stroke={c.ink} strokeWidth=".8" />
      <rect x="76" y="30" width="24" height="5" rx="2" fill="#b9e08d" stroke={c.ink} strokeWidth=".7" />
    </svg>
  );
}

export function Settings() {
  const theme = useStudio((s) => s.theme);
  const lang = useStudio((s) => s.lang);
  const user = useStudio((s) => s.user);
  const health = useStudio((s) => s.health);
  const account = useStudio((s) => s.diagramAccount);
  const setTheme = (id: ThemeChoice) => { setState({ theme: id, resolvedTheme: resolveTheme(id) }); pushTheme(); };
  const setLang = (l: 'en' | 'vi') => { setState({ lang: l }); pushLang(); };
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
  const alt = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌥' : 'Alt';

  return (
    <main className="page" aria-labelledby="settings-h">
      <div className="page-inner">
        <h1 id="settings-h">{t('Settings')}</h1>
        <p className="muted lede">{t('These settings apply to the whole studio: the API workspace and the diagram editor follow them.')}</p>

        <section className="card setting">
          <h2>{t('Appearance')}</h2>
          <div className="theme-picks" role="radiogroup" aria-label={t('Theme')}>
            {THEMES.map((th) => (
              <button key={th.id} type="button" role="radio" aria-checked={theme === th.id} className={'theme-pick' + (theme === th.id ? ' on' : '')} onClick={() => setTheme(th.id)}>
                <Swatch theme={th.id === 'system' ? 'split' : th.id} />
                <span className="tp-txt"><b>{t(th.label)}</b><small>{t(th.hint)}</small></span>
                {theme === th.id && <span className="tp-check"><Check size={14} /></span>}
              </button>
            ))}
          </div>
        </section>

        <section className="card setting">
          <h2>{t('Language')}</h2>
          <div className="seg" role="radiogroup" aria-label={t('Language')}>
            <button type="button" role="radio" aria-checked={lang === 'en'} className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
            <button type="button" role="radio" aria-checked={lang === 'vi'} className={lang === 'vi' ? 'on' : ''} onClick={() => setLang('vi')}>Tiếng Việt</button>
          </div>
          <p className="muted small">{t('All three parts of the studio switch language. Code, URLs and your own names stay as they are.')}</p>
        </section>

        <section className="card setting">
          <h2>{t('Account')}</h2>
          <div className="account-row">
            <span className="avatar">{(user?.displayName || '?').slice(0, 1).toUpperCase()}</span>
            <div className="account-txt">
              <b>{user?.displayName}</b>
              <span className="muted">{user?.username} · {user?.role === 'admin' ? t('Administrator') : t('Member')}</span>
            </div>
            <div className="account-acts">
              {user?.role === 'admin' && <button type="button" className="btn" onClick={() => go('api', ['admin'])}><ShieldCheck size={16} /> {t('Admin panel')}</button>}
              <button type="button" className="btn" onClick={() => void signOutEverywhere()}><LogOut size={16} /> {t('Sign out')}</button>
            </div>
          </div>
          <p className="muted small">{t('Accounts are kept by the API engine. The diagram editor signs you in with the same account.')} {account === 'ok' ? t('Diagram account: connected.') : account === 'off' ? t('Diagram account: not connected — diagrams stay in this browser.') : ''}</p>
        </section>

        <section className="card setting">
          <div className="card-head"><h2>{t('Engines')}</h2><button type="button" className="btn sm" onClick={() => void refreshData()}><RefreshCw size={14} /> {t('Check again')}</button></div>
          <table className="kv">
            <tbody>
              <tr><th>{t('API engine')}</th><td><i className={'dot ' + (health?.api.up ? 'ok' : 'bad')} /> {health?.api.up ? t('running') : t('not reachable')}{health?.api.ms != null && ` · ${health.api.ms} ms`}</td><td className="mono muted">Python · /api</td></tr>
              <tr><th>{t('Diagram engine')}</th><td><i className={'dot ' + (health?.diagram.up ? 'ok' : 'bad')} /> {health?.diagram.up ? t('running') : t('not reachable')}{health?.diagram.ms != null && ` · ${health.diagram.ms} ms`}</td><td className="mono muted">Node · /diagram/api</td></tr>
              <tr><th>{t('Gateway')}</th><td><i className="dot ok" /> {t('running')} · {t('single sign-on')} {health?.gateway.sso ? t('on') : t('off')}</td><td className="mono muted">{health?.gateway.version ?? ''}</td></tr>
            </tbody>
          </table>
        </section>

        <section className="card setting">
          <h2>{t('Keyboard')}</h2>
          <table className="kv keys">
            <tbody>
              <tr><th>{t('Search everything')}</th><td><kbd>{mod}</kbd><kbd>Shift</kbd><kbd>K</kbd></td></tr>
              <tr><th>{t('Home')} / {t('API')} / {t('Draw')}</th><td><kbd>Ctrl</kbd><kbd>{alt}</kbd><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></td></tr>
              <tr><th>{t('Commands of the module in use')}</th><td><kbd>{mod}</kbd><kbd>K</kbd></td></tr>
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
