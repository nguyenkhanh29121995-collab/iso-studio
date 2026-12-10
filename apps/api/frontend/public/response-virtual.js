/* Virtualized Pretty / Raw view for big responses (V59).
 *
 * "Show all" on a 20 000-item array put 80 000 rows in the page: ~5 s to build, and every scroll frame
 * re-laid-out the whole list (~0.7 s per frame), which also made every page-wide DOM query slow.
 *
 * The code renderer now hands rows over here when there are many of them (AEWVirtualCode.mount).
 * Rows are kept as HTML strings in blocks of 200; a block is turned into DOM only while it is near the
 * visible part of the scroller (IntersectionObserver) and turned back into an empty spacer of its
 * measured height when it is far away, so the page holds a few hundred rows at any time. Works with
 * Wrap on (variable row heights: estimated first, measured once rendered), folding (rows are rebuilt
 * by the renderer as before) and Find (AEWVirtualCode.texts / reveal).
 */
(function () {
  'use strict';
  if (window.AEWVirtualCode) return;
  const BLOCK = 200, THRESHOLD = 3000, LINE = 20.6, MARGIN = '1200px 0px';

  function scrollParent(el) {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (/(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1) return e;
    }
    return null;
  }

  function mount(code, rows, texts) {
    const v = { rows, texts: texts || [], blocks: [], io: null, listeners: [] };
    code.__vcode = v;
    code.classList.add('vcode');
    code.textContent = '';
    const wrap = code.classList.contains('wrap');
    const perLine = 140;                                       // estimate until measured
    for (let b = 0; b * BLOCK < rows.length; b++) {
      const div = document.createElement('div');
      div.className = 'vblock'; div.dataset.start = String(b * BLOCK);
      let est = 0;
      const end = Math.min(rows.length, (b + 1) * BLOCK);
      for (let i = b * BLOCK; i < end; i++) est += wrap ? Math.max(1, Math.ceil(((v.texts[i] || '').length + 8) / perLine)) * LINE : LINE;
      div.style.height = Math.round(est) + 'px';
      v.blocks.push(div); code.appendChild(div);
    }
    const start = () => {
      if (!code.isConnected) return void requestAnimationFrame(start);
      v.io = new IntersectionObserver(entries => {
        entries.forEach(en => { if (en.isIntersecting) renderBlock(code, en.target); else releaseBlock(en.target); });
      }, { root: scrollParent(code) || code, rootMargin: MARGIN });
      v.blocks.forEach(b => v.io.observe(b));
      // A big jump (dragging the scrollbar, Ctrl+End, Find) lands on blocks the observer has not
      // rendered yet; it would only fill them on the next frame (a blank flash). The scroll event comes
      // before the paint, so fill the blocks under the viewport right there.
      const scroller = scrollParent(code) || code;
      v.onScroll = () => fillViewport(code, scroller);
      scroller.addEventListener('scroll', v.onScroll, { passive: true });
    };
    requestAnimationFrame(start);
    renderBlock(code, v.blocks[0]);                            // first screen without waiting
    return code;
  }
  function renderBlock(code, block) {
    if (!block || block.dataset.on === '1') return;
    const v = code.__vcode, s = +block.dataset.start;
    block.innerHTML = v.rows.slice(s, s + BLOCK).join('');
    block.style.height = '';
    block.dataset.on = '1';
    v.listeners.forEach(fn => { try { fn(block); } catch (_) { } });
  }
  function releaseBlock(block) {
    if (block.dataset.on !== '1') return;
    if (block.contains(document.activeElement) || (getSelection && getSelection().rangeCount && block.contains(getSelection().anchorNode))) return;
    block.style.height = block.offsetHeight + 'px';           // keep its real height
    block.textContent = '';
    block.dataset.on = '';
  }
  function fillViewport(code, scroller) {
    const v = code.__vcode; if (!v || !code.isConnected) return;
    const top = scroller.getBoundingClientRect().top, bottom = top + scroller.clientHeight;
    // binary search the first block whose bottom is below the top of the viewport
    let lo = 0, hi = v.blocks.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (v.blocks[mid].getBoundingClientRect().bottom < top) lo = mid + 1; else hi = mid; }
    for (let i = lo; i < v.blocks.length; i++) {
      const r = v.blocks[i].getBoundingClientRect();
      if (r.top > bottom) break;
      renderBlock(code, v.blocks[i]);
    }
  }
  function rowEl(code, index) {
    const v = code && code.__vcode; if (!v) return null;
    const block = v.blocks[Math.floor(index / BLOCK)]; if (!block) return null;
    renderBlock(code, block);
    return block.children[index % BLOCK] || null;
  }
  function reveal(code, index) {
    const row = rowEl(code, index);
    if (row) row.scrollIntoView({ block: 'center', inline: 'nearest' });
    return row;
  }

  const st = document.createElement('style');
  st.textContent = '.code.vcode>.vblock{display:block}.code.vcode>.vblock:not([data-on="1"]){contain:strict}';
  (document.head || document.documentElement).appendChild(st);

  window.AEWVirtualCode = {
    threshold: THRESHOLD, BLOCK, mount, reveal, rowEl,
    isVirtual: code => !!(code && code.__vcode),
    texts: code => (code && code.__vcode ? code.__vcode.texts : null),
    onRender: (code, fn) => { if (code && code.__vcode) code.__vcode.listeners.push(fn); },
  };
})();
