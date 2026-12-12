/* Engineering Center › Network timeline (V74): pick any captured request, not only the last one.
 *
 * The panel showed the timeline of the LAST request only (out of the up to 200 the server keeps per user).
 * Above it there is now the list of captured requests — newest first, with method, URL, status, time and
 * a filter — and choosing one shows its DNS / connect-TLS / TTFB / download bars and network details.
 * New requests are picked up every 3 s while the panel is open (only the new ones: /api/console?after=<id>).
 */
(function () {
  'use strict';
  if (window.AEWDebuggerView) return;
  const state = { entries: [], last: 0, selected: null, filter: '', timer: 0, loading: false };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // the same tones as the rest of the Engineering Center (status.ts): ok · warn · error · neutral
  const tone = e => e.error ? 'error' : (e.status >= 500 ? 'error' : e.status >= 400 ? 'warn' : e.status >= 300 ? 'neutral' : 'ok');
  function panel() {
    return [...document.querySelectorAll('.engineering-overlay .eng-stack')].find(s => s.offsetParent && [...s.querySelectorAll(':scope > .eng-actions button')].some(b => /Refresh timeline/.test(b.textContent)));
  }
  async function load(full) {
    if (state.loading) return; state.loading = true;
    try {
      const r = await fetch('/api/console?after=' + (full ? 0 : state.last), { credentials: 'same-origin' });
      const d = await r.json();
      const fresh = (d.entries || d.items || []).filter(e => e && e.id != null);
      if (full) state.entries = fresh; else if (fresh.length) state.entries = state.entries.concat(fresh.filter(e => !state.entries.some(x => x.id === e.id)));
      if (state.entries.length > 200) state.entries = state.entries.slice(-200);
      state.last = Math.max(state.last, d.last || 0, ...state.entries.map(e => e.id));
      if (state.selected == null || full) state.selected = state.entries.length ? state.entries[state.entries.length - 1].id : null;
      render();
    } catch (_) { } finally { state.loading = false; }
  }
  function bars(e) {
    return (e.timeline || []).flatMap(hop => [['DNS', hop.dnsMs], ['Connect/TLS', hop.connectMs], ['TTFB', hop.ttfbMs], ['Download', hop.downloadMs]])
      .map(([label, v]) => '<div><span>' + label + '</span><i style="width:' + Math.max(3, Math.min(100, Number(v) || 0)) + '%"></i><b>' + (v == null ? '—' : v) + ' ms</b></div>').join('');
  }
  function render() {
    const p = panel(); if (!p) return;
    let box = p.querySelector(':scope > .eng-dbg');
    if (!box) {
      box = document.createElement('div'); box.className = 'eng-dbg';
      box.innerHTML = '<div class="eng-dbg-head"><input type="search" class="field" placeholder="Filter — method, URL, status…" spellcheck="false"><span class="eng-dbg-count"></span></div><div class="eng-dbg-list" role="listbox" aria-label="Captured requests"></div><div class="eng-dbg-detail"></div>';
      p.querySelector(':scope > .eng-actions').after(box);
      box.querySelector('input').addEventListener('input', e => { state.filter = e.target.value; render(); });
      box.querySelector('.eng-dbg-list').addEventListener('click', e => { const row = e.target.closest('[data-id]'); if (row) { state.selected = +row.dataset.id; render(); } });
      p.classList.add('eng-dbg-on');                       // hide the panel's own "latest only" view
    }
    const words = state.filter.toLowerCase().split(/\s+/).filter(Boolean);
    const list = state.entries.slice().reverse().filter(e => { const h = (e.method + ' ' + e.url + ' ' + (e.status || 'error')).toLowerCase(); return words.every(w => h.includes(w)); });
    const count = box.querySelector('.eng-dbg-count'), countText = list.length + ' of ' + state.entries.length + ' captured requests';
    if (count.textContent !== countText) count.textContent = countText;
    const html = list.map(e => '<div role="option" data-id="' + e.id + '" aria-selected="' + (e.id === state.selected) + '" class="eng-dbg-row' + (e.id === state.selected ? ' on' : '') + '"><em data-tone="' + tone(e) + '">' + (e.error ? 'ERR' : esc(e.status)) + '</em><b>' + esc(e.method) + '</b><span>' + esc(e.url) + '</span><small>' + esc(e.time != null ? e.time + ' ms' : '') + '</small></div>').join('') || '<div class="eng-empty">Send a request to capture its network timeline.</div>';
    const listEl = box.querySelector('.eng-dbg-list'); if (listEl.innerHTML !== html) listEl.innerHTML = html;
    const sel = state.entries.find(e => e.id === state.selected);
    const detail = sel ? '<div class="eng-summary" data-tone="' + (sel.error ? 'error' : tone(sel)) + '"><b>' + esc(sel.method) + ' ' + esc(sel.url) + '</b><span>' + (sel.error ? esc(sel.error) : 'HTTP ' + esc(sel.status)) + ' · ' + esc(sel.time || 0) + ' ms</span></div><div class="timeline">' + bars(sel) + '</div><pre class="eng-dbg-network">' + esc(JSON.stringify(sel.network || {}, null, 2)) + '</pre>' : '';
    const det = box.querySelector('.eng-dbg-detail'); if (det.innerHTML !== detail) det.innerHTML = detail;
  }
  // start / stop with the panel
  let seen = null;
  setInterval(() => {
    if (document.hidden) return;
    const p = panel();
    if (p && p !== seen) { seen = p; state.selected = null; load(true); }
    else if (p) load(false);
    else seen = null;
  }, 3000);
  const kick = () => { const p = panel(); if (p && p !== seen) { seen = p; state.selected = null; load(true); } };
  // the shared, batched page observer of app-fixes.js
  const hook = () => { if (window.AEWAppFixes && window.AEWAppFixes.onDomChange) window.AEWAppFixes.onDomChange(kick); else setTimeout(hook, 100); };
  hook();
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b && /Refresh timeline/.test(b.textContent) && panel()) setTimeout(() => load(true), 0); }, true);

  const st = document.createElement('style');
  st.textContent = `.eng-dbg-on>.eng-summary,.eng-dbg-on>.timeline,.eng-dbg-on>.eng-empty,.eng-dbg-on>.eng-actions>span,.eng-dbg-on>.eng-editor,.eng-dbg-on>div:has(>.monaco-editor){display:none!important}
.eng-dbg{display:grid;gap:10px}
.eng-dbg-head{display:flex;gap:10px;align-items:center}.eng-dbg-head input{flex:1;height:30px}.eng-dbg-count{font-size:11.5px;color:var(--fg3);white-space:nowrap}
.eng-dbg-list{max-height:260px;overflow:auto;border:1px solid var(--line);border-radius:10px}
.eng-dbg-row{display:grid;grid-template-columns:52px 64px minmax(0,1fr) auto;gap:10px;align-items:center;padding:6px 10px;border-bottom:1px solid var(--line);cursor:pointer;font:12px var(--mono,monospace)}
.eng-dbg-row:hover{background:color-mix(in srgb,var(--fg) 6%,transparent)}.eng-dbg-row.on{background:color-mix(in srgb,var(--accent) 14%,transparent)}
.eng-dbg-row span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.eng-dbg-row small{color:var(--fg3)}
.eng-dbg-row em{font-style:normal;font-weight:700;font-size:11px}.eng-dbg-row em[data-tone=ok]{color:var(--ok,#22c55e)}.eng-dbg-row em[data-tone=warn]{color:var(--warn,#d9a400)}.eng-dbg-row em[data-tone=error]{color:var(--err,#f2555a)}.eng-dbg-row em[data-tone=neutral]{color:var(--accent)}
.eng-dbg-network{max-height:200px;overflow:auto;margin:0;padding:10px;border:1px solid var(--line);border-radius:10px;font:11.5px var(--mono,monospace)}`;
  (document.head || document.documentElement).appendChild(st);
  window.AEWDebuggerView = { state: () => ({ count: state.entries.length, selected: state.selected, last: state.last }), reload: () => load(true) };
})();
