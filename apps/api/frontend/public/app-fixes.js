/* AEW app fixes (V28) — small global repairs that are not owned by any one feature module.
 *
 * 1. One separator line between request and response: the splitter already draws a 1px line and
 *    .pane-res drew its own border-top right under it (two lines; on scaled displays they separate).
 * 2. No password-manager autofill into app fields: any <input type="password"> gets
 *    autocomplete="new-password", so Chrome stops pairing it with the nearest text field — which was
 *    the sidebar search, filled with the saved login ("admin") when an auth form appeared. Search
 *    fields that still get autofilled are cleared again.
 * 3. Flow toolbar: proper icons and widths (text glyphs overlapped: "+ Block❓", "↔/").
 * 4. Right-rail Console button shows as active while the console drawer is open.
 */
(function(){
  'use strict';
  if(window.AEWAppFixes) return;

  const css=`
.request-workspace .pane-res{border-top-color:transparent!important}
/* autofill detector (see below) */
@keyframes aewAutofillStart{from{opacity:.999}to{opacity:1}}
input:-webkit-autofill{animation-name:aewAutofillStart;animation-duration:.001s}
/* flow toolbar */
.flow-toolbar-inner button svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;display:block}
.flow-toolbar-inner button.aew-ftb-text{width:auto!important;padding:0 10px!important;display:inline-flex!important;align-items:center;gap:6px;font-family:var(--sans,inherit)!important;font-size:12.5px;font-weight:600;white-space:nowrap}
.flow-toolbar-inner button[disabled]{opacity:.4;cursor:default}
.flow-toolbar-inner .ftb-run{display:inline-flex!important;align-items:center;gap:6px}
.flow-toolbar-inner .ftb-run svg{width:12px;height:12px;fill:currentColor;stroke:none}
.flow-toolbar-inner .ftb-debug{width:auto!important;padding:0 10px!important;display:inline-flex!important;align-items:center;gap:6px;font-family:var(--sans,inherit)!important;font-size:12.5px}
/* sidebar tree: a real chevron with a comfortable hit area instead of the tiny ▸ glyph */
/* the box never rotates (rotating it moved the hover background and shifted the icon) — only the chevron does */
#sideBody .node .caret,#sideBody .node.open .caret,#sideBody .node .caret.open{width:20px!important;height:20px;display:inline-grid!important;place-items:center;font-size:0!important;color:var(--fg3);border-radius:5px;flex:none;margin-left:-5px;transform:none!important;transition:background .12s,color .12s;cursor:pointer}
#sideBody .node .caret::before{content:"";width:6px;height:6px;border-right:1.7px solid currentColor;border-bottom:1.7px solid currentColor;box-sizing:border-box;transform:translateX(-1px) rotate(-45deg);transition:transform .14s ease}
#sideBody .node.open .caret::before,#sideBody .node .caret.open::before{transform:translateY(-1px) rotate(45deg)}
#sideBody .node:hover .caret{color:var(--fg)}
#sideBody .node .caret:hover{background:var(--hover);color:var(--fg)}
/* Engineering Center: native resize grip (no "Resize" button); coloured scan progress.
   The grip sits in a 16px strip below the content: without it the grip overlapped the bottom of the
   content's scrollbar (Windows scrollbars have a ▼ button there), so grabbing it scrolled the page down. */
.engineering-resizer{display:none!important}
.engineering-overlay>section{resize:both;overflow:hidden;min-width:min(680px,calc(100vw - 24px));min-height:min(480px,calc(100vh - 24px));max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);padding-bottom:16px;box-sizing:border-box;border-bottom-right-radius:10px!important}
.engineering-overlay>section::after{content:"";position:absolute;right:3px;bottom:3px;width:11px;height:11px;pointer-events:none;opacity:.55;background:linear-gradient(135deg,transparent 0 45%,var(--fg3) 45% 52%,transparent 52% 66%,var(--fg3) 66% 73%,transparent 73% 87%,var(--fg3) 87% 94%,transparent 94%)}
.engineering-overlay>section:hover::after{opacity:.9}
.eng-scan-progress-track{height:8px!important}
.eng-scan-progress-track i{background-color:var(--accent)!important;background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.22) 0 7px,transparent 7px 14px),linear-gradient(90deg,var(--accent),color-mix(in srgb,var(--ok,#22c55e) calc(var(--p,0) * 1%),var(--accent)))!important;background-size:19.8px 19.8px,100% 100%!important;animation:aewScanStripes .7s linear infinite}
.eng-scan-progress.error .eng-scan-progress-track i{background:var(--err,#ef4444)!important;animation:none}
@keyframes aewScanStripes{to{background-position:19.8px 0,0 0}}
@media (prefers-reduced-motion:reduce){.eng-scan-progress-track i{animation:none}}
/* API Discovery: unresolved path constants form */
.eng-const-form{display:flex;flex-direction:column;gap:10px;padding:12px 14px;border:1px solid color-mix(in srgb,var(--warn,#d9a400) 45%,var(--line));border-radius:12px;background:color-mix(in srgb,var(--warn,#d9a400) 6%,var(--bg2))}
.eng-const-form header{display:flex;flex-direction:column;gap:3px}.eng-const-form header b{font-size:12px}.eng-const-form header span{font-size:11px;color:var(--fg3)}
.eng-const-rows{display:flex;flex-direction:column;gap:6px;max-height:260px;overflow:auto}
.eng-const-rows label{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) auto;gap:10px;align-items:center}
.eng-const-rows code{font:11.5px var(--mono,monospace);color:var(--fg2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.eng-const-rows input{height:30px;font:12px var(--mono,monospace)}.eng-const-rows span{font-size:10.5px;color:var(--fg3);white-space:nowrap}
.eng-const-form>.btn{align-self:flex-start}
.eng-const-form header span,.eng-const-form code,.eng-const-form label span,.eng-const-form header b{text-transform:none!important;letter-spacing:0!important}
.eng-const-form header span{font:11px/1.5 var(--font,inherit)!important;color:var(--fg3)!important}
.eng-const-form code{font:11.5px var(--mono,monospace)!important}
/* API Discovery: library chips + 'added after this scan' notice */
.eng-lib-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.eng-lib-chips span{display:inline-flex;align-items:center;gap:6px;padding:3px 4px 3px 8px;border:1px solid var(--line);border-radius:999px;background:var(--bg2);font:11.5px var(--mono,monospace)!important;color:var(--fg2)!important;text-transform:none!important;letter-spacing:0!important}
.eng-lib-chips i{font:700 9px var(--font,inherit);text-transform:uppercase;color:var(--accent);font-style:normal}
.eng-lib-chips button{border:0;background:transparent;color:var(--fg3);cursor:pointer;width:18px;height:18px;border-radius:50%;line-height:1;padding:0}
.eng-lib-chips button:hover{background:var(--hover);color:var(--fg)}
.eng-lib-pending{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;border:1px solid color-mix(in srgb,var(--accent) 45%,var(--line));border-radius:12px;background:color-mix(in srgb,var(--accent) 8%,var(--bg2));font-size:12px}
.eng-lib-pending span{text-transform:none!important;letter-spacing:0!important;color:var(--fg)!important}
.eng-lib-pending .btn{flex:none}
/* Engineering Center: HTTP methods in their usual colours (the labels already carry "method get"… classes) */
.engineering-overlay .method.get{--m:var(--get,#00a862)}
.engineering-overlay .method.post{--m:var(--post,#f2c94c)}
.engineering-overlay .method.put{--m:var(--put,#2f80ed)}
.engineering-overlay .method.patch{--m:var(--patch,#8e44ad)}
.engineering-overlay .method.delete{--m:var(--delete,#eb5757)}
.engineering-overlay .method.head{--m:var(--head,#00a862)}
.engineering-overlay .method.options{--m:var(--options,#d946ef)}
.engineering-overlay .method{--m:var(--fg2)}
.engineering-overlay .eng-endpoints em.method,.engineering-overlay .method.get,.engineering-overlay .method.post,.engineering-overlay .method.put,.engineering-overlay .method.patch,.engineering-overlay .method.delete,.engineering-overlay .method.head,.engineering-overlay .method.options{color:var(--m)!important;background:color-mix(in srgb,var(--m) 14%,transparent);border:1px solid color-mix(in srgb,var(--m) 35%,transparent);border-radius:6px;padding:2px 0;text-align:center;font:800 10px/1.4 var(--mono,monospace)!important;letter-spacing:.02em;justify-self:start;min-width:52px}
.engineering-overlay .eng-endpoints>details{border-left:3px solid var(--line)}
.engineering-overlay .eng-endpoints>details:has(em.method.get){border-left-color:var(--get,#00a862)}
.engineering-overlay .eng-endpoints>details:has(em.method.post){border-left-color:var(--post,#f2c94c)}
.engineering-overlay .eng-endpoints>details:has(em.method.put){border-left-color:var(--put,#2f80ed)}
.engineering-overlay .eng-endpoints>details:has(em.method.patch){border-left-color:var(--patch,#8e44ad)}
.engineering-overlay .eng-endpoints>details:has(em.method.delete){border-left-color:var(--delete,#eb5757)}
/* API Discovery: base URL block */
.eng-baseurl{display:flex;flex-direction:column;gap:10px;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--bg2)}
.eng-baseurl header{display:flex;flex-direction:column;gap:3px}.eng-baseurl header b{font-size:12px}
.eng-baseurl header span,.eng-baseurl label>span{text-transform:none!important;letter-spacing:0!important;font:11px/1.4 var(--font,inherit)!important;color:var(--fg3)!important}
.eng-baseurl-grid{display:grid;grid-template-columns:minmax(140px,.7fr) minmax(160px,.8fr) minmax(220px,1.6fr);gap:10px;align-items:end}
.eng-baseurl-grid label{display:flex;flex-direction:column;gap:4px;min-width:0}
.eng-baseurl-grid label[hidden]{display:none}
.eng-baseurl-grid input,.eng-baseurl-grid select{height:32px}
.eng-baseurl-grid [data-bu="variable"],.eng-baseurl-grid [data-bu="value"]{font-family:var(--mono,monospace)}
.eng-baseurl-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.eng-bu-active{display:inline-flex!important;flex-direction:row!important;align-items:center;gap:6px;font-size:11.5px}
.eng-bu-preview{font:11px var(--mono,monospace)!important;color:var(--fg2)!important;text-transform:none!important;letter-spacing:0!important}
@media (max-width:820px){.eng-baseurl-grid{grid-template-columns:1fr}}
.eng-baseurl .eng-bu-active{text-transform:none!important;letter-spacing:0!important;font:12px/1.4 var(--font,inherit)!important;color:var(--fg2)!important}
/* dropdown menus are portalled to <body> with z-index 1000 — under the Engineering Center overlay (1600) */
.cselect-menu.open{z-index:10050!important}
.eng-baseurl .cselect-btn{height:32px;font:12.5px var(--font,inherit)!important;text-transform:none!important;letter-spacing:0!important}
/* tab strip "+" (new request) and "⌄" (all tabs) buttons: a clear hover / pressed / focus state in every theme */
#tabstrip ~ .newtab,.tabstrip-row .newtab,.tabstrip-row .tab-overflow-btn{transition:background-color .14s ease,color .14s ease,border-color .14s ease,transform .1s ease!important;cursor:pointer}
.tabstrip-row .newtab:hover,.tabstrip-row .tab-overflow-btn:hover,.tabstrip-row .tab-overflow.open .tab-overflow-btn{background:color-mix(in srgb,var(--fg) 14%,transparent)!important;border-color:color-mix(in srgb,var(--fg) 26%,transparent)!important;color:var(--fg)!important}
.tabstrip-row .newtab:hover{color:var(--accent)!important}
.tabstrip-row .newtab:active,.tabstrip-row .tab-overflow-btn:active{transform:scale(.92);background:color-mix(in srgb,var(--fg) 16%,transparent)!important}
.tabstrip-row .newtab:focus-visible,.tabstrip-row .tab-overflow-btn:focus-visible{outline:2px solid var(--accent)!important;outline-offset:-2px}
/* Tree view: long values without spaces (JSON-in-a-string, token lists…) wrap instead of running
   off the right edge, where they were cut off with no way to scroll to them (V58) */
.res-tree .tnode{overflow-wrap:anywhere;word-break:break-word;min-width:0}
.res-tree .tval-wrap,.res-tree .j-s{overflow-wrap:anywhere;word-break:break-word}
/* comments in XML / HTML (and JSONC) responses and bodies (V60) */
.code .j-c,.cl .j-c{color:var(--fg3);font-style:italic}
/* V86: the "Query parameters" caption of the Params tab reuses the sidebar's .side-head class, whose
   sticky / 44px / z-index rules made it float over the parameter rows while the table scrolled */
#reqPanel>.side-head{position:static!important;top:auto!important;z-index:auto!important;height:auto!important;min-height:0!important;padding:0 0 6px!important;background:none!important;backdrop-filter:none!important;border:0!important;box-shadow:none!important}
/* V93: no backdrop blur behind the full-screen Engineering Center / flow overlays. The blur was redone on every
   scroll frame of the content above it (≈70 ms per frame with a long API Discovery list — dragging the
   scrollbar froze the page); the backdrop is already 78% dark, so it is barely visible anyway. */
.engineering-overlay,.studio-flow-overlay{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:rgba(3,6,16,.84)!important}
/* V93: while the Engineering Center covers the screen, the app behind it is not drawn at all — its blurred
   panels and (Orbit) animated sky were repainted under every scroll frame of the overlay */
html.aew-ec-open body>#root{visibility:hidden!important}
html.aew-ec-open #orbitSky{visibility:hidden!important}
/* V94: sidebar rows line up like Postman — a folder's name starts where its sibling requests' names start
   (its arrow sits in the method column), at every depth and in every theme */
#sideBody .children>.node[data-folder]>.caret{margin-left:0!important}
/* console rail button */
.right-rail button[data-right-panel="console"].aew-foot-on{color:var(--accent)!important;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 40%,transparent)!important;background:color-mix(in srgb,var(--accent) 10%,transparent)!important}
`;
  const st=document.createElement('style'); st.id='aew-app-fixes'; st.textContent=css; (document.head||document.documentElement).appendChild(st);

  /* -------------------------------------------------- autofill hygiene */
  const CREDENTIAL_FIELD=el=>el.matches('input[type=password],[autocomplete="current-password"],[autocomplete="username"]');
  function harden(root){
    (root.querySelectorAll?root:document).querySelectorAll('input[type=password]:not([data-aew-ac])').forEach(i=>{
      i.setAttribute('autocomplete','new-password'); i.setAttribute('data-aew-ac','1');
      i.setAttribute('data-lpignore','true'); i.setAttribute('data-1p-ignore','true');
    });
    (root.querySelectorAll?root:document).querySelectorAll('input[type=search]:not([data-aew-ac]),input[id*="Search"]:not([data-aew-ac]),input[placeholder^="Search"]:not([data-aew-ac]),input[placeholder^="Filter"]:not([data-aew-ac])').forEach(i=>{
      if(i.closest('#loginForm,.login,form[action*="login"]')) return;
      i.setAttribute('autocomplete','off'); i.setAttribute('data-aew-ac','1'); i.setAttribute('data-lpignore','true'); i.setAttribute('data-1p-ignore','true');
      if(!i.name) i.name='aew-'+(i.id||'search')+'-'+Math.random().toString(36).slice(2,7);   // a unique name defeats remembered values
    });
  }
  // A field the browser autofilled anyway: if it is not a credential field, undo it.
  document.addEventListener('animationstart',e=>{
    if(e.animationName!=='aewAutofillStart') return;
    const el=e.target; if(!el||CREDENTIAL_FIELD(el)||el.closest('#loginForm,.login')) return;
    if(el.type==='password') return;
    const was=el.value;
    setTimeout(()=>{ if(el.value&&el.value===was){ el.value=''; el.dispatchEvent(new Event('input',{bubbles:true})); } },0);
  },true);

  /* -------------------------------------------------- flow toolbar icons */
  const I={
    flowUndo:'<svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>',
    flowRedo:'<svg viewBox="0 0 24 24"><path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/></svg>',
    flowZoomOut:'<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M8 11h6M20 20l-4-4"/></svg>',
    flowZoomIn:'<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M8 11h6M11 8v6M20 20l-4-4"/></svg>',
    flowZoomFit:'<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    flowHistoryBtn:'<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 7v5l3 2"/></svg>',
    flowAddCondition:'<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="12" r="2"/><path d="M6 8v8M8 6h3a5 5 0 0 1 5 5M8 18h3a5 5 0 0 0 5-5"/></svg>',
    flowAddNote:'<svg viewBox="0 0 24 24"><path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8 9h8M8 13h5"/></svg>'
  };
  const TEXT={flowAddStep:['<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>','Block'],flowAddCondition:[I.flowAddCondition,'If / else'],flowAddNote:[I.flowAddNote,'Note']};
  function fixFlowToolbar(){
    const bar=document.querySelector('.flow-toolbar-inner'); if(!bar||bar.dataset.aewIcons==='1') return;
    bar.dataset.aewIcons='1';
    Object.entries(I).forEach(([id,svg])=>{ const b=bar.querySelector('#'+id); if(b&&!TEXT[id]){ b.innerHTML=svg; if(!b.getAttribute('aria-label')) b.setAttribute('aria-label',b.title||id); } });
    Object.entries(TEXT).forEach(([id,[svg,label]])=>{ const b=bar.querySelector('#'+id); if(b){ b.innerHTML=svg+'<span>'+label+'</span>'; b.classList.add('aew-ftb-text'); } });
    const run=bar.querySelector('#flowRunBtn'); if(run&&!run.querySelector('svg')) run.innerHTML=run.innerHTML.replace(/^\s*(▶|&#9654;)\s*/,'<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>');
  }

  /* -------------------------------------------------- console rail state */
  function syncConsoleRail(){
    const b=document.querySelector('.right-rail button[data-right-panel="console"]'); if(!b) return;
    const foot=document.getElementById('footbar'), on=!!(foot&&foot.classList.contains('open')&&foot.querySelector('.foot-tabs [data-foot="console"].active'));
    b.classList.toggle('aew-foot-on',on); b.setAttribute('aria-pressed',on?'true':'false');
  }

  /* -------------------------------------------------- fast UI snapshot: at most every 300 ms (V53) */
  // The bundle wrote the whole UI snapshot to localStorage synchronously on EVERY keystroke (JSON of all
  // tabs + widths …, ~0.5 ms each — the biggest single cost while typing). Throttle it (trailing, 300 ms)
  // and flush immediately when the page is hidden, so an F5 still restores the latest UI.
  (function throttleFastSave(){
    let real=null, timer=0;
    const flush=()=>{ clearTimeout(timer); timer=0; if(real) try{ real(); }catch(_){ } };
    const soon=function(){ if(!timer) timer=setTimeout(flush,300); };
    soon.flush=flush;
    try{
      Object.defineProperty(window,'__AEWFastSave',{configurable:true,get(){ return real?soon:undefined; },set(fn){ real=typeof fn==='function'?fn:null; }});
    }catch(_){ }
    addEventListener('pagehide',flush,{capture:true});
    addEventListener('beforeunload',flush,{capture:true});
  })();

  /* -------------------------------------------------- ONE page observer for everything here (V53) */
  // Four separate whole-document MutationObservers (two of them running querySelector on every single
  // mutation, one watching every text change on the page) became one observer, batched to one run per
  // animation frame. Features register a task with onDomChange(fn).
  const domTasks=[];
  const onDomChange=fn=>{ domTasks.push(fn); };
  let queued=false;
  const run=()=>{ queued=false; for(const fn of domTasks){ try{ fn(); }catch(err){ console.warn('[AEW app-fixes]',err); } } };
  const kick=()=>{ if(!queued){ queued=true; requestAnimationFrame(run); } };   // V102: via AEWDom
  (window.AEWDom?window.AEWDom.observe(kick,{attributeFilter:['class']}):new MutationObserver(kick).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class']}));
  onDomChange(()=>{ harden(document); fixFlowToolbar(); syncConsoleRail(); });
  // V93: html.aew-ec-open while the full-screen Engineering Center is shown (see the CSS above); Orbit also
  // pauses its sky for it (aew:ec-toggle → its o-modal state)
  onDomChange(()=>{
    const open=!!document.querySelector('body > .engineering-overlay');
    const h=document.documentElement;
    if(h.classList.contains('aew-ec-open')!==open){ h.classList.toggle('aew-ec-open',open); dispatchEvent(new Event('aew:ec-toggle')); }
  });
  if(document.readyState!=='loading') setTimeout(run,0); else document.addEventListener('DOMContentLoaded',run);

  /* -------------------------------------------------- sidebar keeps its place when a node toggles */
  // Expanding / collapsing re-renders the tree and the scroll position drifted (the clicked row moved
  // ~30px), so a second quick click landed on another row — e.g. a request — and opened it. Keep the
  // clicked row exactly where it was.
  function nodeKey(n){ return ['data-col','data-folder','data-open'].map(a=>n.getAttribute(a)||'').join('|'); }
  function findNode(key){ return [...document.querySelectorAll('#sideBody .node')].find(n=>nodeKey(n)===key); }
  addEventListener('click',e=>{
    const node=e.target&&e.target.closest&&e.target.closest('#sideBody .node'); if(!node) return;
    const scroller=document.getElementById('sideBody'); if(!scroller) return;
    const key=nodeKey(node), top=node.getBoundingClientRect().top;
    const fix=()=>{ const n=findNode(key); if(!n) return; const d=n.getBoundingClientRect().top-top; if(Math.abs(d)>=1) scroller.scrollTop+=d; };
    requestAnimationFrame(()=>{ fix(); requestAnimationFrame(fix); });
    setTimeout(fix,120);
  },true);

  /* -------------------------------------------------- no text highlight on double-click in the UI */
  // Double-clicking a menu item, a collection, a tab or a button selected the word under the pointer
  // (the browser's word selection). Block that only for UI chrome: double/triple-click in editors, the
  // response, docs, diffs, logs and tables still selects text as usual, and drag-selecting still works.
  const SELECTABLE=['input','textarea','select','[contenteditable]:not([contenteditable="false"])','pre','code',
    '#resPanel','.md-body','.md-preview','.md-input','.doc-main','.chg-diff','.cl-lines','.rx-body','.rx-section',
    '.aew-help-content','.cx-body','#footbar .foot-body','#footbar pre','.hint','.mbody p','td','.ct-tree-url',
    '.au-prev','.doc-url','.selectable','[data-selectable]'].join(',');
  addEventListener('mousedown',e=>{
    if(e.detail<2||e.button!==0) return;
    const t=e.target; if(!t||!t.closest) return;
    if(t.closest(SELECTABLE)) return;
    e.preventDefault();                                   // no word / line selection on double, triple click
  },true);
  // …and clear a selection that a double-click still managed to create on chrome elements (e.g. via
  // the dblclick fired on a re-rendered row)
  addEventListener('dblclick',e=>{
    const t=e.target; if(!t||!t.closest||t.closest(SELECTABLE)) return;
    const sel=getSelection(); if(sel&&!sel.isCollapsed&&!(document.activeElement&&document.activeElement.closest&&document.activeElement.closest(SELECTABLE))) sel.removeAllRanges();
  },true);
  const ust=document.createElement('style');
  ust.textContent=`
#sideBody .node,#sideBody .node *,.left-rail,.right-rail,#tabstrip .rtab,.subtab,.subtabs,.menu,.menu *,
.ct-tabs,.ct-tab,.ct-head .ct-btn,.mini,.btn,.iconbtn,.cselect-btn,.cselect-opt,.rr-tab,.foot-tabs,
.md-bar,.md-modes,.chg-filters,.rn-views,.rn-filters,.doc-toc-row,.sc-nav-item,.sc-snip,.ov-stat,.kpi-l,.card-h h3,
.flow-toolbar-inner,.hx-day-head,.hist-day,.hist-item{-webkit-user-select:none;user-select:none}
`;
  (document.head||document.documentElement).appendChild(ust);

  /* -------------------------------------------------- Engineering Center: native resize */
  // The panel is centred; resizing it from the native corner grip would grow it in both directions.
  // When the pointer goes down on the grip, pin the panel at its current top-left first — then it
  // resizes exactly like a textarea.
  addEventListener('pointerdown',e=>{
    const sec=e.target&&e.target.closest&&e.target.closest('.engineering-overlay>section'); if(!sec||e.target!==sec) return;
    const r=sec.getBoundingClientRect(); if(e.clientX<r.right-22||e.clientY<r.bottom-22) return;
    Object.assign(sec.style,{position:'fixed',left:r.left+'px',top:r.top+'px',margin:'0',transform:'none',width:r.width+'px',height:r.height+'px'});
  },true);

  /* -------------------------------------------------- last-chance save on F5 / close */
  // Changes made in the last moment before a reload (a new collection, a renamed tab…) used to be lost
  // because the debounced save never ran. Send the workspace with keepalive (browsers allow ~64 KB);
  // larger workspaces rely on the normal save + fast UI patch.
  let flushed=false;
  addEventListener('pagehide',()=>{
    if(flushed) return; flushed=true;
    try{
      const a=window.__AEW; if(!a||typeof a.payload!=='function') return;
      if(window.__AEW_SWITCHING_USER) return;       // V90: switching user — never save this page into the other workspace
      // V109: unloadPayload() is UI-only when the collections are already saved, so it usually fits under
      // the keepalive limit even for a large workspace (the full payload never did).
      const body=typeof a.unloadPayload==='function'?a.unloadPayload():a.payload(); if(!body||body.length>60000) return;
      const headers={'Content-Type':'application/json'};
      const owner=typeof window.__AEW_WORKSPACE_OWNER==='function'?window.__AEW_WORKSPACE_OWNER():null;
      if(owner) headers['X-AEW-Workspace-Owner']=String(owner);
      fetch('/api/workspace',{method:'POST',keepalive:true,credentials:'same-origin',headers,body});
    }catch(_){ }
  },{capture:true});

  window.AEWAppFixes=Object.assign(window.AEWAppFixes||{},{version:'v66-split',onDomChange,harden,fixFlowToolbar,syncConsoleRail});
})();
