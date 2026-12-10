/* Contracts panel (V73): a readable result and exact JSON errors.
 *
 * "Detect breaking changes" / "Validate payload" printed the raw JSON answer, and a typo in one of the
 * three editors gave only "Error: Unexpected token …". Above the raw answer there is now a summary:
 *   ✗ Not compatible — 3 breaking · 2 safe
 *     BREAKING  Type of id changed: string → integer
 *     BREAKING  name was removed
 *     safe      email was added …
 * and for a JSON typo: "Candidate contract — line 4, column 3: Expected ',' between properties".
 * The raw JSON stays below for copying. Works with the Monaco editors and with their plain fallback.
 */
(function () {
  'use strict';
  if (window.AEWContractsView) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const short = v => { const t = typeof v === 'string' ? v : JSON.stringify(v); return t && t.length > 60 ? t.slice(0, 57) + '…' : t; };
  const field = path => String(path || '').replace(/^\$\./, '').replace(/\.properties\./g, '.').replace(/^properties\./, '') || '(root)';

  function describe(c) {
    const f = field(c.path);
    switch (c.kind) {
      case 'type-changed': return 'Type of ' + f.replace(/\.type$/, '') + ' changed: ' + short(c.before) + ' → ' + short(c.after);
      case 'removed': return f + ' was removed';
      case 'added': return f + ' was added';
      case 'required-added': return c.field + ' is now required';
      case 'required-removed': return c.field + ' is no longer required';
      case 'enum-narrowed': return 'Allowed values of ' + f.replace(/\.enum$/, '') + ' were narrowed';
      case 'endpoint-removed': return 'Endpoint ' + c.path + ' was removed';
      case 'endpoint-added': return 'Endpoint ' + c.path + ' was added';
      case 'operation-removed': return 'Operation ' + c.path + ' was removed';
      case 'operation-added': return 'Operation ' + c.path + ' was added';
      case 'parameter-removed': return 'Parameter ' + (c.parameter || '') + ' (' + (c.in || '') + ') was removed from ' + c.path;
      case 'changed': return f + ' changed: ' + short(c.before) + ' → ' + short(c.after);
      default: return (c.kind || 'change') + ' at ' + c.path;
    }
  }
  function panel() {
    return [...document.querySelectorAll('.engineering-overlay .eng-stack')].find(s => s.offsetParent && /Detect breaking changes/.test(s.textContent));
  }
  function box(p) {
    let b = p.querySelector('.eng-contract-summary');
    if (!b) {
      b = document.createElement('div'); b.className = 'eng-contract-summary'; b.setAttribute('aria-live', 'polite');
      const editors = p.querySelectorAll(':scope > .eng-editor, :scope > div:last-child');
      const last = editors[editors.length - 1] || p.lastElementChild;
      last.before(b);
    }
    return b;
  }
  function render(kind, data) {
    const p = panel(); if (!p) return;
    const b = box(p);
    if (kind === 'diff') {
      const changes = Array.isArray(data.changes) ? data.changes : [];
      const breaking = changes.filter(c => c.breaking), safe = changes.filter(c => !c.breaking);
      b.dataset.tone = breaking.length ? 'bad' : 'ok';
      b.innerHTML = '<b>' + (breaking.length ? '✗ Not compatible' : '✓ Compatible') + '</b> <span>' +
        (changes.length ? breaking.length + ' breaking · ' + safe.length + ' safe' : 'no differences') + '</span>' +
        '<ul>' + breaking.concat(safe).map(c => '<li data-breaking="' + !!c.breaking + '"><em>' + (c.breaking ? 'BREAKING' : 'safe') + '</em>' + esc(describe(c)) + '</li>').join('') + '</ul>';
    } else if (kind === 'validate') {
      const errs = data.errors || data.violations || [];
      const ok = data.valid !== false && !errs.length;
      b.dataset.tone = ok ? 'ok' : 'bad';
      b.innerHTML = '<b>' + (ok ? '✓ The payload matches the candidate contract' : '✗ The payload does not match') + '</b>' +
        (errs.length ? '<ul>' + errs.map(e => '<li data-breaking="true"><em>' + esc(e.path || e.instancePath || '$') + '</em>' + esc(e.message || e.error || JSON.stringify(e)) + '</li>').join('') + '</ul>' : '');
    } else {
      b.dataset.tone = 'bad'; b.innerHTML = '<b>✗ ' + esc(data) + '</b>';
    }
  }

  // the answers of the contract endpoints
  const nativeFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const kind = /\/api\/contracts\/(openapi-)?diff\b/.test(url) ? 'diff' : /\/api\/contracts\/validate\b/.test(url) ? 'validate' : '';
    const p = nativeFetch(input, init);
    if (kind) p.then(r => r.clone().json()).then(d => { if (d && d.ok !== false) render(kind, d); }).catch(() => { });
    return p;
  };

  // JSON typos: before the panel parses, say where
  function editorTexts(p) {
    const out = [];
    p.querySelectorAll('section').forEach(sec => {
      if (sec.querySelector('section')) return;                      // only the innermost: one title, one editor
      const title = (sec.querySelector('h3') || {}).textContent || '';
      if (!/contract|payload/i.test(title)) return;
      const ta = sec.querySelector('textarea');
      let text = ta ? ta.value : null;
      if (text == null && window.monaco && monaco.editor) {
        const host = sec.querySelector('.monaco-editor');
        const ed = host && monaco.editor.getEditors().find(e => host.contains(e.getContainerDomNode()) || e.getContainerDomNode().contains(host));
        if (ed) text = ed.getValue();
      }
      if (text != null) out.push({ title: title.trim(), text });
    });
    return out;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.engineering-overlay button');
    if (!b || !/Detect breaking changes|Validate payload/.test(b.textContent)) return;
    const p = panel(); if (!p || !window.AEWEditor) return;
    const want = /Validate/.test(b.textContent) ? /Candidate|Payload/i : /Baseline|Candidate/i;
    for (const ed of editorTexts(p)) {
      if (!want.test(ed.title)) continue;
      const err = window.AEWEditor.jsonError(ed.text);
      if (err) { render('error', ed.title + ' — line ' + (err.line + 1) + ', column ' + (err.col + 1) + ': ' + err.message); return; }
    }
  }, true);

  const st = document.createElement('style');
  st.textContent = `.eng-contract-summary{padding:10px 12px;border-radius:10px;border:1px solid var(--line2);font-size:12.5px;line-height:1.5}
.eng-contract-summary[data-tone=ok]{border-color:color-mix(in srgb,var(--ok,#22c55e) 45%,transparent);background:color-mix(in srgb,var(--ok,#22c55e) 8%,transparent)}
.eng-contract-summary[data-tone=bad]{border-color:color-mix(in srgb,var(--err,#f2555a) 45%,transparent);background:color-mix(in srgb,var(--err,#f2555a) 7%,transparent)}
.eng-contract-summary>span{color:var(--fg3);margin-left:6px}
.eng-contract-summary ul{margin:8px 0 0;padding:0;list-style:none;display:grid;gap:4px}
.eng-contract-summary li{display:flex;gap:10px;align-items:baseline;font-family:var(--mono,monospace);font-size:12px}
.eng-contract-summary li em{font-style:normal;font-weight:700;font-size:10px;min-width:64px;color:var(--ok,#22c55e)}
.eng-contract-summary li[data-breaking=true] em{color:var(--err,#f2555a)}`;
  (document.head || document.documentElement).appendChild(st);
  window.AEWContractsView = { describe, render };
})();
