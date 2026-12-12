/* V38 UI fixes — layout, offline Monaco fallback and Engineering Center keyboard/backdrop.
   Loaded as a plain script from index.html (source and dist). Self-contained and idempotent. */
(function () {
  'use strict';
  if (window.__AEW_UI_FIXES_V38__) return;
  window.__AEW_UI_FIXES_V38__ = true;

  const css = `
/* Request URL bar: icon-only actions when the centre column is narrow, wrap as a last resort */
.urlbar{flex-wrap:wrap;row-gap:8px}
.urlbar .urlwrap{min-width:220px}
.main.aew-compact .urlbar .action-button>span{display:none}
.main.aew-compact .urlbar .action-button{padding-left:10px;padding-right:10px}
/* Response header: tabs always fully visible; actions and status wrap to a second row */
.res-head{flex-wrap:wrap;row-gap:6px}
.res-head #resTabs{flex:1 0 auto;min-width:max-content}
.res-head.aew-res-stack #resTabs{flex:1 0 100%}
/* Environments drawer at its default (narrow) width */
#envPane .drawer-body>.row{flex-wrap:wrap;gap:6px}
#envPane .drawer-body>.row>label{flex:0 0 100%;margin:0}
#envPane .drawer-body>.row>.cselect{flex:1 1 110px;min-width:110px}
#envPane .drawer-body>.row>.btn{flex:0 0 auto;padding-left:10px;padding-right:10px}
#envPane table.kv td.act{white-space:nowrap}
#envPane table.kv col.action-col{width:58px!important}
#envPane.aew-narrow table.kv col:nth-child(2){width:32%!important}
#envPane.aew-narrow table.kv col:nth-child(3){width:43%!important}
#envPane.aew-narrow table.kv col:nth-child(4){width:25%!important}
/* Code Laboratory without Monaco (offline / CDN blocked): show the built-in renderer */
.aew-monaco-offline #codePane .monaco-snippet,.aew-monaco-offline #codePane .monaco-deferred{display:none!important}
.aew-monaco-offline #codePane .legacy-code-source{opacity:1!important;pointer-events:auto!important;width:auto!important;height:auto!important;position:relative!important;overflow:auto!important;flex:1 1 auto!important;min-height:0!important}
.aew-monaco-offline #codePane .studio-code-body::before{content:"Offline viewer: Monaco editor could not be loaded";display:block;flex:0 0 auto;padding:6px 12px;font:600 10.5px/1.4 var(--font,inherit);color:var(--fg3);border-bottom:1px solid var(--line)}
.eng-editor-offline{min-height:0}
.eng-editor-fallback{display:block;width:100%;box-sizing:border-box;margin:0;padding:10px 12px;resize:vertical;border:1px solid var(--line2,var(--line));border-radius:8px;background:var(--input,var(--bg2));color:var(--fg);font:12px/1.55 var(--mono,monospace);tab-size:2;white-space:pre;overflow:auto}
#resPanel .code-more{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0 4px;padding:8px 12px;border:1px dashed var(--line2,var(--line));border-radius:8px;color:var(--fg2);font-size:12px}
#resPanel .code-more span{flex:1;min-width:160px}
/* Error boundaries (V40): a failed feature shows a small card instead of blanking the app */
.aew-feature-error{position:fixed;right:60px;bottom:44px;z-index:2147483000;display:grid;gap:6px;max-width:min(420px,calc(100vw - 32px));padding:12px 14px;border:1px solid color-mix(in srgb,var(--err,#f0483e) 55%,var(--line,#333));border-left-width:4px;border-radius:10px;background:var(--bg2,#1f1f1f);color:var(--fg,#e6e6e6);box-shadow:var(--shadow,0 8px 28px #0008);font:12.5px/1.45 var(--sans,system-ui,sans-serif)}
.aew-feature-error b{color:var(--fg,#e6e6e6);font-weight:600}
.aew-feature-error span{color:var(--fg2,#a6a6a6);font:11.5px/1.45 var(--mono,monospace);overflow-wrap:anywhere;max-height:5.8em;overflow:auto}
.aew-feature-error div{display:flex;gap:6px;flex-wrap:wrap}
.aew-feature-error div button:last-child{margin-left:auto}
.aew-crash{position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;padding:24px;background:var(--bg,#1c1c1c);color:var(--fg,#e6e6e6);font:14px/1.55 var(--sans,system-ui,sans-serif)}
.aew-crash-card{width:min(560px,100%);padding:24px;border:1px solid var(--line,#333);border-radius:12px;background:var(--bg2,#212121);box-shadow:var(--shadow,0 8px 28px #0008)}
.aew-crash-card h1{margin:0 0 8px;font-size:18px}
.aew-crash-card p{margin:0 0 12px;color:var(--fg2,#a6a6a6)}
.aew-crash-card pre{margin:0 0 16px;padding:10px 12px;max-height:160px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;border-radius:8px;background:var(--input,#1a1a1a);color:var(--err,#f0483e);font:12px/1.5 var(--mono,monospace)}
.aew-crash-actions{display:flex;gap:8px}
/* Engineering Center: keep the resize grip from covering the last row */
.engineering-overlay .aew-eng-scroll{padding-bottom:48px!important}
`;
  const style = document.createElement('style');
  style.id = 'aew-ui-fixes-v38';
  style.textContent = css;
  (document.head || document.documentElement).appendChild(style);

  /* ---- width-driven classes (no container queries: they would re-parent fixed menus) ---- */
  const sized = new WeakSet();
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(entries => {
    for (const entry of entries) {
      const el = entry.target, w = entry.contentRect.width;
      if (el.classList.contains('main')) el.classList.toggle('aew-compact', w < 820);
      if (el.id === 'envPane') el.classList.toggle('aew-narrow', w > 0 && w < 440);
      if (el.classList.contains('res-head')) layoutResHead(el);
    }
  }) : null;
  function watchSizes() {
    if (!ro) return;
    for (const el of document.querySelectorAll('.main, #envPane, .res-head')) {
      if (!sized.has(el)) { sized.add(el); ro.observe(el); }
    }
  }

  /* Response header: when tabs + actions + status do not fit on one row, put the tabs on
     their own row instead of letting a single item (e.g. the download menu) wrap alone. */
  function layoutResHead(head) {
    const tabs = head.querySelector('#resTabs');
    if (!tabs) return;
    const items = [...tabs.querySelectorAll('.subtab')].filter(t => t.offsetParent);
    if (!items.length) return;
    const ts = getComputedStyle(tabs);
    const tabsWidth = items[items.length - 1].getBoundingClientRect().right - items[0].getBoundingClientRect().left
      + (parseFloat(ts.paddingLeft) || 0) + (parseFloat(ts.paddingRight) || 0);
    const hs = getComputedStyle(head), gap = parseFloat(hs.columnGap) || 0;
    const others = [...head.children].filter(c => c !== tabs && c.offsetParent);
    const need = tabsWidth + others.reduce((sum, c) => sum + c.getBoundingClientRect().width + gap, 0);
    const avail = head.clientWidth - (parseFloat(hs.paddingLeft) || 0) - (parseFloat(hs.paddingRight) || 0);
    head.classList.toggle('aew-res-stack', need > avail + 0.5);
  }

  /* Response body is rendered with a line budget (see renderCode); these buttons raise it. */
  document.addEventListener('click', event => {
    const btn = event.target.closest && event.target.closest('[data-code-more],[data-code-all]');
    if (!btn) return;
    const tab = window.__AEW && window.__AEW.T && window.__AEW.T();
    if (!tab) return;
    const shown = Math.max(tab.__codeShown || 0, 2000);
    tab.__codeShown = btn.hasAttribute('data-code-all') ? Infinity : shown + 5000;
    const active = document.querySelector('#resTabs .subtab.active');
    if (active) active.click();
  });

  /* ---- Monaco availability ---- */
  const MONACO_TIMEOUT_MS = 15000;  // generous: slow proxies must not trigger the fallback
  const firstSeen = new WeakMap();
  function markMonacoOffline(reason) {
    if (window.__AEW_MONACO_OFFLINE__) return;
    window.__AEW_MONACO_OFFLINE__ = true;
    document.documentElement.classList.add('aew-monaco-offline');
    window.dispatchEvent(new CustomEvent('aew:monaco-offline', { detail: { reason } }));
  }
  window.addEventListener('error', event => {
    const t = event.target;
    if (t && t.tagName === 'SCRIPT' && /monaco-editor|\/vs\/loader/.test(t.src || '')) markMonacoOffline('script-error');
  }, true);
  // @monaco-editor/react rejects with the script's error Event; treat it as "offline" instead of an uncaught error.
  window.addEventListener('unhandledrejection', event => {
    const r = event.reason, t = r && r.target;
    if (r instanceof Event && t && t.tagName === 'SCRIPT' && /monaco-editor|\/vs\/loader/.test(t.src || '')) {
      event.preventDefault();
      markMonacoOffline('loader-rejected');
    }
  });
  function checkMonacoTimeout() {
    if (window.__AEW_MONACO_OFFLINE__) return;
    const now = Date.now();
    for (const host of document.querySelectorAll('#codePane.active .monaco-snippet, .engineering-overlay .eng-editor')) {
      if (host.querySelector('.monaco-editor')) { firstSeen.delete(host); continue; }
      if (!firstSeen.has(host)) firstSeen.set(host, now);
      else if (now - firstSeen.get(host) > MONACO_TIMEOUT_MS) { markMonacoOffline('timeout'); return; }
    }
  }

  /* ---- Engineering Center: Escape and backdrop click close it ---- */
  function engineeringOverlay() { return document.querySelector('.engineering-overlay'); }
  function closeEngineering() {
    const btn = document.querySelector('.engineering-overlay [aria-label="Close Engineering Center"]');
    if (btn) { btn.click(); return true; }
    return false;
  }
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || !engineeringOverlay()) return;
    const t = event.target;
    if (t && t.closest && t.closest('.monaco-editor')) return;           // Monaco uses Esc for widgets
    if (document.querySelector('.eng-select-menu')) return;              // let an open dropdown close first
    if (closeEngineering()) event.preventDefault();
  });
  let downOnBackdrop = false;
  document.addEventListener('pointerdown', event => { downOnBackdrop = event.target === engineeringOverlay(); }, true);
  document.addEventListener('click', event => {
    const overlay = engineeringOverlay();
    if (overlay && downOnBackdrop && event.target === overlay) closeEngineering();
    downOnBackdrop = false;
  }, true);
  function markEngineeringScroll() {
    const grid = document.querySelector('.engineering-overlay section');
    if (!grid) return;
    for (const el of grid.querySelectorAll('*')) {
      if (el.classList.contains('aew-eng-scroll')) return;
    }
    let best = null;
    for (const el of grid.querySelectorAll('div,main,section')) {
      const s = getComputedStyle(el);
      if (/(auto|scroll)/.test(s.overflowY) && el.clientHeight > 200 && (!best || el.clientWidth * el.clientHeight > best.clientWidth * best.clientHeight)) best = el;
    }
    if (best) best.classList.add('aew-eng-scroll');
  }

  function labelIconButtons() {
    const save = document.getElementById('save');
    if (save && !save.title) save.title = 'Save request';
  }
  /* Several failing features: stack their cards instead of drawing them on top of each other. */
  function stackErrorCards() {
    let bottom = 44;
    for (const card of document.querySelectorAll('.aew-feature-error')) {
      card.style.bottom = bottom + 'px';
      bottom += card.getBoundingClientRect().height + 8;
    }
  }
  window.addEventListener('aew:component-error', () => requestAnimationFrame(() => requestAnimationFrame(stackErrorCards)));

  function tick() {
    stackErrorCards();
    watchSizes(); checkMonacoTimeout(); markEngineeringScroll(); labelIconButtons();
    const head = document.querySelector('.res-head'); if (head) layoutResHead(head);
  }
  const start = () => { tick(); setInterval(() => { if (!document.hidden) tick(); }, 1000); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
