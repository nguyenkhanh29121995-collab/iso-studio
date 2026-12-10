/* AEW History Pro (V12) — Postman-style History sidebar.
 *
 * Owns the History panel of #sideBody. The workspace runtime calls AEWHistoryPro.mount(el) from
 * renderSidebar(); the panel DOM is built once and re-attached on every sidebar render (O(1)), so
 * typing, tab switches and sends no longer rebuild thousands of history rows.
 *
 *  • Day groups come from /api/history/days (real totals + failed counts, server-side filters).
 *  • Rows are paged per day from /api/history/timeline (keyset cursor, 50 rows/page) and are only
 *    fetched for open days when their sentinel scrolls near the viewport (IntersectionObserver).
 *  • Search + Method/Status/Type filters, multi-select (Ctrl/Cmd, Shift), bulk delete, delete day,
 *    Save to collection, Copy URL / cURL, preview tab (single click) vs pinned tab (double click).
 *  • Keyboard: ↑/↓ move, ←/→ collapse/expand day, Enter open, Space select, Del delete,
 *    Ctrl/Cmd+A select loaded, Esc clear selection.
 * Visual classes are the existing ones (hist-head, hist-day, hist-count, hist-item, hist-score…),
 * so every theme keeps its current look.
 */
(function(){
  'use strict';
  if(window.AEWHistoryPro) return;

  const PAGE=50, OPEN_KEY='aew.historyOpen.v1', APP_TZ='Asia/Ho_Chi_Minh';
  const RAW_VIEW_THRESHOLD=1024*1024;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mcolor=m=>`var(--${String(m||'get').toLowerCase()},var(--fg2))`;
  const keyOf=it=>(it.kind==='run'?'r:':'s:')+it.id;
  const A=()=>window.__AEW&&window.__AEW.state?window.__AEW:null;

  const S={
    root:null,scroller:null,list:null,fixed:null,searchInput:null,filtersEl:null,selbar:null,
    filter:{q:'',method:'',status:'',kind:'all'},showFilters:false,
    gen:0,days:[],groups:new Map(),items:new Map(),
    daysLoading:false,daysLoaded:false,daysError:null,
    selected:new Set(),anchor:null,scrollTop:0,stale:true,io:null,
    previewToken:0,lastStateTop:null,refreshTimer:0,searchTimer:0,
    tomb:new Set()   // keys deleted locally; a refresh racing the DELETE must not resurrect them
  };

  /* ---------------------------------------------------------------- utils */
  function toast(msg,kind){
    const el=document.getElementById('toast'); if(!el) return;
    el.textContent=msg; el.style.borderLeftColor=kind==='error'?'var(--err)':'var(--ok)';
    el.classList.add('show'); clearTimeout(window.__hxToast);
    window.__hxToast=setTimeout(()=>el.classList.remove('show'),2000);
  }
  async function getJSON(url,opts){
    const r=await fetch(url,Object.assign({credentials:'same-origin'},opts||{}));
    let d={}; try{ d=await r.json(); }catch(_){ }
    if(!r.ok||!d||d.ok===false) throw new Error(d&&d.error||('Request failed ('+r.status+')'));
    return d;
  }
  function qs(extra){
    const p=new URLSearchParams();
    const f=S.filter;
    if(f.q) p.set('q',f.q); if(f.method) p.set('method',f.method);
    if(f.status) p.set('status',f.status); if(f.kind&&f.kind!=='all') p.set('kind',f.kind);
    Object.entries(extra||{}).forEach(([k,v])=>{ if(v!==undefined&&v!==null&&v!=='') p.set(k,v); });
    const s=p.toString(); return s?'?'+s:'';
  }
  function filtered(){ const f=S.filter; return !!(f.q||f.method||f.status||(f.kind&&f.kind!=='all')); }
  function dayKeyNow(offsetDays){
    const d=new Date(Date.now()-(offsetDays||0)*86400000);
    try{ return new Intl.DateTimeFormat('en-CA',{timeZone:APP_TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(d); }
    catch(_){ return d.toISOString().slice(0,10); }
  }
  function dayLabel(day){
    if(day===dayKeyNow(0)) return 'Today';
    if(day===dayKeyNow(1)) return 'Yesterday';
    try{
      const d=new Date(day+'T12:00:00+07:00');
      const sameYear=day.slice(0,4)===dayKeyNow(0).slice(0,4);
      return new Intl.DateTimeFormat('en-US',Object.assign({timeZone:APP_TZ,month:'long',day:'numeric'},sameYear?{}:{year:'numeric'})).format(d);
    }catch(_){ return day; }
  }
  function timeLabel(iso){
    try{ return new Intl.DateTimeFormat('en-GB',{timeZone:APP_TZ,hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date(iso)); }
    catch(_){ return String(iso||'').slice(11,19); }
  }
  function hash(str){ let h=5381; for(let i=0;i<str.length;i++) h=((h<<5)+h+str.charCodeAt(i))|0; return String(h>>>0); }
  function reqSig(req){ try{ return hash(JSON.stringify(req)); }catch(_){ return 'x'; } }
  function isOpen(day){ const a=A(); return !(a&&a.state.historyOpen&&a.state.historyOpen[day]===false); }
  function setOpen(day,open){
    const a=A(); if(!a) return;
    a.state.historyOpen=a.state.historyOpen||{};
    if(open) delete a.state.historyOpen[day]; else a.state.historyOpen[day]=false;
    try{ localStorage.setItem(OPEN_KEY,JSON.stringify(a.state.historyOpen)); }catch(_){ }
    if(typeof a.queueSave==='function') a.queueSave(400);
  }
  function restoreOpen(){
    const a=A(); if(!a) return;
    try{
      const saved=JSON.parse(localStorage.getItem(OPEN_KEY)||'{}');
      if(saved&&typeof saved==='object'&&!Array.isArray(saved)) a.state.historyOpen=Object.assign({},a.state.historyOpen||{},saved);
    }catch(_){ }
  }

  /* --------------------------------------------------------------- styles */
  function injectCss(){
    if(document.getElementById('hx-style')) return;
    const css=`
.sidebar:not(.collapsed) #sideBody:has(> .hx-root){display:flex!important;flex-direction:column;overflow:hidden!important;padding:0!important}
#sideBody > .hx-root{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;min-width:0;height:100%}
.hx-fixed{flex:0 0 auto;position:relative;z-index:12;min-width:0;border-bottom:1px solid color-mix(in srgb,var(--line) 78%,transparent)}
.hx-root .hist-head{position:relative!important;top:auto!important;display:flex;align-items:center;gap:6px;min-width:0;
  height:44px;padding:8px 10px 6px 13px;color:var(--fg3);border-bottom:0!important;box-shadow:none!important}
.hx-root .hist-head > span:first-child{flex:none;white-space:nowrap}
.hx-root .hist-head .grow{flex:1;min-width:0}
.hx-root .hist-head .linkbtn{flex:none;margin:0;padding:4px 5px;white-space:nowrap}
.hx-searchrow{display:flex;align-items:center;gap:6px;margin:2px 10px 8px;min-width:0}
.hx-root .side-search{flex:1;min-width:0;margin:0!important;display:flex;align-items:center;background:var(--input);border:1px solid var(--line2);border-radius:var(--r,6px);padding:0 4px 0 8px;color:var(--fg3);min-height:32px}
.hx-root .side-search input{flex:1;min-width:0;width:100%;border:0;outline:0;background:transparent;padding:7px 6px;font-size:12px;color:var(--fg)}
.hx-iconbtn{flex:none;display:inline-grid;place-items:center;width:28px;height:28px;border-radius:6px;border:1px solid transparent;background:transparent;color:var(--fg3);cursor:pointer;position:relative}
.hx-iconbtn:hover{background:var(--hover);color:var(--fg)}
.hx-iconbtn.on{color:var(--accent);border-color:color-mix(in srgb,var(--accent) 45%,transparent)}
.hx-iconbtn .dot{position:absolute;top:4px;right:4px;width:6px;height:6px;border-radius:50%;background:var(--accent)}
.hx-iconbtn svg{width:14px;height:14px}
.hx-clearq{width:20px;height:20px;border:0}
.hx-filters{display:flex;gap:6px;margin:0 10px 8px;min-width:0}
.hx-filters[hidden],.hx-selbar[hidden],.hx-clearq[hidden]{display:none!important}
.hx-filters select{flex:1;min-width:0;height:28px;background:var(--input);color:var(--fg);border:1px solid var(--line2);border-radius:6px;font-size:11.5px;padding:0 4px}
.hx-selbar{display:flex;align-items:center;gap:6px;margin:0 10px 8px;padding:5px 6px 5px 10px;border-radius:7px;
  background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--fg);font-size:12px}
.hx-selbar .grow{flex:1}
.hx-selbar button{border:0;background:transparent;color:var(--fg2);padding:3px 7px;border-radius:5px;cursor:pointer;font-size:12px}
.hx-selbar button:hover{background:var(--hover);color:var(--fg)}
.hx-selbar button.danger{color:var(--err)}
.hx-scroll{flex:1 1 auto;min-height:0;min-width:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-gutter:stable;padding-bottom:10px;outline:none}
.hx-group{position:relative}
#sideBody .hx-root .hist-day{position:sticky;top:0;z-index:8;background:var(--bg2,var(--panel,var(--bg,#1e1e1e)));display:flex;align-items:center;gap:8px;cursor:pointer;
  margin:0!important;width:100%!important;padding:7px 10px 7px 12px!important;height:32px;border-radius:0!important;
  color:var(--fg2);font:600 11px/1 var(--sans,inherit);letter-spacing:.05em;text-transform:uppercase;border-bottom:1px solid var(--line)}
#sideBody .hx-root .hist-day:hover{color:var(--fg)}
#sideBody .hx-root .hist-day:focus-visible,#sideBody .hx-root .hist-item:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.hx-root .hist-chev{flex:none;width:0;height:0;border-top:4.5px solid transparent;border-bottom:4.5px solid transparent;border-left:6px solid currentColor;transition:transform .15s ease;opacity:.8}
.hx-root .hist-day.open .hist-chev{transform:rotate(90deg)}
.hx-root .hist-day .name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hx-root .hist-count{flex:none;min-width:20px;height:18px;padding:0 6px;border-radius:9px;display:inline-grid;place-items:center;
  background:color-mix(in srgb,var(--fg) 9%,transparent);color:var(--fg2);font:600 10.5px/1 var(--sans,inherit);letter-spacing:0;text-transform:none}
.hx-root .hist-fails{flex:none;color:var(--err);font:600 10.5px/1 var(--sans,inherit);letter-spacing:0;text-transform:none}
/* Day "⋯": overlays the right edge on hover instead of joining the flex row, so showing it never shifts
   the label/counts. Only hover, keyboard focus or an open menu reveal it — not a lingering mouse focus. */
.hx-root .hx-daymore{position:absolute;right:8px;top:50%;transform:translateY(-50%);visibility:hidden;opacity:0;
  border:0;padding:0 6px;height:22px;min-width:26px;border-radius:5px;cursor:pointer;font-size:14px;line-height:1;
  color:var(--fg2);background:var(--bg2,var(--panel,var(--bg,#1e1e1e)));box-shadow:-10px 0 8px -2px var(--bg2,var(--panel,var(--bg,#1e1e1e)))}
.hx-root .hist-day:hover .hx-daymore,.hx-root .hist-day:focus-visible .hx-daymore,.hx-root .hx-daymore:focus-visible,
.hx-root .hist-day.hx-menu-open .hx-daymore{visibility:visible;opacity:1}
.hx-root .hx-daymore:hover{color:var(--fg);background:color-mix(in srgb,var(--fg) 12%,var(--bg2,var(--panel,#1e1e1e)))}
.hx-rows{min-height:0}
.hx-group:not(.open) > .hx-rows,.hx-group:not(.open) > .hx-foot{display:none}
#sideBody .hx-root .hist-item{position:relative;padding-left:26px!important;gap:8px;min-width:0;height:28px;user-select:none}
.hx-root .hist-item .name{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hx-root .hist-item .meth{flex:none;font:700 10.5px/1 var(--mono,monospace);min-width:34px}
.hx-root .hist-kind{flex:none;font:700 9px/1 var(--mono,monospace);letter-spacing:.04em;padding:3px 5px;border-radius:4px;color:var(--fg3);background:color-mix(in srgb,var(--fg) 7%,transparent)}
.hx-root .hist-score{flex:none;font:600 11px/1 var(--mono,monospace);padding:2px 6px;border-radius:5px}
.hx-root .hist-score.ok{color:var(--ok);background:color-mix(in srgb,var(--ok) 11%,transparent)}
.hx-root .hist-score.bad{color:var(--err);background:color-mix(in srgb,var(--err) 11%,transparent)}
.hx-root .hist-score.live{color:var(--accent);background:color-mix(in srgb,var(--accent) 11%,transparent)}
.hx-acts{display:none;flex:none;align-items:center;gap:2px}
.hx-root .hist-item:hover .hx-acts,.hx-root .hist-item:focus-visible .hx-acts,.hx-root .hx-acts:focus-within,.hx-root .hist-item.hx-menu-open .hx-acts{display:flex}
.hx-root .hist-item:hover .hist-score,.hx-root .hist-item:focus-visible .hist-score,.hx-root .hist-item:has(.hx-acts:focus-within) .hist-score,.hx-root .hist-item.hx-menu-open .hist-score{display:none}
.hx-acts button{flex:none;opacity:1!important;margin:0!important;border:0;background:transparent;color:var(--fg3);height:20px;min-width:22px;padding:0 5px;border-radius:4px;cursor:pointer;font-size:12px;line-height:1}
.hx-acts button:hover{background:color-mix(in srgb,var(--fg) 10%,transparent);color:var(--fg)}
.hx-root .hist-item.sel{background:color-mix(in srgb,var(--accent) 14%,transparent)!important;box-shadow:inset 2px 0 0 var(--accent)}
.hx-root .hist-item.hx-active:not(.sel){box-shadow:inset 2px 0 0 color-mix(in srgb,var(--accent) 70%,transparent)}
.hx-foot{min-height:1px}
.hx-skel{height:28px;display:flex;align-items:center;gap:8px;padding:0 12px 0 26px}
.hx-skel i{display:block;height:9px;border-radius:5px;background:linear-gradient(90deg,color-mix(in srgb,var(--fg) 7%,transparent) 0%,color-mix(in srgb,var(--fg) 14%,transparent) 50%,color-mix(in srgb,var(--fg) 7%,transparent) 100%);background-size:200% 100%;animation:hxShimmer 1.1s linear infinite}
.hx-skel i:first-child{width:30px;flex:none}.hx-skel i:nth-child(2){flex:1}.hx-skel i:last-child{width:28px;flex:none}
@keyframes hxShimmer{from{background-position:200% 0}to{background-position:0 0}}
@media (prefers-reduced-motion:reduce){.hx-skel i{animation:none}}
.hx-more-line{display:flex;align-items:center;gap:8px;padding:6px 12px 6px 26px;color:var(--fg3);font-size:11.5px}
.hx-spin{width:11px;height:11px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--fg) 25%,transparent);border-top-color:var(--accent);animation:hxSpin .7s linear infinite;flex:none}
@keyframes hxSpin{to{transform:rotate(360deg)}}
.hx-err{display:flex;align-items:center;gap:8px;padding:6px 12px 6px 26px;color:var(--err);font-size:11.5px}
.hx-err button{border:0;background:transparent;color:var(--accent);cursor:pointer;font-size:11.5px;padding:2px 4px}
.hx-end{padding:12px;text-align:center;color:var(--fg3);font-size:11px;opacity:.75}
.hx-root .empty{padding:24px 16px;text-align:center;color:var(--fg3);font-size:12px;line-height:1.6}
.rtab.hx-preview .tname{font-style:italic}
.hx-modal-list{max-height:220px;overflow:auto;font-size:12px;color:var(--fg2);margin-top:6px}
`;
    const el=document.createElement('style'); el.id='hx-style'; el.textContent=css; document.head.appendChild(el);
  }

  /* ---------------------------------------------------------------- build */
  const ICON_FILTER='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8v6l-4-2v-4z"/></svg>';
  function build(){
    if(S.root) return S.root;
    injectCss();
    const root=document.createElement('div');
    root.className='hx-root';
    root.innerHTML=`
      <div class="hx-fixed">
        <div class="side-head hist-head"><span>History</span><span class="grow"></span>
          <button class="linkbtn" type="button" id="hxToggleAll">Collapse all</button>
          <button class="linkbtn" type="button" id="hxClear">Clear</button></div>
        <div class="hx-searchrow">
          <label class="side-search"><span aria-hidden="true">&#128269;</span>
            <input autocorrect="off" autocapitalize="off" autocomplete="off" spellcheck="false" id="hxSearch" placeholder="Search history" aria-label="Search history">
            <button type="button" class="hx-iconbtn hx-clearq" id="hxClearQ" title="Clear search" hidden>&times;</button></label>
          <button type="button" class="hx-iconbtn" id="hxFilterBtn" title="Filter" aria-expanded="false">${ICON_FILTER}</button>
        </div>
        <div class="hx-filters" id="hxFilters" hidden>
          <select id="hxFMethod" aria-label="Method"><option value="">Method</option>${['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'].map(m=>`<option>${m}</option>`).join('')}</select>
          <select id="hxFStatus" aria-label="Status"><option value="">Status</option><option value="ok">Success</option><option value="failed">Failed</option><option value="2xx">2xx</option><option value="3xx">3xx</option><option value="4xx">4xx</option><option value="5xx">5xx</option></select>
          <select id="hxFKind" aria-label="Type"><option value="all">Type</option><option value="send">Requests</option><option value="run">Runs</option></select>
        </div>
        <div class="hx-selbar" id="hxSelbar" hidden><span id="hxSelCount"></span><span class="grow"></span>
          <button type="button" id="hxSelSave" title="Save selected requests to a collection">Save</button>
          <button type="button" id="hxSelDelete" class="danger">Delete</button>
          <button type="button" id="hxSelClear" title="Clear selection (Esc)">&times;</button></div>
      </div>
      <div class="hx-scroll" role="tree" aria-label="History" tabindex="0"><div class="hx-list"></div><div class="hx-tail"></div></div>`;
    S.root=root;
    S.fixed=root.querySelector('.hx-fixed');
    S.scroller=root.querySelector('.hx-scroll');
    S.list=root.querySelector('.hx-list');
    S.tail=root.querySelector('.hx-tail');
    S.searchInput=root.querySelector('#hxSearch');
    S.filtersEl=root.querySelector('#hxFilters');
    S.selbar=root.querySelector('#hxSelbar');
    S.io=new IntersectionObserver(onIntersect,{root:S.scroller,rootMargin:'0px 0px 360px 0px'});
    S.scroller.addEventListener('scroll',()=>{ S.scrollTop=S.scroller.scrollTop; },{passive:true});
    root.addEventListener('click',onClick);
    root.addEventListener('dblclick',onDblClick);
    root.addEventListener('auxclick',onAuxClick);
    root.addEventListener('contextmenu',onContextMenu);
    root.addEventListener('keydown',onKeyDown);
    root.addEventListener('mousedown',e=>{ if(e.button===1&&e.target.closest('.hist-item')) e.preventDefault(); });
    S.searchInput.addEventListener('input',()=>{
      root.querySelector('#hxClearQ').hidden=!S.searchInput.value;
      clearTimeout(S.searchTimer);
      S.searchTimer=setTimeout(()=>{ const q=S.searchInput.value.trim(); if(q!==S.filter.q){ S.filter.q=q; reset(); } },250);
    });
    S.searchInput.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&S.searchInput.value){ e.stopPropagation(); S.searchInput.value=''; S.searchInput.dispatchEvent(new Event('input')); }
      else if(e.key==='ArrowDown'){ e.preventDefault(); const f=visibleNodes()[0]; if(f) f.focus(); }
    });
    root.querySelectorAll('#hxFilters select').forEach(sel=>sel.addEventListener('change',()=>{
      S.filter.method=root.querySelector('#hxFMethod').value;
      S.filter.status=root.querySelector('#hxFStatus').value;
      S.filter.kind=root.querySelector('#hxFKind').value||'all';
      syncFilterBtn(); reset();
    }));
    return root;
  }
  function syncFilterBtn(){
    const b=S.root.querySelector('#hxFilterBtn');
    const active=!!(S.filter.method||S.filter.status||(S.filter.kind&&S.filter.kind!=='all'));
    b.classList.toggle('on',S.showFilters);
    b.setAttribute('aria-expanded',String(S.showFilters));
    let dot=b.querySelector('.dot');
    if(active&&!dot){ dot=document.createElement('span'); dot.className='dot'; b.appendChild(dot); }
    if(!active&&dot) dot.remove();
    b.title=active?'Filters active':'Filter';
  }

  /* ---------------------------------------------------------------- mount */
  function mount(el){
    if(!el) return false;
    const a=A();
    build();
    if(S.root.parentNode!==el){
      el.appendChild(S.root);
      if(S.scrollTop) S.scroller.scrollTop=S.scrollTop;
      // Re-observe so sentinels that are already visible fire again after re-attachment.
      S.groups.forEach(g=>observeFoot(g));
    }
    // An interactive Send records history and re-renders the sidebar; notice it.
    const top=a&&a.state.history&&a.state.history[0]?String(a.state.history[0].id)+'|'+a.state.history.length:'';
    if(S.lastStateTop!==null&&top!==S.lastStateTop) scheduleRefresh(250);
    S.lastStateTop=top;
    if(!S.daysLoaded&&!S.daysLoading) reset();
    else if(S.stale) scheduleRefresh(0);
    updateToggleAll();
    return true;
  }
  function attached(){ return !!(S.root&&S.root.isConnected); }

  /* ----------------------------------------------------------- data flow */
  async function reset(){
    const gen=++S.gen;
    S.groups.forEach(g=>{ try{ S.io.unobserve(g.foot); }catch(_){ } });
    S.groups.clear(); S.items.clear(); S.days=[]; S.selected.clear(); S.anchor=null;
    S.list.textContent=''; S.daysLoaded=false; S.daysError=null; S.daysLoading=true; S.stale=false;
    S.scroller.scrollTop=0; S.scrollTop=0;
    renderTail(); updateSelbar();
    try{
      const d=await getJSON('/api/history/days'+qs());
      if(gen!==S.gen) return;
      S.days=d.days||[]; S.daysLoaded=true;
    }catch(err){
      if(gen!==S.gen) return;
      S.daysError=err.message||'Could not load history';
    }finally{
      if(gen===S.gen){ S.daysLoading=false; reconcileDays(); renderTail(); updateToggleAll(); }
    }
  }

  function scheduleRefresh(delay){
    if(!S.root) return;
    if(!attached()){ S.stale=true; return; }
    clearTimeout(S.refreshTimer);
    S.refreshTimer=setTimeout(refreshHead,delay==null?600:delay);
  }

  // Pull what changed at the top of history (new sends, running runs) without resetting scroll.
  async function refreshHead(){
    if(!attached()){ S.stale=true; return; }
    if(!S.daysLoaded){ if(!S.daysLoading) reset(); return; }
    const gen=S.gen; S.stale=false;
    let d;
    try{ d=await getJSON('/api/history/days'+qs()); }catch(_){ return; }
    if(gen!==S.gen) return;
    const before=new Map(S.days.map(x=>[x.day,x.total]));
    S.days=d.days||[];
    reconcileDays();
    const work=[];
    S.groups.forEach(g=>{
      if(!g.started) return;
      const changed=before.get(g.day)!==g.meta.total;
      const hasLive=g.items.some(it=>it.kind==='run'&&!it.finished);
      if(changed||hasLive) work.push(refreshGroupHead(g,gen));
    });
    await Promise.all(work);
    renderTail();
  }
  async function refreshGroupHead(g,gen){
    let page;
    try{ page=await getJSON('/api/history/timeline'+qs({day:g.day,limit:PAGE})); }catch(_){ return; }
    if(gen!==S.gen||!S.groups.has(g.day)) return;
    const fresh=[]; let overlap=false;
    // Only rows NEWER than the newest loaded row are new. Older unknown rows are the not-yet-loaded
    // tail (e.g. a delete shifted them into page 1) and must not be prepended out of order.
    const newest=g.items[0];
    (page.items||[]).forEach(it=>{
      const k=keyOf(it), ex=S.items.get(k);
      if(ex){ overlap=true; if(it.kind==='run') updateRow(ex,it); }
      else if(!S.tomb.has(k)&&(!newest||newer(it,newest))) fresh.push(it);
    });
    if(!fresh.length) return;
    if(!overlap&&g.items.length){
      // More new rows than one page: restart this day from its newest page.
      g.items.forEach(it=>{ const r=S.items.get(keyOf(it)); if(r){ S.items.delete(keyOf(it)); S.selected.delete(keyOf(it)); } });
      g.items=[]; g.rows.textContent='';
      appendRows(g,page.items||[]); g.cursor=page.nextCursor||null; g.hasMore=!!page.hasMore;
    } else {
      const frag=document.createDocumentFragment();
      fresh.forEach(it=>{ const el=rowEl(it); S.items.set(keyOf(it),{item:it,el,group:g}); frag.appendChild(el); });
      g.rows.insertBefore(frag,g.rows.firstChild);
      g.items=fresh.concat(g.items);
    }
    renderFoot(g); updateSelbar();
  }

  function newer(a,b){ return a.at!==b.at?String(a.at)>String(b.at):String(a.id)>String(b.id); }
  async function loadDay(g){
    if(g.loading||!g.hasMore||!isOpen(g.day)) return;
    const gen=S.gen;
    g.loading=true; g.error=null; g.started=true; renderFoot(g);
    try{
      const page=await getJSON('/api/history/timeline'+qs({day:g.day,limit:PAGE,cursor:g.cursor||''}));
      if(gen!==S.gen||!S.groups.has(g.day)) return;
      const fresh=(page.items||[]).filter(it=>!S.items.has(keyOf(it))&&!S.tomb.has(keyOf(it)));
      appendRows(g,fresh);
      g.cursor=page.nextCursor||null; g.hasMore=!!page.hasMore&&!!page.nextCursor;
    }catch(err){
      if(gen!==S.gen) return;
      g.error=err.message||'Could not load';
    }finally{
      if(gen===S.gen){ g.loading=false; renderFoot(g); if(g.hasMore) observeFoot(g); else observeOpenFeet(); }
    }
  }

  /* ------------------------------------------------------------ rendering */
  function reconcileDays(){
    const wanted=new Set(S.days.map(d=>d.day));
    S.groups.forEach((g,day)=>{
      if(!wanted.has(day)){
        try{ S.io.unobserve(g.foot); }catch(_){ }
        g.items.forEach(it=>{ S.items.delete(keyOf(it)); S.selected.delete(keyOf(it)); });
        g.el.remove(); S.groups.delete(day);
      }
    });
    let prev=null;
    S.days.forEach(meta=>{
      let g=S.groups.get(meta.day);
      if(!g){ g=makeGroup(meta); S.groups.set(meta.day,g); }
      g.meta=meta; renderHeader(g);
      const want=prev?prev.el.nextSibling:S.list.firstChild;
      if(want!==g.el) S.list.insertBefore(g.el,want);
      if(!g.observed) observeFoot(g);
      prev=g;
    });
    updateSelbar(); updateToggleAll();
  }
  function makeGroup(meta){
    const el=document.createElement('section');
    el.className='hx-group'; el.dataset.day=meta.day;
    el.innerHTML=`<div class="node hist-day" data-hx-day="${esc(meta.day)}" role="treeitem" tabindex="-1" aria-expanded="true">
        <span class="hist-chev" aria-hidden="true"></span><span class="name"></span>
        <span class="hist-fails"></span><span class="hist-count"></span>
        <button type="button" class="hx-daymore" data-hx-daymenu title="Day actions" aria-label="Day actions">&#8943;</button></div>
      <div class="hx-rows" role="group"></div><div class="hx-foot"></div>`;
    const g={day:meta.day,meta,el,head:el.firstElementChild,rows:el.children[1],foot:el.children[2],
      items:[],cursor:null,hasMore:meta.total>0,loading:false,error:null,started:false,observed:false};
    return g;
  }
  function renderHeader(g){
    const open=isOpen(g.day), m=g.meta;
    g.el.classList.toggle('open',open);
    g.head.classList.toggle('open',open);
    g.head.setAttribute('aria-expanded',String(open));
    g.head.querySelector('.name').textContent=dayLabel(g.day);
    const f=g.head.querySelector('.hist-fails');
    f.textContent=m.failed?m.failed+' failed':''; f.title=m.failed?m.failed+' failed':''; f.hidden=!m.failed;
    const c=g.head.querySelector('.hist-count');
    c.textContent=m.total; c.title=m.total+' entries'+(m.runs?` (${m.requests} requests, ${m.runs} runs)`:'');
    if(!open) return;
    renderFoot(g);
  }
  function renderFoot(g){
    let html='';
    if(g.loading) html=g.items.length?'<div class="hx-more-line"><span class="hx-spin"></span>Loading more…</div>'
      :'<div class="hx-skel"><i></i><i></i><i></i></div>'.repeat(Math.min(4,Math.max(1,g.meta.total||1)));
    else if(g.error) html=`<div class="hx-err">${esc(g.error)} <button type="button" data-hx-retry>Retry</button></div>`;
    else if(g.hasMore&&!g.items.length&&!blockedByEarlier(g)) html='<div class="hx-skel"><i></i><i></i><i></i></div>';
    else if(g.hasMore&&!g.items.length) html='<div class="hx-more-line">'+g.meta.total+' item'+(g.meta.total===1?'':'s')+'</div>';
    if(g.foot.__html!==html){ g.foot.innerHTML=html; g.foot.__html=html; }
  }
  function observeFoot(g){
    try{ S.io.unobserve(g.foot); S.io.observe(g.foot); g.observed=true; }catch(_){ }
  }
  function onIntersect(entries){
    entries.forEach(en=>{
      if(!en.isIntersecting) return;
      const day=en.target.parentNode&&en.target.parentNode.dataset.day, g=day&&S.groups.get(day);
      if(g&&isOpen(g.day)&&g.hasMore&&!g.loading&&!g.error&&!blockedByEarlier(g)) loadDay(g);
    });
  }
  // Page strictly in timeline order: an open day waits until every open day above it is complete,
  // so opening History fetches one page, not one page per day that happens to be on screen.
  function blockedByEarlier(g){
    for(const d of S.days){
      if(d.day===g.day) return false;
      const o=S.groups.get(d.day);
      if(o&&isOpen(o.day)&&(o.hasMore||o.loading)) return true;
    }
    return false;
  }
  function observeOpenFeet(){ S.groups.forEach(g=>{ if(isOpen(g.day)&&g.hasMore){ renderFoot(g); observeFoot(g); } }); }
  function renderTail(){
    let html='';
    if(S.daysLoading) html='<div class="hx-skel"><i></i><i></i><i></i></div>'.repeat(5);
    else if(S.daysError) html=`<div class="hx-err" style="padding-left:12px">${esc(S.daysError)} <button type="button" data-hx-reload>Retry</button></div>`;
    else if(!S.days.length) html=filtered()
      ?`<div class="empty">No history matches${S.filter.q?` “${esc(S.filter.q)}”`:' these filters'}.<br><button class="linkbtn" type="button" data-hx-resetfilters>Clear filters</button></div>`
      :'<div class="empty">Nothing sent yet.<br>Requests and collection runs land here.</div>';
    else if(S.days.length>=400) html='<div class="hx-end">Showing the latest 400 days</div>';
    if(S.tail.__html!==html){ S.tail.innerHTML=html; S.tail.__html=html; }
    S.root.querySelector('#hxToggleAll').hidden=!S.days.length;
    S.root.querySelector('#hxClear').hidden=!S.days.length&&!filtered();
  }
  function appendRows(g,items){
    if(!items.length) return;
    const frag=document.createDocumentFragment();
    items.forEach(it=>{ const el=rowEl(it); S.items.set(keyOf(it),{item:it,el,group:g}); frag.appendChild(el); g.items.push(it); });
    g.rows.appendChild(frag);
  }
  function rowEl(it){
    const el=document.createElement('div');
    const k=keyOf(it);
    el.className='node hist-item'+(it.kind==='run'?' hist-run':'')+(S.selected.has(k)?' sel':'');
    el.setAttribute('role','treeitem'); el.tabIndex=-1; el.dataset.hxKey=k;
    if(it.kind==='run'){
      el.dataset.histRun=it.id;   // the workspace's own [data-hist-run] handler opens Run Results
      fillRun(el,it);
    } else {
      const bad=!it.status||it.status>=400;
      el.title=`${it.method} ${it.url}\n${timeLabel(it.at)} · ${it.status||'ERR'} · ${it.time||0} ms`;
      el.innerHTML=`<span class="meth" style="color:${mcolor(it.method)}">${esc(it.method)}</span>
        <span class="name">${esc(displayUrl(it.url))}</span>
        <span class="hist-score ${bad?'bad':'ok'}">${esc(it.status||'ERR')}</span>
        <span class="hx-acts"><button type="button" class="hist-compare-btn" data-hist-compare="${esc(it.id)}" title="Compare with…">&#8644;</button><button type="button" data-hx-more title="More actions" aria-label="More actions">&#8943;</button></span>`;
    }
    return el;
  }
  // The scheme eats most of a narrow sidebar row; the tooltip and the opened tab keep the full URL.
  function displayUrl(u){ return String(u||'').replace(/^https?:\/\//i,''); }
  function fillRun(el,it){
    const live=!it.finished, bad=it.fail>0;
    el.title=`Collection run · ${it.name} · ${it.ok||0} of ${it.total||0} passed\n${timeLabel(it.at)}${live?' · running':''}`;
    el.innerHTML=`<span class="hist-kind">RUN</span><span class="name">${esc(it.name)}</span>
      <span class="hist-score ${live?'live':bad?'bad':'ok'}">${it.ok||0}/${it.total||0}</span>
      <span class="hx-acts"><button type="button" data-hx-more title="More actions" aria-label="More actions">&#8943;</button></span>`;
  }
  function updateRow(rec,it){
    const old=rec.item;
    if(old.ok===it.ok&&old.fail===it.fail&&old.total===it.total&&old.finished===it.finished) return;
    Object.assign(old,it); fillRun(rec.el,old);
  }
  function updateToggleAll(){
    if(!S.root) return;
    const b=S.root.querySelector('#hxToggleAll');
    const allOpen=S.days.every(d=>isOpen(d.day));
    b.textContent=allOpen?'Collapse all':'Expand all';
    b.title=allOpen?'Collapse every day':'Expand every day';
  }
  function toggleDay(g,force){
    const open=force===undefined?!isOpen(g.day):!!force;
    setOpen(g.day,open); renderHeader(g); updateToggleAll();
    observeOpenFeet();
  }

  /* ------------------------------------------------------------ selection */
  function setSelection(keys,anchor){
    S.selected.forEach(k=>{ const r=S.items.get(k); if(r) r.el.classList.remove('sel'); });
    S.selected=new Set(keys);
    S.selected.forEach(k=>{ const r=S.items.get(k); if(r) r.el.classList.add('sel'); });
    if(anchor!==undefined) S.anchor=anchor;
    updateSelbar();
  }
  function toggleSelect(k){
    const s=new Set(S.selected); if(s.has(k)) s.delete(k); else s.add(k);
    setSelection(s,k);
  }
  function rangeSelect(k){
    const rows=visibleRows(), keys=rows.map(r=>r.dataset.hxKey);
    const a=keys.indexOf(S.anchor||k), b=keys.indexOf(k);
    if(a<0||b<0){ setSelection([k],k); return; }
    const [lo,hi]=a<b?[a,b]:[b,a];
    setSelection(keys.slice(lo,hi+1));
  }
  function updateSelbar(){
    if(!S.selbar) return;
    const n=[...S.selected].filter(k=>S.items.has(k)).length;
    S.selbar.hidden=n<2;
    S.root.querySelector('#hxSelCount').textContent=n+' selected';
    const sends=[...S.selected].filter(k=>k.startsWith('s:')).length;
    S.root.querySelector('#hxSelSave').hidden=!sends;
  }
  function markActive(k){
    S.root.querySelectorAll('.hist-item.hx-active').forEach(e=>e.classList.remove('hx-active'));
    const r=S.items.get(k); if(r) r.el.classList.add('hx-active');
  }
  function visibleRows(){ return [...S.list.querySelectorAll('.hx-group.open .hist-item')]; }
  function visibleNodes(){ return [...S.list.querySelectorAll('.hist-day, .hx-group.open .hist-item')]; }

  /* --------------------------------------------------------------- events */
  function groupOf(el){ const s=el&&el.closest('.hx-group'); return s?S.groups.get(s.dataset.day):null; }
  function onClick(e){
    const t=e.target;
    if(t.closest('#hxToggleAll')){
      const allOpen=S.days.every(d=>isOpen(d.day));
      S.groups.forEach(g=>{ setOpen(g.day,!allOpen); renderHeader(g); }); observeOpenFeet();
      updateToggleAll(); return;
    }
    if(t.closest('#hxClear')){ clearAll(); return; }
    if(t.closest('#hxClearQ')){ S.searchInput.value=''; S.searchInput.dispatchEvent(new Event('input')); S.searchInput.focus(); return; }
    if(t.closest('#hxFilterBtn')){ S.showFilters=!S.showFilters; S.filtersEl.hidden=!S.showFilters; syncFilterBtn(); return; }
    if(t.closest('#hxSelClear')){ setSelection([]); return; }
    if(t.closest('#hxSelDelete')){ deleteKeys([...S.selected]); return; }
    if(t.closest('#hxSelSave')){ saveToCollection([...S.selected].filter(k=>k.startsWith('s:'))); return; }
    if(t.closest('[data-hx-reload]')){ reset(); return; }
    if(t.closest('[data-hx-resetfilters]')){ resetFilters(); return; }
    const retry=t.closest('[data-hx-retry]');
    if(retry){ const g=groupOf(retry); if(g){ g.error=null; loadDay(g); } return; }
    if(t.closest('[data-hist-compare]')) return;            // workspace opens the compare dialog
    const dayMore=t.closest('[data-hx-daymenu]');
    if(dayMore){ e.stopPropagation(); const g=groupOf(dayMore); const r=dayMore.getBoundingClientRect(); if(g) dayMenu(g,r.left,r.bottom+2); return; }
    const head=t.closest('.hist-day');
    if(head){ const g=groupOf(head); if(g) toggleDay(g); head.focus({preventScroll:true}); return; }
    const row=t.closest('.hist-item');
    if(!row) return;
    const k=row.dataset.hxKey, rec=S.items.get(k);
    const more=t.closest('[data-hx-more]');
    if(more){
      e.stopPropagation(); e.preventDefault();
      const r=more.getBoundingClientRect(); rowMenu(k,r.left,r.bottom+2); return;
    }
    row.focus({preventScroll:true});
    if(e.ctrlKey||e.metaKey){ e.stopPropagation(); e.preventDefault(); toggleSelect(k); return; }
    if(e.shiftKey){ e.stopPropagation(); e.preventDefault(); rangeSelect(k); return; }
    setSelection([],k); markActive(k);
    if(!rec) return;
    if(rec.item.kind==='send'){ e.stopPropagation(); openSend(rec.item.id,{mode:'preview'}); }
    // runs: let the workspace's [data-hist-run] handler open Run Results.
  }
  function onDblClick(e){
    const row=e.target.closest('.hist-item'); if(!row||e.target.closest('button')) return;
    const rec=S.items.get(row.dataset.hxKey);
    if(rec&&rec.item.kind==='send'){ e.stopPropagation(); openSend(rec.item.id,{mode:'pin'}); }
  }
  function onAuxClick(e){
    if(e.button!==1) return;
    const row=e.target.closest('.hist-item'); if(!row) return;
    const rec=S.items.get(row.dataset.hxKey);
    if(rec&&rec.item.kind==='send'){ e.preventDefault(); e.stopPropagation(); openSend(rec.item.id,{mode:'new'}); }
  }
  function onContextMenu(e){
    const row=e.target.closest('.hist-item'), head=e.target.closest('.hist-day');
    if(!row&&!head) return;
    e.preventDefault(); e.stopPropagation();
    if(head){ const g=groupOf(head); if(g) dayMenu(g,e.clientX,e.clientY); return; }
    const k=row.dataset.hxKey;
    if(!S.selected.has(k)) { setSelection([],k); markActive(k); }
    rowMenu(k,e.clientX,e.clientY);
  }
  function onKeyDown(e){
    if(e.target.closest('.hx-fixed')) return;
    const nodes=visibleNodes(), cur=document.activeElement, i=nodes.indexOf(cur);
    const isRow=cur&&cur.classList&&cur.classList.contains('hist-item');
    const isHead=cur&&cur.classList&&cur.classList.contains('hist-day');
    const mod=e.ctrlKey||e.metaKey;
    const move=n=>{ if(!n) return; n.focus({preventScroll:false}); n.scrollIntoView({block:'nearest'});
      if(e.shiftKey&&n.classList.contains('hist-item')) rangeSelect(n.dataset.hxKey); };
    switch(e.key){
      case 'ArrowDown': e.preventDefault(); move(i<0?nodes[0]:nodes[Math.min(nodes.length-1,i+1)]); break;
      case 'ArrowUp': e.preventDefault(); if(i<=0) S.searchInput.focus(); else move(nodes[i-1]); break;
      case 'Home': e.preventDefault(); move(nodes[0]); break;
      case 'End': e.preventDefault(); move(nodes[nodes.length-1]); break;
      case 'ArrowLeft':
        if(isHead){ e.preventDefault(); const g=groupOf(cur); if(g&&isOpen(g.day)) toggleDay(g,false); }
        else if(isRow){ e.preventDefault(); const g=groupOf(cur); if(g) g.head.focus(); }
        break;
      case 'ArrowRight':
        if(isHead){ e.preventDefault(); const g=groupOf(cur); if(g&&!isOpen(g.day)) toggleDay(g,true); else move(nodes[i+1]); }
        break;
      case 'Enter':
        if(isHead){ e.preventDefault(); const g=groupOf(cur); if(g) toggleDay(g); }
        else if(isRow){
          e.preventDefault();
          const rec=S.items.get(cur.dataset.hxKey);
          if(rec&&rec.item.kind==='send') openSend(rec.item.id,{mode:mod?'new':'pin'});
          else if(rec) cur.click();
          markActive(cur.dataset.hxKey);
        }
        break;
      case ' ':
        if(isRow){ e.preventDefault(); toggleSelect(cur.dataset.hxKey); }
        else if(isHead){ e.preventDefault(); const g=groupOf(cur); if(g) toggleDay(g); }
        break;
      case 'Delete': case 'Backspace':
        if(isRow||S.selected.size){ e.preventDefault(); deleteKeys(S.selected.size?[...S.selected]:[cur.dataset.hxKey]); }
        break;
      case 'Escape':
        if(S.selected.size){ e.preventDefault(); setSelection([]); }
        break;
      case 'a': case 'A':
        if(mod){ e.preventDefault(); setSelection(visibleRows().map(r=>r.dataset.hxKey)); }
        break;
      case 'f': case 'F':
        if(mod){ e.preventDefault(); S.searchInput.focus(); S.searchInput.select(); }
        break;
    }
  }

  /* ---------------------------------------------------------------- menus */
  function closeMenus(){
    document.querySelectorAll('.hx-menu').forEach(m=>m.remove());
    if(S.root) S.root.querySelectorAll('.hx-menu-open').forEach(el=>el.classList.remove('hx-menu-open'));
  }
  function menuAt(x,y,items,owner){
    closeMenus();
    const m=document.createElement('div');
    m.className='menu aew-history-menu hx-menu'; m.setAttribute('role','menu');
    Object.assign(m.style,{position:'fixed',left:x+'px',top:y+'px',zIndex:'10050',minWidth:'200px'});
    items.forEach(it=>{
      if(!it) return;
      if(it.sep){ const s=document.createElement('div'); s.className='sep'; m.appendChild(s); return; }
      const b=document.createElement('button'); b.type='button'; b.setAttribute('role','menuitem');
      b.innerHTML=`<span>${esc(it.label)}</span>${it.kbd?`<span class="kbd">${esc(it.kbd)}</span>`:''}`;
      if(it.danger) b.classList.add('danger');
      if(it.disabled) b.disabled=true;
      b.addEventListener('click',ev=>{ ev.stopPropagation(); closeMenus(); it.run(); });
      m.appendChild(b);
    });
    document.body.appendChild(m);
    if(owner) owner.classList.add('hx-menu-open');
    const r=m.getBoundingClientRect();
    if(r.right>innerWidth) m.style.left=Math.max(4,innerWidth-r.width-4)+'px';
    if(r.bottom>innerHeight) m.style.top=Math.max(4,innerHeight-r.height-4)+'px';
    const first=m.querySelector('button:not([disabled])'); if(first) first.focus({preventScroll:true});
    m.addEventListener('keydown',ev=>{
      const bs=[...m.querySelectorAll('button:not([disabled])')], i=bs.indexOf(document.activeElement);
      if(ev.key==='ArrowDown'){ ev.preventDefault(); (bs[i+1]||bs[0]).focus(); }
      else if(ev.key==='ArrowUp'){ ev.preventDefault(); (bs[i-1]||bs[bs.length-1]).focus(); }
      else if(ev.key==='Escape'){ ev.preventDefault(); closeMenus(); if(owner) owner.focus({preventScroll:true}); }
    });
  }
  document.addEventListener('pointerdown',e=>{ if(!e.target.closest||!e.target.closest('.hx-menu')) closeMenus(); },true);
  window.addEventListener('blur',closeMenus);

  function rowMenu(k,x,y){
    const rec=S.items.get(k); if(!rec) return;
    const multi=S.selected.size>1&&S.selected.has(k);
    if(multi){
      const keys=[...S.selected], sends=keys.filter(x=>x.startsWith('s:'));
      menuAt(x,y,[
        sends.length?{label:`Open ${sends.length} in new tabs`,run:()=>sends.slice(0,20).forEach(s=>openSend(s.slice(2),{mode:'new'}))}:null,
        sends.length?{label:`Save ${sends.length} to collection…`,run:()=>saveToCollection(sends)}:null,
        {sep:true},
        {label:`Delete ${keys.length} items`,kbd:'Del',danger:true,run:()=>deleteKeys(keys)}
      ],rec.el);
      return;
    }
    const it=rec.item;
    if(it.kind==='run'){
      menuAt(x,y,[
        {label:'Open run results',kbd:'Enter',run:()=>rec.el.click()},
        {label:'Copy name',run:()=>copy(it.name,'Name copied')},
        {sep:true},
        {label:'Delete run',kbd:'Del',danger:true,run:()=>deleteKeys([k])}
      ],rec.el);
      return;
    }
    menuAt(x,y,[
      {label:'Open',kbd:'Enter',run:()=>openSend(it.id,{mode:'pin'})},
      {label:'Open in new tab',kbd:'Ctrl+Enter',run:()=>openSend(it.id,{mode:'new'})},
      {label:'Save to collection…',run:()=>saveToCollection([k])},
      {sep:true},
      {label:'Copy URL',run:()=>copy(it.url,'URL copied')},
      {label:'Copy as cURL',run:()=>copyCurl(it.id)},
      {label:'Compare response…',run:()=>{ const b=rec.el.querySelector('[data-hist-compare]'); if(b) b.click(); }},
      {sep:true},
      {label:'Delete from history',kbd:'Del',danger:true,run:()=>deleteKeys([k])}
    ],rec.el);
  }
  function dayMenu(g,x,y){
    const open=isOpen(g.day), loadedSends=g.items.filter(it=>it.kind==='send').map(keyOf);
    menuAt(x,y,[
      {label:open?'Collapse':'Expand',run:()=>toggleDay(g)},
      {label:'Select loaded items',disabled:!g.items.length||!open,run:()=>setSelection(g.items.map(keyOf))},
      {label:'Save loaded requests to collection…',disabled:!loadedSends.length,run:()=>saveToCollection(loadedSends)},
      {sep:true},
      {label:`Delete ${filtered()?'matching ':''}items of ${dayLabel(g.day)} (${g.meta.total})`,danger:true,run:()=>deleteDay(g)}
    ],g.head);
  }
  function copy(text,msg){
    const done=()=>toast(msg||'Copied');
    if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(String(text||'')).then(done,()=>fallbackCopy(text,done));
    else fallbackCopy(text,done);
  }
  function fallbackCopy(text,done){
    const ta=document.createElement('textarea'); ta.value=String(text||''); ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); done(); }catch(_){ toast('Copy failed','error'); } ta.remove();
  }
  async function copyCurl(id){
    try{
      const e=(await snapshot(id)).entry;
      // one cURL builder for the whole app (aew-shared.js)
      copy(window.AEWShared.curlCommand({method:e.method, url:e.url, headers:asObject(e.req_headers), body:e.req_body||''}),'cURL copied');
    }catch(err){ toast(err.message||'Could not build cURL','error'); }
  }

  /* -------------------------------------------------------- open snapshot */
  const ownCache=new Map();
  function cacheGet(id){
    const rt=window.__AEW_RUNTIME_V8__&&window.__AEW_RUNTIME_V8__.historyCache;
    return rt?rt.get(String(id)):ownCache.get(String(id));
  }
  function cacheSet(id,v){
    const rt=window.__AEW_RUNTIME_V8__&&window.__AEW_RUNTIME_V8__.historyCache;
    if(rt){ rt.set(String(id),v); return; }
    ownCache.set(String(id),v); while(ownCache.size>40) ownCache.delete(ownCache.keys().next().value);
  }
  function cacheDel(id){
    const rt=window.__AEW_RUNTIME_V8__&&window.__AEW_RUNTIME_V8__.historyCache;
    if(rt) rt.delete(String(id)); ownCache.delete(String(id));
  }
  function asObject(v){
    if(v&&typeof v==='object'&&!Array.isArray(v)) return v;
    if(typeof v==='string'){ try{ const x=JSON.parse(v); return x&&typeof x==='object'&&!Array.isArray(x)?x:{}; }catch(_){ } }
    return {};
  }
  const kvArray=v=>Array.isArray(v)&&v.length?v:[{on:true,k:'',v:'',d:''}];
  function looksJson(text){
    const s=String(text||'').trim(); if(!s||!'{['.includes(s[0])) return false;
    try{ JSON.parse(s); return true; }catch(_){ return false; }
  }
  async function snapshot(id){
    const hit=cacheGet(id); if(hit&&hit.entry) return hit;
    const a=A(), h=a&&(a.state.history||[]).find(x=>String(x.id)===String(id));
    if(h&&h.resBody!==undefined){
      const req=h.req||{}, rh={};
      (req.headers||[]).forEach(x=>{ if(x&&x.on!==false&&x.k) rh[x.k]=x.v; });
      const snap={history:h,entry:{id:h.id,method:req.method||'GET',url:h.url||req.url||'',status:h.status||0,
        status_text:h.statusText||'',time_ms:h.time||0,req_headers:rh,req_body:req.body&&req.body.raw||'',
        res_headers:h.resHeaders||{},res_body:h.resBody||''}};
      cacheSet(id,snap); return snap;
    }
    const d=await getJSON('/api/history/'+encodeURIComponent(id));
    if(!d.entry) throw new Error('That history entry is gone.');
    const snap={history:h||null,entry:d.entry}; cacheSet(id,snap); return snap;
  }
  function buildRequest(e,base){
    base=base&&typeof base==='object'?JSON.parse(JSON.stringify(base)):{};
    let req=Object.assign({
      name:e.url||'History request',method:'GET',url:'',params:[{on:true,k:'',v:'',d:''}],headers:[],
      auth:{type:'none',token:'',user:'',pass:'',key:'',val:'',addTo:'header'},
      body:{mode:'none',raw:'',lang:'json',form:[{on:true,k:'',v:'',d:''}],urlenc:[{on:true,k:'',v:'',d:''}]},
      tests:'',preRequest:'',settings:{},autoHeaders:[]
    },base,{method:e.method||'GET',url:e.url||'',name:base.name||e.url||'History request'});
    req.params=kvArray(req.params);
    req.autoHeaders=Array.isArray(req.autoHeaders)?req.autoHeaders:[];
    if(!req.auth||typeof req.auth!=='object') req.auth={type:'none',token:'',user:'',pass:'',key:'',val:'',addTo:'header'};
    if(!req.settings||typeof req.settings!=='object') req.settings={};
    const rows=Object.entries(asObject(e.req_headers)).map(([k,v])=>({on:true,k:String(k),v:Array.isArray(v)?v.join(', '):String(v??''),d:''}));
    rows.push({on:true,k:'',v:'',d:''}); req.headers=rows;
    req.body=Object.assign({mode:'none',raw:'',lang:'json'},req.body&&typeof req.body==='object'?req.body:{});
    req.body.form=kvArray(req.body.form); req.body.urlenc=kvArray(req.body.urlenc);
    const raw=String(e.req_body||'');
    if(raw){ req.body.mode='raw'; req.body.raw=raw; req.body.lang=looksJson(raw)?'json':(req.body.lang||'text'); }
    else if(typeof req.body.raw!=='string') req.body.raw=String(req.body.raw??'');
    return req;
  }
  const tabUid=()=>'hist_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,9);
  async function openSend(id,opts){
    const mode=(opts&&opts.mode)||'preview', a=A(); if(!a) return;
    const token=++S.previewToken;
    const existing=(a.state.tabs||[]).find(t=>t.metadata&&String(t.metadata.historyId)===String(id)&&!t.kind);
    if(existing&&mode!=='new'){
      if(mode==='pin'&&existing.metadata.historyPreview){ delete existing.metadata.historyPreview; delete existing.metadata.hxSig; }
      a.state.active=existing.id; a.renderAll(); markPreviewTabs(); return;
    }
    let snap;
    try{ snap=await snapshot(id); }catch(err){ toast(err.message||'Could not load history entry','error'); return; }
    if(mode==='preview'&&token!==S.previewToken) return;         // a newer click won
    const e=snap.entry||{}, h=snap.history||{};
    const req=buildRequest(e,h.req);
    const text=String(e.res_body||''), headers=asObject(e.res_headers);
    const view=text.length>RAW_VIEW_THRESHOLD?'raw':'pretty';
    const t={id:tabUid(),req,metadata:{historyId:String(id),historySnapshot:true},savedId:null,dirty:true,
      rt:'params',st:'body',view,
      res:{status:Number(e.status)||0,statusText:e.status_text||'',time:Number(e.time_ms)||0,headers,
        rawHeaders:Object.entries(headers).map(([k,v])=>k+': '+(Array.isArray(v)?v.join(', '):v)).join('\r\n'),
        text,method:e.method||'',sentUrl:e.url||'',stored:true},
      loading:false,tests:[],search:'',wrap:true,folds:{},lang:'auto',showAuto:false,requestPaneHeight:null,responsePaneOpen:true};
    if(view==='raw') t.__aewLargeGuarded=true;
    const tabs=a.state.tabs;
    if(mode==='preview'){
      t.metadata.historyPreview=true;
      // Postman: a single click reuses the untouched preview tab instead of piling up tabs.
      const idx=tabs.findIndex(x=>x.metadata&&x.metadata.historyPreview&&!x.loading&&x.metadata.hxSig&&x.metadata.hxSig===reqSig(x.req));
      if(idx>=0) tabs.splice(idx,1,t); else tabs.push(t);
    } else tabs.push(t);
    a.state.active=t.id; a.renderAll();
    if(t.metadata.historyPreview) requestAnimationFrame(()=>{ t.metadata.hxSig=reqSig(t.req); });
    markPreviewTabs();
    if(typeof a.queueSave==='function') a.queueSave(300);
  }
  // Preview tabs are shown in italics, like Postman. The tab strip re-renders often, so re-apply cheaply.
  let previewRaf=0;
  function markPreviewTabs(){
    if(previewRaf) return;
    previewRaf=requestAnimationFrame(()=>{
      previewRaf=0; const a=A(); if(!a) return;
      const ids=new Set((a.state.tabs||[]).filter(t=>t.metadata&&t.metadata.historyPreview).map(t=>String(t.id)));
      document.querySelectorAll('#tabstrip .rtab[data-tab]').forEach(el=>{
        const on=ids.has(el.getAttribute('data-tab'));
        if(el.classList.contains('hx-preview')!==on) el.classList.toggle('hx-preview',on);
        if(on&&el.title!=='Preview — edit or double-click the history entry to keep this tab') el.title='Preview — edit or double-click the history entry to keep this tab';
      });
    });
  }
  // Editing a preview tab keeps it (it stops being replaceable): promote on first real change.
  document.addEventListener('input',e=>{
    if(e.target.closest&&e.target.closest('#sideBody,.hx-menu,#modal')) return;
    const a=A(); if(!a) return;
    const t=(a.state.tabs||[]).find(x=>String(x.id)===String(a.state.active));
    if(t&&t.metadata&&t.metadata.historyPreview){
      setTimeout(()=>{ if(t.metadata.hxSig&&t.metadata.hxSig!==reqSig(t.req)){ delete t.metadata.historyPreview; delete t.metadata.hxSig; markPreviewTabs(); } },0);
    }
  },true);

  /* --------------------------------------------------------------- delete */
  function dropLocal(keys){
    const a=A();
    const sendIds=new Set(keys.filter(k=>k.startsWith('s:')).map(k=>k.slice(2)));
    const runIds=new Set(keys.filter(k=>k.startsWith('r:')).map(k=>k.slice(2)));
    keys.forEach(k=>{
      const rec=S.items.get(k); if(!rec) return;
      const g=rec.group, it=rec.item;
      rec.el.remove(); S.items.delete(k); S.selected.delete(k); S.tomb.add(k);
      g.items=g.items.filter(x=>x!==it);
      g.meta.total=Math.max(0,(g.meta.total||0)-1);
      const bad=it.kind==='run'?it.fail>0:(!it.status||it.status>=400);
      if(bad) g.meta.failed=Math.max(0,(g.meta.failed||0)-1);
      if(it.kind==='run') g.meta.runs=Math.max(0,(g.meta.runs||0)-1); else g.meta.requests=Math.max(0,(g.meta.requests||0)-1);
    });
    sendIds.forEach(cacheDel);
    if(a){
      if(sendIds.size) a.state.history=(a.state.history||[]).filter(h=>!sendIds.has(String(h.id)));
      if(runIds.size) a.state.runHistory=(a.state.runHistory||[]).filter(r=>!runIds.has(String(r.id)));
    }
    S.days=S.days.filter(d=>d.total>0);
    S.groups.forEach(g=>renderHeader(g));
    reconcileDays(); renderTail(); updateSelbar();
    observeOpenFeet();
  }
  const __aewAsk=(m,o)=>window.AEWDialog?window.AEWDialog.confirm(Object.assign({message:m},o||{})):Promise.resolve(window.confirm(m));   // V103: themed confirm
  async function deleteKeys(keys){
    keys=keys.filter(k=>S.items.has(k)); if(!keys.length) return;
    if(keys.length>1&&!(await __aewAsk(`Delete ${keys.length} history items?\n\nThis cannot be undone.`,{title:'Delete history',danger:true}))) return;
    const ids=keys.filter(k=>k.startsWith('s:')).map(k=>k.slice(2));
    const runIds=keys.filter(k=>k.startsWith('r:')).map(k=>k.slice(2));
    // Remember the neighbour so keyboard focus survives the deletion.
    const rows=visibleRows(), last=rows.findIndex(r=>r.dataset.hxKey===keys[keys.length-1]);
    const next=rows.slice(last+1).find(r=>!keys.includes(r.dataset.hxKey))||rows.slice(0,Math.max(0,last)).reverse().find(r=>!keys.includes(r.dataset.hxKey));
    dropLocal(keys);
    if(next&&next.isConnected) next.focus({preventScroll:true});
    try{
      await getJSON('/api/history/bulk-delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids,runIds})});
      toast(keys.length>1?keys.length+' items deleted':(runIds.length?'Run deleted':'History entry deleted'));
    }catch(err){ toast(err.message||'Delete failed','error'); reset(); }
  }
  async function deleteDay(g){
    const label=dayLabel(g.day);
    if(!(await __aewAsk(`Delete ${filtered()?'the matching ':'all '}${g.meta.total} item(s) of ${label}?\n\nThis cannot be undone.`,{title:'Delete history',danger:true}))) return;
    const gen=S.gen;
    try{
      await getJSON('/api/history/bulk-delete',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({day:g.day,filter:S.filter})});
      if(gen!==S.gen) return;
      const a=A();
      if(a){ a.state.history=(a.state.history||[]).filter(h=>!S.items.has('s:'+h.id)||S.items.get('s:'+h.id).group!==g);
        a.state.runHistory=(a.state.runHistory||[]).filter(r=>!S.items.has('r:'+r.id)||S.items.get('r:'+r.id).group!==g); }
      S.days=S.days.filter(d=>d.day!==g.day); reconcileDays(); renderTail();
      toast(label+' deleted');
    }catch(err){ toast(err.message||'Delete failed','error'); }
  }
  async function clearAll(){
    if(filtered()){
      if(!(await __aewAsk('Delete every history item that matches the current search/filters?\n\nThis cannot be undone.',{title:'Delete history',danger:true}))) return;
      const days=S.days.slice();
      try{
        for(const d of days) await getJSON('/api/history/bulk-delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({day:d.day,filter:S.filter})});
        toast('Matching history deleted');
      }catch(err){ toast(err.message||'Delete failed','error'); }
      reset(); return;
    }
    if(!(await __aewAsk('Clear all request history and collection run history?\n\nThis cannot be undone.',{title:'Clear history',ok:'Clear all',danger:true}))) return;
    try{
      await getJSON('/api/history?includeRuns=1',{method:'DELETE'});
      const a=A(); if(a){ a.state.history=[]; a.state.runHistory=[]; a.state.historyOpen={}; if(typeof a.queueSave==='function') a.queueSave(0); }
      try{ localStorage.removeItem(OPEN_KEY); }catch(_){ }
      toast('History cleared'); reset();
    }catch(err){ toast(err.message||'Could not clear history','error'); }
  }
  function resetFilters(){
    S.filter={q:'',method:'',status:'',kind:'all'};
    S.searchInput.value=''; S.root.querySelector('#hxClearQ').hidden=true;
    S.root.querySelector('#hxFMethod').value=''; S.root.querySelector('#hxFStatus').value=''; S.root.querySelector('#hxFKind').value='all';
    syncFilterBtn(); reset();
  }

  /* ------------------------------------------------------ save to collection */
  function containers(){
    const a=A(), out=[];
    const isFolder=it=>!!it&&(!!it.folder||(Array.isArray(it.items)&&(!it.req||(!it.req.method&&!it.req.url))));
    const walk=(items,prefix,depth)=>(items||[]).forEach(it=>{
      if(isFolder(it)){ out.push({id:it.id,label:prefix+' / '+(it.name||'Folder'),node:it}); if(depth<8) walk(it.items,prefix+' / '+(it.name||'Folder'),depth+1); }
    });
    ((a&&a.state.collections)||[]).forEach(c=>{ out.push({id:c.id,label:c.name||'Collection',node:c}); walk(c.items,c.name||'Collection',0); });
    return out;
  }
  function nameFor(url){
    try{ const u=new URL(url); return (u.pathname&&u.pathname!=='/'?u.pathname:u.host)||url; }catch(_){ return String(url||'Request'); }
  }
  function saveToCollection(keys){
    keys=keys.filter(k=>k.startsWith('s:')&&S.items.has(k));
    if(!keys.length) return;
    const modal=document.getElementById('modal'), overlay=document.getElementById('overlay');
    if(!modal||!overlay){ toast('Save dialog is not available','error'); return; }
    const opts=containers(), single=keys.length===1, first=S.items.get(keys[0]).item;
    modal.className=(modal.className||'').replace(/\b(wide|diff-modal|admin-modal|import-modal)\b/g,'').trim();
    modal.innerHTML=`<h3>${single?'Save request':'Save '+keys.length+' requests'} to collection</h3>
      <div class="mbody">
        ${single?`<div class="row"><label>Name</label><input class="field" id="hxSaveName" style="flex:1" value="${esc(nameFor(first.url))}"></div>`:''}
        <div class="row"><label>Save to</label><select class="field" id="hxSaveTarget" style="flex:1">
          ${opts.map(o=>`<option value="${esc(o.id)}">${esc(o.label)}</option>`).join('')}
          <option value="__new">+ New collection…</option></select></div>
        <div class="row" id="hxNewColRow" style="${opts.length?'display:none':''}"><label>Collection</label><input class="field" id="hxNewCol" style="flex:1" value="History"></div>
        ${single?'':`<div class="hint hx-modal-list">${keys.slice(0,12).map(k=>{const it=S.items.get(k).item;return esc(it.method+' '+it.url);}).join('<br>')}${keys.length>12?'<br>…':''}</div>`}
      </div>
      <div class="mfoot"><button class="btn" type="button" data-close-modal>Cancel</button><button class="btn primary" type="button" id="hxDoSave">Save</button></div>`;
    overlay.classList.add('show');
    const sel=modal.querySelector('#hxSaveTarget');
    if(!opts.length) sel.value='__new';
    sel.addEventListener('change',()=>{ modal.querySelector('#hxNewColRow').style.display=sel.value==='__new'?'':'none'; });
    const focus=modal.querySelector('#hxSaveName')||sel; setTimeout(()=>{ focus.focus(); if(focus.select) focus.select(); },30);
    modal.querySelector('#hxDoSave').addEventListener('click',async ev=>{
      const btn=ev.currentTarget; btn.disabled=true; btn.textContent='Saving…';
      const a=A(); if(!a){ return; }
      let target;
      if(sel.value==='__new'){
        target={id:'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name:(modal.querySelector('#hxNewCol').value||'History').trim()||'History',open:true,items:[]};
        a.state.collections.push(target);
      } else target=(opts.find(o=>String(o.id)===sel.value)||{}).node;
      if(!target){ btn.disabled=false; btn.textContent='Save'; toast('Pick somewhere to save it','error'); return; }
      let saved=0;
      for(const k of keys){
        try{
          const snap=await snapshot(k.slice(2)), e=snap.entry;
          const req=buildRequest(e,snap.history&&snap.history.req);
          const name=single?((modal.querySelector('#hxSaveName').value||'').trim()||nameFor(e.url)):nameFor(e.url);
          req.name=name;
          (target.items||(target.items=[])).push({id:'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),name,req,metadata:{}});
          saved++;
        }catch(_){ }
      }
      target.open=true;
      overlay.classList.remove('show');
      a.renderAll();
      if(typeof a.saveNow==='function') a.saveNow(); else if(typeof a.queueSave==='function') a.queueSave(0);
      toast(saved?`Saved ${saved} request${saved>1?'s':''} to ${target.name||'collection'}`:'Nothing was saved',saved?'':'error');
    });
  }

  /* ---------------------------------------------------- live refresh hooks */
  function installAjaxHook(){
    if(!window.jQuery||!jQuery(document).ajaxComplete) return false;
    jQuery(document).ajaxComplete(function(_e,_x,settings){
      const u=String(settings&&settings.url||''), m=String(settings&&settings.type||'GET').toUpperCase();
      if(/\/api\/history\/(timeline|days|bulk-delete)/.test(u)) return;
      if(/^\/api\/(send\/job\/|send(\?|$)|run(\?|$)|run-stop\/|runs(\?|$))/.test(u)||(m==='GET'&&/^\/api\/history(\?|$)/.test(u))) scheduleRefresh();
    });
    return true;
  }
  if(!installAjaxHook()){ let n=0; const iv=setInterval(()=>{ if(installAjaxHook()||++n>200) clearInterval(iv); },50); }
  // Runs report progress while the Run Results tab polls; keep live RUN rows current, cheaply.
  setInterval(()=>{
    if(!attached()||document.hidden) return;
    let live=false; S.items.forEach(r=>{ if(r.item.kind==='run'&&!r.item.finished) live=true; });
    if(live) scheduleRefresh(0);
  },4000);

  /* -------------------------------------------- fallback mount (no hook) */
  // When the workspace bundle predates the renderSidebar hook, replace its History markup.
  function installFallback(){
    const side=document.getElementById('sideBody'); if(!side||!A()) return false;
    const check=()=>{
      const a=A(); if(!a||a.state.side!=='history') return;
      if(S.root&&S.root.parentNode===side) return;
      side.textContent=''; mount(side);
    };
    new MutationObserver(check).observe(side,{childList:true});
    check();
    const strip=document.getElementById('tabstrip');
    if(strip) new MutationObserver(markPreviewTabs).observe(strip,{childList:true});
    return true;
  }
  (function waitShell(){ let n=0; const iv=setInterval(()=>{ if(installFallback()||++n>400) clearInterval(iv); },50); })();
  (function waitState(){ let n=0; const iv=setInterval(()=>{ if(A()){ restoreOpen(); clearInterval(iv); } else if(++n>400) clearInterval(iv); },50); })();

  window.AEWHistoryPro={version:'v12-history-pro',mount,refresh:()=>scheduleRefresh(0),reset,
    openSnapshot:id=>openSend(id,{mode:'pin'}),_state:S};
})();
