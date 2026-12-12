import { useEffect, useLayoutEffect } from 'react';
import { adminItem } from './admin';
import { AdminPage } from './components/AdminPage';
import { CommandPalette } from './components/CommandPalette';
import { DrawCollectionDialog } from './components/DrawCollectionDialog';
import { Home } from './components/Home';
import { Logo } from './components/Logo';
import { ModuleFrame } from './components/ModuleFrame';
import { Settings } from './components/Settings';
import { SignIn } from './components/SignIn';
import { Spine } from './components/Spine';
import { Toasts } from './components/Toasts';
import { pushTheme } from './bridge';
import { refreshData } from './session';
import { getState, resolveTheme, setState, useStudio } from './store';

export function App() {
  const auth = useStudio((s) => s.auth);
  const route = useStudio((s) => s.route.module);
  const sub = useStudio((s) => s.route.sub[0]);
  const isAdmin = useStudio((s) => s.user?.role === 'admin');
  const mounted = useStudio((s) => s.mounted);
  const palette = useStudio((s) => s.paletteOpen);
  const dialog = useStudio((s) => s.dialog);
  const theme = useStudio((s) => s.resolvedTheme);
  const lang = useStudio((s) => s.lang);

  // before paint, and in one step: controls that fade their colours would otherwise change a moment after the page
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (root.dataset.theme === theme) return;
    root.classList.add('theme-swap');
    root.dataset.theme = theme;
    let f = requestAnimationFrame(() => { f = requestAnimationFrame(() => root.classList.remove('theme-swap')); });
    return () => { cancelAnimationFrame(f); root.classList.remove('theme-swap'); };
  }, [theme]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  // "Match system" follows the computer while the page is open
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => { if (getState().theme === 'system') { setState({ resolvedTheme: resolveTheme('system') }); pushTheme(); } };
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  // back on Home: what changed in the modules shows up
  useEffect(() => { if (auth === 'signedIn' && route === 'home') void refreshData(); }, [route, auth]);

  // the admin page shows a module's own admin section in that module's frame, beside the studio's menu
  const adminApp = route === 'admin' && isAdmin ? adminItem(sub).app : null;

  if (auth === 'checking') return <div className="boot" role="status" aria-label="Iso Studio"><Logo size={56} /></div>;
  if (auth === 'signedOut') return <SignIn />;
  return (
    <div className="studio">
      <Spine />
      <div className="stage">
        {route === 'home' && <Home />}
        {route === 'settings' && <Settings />}
        {route === 'admin' && <AdminPage />}
        {mounted.api && <ModuleFrame app="api" active={route === 'api' || adminApp === 'api'} admin={adminApp === 'api'} />}
        {mounted.draw && <ModuleFrame app="draw" active={route === 'draw' || adminApp === 'draw'} admin={adminApp === 'draw'} />}
      </div>
      {palette && <CommandPalette />}
      {dialog === 'draw-collection' && <DrawCollectionDialog />}
      <Toasts />
    </div>
  );
}
