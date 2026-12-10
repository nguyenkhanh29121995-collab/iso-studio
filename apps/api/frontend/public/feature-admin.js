/* V110 — Admin panel: switch any feature of the workspace on or off, for everyone, live.
 *
 * Loaded on demand by AEWFeatures.openAdmin() (account menu › Admin panel…, command palette › Open Admin Panel, or
 * the #admin address). Reads GET /api/admin/feature-flags, writes POST /api/admin/feature-flags. Every change is
 * applied to this page at once and reaches every other open page through the realtime watch in feature-flags.js.
 */
(function () {
  'use strict';
  if (window.AEWFeatureAdmin) return;

  var API = '/api/admin/feature-flags';
  var S = { open: false, data: null, disabled: new Set(), q: '', busy: new Set(), error: '', root: null, offLive: null, offChange: null,
            tab: 'features', draft: {}, sysBusy: false, confirmOut: 0,
            // V112: Users tab
            users: null, me: null, uq: '', uf: 'all', usel: {}, invites: [], invLink: null, bulkConfirm: false, bulkData: false, uedit: null, uform: {}, uerr: null, ubusy: false, ushow: false, unotice: '', uconfirmDel: false, uloaded: 0 };
  var USERS_API = '/api/admin/users';
  var SYS_API = '/api/admin/system';
  var SYS_NAMES = { maintenance: 'Maintenance', announcement: 'Announcement', readOnly: 'Read-only mode', signIns: 'Sign-ins',
    idleMinutes: 'Idle sign-out', network: 'Network rules', rateLimitPerMinute: 'Rate limit', maxResponseMB: 'Response size cap',
    maxTimeoutSeconds: 'Timeout cap', accessLog: 'Access log', perfLog: 'Performance log', forceTheme: 'Forced theme' };

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function parentOf(key) { var i = key.lastIndexOf('.'); return i > 0 ? key.slice(0, i) : null; }
  function ago(iso) {
    if (!iso) return '';
    var t = Date.parse(iso); if (isNaN(t)) return iso;
    var s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 45) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return new Date(t).toLocaleString();
  }

  /* ------------------------------------------------------------------ styles (theme variables) */
  function ensureStyles() {
    if (document.getElementById('aew-admin-css')) return;
    var st = document.createElement('style'); st.id = 'aew-admin-css';
    st.textContent = [
      '#aewAdmin{position:fixed;inset:0;z-index:2147483000;background:rgba(6,10,18,.46);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;font-family:var(--sans);color:var(--fg)}',
      '#aewAdmin .aa-shell{width:min(1180px,96vw);height:min(860px,94vh);background:var(--bg);border:1px solid var(--line);border-radius:var(--r-lg,14px);box-shadow:var(--shadow,0 24px 70px rgba(0,0,0,.4));display:flex;flex-direction:column;overflow:hidden}',
      '#aewAdmin .aa-head{display:flex;align-items:center;gap:14px;padding:16px 20px;border-bottom:1px solid var(--line);background:var(--bg2)}',
      '#aewAdmin .aa-title{flex:1;min-width:0}#aewAdmin .aa-title h2{margin:0;font-size:17px;font-weight:650;letter-spacing:.1px}',
      '#aewAdmin .aa-title p{margin:3px 0 0;font-size:12.5px;color:var(--fg3)}',
      '#aewAdmin .aa-live{display:inline-flex;align-items:center;gap:7px;font-size:12px;color:var(--fg2);padding:5px 10px;border:1px solid var(--line);border-radius:999px;white-space:nowrap}',
      '#aewAdmin .aa-live i{width:8px;height:8px;border-radius:50%;background:var(--fg3)}#aewAdmin .aa-live.on i{background:var(--ok,#0cbb52);box-shadow:0 0 0 3px color-mix(in srgb,var(--ok,#0cbb52) 25%,transparent)}',
      '#aewAdmin .aa-btn{font:inherit;font-size:12.5px;color:var(--fg);background:var(--input,var(--bg));border:1px solid var(--line);border-radius:var(--r,8px);padding:6px 12px;cursor:pointer}',
      '#aewAdmin .aa-btn:hover{background:var(--hover)}#aewAdmin .aa-btn.primary{background:var(--accent);border-color:var(--accent);color:#fff}',
      '#aewAdmin .aa-x{font-size:18px;line-height:1;padding:4px 10px}',
      '#aewAdmin .aa-body{flex:1;min-height:0;display:grid;grid-template-columns:270px 1fr}',
      '#aewAdmin .aa-side{border-right:1px solid var(--line);background:var(--bg2);display:flex;flex-direction:column;min-height:0}',
      '#aewAdmin .aa-search{margin:14px 14px 8px;font:inherit;font-size:13px;color:var(--fg);background:var(--input,var(--bg));border:1px solid var(--line);border-radius:var(--r,8px);padding:8px 10px;outline:none}',
      '#aewAdmin .aa-search:focus{border-color:var(--accent)}',
      '#aewAdmin .aa-nav{flex:1;min-height:0;overflow:auto;padding:4px 8px 10px}',
      '#aewAdmin .aa-nav button{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:8px;width:100%;padding:7px 10px;border-radius:7px;font-size:13px;cursor:pointer;color:var(--fg2)}',
      '#aewAdmin .aa-nav button:hover{background:var(--hover);color:var(--fg)}#aewAdmin .aa-nav button span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '#aewAdmin .aa-nav em{font-style:normal;font-size:11px;padding:1px 7px;border-radius:999px;background:color-mix(in srgb,var(--err,#f0483e) 16%,transparent);color:var(--err,#f0483e)}',
      '#aewAdmin .aa-nav button.allon em{background:transparent;color:var(--fg3)}',
      '#aewAdmin .aa-opts{border-top:1px solid var(--line);padding:12px 14px;display:flex;flex-direction:column;gap:10px;font-size:12.5px;color:var(--fg2)}',
      '#aewAdmin .aa-opt{display:flex;align-items:flex-start;gap:10px;cursor:pointer}#aewAdmin .aa-opt small{display:block;color:var(--fg3);margin-top:2px;line-height:1.4}',
      '#aewAdmin .aa-hist{border-top:1px solid var(--line);padding:10px 14px 14px;max-height:190px;overflow:auto;font-size:11.5px;color:var(--fg3)}',
      '#aewAdmin .aa-hist b{display:block;color:var(--fg2);font-size:11px;letter-spacing:.6px;text-transform:uppercase;margin-bottom:6px}',
      '#aewAdmin .aa-hist div{padding:4px 0;border-bottom:1px dashed var(--line);line-height:1.45}#aewAdmin .aa-hist .off{color:var(--err,#f0483e)}#aewAdmin .aa-hist .on{color:var(--ok,#0cbb52)}',
      '#aewAdmin .aa-main{overflow:auto;min-height:0;padding:16px 22px 40px}',
      '#aewAdmin .aa-sum{display:flex;align-items:center;gap:12px;font-size:12.5px;color:var(--fg3);margin:0 0 14px}',
      '#aewAdmin .aa-sum strong{color:var(--fg)}#aewAdmin .aa-err{margin:0 0 12px;padding:9px 12px;border-radius:8px;background:color-mix(in srgb,var(--err,#f0483e) 13%,transparent);color:var(--err,#f0483e);font-size:13px}',
      '#aewAdmin .aa-group{border:1px solid var(--line);border-radius:12px;margin:0 0 14px;background:var(--bg2);overflow:hidden}',
      '#aewAdmin .aa-ghead{display:flex;align-items:center;gap:12px;padding:12px 14px}',
      '#aewAdmin .aa-ghead h3{margin:0;font-size:14.5px;font-weight:650}#aewAdmin .aa-ghead p{margin:2px 0 0;font-size:12px;color:var(--fg3)}',
      '#aewAdmin .aa-ghead .aa-gtext{flex:1;min-width:0}#aewAdmin .aa-count{font-size:11.5px;color:var(--fg3);white-space:nowrap}',
      '#aewAdmin .aa-rows{border-top:1px solid var(--line);background:var(--bg)}',
      '#aewAdmin .aa-row{display:flex;align-items:center;gap:12px;padding:8px 14px;border-bottom:1px solid color-mix(in srgb,var(--line) 60%,transparent)}',
      '#aewAdmin .aa-row:last-child{border-bottom:0}#aewAdmin .aa-row:hover{background:var(--hover)}',
      '#aewAdmin .aa-row .aa-rtext{flex:1;min-width:0}#aewAdmin .aa-row .aa-l{font-size:13px}#aewAdmin .aa-row .aa-d{font-size:11.5px;color:var(--fg3);margin-top:1px}',
      '#aewAdmin .aa-row code{font-family:var(--mono);font-size:10.5px;color:var(--fg3);background:transparent}',
      '#aewAdmin .aa-row.inherited .aa-l,#aewAdmin .aa-row.inherited .aa-d{opacity:.55}#aewAdmin .aa-row .aa-note{font-size:11px;color:var(--warn,#e5a50a)}',
      '#aewAdmin .aa-row.d1{padding-left:30px}#aewAdmin .aa-row.d2{padding-left:52px}#aewAdmin .aa-row.d3{padding-left:74px}',
      '#aewAdmin .aa-lock{font-size:11px;color:var(--fg3);border:1px solid var(--line);border-radius:999px;padding:2px 8px}',
      '#aewAdmin .aa-api{font-size:10.5px;color:var(--fg3);border:1px solid var(--line);border-radius:999px;padding:1px 7px;white-space:nowrap}',
      '#aewAdmin .switch{cursor:pointer;border:0;padding:0}#aewAdmin .switch[disabled]{opacity:.45;cursor:not-allowed}#aewAdmin .switch.busy{opacity:.6}',
      '#aewAdmin .aa-state{font-size:11px;width:24px;color:var(--fg3);text-align:right}',
      '#aewAdmin .aa-empty{padding:40px;text-align:center;color:var(--fg3)}',
      '#aewAdmin .aa-tabs{display:inline-flex;gap:2px;padding:3px;border:1px solid var(--line);border-radius:10px;background:var(--bg)}',
      '#aewAdmin .aa-tabs button{all:unset;cursor:pointer;padding:6px 14px;border-radius:7px;font-size:13px;color:var(--fg2)}',
      '#aewAdmin .aa-tabs button.on{background:var(--accent);color:#fff}',
      '#aewAdmin .aa-tabs button:not(.on):hover{background:var(--hover);color:var(--fg)}',
      '#aewAdmin[data-tab=system] .aa-search,#aewAdmin[data-tab=system] .aa-nav,#aewAdmin[data-tab=system] .aa-opts,#aewAdmin[data-tab=system] .aa-main{display:none}',
      '#aewAdmin[data-tab=features] .aa-sys{display:none}',
      '#aewAdmin[data-tab=system] .aa-hist{max-height:none;flex:1;border-top:0}',
      '#aewAdmin .aa-sys{overflow:auto;min-height:0;padding:16px 22px 40px}',
      '#aewAdmin .aa-chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}',
      '#aewAdmin .aa-chip{font-size:12px;padding:4px 10px;border-radius:999px;border:1px solid var(--line);color:var(--fg2);background:var(--bg2)}',
      '#aewAdmin .aa-chip b{color:var(--fg)}#aewAdmin .aa-chip.hot{border-color:color-mix(in srgb,var(--err,#f0483e) 55%,transparent);color:var(--err,#f0483e)}',
      '#aewAdmin .aa-chip.warm{border-color:color-mix(in srgb,var(--warn,#e5a50a) 60%,transparent)}',
      '#aewAdmin .aa-card{border:1px solid var(--line);border-radius:12px;background:var(--bg2);margin:0 0 14px;padding:14px 16px}',
      '#aewAdmin .aa-card h3{margin:0 0 2px;font-size:14.5px;font-weight:650}#aewAdmin .aa-card>p{margin:0 0 12px;font-size:12px;color:var(--fg3)}',
      '#aewAdmin .aa-line{display:flex;align-items:center;gap:12px;padding:6px 0}#aewAdmin .aa-line .aa-rtext{flex:1;min-width:0}',
      '#aewAdmin .aa-line .aa-l{font-size:13px}#aewAdmin .aa-line .aa-d{font-size:11.5px;color:var(--fg3)}',
      '#aewAdmin .aa-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px 14px;margin:8px 0}',
      '#aewAdmin .aa-f{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--fg2)}',
      '#aewAdmin .aa-f input,#aewAdmin .aa-f textarea,#aewAdmin .aa-f select{font:inherit;font-size:13px;color:var(--fg);background:var(--input,var(--bg));border:1px solid var(--line2,var(--line));border-radius:8px;padding:7px 9px;outline:none}',
      '#aewAdmin .aa-f textarea{min-height:58px;resize:vertical}#aewAdmin .aa-f :is(input,textarea,select):focus{border-color:var(--accent)}',
      '#aewAdmin .aa-acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}',
      '#aewAdmin .aa-status{font-size:12px;color:var(--fg3);margin-left:auto}#aewAdmin .aa-status.hot{color:var(--err,#f0483e);font-weight:600}',
      '#aewAdmin .aa-btn.danger{border-color:color-mix(in srgb,var(--err,#f0483e) 60%,transparent);color:var(--err,#f0483e)}',
      '#aewAdmin .aa-btn.danger.confirm{background:var(--err,#f0483e);color:#fff}',
      /* V112: Users tab */
      '#aewAdmin[data-tab=users] .aa-side,#aewAdmin[data-tab=users] .aa-main,#aewAdmin[data-tab=users] .aa-sys{display:none}',
      '#aewAdmin:not([data-tab=users]) .aa-users{display:none}#aewAdmin[data-tab=users] .aa-body{grid-template-columns:1fr}',
      '#aewAdmin .aa-users{overflow:auto;min-height:0;padding:16px 22px 40px}',
      '#aewAdmin .aa-utool{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:0 0 14px}',
      '#aewAdmin .aa-usearch{flex:1 1 220px;max-width:340px;font:inherit;font-size:13px;color:var(--fg);background:var(--input,var(--bg));border:1px solid var(--line);border-radius:var(--r,8px);padding:7px 10px;outline:none}',
      '#aewAdmin .aa-usearch:focus{border-color:var(--accent)}',
      '#aewAdmin .aa-pills{display:inline-flex;flex-wrap:wrap;gap:4px}',
      '#aewAdmin .aa-pills button{all:unset;cursor:pointer;font-size:12px;padding:4px 10px;border-radius:999px;border:1px solid var(--line);color:var(--fg2)}',
      '#aewAdmin .aa-pills button.on{background:var(--accent);border-color:var(--accent);color:#fff}#aewAdmin .aa-pills button em{font-style:normal;opacity:.7;margin-left:4px}',
      '#aewAdmin .aa-utable{width:100%;border-collapse:separate;border-spacing:0;border:1px solid var(--line);border-radius:12px;overflow:hidden}',
      '#aewAdmin .aa-utable th{font-size:11px;font-weight:600;letter-spacing:.5px;text-transform:uppercase;color:var(--fg3);text-align:left;padding:9px 12px;background:var(--bg2);border-bottom:1px solid var(--line);white-space:nowrap}',
      '#aewAdmin .aa-utable td{padding:9px 12px;font-size:12.5px;color:var(--fg2);border-bottom:1px solid color-mix(in srgb,var(--line) 60%,transparent);vertical-align:middle}',
      '#aewAdmin .aa-utable tr:last-child td{border-bottom:0}#aewAdmin .aa-utable tbody tr:hover td{background:var(--hover)}',
      '#aewAdmin .aa-utable tr.editing td{background:color-mix(in srgb,var(--accent) 8%,transparent)}#aewAdmin .aa-utable tr.disabled .aa-who{opacity:.55}',
      '#aewAdmin .aa-who{display:flex;align-items:center;gap:10px;min-width:0}#aewAdmin .aa-who b{color:var(--fg);font-weight:600;font-size:13px}',
      '#aewAdmin .aa-who small{display:block;color:var(--fg3);font-size:11.5px}',
      '#aewAdmin .aa-av{position:relative;flex:none;width:32px;height:32px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:12.5px;font-weight:650;color:#fff}',
      '#aewAdmin .aa-av i{position:absolute;right:-1px;bottom:-1px;width:10px;height:10px;border-radius:50%;background:var(--ok,#0cbb52);border:2px solid var(--bg)}',
      '#aewAdmin .aa-badge{display:inline-block;font-size:10.5px;line-height:16px;padding:0 7px;border-radius:999px;border:1px solid var(--line);color:var(--fg2);margin:2px 4px 0 0;white-space:nowrap}',
      '#aewAdmin .aa-badge.admin{border-color:color-mix(in srgb,var(--accent) 55%,transparent);color:var(--accent)}',
      '#aewAdmin .aa-badge.bad{border-color:color-mix(in srgb,var(--err,#f0483e) 55%,transparent);color:var(--err,#f0483e)}',
      '#aewAdmin .aa-badge.warn{border-color:color-mix(in srgb,var(--warn,#e5a50a) 60%,transparent);color:var(--warn,#e5a50a)}',
      '#aewAdmin .aa-badge.ok{border-color:color-mix(in srgb,var(--ok,#0cbb52) 55%,transparent);color:var(--ok,#0cbb52)}',
      '#aewAdmin .aa-uacts{display:flex;justify-content:flex-end;gap:2px;white-space:nowrap}',
      '#aewAdmin .aa-link{all:unset;cursor:pointer;font-size:12.5px;color:var(--accent);padding:3px 7px;border-radius:6px}#aewAdmin .aa-link:hover{background:var(--hover)}',
      '#aewAdmin .aa-link[disabled]{opacity:.4;cursor:not-allowed}#aewAdmin .aa-link.danger{color:var(--err,#f0483e)}',
      '#aewAdmin .aa-uform{border:1px solid color-mix(in srgb,var(--accent) 45%,var(--line));border-radius:12px;background:var(--bg2);padding:14px 16px;margin:0 0 14px}',
      '#aewAdmin .aa-uform h3{margin:0 0 2px;font-size:14.5px}#aewAdmin .aa-uform>p{margin:0 0 10px;font-size:12px;color:var(--fg3)}',
      '#aewAdmin .aa-f.bad :is(input,select){border-color:var(--err,#f0483e)}#aewAdmin .aa-ferr{color:var(--err,#f0483e);font-size:11.5px}',
      '#aewAdmin .aa-uform .aa-grid{grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}#aewAdmin .aa-f.aa-wide{grid-column:span 2}',
      '#aewAdmin .aa-pw{display:flex;gap:6px}#aewAdmin .aa-pw input{flex:1;min-width:0;font-family:var(--mono)}',
      '#aewAdmin .aa-check{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--fg2);margin:6px 0}',
      '#aewAdmin .aa-danger{margin-top:14px;padding-top:12px;border-top:1px dashed var(--line);display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:12px;color:var(--fg3)}',
      '#aewAdmin .aa-danger input{font:inherit;font-size:12.5px;padding:5px 8px;border-radius:7px;border:1px solid var(--line);background:var(--input,var(--bg));color:var(--fg)}',
      '#aewAdmin .aa-bulk{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 12px;padding:8px 12px;border-radius:10px;border:1px solid color-mix(in srgb,var(--accent) 45%,var(--line));background:color-mix(in srgb,var(--accent) 8%,var(--bg2));font-size:12.5px}',
      '#aewAdmin .aa-bulk b{margin-right:6px}#aewAdmin .aa-utable td.ck,#aewAdmin .aa-utable th.ck{width:30px;padding-right:0}',
      '#aewAdmin .aa-invites{margin:0 0 14px;border:1px dashed var(--line);border-radius:10px;padding:8px 12px}',
      '#aewAdmin .aa-invites h4{margin:2px 0 6px;font-size:12px;color:var(--fg3);text-transform:uppercase;letter-spacing:.5px}',
      '#aewAdmin .aa-inv{display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--fg2);padding:4px 0}#aewAdmin .aa-inv>span{flex:1;min-width:0}',
      '#aewAdmin .aa-link-out{display:flex;gap:6px;margin-top:10px}#aewAdmin .aa-link-out input{flex:1;font-family:var(--mono);font-size:12px;padding:6px 8px;border-radius:7px;border:1px solid var(--line);background:var(--input,var(--bg));color:var(--fg)}',
      '#aewAdmin .aa-signins{margin-top:12px;border-top:1px dashed var(--line);padding-top:10px}#aewAdmin .aa-signins h4{margin:0 0 6px;font-size:12px;color:var(--fg3);text-transform:uppercase;letter-spacing:.5px}',
      '#aewAdmin .aa-signins div{display:flex;gap:10px;font-size:12px;color:var(--fg2);padding:2px 0}#aewAdmin .aa-signins i{font-style:normal;width:62px}#aewAdmin .aa-signins .bad{color:var(--err,#f0483e)}',
      '#aewAdmin .aa-signins em{font-style:normal;color:var(--fg3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:420px}',
      '#aewAdmin .aa-ok{margin:0 0 12px;padding:9px 12px;border-radius:8px;background:color-mix(in srgb,var(--ok,#0cbb52) 13%,transparent);color:var(--fg);font-size:13px}',
      '@media (max-width:820px){#aewAdmin .aa-body{grid-template-columns:1fr}#aewAdmin .aa-side{display:none}#aewAdmin .aa-utable .hide-sm{display:none}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ------------------------------------------------------------------ data */
  function features() { return (S.data && S.data.registry && S.data.registry.features) || []; }
  function groups() { return (S.data && S.data.registry && S.data.registry.groups) || []; }
  function isOffSelf(key) { return S.disabled.has(key); }
  function offByParent(key) {
    var p = parentOf(key);
    while (p) { if (S.disabled.has(p)) return p; p = parentOf(p); }
    return null;
  }
  function effectiveOn(key) {
    var f = byKey(key);
    if (f && f.locked) return true;                 // never off, not even with its group
    return !isOffSelf(key) && !offByParent(key);
  }
  function byKey(key) { var f = features(); for (var i = 0; i < f.length; i++) if (f[i].key === key) return f[i]; return null; }
  function descendants(group) { return features().filter(function (f) { return f.key.indexOf(group + '.') === 0; }); }
  function matches(f) {
    if (!S.q) return true;
    var hay = (f.label + ' ' + f.desc + ' ' + f.key).toLowerCase();
    return S.q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  }

  function request(method, body, url) {
    return fetch(url || API, {
      method: method, credentials: 'same-origin', cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok || !d || d.ok === false) throw new Error((d && d.error) || ('HTTP ' + r.status));
        return d;
      });
    });
  }
  function take(snap) {
    S.data = snap;
    S.disabled = new Set(snap.disabled || []);
    if (window.AEWFeatures) window.AEWFeatures.apply(snap);   // this page follows at once; other tabs via the channel
  }
  function load() {
    return request('GET').then(function (d) { S.error = ''; take(d); render(); })
      .catch(function (e) { S.error = e.message || String(e); render(); });
  }
  function send(body, keys) {
    keys.forEach(function (k) { S.busy.add(k); });
    renderRows();
    return request('POST', body).then(function (d) { S.error = ''; take(d); })
      .catch(function (e) { S.error = e.message || String(e); return load(); })
      .then(function () { keys.forEach(function (k) { S.busy.delete(k); }); render(); });
  }
  function toggle(key, on) {
    if (on) S.disabled.delete(key); else S.disabled.add(key);     // optimistic
    var set = {}; set[key] = on;
    return send({ set: set }, [key]);
  }

  /* ------------------------------------------------------------------ render */
  function switchHtml(key, on, opts) {
    opts = opts || {};
    return '<button type="button" class="switch' + (on ? ' on' : '') + (S.busy.has(key) ? ' busy' : '') + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '"'
      + ' data-aa-toggle="' + esc(key) + '"' + (opts.disabled ? ' disabled' : '') + ' aria-label="' + esc((opts.label || key) + (on ? ' — on' : ' — off')) + '"><span class="knob"></span></button>';
  }
  function rowHtml(f) {
    var depth = f.key.split('.').length - 1;
    var self = !isOffSelf(f.key), parentOff = f.locked ? null : offByParent(f.key);
    var parentLabel = parentOff ? esc((byKey(parentOff) || {}).label || parentOff) : '';
    var note = parentOff ? '<div class="aa-note">Off with “' + parentLabel + '”' + (self ? ' — comes back with it' : '') + '</div>' : '';
    var api = (f.api || []).length;
    return '<div class="aa-row d' + Math.min(depth, 3) + (parentOff ? ' inherited' : '') + '" data-aa-row="' + esc(f.key) + '">'
      + '<div class="aa-rtext"><div class="aa-l">' + esc(f.label) + '</div>'
      + (f.desc ? '<div class="aa-d">' + esc(f.desc) + '</div>' : '')
      + '<code>' + esc(f.key) + '</code>' + note + '</div>'
      + (api ? '<span class="aa-api" title="' + esc((f.api || []).join('\n')) + '">' + api + ' API route' + (api === 1 ? '' : 's') + '</span>' : '')
      + (f.locked ? '<span class="aa-lock">Always on</span>'
        // under a switched-off group the row reads as off; its own setting returns with the group
        : '<span class="aa-state">' + (self && !parentOff ? 'On' : 'Off') + '</span>' + switchHtml(f.key, self && !parentOff, { label: f.label, disabled: !!parentOff }))
      + '</div>';
  }
  function groupHtml(gkey) {
    var g = byKey(gkey); if (!g) return '';
    var kids = descendants(gkey);
    var shown = kids.filter(matches);
    if (S.q && !matches(g) && !shown.length) return '';
    var offCount = kids.filter(function (f) { return !effectiveOn(f.key); }).length;
    var gOn = !isOffSelf(gkey);
    return '<section class="aa-group" id="aa-g-' + esc(gkey) + '" data-aa-group="' + esc(gkey) + '">'
      + '<div class="aa-ghead"><div class="aa-gtext"><h3>' + esc(g.label) + '</h3><p>' + esc(g.desc || '') + '</p></div>'
      + '<span class="aa-count">' + (gOn ? (kids.length - offCount) + ' of ' + kids.length + ' on' : 'Whole group off') + '</span>'
      + (g.locked ? '<span class="aa-lock">Always on</span>' : switchHtml(gkey, gOn, { label: g.label }))
      + '</div>'
      + (kids.length ? '<div class="aa-rows">' + (S.q ? shown : kids).map(rowHtml).join('') + '</div>' : '')
      + '</section>';
  }
  function navHtml() {
    return groups().map(function (gkey) {
      var g = byKey(gkey); if (!g) return '';
      var all = [g].concat(descendants(gkey));
      var offCount = all.filter(function (f) { return !effectiveOn(f.key); }).length;
      return '<button type="button" data-aa-nav="' + esc(gkey) + '" class="' + (offCount ? '' : 'allon') + '"><span>' + esc(g.label) + '</span><em>'
        + (offCount ? offCount + ' off' : all.length) + '</em></button>';
    }).join('');
  }
  function histHtml() {
    var h = (S.data && S.data.history) || [];
    if (!h.length) return '<b>Recent changes</b><div>No changes yet.</div>';
    var name = function (k) { return esc((byKey(k) || {}).label || k); };
    return '<b>Recent changes</b>' + h.slice(0, 15).map(function (e) {
      var parts = [];
      (e.off || []).forEach(function (k) { parts.push('<span class="off">off</span> ' + name(k)); });
      (e.on || []).forEach(function (k) { parts.push('<span class="on">on</span> ' + name(k)); });
      if (e.adminBypass !== undefined) parts.push('admin bypass ' + (e.adminBypass ? 'on' : 'off'));
      if (e.system) parts.push('<span class="on">system</span> ' + e.system.map(function (k) { return esc(SYS_NAMES[k] || k); }).join(', '));
      if (e.action === 'user') parts.push('<span class="on">users</span> ' + esc(e.text || ''));
      if (e.action === 'signOutUsers') parts.push('<span class="off">signed out</span> ' + (e.count || 0) + ' user session' + (e.count === 1 ? '' : 's'));
      return '<div>' + parts.join(', ') + '<br>' + esc(e.by || 'someone') + ' · ' + esc(ago(e.at)) + '</div>';
    }).join('');
  }
  function summaryHtml() {
    var all = features();
    var off = all.filter(function (f) { return !effectiveOn(f.key); }).length;
    var d = S.data || {};
    return '<div class="aa-sum"><span><strong>' + all.length + '</strong> features · <strong>' + off + '</strong> off</span>'
      + (d.updatedBy ? '<span>Last change by <strong>' + esc(d.updatedBy) + '</strong> ' + esc(ago(d.updatedAt)) + '</span>' : '')
      + '</div>' + (S.error ? '<div class="aa-err" role="alert">' + esc(S.error) + '</div>' : '');
  }
  function renderRows() {
    if (!S.root) return;
    var main = S.root.querySelector('.aa-main');
    if (!main) return;
    var top = main.scrollTop;
    if (!S.data) { main.innerHTML = summaryHtml() + '<div class="aa-empty">' + (S.error ? '' : 'Loading…') + '</div>'; return; }
    var html = groups().map(groupHtml).join('');
    main.innerHTML = summaryHtml() + (html || '<div class="aa-empty">No feature matches “' + esc(S.q) + '”.</div>');
    main.scrollTop = top;
    var nav = S.root.querySelector('.aa-nav'); if (nav) nav.innerHTML = navHtml();
    var hist = S.root.querySelector('.aa-hist'); if (hist) hist.innerHTML = histHtml();
    var bp = S.root.querySelector('[data-aa-bypass]');
    if (bp) { var on = !!(S.data && S.data.adminBypass); bp.classList.toggle('on', on); bp.setAttribute('aria-checked', on ? 'true' : 'false'); }
  }
  function render() {
    if (!S.root) return;
    S.root.setAttribute('data-tab', S.tab);
    [].forEach.call(S.root.querySelectorAll('[data-aa-tab]'), function (b) {
      var on = b.getAttribute('data-aa-tab') === S.tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    renderRows();
    renderSystemTab();
    renderUsersTab();
    renderLive();
  }
  function renderLive() {
    var el = S.root && S.root.querySelector('.aa-live'); if (!el) return;
    var live = window.AEWFeatures ? window.AEWFeatures.live : { connected: false };
    el.classList.toggle('on', !!live.connected);
    el.lastChild.textContent = live.connected ? 'Live — changes apply instantly' : 'Connecting…';
  }
  function shell() {
    var root = document.createElement('div');
    root.id = 'aewAdmin';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Admin panel');
    root.innerHTML = '<div class="aa-shell">'
      + '<header class="aa-head"><div class="aa-title"><h2>Admin panel</h2>'
      + '<p>Turn any feature on or off, put the workspace in maintenance, broadcast a message, manage users. Every open window follows within a moment.</p></div>'
      + '<div class="aa-tabs" role="tablist"><button type="button" role="tab" data-aa-tab="features">Features</button><button type="button" role="tab" data-aa-tab="system">System</button><button type="button" role="tab" data-aa-tab="users" id="aewAdminUsers">Users</button></div>'
      + '<span class="aa-live"><i></i><span>Connecting…</span></span>'
      + '<button type="button" class="aa-btn" id="aewAdminAccessLog">Access log…</button>'
      + '<button type="button" class="aa-btn aa-x" data-aa-close aria-label="Close admin panel">×</button></header>'
      + '<div class="aa-body"><aside class="aa-side">'
      + '<input class="aa-search" type="search" placeholder="Search features…" aria-label="Search features" autocomplete="off" spellcheck="false">'
      + '<nav class="aa-nav" aria-label="Feature groups"></nav>'
      + '<div class="aa-opts">'
      + '<label class="aa-opt"><button type="button" class="switch" role="switch" aria-checked="false" data-aa-bypass><span class="knob"></span></button>'
      + '<span>Admins keep every feature<small>Switched-off features stay usable for administrators (regular users are still blocked).</small></span></label>'
      + '<button type="button" class="aa-btn" data-aa-allon>Turn everything back on</button></div>'
      + '<div class="aa-hist"></div></aside>'
      + '<main class="aa-main" tabindex="-1"></main><section class="aa-sys" aria-label="System settings"></section><section class="aa-users" aria-label="Users"></section></div></div>';
    return root;
  }

  /* ------------------------------------------------------------------ V111: System tab */
  function sys() { return (S.data && S.data.systemSettings) || null; }
  function getPath(o, path) { return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
  function val(path) {
    if (Object.prototype.hasOwnProperty.call(S.draft, path)) return S.draft[path];
    var v = getPath(sys(), path);
    if (path === 'network.allowHosts') return (v || []).join('\n');
    if (path === 'maintenance.startAt' || path === 'maintenance.endAt') return toLocalInput(v);
    return v == null ? '' : v;
  }
  function toLocalInput(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return '';
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function fromLocalInput(v) { if (!v) return ''; var d = new Date(v); return isNaN(d) ? '' : d.toISOString(); }
  function sw(path, label, desc, on) {
    return '<div class="aa-line"><div class="aa-rtext"><div class="aa-l">' + esc(label) + '</div>' + (desc ? '<div class="aa-d">' + esc(desc) + '</div>' : '') + '</div>'
      + '<button type="button" class="switch' + (on ? ' on' : '') + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + esc(label) + '" data-sys-switch="' + esc(path) + '"' + (S.sysBusy ? ' disabled' : '') + '><span class="knob"></span></button></div>';
  }
  function field(path, label, type, extra) {
    var v = val(path);
    if (type === 'textarea') return '<label class="aa-f">' + esc(label) + '<textarea data-sys-field="' + esc(path) + '" ' + (extra || '') + '>' + esc(v) + '</textarea></label>';
    return '<label class="aa-f">' + esc(label) + '<input type="' + type + '" data-sys-field="' + esc(path) + '" value="' + esc(v) + '" ' + (extra || '') + '></label>';
  }
  // "02:01", "10 Dec 02:01" — the same short form the users' maintenance screen shows
  function at(ms) {
    var d = new Date(ms), t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' + t;
  }
  function inMin(ms) {
    var m = Math.max(0, Math.round((ms - Date.now()) / 60000));
    if (m < 1) return 'in less than a minute';
    if (m < 60) return 'in ' + m + ' min';
    var h = Math.floor(m / 60); return 'in ' + h + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
  }
  function maintStatus(m) {
    var st = m.startAt ? Date.parse(m.startAt) : null, en = m.endAt ? Date.parse(m.endAt) : null, now = Date.now();
    if (!m.enabled) return { text: 'Off', hot: false };
    if (en && now >= en) return { text: 'Window ended ' + at(en), hot: false };
    if (st && now < st) return { text: 'Scheduled ' + at(st) + ' (' + inMin(st) + ')', hot: false, warm: true };
    return { text: 'ACTIVE' + (en ? ' until ' + at(en) + ' (' + inMin(en) + ')' : ''), hot: true };
  }
  function themeOptions(cur) {
    var list = features().filter(function (f) { return f.key.indexOf('ui.themes.') === 0; });
    return '<option value="">— Everyone picks their own —</option>' + list.map(function (f) {
      var id = f.key.slice('ui.themes.'.length);
      return '<option value="' + esc(id) + '"' + (cur === id ? ' selected' : '') + '>' + esc(f.label.replace(/ theme$/, '')) + '</option>';
    }).join('');
  }
  function renderSystemTab() {
    var box = S.root && S.root.querySelector('.aa-sys'); if (!box) return;
    var s = sys();
    if (!s) { box.innerHTML = '<div class="aa-empty">' + (S.error ? esc(S.error) : 'Loading…') + '</div>'; return; }
    var m = maintStatus(s.maintenance), sess = (S.data && S.data.sessions) || { users: 0, admins: 0 };
    var ann = s.announcement;
    var html = (S.error ? '<div class="aa-err" role="alert">' + esc(S.error) + '</div>' : '')
      + '<div class="aa-chips">'
      + '<span class="aa-chip' + (m.hot ? ' hot' : m.warm ? ' warm' : '') + '">Maintenance: <b>' + esc(m.text) + '</b></span>'
      + '<span class="aa-chip' + (s.readOnly ? ' warm' : '') + '">Read-only: <b>' + (s.readOnly ? 'On' : 'Off') + '</b></span>'
      + '<span class="aa-chip' + (s.signIns ? '' : ' warm') + '">Sign-ins: <b>' + (s.signIns ? 'Open' : 'Paused') + '</b></span>'
      + '<span class="aa-chip">Signed in: <b>' + sess.users + '</b> user' + (sess.users === 1 ? '' : 's') + ', <b>' + sess.admins + '</b> admin' + (sess.admins === 1 ? '' : 's') + '</span>'
      + (ann.enabled ? '<span class="aa-chip warm">Announcement: <b>' + esc(ann.level) + '</b></span>' : '')
      + (s.forceTheme ? '<span class="aa-chip">Theme forced: <b>' + esc(s.forceTheme) + '</b></span>' : '')
      + '</div>'
      // maintenance
      + '<section class="aa-card" data-sys-card="maintenance"><h3>Maintenance mode</h3><p>Regular users see a maintenance page and cannot use the workspace; administrators keep working. Open pages save their unsaved work first and come back by themselves when it ends.</p>'
      + sw('maintenance.enabled', 'Maintenance mode', 'On now, or only inside the window below.', s.maintenance.enabled)
      + field('maintenance.message', 'Message shown to users', 'textarea', 'maxlength="500" placeholder="We are upgrading the database. Back in about 30 minutes."')
      + '<div class="aa-grid">' + field('maintenance.startAt', 'Starts (optional)', 'datetime-local') + field('maintenance.endAt', 'Ends (optional)', 'datetime-local')
      + field('maintenance.noticeMinutes', 'Warn users before it starts (minutes)', 'number', 'min="0" max="1440" step="1"') + '</div>'
      + '<div class="aa-acts"><button type="button" class="aa-btn primary" data-sys-save="maintenance">Save maintenance</button>'
      + '<button type="button" class="aa-btn" data-sys-quick="maint-now">Start now</button><button type="button" class="aa-btn" data-sys-quick="maint-end">End now</button>'
      + '<span class="aa-status' + (m.hot ? ' hot' : '') + '">' + esc(m.text) + '</span></div></section>'
      // announcement
      + '<section class="aa-card" data-sys-card="announcement"><h3>Announcement</h3><p>A banner at the top of every open window. Users can dismiss it; a new message shows again.</p>'
      + sw('announcement.enabled', 'Show the announcement', '', ann.enabled)
      + field('announcement.text', 'Message', 'textarea', 'maxlength="500" placeholder="New version tonight at 22:00 — please save your work."')
      + '<div class="aa-grid"><label class="aa-f">Level<select data-sys-field="announcement.level">'
      + ['info', 'warning', 'critical'].map(function (l) { return '<option value="' + l + '"' + (val('announcement.level') === l ? ' selected' : '') + '>' + l[0].toUpperCase() + l.slice(1) + '</option>'; }).join('')
      + '</select></label></div>'
      + '<div class="aa-acts"><button type="button" class="aa-btn primary" data-sys-save="announcement">Publish</button></div></section>'
      // access
      + '<section class="aa-card" data-sys-card="access"><h3>Access</h3><p>Who can sign in, whether users can change anything, and when idle sessions end (idle sign-out applies to administrators too).</p>'
      + sw('signIns', 'Users can sign in', 'Off: only administrators can sign in (people already signed in stay signed in).', s.signIns)
      + sw('readOnly', 'Read-only mode for users', 'Users can browse and send requests, but nothing they change is saved.', s.readOnly)
      + '<div class="aa-grid">' + field('idleMinutes', 'Sign out after inactivity (minutes, 0 = never)', 'number', 'min="0" max="1440" step="1"') + '</div>'
      + '<div class="aa-acts"><button type="button" class="aa-btn primary" data-sys-save="access">Save</button>'
      + '<button type="button" class="aa-btn danger" data-sys-signout>Sign out all users now</button>'
      + '<span class="aa-status">' + sess.users + ' user session' + (sess.users === 1 ? '' : 's') + ' open</span></div></section>'
      // network & limits
      + '<section class="aa-card" data-sys-card="limits"><h3>Network &amp; limits</h3><p>Apply to regular users’ requests (Send, runner, flows, monitors). Over the rate limit, Send is refused and runs slow down to the limit. Administrators are never limited.</p>'
      + sw('network.blockPrivate', 'Block private & local networks', 'localhost, 10.x, 172.16–31.x, 192.168.x, link-local and cloud metadata addresses.', s.network.blockPrivate)
      + field('network.allowHosts', 'Allowed hosts (one per line, *.example.com allowed; empty = any host)', 'textarea', 'spellcheck="false" placeholder="api.example.com\n*.staging.example.com"')
      + '<div class="aa-grid">' + field('rateLimitPerMinute', 'Requests per minute per user (0 = unlimited)', 'number', 'min="0" max="100000" step="1"')
      + field('maxResponseMB', 'Max response size (MB, 0 = default)', 'number', 'min="0" max="1024" step="0.5"')
      + field('maxTimeoutSeconds', 'Max timeout (seconds, 0 = no cap)', 'number', 'min="0" max="3600" step="1"') + '</div>'
      + '<div class="aa-acts"><button type="button" class="aa-btn primary" data-sys-save="limits">Save limits</button></div></section>'
      // logging + appearance
      + '<section class="aa-card" data-sys-card="logging"><h3>Logging</h3><p>Server-side logs.</p>'
      + sw('accessLog', 'Access log', 'Record every request to the server (Accounts › Access log).', s.accessLog)
      + sw('perfLog', 'Performance log', 'Per-request timing breakdown in the server console.', s.perfLog) + '</section>'
      + '<section class="aa-card" data-sys-card="appearance"><h3>Appearance</h3><p>Force one theme on every open window; the theme menu is hidden while it is forced.</p>'
      + '<div class="aa-grid"><label class="aa-f">Theme for everyone<select data-sys-theme>' + themeOptions(s.forceTheme) + '</select></label></div></section>';
    var focus = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute('data-sys-field') : null;
    var top = box.scrollTop;
    box.innerHTML = html;
    box.scrollTop = top;
    if (focus) { var f = box.querySelector('[data-sys-field="' + focus + '"]'); if (f) f.focus(); }
  }
  var CARD_FIELDS = {
    maintenance: ['maintenance.message', 'maintenance.startAt', 'maintenance.endAt', 'maintenance.noticeMinutes'],
    announcement: ['announcement.text', 'announcement.level'],
    access: ['idleMinutes'],
    limits: ['network.allowHosts', 'rateLimitPerMinute', 'maxResponseMB', 'maxTimeoutSeconds']
  };
  function setPath(o, path, v) {
    var ks = path.split('.'), last = ks.pop();
    ks.forEach(function (k) { o = o[k] = o[k] || {}; });
    o[last] = v;
  }
  function wire(path, v) {
    if (path === 'maintenance.startAt' || path === 'maintenance.endAt') return fromLocalInput(v);
    if (/^(maintenance\.noticeMinutes|idleMinutes|rateLimitPerMinute|maxResponseMB|maxTimeoutSeconds)$/.test(path)) return Number(v || 0);
    return v;
  }
  function sysPost(body, clearFields) {
    S.sysBusy = true; S.error = '';
    return request('POST', body, SYS_API).then(function (d) {
      (clearFields || []).forEach(function (f) { delete S.draft[f]; });
      take(d);
      if (body.action === 'signOutUsers' && window.AEWFeatures) window.AEWFeatures.notice('Signed out ' + (d.signedOut || 0) + ' user session' + (d.signedOut === 1 ? '' : 's') + '.');
    }).catch(function (e) { S.error = e.message || String(e); })
      .then(function () { S.sysBusy = false; renderSystemTab(); renderRows(); });
  }
  function saveCard(card, extra) {
    var set = {};
    (CARD_FIELDS[card] || []).forEach(function (f) { setPath(set, f, wire(f, val(f))); });
    if (extra) Object.keys(extra).forEach(function (k) { setPath(set, k, extra[k]); });
    return sysPost({ set: set }, CARD_FIELDS[card]);
  }
  function onSysClick(t) {
    var swb = t.closest('[data-sys-switch]');
    if (swb) {
      if (swb.disabled) return true;
      var path = swb.getAttribute('data-sys-switch'), set = {};
      setPath(set, path, !swb.classList.contains('on'));
      if (path === 'announcement.enabled' && !swb.classList.contains('on')) setPath(set, 'announcement.text', val('announcement.text'));
      sysPost({ set: set }, path === 'announcement.enabled' ? ['announcement.text'] : []);
      return true;
    }
    var save = t.closest('[data-sys-save]');
    if (save) {
      var card = save.getAttribute('data-sys-save');
      saveCard(card, card === 'announcement' ? { 'announcement.enabled': true } : null);
      return true;
    }
    var quick = t.closest('[data-sys-quick]');
    if (quick) {
      var q = quick.getAttribute('data-sys-quick');
      if (q === 'maint-now') saveCard('maintenance', { 'maintenance.enabled': true, 'maintenance.startAt': '' });
      else sysPost({ set: { maintenance: { enabled: false } } }, []);
      return true;
    }
    var out = t.closest('[data-sys-signout]');
    if (out) {
      if (Date.now() - S.confirmOut > 4000) {
        S.confirmOut = Date.now(); out.classList.add('confirm'); out.textContent = 'Click again to sign everyone out';
        setTimeout(function () { if (out.isConnected) { out.classList.remove('confirm'); out.textContent = 'Sign out all users now'; } }, 4000);
      } else { S.confirmOut = 0; sysPost({ action: 'signOutUsers' }, []); }
      return true;
    }
    return false;
  }

  /* ------------------------------------------------------------------ V112: Users tab */
  function loadUsers() {
    return request('GET', null, USERS_API).then(function (d) {
      S.users = d.users || []; S.me = d.me; S.uloaded = Date.now(); S.error = '';
      S.invites = d.invites || [];
      var ids = {}; S.users.forEach(function (u) { ids[u.id] = 1; });
      Object.keys(S.usel).forEach(function (k) { if (!ids[k]) delete S.usel[k]; });
    }).catch(function (e) { S.error = e.message || String(e); }).then(renderUsersTab);
  }
  function hue(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function initials(u) {
    var n = String(u.display_name || u.username || '?').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').split(/[\s._-]+/).map(function (w) { return w.replace(/[^\p{L}\p{N}]/gu, ''); }).filter(Boolean);
    if (!n.length) return '?';
    return (n[0][0] + (n.length > 1 ? n[n.length - 1][0] : '')).toUpperCase();
  }
  function userFilter(u) {
    switch (S.uf) {
      case 'admins': return u.role === 'admin';
      case 'online': return u.online;
      case 'disabled': return !u.enabled;
      case 'attention': return !!(u.lockedFor || u.mustChangePassword || u.failures);
      default: return true;
    }
  }
  function userMatches(u) {
    if (!S.uq) return true;
    var hay = (u.username + ' ' + (u.display_name || '')).toLowerCase();
    return S.uq.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  }
  function byId(id) { return (S.users || []).filter(function (u) { return u.id === id; })[0] || null; }
  function genPassword() {
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789', out = '', r = new Uint32Array(14);
    (window.crypto || window.msCrypto).getRandomValues(r);
    for (var i = 0; i < r.length; i++) out += abc[r[i] % abc.length];
    return out.slice(0, 4) + '-' + out.slice(4, 9) + '-' + out.slice(9);
  }
  function ufield(name, label, input, help, cls) {
    var bad = S.uerr && S.uerr.field === name;
    return '<label class="aa-f' + (bad ? ' bad' : '') + (cls ? ' ' + cls : '') + '">' + esc(label) + input + (bad ? '<span class="aa-ferr">' + esc(S.uerr.msg) + '</span>' : (help ? '<span class="aa-d" style="font-size:11px;color:var(--fg3)">' + esc(help) + '</span>' : '')) + '</label>';
  }
  function inviteFormHtml() {
    var f = S.uform;
    var html = '<section class="aa-uform" data-u-form><h3>Invite someone</h3><p>They open the link, choose their password (and username, if you leave it empty) and are signed in. The link works once.</p>'
      + '<div class="aa-grid">'
      + ufield('inviteUsername', 'Username (optional)', '<input data-u-field="username" autocomplete="off" spellcheck="false" maxlength="32" value="' + esc(f.username || '') + '" placeholder="they choose">')
      + ufield('displayName', 'Display name (optional)', '<input data-u-field="displayName" autocomplete="off" maxlength="80" value="' + esc(f.displayName || '') + '">')
      + ufield('inviteRole', 'Role', '<select data-u-field="role"><option value="user"' + (f.role !== 'admin' ? ' selected' : '') + '>User</option><option value="admin"' + (f.role === 'admin' ? ' selected' : '') + '>Administrator</option></select>')
      + ufield('days', 'Link valid for', '<select data-u-field="days">' + [1, 3, 7, 14, 30].map(function (d) { return '<option value="' + d + '"' + (String(f.days || 7) === String(d) ? ' selected' : '') + '>' + d + ' day' + (d === 1 ? '' : 's') + '</option>'; }).join('') + '</select>')
      + '</div>'
      + (S.uerr && !S.uerr.field ? '<div class="aa-err" role="alert">' + esc(S.uerr.msg) + '</div>' : '')
      + (S.invLink ? '<div class="aa-link-out"><input readonly data-u-invlink value="' + esc(S.invLink) + '"><button type="button" class="aa-btn primary" data-u-copylink>Copy link</button></div><div class="aa-acts"><button type="button" class="aa-btn" data-u-cancel>Done</button></div>'
          : '<div class="aa-acts"><button type="button" class="aa-btn primary" data-u-invite-go' + (S.ubusy ? ' disabled' : '') + '>Create invitation link</button><button type="button" class="aa-btn" data-u-cancel>Cancel</button></div>');
    return html + '</section>';
  }
  function signInsHtml(u) {
    var list = u.signIns || [];
    if (!list.length) return '';
    return '<div class="aa-signins"><h4>Recent sign-ins</h4>' + list.map(function (e) {
      return '<div><i class="' + (e.ok ? '' : 'bad') + '">' + (e.ok ? 'Signed in' : 'Failed') + '</i><span>' + esc(ago(e.at)) + '</span><span>' + esc(e.ip || '') + '</span><em title="' + esc(e.agent || '') + '">' + esc(browserOf(e.agent)) + '</em></div>';
    }).join('') + '</div>';
  }
  function browserOf(a) {
    a = String(a || '');
    var b = /Edg\//.test(a) ? 'Edge' : /OPR\//.test(a) ? 'Opera' : /Chrome\//.test(a) ? 'Chrome' : /Firefox\//.test(a) ? 'Firefox' : /Safari\//.test(a) ? 'Safari' : (a ? a.split(' ')[0] : '');
    var o = /Windows/.test(a) ? 'Windows' : /Mac OS X/.test(a) ? 'macOS' : /Android/.test(a) ? 'Android' : /iPhone|iPad/.test(a) ? 'iOS' : /Linux/.test(a) ? 'Linux' : '';
    return [b, o].filter(Boolean).join(' · ');
  }
  function formHtml() {
    if (S.uedit === 'invite') return inviteFormHtml();
    var isNew = S.uedit === 'new', u = isNew ? null : byId(S.uedit), f = S.uform;
    if (!isNew && !u) return '';
    var self = u && u.isSelf;
    var pwHelp = isNew ? 'At least 8 characters. Share it with the person safely.' : 'Leave empty to keep the current password. Setting one signs this user out everywhere.';
    var html = '<section class="aa-uform" data-u-form><h3>' + (isNew ? 'New user' : 'Edit ' + esc(u.display_name || u.username)) + '</h3>'
      + '<p>' + (isNew ? 'They sign in with this username and password.' : '@' + esc(u.username) + ' · created ' + esc(ago(u.created_at))) + '</p>'
      + '<div class="aa-grid">'
      + (isNew ? ufield('username', 'Username', '<input data-u-field="username" autocomplete="off" spellcheck="false" maxlength="32" value="' + esc(f.username || '') + '" placeholder="e.g. linh.nguyen">', '3–32 letters, digits, dot, dash or underscore.') : '')
      + ufield('displayName', 'Display name', '<input data-u-field="displayName" autocomplete="off" maxlength="80" value="' + esc(f.displayName || '') + '" placeholder="' + esc(isNew ? 'Linh Nguyen' : u.username) + '">')
      + ufield('role', 'Role', '<select data-u-field="role"' + (self ? ' disabled' : '') + '><option value="user"' + (f.role !== 'admin' ? ' selected' : '') + '>User</option><option value="admin"' + (f.role === 'admin' ? ' selected' : '') + '>Administrator</option></select>',
        self ? 'You can\'t change your own role.' : (f.role === 'admin' ? 'Full access, including this panel.' : 'Works in their own workspace.'))
      + ufield('password', isNew ? 'Password' : 'New password', '<span class="aa-pw"><input data-u-field="password" type="' + (S.ushow ? 'text' : 'password') + '" autocomplete="new-password" spellcheck="false" maxlength="256" value="' + esc(f.password || '') + '">'
        + '<button type="button" class="aa-btn" data-u-gen title="Generate a strong password">Generate</button>'
        + '<button type="button" class="aa-btn" data-u-show>' + (S.ushow ? 'Hide' : 'Show') + '</button>'
        + (f.password && S.ushow ? '<button type="button" class="aa-btn" data-u-copy>Copy</button>' : '') + '</span>', pwHelp, 'aa-wide')
      + '</div>'
      + (self ? '' : '<label class="aa-check"><input type="checkbox" data-u-field="mustChange"' + (f.mustChange ? ' checked' : '') + '> Ask for a new password at the next sign-in</label>')
      + (!isNew && !self ? '<label class="aa-check"><input type="checkbox" data-u-field="enabled"' + (f.enabled ? ' checked' : '') + '> Account enabled <span style="color:var(--fg3)">— disabled accounts can\'t sign in and are signed out at once</span></label>' : '')
      + (S.uerr && !S.uerr.field ? '<div class="aa-err" role="alert">' + esc(S.uerr.msg) + '</div>' : '')
      + '<div class="aa-acts"><button type="button" class="aa-btn primary" data-u-save' + (S.ubusy ? ' disabled' : '') + '>' + (isNew ? 'Create user' : 'Save changes') + '</button>'
      + '<button type="button" class="aa-btn" data-u-cancel>Cancel</button></div>';
    if (!isNew) html += signInsHtml(u);
    if (!isNew && !self) {
      html += '<div class="aa-danger"><span>Delete this account — it can no longer sign in.</span>'
        + '<label class="aa-check" style="margin:0"><input type="checkbox" data-u-field="withData"' + (f.withData ? ' checked' : '') + '> also delete their collections, requests, environments, history and runs</label>'
        + (S.uconfirmDel ? '<input data-u-field="confirm" placeholder="Type ' + esc(u.username) + '" autocomplete="off" spellcheck="false" value="' + esc(f.confirm || '') + '">'
          + '<button type="button" class="aa-btn danger confirm" data-u-delete-go' + ((f.confirm || '').trim() === u.username ? '' : ' disabled') + '>Delete ' + esc(u.username) + '</button>'
          : '<button type="button" class="aa-btn danger" data-u-delete>Delete user…</button>')
        + '</div>';
    }
    return html + '</section>';
  }
  function rowUser(u) {
    var badges = [];
    if (u.isSelf) badges.push('<span class="aa-badge">You</span>');
    if (u.role === 'admin') badges.push('<span class="aa-badge admin">Admin</span>');
    if (!u.enabled) badges.push('<span class="aa-badge bad">Disabled</span>');
    if (u.lockedFor) badges.push('<span class="aa-badge bad" title="Too many failed sign-ins">Locked ' + Math.ceil(u.lockedFor / 60) + ' min</span>');
    else if (u.failures) badges.push('<span class="aa-badge warn">' + u.failures + ' failed sign-in' + (u.failures === 1 ? '' : 's') + '</span>');
    if (u.mustChangePassword) badges.push('<span class="aa-badge warn">Must change password</span>');
    var activity = u.online ? '<span class="aa-badge ok">Online</span>' + (u.sessions > 1 ? ' ' + u.sessions + ' windows' : '')
      : (u.sessions ? 'Signed in · ' + esc(ago(u.lastActive)) : '<span style="color:var(--fg3)">Signed out</span>');
    return '<tr class="' + (u.enabled ? '' : 'disabled') + (S.uedit === u.id ? ' editing' : '') + '" data-u-row="' + esc(u.id) + '">'
      + '<td class="ck"><input type="checkbox" data-u-sel="' + esc(u.id) + '" aria-label="Select ' + esc(u.username) + '"' + (S.usel[u.id] ? ' checked' : '') + '></td>'
      + '<td><div class="aa-who"><span class="aa-av" style="background:hsl(' + hue(u.username) + ' 55% 45%)">' + esc(initials(u)) + (u.online ? '<i title="Online"></i>' : '') + '</span>'
      + '<span style="min-width:0"><b>' + esc(u.display_name || u.username) + '</b><small>@' + esc(u.username) + '</small><div>' + badges.join('') + '</div></span></div></td>'
      + '<td>' + activity + '</td>'
      + '<td class="hide-sm">' + (u.last_login_at ? esc(ago(u.last_login_at)) : '<span style="color:var(--fg3)">never</span>') + '</td>'
      + '<td class="hide-sm">' + (u.collectionCount || 0) + ' collection' + (u.collectionCount === 1 ? '' : 's') + '<br><span style="color:var(--fg3)">' + (u.requestCount || 0) + ' request' + (u.requestCount === 1 ? '' : 's') + '</span></td>'
      + '<td><div class="aa-uacts">'
      + '<button type="button" class="aa-link" data-u-edit="' + esc(u.id) + '">Edit</button>'
      + (u.isSelf ? '' : '<button type="button" class="aa-link" data-u-view="' + esc(u.id) + '" title="Open their workspace read-only">View</button>')
      + (u.sessions && !u.isSelf ? '<button type="button" class="aa-link" data-u-signout="' + esc(u.id) + '">Sign out</button>' : '')
      + (u.lockedFor || u.failures ? '<button type="button" class="aa-link" data-u-unlock="' + esc(u.id) + '">Unlock</button>' : '')
      + '</div></td></tr>';
  }
  function renderUsersTab() {
    var box = S.root && S.root.querySelector('.aa-users'); if (!box) return;
    if (S.tab !== 'users') return;
    if (!S.users) { box.innerHTML = '<div class="aa-empty">' + (S.error ? esc(S.error) : 'Loading…') + '</div>'; return; }
    var all = S.users, count = function (f) { var was = S.uf; S.uf = f; var n = all.filter(userFilter).length; S.uf = was; return n; };
    var pills = [['all', 'All'], ['admins', 'Admins'], ['online', 'Online'], ['disabled', 'Disabled'], ['attention', 'Needs attention']];
    var list = all.filter(userFilter).filter(userMatches);
    var focus = document.activeElement && box.contains(document.activeElement) ? (document.activeElement.getAttribute('data-u-field') || (document.activeElement.classList.contains('aa-usearch') ? '@search' : null)) : null;
    var caret = focus && document.activeElement.selectionStart;
    var top = box.scrollTop;
    box.innerHTML = (S.error ? '<div class="aa-err" role="alert">' + esc(S.error) + '</div>' : '')
      + (S.unotice ? '<div class="aa-ok" role="status">' + esc(S.unotice) + '</div>' : '')
      + '<div class="aa-utool"><input class="aa-usearch" type="search" placeholder="Search by name or username…" aria-label="Search users" autocomplete="off" spellcheck="false" value="' + esc(S.uq) + '">'
      + '<span class="aa-pills">' + pills.map(function (p) { return '<button type="button" data-u-filter="' + p[0] + '" class="' + (S.uf === p[0] ? 'on' : '') + '">' + p[1] + '<em>' + count(p[0]) + '</em></button>'; }).join('') + '</span>'
      + '<span style="flex:1"></span><button type="button" class="aa-btn" data-u-csv title="Download the list as CSV">Export CSV</button>'
      + '<button type="button" class="aa-btn" data-u-invite>Invite…</button><button type="button" class="aa-btn primary" data-u-new>+ New user</button></div>'
      + bulkHtml()
      + (S.uedit ? formHtml() : '')
      + invitesHtml()
      + (list.length ? '<table class="aa-utable"><thead><tr><th class="ck"><input type="checkbox" data-u-selall aria-label="Select all shown"' + (list.every(function (u) { return S.usel[u.id]; }) ? ' checked' : '') + '></th><th>User</th><th>Activity</th><th class="hide-sm">Last sign-in</th><th class="hide-sm">Workspace</th><th></th></tr></thead><tbody>'
        + list.map(rowUser).join('') + '</tbody></table>'
        : '<div class="aa-empty">' + (S.uq || S.uf !== 'all' ? 'No user matches.' : 'No users yet.') + '</div>');
    box.scrollTop = top;
    if (focus) {
      var el = focus === '@search' ? box.querySelector('.aa-usearch') : box.querySelector('[data-u-field="' + focus + '"]');
      if (el) { el.focus(); try { if (caret != null) el.setSelectionRange(caret, caret); } catch (_) { } }
    }
  }
  function selectedIds() { return Object.keys(S.usel).filter(function (k) { return S.usel[k]; }); }
  function bulkHtml() {
    var n = selectedIds().length; if (!n) return '';
    return '<div class="aa-bulk" role="toolbar" aria-label="Selected users"><b>' + n + ' selected</b>'
      + '<button type="button" class="aa-btn" data-u-bulk="signOut">Sign out</button><button type="button" class="aa-btn" data-u-bulk="disable">Disable</button>'
      + '<button type="button" class="aa-btn" data-u-bulk="enable">Enable</button><button type="button" class="aa-btn" data-u-bulk="unlock">Unlock</button>'
      + (S.bulkConfirm ? '<label class="aa-check" style="margin:0 4px"><input type="checkbox" data-u-bulkdata' + (S.bulkData ? ' checked' : '') + '> with their workspace data</label><button type="button" class="aa-btn danger confirm" data-u-bulk="delete">Delete ' + n + ' account' + (n === 1 ? '' : 's') + '</button>'
        : '<button type="button" class="aa-btn danger" data-u-bulkdel>Delete…</button>')
      + '<span style="flex:1"></span><button type="button" class="aa-link" data-u-clear>Clear selection</button></div>';
  }
  function invitesHtml() {
    var list = S.invites || []; if (!list.length) return '';
    return '<div class="aa-invites"><h4>Pending invitations</h4>' + list.map(function (i) {
      return '<div class="aa-inv"><span>' + (i.username ? '<b>' + esc(i.username) + '</b>' : 'Anyone with the link') + ' · ' + esc(i.role === 'admin' ? 'administrator' : 'user')
        + ' · ' + (i.expired ? '<span style="color:var(--err,#f0483e)">expired</span>' : 'until ' + esc(new Date(i.expiresAt).toLocaleString())) + ' · by ' + esc(i.createdBy || '') + '</span>'
        + '<button type="button" class="aa-link danger" data-u-revoke="' + esc(i.id) + '">Revoke</button></div>';
    }).join('') + '</div>';
  }
  function downloadCsv() {
    var cols = [['username', 'Username'], ['display_name', 'Display name'], ['role', 'Role'], ['enabled', 'Enabled'], ['online', 'Online'],
      ['sessions', 'Open windows'], ['last_login_at', 'Last sign-in'], ['lastActive', 'Last active'], ['collectionCount', 'Collections'],
      ['requestCount', 'Requests'], ['mustChangePassword', 'Must change password'], ['created_at', 'Created']];
    var q = function (v) { v = v == null ? '' : String(v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var rows = [cols.map(function (c) { return c[1]; }).join(',')].concat((S.users || []).filter(userFilter).filter(userMatches).map(function (u) {
      return cols.map(function (c) { return q(u[c[0]]); }).join(',');
    }));
    var blob = new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'users-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function openForm(id) {
    S.uedit = id; S.uerr = null; S.ushow = false; S.uconfirmDel = false; S.unotice = ''; S.invLink = null;
    if (id === 'new') S.uform = { role: 'user', mustChange: true };
    else if (id === 'invite') S.uform = { role: 'user', days: 7 };
    else { var u = byId(id); S.uform = { displayName: u.display_name || '', role: u.role, enabled: u.enabled, mustChange: !!u.mustChangePassword }; }
    renderUsersTab();
    var first = S.root.querySelector('[data-u-form] input'); if (first) first.focus();
  }
  function usersPost(body) {
    S.ubusy = true; S.uerr = null; renderUsersTab();
    return fetch(USERS_API, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d.__status = r.status; return d; }); })
      .then(function (d) { S.ubusy = false; if (!d.ok) { S.uerr = { field: d.field || null, msg: d.error || ('HTTP ' + d.__status) }; renderUsersTab(); throw d; } return d; },
        function (e) { S.ubusy = false; if (!e || !e.__status) { S.uerr = { field: null, msg: 'Could not reach the server.' }; renderUsersTab(); } throw e; });
  }
  function saveForm() {
    var f = S.uform, isNew = S.uedit === 'new', u = isNew ? null : byId(S.uedit), body;
    if (isNew) body = { username: (f.username || '').trim(), displayName: (f.displayName || '').trim(), role: f.role || 'user', password: f.password || '', mustChangePassword: !!f.mustChange };
    else {
      body = { id: u.id, displayName: (f.displayName || '').trim() };
      if (!u.isSelf) { body.role = f.role; body.enabled = !!f.enabled; body.mustChangePassword = !!f.mustChange; }
      if (f.password) body.password = f.password;
    }
    usersPost(body).then(function (d) {
      var name = isNew ? body.username : (u.display_name || u.username);
      S.unotice = isNew ? 'Created ' + name + '.' + (body.mustChangePassword ? ' They choose their own password at the first sign-in.' : '')
        : 'Saved ' + name + '.' + (d.sessionsEnded ? ' Signed out of ' + d.sessionsEnded + ' window' + (d.sessionsEnded === 1 ? '' : 's') + '.' : '');
      S.uedit = null; S.uform = {}; S.ushow = false;
      return loadUsers();
    }, function () { });
  }
  function onUsersClick(t) {
    if (!t.closest('.aa-users')) return false;
    var b;
    if ((b = t.closest('[data-u-filter]'))) { S.uf = b.getAttribute('data-u-filter'); renderUsersTab(); return true; }
    if (t.closest('[data-u-new]')) { openForm('new'); return true; }
    if (t.closest('[data-u-invite]')) { openForm('invite'); return true; }
    if (t.closest('[data-u-csv]')) { downloadCsv(); return true; }
    if ((b = t.closest('[data-u-sel]'))) { S.usel[b.getAttribute('data-u-sel')] = b.checked; S.bulkConfirm = false; renderUsersTab(); return true; }
    if ((b = t.closest('[data-u-selall]'))) {
      var shown = (S.users || []).filter(userFilter).filter(userMatches);
      shown.forEach(function (u) { S.usel[u.id] = b.checked; }); S.bulkConfirm = false; renderUsersTab(); return true;
    }
    if (t.closest('[data-u-clear]')) { S.usel = {}; S.bulkConfirm = false; renderUsersTab(); return true; }
    if (t.closest('[data-u-bulkdel]')) { S.bulkConfirm = true; S.bulkData = false; renderUsersTab(); return true; }
    if ((b = t.closest('[data-u-bulkdata]'))) { S.bulkData = b.checked; return true; }
    if ((b = t.closest('[data-u-bulk]'))) {
      var act = b.getAttribute('data-u-bulk'), ids = selectedIds();
      usersPost({ bulk: { action: act, ids: ids, withData: act === 'delete' && S.bulkData } }).then(function (d) {
        var skipped = Object.keys(d.results || {}).filter(function (k) { return d.results[k] !== 'ok'; }).map(function (k) { var u = byId(k); return (u ? u.username : k) + ': ' + d.results[k]; });
        S.unotice = ({ signOut: 'Signed out', disable: 'Disabled', enable: 'Enabled', unlock: 'Unlocked', delete: 'Deleted' }[act]) + ' ' + d.done + ' account' + (d.done === 1 ? '' : 's') + '.' + (skipped.length ? ' Skipped — ' + skipped.join('; ') : '');
        S.usel = {}; S.bulkConfirm = false; return loadUsers();
      }, function () { });
      return true;
    }
    if (t.closest('[data-u-invite-go]')) {
      var f = S.uform;
      usersPost({ invite: { username: (f.username || '').trim(), displayName: (f.displayName || '').trim(), role: f.role || 'user', days: Number(f.days || 7) } }).then(function (d) {
        S.invLink = location.origin + d.path; renderUsersTab(); loadUsers();
        var i = S.root.querySelector('[data-u-invlink]'); if (i) { i.focus(); i.select(); }
      }, function () { });
      return true;
    }
    if (t.closest('[data-u-copylink]')) {
      (navigator.clipboard ? navigator.clipboard.writeText(S.invLink || '') : Promise.reject()).then(function () { S.unotice = 'Invitation link copied.'; renderUsersTab(); },
        function () { var i = S.root.querySelector('[data-u-invlink]'); if (i) { i.select(); try { document.execCommand('copy'); } catch (_) { } } });
      return true;
    }
    if ((b = t.closest('[data-u-revoke]'))) {
      usersPost({ revokeInvite: b.getAttribute('data-u-revoke') }).then(function () { S.unotice = 'Invitation revoked — the link no longer works.'; return loadUsers(); }, function () { });
      return true;
    }
    if ((b = t.closest('[data-u-edit]'))) { openForm(b.getAttribute('data-u-edit')); return true; }
    if (t.closest('[data-u-cancel]')) { S.uedit = null; S.uerr = null; renderUsersTab(); return true; }
    if (t.closest('[data-u-save]')) { saveForm(); return true; }
    if (t.closest('[data-u-gen]')) { S.uform.password = genPassword(); S.ushow = true; S.uerr = null; if (S.uedit !== 'new') S.uform.mustChange = true; renderUsersTab(); return true; }
    if (t.closest('[data-u-show]')) { S.ushow = !S.ushow; renderUsersTab(); return true; }
    if (t.closest('[data-u-copy]')) {
      var pw = S.uform.password || '';
      (navigator.clipboard ? navigator.clipboard.writeText(pw) : Promise.reject()).then(function () { S.unotice = 'Password copied.'; renderUsersTab(); }, function () { });
      return true;
    }
    if (t.closest('[data-u-delete]')) { S.uconfirmDel = true; S.uform.confirm = ''; renderUsersTab(); var i = S.root.querySelector('[data-u-field="confirm"]'); if (i) i.focus(); return true; }
    if ((b = t.closest('[data-u-delete-go]'))) {
      if (b.disabled) return true;
      var u = byId(S.uedit);
      var withData = !!S.uform.withData;
      usersPost({ delete: u.id, confirm: (S.uform.confirm || '').trim(), withData: withData }).then(function (d) {
        S.unotice = 'Deleted ' + u.username + (withData ? ' and their workspace (' + (d.removedRows || 0) + ' rows).' : '. Their collections stay in the database.'); S.uedit = null; S.uform = {}; return loadUsers();
      }, function () { });
      return true;
    }
    if ((b = t.closest('[data-u-signout]'))) {
      var su = byId(b.getAttribute('data-u-signout'));
      usersPost({ action: 'signOut', id: su.id }).then(function (d) {
        S.unotice = 'Signed ' + (su.display_name || su.username) + ' out of ' + (d.signedOut || 0) + ' window' + (d.signedOut === 1 ? '' : 's') + '.'; return loadUsers();
      }, function () { });
      return true;
    }
    if ((b = t.closest('[data-u-unlock]'))) {
      var lu = byId(b.getAttribute('data-u-unlock'));
      usersPost({ action: 'unlock', id: lu.id }).then(function () { S.unotice = (lu.display_name || lu.username) + ' can sign in again.'; return loadUsers(); }, function () { });
      return true;
    }
    if ((b = t.closest('[data-u-view]'))) {
      var vid = b.getAttribute('data-u-view');
      close();
      var x = document.createElement('button'); x.hidden = true; x.setAttribute('data-admin-view', vid);
      document.body.appendChild(x); x.click(); x.remove();
      return true;
    }
    return false;
  }
  function onUsersInput(e) {
    var t = e.target;
    if (t.classList && t.classList.contains('aa-usearch')) { S.uq = t.value.trim().toLowerCase(); renderUsersTab(); return true; }
    var f = t.getAttribute && t.getAttribute('data-u-field');
    if (!f) return false;
    S.uform[f] = t.type === 'checkbox' ? t.checked : t.value;
    if (f === 'confirm') {            // in place: a re-render here would swallow the click on "Delete"
      var go = S.root.querySelector('[data-u-delete-go]'), u = byId(S.uedit);
      if (go && u) go.disabled = t.value.trim() !== u.username;
      return true;
    }
    if (e.type === 'change' && (t.type === 'checkbox' || t.tagName === 'SELECT')) renderUsersTab();
    return true;
  }

  /* ------------------------------------------------------------------ events */
  function onClick(e) {
    var t = e.target;
    if (t === S.root) { close(); return; }
    var tab = t.closest('[data-aa-tab]');
    if (tab) { S.tab = tab.getAttribute('data-aa-tab'); render(); if (S.tab === 'users' && (!S.users || Date.now() - S.uloaded > 3000)) loadUsers(); return; }
    if (onUsersClick(t)) return;
    if (onSysClick(t)) return;
    var tg = t.closest('[data-aa-toggle]');
    if (tg) {
      if (tg.disabled || S.busy.has(tg.getAttribute('data-aa-toggle'))) return;
      var key = tg.getAttribute('data-aa-toggle');
      toggle(key, !tg.classList.contains('on'));
      return;
    }
    if (t.closest('[data-aa-close]')) { close(); return; }
    var nav = t.closest('[data-aa-nav]');
    if (nav) {
      var sec = S.root.querySelector('#aa-g-' + CSS.escape(nav.getAttribute('data-aa-nav')));
      if (sec) sec.scrollIntoView({ block: 'start', behavior: 'smooth' });
      return;
    }
    if (t.closest('[data-aa-bypass]')) { send({ adminBypass: !(S.data && S.data.adminBypass) }, []); return; }
    var allOn = t.closest('[data-aa-allon]');
    if (allOn) {
      var off = S.disabled.size;
      if (!off) { flash(allOn, 'Every feature is already on'); return; }
      // two-step confirm inside the panel (a separate dialog would open underneath this overlay)
      if (!allOn.classList.contains('confirm')) {
        allOn.classList.add('confirm', 'primary');
        allOn.textContent = 'Click again: turn ' + off + ' back on';
        clearTimeout(allOn._t);
        allOn._t = setTimeout(function () { allOn.classList.remove('confirm', 'primary'); allOn.textContent = 'Turn everything back on'; }, 4000);
        return;
      }
      clearTimeout(allOn._t);
      allOn.classList.remove('confirm', 'primary'); allOn.textContent = 'Turn everything back on';
      send({ enableAll: true }, []);
      return;
    }
    if (t.closest('#aewAdminAccessLog')) { runMenu('menuAccessLog'); }
  }
  function flash(btn, text) {
    var was = btn.textContent; btn.textContent = text;
    setTimeout(function () { btn.textContent = was; }, 1600);
  }
  /* Users / Access log are the runtime's own dialogs: close this panel and fire their menu item. */
  function runMenu(id) {
    close();
    var b = document.createElement('button'); b.id = id; b.hidden = true;
    document.body.appendChild(b); b.click(); b.remove();
  }
  function onKey(e) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (S.tab === 'users' && S.uedit) { S.uedit = null; S.uerr = null; renderUsersTab(); return; }   // closes the form first
      close();
    }
    if (e.key === 'Enter' && e.target && e.target.getAttribute && e.target.getAttribute('data-u-field') && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox') {
      e.preventDefault(); if (e.target.getAttribute('data-u-field') === 'confirm') { var g = S.root.querySelector('[data-u-delete-go]'); if (g && !g.disabled) g.click(); } else saveForm();
    }
  }
  var searchTimer = 0;
  function onInput(e) {
    if (onUsersInput(e)) return;
    var f = e.target.getAttribute && e.target.getAttribute('data-sys-field');
    if (f) { S.draft[f] = e.target.value; return; }
    if (e.target.hasAttribute && e.target.hasAttribute('data-sys-theme')) { if (e.type === 'change') sysPost({ set: { forceTheme: e.target.value } }, []); return; }
    if (!e.target.classList.contains('aa-search')) return;
    clearTimeout(searchTimer);
    var v = e.target.value;
    searchTimer = setTimeout(function () { S.q = v.trim().toLowerCase(); renderRows(); }, 80);
  }

  /* ------------------------------------------------------------------ open / close */
  function open(opts) {
    if (opts && opts.tab) S.tab = opts.tab;
    ensureStyles();
    if (S.open && S.root) { render(); if (S.tab === 'features') S.root.querySelector('.aa-search').focus(); if (S.tab === 'users') loadUsers(); return; }
    S.open = true;
    S.root = shell();
    document.body.appendChild(S.root);
    S.root.addEventListener('click', onClick);
    S.root.addEventListener('keydown', onKey);
    S.root.addEventListener('input', onInput);
    S.root.addEventListener('change', onInput);
    if (window.AEWFeatures) {
      S.offLive = window.AEWFeatures.onLive(renderLive);
      // another admin (or another tab) changed something: show it here too
      S.offChange = window.AEWFeatures.onChange(function (_api, source) { if (source !== 'admin') load(); });
    }
    render();
    load();
    if (S.tab === 'users') loadUsers();
    // V112: who is online changes by itself — refresh the list while it is shown and no form is open
    S.uTimer = setInterval(function () { if (S.open && S.tab === 'users' && !S.uedit && !S.ubusy && document.visibilityState === 'visible') loadUsers(); }, 15000);
    setTimeout(function () { var s = S.root && S.root.querySelector(S.tab === 'users' ? '.aa-usearch' : '.aa-search'); if (s) s.focus(); }, 30);
  }
  function close() {
    if (!S.open) return;
    S.open = false;
    clearInterval(S.uTimer);
    S.uedit = null; S.uerr = null; S.unotice = ''; S.uform = {};
    if (S.offLive) S.offLive(); if (S.offChange) S.offChange();
    S.offLive = S.offChange = null;
    if (S.root) S.root.remove();
    S.root = null;
    if (/(^|[#&])admin(=|&|$)/.test(location.hash.slice(1))) history.replaceState(null, '', location.pathname + location.search);
  }

  window.AEWFeatureAdmin = { open: open, close: close, get isOpen() { return S.open; } };
})();
