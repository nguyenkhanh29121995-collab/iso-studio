/** The studio's own shortcuts, in the shell and inside the module frames (bridge.captureKeys). */
import { shortcutOf, type Shortcut } from './bridge';
import { go } from './router';
import { getState, setState } from './store';

export function runShortcut(s: Shortcut) {
  if (getState().auth !== 'signedIn') return;
  if (s === 'palette') setState((st) => ({ paletteOpen: !st.paletteOpen }));
  else go(s);
}
export function installShortcuts() {
  addEventListener('keydown', (e) => {
    const s = shortcutOf(e);
    if (!s) return;
    e.preventDefault();
    runShortcut(s);
  }, true);
}
