/* Iso Studio host mode for the API workspace.
 *
 * Inside the studio shell (/app/?studio=1 in an iframe on the same origin) the shell owns what both modules
 * share — the product name, the theme, the account and navigation — so this page:
 *   • marks <html data-studio> (CSS below hides the brand block and the theme picker, nothing else moves);
 *   • keeps the shell's theme (studio | studio-ink): the saved workspace theme must not win when it loads;
 *   • answers the shell over postMessage (same origin only):
 *       studio:theme {theme}             studio:open-request {id}      studio:open-collection {id}
 *       studio:lang {lang}               en | vi (aew-i18n-vi.js)
 *       studio:maps {collectionIds}      studio:run-collection {reqId, id} → studio:run-started {reqId, runId, requests}
 *       studio:command {id}              new-request | import | engineering | admin | collections | environments |
                                        history | flows | palette
 *       studio:admin {section}           the studio's one admin panel shows users | features | system here, full page,
 *                                        without this panel's tabs and × (the shell's menu picks the section)
 *       studio:admin-close               the studio's admin page moved on: close the panel
 *     and tells it studio:ready / studio:opened / studio:admin-exit (the panel was closed here, Escape) /
 *     studio:navigate {href} (this workspace's own "Admin panel" entries open the studio's admin page instead).
 *     (A sign-out reloads the frame into the server's sign-in page;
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

  // light ⇄ dark in one step: transitions stay off (.aew-theme-swap, below) until the new colours are painted
  var swapFrame = 0;
  function applyTheme() {
    if (root.getAttribute('data-theme') === wanted) return;
    root.classList.add('aew-theme-swap');
    root.setAttribute('data-theme', wanted);
    cancelAnimationFrame(swapFrame);
    swapFrame = requestAnimationFrame(function () { swapFrame = requestAnimationFrame(function () { swapFrame = 0; root.classList.remove('aew-theme-swap'); }); });
  }
  applyTheme();
  // the runtime restores the workspace's saved theme once it loads; in the studio the shell's theme wins
  new MutationObserver(applyTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  var style = document.createElement('style');
  style.id = 'aew-studio-host';
  style.textContent =
    'html.aew-theme-swap,html.aew-theme-swap *,html.aew-theme-swap *::before,html.aew-theme-swap *::after{transition:none!important}' +
    'html[data-studio] .topbar .logo,html[data-studio] .topbar .theme-wrap{display:none!important}' +
    'html[data-studio] .topbar{padding-left:10px}' +
    // phones: the studio's bottom bar already carries the account; keep the bar to what fits on one row
    // (proxy settings and help stay on the desktop layout; the environment picker takes the room they free)
    // the studio's admin page shows the admin panel as the whole frame, its tabs and × replaced by the shell's menu
    'html[data-studio-admin] #aewAdmin{background:var(--bg)!important;backdrop-filter:none!important;align-items:stretch!important;justify-content:stretch!important}' +
    'html[data-studio-admin] #aewAdmin .aa-shell{width:100%!important;height:100%!important;border:0!important;border-radius:0!important;box-shadow:none!important}' +
    'html[data-studio-admin] #aewAdmin .aa-tabs,html[data-studio-admin] #aewAdmin .aa-x{display:none!important}' +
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

  /* ---------------------------------------------------------------- the studio's one admin panel */
  var ADMIN_TABS = { users: 1, features: 1, system: 1 };
  var adminForShell = false, closingForShell = false, openAdminHere = null;
  function setAdminForShell(on) {
    adminForShell = on;
    if (on) root.setAttribute('data-studio-admin', '1'); else root.removeAttribute('data-studio-admin');
  }
  /** where the studio's admin page shows a tab of this panel */
  function shellAdminHref(tab) { return 'studio:admin/' + (tab === 'users' || !tab ? 'users' : 'api-' + (ADMIN_TABS[tab] ? tab : 'features')); }
  /** this workspace's own "Admin panel" entries (account menu, palette, Manage users…) open the studio's admin page */
  function adoptOpenAdmin() {
    var F = window.AEWFeatures;
    if (!F || !F.openAdmin || F.openAdmin.__studio) return;
    openAdminHere = F.openAdmin;
    F.openAdmin = function (opts) { post({ type: 'studio:navigate', href: shellAdminHref(opts && opts.tab) }); return Promise.resolve(); };
    F.openAdmin.__studio = true;
  }
  /** closed here (Escape) while the shell shows it: the shell leaves its admin page */
  function adoptClose() {
    var P = window.AEWFeatureAdmin;
    if (!P || P.close.__studio) return;
    var close = P.close;
    P.close = function () {
      close.apply(this, arguments);
      if (adminForShell && !closingForShell) { setAdminForShell(false); post({ type: 'studio:admin-exit' }); }
    };
    P.close.__studio = true;
  }
  function showAdminForShell(section) {
    adoptOpenAdmin();
    if (!openAdminHere) return;
    setAdminForShell(true);
    Promise.resolve(openAdminHere({ tab: ADMIN_TABS[section] ? section : 'users' })).then(adoptClose, function () { });
  }
  function closeAdminForShell() {
    var was = adminForShell;
    setAdminForShell(false);
    var P = window.AEWFeatureAdmin;
    if (was && P && P.isOpen) { closingForShell = true; try { P.close(); } finally { closingForShell = false; } }
  }
  whenReady(adoptOpenAdmin);

  var COMMANDS = {
    'new-request': function () { return click('#newTab'); },
    import: function () { return click('#importCol'); },
    engineering: function () { return click('#engineeringCenterButton'); },
    admin: function () { post({ type: 'studio:navigate', href: 'studio:admin/users' }); return true; },
    collections: function () { return click('[data-left-panel="collections"]'); },
    environments: function () { return click('[data-left-panel="environments"]'); },
    history: function () { return click('[data-left-panel="history"]'); },
    flows: function () { return click('[data-left-panel="flows"]'); },
    palette: function () { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })); return true; },
  };

  /* The shell hides this frame (Home, the Draw module) without unloading it, and a frame out of sight is still
     "visible" to the browser: polls, observers and 350 ms ticks kept running for nobody. Studio's
     studio:visibility is translated into the standard Page Visibility API here — document.hidden /
     visibilityState read "hidden" and a visibilitychange event fires — so every part that already pauses with
     the browser tab pauses with the shell too, and catches up when the frame is shown again. */
  var hiddenByShell = false;
  (function () {
    var vs = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
    var hd = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
    if (!vs || !vs.get || !hd || !hd.get) return;
    try {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: function () { return hiddenByShell ? 'hidden' : vs.get.call(document); } });
      Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return hiddenByShell || hd.get.call(document); } });
    } catch (_) { }
  })();
  function setShown(visible) {
    var hide = visible === false;
    if (hide === hiddenByShell) return;
    hiddenByShell = hide;
    document.dispatchEvent(new Event('visibilitychange'));
  }

  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || e.source !== window.parent || !e.data || typeof e.data.type !== 'string') return;
    var m = e.data;
    if (m.type === 'studio:visibility') { setShown(m.visible); return; }
    if (m.type === 'studio:theme' && THEMES[m.theme]) { wanted = m.theme; applyTheme(); return; }
    if (m.type === 'studio:lang') { if (window.AEWI18n) window.AEWI18n.set(m.lang); return; }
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
    if (m.type === 'studio:admin') { whenReady(function () { showAdminForShell(String(m.section || 'users')); }); return; }
    if (m.type === 'studio:admin-close') { closeAdminForShell(); return; }
    if (m.type === 'studio:command' && COMMANDS[m.id]) { whenReady(function () { COMMANDS[m.id](); }); }
    if (m.type === 'studio:maps' && Array.isArray(m.collectionIds)) { mapped = m.collectionIds.map(String); syncMapButton(); return; }
    if (m.type === 'studio:run-collection' && m.id) {
      whenReady(function (a) {
        if (!a.studioRun) { post({ type: 'studio:run-started', reqId: m.reqId, error: 'This API workspace cannot run collections for the studio' }); return; }
        a.studioRun(String(m.id)).then(function (r) { post({ type: 'studio:run-started', reqId: m.reqId, runId: r.runId, requests: r.requests }); },
          function (err) { post({ type: 'studio:run-started', reqId: m.reqId, error: String(err && err.message || err) }); });
      });
    }
  });

  /* "Map" beside Docs: the request's collection has a map in the Diagram module → show its table there. */
  var mapped = [];
  function collectionOf(a, id) {
    var found = null;
    (a.state.collections || []).some(function (c) {
      var walk = function (items) { return (items || []).some(function (it) { return it.id === id || (it.items && walk(it.items)); }); };
      if (walk(c.items)) { found = c.id; return true; } return false;
    });
    return found;
  }
  function activeRequest() {
    var a = A(); if (!a || !a.T) return null;
    var tab = a.T(); var id = tab && (tab.savedId || null);
    if (!id) return null;
    var col = collectionOf(a, id);
    return col ? { id: id, collectionId: col } : null;
  }
  function syncMapButton() {
    var docs = document.getElementById('reqDocs'); if (!docs) return;
    var btn = document.getElementById('studioMapBtn');
    if (!btn) {
      btn = docs.cloneNode(false); btn.id = 'studioMapBtn'; btn.removeAttribute('title');
      btn.title = 'Show this request on its API map'; btn.setAttribute('aria-label', 'Show on the API map');
      btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2 21 7v10l-9 5-9-5V7z"/><path d="M12 22V12M21 7l-9 5-9-5"/></svg><span>Map</span>';
      btn.addEventListener('click', function () { var r = activeRequest(); if (r) post({ type: 'studio:show-on-map', collectionId: r.collectionId, requestId: r.id }); });
      docs.parentNode.insertBefore(btn, docs.nextSibling);
    }
    var r = activeRequest();
    btn.hidden = !(r && mapped.indexOf(r.collectionId) >= 0);
  }
  // the active tab changes often and in many ways: a cheap check on clicks and keys keeps the button right
  document.addEventListener('click', function () { setTimeout(syncMapButton, 0); }, true);
  document.addEventListener('keyup', function () { setTimeout(syncMapButton, 0); }, true);
  // …and whenever the tab strip changes (a request opened from the shell, a tab closed by a shortcut)
  whenReady(function () {
    syncMapButton();
    var strip = document.getElementById('tabstrip');
    if (strip && window.MutationObserver) new MutationObserver(function () { syncMapButton(); }).observe(strip, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });

  whenReady(function () { post({ type: 'studio:ready', app: 'api', t0: performance.timeOrigin }); });
})();
