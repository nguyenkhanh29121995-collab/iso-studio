/* AEW theme loader (V53) — load the heavy 3D/visual themes only when they are used.
 *
 * theme-chibi.js (195 KB), theme-orbit.js (120 KB) and theme-apple.js (27 KB) used to load on every
 * start, and the inactive ones still watched the whole page (a MutationObserver on <body>) and re-ran
 * their clean-up on every DOM change. index.html now declares them as
 *     <script type="aew/lazy" data-theme-script="orbit" src="/theme-orbit.js"></script>
 * (not executed, not downloaded; the build still adds its ?v=<hash>), and this loader injects a theme's
 * script the moment html[data-theme] selects it — at start-up for the saved theme, or when the user picks
 * it. AEWThemes.ensure(name) returns a promise that resolves once that theme is live.
 */
(function () {
  'use strict';
  if (window.AEWThemes) return;
  const sources = {};          // theme id -> versioned URL from the declarations
  const loading = {};          // URL -> promise
  function scan() {
    document.querySelectorAll('script[type="aew/lazy"][data-theme-script]').forEach(s => {
      String(s.getAttribute('data-theme-script')).split(/[ ,]+/).filter(Boolean).forEach(id => { sources[id] = s.getAttribute('src'); });
    });
  }
  function load(url) {
    if (loading[url]) return loading[url];
    loading[url] = new Promise(resolve => {
      const el = document.createElement('script');
      el.src = url; el.async = false; el.dataset.aewTheme = '1';
      el.onload = () => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)));
      el.onerror = () => { console.warn('[AEW] theme script failed to load:', url); resolve(false); };
      document.head.appendChild(el);
    });
    return loading[url];
  }
  function ensure(theme) {
    if (!Object.keys(sources).length) scan();
    const id = theme || document.documentElement.getAttribute('data-theme') || '';
    const url = sources[id];
    return url ? load(url) : Promise.resolve(true);
  }
  window.AEWThemes = { ensure, loaded: () => Object.keys(loading), sources: () => Object.assign({}, sources) };
  scan();
  ensure();                     // the saved theme, as early as possible
  new MutationObserver(() => ensure()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  // the theme picker: start downloading a heavy theme as soon as the pointer is over its option
  document.addEventListener('pointerover', e => {
    const opt = e.target && e.target.closest && e.target.closest('[data-theme-id],[data-theme-option],[data-set-theme]');
    if (!opt) return;
    const id = opt.getAttribute('data-theme-id') || opt.getAttribute('data-theme-option') || opt.getAttribute('data-set-theme');
    if (sources[id]) load(sources[id]);
  }, true);
})();
