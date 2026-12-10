/* Iso Studio host mode for the API workspace.
 *
 * Inside the studio shell (/app/?studio=1 in an iframe on the same origin) the shell owns what both modules
 * share — the product name, the theme, the account and navigation — so this page:
 *   • marks <html data-studio> (CSS below hides the brand block and the theme picker, nothing else moves);
 *   • keeps the shell's theme (studio | studio-ink): the saved workspace theme must not win when it loads;
 *   • answers the shell over postMessage (same origin only):
 *       studio:theme {theme}             studio:open-request {id}      studio:open-collection {id}
 *       studio:command {id}              new-request | import | engineering | admin | collections | environments |
                                        history | flows | palette
 *     and tells it studio:ready / studio:opened. (A sign-out reloads the frame into the server's sign-in page;
 *     the shell watches the frame for that.)
 * Outside the studio this file does nothing.
 */
(function () {
  'use strict';
  if (window.AEWStudioBridge) return;
  var params;
  try { params = new URLSearchParams(location.search); } catch (_) { return; }
  var inStudio = params.get('studio') === '1' && window.parent !== window;
  window.AEWStudioBridge = { active: inStudio };
  if (!inStudio) return;

  var root = document.documentElement;
  root.setAttribute('data-studio', '1');
  var THEMES = { studio: 1, 'studio-ink': 1 };
  var wanted = THEMES[params.get('theme')] ? params.get('theme') : 'studio';
  var post = function (m) { try { window.parent.postMessage(m, location.origin); } catch (_) { } };

  function applyTheme() { if (root.getAttribute('data-theme') !== wanted) root.setAttribute('data-theme', wanted); }
  applyTheme();
  // the runtime restores the workspace's saved theme once it loads; in the studio the shell's theme wins
  new MutationObserver(applyTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  var style = document.createElement('style');
  style.id = 'aew-studio-host';
  style.textContent =
    'html[data-studio] .topbar .logo,html[data-studio] .topbar .theme-wrap{display:none!important}' +
    'html[data-studio] .topbar{padding-left:10px}' +
    // phones: the studio's bottom bar already carries the account; keep the bar to what fits on one row
    // (proxy settings and help stay on the desktop layout; the environment picker takes the room they free)
    '@media (max-width:720px){' +
    'html[data-studio] .topbar #modeBadge,html[data-studio] .topbar .acct-wrap,html[data-studio] .topbar #aewHelpBtn,' +
    'html[data-studio] .topbar #setBtn,html[data-studio] .topbar>.spacer{display:none!important}' +
    'html[data-studio] .topbar .envbar{flex:1 1 auto;min-width:0}' +
    'html[data-studio] .topbar #envPicker{flex:1 1 auto!important;min-width:0!important;width:auto!important}' +
    'html[data-studio] .topbar #envButton{width:100%;min-width:0}' +
    'html[data-studio] .topbar #envLabel{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '}';
  (document.head || root).appendChild(style);

  var A = function () { return window.__AEW && window.__AEW.state ? window.__AEW : null; };
  /** the runtime mounts after this script: run when it is there (React shell + runtime ≈ a second) */
  function whenReady(fn, tries) {
    if (A()) return fn(A());
    if ((tries || 0) > 120) return;
    setTimeout(function () { whenReady(fn, (tries || 0) + 1); }, 100);
  }
  function click(sel) { var el = document.querySelector(sel); if (el) { el.click(); return true; } return false; }

  var COMMANDS = {
    'new-request': function () { return click('#newTab'); },
    import: function () { return click('#importCol'); },
    engineering: function () { return click('#engineeringCenterButton'); },
    admin: function () { if (window.AEWFeatures && window.AEWFeatures.openAdmin) { window.AEWFeatures.openAdmin(); return true; } return false; },
    collections: function () { return click('[data-left-panel="collections"]'); },
    environments: function () { return click('[data-left-panel="environments"]'); },
    history: function () { return click('[data-left-panel="history"]'); },
    flows: function () { return click('[data-left-panel="flows"]'); },
    palette: function () { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })); return true; },
  };

  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || e.source !== window.parent || !e.data || typeof e.data.type !== 'string') return;
    var m = e.data;
    if (m.type === 'studio:theme' && THEMES[m.theme]) { wanted = m.theme; applyTheme(); return; }
    if (m.type === 'studio:open-request' && m.id) {
      whenReady(function (a) { var ok = a.openRequest ? a.openRequest(String(m.id)) : false; post({ type: 'studio:opened', kind: 'request', id: m.id, ok: !!ok }); });
      return;
    }
    if (m.type === 'studio:open-collection' && m.id) {
      whenReady(function () {
        var ok = !!(window.AEWCollectionTab && window.AEWCollectionTab.open && (window.AEWCollectionTab.open(String(m.id)), true));
        post({ type: 'studio:opened', kind: 'collection', id: m.id, ok: ok });
      });
      return;
    }
    if (m.type === 'studio:command' && COMMANDS[m.id]) { whenReady(function () { COMMANDS[m.id](); }); }
  });

  whenReady(function () { post({ type: 'studio:ready', app: 'api', t0: performance.timeOrigin }); });
})();
