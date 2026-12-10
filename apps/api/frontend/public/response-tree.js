/* Response Tree view (V59) — builds only what is open.
 *
 * The old Tree rendered EVERY node of the response up front (collapsed ones too, just hidden), and
 * stored a JSON copy of each object's whole subtree in an attribute of that object's row — a 1.2 MB
 * response produced ~20 MB of HTML, took >1 s to show, and every expand/collapse re-rendered all of it.
 *
 * Now:
 *   • children are created when their node is opened (same default: depth ≥ 2 starts closed);
 *   • open/close happens in place — no full re-render;
 *   • big objects / arrays show 300 children at a time ("Show 300 more · Show all N");
 *   • the value behind a row is looked up when it is needed (right-click menu: Copy value, Create
 *     variable, Add assertion…), not stored in the page.
 * Same markup and classes as before (tnode / tarrow / tval-wrap / tkey / tkids / j-*), same JSONPath
 * format, same t.treeExpanded memory, so styles, the context menu and Find keep working.
 */
(function () {
  'use strict';
  if (window.AEWResponseTree) return;
  const CHUNK = 300;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let parsedText = null, parsedData;

  function pathOf(segs) {
    let out = '$';
    segs.forEach(s => { out += s.index !== undefined ? '[' + s.index + ']' : '.' + s.key; });
    return out;
  }
  function valueAt(data, segs) {
    let v = data;
    for (const s of segs) { if (v == null) return undefined; v = s.index !== undefined ? v[s.index] : v[s.key]; }
    return v;
  }
  function leaf(v) {
    if (v === null) return '<span class="j-null">null</span>';
    if (typeof v === 'string') return '<span class="j-s">' + esc(JSON.stringify(v)) + '</span>';
    if (typeof v === 'number') return '<span class="j-n">' + esc(String(v)) + '</span>';
    if (typeof v === 'boolean') return '<span class="j-b">' + v + '</span>';
    return esc(String(v));
  }
  function isCollapsed(t, path, depth) {
    t.treeExpanded = t.treeExpanded || {};
    return t.treeExpanded[path] === undefined ? depth >= 2 : !t.treeExpanded[path];
  }
  function entriesOf(value) {
    return Array.isArray(value) ? value.length : Object.keys(value).length;
  }
  function childrenHtml(t, value, segs, depth, from, to) {
    let html = '';
    if (Array.isArray(value)) {
      for (let i = from; i < to; i++) html += nodeHtml(t, String(i), value[i], segs.concat([{ index: i }]), depth + 1);
    } else {
      const keys = Object.keys(value);
      for (let i = from; i < to; i++) html += nodeHtml(t, keys[i], value[keys[i]], segs.concat([{ key: keys[i] }]), depth + 1);
    }
    return html;
  }
  function moreHtml(shown, total) {
    if (shown >= total) return '';
    const next = Math.min(CHUNK, total - shown);
    return '<div class="tmore" data-tree-more="' + shown + '"><button type="button" class="mini" data-tree-next>Show ' + next.toLocaleString() +
      ' more</button><button type="button" class="mini" data-tree-all>Show all ' + total.toLocaleString() + '</button><span>' +
      shown.toLocaleString() + ' of ' + total.toLocaleString() + '</span></div>';
  }
  function nodeHtml(t, key, value, segs, depth) {
    const path = pathOf(segs);
    const label = key === null ? '' : '<span class="tkey">' + esc(key) + ':</span> ';
    const segAttr = esc(JSON.stringify(segs));
    if (value && typeof value === 'object') {
      const n = entriesOf(value);
      if (!n) return '<div class="tnode">' + label + '<span class="thint">' + (Array.isArray(value) ? '[]' : '{}') + '</span></div>';
      const collapsed = isCollapsed(t, path, depth);
      const hint = Array.isArray(value) ? '[' + n.toLocaleString() + ']' : '{' + n.toLocaleString() + '}';
      const kids = collapsed ? '' : childrenHtml(t, value, segs, depth, 0, Math.min(n, CHUNK)) + moreHtml(Math.min(n, CHUNK), n);
      return '<div class="tnode' + (collapsed ? ' collapsed' : '') + '" data-depth="' + depth + '" data-segs="' + segAttr + '">' +
        '<span class="tarrow" data-restree-toggle="' + esc(path) + '">' + (collapsed ? '&#9656;' : '&#9662;') + '</span>' +
        '<span class="tval-wrap" data-res-path="' + esc(path) + '">' + label + '<span class="thint">' + hint + '</span></span>' +
        '<div class="tkids"' + (collapsed ? '' : ' data-built="1"') + '>' + kids + '</div></div>';
    }
    return '<div class="tnode" data-segs="' + segAttr + '"><span class="tarrow"></span><span class="tval-wrap" data-res-path="' + esc(path) + '">' + label + leaf(value) + '</span></div>';
  }

  function current() { const a = window.__AEW; return a && a.T ? a.T() : null; }
  function rootData() { return parsedData; }
  function segsOf(node) { try { return JSON.parse(node.getAttribute('data-segs') || '[]'); } catch (_) { return []; } }

  function render($p, t, text) {
    let data;
    if (text === parsedText) data = parsedData;
    else {
      try { data = JSON.parse(text); }
      catch (e) {
        $p.append('<div class="notebox">This response isn\'t <b>strict JSON</b> — the Tree view needs valid JSON to walk. Pick <b>Pretty</b> or <b>Raw</b> instead.</div>');
        return;
      }
      parsedText = text; parsedData = data;
    }
    $p.append('<div class="res-tree" id="resTreeRoot">' + nodeHtml(t, null, data, [], 0) + '</div>');
  }

  // open / close in place (the old handler re-rendered the whole response)
  document.addEventListener('click', e => {
    const arrow = e.target.closest && e.target.closest('#resTreeRoot [data-restree-toggle]');
    const more = !arrow && e.target.closest && e.target.closest('#resTreeRoot [data-tree-next],#resTreeRoot [data-tree-all]');
    if (!arrow && !more) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    const t = current(); if (!t) return;
    const node = (arrow || more).closest('.tnode');
    const segs = segsOf(node), value = valueAt(rootData(), segs);
    if (!value || typeof value !== 'object') return;
    const depth = +node.getAttribute('data-depth') || segs.length;
    const kids = node.querySelector(':scope > .tkids');
    const total = entriesOf(value);
    if (more) {
      const box = more.closest('[data-tree-more]'), shown = +box.getAttribute('data-tree-more');
      const upto = more.hasAttribute('data-tree-all') ? total : Math.min(total, shown + CHUNK);
      box.insertAdjacentHTML('beforebegin', childrenHtml(t, value, segs, depth, shown, upto) + moreHtml(upto, total));
      box.remove();
      return;
    }
    const path = arrow.getAttribute('data-restree-toggle');
    t.treeExpanded = t.treeExpanded || {};
    const willOpen = node.classList.contains('collapsed');
    t.treeExpanded[path] = willOpen;
    node.classList.toggle('collapsed', !willOpen);
    arrow.innerHTML = willOpen ? '&#9662;' : '&#9656;';
    if (willOpen && !kids.hasAttribute('data-built')) {
      kids.innerHTML = childrenHtml(t, value, segs, depth, 0, Math.min(total, CHUNK)) + moreHtml(Math.min(total, CHUNK), total);
      kids.setAttribute('data-built', '1');
    }
    try { window.__AEW.saveSoon ? window.__AEW.saveSoon() : null; } catch (_) { }
  }, true);

  // the right-click menu reads the value from data-res-value: provide it just in time
  document.addEventListener('contextmenu', e => {
    const wrap = e.target.closest && e.target.closest('#resTreeRoot .tval-wrap');
    if (!wrap) return;
    const node = wrap.closest('.tnode'), value = valueAt(rootData(), segsOf(node));
    wrap.setAttribute('data-res-value', JSON.stringify(Array.isArray(value) ? value.length + ' item(s)' : value === undefined ? null : value));
  }, true);

  const st = document.createElement('style');
  st.textContent = '.res-tree .tmore{display:flex;align-items:center;gap:6px;margin:4px 0 4px 12px;font:11.5px var(--font,system-ui);color:var(--fg3)}';
  (document.head || document.documentElement).appendChild(st);

  window.AEWResponseTree = { render, valueAt: segs => valueAt(rootData(), segs), CHUNK };
})();
