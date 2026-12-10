/* V110 — admin feature flags in the browser (window.AEWFeatures).
 *
 * The registry (app/services/feature_registry.py, served by GET /api/feature-flags) lists every feature with the
 * selectors of its controls, the views it owns (left/right panels, sections, themes, tabs, commands, shortcuts) and
 * its API routes. For every feature that is off this script:
 *   - hides its controls (one generated stylesheet) and blocks clicks / keys / drags that still reach them;
 *   - blocks its keyboard shortcuts;
 *   - tells the runtime, the Engineering Center and the helpers (onChange / "aew:features" event) so they close
 *     open views, skip commands and refuse to send what is off.
 * Realtime: one tab per browser (Web Locks leader) holds GET /api/feature-flags/watch — the server answers the moment
 * an admin changes something — and passes the new state to the other tabs (BroadcastChannel). The last state is kept
 * in localStorage so a page applies it before its first paint.
 * The server blocks the routes of a feature that is off on its own (403 featureDisabled); this script turns such an
 * answer into a short notice and a refresh.
 */
(function () {
  'use strict';
  if (window.AEWFeatures) return;

  var CACHE_KEY = 'aew-ff-v1';
  var API = '/api/feature-flags';
  var WAIT_MS = 25000;
  var listeners = new Set();
  var registry = null, byKey = new Map(), children = new Map();
  var state = { version: '', off: [], disabled: [], adminBypass: false, bypass: false };
  var off = new Set();
  var offSelector = '', perKeySelector = [], shortcuts = new Map(), dragSel = '', dropSel = '';
  var validCache = new Map();
  var live = { connected: false, leader: false, lastOk: 0 };
  var channel = null;
  try { channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('aew-ff') : null; } catch (_) { channel = null; }

  /* ------------------------------------------------------------------ views -> selectors */
  function q(v) { return String(v).replace(/["\\]/g, '\\$&'); }
  var VIEW_SEL = {
    left: function (v) { return ['.left-rail [data-left-panel="' + q(v) + '"]', 'label:has(> [data-ws-toggle="' + q(v) + '"])', '[data-ws-toggle="' + q(v) + '"]']; },
    right: function (v) { return ['.right-rail [data-right-panel="' + q(v) + '"]']; },
    rt: function (v) { return ['#reqTabs .subtab[data-rt="' + q(v) + '"]']; },
    st: function (v) { return ['#resTabs .subtab[data-st="' + q(v) + '"]']; },
    view: function (v) { return ['#resPanel [data-view="' + q(v) + '"]']; },
    tool: function (v) { return ['.subtab[data-tool="' + q(v) + '"]']; },
    wss: function (v) { return ['[data-ws-settings-tab="' + q(v) + '"]']; },
    theme: function (v) { return ['[data-theme-pick="' + q(v) + '"]']; },
    foot: function (v) { return ['.foot-tabs [data-foot="' + q(v) + '"]']; },
    ct: function (v) { return ['[data-ct-tab="' + q(v) + '"]']; },
    cfg: function (v) { return ['[data-cfg-tab="' + q(v) + '"]']; },
    script: function (v) { return ['.subtab[data-script="' + q(v) + '"]']; },
    khome: function (v) { return ['[data-khome-view="' + q(v) + '"]']; },
    eng: function (v) { return ['[data-eng-feature="' + q(v) + '"]']; },
    auth: function (v) { return ['#authType option[value="' + q(v) + '"]', '.cselect-menu[data-for="authType"] .cselect-opt[data-value="' + q(v) + '"]']; },
    rawlang: function (v) { return ['#rawLang option[value="' + q(v) + '"]', '.cselect-menu[data-for="rawLang"] .cselect-opt[data-value="' + q(v) + '"]']; },
    bmode: function (v) { return ['label:has(> input[name="bmode"][value="' + q(v) + '"])', 'input[name="bmode"][value="' + q(v) + '"]']; }
  };
  function validSelector(sel) {
    if (validCache.has(sel)) return validCache.get(sel);
    var ok = true;
    try { document.createDocumentFragment().querySelector(sel); } catch (_) { ok = false; }
    validCache.set(sel, ok);
    return ok;
  }
  function selectorsOf(f) {
    var out = (f.ui || []).slice();
    (f.views || []).forEach(function (v) {
      var i = v.indexOf(':'), kind = v.slice(0, i), val = v.slice(i + 1);
      if (VIEW_SEL[kind]) out.push.apply(out, VIEW_SEL[kind](val));
    });
    return out.filter(validSelector);
  }
  function normCombo(spec) {
    var parts = String(spec).split('+'), key = parts.pop(), mods = {};
    parts.forEach(function (m) { mods[m.toLowerCase()] = true; });
    if (key.length === 1) key = key.toUpperCase();
    var out = [];
    if (mods.ctrl || mods.meta || mods.cmd) out.push('Ctrl');
    if (mods.alt) out.push('Alt');
    if (mods.shift) out.push('Shift');
    out.push(key);
    return out.join('+');
  }
  function comboOf(e) {
    var k = e.key || '';
    if (/^Digit\d$/.test(e.code || '')) k = e.code.slice(5);
    else if (/^Key[A-Z]$/.test(e.code || '')) k = e.code.slice(3);
    else if (e.code === 'Slash') k = '/';
    else if (k.length === 1) k = k.toUpperCase();
    var out = [];
    if (e.ctrlKey || e.metaKey) out.push('Ctrl');
    if (e.altKey) out.push('Alt');
    if (e.shiftKey) out.push('Shift');
    out.push(k);
    return out.join('+');
  }

  /* ------------------------------------------------------------------ registry & state */
  function setRegistry(reg) {
    if (!reg || !Array.isArray(reg.features)) return;
    registry = reg; byKey = new Map(); children = new Map();
    reg.features.forEach(function (f) {
      byKey.set(f.key, f);
      var i = f.key.lastIndexOf('.');
      if (i > 0) {
        var p = f.key.slice(0, i);
        if (!children.has(p)) children.set(p, []);
        children.get(p).push(f.key);
      }
    });
  }
  function rebuild() {
    var css = [], all = [], drag = [], drop = [];
    perKeySelector = []; shortcuts = new Map();
    off.forEach(function (key) {
      var f = byKey.get(key); if (!f) return;
      var sels = selectorsOf(f);
      if (sels.length) { perKeySelector.push([key, sels.join(',')]); all.push.apply(all, sels); }
      sels.forEach(function (s) { css.push(s + '{display:none!important}'); });
      (f.views || []).forEach(function (v) {
        if (v.indexOf('key:') === 0) {
          var spec = v.slice(4), at = spec.indexOf('@'), scope = at > 0 ? spec.slice(at + 1) : '';
          var combo = normCombo(at > 0 ? spec.slice(0, at) : spec);
          if (!shortcuts.has(combo)) shortcuts.set(combo, []);
          shortcuts.get(combo).push({ key: key, scope: scope && validSelector(scope) ? scope : '' });
        } else if (v.indexOf('drag:') === 0 && validSelector(v.slice(5))) drag.push(v.slice(5));
        else if (v.indexOf('drop:') === 0 && validSelector(v.slice(5))) drop.push(v.slice(5));
      });
    });
    // the most specific feature first: the notice names "OAuth 2.0", not "Request builder"
    perKeySelector.sort(function (a, b) { return b[0].split('.').length - a[0].split('.').length; });
    offSelector = all.join(',');
    dragSel = drag.join(','); dropSel = drop.join(',');
    if (!document.getElementById('aew-ff-base')) {
      var base = document.createElement('style'); base.id = 'aew-ff-base';
      base.textContent = '.ff-off-pane{height:100%;min-height:260px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;padding:40px 24px;color:var(--fg2)}'
        + '.ff-off-pane h3{margin:0;font-size:17px;color:var(--fg)}.ff-off-pane p{margin:0;max-width:440px;line-height:1.55;font-size:13px;color:var(--fg3)}'
        + '.ff-off-icon{font-size:34px;line-height:1;opacity:.85}.ff-off-hint{color:var(--warn,#e5a50a)!important;margin:6px 0}';
      (document.head || document.documentElement).appendChild(base);
    }
    var el = document.getElementById('aew-ff-css');
    if (!el) {
      el = document.createElement('style'); el.id = 'aew-ff-css';
      (document.head || document.documentElement).appendChild(el);
    }
    el.textContent = css.join('\n');
    document.documentElement.setAttribute('data-ff-off', Array.from(off).join(' '));
  }
  function applyState(next, source) {
    if (!next || typeof next !== 'object') return false;
    // a late message from another tab or an old cache never replaces a newer state
    if ((source === 'channel' || source === 'cache') && state.version && Number(next.version) < Number(state.version)) return false;
    var changed = String(next.version) !== String(state.version) || !!next.bypass !== !!state.bypass
      || (next.off || []).join() !== (state.off || []).join();
    var sysChanged = JSON.stringify(stripTime(next.system)) !== JSON.stringify(stripTime(state.system));
    state = {
      version: String(next.version || ''), off: (next.off || []).slice().sort(), disabled: (next.disabled || []).slice(),
      adminBypass: !!next.adminBypass, bypass: !!next.bypass, updatedAt: next.updatedAt || null,
      updatedBy: next.updatedBy || null, role: next.role || state.role || null, registryHash: next.registryHash || '',
      system: next.system || state.system || null
    };
    off = new Set(state.off);
    if (next.system && next.system.serverTime && source !== 'cache') serverOffset = next.system.serverTime * 1000 - Date.now();
    renderSystem();
    if (sysChanged && !changed) {                     // system-only change: tell the runtime / admin panel too
      saveCache();
      listeners.forEach(function (fn) { try { fn(api, source); } catch (e) { console.error('[features]', e); } });
      try { window.dispatchEvent(new CustomEvent('aew:features', { detail: { source: source, off: state.off, system: true } })); } catch (_) { }
    }
    // a first load of the registry matters only if something is off (nothing to hide otherwise)
    if (!changed && !(source === 'force' && off.size)) { if (source === 'force') { rebuild(); saveCache(); } return false; }
    rebuild();
    saveCache();
    if (source !== 'channel' && source !== 'cache' && channel) { try { channel.postMessage({ type: 'state', state: state }); } catch (_) { } }
    listeners.forEach(function (fn) { try { fn(api, source); } catch (e) { console.error('[features]', e); } });
    try { window.dispatchEvent(new CustomEvent('aew:features', { detail: { source: source, off: state.off } })); } catch (_) { }
    return true;
  }
  function saveCache() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ registry: registry, state: state })); } catch (_) { }
  }
  function loadCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && c.registry) { setRegistry(c.registry); applyState(c.state, 'cache'); }
    } catch (_) { }
  }

  /* ------------------------------------------------------------------ queries */
  function isOn(key) {
    if (!key || !off.size) return true;
    return !off.has(key);
  }
  var viewOwners = null;
  function ownersOfView(view) {
    if (!viewOwners) {
      viewOwners = new Map();
      byKey.forEach(function (f) {
        (f.views || []).forEach(function (v) {
          if (!viewOwners.has(v)) viewOwners.set(v, []);
          viewOwners.get(v).push(f.key);
        });
      });
    }
    return viewOwners.get(view) || [];
  }
  function viewOn(view) {
    if (!off.size) return true;
    var owners = ownersOfView(view);
    for (var i = 0; i < owners.length; i++) if (off.has(owners[i])) return false;
    return true;
  }
  function featureOfView(view) {
    var owners = ownersOfView(view);
    for (var i = 0; i < owners.length; i++) if (off.has(owners[i])) return owners[i];
    return null;
  }
  /** The switched-off feature a dialog belongs to (registry views "modal:<title prefix>"), or null. */
  function modalOff(modalKey) {
    if (!off.size || !modalKey) return null;
    var title = String(modalKey).replace(/^(wide|normal):/, '').replace(/^[^A-Za-z0-9"]+/, '');
    var hit = null;
    off.forEach(function (key) {
      var f = byKey.get(key);
      (f && f.views || []).forEach(function (v) {
        if (!hit && v.indexOf('modal:') === 0 && title.indexOf(v.slice(6)) === 0) hit = key;
      });
    });
    return hit;
  }
  function label(key) { var f = byKey.get(key); return f ? f.label : key; }
  function offMessage(key) { return '\u201c' + label(key) + '\u201d has been turned off by an administrator.'; }
  function keyForElement(el) {
    for (var i = 0; i < perKeySelector.length; i++) {
      try { if (el.closest(perKeySelector[i][1])) return perKeySelector[i][0]; } catch (_) { }
    }
    return null;
  }
  /** Why this request cannot be sent right now ('' when it can). */
  function blockSend(req) {
    if (!off.size) return '';
    if (!isOn('request.send')) return offMessage('request.send');
    req = req || {};
    var auth = req.auth && req.auth.type;
    if (auth && auth !== 'none' && !viewOn('auth:' + auth)) return offMessage(featureOfView('auth:' + auth)) + ' Choose another auth type.';
    var b = req.body || {};
    if (b.mode && b.mode !== 'none' && !viewOn('bmode:' + b.mode)) return offMessage(featureOfView('bmode:' + b.mode)) + ' Choose another body type.';
    if (b.mode === 'raw' && b.soap && !viewOn('rawlang:soap')) return offMessage(featureOfView('rawlang:soap'));
    return '';
  }

  /* ------------------------------------------------------------------ notices */
  var lastNotice = { text: '', at: 0 };
  function notice(text) {
    var now = Date.now();
    if (text === lastNotice.text && now - lastNotice.at < 1500) return;
    lastNotice = { text: text, at: now };
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = text;
    t.style.borderLeftColor = 'var(--warn, #e5a50a)';
    t.classList.add('show');
    clearTimeout(window._tt);
    window._tt = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }
  function guardKey(key, quiet) {
    if (isOn(key)) return true;
    if (!quiet) notice(offMessage(key));
    return false;
  }

  /* ------------------------------------------------------------------ event guards */
  var LOUD = { click: 1, dblclick: 1, contextmenu: 1, submit: 1, drop: 1, paste: 1 };
  function guard(e) {
    if (!offSelector) return;
    var t = e.target;
    if (!t || t.nodeType !== 1) t = t && t.parentElement;
    if (!t || !t.closest) return;
    var hit = null;
    try { hit = t.closest(offSelector); } catch (_) { hit = null; }
    if (!hit) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (LOUD[e.type]) { var k = keyForElement(hit); if (k) notice(offMessage(k)); }
  }
  function keyGuard(e) {
    if (shortcuts.size) {
      var combo = comboOf(e), list = shortcuts.get(combo);
      var t = e.target && e.target.closest ? e.target : document.body;
      for (var i = 0; list && i < list.length; i++) {
        var s = list[i];
        if (s.scope && !(t.closest && t.closest(s.scope))) continue;
        if (combo !== 'Ctrl+F') e.preventDefault();       // Ctrl+F falls back to the browser's own find
        e.stopImmediatePropagation();
        if (!e.repeat) notice(offMessage(s.key));
        return;
      }
    }
    guard(e);
  }
  function dragGuard(e) {
    var sel = e.type === 'dragstart' ? dragSel : dropSel;
    if (!sel) return guard(e);
    var t = e.target && e.target.closest ? e.target : null;
    if (t && t.closest(sel)) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.type === 'drop') notice(offMessage(keyForDrop(t) || 'collections.import'));
      return;
    }
    guard(e);
  }
  function keyForDrop(t) {
    var found = null;
    off.forEach(function (key) {
      var f = byKey.get(key);
      (f && f.views || []).forEach(function (v) {
        if (!found && (v.indexOf('drop:') === 0 || v.indexOf('drag:') === 0)) { try { if (t.closest(v.slice(5))) found = key; } catch (_) { } }
      });
    });
    return found;
  }
  ['click', 'dblclick', 'auxclick', 'contextmenu', 'mousedown', 'pointerdown', 'mouseup', 'pointerup', 'submit',
    'input', 'change', 'paste', 'focusin'].forEach(function (type) {
    window.addEventListener(type, function (e) { if (type === 'focusin') { if (offSelector) blurIfOff(e); return; } guard(e); }, true);
  });
  window.addEventListener('keydown', keyGuard, true);
  window.addEventListener('dragstart', dragGuard, true);
  window.addEventListener('dragover', dragGuard, true);
  window.addEventListener('drop', dragGuard, true);
  function blurIfOff(e) {
    var t = e.target;
    if (t && t.closest && t.blur) { try { if (t.closest(offSelector)) t.blur(); } catch (_) { } }
  }

  /* ------------------------------------------------------------------ server round trips */
  function getJSON(url) {
    return fetch(url, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) {
      if (r.status === 401) { var err = new Error('signed out'); err.status = 401; throw err; }
      if (!r.ok) { var e2 = new Error('HTTP ' + r.status); e2.status = r.status; throw e2; }
      return r.json();
    });
  }
  function refresh() {
    var have = registry ? registry.hash : '';
    return getJSON(API + '?have=' + encodeURIComponent(have) + (registry ? '' : '&registry=1')).then(function (d) {
      if (d.registry) { setRegistry(d.registry); viewOwners = null; applyState(d, 'force'); }
      else applyState(d, 'server');
      live.lastOk = Date.now();
      if (!live.connected) { live.connected = true; emitLive(); }
      return api;
    });
  }

  var refreshTimer = 0, refreshAt = 0;
  function refreshSoon() {
    if (refreshTimer) return;
    var wait = Math.max(0, 2000 - (Date.now() - refreshAt));
    refreshTimer = setTimeout(function () { refreshTimer = 0; refreshAt = Date.now(); refresh().catch(function () { }); }, wait);
  }

  var watching = false;
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  var wsSeen = null, waitedLong = 0;
  async function watchLoop(stillLeader) {
    var backoff = 1000;
    live.leader = true;
    for (;;) {
      if (stillLeader && !stillLeader()) { live.leader = false; return; }
      try {
        // V113: the user's workspace revision rides along — another window's / device's save ends the wait.
        // w = the last revision this loop heard (the page's own at first), so the wait never spins.
        var aew = window.__AEW, pageRev = aew && aew.rev ? aew.rev() : null;
        if (typeof wsSeen !== 'number') waitedLong++;   // pages without a workspace (sign-in…) settle on long waits
        if (wsSeen == null && typeof pageRev === 'number') wsSeen = pageRev;
        // (until the page knows its revision, short waits — so the first wake-up is not a whole cycle away)
        var d = await getJSON(API + '/watch?v=' + encodeURIComponent(state.version) + '&wait=' + (typeof wsSeen === 'number' || waitedLong > 8 ? WAIT_MS : 1500) + (typeof wsSeen === 'number' ? '&w=' + wsSeen : ''));
        live.connected = true; live.lastOk = Date.now(); backoff = 1000;
        if (typeof d.wsRev === 'number' && d.wsRev !== wsSeen) {
          // only once the page can take it — "heard" before the page runtime was ready would be lost
          var now = window.__AEW;
          if (now && now.noteServerRev && now.rev && now.rev() !== null) {
            wsSeen = d.wsRev;
            try { now.noteServerRev(d.wsRev); } catch (_) { }
          }
        }
        if (d.registryHash && registry && d.registryHash !== registry.hash) { await refresh(); continue; }
        applyState(d, 'server');
        if (channel) { try { channel.postMessage({ type: 'alive', version: state.version }); } catch (_) { } }
        emitLive();
      } catch (e) {
        live.connected = false; emitLive();
        if (e && e.status === 401 && signedOut()) return;
        await sleep(e && e.status === 401 ? 30000 : backoff);
        backoff = Math.min(10000, backoff * 2);
      }
    }
  }
  function startWatch() {
    if (watching) return;
    watching = true;
    // followers: a safety net in case the leader went quiet (frozen tab…) — plus a refresh whenever a tab becomes visible
    setInterval(function () { if (!live.leader && Date.now() - live.lastOk > 60000) refresh().catch(function () { }); }, 30000);
    if (navigator.locks && navigator.locks.request) {
      // one held request per browser: the tab holding the lock watches, the others hear it on the channel
      navigator.locks.request('aew-ff-watch', function () { return watchLoop(); }).catch(function () { watchLoop(); });
    } else if (channel) {
      // no Web Locks (plain http on a LAN address is not a secure context): elect the watcher through localStorage
      // heartbeats, so several tabs never hold several long requests (browsers allow only 6 per server)
      var me = Math.random().toString(36).slice(2), LKEY = 'aew-ff-leader';
      var mine = function () {
        try { var cur = JSON.parse(localStorage.getItem(LKEY) || 'null'); return !!cur && cur.id === me; } catch (_) { return true; }
      };
      var tick = function () {
        var now = Date.now(), cur = null;
        try { cur = JSON.parse(localStorage.getItem(LKEY) || 'null'); } catch (_) { cur = null; }
        if (!cur || cur.id === me || now - cur.ts > 12000) {
          try { localStorage.setItem(LKEY, JSON.stringify({ id: me, ts: now })); } catch (_) { }
          if (!live.leader) watchLoop(mine);
        }
      };
      tick(); setInterval(tick, 4000);
      window.addEventListener('pagehide', function () { if (mine()) { try { localStorage.removeItem(LKEY); } catch (_) { } } });
    } else {
      watchLoop();
    }
  }
  if (channel) channel.onmessage = function (m) {
    var d = m && m.data;
    if (d && d.type === 'state' && d.state) { live.lastOk = Date.now(); live.connected = true; applyState(d.state, 'channel'); emitLive(); }
    else if (d && d.type === 'alive') {
      live.lastOk = Date.now(); live.connected = true; emitLive();
      if (String(d.version) !== String(state.version)) refreshSoon();
    }
  };
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && Date.now() - live.lastOk > 5000) refresh().catch(function () { });
  });
  var liveListeners = new Set();
  function emitLive() { liveListeners.forEach(function (fn) { try { fn(live); } catch (_) { } }); }

  /* 403 featureDisabled from the server → short notice + refresh (the page was behind) */
  var nativeFetch = window.fetch;
  if (typeof nativeFetch === 'function' && !nativeFetch.__aewFeatures) {
    var wrapped = function (input, init) {
      return nativeFetch.apply(this, arguments).then(function (res) {
        if (res && (res.status === 403 || res.status === 423 || res.status === 503)) {
          res.clone().json().then(function (d) { onRefusal(res.status, d); }).catch(function () { });
        }
        return res;
      });
    };
    Object.keys(nativeFetch).forEach(function (k) { wrapped[k] = nativeFetch[k]; });
    wrapped.__aewFeatures = true;
    window.fetch = wrapped;
  }
  var xhrOpen = XMLHttpRequest.prototype.open;
  if (!xhrOpen.__aewFeatures) {
    XMLHttpRequest.prototype.open = function () {
      this.addEventListener('load', function () {
        if (this.status !== 403 && this.status !== 423 && this.status !== 503) return;
        try { onRefusal(this.status, JSON.parse(this.responseText || '{}')); } catch (_) { }
      });
      return xhrOpen.apply(this, arguments);
    };
    XMLHttpRequest.prototype.open.__aewFeatures = true;
  }

  /* ------------------------------------------------------------------ admin panel (lazy) */
  var adminLoading = null;
  function openAdmin(opts) {
    if (window.AEWFeatureAdmin) { window.AEWFeatureAdmin.open(opts); return Promise.resolve(); }
    if (!adminLoading) {
      adminLoading = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = '/feature-admin.js';                    // revalidated (ETag), so an update is never stuck in a cache
        s.onload = resolve; s.onerror = function () { adminLoading = null; reject(new Error('admin panel did not load')); };
        document.head.appendChild(s);
      });
    }
    return adminLoading.then(function () { window.AEWFeatureAdmin.open(opts); });
  }


  /* ================================================================== V111: system controls
     Maintenance screen (regular users), scheduled-maintenance notice, announcement, read-only and admin banners,
     forced theme. The server enforces all of it; this only shows it, at the right moment (local timers for a
     scheduled window, corrected by the server clock). */
  var serverOffset = 0, sysTimer = 0, tickTimer = 0, maintWasBlocking = false, ownTheme = null, forcing = '';
  function stripTime(sys) { if (!sys) return null; var c = {}; for (var k in sys) if (k !== 'serverTime') c[k] = sys[k]; return c; }
  function nowMs() { return Date.now() + serverOffset; }
  function onRefusal(status, d) {
    if (!d) return;
    if (status === 403 && d.featureDisabled) { refreshSoon(); return; }
    if (status === 423 && d.readOnly) { refreshSoon(); return; }
    if (status === 503 && d.maintenance) refreshSoon();
  }
  var reloads = 0;
  function signedOut() {
    // at most one automatic reload per 20 s, so a broken session can never loop
    var last = 0; try { last = Number(sessionStorage.getItem('aew-ff-reload') || 0); } catch (_) { }
    if (Date.now() - last < 20000 || reloads++) return false;
    try { sessionStorage.setItem('aew-ff-reload', String(Date.now())); } catch (_) { }
    location.reload();
    return true;
  }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function when(ms) {
    var d = new Date(ms), today = new Date(nowMs());
    var t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === today.toDateString() ? t : d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' + t;
  }
  function inText(ms) {
    var m = Math.max(0, Math.round((ms - nowMs()) / 60000));
    if (m < 1) return 'in less than a minute';
    if (m < 60) return 'in ' + m + ' min';
    var h = Math.floor(m / 60); return 'in ' + h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
  }
  function parseTs(v) { if (!v) return null; var t = Date.parse(v); return isNaN(t) ? null : t; }
  function maintenanceNow(m) {
    var st = parseTs(m.startAt), en = parseTs(m.endAt), now = nowMs();
    var active = !!m.enabled && (st === null || now >= st) && (en === null || now < en);
    var upcoming = !!m.enabled && st !== null && now < st;
    var notice = upcoming && now >= st - (Number(m.noticeMinutes) || 0) * 60000;
    return { active: active, upcoming: upcoming, notice: notice, st: st, en: en };
  }
  function ensureStyles() {
    if (document.getElementById('aew-sys-css')) return;
    var st = document.createElement('style'); st.id = 'aew-sys-css';
    st.textContent = [
      'html body.aew-sysbar{display:flex;flex-direction:column}',
      'html body.aew-sysbar>#root{flex:1 1 auto;min-height:0;height:auto!important}',
      '#aewSysBar{flex:none;display:flex;flex-direction:column;z-index:30;position:relative;font:500 12.5px/1.35 var(--sans,system-ui)}',
      '#aewSysBar .sb{display:flex;align-items:center;gap:10px;padding:7px 14px;border-bottom:1px solid rgba(0,0,0,.12);color:#fff}',
      '#aewSysBar .sb b{font-weight:700}#aewSysBar .sb .grow{flex:1;min-width:0}',
      '#aewSysBar .sb button{font:inherit;color:inherit;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.35);border-radius:6px;padding:3px 10px;cursor:pointer}',
      '#aewSysBar .sb button:hover{background:rgba(255,255,255,.28)}',
      '#aewSysBar .sb-info{background:#2f6fde}#aewSysBar .sb-warning{background:#b7600b}#aewSysBar .sb-critical{background:#c42b3c}',
      '#aewSysBar .sb-maint{background:#6d3fd6}#aewSysBar .sb-ro{background:#4b5563}',
      '#aewMaint{position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;padding:24px;',
      'background:radial-gradient(1200px 600px at 50% -10%,rgba(109,63,214,.28),transparent),rgba(10,12,20,.92);color:#f4f4f8;font-family:var(--sans,system-ui);text-align:center}',
      '#aewMaint .mx{max-width:520px}#aewMaint h1{font-size:26px;margin:18px 0 8px;font-weight:700;letter-spacing:-.01em}',
      '#aewMaint p{margin:6px 0;color:#c9c9d6;line-height:1.55;font-size:14px}#aewMaint .msg{color:#fff;font-size:15px;white-space:pre-wrap}',
      '#aewMaint .eta{display:inline-block;margin-top:14px;padding:6px 14px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);font-size:13px}',
      '#aewMaint .fine{margin-top:22px;font-size:12px;color:#9a9ab0}#aewMaint .fine a{color:#c9b8ff;cursor:pointer}',
      '#aewMaint svg{display:block;width:132px;height:auto;margin:0 auto}',
      'html[data-ff-forced-theme] .theme-wrap{display:none!important}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }
  function bar() {
    var el = document.getElementById('aewSysBar');
    if (!el && document.body) {
      el = document.createElement('div'); el.id = 'aewSysBar'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'System notices');
      document.body.insertBefore(el, document.body.firstChild);
      el.addEventListener('click', function (e) {
        var x = e.target.closest('[data-sb-dismiss]');
        if (x) { try { localStorage.setItem('aew-ann-dismissed', x.getAttribute('data-sb-dismiss')); } catch (_) { } renderSystem(); return; }
        if (e.target.closest('[data-sb-admin]')) openAdmin({ tab: 'system' });
      });
    }
    return el;
  }
  var MAINT_ART = '<svg viewBox="0 0 132 96" aria-hidden="true"><g fill="none" stroke-linejoin="round">'
    + '<path d="M66 10 104 32 66 54 28 32Z" fill="#8b6cf0"/><path d="M28 32 66 54v30L28 62Z" fill="#5a3fc0"/><path d="M104 32 66 54v30l38-22Z" fill="#7354dd"/>'
    + '<path d="M58 20h16l-3 14h-10Z" fill="#ffd166"/><path d="M54 34h24" stroke="#ffd166" stroke-width="4" stroke-linecap="round"/>'
    + '<path d="M86 64l14-8M90 72l14-8" stroke="#c9b8ff" stroke-width="3" stroke-linecap="round"/></g></svg>';
  function renderMaintenance(sys, m) {
    var el = document.getElementById('aewMaint');
    var blocking = !!(sys && sys.maintenance && m.active && !sys.isAdmin);
    if (!blocking) {
      if (el) el.remove();
      if (maintWasBlocking) { maintWasBlocking = false; setTimeout(function () { location.reload(); }, 800); }   // back: a fresh page
      return;
    }
    if (!maintWasBlocking) {
      maintWasBlocking = true;
      try { if (window.__AEW && window.__AEW.saveNow) window.__AEW.saveNow(); } catch (_) { }   // flush unsaved work (grace period)
    }
    if (!el && document.body) {
      el = document.createElement('div'); el.id = 'aewMaint'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-live', 'assertive');
      document.body.appendChild(el);
      el.addEventListener('click', function (e) {
        if (e.target.closest('[data-maint-signout]')) {
          fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', credentials: 'same-origin' })
            .finally(function () { location.reload(); });
        }
      });
    }
    if (!el) return;
    var msg = (sys.maintenance.message || '').trim();
    el.innerHTML = '<div class="mx">' + MAINT_ART + '<h1>We’ll be right back</h1>'
      + '<p class="msg">' + esc(msg || 'The workspace is getting some maintenance.') + '</p>'
      + (m.en ? '<span class="eta">Expected back ' + esc(when(m.en)) + ' (' + esc(inText(m.en)) + ')</span>' : '')
      + '<p class="fine">This page comes back by itself when maintenance is over — your saved work is safe.<br><a data-maint-signout>Sign out</a></p></div>';
  }
  function renderBanners(sys, m) {
    var el = bar(); if (!el) return;
    var html = [];
    if (sys) {
      var a = sys.announcement || {};
      var dismissed = ''; try { dismissed = localStorage.getItem('aew-ann-dismissed') || ''; } catch (_) { }
      if (a.enabled && a.text && String(a.id) !== dismissed)
        html.push('<div class="sb sb-' + esc(a.level || 'info') + '" role="status"><span class="grow">' + esc(a.text) + '</span>'
          + '<button type="button" data-sb-dismiss="' + esc(a.id) + '" aria-label="Dismiss announcement">Dismiss</button></div>');
      if (m.notice)
        html.push('<div class="sb sb-warning" role="status"><span class="grow"><b>Scheduled maintenance</b> at ' + esc(when(m.st)) + ' (' + esc(inText(m.st)) + ')'
          + (sys.maintenance.message ? ' — ' + esc(sys.maintenance.message) : '') + '</span></div>');
      if (sys.isAdmin && m.active)
        html.push('<div class="sb sb-maint" role="status"><span class="grow"><b>Maintenance mode is on.</b> Regular users see the maintenance page'
          + (m.en ? ' until ' + esc(when(m.en)) : '') + '.</span><button type="button" data-sb-admin>Admin panel</button></div>');
      if (sys.readOnlyMe)
        html.push('<div class="sb sb-ro" role="status"><span class="grow"><b>Read-only mode.</b> You can browse and send requests, but changes are not saved right now.</span></div>');
      else if (sys.isAdmin && sys.readOnly)
        html.push('<div class="sb sb-ro" role="status"><span class="grow"><b>Read-only mode is on</b> for regular users.</span><button type="button" data-sb-admin>Admin panel</button></div>');
    }
    var next = html.join('');
    if (el.__html !== next) { el.innerHTML = next; el.__html = next; }
    document.body.classList.toggle('aew-sysbar', !!next);
  }
  function applyForcedTheme(sys) {
    var want = (sys && sys.forceTheme) || '';
    var root = document.documentElement;
    if (want) {
      if (!forcing) {
        ownTheme = root.getAttribute('data-theme') || 'dark';
        try { localStorage.setItem('aew-own-theme', ownTheme); } catch (_) { }
      }
      forcing = want;
      root.setAttribute('data-ff-forced-theme', want);
      if (root.getAttribute('data-theme') !== want) root.setAttribute('data-theme', want);
    } else if (forcing) {
      forcing = '';
      root.removeAttribute('data-ff-forced-theme');
      var back = ownTheme; if (!back) { try { back = localStorage.getItem('aew-own-theme'); } catch (_) { } }
      if (back && root.getAttribute('data-theme') !== back) root.setAttribute('data-theme', back);
      ownTheme = null;
    }
  }
  // while a theme is forced, any other theme set on the page is the user's own choice (kept for later)
  new MutationObserver(function () {
    var root = document.documentElement, t = root.getAttribute('data-theme');
    if (forcing && t !== forcing) { ownTheme = t; try { localStorage.setItem('aew-own-theme', t); } catch (_) { } root.setAttribute('data-theme', forcing); }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  function renderSystem() {
    var sys = state.system;
    if (!document.body) { document.addEventListener('DOMContentLoaded', renderSystem, { once: true }); return; }
    ensureStyles();
    var m = sys && sys.maintenance ? maintenanceNow(sys.maintenance) : { active: false, upcoming: false, notice: false };
    applyForcedTheme(sys);
    renderMaintenance(sys, m);
    renderBanners(sys, m);
    // the next moment something changes on its own: notice window, start, end (and countdown text)
    clearTimeout(sysTimer); clearInterval(tickTimer);
    if (sys && sys.maintenance && sys.maintenance.enabled) {
      var now = nowMs(), points = [];
      if (m.st) { points.push(m.st - (Number(sys.maintenance.noticeMinutes) || 0) * 60000, m.st); }
      if (m.en) points.push(m.en);
      var next = points.filter(function (t) { return t > now; }).sort(function (a, b) { return a - b; })[0];
      if (next) sysTimer = setTimeout(renderSystem, Math.min(2147483000, next - now + 250));
      if (m.notice || (m.active && m.en)) tickTimer = setInterval(function () { renderBanners(state.system, maintenanceNow(state.system.maintenance));
        if (document.getElementById('aewMaint')) renderMaintenance(state.system, maintenanceNow(state.system.maintenance)); }, 30000);
    }
  }

  var api = {
    get state() { return state; },
    get registry() { return registry; },
    get live() { return live; },
    isOn: isOn, on: isOn, viewOn: viewOn, featureOfView: featureOfView, label: label, offMessage: offMessage, modalOff: modalOff,
    guard: guardKey, notice: notice, blockSend: blockSend,
    tabAllowed: function (kind) { return viewOn('tab:' + (kind || 'request')); },
    commandAllowed: function (id) { return viewOn('cmd:' + id); },
    engAllowed: function (id) { return isOn('eng') && viewOn('eng:' + id); },
    children: function (key) { return children.get(key) || []; },
    selectorsOf: function (key) { var f = byKey.get(key); return f ? selectorsOf(f) : []; },
    onChange: function (fn) { listeners.add(fn); return function () { listeners.delete(fn); }; },
    onLive: function (fn) { liveListeners.add(fn); return function () { liveListeners.delete(fn); }; },
    apply: function (snap) { if (snap && snap.registry && snap.registry.features) { setRegistry(snap.registry); viewOwners = null; } return applyState(snap, 'admin'); },
    refresh: refresh,
    openAdmin: openAdmin,
    /** V111: the user's own theme while an administrator forces another one (null when nothing is forced). */
    ownTheme: function () { return forcing ? (ownTheme || null) : null; },
    get system() { return state.system; }
  };
  window.AEWFeatures = api;

  loadCache();
  refresh().catch(function () { }).then(startWatch);
  if (/(^|[#&])admin(=|&|$)/.test(location.hash.slice(1))) {
    window.addEventListener('workspace:react-ready', function () { openAdmin(); }, { once: true });
  }
})();
