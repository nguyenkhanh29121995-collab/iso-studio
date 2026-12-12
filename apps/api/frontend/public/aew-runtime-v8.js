/* AEW v8 runtime hardening: lifecycle, cancellation, history paging/cache, retention, lazy editors.
   V12: when history-pro.js is loaded (window.AEWHistoryPro) the legacy History paging below stands down. */
(function(){
  'use strict';
  if(window.__AEW_RUNTIME_V8__) return;
  const executions=new Map(), MAX_EXEC=250;
  function trim(){ while(executions.size>MAX_EXEC) executions.delete(executions.keys().next().value); }
  function emit(name,detail){ try{ window.dispatchEvent(new CustomEvent('aew:execution:'+name,{detail})); }catch(_){} }
  function begin(meta){ const x=Object.assign({startedAt:Date.now(),status:'running'},meta||{}); if(x.executionId)executions.set(x.executionId,x); trim(); emit('begin',x); return x; }
  function finish(meta,res){ const id=meta&&meta.executionId; const x=Object.assign({},executions.get(id)||{},meta||{}, {status:'done',finishedAt:Date.now(),result:res||{}}); if(id)executions.set(id,x); trim(); emit('finish',x); return x; }
  function cancel(id){ const x=Object.assign({},executions.get(id)||{executionId:id},{status:'cancelled',finishedAt:Date.now()}); if(id)executions.set(id,x); emit('cancel',x); return x; }
  const makeId=p=>(p||'exec')+'_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,9);
  class LRU { constructor(max){this.max=max||40;this.map=new Map();} get(k){k=String(k);if(!this.map.has(k))return;const v=this.map.get(k);this.map.delete(k);this.map.set(k,v);return v;} set(k,v){k=String(k);if(this.map.has(k))this.map.delete(k);this.map.set(k,v);while(this.map.size>this.max)this.map.delete(this.map.keys().next().value);return v;} delete(k){this.map.delete(String(k));} clear(){this.map.clear();} }
  const historyCache=new LRU(40);
  const historyPage={loading:false,hasMore:true,nextCursor:null,limit:100,olderRows:[]};
  function aew(){return window.__AEW&&window.__AEW.state?window.__AEW:null;}
  function activeTab(){const x=aew();if(!x)return null;return (x.state.tabs||[]).find(t=>String(t.id)===String(x.state.active));}

  // 6/8: tag every interactive send and Runner start even in the already-built React bundle.
  function installAjaxLifecycle(){
    if(!window.jQuery||!jQuery.ajaxPrefilter)return false;
    jQuery.ajaxPrefilter(function(options,original,jqXHR){
      const url=String(options.url||'');
      if(!/\/api\/(send|run)(?:\?|$)/.test(url)) return;
      let data={}; try{data=typeof options.data==='string'?JSON.parse(options.data||'{}'):(options.data||{});}catch(_){return;}
      const t=activeTab();
      if(/\/api\/send(?:\?|$)/.test(url)){
        const id=data.executionId||makeId('exec'); data.executionId=id;
        if(t){ data.tabId=data.tabId||t.id; data.requestId=data.requestId||t.savedId||null; t.executionId=id; t.executionStartedAt=Date.now(); }
        options.data=JSON.stringify(data); begin({executionId:id,tabId:data.tabId||null,requestId:data.requestId||null,kind:'send'});
        const controller=new AbortController(); if(t)t.abortController=controller;
        controller.signal.addEventListener('abort',()=>{try{jqXHR.abort();}catch(_){}},{once:true});
        options.__aewExecutionId=id;
        jqXHR.always(function(resp){
          let result={}; try{result=resp&&resp.responseJSON?resp.responseJSON:resp||{};}catch(_){}
          finish({executionId:id,tabId:data.tabId||null,requestId:data.requestId||null}, {status:result.status||0,time:result.time||0});
        });
      } else if(/\/api\/run(?:\?|$)/.test(url) && !/\/api\/run\//.test(url)){
        const root=data.executionRootId||makeId('runexec'); data.executionRootId=root; options.data=JSON.stringify(data);
        begin({executionId:root,kind:'runner',collectionId:data.collectionId||null}); options.__aewExecutionId=root;
        jqXHR.done(r=>finish({executionId:root},{runId:r&&r.runId,status:r&&r.ok?'started':'error'}));
      }
    });
    return true;
  }
  let ajaxInstalled=installAjaxLifecycle(); if(!ajaxInstalled){let tries=0;const iv=setInterval(()=>{if(installAjaxLifecycle()||++tries>100)clearInterval(iv);},50);}
  // Old workspace code refreshes the first History page after a Send. Re-merge pages the user already loaded so that refresh never makes older days vanish from the sidebar.
  function installHistoryRefreshMerge(){
    if(!window.jQuery)return false;
    jQuery(document).ajaxComplete(function(_e,_xhr,settings){
      const u=String(settings&&settings.url||''); if(!/^\/api\/history(?:\?|$)/.test(u)||/\/api\/history\//.test(u))return;
      setTimeout(()=>{const x=aew();if(window.AEWHistoryPro||!x||!historyPage.olderRows.length)return;const seen=new Set((x.state.history||[]).map(h=>String(h.id)));const add=historyPage.olderRows.filter(h=>!seen.has(String(h.id)));if(add.length){x.state.history=(x.state.history||[]).concat(add);if(x.state.side==='history')x.renderAll();}},0);
    });
    return true;
  }
  if(!installHistoryRefreshMerge()){let n=0,iv2=setInterval(()=>{if(installHistoryRefreshMerge()||++n>100)clearInterval(iv2);},50);}

  // 7: AbortController owns browser cancellation; legacy cancel handler still sends backend cancel token.
  document.addEventListener('click',e=>{
    const b=e.target&&e.target.closest&&e.target.closest('#cancelSend,#cancelInline'); if(!b)return;
    const t=activeTab(); if(t&&t.abortController&&!t.abortController.signal.aborted){try{t.abortController.abort('user');cancel(t.executionId);}catch(_){}}
  },true);

  // 7: Runner stop button for both legacy and compiled UI.
  function injectRunStop(){
    const t=activeTab(); if(!t||t.kind!=='run-results'||!t.runId||!t.rvPolling)return;
    const bar=document.querySelector('.rv-tabs'); if(!bar||bar.querySelector('#rvStop'))return;
    const b=document.createElement('button');b.className='btn';b.id='rvStop';b.textContent='Stop run';
    const again=bar.querySelector('#rvRunAgain'); if(again)bar.insertBefore(b,again);else bar.appendChild(b);
  }
  document.addEventListener('click',e=>{
    const b=e.target&&e.target.closest&&e.target.closest('#rvStop'); if(!b)return;
    const t=activeTab();if(!t||!t.runId)return;b.disabled=true;b.textContent='Stopping…';
    fetch('/api/run-stop/'+encodeURIComponent(t.runId),{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',credentials:'same-origin'})
      .then(()=>{b.textContent='Stopping…';}).catch(()=>{b.disabled=false;b.textContent='Stop run';});
  },true);

  // 9/v10: transparent cursor paging. No manual button; fill the visible panel and
  // fetch the next page only when the user scrolls near the bottom.
  function mapRows(rows){
    const x=aew(); if(!x)return [];
    return (rows||[]).map(h=>({id:h.id,url:h.url,status:h.status,at:h.created_at,req:(typeof window.newRequest==='function'?window.newRequest({method:h.method,url:h.url,name:h.url}):{method:h.method,url:h.url,name:h.url,headers:[],params:[],body:{mode:'none',raw:''}})}));
  }
  let fillPass=0, scrollRaf=0;
  function historyHost(){return document.getElementById('sideBody');}
  function delegateLegacyHistory(){
    if(typeof window.loadHistory==='function'){
      try{window.loadHistory(false,{preserveScroll:true,autoFill:true});return true;}catch(_){ }
    }
    return false;
  }
  async function loadOlderHistory(){
    const x=aew();if(window.AEWHistoryPro||!x||historyPage.loading||!historyPage.hasMore)return;
    // The legacy workspace owns its own cursor and merge logic. Delegate when present so
    // there is exactly one pagination owner and never two concurrent page requests.
    if(delegateLegacyHistory()) return;
    historyPage.loading=true;
    const host=historyHost(), oldTop=host?host.scrollTop:0;
    try{
      if(!historyPage.nextCursor){const last=(x.state.history||[]).slice(-1)[0];historyPage.nextCursor=last&&last.at||null;}
      const q='?limit='+historyPage.limit+(historyPage.nextCursor?'&before='+encodeURIComponent(historyPage.nextCursor):'');
      const r=await fetch('/api/history'+q,{credentials:'same-origin'}), d=await r.json(); if(!r.ok||!d.ok)throw new Error(d.error||'History load failed');
      const seen=new Set((x.state.history||[]).map(h=>String(h.id))); const rows=mapRows(d.items).filter(h=>!seen.has(String(h.id)));
      x.state.history=(x.state.history||[]).concat(rows); historyPage.olderRows=historyPage.olderRows.concat(rows).slice(-2000); historyPage.hasMore=!!d.hasMore; historyPage.nextCursor=d.nextCursor||null;
      x.renderAll();
      const next=historyHost(); if(next)next.scrollTop=oldTop;
    }catch(_){ } finally{historyPage.loading=false;requestAnimationFrame(ensureHistoryFilled);}
  }
  function removeLegacyLoadButtons(){
    document.querySelectorAll('#aewHistLoadOlder,#histLoadMore').forEach(b=>b.remove());
  }
  function ensureHistoryFilled(){
    const x=aew();if(window.AEWHistoryPro||!x||x.state.side!=='history')return;
    removeLegacyLoadButtons();
    const host=historyHost();if(!host||host.clientHeight<=0||historyPage.loading||!historyPage.hasMore)return;
    if(host.scrollHeight<=host.clientHeight+32 && fillPass<4){fillPass++;loadOlderHistory();}
    else fillPass=0;
  }
  document.addEventListener('scroll',e=>{
    if(window.AEWHistoryPro)return; // V12: history-pro.js owns History paging
    const host=e.target;if(!(host instanceof HTMLElement)||host.id!=='sideBody')return;
    const x=aew();if(!x||x.state.side!=='history'||historyPage.loading||!historyPage.hasMore)return;
    if(scrollRaf)return;
    scrollRaf=requestAnimationFrame(()=>{scrollRaf=0;if(host.scrollTop+host.clientHeight>=host.scrollHeight-240)loadOlderHistory();});
  },{capture:true,passive:true});

  // 12: Monaco stays out of startup. Signal only after user intent; hidden surfaces skip layout/paint.
  let monacoIntent=false;
  function signalMonacoIntent(){if(monacoIntent)return;monacoIntent=true;const fire=()=>window.dispatchEvent(new CustomEvent('aew:monaco-intent'));if('requestIdleCallback'in window)requestIdleCallback(fire,{timeout:1200});else setTimeout(fire,80);}
  document.addEventListener('pointerover',e=>{if(e.target&&e.target.closest&&e.target.closest('[data-right-panel="code"],[data-open-engineering],#codePane'))signalMonacoIntent();},true);
  const css=document.createElement('style');css.textContent='.monaco-snippet:not(:focus-within){content-visibility:auto;contain-intrinsic-size:420px 300px}.aew-editor-hidden{content-visibility:hidden!important}';document.head.appendChild(css);
  // Coalesce DOM observations into one animation-frame pass. Never synchronously mutate
  // observed DOM from every observer callback; History used to enter a self-triggering loop.
  let domRefreshRaf=0;
  function scheduleDomRefresh(){
    if(domRefreshRaf)return;
    domRefreshRaf=requestAnimationFrame(()=>{domRefreshRaf=0;injectRunStop();removeLegacyLoadButtons();ensureHistoryFilled();});
  }
  // V102: through the one page observer (aew-shared.js AEWDom)
  (window.AEWDom?window.AEWDom.observe(scheduleDomRefresh,{}):new MutationObserver(scheduleDomRefresh).observe(document.documentElement,{childList:true,subtree:true}));
  setInterval(()=>{ if(!document.hidden) scheduleDomRefresh(); },1500);
  window.__AEW_RUNTIME_V8__={version:'v12-history-pro',begin,finish,cancel,makeId,executions,historyCache,historyPage,loadOlderHistory,LRU,signalMonacoIntent};
})();
