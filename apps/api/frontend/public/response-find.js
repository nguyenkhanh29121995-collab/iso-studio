/* Find in response (V56) — the search bar Postman / VS Code show over a response body.
 *
 *   • 🔍 button in the response toolbar, or Ctrl/⌘+F while the response pane has focus or the pointer
 *     is over it (elsewhere Ctrl+F stays the browser's own find);
 *   • match case (Aa · Alt+C), whole word (ab · Alt+W), regular expression (.* · Alt+R);
 *   • "5 of 11", ↑ / ↓ (Shift+Enter / Enter, F3 / Shift+F3), Esc closes;
 *   • every match highlighted, the current one stronger and scrolled into view — in Pretty, Raw, Tree
 *     and Table, without touching the rendered DOM (CSS Custom Highlight API), and kept up to date when
 *     the response re-renders (new response, view switch, fold/unfold, wrap).
 * Replaces the old "Search body" box, which re-rendered the whole response on every keystroke.
 */
(function () {
  'use strict';
  if (window.AEWResponseFind) return;
  const HAS_HL = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight === 'function';
  const MAX = 5000;
  const state = { open: false, query: '', caseSensitive: false, word: false, regex: false, index: 0, matches: [], vmatches: null, error: '', total: 0, partial: false };
  let bar = null, pointerInside = 0, rerunTimer = 0;
  const prettyCache = { src: null, pretty: '' };
  const $ = s => document.querySelector(s);
  const ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

  function panel() { return document.getElementById('resPanel'); }
  /** the element showing the body: whatever follows the toolbar in the response panel */
  function bodyEl() {
    const p = panel(); if (!p) return null;
    const tb = p.querySelector(':scope > .res-toolbar'); if (!tb) return null;
    let el = tb.nextElementSibling;
    while (el && (el.offsetParent === null || el.classList.contains('aew-find') || el.classList.contains('aew-rf-bar'))) el = el.nextElementSibling;   // (the JSONPath filter bar is not the body)
    return el;
  }
  function monacoEditor() {
    const p = panel(); const m = window.monaco;
    if (!p || !m || !m.editor || !m.editor.getEditors) return null;
    return m.editor.getEditors().find(ed => p.contains(ed.getContainerDomNode())) || null;
  }

  /* ---------------------------------------------------------------- text index of the body */
  function textIndex(root) {
    const nodes = []; let text = '', lastLine = null;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const el = n.parentElement;
        if (!el || el.closest('.no,.fold,button,.aew-find,script,style,[aria-hidden="true"]')) return NodeFilter.FILTER_REJECT;
        return n.data ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    });
    let n;
    while ((n = walker.nextNode())) {
      const line = n.parentElement.closest('.cl,tr,li,.tree-row,.tr,p,div');
      if (lastLine && line !== lastLine && !text.endsWith('\n')) text += '\n';   // never match across lines
      lastLine = line;
      nodes.push({ node: n, start: text.length });
      text += n.data;
    }
    return { nodes, text };
  }
  function locate(index, pos) {
    let lo = 0, hi = index.nodes.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (index.nodes[mid].start <= pos) lo = mid; else hi = mid - 1; }
    const e = index.nodes[lo];
    return e ? [e.node, Math.min(pos - e.start, e.node.data.length)] : null;
  }
  function pattern() {
    if (!state.query) return null;
    let src = state.regex ? state.query : state.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (state.word) src = '\\b(?:' + src + ')\\b';
    return new RegExp(src, state.caseSensitive ? 'g' : 'gi');
  }

  /* ---------------------------------------------------------------- search + highlight */
  function clearHighlights() {
    if (HAS_HL) { CSS.highlights.delete('aew-find'); CSS.highlights.delete('aew-find-current'); }
  }
  /* virtualized code view (response-virtual.js): search the row texts, build ranges only for rows that
     are in the page, and bring a row in when it becomes the current match */
  const V = () => window.AEWVirtualCode;
  function rowRange(row, start, end) {
    const tx = row && (row.querySelector('.tx') || row); if (!tx) return null;
    const index = textIndex(tx), a = locate(index, start), b = locate(index, end);
    if (!a || !b) return null;
    const r = document.createRange();
    try { r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]); } catch (_) { return null; }
    return r;
  }
  function virtualRanges() {
    const root = bodyEl(); const out = [];
    state.vmatches.forEach((m, k) => {
      const block = root.__vcode.blocks[Math.floor(m.row / V().BLOCK)];
      if (!block || block.dataset.on !== '1') return;
      const r = rowRange(block.children[m.row % V().BLOCK], m.start, m.end);
      if (r) { r.__k = k; out.push(r); }
    });
    return out;
  }
  function run(keepIndex) {
    state.matches = []; state.error = ''; state.vmatches = null;
    clearHighlights();
    const root = bodyEl();
    let re = null;
    try { re = pattern(); } catch (err) { state.error = 'Invalid regular expression'; }
    if (root && re && V() && V().isVirtual(root)) {
      const texts = V().texts(root) || [], found = [];
      for (let i = 0; i < texts.length && found.length < MAX; i++) {
        re.lastIndex = 0; let m;
        while ((m = re.exec(texts[i])) && found.length < MAX) {
          if (m[0] === '') { re.lastIndex++; continue; }
          found.push({ row: i, start: m.index, end: m.index + m[0].length });
        }
      }
      state.vmatches = found;
      state.matches = found.map(() => null);                 // count; ranges are built on demand
      if (!root.__findHooked) { root.__findHooked = true; V().onRender(root, () => { if (state.open && state.vmatches) paint(false); }); }
    } else if (root && re) {
      const index = textIndex(root);
      // V91: "is this match shown?" asked per ELEMENT (cached), not per match: Range.getClientRects() on
      // every match took ~1.6 ms each in a big Pretty view (≈1 s per keystroke for a common letter)
      const shown = new Map();
      const visible = node => {
        const el = node.parentElement; if (!el) return false;
        let v = shown.get(el);
        if (v === undefined) { v = typeof el.checkVisibility === 'function' ? el.checkVisibility() : el.getClientRects().length > 0; shown.set(el, v); }
        return v;
      };
      let m, guard = 0;
      while ((m = re.exec(index.text)) && state.matches.length < MAX) {
        if (m[0] === '') { re.lastIndex++; if (++guard > 100000) break; continue; }
        const a = locate(index, m.index), b = locate(index, m.index + m[0].length);
        if (!a || !b) continue;
        const r = document.createRange();
        try { r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]); } catch (_) { continue; }
        if (!visible(a[0])) continue;                         // inside a folded / hidden block
        state.matches.push(r);
      }
    }
    // Very large bodies only render their first lines ("Show more"); count the whole response too,
    // so "n of N" never pretends the rest has no matches.
    state.partial = false; state.total = state.matches.length;
    if (root && re && panel().querySelector('.code-more,[data-code-all]')) {
      try {
        const t = window.__AEW && window.__AEW.T && window.__AEW.T(), full = t && t.res && typeof t.res.text === 'string' ? t.res.text : '';
        let pretty = full;
        if (prettyCache.src === full) pretty = prettyCache.pretty;
        else { try { pretty = JSON.stringify(JSON.parse(full), null, 2); } catch (_) { } prettyCache.src = full; prettyCache.pretty = pretty; }
        const all = (pretty.match(new RegExp(re.source, re.flags)) || []).length;
        if (all > state.matches.length) { state.partial = true; state.total = all; }
      } catch (_) { }
    }
    if (!keepIndex) state.index = 0;
    if (state.index >= state.matches.length) state.index = state.matches.length ? state.matches.length - 1 : 0;
    paint(false);
  }
  function paint(scroll) {
    if (state.vmatches) {
      const root = bodyEl(), cur = state.vmatches[state.index];
      if (scroll && cur && root) V().reveal(root, cur.row);
      if (HAS_HL) {
        clearHighlights();
        const ranges = virtualRanges();
        if (ranges.length) CSS.highlights.set('aew-find', new Highlight(...ranges));
        const c = ranges.find(r => r.__k === state.index);
        if (c) CSS.highlights.set('aew-find-current', new Highlight(c));
      }
      updateBar();
      return;
    }
    if (HAS_HL) {
      clearHighlights();
      if (state.matches.length) {
        CSS.highlights.set('aew-find', new Highlight(...state.matches));
        CSS.highlights.set('aew-find-current', new Highlight(state.matches[state.index]));
      }
    }
    if (scroll && state.matches[state.index]) {
      const r = state.matches[state.index], el = r.startContainer.parentElement;
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', inline: 'nearest' });
    }
    updateBar();
  }
  function step(dir) {
    if (!state.matches.length) return;
    state.index = (state.index + dir + state.matches.length) % state.matches.length;
    paint(true);
  }

  /* ---------------------------------------------------------------- the bar */
  function buildBar() {
    bar = document.createElement('div');
    bar.className = 'aew-find'; bar.setAttribute('role', 'search');
    bar.innerHTML = '<div class="aew-find-box"><input type="text" spellcheck="false" autocomplete="off" placeholder="Find in response" aria-label="Find in response">' +
      '<button type="button" data-opt="caseSensitive" title="Match case (Alt+C)">Aa</button>' +
      '<button type="button" data-opt="word" title="Match whole word (Alt+W)"><u>ab</u></button>' +
      '<button type="button" data-opt="regex" title="Use regular expression (Alt+R)">.*</button></div>' +
      '<span class="aew-find-count" aria-live="polite">No results</span>' +
      '<button type="button" data-step="-1" title="Previous match (Shift+Enter)" aria-label="Previous match">↑</button>' +
      '<button type="button" data-step="1" title="Next match (Enter)" aria-label="Next match">↓</button>' +
      '<button type="button" data-close title="Close (Escape)" aria-label="Close">✕</button>';
    // V78: inside the app root, under its header (z-index 50): the header's menus (theme, environment,
    // notifications…) must cover the bar. Appended to <body> with z-index 9000 it sat on top of them.
    (document.getElementById('root') || document.body).appendChild(bar);
    const input = bar.querySelector('input');
    // V91: search once the typing pauses (each search walks the whole response)
    let typeTimer = 0;
    input.addEventListener('input', () => {
      state.query = input.value; clearTimeout(typeTimer);
      typeTimer = setTimeout(() => { typeTimer = 0; run(false); paint(true); }, 90);
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (typeTimer) { clearTimeout(typeTimer); typeTimer = 0; run(false); paint(true); return; }   // search not run yet: run it now
        step(e.shiftKey ? -1 : 1);
      }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.altKey && /^[cwr]$/i.test(e.key)) { e.preventDefault(); toggle({ c: 'caseSensitive', w: 'word', r: 'regex' }[e.key.toLowerCase()]); }
    });
    bar.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });   // keep focus in the input
    bar.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.opt) toggle(b.dataset.opt);
      else if (b.dataset.step) step(+b.dataset.step);
      else if (b.hasAttribute('data-close')) close();
      else if (b.classList.contains('aew-find-more')) { const all = panel() && panel().querySelector('[data-code-all]'); if (all) all.click(); setTimeout(() => { run(true); paint(true); }, 400); }
    });
  }
  function toggle(opt) { state[opt] = !state[opt]; run(false); paint(true); }
  function place() {
    if (!bar || !state.open) return;
    watchPanel();
    const body = bodyEl() || panel();
    if (!body) { bar.style.display = 'none'; return; }
    const r = body.getBoundingClientRect();
    if (!r.width) { bar.style.display = 'none'; return; }
    bar.style.display = 'flex';
    const w = bar.offsetWidth || 380;
    bar.style.top = Math.max(4, r.top + 6) + 'px';
    bar.style.left = Math.max(r.left + 6, r.right - w - 14) + 'px';
  }
  function updateBar() {
    if (!bar) return;
    const count = bar.querySelector('.aew-find-count');
    const n = state.matches.length;
    count.textContent = state.error ? state.error : !state.query ? '' : n ? (state.index + 1) + ' of ' + (n >= MAX ? MAX + '+' : n) : (state.partial ? '0 shown' : 'No results');
    let more = bar.querySelector('.aew-find-more');
    if (state.partial && !state.error) {
      if (!more) { more = document.createElement('button'); more.type = 'button'; more.className = 'aew-find-more'; count.after(more); }
      more.textContent = (state.total - n) + ' more in hidden lines · Show all';
      more.title = 'The response is long and only its first lines are shown. Show all lines to search the whole body.';
    } else if (more) more.remove();
    count.classList.toggle('bad', !!state.error || (!!state.query && !n));
    bar.querySelectorAll('[data-opt]').forEach(b => b.classList.toggle('on', !!state[b.dataset.opt]));
    bar.querySelectorAll('[data-step]').forEach(b => { b.disabled = n < 2 && !(n === 1); });
    place();
  }
  function open() {
    const ed = monacoEditor();
    if (ed) { ed.focus(); const a = ed.getAction('actions.find'); if (a) a.run(); return; }
    if (!bar) buildBar();
    state.open = true;
    const input = bar.querySelector('input');
    const sel = String(window.getSelection && window.getSelection()) || '';
    if (sel && sel.length < 200 && !sel.includes('\n') && panel() && panel().contains(window.getSelection().anchorNode)) { input.value = sel; state.query = sel; }
    bar.style.display = 'flex';
    run(true); paint(true);
    input.focus(); input.select();
    syncButton();
  }
  function close() {
    state.open = false; clearHighlights();
    if (bar) bar.style.display = 'none';
    syncButton();
    const b = bodyEl(); if (b && b.focus) { try { b.focus({ preventScroll: true }); } catch (_) { } }
  }

  /* ---------------------------------------------------------------- toolbar button, keys, re-renders */
  function syncButton() {
    const tb = panel() && panel().querySelector(':scope > .res-toolbar'); if (!tb) return;
    let btn = tb.querySelector('.aew-find-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'mini aew-find-btn'; btn.title = 'Search in response (Ctrl+F)'; btn.setAttribute('aria-label', 'Search in response');
      btn.innerHTML = ICON;
      const anchor = tb.querySelector('#wrapBtn') || tb.querySelector('.grow');
      if (anchor && anchor.parentNode === tb) tb.insertBefore(btn, anchor.classList.contains('grow') ? anchor.nextSibling : anchor); else tb.appendChild(btn);
    }
    btn.classList.toggle('on', state.open);
    // the old "Search body" box is replaced by this search
    const old = document.getElementById('resSearch');
    if (old && !old.dataset.aewReplaced) {
      old.dataset.aewReplaced = '1';
      if (old.value && window.jQuery) { jQuery(old).val('').trigger('input'); }
    }
  }
  document.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('.aew-find-btn')) { e.preventDefault(); state.open && bar && bar.style.display !== 'none' ? close() : open(); }
  }, true);
  document.addEventListener('pointerover', e => { pointerInside = panel() && panel().contains(e.target) ? Date.now() : (e.target.closest && e.target.closest('.aew-find') ? Date.now() : 0); }, true);
  document.addEventListener('keydown', e => {
    const k = e.key && e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && k === 'f') {
      const p = panel(); if (!p || !p.offsetParent || !bodyEl()) return;
      const t = e.target, active = document.activeElement;
      const inResponse = p.contains(t) || p.contains(active) || (bar && bar.contains(active));
      const typingElsewhere = active && active !== document.body && !p.contains(active) && (!bar || !bar.contains(active)) &&
        (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName));
      if (!inResponse && (typingElsewhere || Date.now() - pointerInside > 4000)) return;   // browser find
      if (monacoEditor() && p.contains(active)) return;                                        // Monaco has its own
      e.preventDefault(); e.stopPropagation(); open();
    } else if (state.open && (e.key === 'F3')) { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
    else if (state.open && e.key === 'Escape' && bar && !bar.contains(document.activeElement) && panel() && panel().contains(document.activeElement)) close();
  }, true);
  const rerun = () => { clearTimeout(rerunTimer); rerunTimer = setTimeout(() => { syncButton(); if (state.open) { run(true); place(); } }, 120); };
  // only changes inside the response panel matter (the bar itself lives outside it, so updating its
  // counter can never re-trigger a search)
  // (rows of a virtualized view coming and going while scrolling are handled by its onRender hook)
  const onMuts = muts => { const p = panel(); if (p && muts.some(m => (p.contains(m.target) || m.target === p) && !(m.target.classList && m.target.classList.contains('vblock')))) rerun(); };   // V102: via AEWDom
  (window.AEWDom?window.AEWDom.observe(onMuts,{}):new MutationObserver(onMuts).observe(document.documentElement,{ childList: true, subtree: true }));
  addEventListener('resize', () => place());
  addEventListener('scroll', () => place(), true);
  /* V97: the bar follows the response panel when the panel moves or changes size without a scroll /
     window resize — dragging the request/response splitter, collapsing a pane, the console opening.
     It stayed where it was and floated over the request. Re-placed once per frame at most. */
  let placeQueued = 0;
  const placeSoon = () => { if (!state.open || placeQueued) return; placeQueued = requestAnimationFrame(() => { placeQueued = 0; place(); }); };
  const sizeWatch = typeof ResizeObserver === 'function' ? new ResizeObserver(placeSoon) : null;
  let watched = [];
  function watchPanel() {
    if (!sizeWatch) return;
    const els = [panel(), bodyEl(), document.getElementById('resPanel') && document.getElementById('resPanel').parentElement].filter(Boolean);
    if (els.length === watched.length && els.every((e, i) => e === watched[i])) return;
    sizeWatch.disconnect(); els.forEach(e => sizeWatch.observe(e)); watched = els;
  }
  addEventListener('pointermove', e => { if (state.open && e.buttons) placeSoon(); }, { passive: true });
  addEventListener('pointerup', () => { if (state.open) placeSoon(); }, { passive: true });
  addEventListener('transitionend', () => { if (state.open) placeSoon(); }, true);

  const st = document.createElement('style');
  st.textContent = `
::highlight(aew-find){background-color:color-mix(in srgb,#f5b33d 38%,transparent);color:inherit}
::highlight(aew-find-current){background-color:#f59e0b;color:#111}
.res-toolbar #resSearch,.res-toolbar #hits{display:none!important}
.aew-find-btn{display:inline-grid;place-items:center;min-width:30px}
.aew-find-btn.on{color:var(--accent)!important;border-color:color-mix(in srgb,var(--accent) 55%,transparent)!important}
.aew-find{position:fixed;z-index:40;display:none;align-items:center;gap:4px;padding:5px 6px;border-radius:8px;background:var(--bg2,#252526);border:1px solid var(--line2,#454545);box-shadow:0 6px 22px rgba(0,0,0,.35);font:12px var(--font,system-ui)}
.aew-find-box{display:flex;align-items:center;gap:2px;height:26px;padding:0 3px 0 8px;border:1px solid var(--line2,#555);border-radius:5px;background:var(--bg,#1e1e1e)}
.aew-find-box:focus-within{border-color:var(--accent)}
.aew-find-box input{width:190px;border:0;outline:0;background:transparent;color:var(--fg);font:12.5px var(--mono,monospace);padding:0}
.aew-find button{height:22px;min-width:22px;padding:0 4px;border:1px solid transparent;border-radius:4px;background:transparent;color:var(--fg2);cursor:pointer;font:12px var(--mono,monospace)}
.aew-find button:hover:not(:disabled){background:color-mix(in srgb,var(--fg) 12%,transparent);color:var(--fg)}
.aew-find button:disabled{opacity:.35;cursor:default}
.aew-find-box button.on{background:color-mix(in srgb,var(--accent) 22%,transparent);border-color:color-mix(in srgb,var(--accent) 60%,transparent);color:var(--fg)}
.aew-find-count{min-width:74px;padding:0 6px;color:var(--fg2);white-space:nowrap;font-size:12px}
.aew-find-count.bad{color:var(--err,#f2555a)}
.aew-find .aew-find-more{font:11.5px var(--font,system-ui);color:var(--accent);padding:0 6px;white-space:nowrap}`;
  (document.head || document.documentElement).appendChild(st);

  window.AEWResponseFind = { open, close, next: () => step(1), prev: () => step(-1), state: () => ({ query: state.query, count: state.matches.length, index: state.index, error: state.error, total: state.total, partial: state.partial }) };
})();
