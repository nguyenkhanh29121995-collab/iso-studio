/* AEW Response History (V12) — Postman's "Response › History" dropdown.
 *
 * A "History" button in the response header lists earlier responses of THIS request (newest first,
 * date + status, paged while scrolling). Picking one shows that stored response in the normal
 * response viewer (Body/Headers/Cookies/Timing all work); "Current" switches back. Sending again
 * always shows the new response.
 *
 * Which request a history row belongs to: every interactive send is tagged with a request key
 * (saved request → "saved:<id>", unsaved tab → "tab:<id>") through a jQuery prefilter on
 * /api/send/start, stored in history.request_key (migration 5). Rows sent before V12 are matched
 * by method + resolved URL.
 */
(function(){
  'use strict';
  if(window.AEWResponseHistory) return;

  const APP_TZ='Asia/Ho_Chi_Minh', PAGE=30;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const A=()=>window.__AEW&&window.__AEW.state?window.__AEW:null;
  const activeTab=()=>{ const a=A(); return a&&(a.state.tabs||[]).find(t=>String(t.id)===String(a.state.active)); };
  const isRequestTab=t=>!!(t&&t.req&&!t.kind);
  const hidden=(o,k,v)=>Object.defineProperty(o,k,{value:v,writable:true,configurable:true,enumerable:false});

  function keyFor(t){ return t.savedId?'saved:'+t.savedId:'tab:'+t.id; }
  function currentRes(t){ return t.__rhBackup?t.__rhBackup.res:t.res; }
  function sentUrl(r){ return r&&(r.sentUrl||r.url||r.finalUrl)||''; }

  function stamp(iso){
    try{
      const d=new Date(iso); if(isNaN(d)) return String(iso||'');
      const p={}; new Intl.DateTimeFormat('en-US',{timeZone:APP_TZ,day:'2-digit',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true})
        .formatToParts(d).forEach(x=>{ p[x.type]=x.value; });
      return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} ${String(p.dayPeriod||'').toUpperCase()}`;
    }catch(_){ return String(iso||''); }
  }
  function statusColor(s){ s=Number(s)||0; return !s||s>=400?'var(--err)':s>=300?'var(--warn,#d9a400)':'var(--ok)'; }

  /* ------------------------------------------------- tag every interactive send */
  function installPrefilter(){
    if(!window.jQuery||!jQuery.ajaxPrefilter) return false;
    jQuery.ajaxPrefilter(function(opts){
      const url=String(opts.url||'');
      if(String(opts.type||opts.method||'').toUpperCase()!=='POST'||!/^\/api\/send(\/start)?(\?|$)/.test(url)) return;
      if(typeof opts.data!=='string') return;
      const t=activeTab(); if(!isRequestTab(t)) return;
      try{
        const d=JSON.parse(opts.data);
        if(d&&typeof d==='object'&&!d.requestKey){ d.requestKey=keyFor(t); opts.data=JSON.stringify(d); }
      }catch(_){ }
      // a new send replaces whatever past response was on screen
      if(t.__rhBackup){ t.__rhBackup=null; t.__rhView=null; }
      S.cache.delete(keyFor(t));
    });
    return true;
  }
  if(!installPrefilter()){ let n=0; const iv=setInterval(()=>{ if(installPrefilter()||++n>400) clearInterval(iv); },50); }

  /* ---------------------------------------------------------------- state */
  const S={cache:new Map(),menu:null,btn:null,token:0};
  // key -> {items, cursor, hasMore, loading, error, at}

  /* ------------------------------------------------------------- button */
  const ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 7v5l3 2"/></svg>';
  function ensureButton(){
    const tabs=document.getElementById('resTabs'); if(!tabs) return null;
    // Right side of the response header: after the status/time/size, just before the save (⇩) button.
    const head=tabs.parentNode, menuBtn=document.getElementById('resMenu');
    const anchor=menuBtn&&menuBtn.parentNode===head?menuBtn:null;
    let wrap=document.getElementById('rhWrap');
    if(!wrap){
      wrap=document.createElement('div'); wrap.id='rhWrap'; wrap.className='rh-wrap';
      wrap.innerHTML=`<button type="button" class="rh-btn" id="rhBtn" aria-haspopup="listbox" aria-expanded="false" title="Earlier responses of this request">${ICON}<span class="rh-label">History</span><span class="rh-chev" aria-hidden="true"></span></button>`;
      injectCss();
    }
    if(wrap.parentNode!==head||(anchor?wrap.nextSibling!==anchor:wrap.nextSibling!==null)) head.insertBefore(wrap,anchor);
    // The header lays its parts out with CSS `order`; take the save button's slot so we sit right before it.
    // V114: getComputedStyle() here forced a style pass over the whole page after every render (~65 ms per opened
    // request with a big collection tree). The order only changes with the theme, so it is read once per theme.
    const theme=document.documentElement.getAttribute('data-theme')||'';
    if(anchor&&(wrap.__rhTheme!==theme||!wrap.style.order)){ const o=getComputedStyle(anchor).order; wrap.__rhTheme=theme; if(wrap.style.order!==o) wrap.style.order=o; }
    S.btn=wrap.querySelector('#rhBtn');
    sync();
    return S.btn;
  }
  function sync(){
    const b=S.btn; if(!b) return;
    const t=activeTab();
    const wrap=b.parentNode;
    wrap.hidden=!isRequestTab(t);
    if(!isRequestTab(t)) return;
    // the workspace replaced the response we injected (new send, revert…): forget the past view
    if(t.__rhBackup&&t.res!==t.__rhView){ t.__rhBackup=null; t.__rhView=null; }
    const viewing=!!t.__rhBackup;
    b.classList.toggle('on',viewing);
    b.querySelector('.rh-label').textContent=viewing?stamp(t.__rhView.__rhAt):'History';
    b.title=viewing?'Viewing an earlier response — pick "Current" to go back':'Earlier responses of this request';
    const banner=document.getElementById('rhBanner');
    if(viewing&&!banner){
      const s=document.getElementById('resStat');
      if(s){ const el=document.createElement('span'); el.id='rhBanner'; el.className='pill rh-pill';
        el.innerHTML='Past response <button type="button" data-rh-current>Back to current</button>'; s.prepend(el); }
    } else if(!viewing&&banner) banner.remove();
  }

  /* --------------------------------------------------------------- data */
  function entryFor(t){
    const key=keyFor(t);
    let e=S.cache.get(key);
    if(!e){ e={key,items:[],cursor:null,hasMore:true,loading:false,error:null}; S.cache.set(key,e); }
    return e;
  }
  async function loadMore(t,e){
    if(e.loading||!e.hasMore) return;
    e.loading=true; e.error=null; renderMenu();
    const r=currentRes(t)||{};
    const q=new URLSearchParams({key:e.key,limit:String(PAGE)});
    const m=(r.method||t.req.method||'').toUpperCase(), u=sentUrl(r);
    if(m&&u){ q.set('method',m); q.set('url',u); }
    if(e.cursor) q.set('cursor',e.cursor);
    try{
      const res=await fetch('/api/history/request?'+q,{credentials:'same-origin'});
      const d=await res.json();
      if(!res.ok||!d.ok) throw new Error(d.error||'Could not load history');
      const seen=new Set(e.items.map(x=>x.id));
      (d.items||[]).forEach(x=>{ if(!seen.has(x.id)) e.items.push(x); });
      e.cursor=d.nextCursor||null; e.hasMore=!!d.hasMore&&!!d.nextCursor;
    }catch(err){ e.error=err.message||'Could not load history'; }
    e.loading=false; renderMenu();
  }

  /* --------------------------------------------------------------- menu */
  function openMenu(){
    const t=activeTab(); if(!isRequestTab(t)||!S.btn) return;
    closeMenu();
    const e=entryFor(t);
    // refresh the first page every time the menu opens (cheap; new sends appear)
    e.items=[]; e.cursor=null; e.hasMore=true; e.error=null;
    const m=document.createElement('div');
    m.className='rh-menu'; m.setAttribute('role','listbox'); m.tabIndex=-1;
    document.body.appendChild(m); S.menu=m;
    position();
    S.btn.setAttribute('aria-expanded','true');
    m.addEventListener('scroll',()=>{ if(m.scrollTop+m.clientHeight>=m.scrollHeight-40) loadMore(t,e); },{passive:true});
    m.addEventListener('click',onMenuClick);
    m.addEventListener('keydown',onMenuKey);
    renderMenu();
    loadMore(t,e);
    setTimeout(()=>{ const f=m.querySelector('.rh-item.sel')||m.querySelector('.rh-item'); if(f) f.focus({preventScroll:true}); },0);
  }
  function position(){
    if(!S.menu||!S.btn) return;
    const r=S.btn.getBoundingClientRect(), w=280;
    const left=Math.max(8,Math.min(r.right-w,innerWidth-w-8));     // right-aligned under the button
    const below=innerHeight-r.bottom-12;
    const h=Math.min(320,Math.max(160,below));
    S.menu.style.cssText=`left:${left}px;width:${w}px;max-height:${h}px;`+(below>=160?`top:${r.bottom+4}px`:`bottom:${innerHeight-r.top+4}px`);
  }
  function closeMenu(){
    if(S.menu){ S.menu.remove(); S.menu=null; }
    if(S.btn) S.btn.setAttribute('aria-expanded','false');
  }
  function renderMenu(){
    const m=S.menu; if(!m) return;
    const t=activeTab(); if(!isRequestTab(t)){ closeMenu(); return; }
    const e=entryFor(t), viewing=t.__rhBackup?t.__rhView.__rhId:null;
    const cur=currentRes(t);
    let html=`<button type="button" class="rh-item rh-current${viewing?'':' sel'}" data-rh-current role="option" aria-selected="${!viewing}">
      <span class="rh-when">Current</span>${cur&&!cur.failed&&cur.status!==undefined?`<span class="rh-status" style="color:${statusColor(cur.status)}">${esc(cur.status||'ERR')}</span>`:''}</button>`;
    html+=e.items.map(x=>`<button type="button" class="rh-item${x.id===viewing?' sel':''}" data-rh-id="${esc(x.id)}" role="option" aria-selected="${x.id===viewing}"
        title="${esc(x.method+' '+x.url)}\n${esc(x.time)} ms · ${esc(x.size)} B">
      <span class="rh-when">${esc(stamp(x.at))}</span><span class="rh-status" style="color:${statusColor(x.status)}">${esc(x.status||'ERR')}</span></button>`).join('');
    if(e.loading) html+='<div class="rh-note"><span class="rh-spin"></span>Loading…</div>';
    else if(e.error) html+=`<div class="rh-note err">${esc(e.error)} <button type="button" data-rh-retry>Retry</button></div>`;
    else if(!e.items.length) html+='<div class="rh-note">No earlier responses for this request yet.</div>';
    const keepFocus=document.activeElement&&m.contains(document.activeElement)?(document.activeElement.dataset.rhId||'current'):null;
    const top=m.scrollTop;
    m.innerHTML=html; m.scrollTop=top;
    if(keepFocus){ const f=keepFocus==='current'?m.querySelector('[data-rh-current]'):m.querySelector(`[data-rh-id="${CSS.escape(keepFocus)}"]`); if(f) f.focus({preventScroll:true}); }
    // short list that does not scroll yet: keep paging until it does (or the history ends)
    if(!e.loading&&!e.error&&e.hasMore&&e.items.length&&m.scrollHeight<=m.clientHeight+4) loadMore(t,e);
  }
  function onMenuClick(ev){
    const t=activeTab(); if(!t) return;
    if(ev.target.closest('[data-rh-retry]')){ loadMore(t,entryFor(t)); return; }
    if(ev.target.closest('[data-rh-current]')){ showCurrent(t); closeMenu(); return; }
    const it=ev.target.closest('[data-rh-id]');
    if(it){ showPast(t,it.dataset.rhId); closeMenu(); }
  }
  function onMenuKey(ev){
    const items=[...S.menu.querySelectorAll('.rh-item')], i=items.indexOf(document.activeElement);
    if(ev.key==='ArrowDown'){ ev.preventDefault(); (items[i+1]||items[items.length-1]).focus(); if(i+3>=items.length){ const t=activeTab(); if(t) loadMore(t,entryFor(t)); } }
    else if(ev.key==='ArrowUp'){ ev.preventDefault(); (items[Math.max(0,i-1)]||items[0]).focus(); }
    else if(ev.key==='Home'){ ev.preventDefault(); items[0]&&items[0].focus(); }
    else if(ev.key==='End'){ ev.preventDefault(); items[items.length-1]&&items[items.length-1].focus(); }
    else if(ev.key==='Escape'){ ev.preventDefault(); closeMenu(); S.btn&&S.btn.focus(); }
    else if(ev.key==='Tab') closeMenu();
  }

  /* ------------------------------------------------------- switch the view */
  function asObject(v){ if(v&&typeof v==='object'&&!Array.isArray(v)) return v; try{ const x=JSON.parse(v||'{}'); return x&&typeof x==='object'?x:{}; }catch(_){ return {}; } }
  async function showPast(t,id){
    const token=++S.token, a=A(); if(!a) return;
    let d;
    try{ const r=await fetch('/api/history/'+encodeURIComponent(id),{credentials:'same-origin'}); d=await r.json(); if(!r.ok||!d.ok) throw new Error(d.error||'Not found'); }
    catch(err){ toast('Could not load that response: '+(err.message||err)); return; }
    if(token!==S.token) return;
    const e=d.entry||{}, headers=asObject(e.res_headers);
    const res={status:Number(e.status)||0,statusText:e.status_text||'',time:Number(e.time_ms)||0,headers,
      rawHeaders:Object.entries(headers).map(([k,v])=>k+': '+(Array.isArray(v)?v.join(', '):v)).join('\r\n'),
      text:String(e.res_body||''),method:e.method||'',sentUrl:e.url||'',stored:true};
    if(!res.status&&!res.text) res.failed=true;
    hidden(res,'__rhId',String(id)); hidden(res,'__rhAt',e.created_at||'');
    if(!t.__rhBackup) hidden(t,'__rhBackup',{res:t.res,tests:t.tests});
    hidden(t,'__rhView',res);
    t.res=res; t.tests=[];
    if(String(res.text).length>1024*1024){ t.view='raw'; t.__aewLargeGuarded=true; }
    a.renderAll(); sync();
  }
  function showCurrent(t){
    const a=A(); if(!a||!t.__rhBackup) return;
    t.res=t.__rhBackup.res; t.tests=t.__rhBackup.tests||[];
    t.__rhBackup=null; t.__rhView=null;
    a.renderAll(); sync();
  }
  function toast(msg){
    const el=document.getElementById('toast'); if(!el) return;
    el.textContent=msg; el.style.borderLeftColor='var(--err)'; el.classList.add('show');
    clearTimeout(window.__rhToast); window.__rhToast=setTimeout(()=>el.classList.remove('show'),2200);
  }

  /* ---------------------------------------------------------------- wiring */
  document.addEventListener('click',ev=>{
    const b=ev.target.closest&&ev.target.closest('#rhBtn');
    if(b){ ev.preventDefault(); ev.stopPropagation(); S.menu?closeMenu():openMenu(); return; }
    if(ev.target.closest&&ev.target.closest('#rhBanner [data-rh-current]')){ const t=activeTab(); if(t) showCurrent(t); return; }
    if(S.menu&&!(ev.target.closest&&ev.target.closest('.rh-menu'))) closeMenu();
  },true);
  document.addEventListener('keydown',ev=>{
    if(ev.target&&ev.target.id==='rhBtn'&&(ev.key==='ArrowDown'||ev.key==='Enter'||ev.key===' ')&&!S.menu){ ev.preventDefault(); openMenu(); }
  });
  addEventListener('resize',()=>{ if(S.menu) position(); });
  addEventListener('blur',closeMenu);
  // The response header is static; #resStat is refilled on every response render — use it as the tick.
  (function watch(){
    let n=0;
    const iv=setInterval(()=>{
      const stat=document.getElementById('resStat'), tabs=document.getElementById('resTabs');
      if(stat&&tabs&&A()){
        clearInterval(iv); ensureButton();
        new MutationObserver(()=>{ ensureButton(); if(S.menu) renderMenu(); }).observe(stat,{childList:true});
        const strip=document.getElementById('tabstrip');
        if(strip) new MutationObserver(()=>{ closeMenu(); ensureButton(); }).observe(strip,{childList:true});
        const pane=tabs.parentNode.parentNode; if(pane) new MutationObserver(()=>ensureButton()).observe(pane,{childList:true});
      } else if(++n>600) clearInterval(iv);
    },50);
  })();

  /* ---------------------------------------------------------------- styles */
  function injectCss(){
    if(document.getElementById('rh-style')) return;
    const css=`
.rh-wrap{display:flex;align-items:center;flex:none;margin:0 2px 0 6px}
.rh-wrap[hidden]{display:none!important}
.rh-btn{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 9px;border-radius:7px;border:1px solid transparent;background:color-mix(in srgb,var(--fg) 6%,transparent);color:var(--fg2);font-size:12px;cursor:pointer;white-space:nowrap;max-width:240px}
.rh-btn:hover,.rh-btn[aria-expanded="true"]{background:color-mix(in srgb,var(--fg) 11%,transparent);color:var(--fg)}
.rh-btn.on{color:var(--fg);border-color:color-mix(in srgb,var(--accent) 55%,transparent);background:color-mix(in srgb,var(--accent) 14%,transparent)}
.rh-btn svg{width:14px;height:14px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.rh-label{overflow:hidden;text-overflow:ellipsis}
.rh-chev{width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:5px solid currentColor;opacity:.75;flex:none}
.rh-menu{position:fixed;z-index:10060;overflow:auto;padding:5px;border-radius:9px;border:1px solid var(--line2,var(--line));background:var(--bg2,var(--panel,#1e1e1e));box-shadow:0 12px 32px rgba(0,0,0,.28);outline:none}
.rh-item{display:flex;align-items:center;gap:10px;width:100%;padding:8px 10px;border:0;border-radius:6px;background:transparent;color:var(--fg2);font-size:13px;text-align:left;cursor:pointer}
.rh-item:hover,.rh-item:focus-visible{background:var(--hover,color-mix(in srgb,var(--fg) 8%,transparent));color:var(--fg);outline:none}
.rh-item.sel{background:color-mix(in srgb,var(--fg) 10%,transparent);color:var(--fg)}
.rh-when{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rh-status{flex:none;min-width:34px;font:600 12.5px/1 var(--mono,monospace);text-align:left}
.rh-note{display:flex;align-items:center;gap:6px;padding:8px 10px;color:var(--fg3);font-size:12px}
.rh-note.err{color:var(--err)}
.rh-note button{border:0;background:transparent;color:var(--accent);cursor:pointer}
.rh-spin{width:10px;height:10px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--fg) 25%,transparent);border-top-color:var(--accent);animation:rhSpin .7s linear infinite}
@keyframes rhSpin{to{transform:rotate(360deg)}}
.rh-pill{color:var(--accent)!important;display:inline-flex;align-items:center;gap:6px}
.rh-pill button{border:0;background:transparent;color:var(--accent);text-decoration:underline;cursor:pointer;font-size:inherit;padding:0}
`;
    const el=document.createElement('style'); el.id='rh-style'; el.textContent=css; document.head.appendChild(el);
  }

  window.AEWResponseHistory={version:'v12-response-history',keyFor,stamp,open:openMenu,_state:S};
})();
