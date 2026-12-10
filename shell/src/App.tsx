import { useEffect } from 'react';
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
  const mounted = useStudio((s) => s.mounted);
  const palette = useStudio((s) => s.paletteOpen);
  const dialog = useStudio((s) => s.dialog);
  const theme = useStudio((s) => s.resolvedTheme);
  const lang = useStudio((s) => s.lang);

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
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

  if (auth === 'checking') return <div className="boot" role="status" aria-label="Iso Studio"><Logo size={56} /></div>;
  if (auth === 'signedOut') return <SignIn />;
  return (
    <div className="studio">
      <Spine />
      <div className="stage">
        {route === 'home' && <Home />}
        {route === 'settings' && <Settings />}
        {mounted.api && <ModuleFrame app="api" active={route === 'api'} />}
        {mounted.draw && <ModuleFrame app="draw" active={route === 'draw'} />}
      </div>
      {palette && <CommandPalette />}
      {dialog === 'draw-collection' && <DrawCollectionDialog />}
      <Toasts />
    </div>
  );
}
