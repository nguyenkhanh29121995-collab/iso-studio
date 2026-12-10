/* "Filter using JSONPath" for JSON responses (V63) — like Postman's filter bar under the response.
 *
 * The funnel button in the response toolbar (or Ctrl/⌘+Shift+F over the response) shows the bar:
 *   $.result.items[*].name      $..code      $.items[0:3]      $.items[?(@.price > 10)]
 * While a valid expression is entered the body shows only what it selects (Pretty, coloured,
 * virtualized when long); the bar says how many values matched, or why the expression is wrong.
 * The full response is untouched: Copy / Download / Save keep the whole body; "Copy result" copies the
 * filtered JSON. The expression is kept per tab. Find (Ctrl+F) searches the filtered result.
 *
 * Supported: $ · .name · ['name'] · ["a","b"] · [n] · [-n] · [*] · .* · ..name · ..* · [start:end:step]
 * · [n,m] · [?(@.x)] · [?(@.x == 'v')] with == != > >= < <= =~ /re/i, && ||, and @.length on arrays.
 */
(function () {
  'use strict';
  if (window.AEWResponseFilter) return;

  /* ------------------------------------------------------------------ JSONPath */
  function parse(path) {
    const src = String(path || '').trim();
    if (!src.startsWith('$')) throw new Error('A JSONPath starts with $');
    const steps = []; let i = 1;
    const name = () => { const m = /^[A-Za-z_$\u00C0-\uFFFF][\w$\u00C0-\uFFFF-]*/.exec(src.slice(i)); if (!m) throw new Error('Expected a name at position ' + (i + 1)); i += m[0].length; return m[0]; };
    while (i < src.length) {
      if (src.startsWith('..', i)) {
        i += 2;
        if (src[i] === '*') { i++; steps.push({ t: 'desc', any: true }); }
        else if (src[i] === '[') steps.push({ t: 'desc', any: true, then: true });
        else steps.push({ t: 'desc', key: name() });
        continue;
      }
      if (src[i] === '.') { i++; if (src[i] === '*') { i++; steps.push({ t: 'wild' }); } else steps.push({ t: 'key', keys: [name()] }); continue; }
      if (src[i] === '[') {
        const end = matchBracket(src, i); const inner = src.slice(i + 1, end).trim(); i = end + 1;
        if (inner === '*') { steps.push({ t: 'wild' }); continue; }
        if (inner.startsWith('?')) { steps.push({ t: 'filter', fn: compileFilter(inner.slice(1).trim().replace(/^\(([\s\S]*)\)$/, '$1')) }); continue; }
        if (/^-?\d*\s*:\s*-?\d*(\s*:\s*-?\d+)?$/.test(inner)) { const [a, b, c] = inner.split(':').map(x => x.trim()); steps.push({ t: 'slice', a: a === '' ? null : +a, b: b === '' ? null : +b, c: c ? +c : 1 }); continue; }
        const parts = splitTop(inner, ',').map(x => x.trim());
        if (parts.every(x => /^-?\d+$/.test(x))) { steps.push({ t: 'idx', idx: parts.map(Number) }); continue; }
        if (parts.every(x => /^(['"]).*\1$/.test(x))) { steps.push({ t: 'key', keys: parts.map(x => x.slice(1, -1)) }); continue; }
        throw new Error('Cannot read [' + inner + ']');
      }
      throw new Error('Unexpected "' + src[i] + '" at position ' + (i + 1));
    }
    return steps;
  }
  function matchBracket(s, i) {
    let depth = 0, q = '';
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (q) { if (c === '\\') j++; else if (c === q) q = ''; continue; }
      if (c === '"' || c === "'") q = c;
      else if (c === '[' || c === '(') depth++;
      else if (c === ']' || c === ')') { depth--; if (depth === 0) return j; }
    }
    throw new Error('Missing ]');
  }
  function splitTop(s, sep) {
    const out = []; let depth = 0, q = '', cur = '';
    for (let j = 0; j < s.length; j++) {
      const c = s[j];
      if (q) { cur += c; if (c === '\\') { cur += s[++j] || ''; } else if (c === q) q = ''; continue; }
      if (c === '"' || c === "'") q = c;
      if (c === '(' || c === '[') depth++;
      if (c === ')' || c === ']') depth--;
      if (c === sep && depth === 0) { out.push(cur); cur = ''; continue; }
      cur += c;
    }
    out.push(cur); return out;
  }
  /* a small, safe filter language — no eval */
  function compileFilter(expr) {
    const ors = splitLogic(expr, '||');
    const groups = ors.map(o => splitLogic(o, '&&').map(compileCompare));
    return v => groups.some(and => and.every(fn => fn(v)));
  }
  function splitLogic(s, op) {
    const out = []; let depth = 0, q = '', cur = '';
    for (let j = 0; j < s.length; j++) {
      const c = s[j];
      if (q) { cur += c; if (c === '\\') cur += s[++j] || ''; else if (c === q) q = ''; continue; }
      if (c === '"' || c === "'" || c === '/') { if (c !== '/' || /=~\s*$/.test(cur)) q = c; }
      if (c === '(') depth++; if (c === ')') depth--;
      if (depth === 0 && s.startsWith(op, j)) { out.push(cur); cur = ''; j += op.length - 1; continue; }
      cur += c;
    }
    out.push(cur); return out.map(x => x.trim().replace(/^\(([\s\S]*)\)$/, '$1').trim());
  }
  function compileCompare(src) {
    const m = /^(@[^\s=!<>~]*)\s*(==|!=|>=|<=|>|<|=~)?\s*([\s\S]*)$/.exec(src.trim());
    if (!m) throw new Error('Cannot read filter "' + src + '"');
    const getter = atPath(m[1]); const op = m[2];
    if (!op) return v => { const x = getter(v); return x !== undefined && x !== null && x !== false; };
    let lit = m[3].trim(), right;
    if (op === '=~') { const r = /^\/(.*)\/([a-z]*)$/.exec(lit); if (!r) throw new Error('=~ needs /regex/'); right = new RegExp(r[1], r[2]); return v => right.test(String(getter(v))); }
    if (/^(['"]).*\1$/.test(lit)) right = lit.slice(1, -1);
    else if (lit === 'true' || lit === 'false') right = lit === 'true';
    else if (lit === 'null') right = null;
    else if (lit !== '' && !isNaN(+lit)) right = +lit;
    else if (lit.startsWith('@')) { const g = atPath(lit); return v => cmp(getter(v), op, g(v)); }
    else throw new Error('Cannot read value "' + lit + '"');
    return v => cmp(getter(v), op, right);
  }
  function cmp(a, op, b) {
    switch (op) {
      case '==': return a === b || (a != null && b != null && String(a) === String(b) && typeof a !== typeof b && (typeof a === 'number' || typeof b === 'number'));
      case '!=': return !cmp(a, '==', b);
      case '>': return a > b; case '>=': return a >= b; case '<': return a < b; case '<=': return a <= b;
    }
    return false;
  }
  function atPath(expr) {
    const steps = expr === '@' ? [] : parse('$' + expr.slice(1));
    return v => { const r = evaluate(v, steps); return r.length ? r[0] : (steps.length && steps[steps.length - 1].t === 'key' && steps[steps.length - 1].keys[0] === 'length' && Array.isArray(evaluate(v, steps.slice(0, -1))[0]) ? evaluate(v, steps.slice(0, -1))[0].length : undefined); };
  }
  function children(v) { return v && typeof v === 'object' ? (Array.isArray(v) ? v : Object.values(v)) : []; }
  function descendants(v, out) { children(v).forEach(c => { out.push(c); descendants(c, out); }); return out; }
  function evaluate(root, steps) {
    let cur = [root];
    for (const st of steps) {
      const next = [];
      for (const v of cur) {
        if (st.t === 'key') { if (v && typeof v === 'object' && !Array.isArray(v)) st.keys.forEach(k => { if (Object.prototype.hasOwnProperty.call(v, k)) next.push(v[k]); }); }
        else if (st.t === 'wild') next.push(...children(v));
        else if (st.t === 'idx') { if (Array.isArray(v)) st.idx.forEach(n => { const k = n < 0 ? v.length + n : n; if (k >= 0 && k < v.length) next.push(v[k]); }); }
        else if (st.t === 'slice') {
          if (!Array.isArray(v)) continue;
          const n = v.length, norm = x => (x < 0 ? Math.max(0, n + x) : Math.min(n, x));
          const a = st.a == null ? 0 : norm(st.a), b = st.b == null ? n : norm(st.b);
          for (let k = a; k < b; k += Math.max(1, st.c)) next.push(v[k]);
        }
        else if (st.t === 'filter') children(v).forEach(c => { try { if (st.fn(c)) next.push(c); } catch (_) { } });
        else if (st.t === 'desc') {
          const all = [v].concat(descendants(v, []));
          if (st.any && !st.then) next.push(...descendants(v, []));
          else if (st.then) next.push(...all);
          else all.forEach(x => { if (x && typeof x === 'object' && !Array.isArray(x) && Object.prototype.hasOwnProperty.call(x, st.key)) next.push(x[st.key]); });
        }
      }
      cur = next;
    }
    return cur;
  }
  function query(data, path) { return evaluate(data, parse(path)); }

  /* ------------------------------------------------------------------ view */
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function hlJson(line) {
    return line.replace(/("(?:[^"\\]|\\.)*")(\s*:)?|\b(true|false)\b|\bnull\b|-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|([{}\[\],:])|([^"\w{}\[\],:]+)/g,
      (m, str, colon, bool, punct) => str ? (colon ? '<span class="j-k">' + esc(str) + '</span><span class="j-p">' + esc(colon) + '</span>' : '<span class="j-s">' + esc(str) + '</span>')
        : bool ? '<span class="j-b">' + m + '</span>' : m === 'null' ? '<span class="j-null">null</span>' : punct ? '<span class="j-p">' + esc(m) + '</span>'
          : /^-?\d/.test(m) ? '<span class="j-n">' + m + '</span>' : esc(m));
  }
  const ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8.5V19l-4 2v-7.5z"/></svg>';
  const panel = () => document.getElementById('resPanel');
  const tab = () => { const a = window.__AEW; return a && a.T ? a.T() : null; };
  let parsedText = null, parsedData;
  function responseData(t) {
    const text = t && t.res && typeof t.res.text === 'string' ? t.res.text : null;
    if (text === null) return { ok: false };
    if (text !== parsedText) { parsedText = text; try { parsedData = { ok: true, v: JSON.parse(text) }; } catch (_) { parsedData = { ok: false }; } }
    return parsedData;
  }
  function bodyAfterToolbar(p) {
    const tb = p.querySelector(':scope > .res-toolbar'); if (!tb) return [];
    const out = []; for (let el = tb.nextElementSibling; el; el = el.nextElementSibling) if (!el.classList.contains('aew-rf-bar') && !el.classList.contains('aew-rf-result')) out.push(el);
    return out;
  }
  function sync() {
    const p = panel(), t = tab(); if (!p || !t) return;
    const tb = p.querySelector(':scope > .res-toolbar');
    if (!tb || !t.res || (t.st && t.st !== 'body')) return;
    const data = responseData(t);
    let btn = tb.querySelector('.aew-rf-btn');
    if (!btn) {
      btn = document.createElement('button'); btn.type = 'button'; btn.className = 'mini aew-rf-btn';
      btn.title = 'Filter using JSONPath (Ctrl+Shift+F)'; btn.setAttribute('aria-label', 'Filter using JSONPath'); btn.innerHTML = ICON;
      const find = tb.querySelector('.aew-find-btn'); const anchor = find || tb.querySelector('#wrapBtn');
      if (anchor && anchor.parentNode === tb) tb.insertBefore(btn, anchor); else tb.appendChild(btn);
    }
    btn.hidden = !data.ok; btn.classList.toggle('on', !!t.resFilterOpen);
    let bar = p.querySelector(':scope > .aew-rf-bar'), result = p.querySelector(':scope > .aew-rf-result');
    const on = data.ok && t.resFilterOpen;
    if (!on) { if (bar) bar.remove(); if (result) result.remove(); bodyAfterToolbar(p).forEach(el => { if (el.dataset.rfHidden) { el.style.display = ''; delete el.dataset.rfHidden; } }); return; }
    if (!bar) {
      bar = document.createElement('div'); bar.className = 'aew-rf-bar';
      bar.innerHTML = '<label><span>Filter using JSONPath</span><input type="text" spellcheck="false" autocomplete="off" placeholder="$.result.items[*].name"></label><span class="aew-rf-msg" aria-live="polite"></span><button type="button" class="mini" data-rf-copy>Copy result</button><button type="button" class="mini" data-rf-close title="Close filter" aria-label="Close filter">✕</button>';
      tb.after(bar);
      const input = bar.querySelector('input');
      input.value = t.resFilter || '';
      let timer = 0;
      input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { const tt = tab(); if (tt) { tt.resFilter = input.value; save(); } apply(); }, 160); });
      input.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(); } });
      requestAnimationFrame(() => { if (document.activeElement === document.body || !document.activeElement) input.focus(); });
    }
    apply();
  }
  let lastKey = '';
  function apply() {
    const p = panel(), t = tab(); if (!p || !t) return;
    const bar = p.querySelector(':scope > .aew-rf-bar'); if (!bar) return;
    const msg = bar.querySelector('.aew-rf-msg'), expr = (t.resFilter || '').trim(), data = responseData(t);
    let result = p.querySelector(':scope > .aew-rf-result');
    const showBody = show => bodyAfterToolbar(p).forEach(el => { if (show) { if (el.dataset.rfHidden) { el.style.display = ''; delete el.dataset.rfHidden; } } else if (!el.dataset.rfHidden) { el.dataset.rfHidden = '1'; el.style.display = 'none'; } });
    msg.className = 'aew-rf-msg'; bar.dataset.result = '';
    if (!expr || expr === '$') { msg.textContent = expr ? 'Whole response' : ''; if (result) result.remove(); showBody(true); lastKey = ''; return; }
    let values;
    try { values = query(data.v, expr); }
    catch (e) { msg.textContent = e.message; msg.classList.add('bad'); return; }   // keep the last good view
    const out = values.length === 1 && !/\[\*\]|\.\*|\.\.|\[\?|,|:/.test(expr.replace(/\$/, '')) ? values[0] : values;
    const json = JSON.stringify(out === undefined ? null : out, null, 2);
    bar.dataset.result = json;
    msg.textContent = values.length ? values.length.toLocaleString() + (values.length === 1 ? ' match' : ' matches') : 'No match';
    if (!values.length) msg.classList.add('bad');
    const key = expr + '\u0000' + parsedText.length + '\u0000' + json.length;
    if (result && key === lastKey) { showBody(false); return; }
    lastKey = key;
    if (!result) { result = document.createElement('div'); result.className = 'aew-rf-result'; bar.after(result); }
    const lines = json.split('\n');
    const rows = lines.map((l, i) => '<div class="cl"><span class="no">' + (i + 1) + '</span><span class="tx">' + hlJson(l) + '</span></div>');
    const code = document.createElement('div'); code.className = 'code ' + (t.wrap === false ? '' : 'wrap');
    if (window.AEWVirtualCode && rows.length > window.AEWVirtualCode.threshold) window.AEWVirtualCode.mount(code, rows, lines); else code.innerHTML = rows.join('');
    result.textContent = ''; result.appendChild(code);
    showBody(false);
  }
  function save() { try { const a = window.__AEW; if (a && a.saveSoon) a.saveSoon(); else if (a && a.saveNow) a.saveNow(); } catch (_) { } }
  function open() { const t = tab(); if (!t) return; t.resFilterOpen = true; save(); sync(); const i = panel() && panel().querySelector('.aew-rf-bar input'); if (i) { i.focus(); i.select(); } }
  function close() { const t = tab(); if (!t) return; t.resFilterOpen = false; save(); sync(); }

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.aew-rf-btn,[data-rf-close],[data-rf-copy]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    if (b.classList.contains('aew-rf-btn')) { const t = tab(); t && t.resFilterOpen ? close() : open(); }
    else if (b.hasAttribute('data-rf-close')) close();
    else { const bar = b.closest('.aew-rf-bar'); const text = bar && bar.dataset.result; if (text && window.AEWShared) window.AEWShared.copyText(text).then(ok => { const m = bar.querySelector('.aew-rf-msg'); if (ok && m) m.textContent = 'Result copied'; }); }
  }, true);
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && (e.key === 'F' || e.key === 'f')) {
      const p = panel(); if (!p || !p.offsetParent) return;
      const a = document.activeElement;
      if (!(p.contains(e.target) || p.contains(a) || p.matches(':hover'))) return;
      e.preventDefault(); e.stopPropagation(); open();
    }
  }, true);
  let queued = false;
  const onMuts = muts => {
    const p = panel(); if (!p || queued) return;
    if (!muts.some(m => (p.contains(m.target) || m.target === p) && !(m.target.closest && m.target.closest('.aew-rf-bar,.aew-rf-result')))) return;
    queued = true; requestAnimationFrame(() => { queued = false; sync(); });
  };   // V102: via AEWDom
  (window.AEWDom?window.AEWDom.observe(onMuts,{}):new MutationObserver(onMuts).observe(document.documentElement,{ childList: true, subtree: true }));

  const st = document.createElement('style');
  st.textContent = `
.aew-rf-btn{display:inline-grid;place-items:center;min-width:30px}
.aew-rf-btn.on{color:var(--accent)!important;border-color:color-mix(in srgb,var(--accent) 55%,transparent)!important}
.aew-rf-bar{display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--line);background:var(--bg2)}
.aew-rf-bar label{flex:1;display:flex;align-items:center;gap:8px;min-width:0}
.aew-rf-bar label span{font-size:11.5px;color:var(--fg3);white-space:nowrap}
.aew-rf-bar input{flex:1;min-width:0;height:28px;padding:0 8px;border:1px solid var(--line2);border-radius:6px;background:var(--bg);color:var(--fg);font:12.5px var(--mono,monospace)}
.aew-rf-bar input:focus{outline:none;border-color:var(--accent)}
.aew-rf-msg{font-size:11.5px;color:var(--fg2);white-space:nowrap;max-width:40%;overflow:hidden;text-overflow:ellipsis}
.aew-rf-msg.bad{color:var(--err,#f2555a)}
.aew-rf-result{flex:1;min-height:0;display:flex;flex-direction:column}
.aew-rf-result>.code{flex:1;min-height:0;overflow:auto}`;
  (document.head || document.documentElement).appendChild(st);

  window.AEWResponseFilter = { query, parse, open, close, sync };
})();
