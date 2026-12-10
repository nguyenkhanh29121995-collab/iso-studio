/* Code snippet follows request edits (V66 — split out of app-fixes.js)
 *
 * While the Code laboratory panel is open, any edit to the request regenerates the snippet.
 */
(function(){
  'use strict';

  /* -------------------------------------------------- code snippet follows request edits */
  // The Code laboratory snippet was generated when the panel opened (and on tab switches) only, so
  // editing the method, URL, params, headers, auth or body left it stale. While the panel is open,
  // regenerate it shortly after any edit — via the panel's own language "change" handler.
  let snipTimer=0;
  function codePanelOpen(){ const r=document.getElementById('rightSidebar'); return !!(r&&r.classList.contains('open')&&r.getAttribute('data-panel')==='code'); }
  function refreshSnippet(){
    if(!codePanelOpen()||!window.jQuery) return;
    const sel=document.getElementById('codeLang'); if(!sel) return;
    jQuery(sel).trigger('change');
  }
  function scheduleSnippet(e){
    const t=e&&e.target;
    if(t&&t.closest&&(t.closest('#rightSidebar')||t.closest('.engineering-overlay')||t.closest('#modal')||t.matches('#collectionSearch,[placeholder^="Search"],[placeholder^="Filter"]'))) return;
    if(!codePanelOpen()) return;
    clearTimeout(snipTimer); snipTimer=setTimeout(refreshSnippet,220);
  }
  ['input','change'].forEach(ev=>document.addEventListener(ev,scheduleSnippet,true));
  document.addEventListener('keyup',e=>{ if(e.target&&e.target.closest&&e.target.closest('#bodyEditor')) scheduleSnippet(e); },true);
  // method / body type / auth type dropdowns change through jQuery
  (function hookSnip(){ if(!window.jQuery) return void setTimeout(hookSnip,100); jQuery(document).on('change','select',function(e){ scheduleSnippet(e); }); })();
  // rows added / removed / toggled by clicks (checkbox, delete row, bulk edit)
  document.addEventListener('click',e=>{ const t=e.target; if(t&&t.closest&&t.closest('#reqPanel, .req-head, #methodChoice, .method-menu')) scheduleSnippet(e); },true);

})();
