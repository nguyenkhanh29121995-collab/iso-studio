/* AEW v7 performance foundation
   1) per-tab editor ownership guard
   2) dirty-object fast patch queue + delayed full-save fallback
   3) browser-native virtualization via content-visibility
   4) large-response protection
   5) Web Worker heavy JSON operations
*/
(function(){
  'use strict';
  if (window.__AEW_PERF_V7__) return;
  window.__AEW_PERF_V7__ = {version:'v7'};

  const BIG_JSON = 1024 * 1024;       // 1 MB
  const VERY_BIG_JSON = 5 * 1024 * 1024;
  const editorSelectors = ['#bodyEditor','#preScript','#testScript','#schemaText'];
  const $q = (s,r=document)=>r.querySelector(s);
  const state = ()=>window.__AEW && window.__AEW.state;
  const tab = ()=>window.__AEW && window.__AEW.T && window.__AEW.T();

  // ---------- 1. Per-tab editor ownership isolation ----------
  function tagEditors(){
    const s=state(); if(!s || !s.active) return;
    editorSelectors.forEach(sel=>{ const el=$q(sel); if(el && !el.dataset.aewOwnerTab) el.dataset.aewOwnerTab=s.active; });
  }
  function ownerEditor(target){
    if(!target || !target.closest) return null;
    for(const sel of editorSelectors){ const e=target.closest(sel); if(e) return e; }
    return null;
  }
  function guardEditorEvent(ev){
    const ed=ownerEditor(ev.target); if(!ed) return;
    const s=state(); if(!s || !s.active) return;
    if(!ed.dataset.aewOwnerTab) ed.dataset.aewOwnerTab=s.active;
    if(String(ed.dataset.aewOwnerTab) !== String(s.active)){
      ev.stopPropagation();
      if(ev.stopImmediatePropagation) ev.stopImmediatePropagation();
    }
  }
  ['input','change','beforeinput','paste','keydown','keyup','blur','focusout','click'].forEach(type=>
    document.addEventListener(type,guardEditorEvent,true));
  (window.AEWDom?window.AEWDom.observe(tagEditors,{batch:true}):new MutationObserver(tagEditors).observe(document.documentElement,{subtree:true,childList:true}));   // V102: once per frame, via AEWDom
  document.addEventListener('click',()=>setTimeout(tagEditors,0),true);

  // ---------- 2. Dirty-object incremental persistence ----------
  let lastUi='';
  let lastReqById=new Map();
  let patchTimer=0;
  let pendingPatch={};
  let lastFullRequested=0;

  function compactUi(s){
    if(!s) return {};
    const ui=s.ui||{};
    return {
      // Special tabs need their identity (collection / flow / run / note), otherwise F5 restores them
      // empty; an unsaved request tab needs its request, which exists nowhere else.
      tabs:(s.tabs||[]).map(t=>Object.assign({id:t.id,savedId:t.savedId||null,kind:t.kind||null,rt:t.rt,st:t.st,view:t.view,wrap:t.wrap,lang:t.lang,showAuto:t.showAuto,requestPaneHeight:t.requestPaneHeight,responsePaneOpen:t.responsePaneOpen},
        t.kind?{collectionId:t.collectionId,collectionName:t.collectionName,runId:t.runId,configTab:t.configTab,runnerSel:t.runnerSel,runnerConfig:t.runnerConfig,flowId:t.flowId,flowName:t.flowName,noteId:t.noteId,noteTitle:t.noteTitle,knMode:t.knMode}:
        (!t.savedId&&t.req?{req:t.req,metadata:t.metadata}:{}))),
      activeIndex:Math.max(0,(s.tabs||[]).findIndex(t=>t.id===s.active)), side:s.side,
      paramWidths:ui.paramWidths,colWidths:ui.colWidths,bodyTableWidths:ui.bodyTableWidths,bodyNestedWidths:ui.bodyNestedWidths,
      responseTableWidths:ui.responseTableWidths,responseNestedWidths:ui.responseNestedWidths,sidebarWidth:ui.sidebarWidth,
      sidebarCollapsed:ui.sidebarCollapsed,codeWidth:ui.codeWidth,codeLang:ui.codeLang,codeSettings:ui.codeSettings,
      leftRail:ui.leftRail,flowOrder:ui.flowOrder,theme:document.documentElement.getAttribute('data-theme')||'dark',
      historyOpen:Object.assign({},s.historyOpen||{}),collectionOpen:Object.fromEntries((s.collections||[]).map(c=>[c.id,!!c.open]))
    };
  }
  /* V108: a beacon can't carry headers, so the owner rides in the query string (the server checks either). */
  function patchUrl(){ const o=window.__AEW_WORKSPACE_OWNER&&window.__AEW_WORKSPACE_OWNER(); return '/api/workspace/patch'+(o?'?owner='+encodeURIComponent(o):''); }
  function baseRev(){ try{ const r=window.__AEW&&window.__AEW.rev&&window.__AEW.rev(); return typeof r==='number'?r:null; }catch(_){ return null; } }
  function sendPatchSoon(){
    clearTimeout(patchTimer);
    patchTimer=setTimeout(async()=>{
      const body=pendingPatch; pendingPatch={};
      if(!Object.keys(body).length||window.__AEW_SWITCHING_USER) return;
      const sent=baseRev(); if(sent!==null) body.baseRev=sent;
      try{ if(window.__AEW&&window.__AEW.pageId) body.page=window.__AEW.pageId(); }catch(_){ }   // V113: per-window tabs
      try{
        const r=await fetch(patchUrl(),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),keepalive:true});
        const j=await r.json().catch(()=>null);
        // V112: a data change makes a new workspace revision — the page moves to it when it was its own change
        if(j&&typeof j.rev==='number'&&window.__AEW&&window.__AEW.notePatchRev) window.__AEW.notePatchRev(sent,j.rev,!!j.fastForward);
      }catch(_){ /* canonical full save remains the fallback */ }
    },35);
  }
  /* V112: the saved request itself (collection item), found by id */
  function findSaved(s,id){
    let hit=null;
    const walk=items=>{ for(const it of items||[]){ if(hit) return; if(it&&it.id===id){ hit=it; return; } if(it&&Array.isArray(it.items)) walk(it.items); } };
    (s.collections||[]).forEach(c=>walk(c.items));
    return hit;
  }
  window.__AEWV7Mark=function(s,requestedDelay){
    if(window.__AEW_SWITCHING_USER){ pendingPatch={}; return; }   // V108: never queue a workspace being left
    try{
      const ui=compactUi(s);
      const uiJson=JSON.stringify(ui);
      if(uiJson!==lastUi){ lastUi=uiJson; pendingPatch.ui=ui; }

      // V112: the SAVED request (the collection item), never the tab's copy. The tab holds edits that were
      // not saved with Ctrl+S; patching it wrote that draft over the saved request, and when the page closed
      // before the next full save the draft silently became the saved version (also in other windows).
      const t=(s.tabs||[]).find(x=>x.id===s.active);
      if(t && t.savedId){
        const item=findSaved(s,t.savedId);
        if(item && item.req){
          const reqJson=JSON.stringify(item.req), prev=lastReqById.get(t.savedId);
          if(prev!==reqJson){
            lastReqById.set(t.savedId,reqJson);
            if(prev!==undefined) pendingPatch.request={id:t.savedId,name:item.name||item.req.name||'',spec:item.req};
          }
        }
      }
      if(s.env && s.envs && Array.isArray(s.envs[s.env])){
        const envKey='env:'+s.env;
        const envJson=JSON.stringify(s.envs[s.env]), prev=lastReqById.get(envKey);
        if(prev!==envJson){
          lastReqById.set(envKey,envJson);
          if(prev!==undefined||lastReqById.get('env:@active')!==s.env) pendingPatch.environment={name:s.env,vars:s.envs[s.env],active:true};
        }
        lastReqById.set('env:@active',s.env);
      }
      sendPatchSoon();
      lastFullRequested=Date.now();
      // full save still happens, but no longer on the critical path of each UI gesture
      return Math.max(Number(requestedDelay)||0,1200);
    }catch(_){ return requestedDelay; }
  };

  // ---------- 3. Browser-native render virtualization ----------
  const css=document.createElement('style');
  css.textContent=`
    .hist-item,.hist-day,#footBody [data-centry],#footBody .centry,
    .res-tree > * {
      content-visibility:auto;
      contain-intrinsic-size: 30px;
    }
    #footBody [data-centry]{contain:layout style paint;}
    /* V115.1: collection-tree rows no longer skip rendering. A new row was first laid out at the 30px
       placeholder (44px with padding) and snapped to its real height a frame later — every expand / collapse
       and opening the sidebar made the tree jump (6px x each row in the isometric theme). Big trees build only
       the rows near the view since V114, so the tree does not need it. */
    .aew-large-response-note{margin:8px 0;padding:9px 11px;border:1px solid var(--border);border-radius:8px;background:var(--panel2);font-size:12px;color:var(--muted)}
  `;
  document.head.appendChild(css);

  // ---------- 4/5. Worker-backed JSON and large-response protection ----------
  let seq=0, worker=null, pending=new Map();
  function getWorker(){
    if(worker) return worker;
    worker=new Worker('/aew-heavy-worker-v7.js');
    worker.onmessage=e=>{ const m=e.data||{}, p=pending.get(m.id); if(!p)return; pending.delete(m.id); m.ok?p.resolve(m.result):p.reject(new Error(m.error||'Worker failed')); };
    worker.onerror=e=>{ for(const p of pending.values()) p.reject(new Error(e.message||'Worker failed')); pending.clear(); worker.terminate(); worker=null; };
    return worker;
  }
  function runWorker(type,payload){
    return new Promise((resolve,reject)=>{ const id=++seq; pending.set(id,{resolve,reject}); getWorker().postMessage({id,type,payload}); });
  }
  window.__AEW_HEAVY_WORKER__={run:runWorker,threshold:BIG_JSON};
  window.__AEWV7PrettySync=function(text){
    text=String(text||'');
    if(!text) return '';
    if(text.length>BIG_JSON) return text; // never freeze the main thread for automatic formatting
    try{return JSON.stringify(JSON.parse(text),null,2)}catch(_){return text;}
  };

  // Explicit Beautify is allowed for large JSON, but it runs off-main-thread.
  document.addEventListener('click',function(ev){
    const btn=ev.target && ev.target.closest && ev.target.closest('#beautify');
    if(!btn) return;
    const t=tab(); if(!t || !t.req || !t.req.body || t.req.body.mode!=='raw') return;
    const raw=String(t.req.body.raw||'');
    if(raw.length<=100*1024) return; // let native fast path handle small JSON
    ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation();
    btn.disabled=true;
    runWorker('pretty',{text:raw}).then(formatted=>{
      t.req.body.raw=formatted;
      if(window.__AEW && window.__AEW.renderAll) window.__AEW.renderAll();
      if(window.__AEW && window.__AEW.queueSave) window.__AEW.queueSave(80);
    }).catch(err=>console.warn('[AEW worker] beautify:',err)).finally(()=>{btn.disabled=false;});
  },true);

  // Large response guard: force Raw for very large bodies before expensive Pretty/Tree rerenders.
  function protectLargeResponse(){
    const t=tab(); if(!t || !t.res || typeof t.res.text!=='string') return;
    const n=t.res.text.length;
    if(n<=VERY_BIG_JSON || t.__aewLargeGuarded) return;
    t.__aewLargeGuarded=true;
    if(t.view==='pretty' || t.view==='tree' || !t.view) t.view='raw';
    setTimeout(()=>{
      const host=$q('#responsePane')||$q('.response-pane')||$q('#resBody');
      if(host && !host.querySelector('.aew-large-response-note')){
        const note=document.createElement('div'); note.className='aew-large-response-note';
        note.textContent='Large response ('+(n/1024/1024).toFixed(1)+' MB): opened in Raw mode to keep the UI responsive. Pretty/Tree can still be selected manually.';
        host.prepend(note);
      }
    },0);
  }
  setInterval(()=>{ if(!document.hidden) protectLargeResponse(); },350);   // nothing to protect on a page out of sight
  window.addEventListener('pagehide',()=>{ try{ if(Object.keys(pendingPatch).length&&!window.__AEW_SWITCHING_USER){ const r=baseRev(); if(r!==null) pendingPatch.baseRev=r; try{ if(window.__AEW&&window.__AEW.pageId) pendingPatch.page=window.__AEW.pageId(); }catch(_){ } navigator.sendBeacon(patchUrl(),new Blob([JSON.stringify(pendingPatch)],{type:'application/json'})); } }catch(_){} },{capture:true});

  tagEditors();
})();
