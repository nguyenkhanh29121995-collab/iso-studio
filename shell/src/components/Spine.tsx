import { Braces, House, Moon, Network, Search, Settings, Sun } from 'lucide-react';
import { useState } from 'react';
import { t } from '../i18n';
import { setState, useStudio, type ModuleId } from '../store';
import { go } from '../router';
import { IsoCube, type CubeTone } from './IsoCube';
import { Logo } from './Logo';
import { signOutEverywhere } from '../session';
import { pushTheme } from '../bridge';

const MODULES: { id: ModuleId; label: string; tone: CubeTone; icon: typeof House; key: string }[] = [
  { id: 'home', label: 'Home', tone: 'home', icon: House, key: '1' },
  { id: 'api', label: 'API', tone: 'api', icon: Braces, key: '2' },
  { id: 'draw', label: 'Draw', tone: 'draw', icon: Network, key: '3' },
];

/** The studio's own navigation: an ink strip with one block per module. The module in use stands on a
 *  lime plate; everything a module does stays inside the module. */
export function Spine() {
  const route = useStudio((s) => s.route.module);
  const user = useStudio((s) => s.user);
  const theme = useStudio((s) => s.resolvedTheme);
  useStudio((s) => s.lang);
  const [menu, setMenu] = useState(false);
  const initials = (user?.displayName || user?.username || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const toggleTheme = () => { const next = theme === 'ink' ? 'paper' : 'ink'; setState({ theme: next, resolvedTheme: next }); pushTheme(); };
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
  const alt = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌥' : 'Alt';
  return (
    <nav className="spine" aria-label={t('Studio')}>
      <a className="spine-logo" href="#/home" aria-label={t('Iso Studio home')}><Logo size={34} /></a>
      <div className="spine-mods" role="tablist" aria-orientation="vertical">
        {MODULES.map((m) => (
          <button key={m.id} type="button" role="tab" aria-selected={route === m.id} className={'mod' + (route === m.id ? ' on' : '')}
            onClick={() => go(m.id)} title={`${t(m.label)} · Ctrl ${alt} ${m.key}`}>
            <span className="mod-cube"><IsoCube tone={m.tone} icon={m.icon} size={38} /></span>
            <span className="mod-label">{t(m.label)}</span>
          </button>
        ))}
      </div>
      <div className="spine-tools">
        <button type="button" className="tool" onClick={() => setState({ paletteOpen: true })} title={`${t('Search everything')} · ${mod} Shift K`} aria-label={t('Search everything')}><Search size={19} /></button>
        <button type="button" className="tool" onClick={toggleTheme} title={theme === 'ink' ? t('Switch to Paper') : t('Switch to Ink')} aria-label={theme === 'ink' ? t('Switch to Paper') : t('Switch to Ink')}>{theme === 'ink' ? <Sun size={19} /> : <Moon size={19} />}</button>
        <button type="button" className={'tool' + (route === 'settings' ? ' on' : '')} onClick={() => go('settings')} title={t('Settings')} aria-label={t('Settings')}><Settings size={19} /></button>
        <div className="me-wrap">
          <button type="button" className="me" onClick={() => setMenu((v) => !v)} aria-haspopup="menu" aria-expanded={menu} title={user?.displayName}>{initials}</button>
          {menu && (
            <div className="me-menu" role="menu" onMouseLeave={() => setMenu(false)}>
              <div className="me-head"><b>{user?.displayName}</b><span>{user?.username} · {user?.role === 'admin' ? t('Administrator') : t('Member')}</span></div>
              <button role="menuitem" onClick={() => { setMenu(false); go('settings'); }}>{t('Settings')}</button>
              {user?.role === 'admin' && <button role="menuitem" onClick={() => { setMenu(false); go('api', ['admin']); }}>{t('Admin panel')}</button>}
              <button role="menuitem" className="danger" onClick={() => { setMenu(false); void signOutEverywhere(); }}>{t('Sign out')}</button>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
