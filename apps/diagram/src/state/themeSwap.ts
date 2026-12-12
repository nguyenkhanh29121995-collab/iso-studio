/** Switch light ⇄ dark in one step. Buttons, tabs and cards fade their colours (transition: background-color…),
 *  so without this the page changed piece by piece: the background at once, the controls a moment later.
 *  `.theme-swap` turns transitions off (06-theme.css) until the new colours have been painted. */
let pending = 0;
export function swapTheme(apply: () => void) {
  const root = document.documentElement;
  root.classList.add('theme-swap');
  apply();
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => { pending = requestAnimationFrame(() => { pending = 0; root.classList.remove('theme-swap'); }); });
}
