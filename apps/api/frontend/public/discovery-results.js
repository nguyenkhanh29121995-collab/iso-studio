/* API Discovery results (V68): filter, group by controller, choose what to sync.
 *
 * Over the endpoint list after a scan:
 *   • a filter box (path, method, controller, framework — all words must match),
 *   • "Group by controller" (collapsible groups, with their own select-all),
 *   • a checkbox per endpoint plus select all / none — "Preview smart sync" then syncs only the chosen
 *     endpoints (the collection handed to the preview keeps just those requests; empty folders go),
 *   • "12 of 57 selected · 3 shown".
 * The list itself is rendered by the Engineering Center (window.__aewDiscoveryEndpoints, rows carry
 * data-ep = index); this file only adds the controls and filters what is sent to the preview.
 */
(function () {
  'use strict';
  if (window.AEWDiscoveryResults) return;
  const state = { filter: '', group: false, off: new Set(), sig: '' };
  const eps = () => window.__aewDiscoveryEndpoints || [];
  const controllerOf = ep => {
    const src = String(ep.implementedBy || ep.source || '').split('!/').pop();
    return (src.split(/[\\/]/).pop() || 'Other').replace(/\.(java|kt|ts|js|py|php)$/i, '') || 'Other';
  };
  const keyOf = ep => String(ep.method || '').toUpperCase() + ' ' + String((ep.request && ep.request.url) || ep.path || '');
  function signature() { return eps().map(keyOf).join('\n'); }

  function build(list) {
    const bar = document.createElement('div');
    bar.className = 'eng-dr-bar';
    bar.__list = list;
    bar.innerHTML = '<label class="eng-dr-all"><input type="checkbox" data-dr-all checked> <span>All</span></label>' +
      '<input type="search" class="field eng-dr-filter" placeholder="Filter endpoints — path, method, controller…" spellcheck="false">' +
      '<label class="eng-dr-group"><input type="checkbox" data-dr-group> Group by controller</label>' +
      '<span class="eng-dr-count" aria-live="polite"></span>';
    list.before(bar);
    bar.querySelector('.eng-dr-filter').value = state.filter;
    bar.querySelector('[data-dr-group]').checked = state.group;
    bar.addEventListener('input', e => { if (e.target.classList.contains('eng-dr-filter')) { state.filter = e.target.value; apply(list); } });
    bar.addEventListener('change', e => {
      if (e.target.matches('[data-dr-all]')) { const on = e.target.checked; visibleRows(list).forEach(r => setRow(r, on)); apply(list); }
      if (e.target.matches('[data-dr-group]')) { state.group = e.target.checked; regroup(list); apply(list); }
    });
    list.querySelectorAll(':scope details[data-ep]').forEach(row => {
      const sum = row.querySelector('summary'); if (!sum || sum.querySelector('.eng-dr-pick')) return;
      const box = document.createElement('input'); box.type = 'checkbox'; box.className = 'eng-dr-pick'; box.checked = !state.off.has(keyOf(eps()[+row.dataset.ep] || {}));
      box.title = 'Include in the sync';
      box.addEventListener('click', e => e.stopPropagation());          // do not open / close the row
      box.addEventListener('change', () => { setRow(row, box.checked); apply(list); });
      sum.prepend(box);
    });
    regroup(list);
  }
  function setRow(row, on) {
    const ep = eps()[+row.dataset.ep]; if (!ep) return;
    const k = keyOf(ep); if (on) state.off.delete(k); else state.off.add(k);
    const box = row.querySelector('.eng-dr-pick'); if (box) box.checked = on;
  }
  const visibleRows = list => [...list.querySelectorAll('details[data-ep]')].filter(r => !r.hidden);
  // Grouping never moves the rows (they belong to React): the list becomes a flex column, rows get an
  // `order` by group, and a header row per group is appended (and removed again on ungroup).
  const collapsed = new Set();
  function regroup(list) {
    list.querySelectorAll(':scope > .eng-dr-ghead').forEach(g => g.remove());
    const rows = [...list.querySelectorAll(':scope > details[data-ep]')];
    list.classList.toggle('eng-dr-grouped', state.group);
    if (!state.group) { rows.forEach(r => { r.style.order = ''; }); return; }
    const names = [...new Set(rows.map(r => controllerOf(eps()[+r.dataset.ep] || {})))].sort((a, b) => a.localeCompare(b));
    names.forEach((name, gi) => {
      const head = document.createElement('div'); head.className = 'eng-dr-ghead'; head.dataset.group = name; head.style.order = String(gi * 100000);
      head.innerHTML = '<input type="checkbox" class="eng-dr-gpick" checked><button type="button" class="eng-dr-gtoggle" aria-expanded="true"></button><b></b><span class="eng-dr-gcount"></span>';
      head.querySelector('b').textContent = name;
      head.querySelector('.eng-dr-gtoggle').textContent = collapsed.has(name) ? '▸' : '▾';
      head.querySelector('.eng-dr-gpick').addEventListener('change', e => { rowsOf(list, name).forEach(r => { if (!r.hidden) setRow(r, e.target.checked); }); apply(list); });
      head.querySelector('.eng-dr-gtoggle').addEventListener('click', () => { collapsed.has(name) ? collapsed.delete(name) : collapsed.add(name); regroup(list); apply(list); });
      list.appendChild(head);
    });
    rows.forEach(r => { const gi = names.indexOf(controllerOf(eps()[+r.dataset.ep] || {})); r.style.order = String(gi * 100000 + 1 + (+r.dataset.ep)); });
  }
  const rowsOf = (list, name) => [...list.querySelectorAll(':scope > details[data-ep]')].filter(r => controllerOf(eps()[+r.dataset.ep] || {}) === name);
  // write only when it differs: every write is a DOM change, and DOM changes re-run sync()
  const setText = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };
  let lastDiff = '';
  function apply(list) {
    const words = state.filter.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    list.querySelectorAll('details[data-ep]').forEach(row => {
      const ep = eps()[+row.dataset.ep] || {};
      const hay = (keyOf(ep) + ' ' + (ep.path || '') + ' ' + controllerOf(ep) + ' ' + (ep.framework || '') + ' ' + (ep.name || '') + ' ' + (row.dataset.diff || '')).toLowerCase();
      row.hidden = words.length > 0 && !words.every(w => hay.includes(w));
      if (!row.hidden) shown++;
      const box = row.querySelector('.eng-dr-pick'); if (box) box.checked = !state.off.has(keyOf(ep));
    });
    list.querySelectorAll(':scope > .eng-dr-ghead').forEach(g => {
      const name = g.dataset.group, rows = rowsOf(list, name);
      if (collapsed.has(name)) rows.forEach(r => { r.hidden = true; });
      const matching = rows.filter(r => { const ep = eps()[+r.dataset.ep] || {}; const hay = (keyOf(ep) + ' ' + (ep.path || '') + ' ' + name + ' ' + (ep.framework || '') + ' ' + (ep.name || '')).toLowerCase(); return !words.length || words.every(w => hay.includes(w)); });
      g.hidden = !matching.length;
      const on = matching.filter(r => !state.off.has(keyOf(eps()[+r.dataset.ep] || {}))).length;
      const gp = g.querySelector('.eng-dr-gpick'); gp.checked = matching.length > 0 && on === matching.length; gp.indeterminate = on > 0 && on < matching.length;
      setText(g.querySelector('.eng-dr-gcount'), on + ' / ' + rows.length + ' selected');
    });
    const total = eps().length, selected = eps().filter(ep => !state.off.has(keyOf(ep))).length;
    const bar = list.previousElementSibling;
    if (bar && bar.classList.contains('eng-dr-bar')) {
      setText(bar.querySelector('.eng-dr-count'), selected + ' of ' + total + ' selected' + (words.length ? ' · ' + shown + ' shown' : '') + (lastDiff ? ' · ' + lastDiff : ''));
      const all = bar.querySelector('[data-dr-all]'); const vis = visibleRows(list), on = vis.filter(r => r.querySelector('.eng-dr-pick')?.checked).length;
      all.checked = vis.length > 0 && on === vis.length; all.indeterminate = on > 0 && on < vis.length;
    }
    const preview = [...document.querySelectorAll('.engineering-overlay .eng-discovery-summary button.btn.primary')].find(b => /smart sync/i.test(b.textContent));
    if (preview) { preview.dataset.drSelected = String(selected); preview.title = selected < total ? 'Sync the ' + selected + ' selected endpoint(s)' : ''; if (!preview.dataset.drLabel) preview.dataset.drLabel = preview.textContent; setText(preview, selected < total ? 'Preview smart sync (' + selected + ')' : preview.dataset.drLabel); preview.disabled = selected === 0; }
  }
  /* V71: compare with the collection the sync goes into (same name as "Collection name"): mark each
     endpoint NEW / CHANGED, and list what the source no longer has (smart sync keeps those in Preserved). */
  function diffStatus() {
    const input = document.querySelector('.engineering-overlay .eng-discovery-bar input');
    const name = input ? String(input.value || '').trim() : '';
    const a = window.__AEW, cols = (a && a.state && a.state.collections) || [];
    const target = cols.find(c => c && c.name === name);
    if (!target) return { target: null, status: {}, removed: [] };
    const existing = new Map();
    const walk = items => (items || []).forEach(it => { if (it && Array.isArray(it.items)) walk(it.items); else if (it && it.metadata && it.metadata.discoverySourceKey) existing.set(it.metadata.discoverySourceKey, it); });
    walk(target.items);
    const status = {}, seen = new Set();
    eps().forEach((ep, i) => {
      const old = existing.get(ep.sourceKey); seen.add(ep.sourceKey);
      status[i] = !old ? 'new' : (old.metadata.discoveryFingerprint !== ep.fingerprint ? 'changed' : 'same');
    });
    const removed = [...existing.entries()].filter(([k]) => !seen.has(k)).map(([, it]) => ((it.req && it.req.method) || '') + ' ' + (it.metadata.discoveryPath || (it.req && it.req.url) || it.name));
    return { target, status, removed };
  }
  function markDiff(list) {
    const d = diffStatus();
    list.querySelectorAll('details[data-ep]').forEach(row => {
      const st = d.status[+row.dataset.ep] || '';
      if (row.dataset.diff !== st) row.dataset.diff = st;
      const sum = row.querySelector('summary'); if (!sum) return;
      let badge = sum.querySelector('.eng-dr-diff');
      if (st === 'new' || st === 'changed') {
        if (!badge) { badge = document.createElement('span'); badge.className = 'eng-dr-diff'; const pick = sum.querySelector('.eng-dr-pick'); (pick ? pick.nextSibling : sum.firstChild) ? sum.insertBefore(badge, (pick ? pick.nextSibling : sum.firstChild)) : sum.appendChild(badge); }
        const label = st === 'new' ? 'NEW' : 'CHANGED';          // (only write when it differs: no mutation loop)
        if (badge.textContent !== label) badge.textContent = label;
        if (badge.dataset.kind !== st) badge.dataset.kind = st;
      } else if (badge) badge.remove();
    });
    let box = list.parentElement && list.parentElement.querySelector(':scope > .eng-dr-removed');
    const sig = d.removed.join('\n');
    if (d.removed.length) {
      if (!box) { box = document.createElement('details'); box.className = 'eng-dr-removed'; box.__list = list; list.after(box); }
      if (box.dataset.sig === sig) return summaryText(d);
      box.dataset.sig = sig;
      box.innerHTML = '<summary></summary><ul></ul>';
      box.querySelector('summary').textContent = d.removed.length + ' endpoint(s) of “' + d.target.name + '” are no longer in the source — smart sync keeps them in a Preserved folder';
      d.removed.forEach(r => { const li = document.createElement('li'); li.textContent = r; box.querySelector('ul').appendChild(li); });
    } else if (box) box.remove();
    return summaryText(d);
  }
  function summaryText(d) {
    const counts = { new: 0, changed: 0 };
    Object.values(d.status).forEach(v => { if (counts[v] !== undefined) counts[v]++; });
    return d.target ? counts.new + ' new · ' + counts.changed + ' changed' + (d.removed.length ? ' · ' + d.removed.length + ' removed' : '') + ' vs “' + d.target.name + '”' : '';
  }
  function sync() {
    // the visible list (a closed / cached panel may still hold an older one)
    const list = [...document.querySelectorAll('.engineering-overlay .eng-endpoints')].find(l => l.offsetParent !== null); if (!list) return;
    // V76: a new scan renders a NEW list element; the bar / "no longer in the source" box we added next to
    // the previous list are not React's, so they stayed behind — a second, stale filter bar sat above the
    // new one, and typing into it filtered nothing (or the old rows). Remove whatever belongs to another list.
    document.querySelectorAll('.engineering-overlay .eng-dr-bar, .engineering-overlay .eng-dr-removed').forEach(el => {
      if ((el.__list || null) !== list) el.remove();
    });
    const sig = signature();
    if (sig !== state.sig) { state.sig = sig; state.off.clear(); }       // a new scan: everything selected again
    if (!list.previousElementSibling || !list.previousElementSibling.classList.contains('eng-dr-bar')) build(list);
    else if (list.querySelector('details[data-ep] > summary:not(:has(.eng-dr-pick))')) { list.previousElementSibling.remove(); build(list); }
    lastDiff = markDiff(list);
    apply(list);
  }
  // only the chosen endpoints go to the smart-sync preview
  addEventListener('engineering:preview-discovery', e => {
    const d = e.detail; if (!d || !d.collection || !state.off.size) return;
    const keep = new Set(eps().filter(ep => !state.off.has(keyOf(ep))).map(keyOf));
    const prune = items => (items || []).map(it => {
      if (it && Array.isArray(it.items)) { const kids = prune(it.items); return kids.length ? Object.assign({}, it, { items: kids }) : null; }
      const r = it && (it.req || it.request); if (!r) return it;
      return keep.has(String(r.method || '').toUpperCase() + ' ' + String(r.url || '')) ? it : null;
    }).filter(Boolean);
    d.collection = Object.assign({}, d.collection, { items: prune(d.collection.items) });
  }, true);
  let queued = false;
  (window.AEWDom?window.AEWDom.observe(sync,{batch:true}):new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; sync(); }); }).observe(document.documentElement,{ childList: true, subtree: true }));   // V102: via AEWDom

  const st = document.createElement('style');
  st.textContent = `.eng-dr-bar{display:flex;align-items:center;gap:10px;margin:6px 0 8px;flex-wrap:wrap}
.eng-dr-bar .eng-dr-filter{flex:1;min-width:200px;height:30px}
.eng-dr-bar label{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--fg2);text-transform:none!important;letter-spacing:0!important;white-space:nowrap}
.eng-dr-count{font-size:11.5px;color:var(--fg3);white-space:nowrap}
.eng-endpoints details[data-ep]>summary{position:relative;padding-left:34px!important}
.eng-endpoints .eng-dr-pick,.eng-dr-ghead .eng-dr-gpick,.eng-dr-bar input[type=checkbox]{appearance:auto!important;-webkit-appearance:checkbox!important;width:15px!important;height:15px!important;min-width:0!important;margin:0!important;padding:0!important;border:0!important;box-shadow:none!important;background:none!important;accent-color:var(--accent);flex:none}
.eng-endpoints .eng-dr-pick{position:absolute;left:11px;top:50%;transform:translateY(-50%)}
.eng-endpoints.eng-dr-grouped{display:flex!important;flex-direction:column}
.eng-dr-ghead{display:flex;align-items:center;gap:8px;padding:8px 4px 4px;font-size:12.5px;border-bottom:1px solid var(--line);margin-top:6px}
.eng-dr-ghead b{font-weight:650}.eng-dr-gtoggle{border:0;background:transparent;color:var(--fg2);cursor:pointer;width:18px}
.eng-dr-gcount{font-size:11px;color:var(--fg3)}
.eng-dr-diff{font:700 9.5px var(--mono,monospace);padding:1px 6px;border-radius:5px;margin-right:6px;letter-spacing:.04em}
.eng-dr-diff[data-kind=new]{color:var(--ok,#22c55e);background:color-mix(in srgb,var(--ok,#22c55e) 16%,transparent)}
.eng-dr-diff[data-kind=changed]{color:var(--warn,#d9a400);background:color-mix(in srgb,var(--warn,#d9a400) 16%,transparent)}
.eng-dr-removed{margin:8px 0;padding:6px 10px;border:1px dashed var(--line2);border-radius:8px;font-size:12px;color:var(--fg2)}
.eng-dr-removed summary{cursor:pointer}.eng-dr-removed ul{margin:6px 0 0 18px;font:11.5px var(--mono,monospace)}
.eng-endpoints details[data-ep][hidden],.eng-dr-ghead[hidden]{display:none!important}`;
  (document.head || document.documentElement).appendChild(st);
  window.AEWDiscoveryResults = { state: () => ({ filter: state.filter, group: state.group, off: [...state.off] }), sync };
})();
