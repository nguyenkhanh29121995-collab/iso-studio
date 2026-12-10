(function(){
  'use strict';

  const COLLAPSE_KEY='aew.historyOpen.v1';
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const uid=()=> 'hist_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,9);

  function toast(msg,kind){
    const el=document.getElementById('toast');
    if(el){
      el.textContent=msg;
      el.style.color=kind==='error'?'var(--err)':'';
      el.classList.add('show');
      clearTimeout(window.__aewHistToastTimer);
      window.__aewHistToastTimer=setTimeout(()=>el.classList.remove('show'),2200);
    }
  }

  async function api(){
    for(let i=0;i<100;i++){
      if(window.__AEW && window.__AEW.state && window.__AEW.renderAll) return window.__AEW;
      await sleep(50);
    }
    return null;
  }

  function restoreCollapsed(aew){
    try{
      const saved=JSON.parse(localStorage.getItem(COLLAPSE_KEY)||'{}');
      if(saved && typeof saved==='object' && !Array.isArray(saved)){
        aew.state.historyOpen=Object.assign({},aew.state.historyOpen||{},saved);
      }
    }catch(_){ }
  }
  function persistCollapsed(aew){
    try{ localStorage.setItem(COLLAPSE_KEY,JSON.stringify(aew.state.historyOpen||{})); }catch(_){ }
    if(typeof aew.queueSave==='function') aew.queueSave(250);
  }

  function headerRows(headers){
    const rows=Object.entries(headers||{}).map(([k,v])=>({on:true,k:String(k),v:Array.isArray(v)?v.join(', '):String(v??''),d:''}));
    rows.push({on:true,k:'',v:'',d:''});
    return rows;
  }
  function rawHeaders(headers){
    return Object.entries(headers||{}).map(([k,v])=>String(k)+': '+(Array.isArray(v)?v.join(', '):String(v??''))).join('\r\n');
  }
  function looksJson(text){
    const s=String(text||'').trim();
    if(!s || !['{','['].includes(s[0])) return false;
    try{ JSON.parse(s); return true; }catch(_){ return false; }
  }

  function asObject(v){
    if(v && typeof v==='object' && !Array.isArray(v)) return v;
    if(typeof v==='string'){
      try{ const x=JSON.parse(v); return x&&typeof x==='object'&&!Array.isArray(x)?x:{}; }catch(_){ return {}; }
    }
    return {};
  }
  function kvArray(v){
    return Array.isArray(v) ? v : [{on:true,k:'',v:'',d:''}];
  }
  function normalizeRequest(req){
    req=req&&typeof req==='object'&&!Array.isArray(req)?req:{};
    req.params=kvArray(req.params);
    req.headers=kvArray(req.headers);
    req.autoHeaders=Array.isArray(req.autoHeaders)?req.autoHeaders:[];
    req.auth=req.auth&&typeof req.auth==='object'&&!Array.isArray(req.auth)?req.auth:{type:'none',token:'',user:'',pass:'',key:'',val:'',addTo:'header'};
    req.settings=req.settings&&typeof req.settings==='object'&&!Array.isArray(req.settings)?req.settings:{};
    req.body=req.body&&typeof req.body==='object'&&!Array.isArray(req.body)?req.body:{mode:'none',raw:'',lang:'json'};
    req.body.form=kvArray(req.body.form);
    req.body.urlenc=kvArray(req.body.urlenc);
    if(typeof req.body.raw!=='string') req.body.raw=String(req.body.raw??'');
    return req;
  }

  async function snapshotFor(aew,id){
    const cache=window.__AEW_RUNTIME_V8__&&window.__AEW_RUNTIME_V8__.historyCache;
    const cached=cache&&cache.get(String(id)); if(cached) return cached;
    const h=(aew.state.history||[]).find(x=>String(x.id)===String(id));
    if(!h) return null;
    if(h.resBody!==undefined){
      const req=h.req||{};
      const reqHeaders={};
      (req.headers||[]).forEach(x=>{ if(x&&x.on!==false&&x.k) reqHeaders[x.k]=x.v; });
      const localSnap={history:h,entry:{
        id:h.id, method:req.method||'GET', url:h.url||req.url||'', status:h.status||0,
        status_text:h.statusText||'', time_ms:h.time||0, req_headers:reqHeaders,
        req_body:req.body&&req.body.raw||'', res_headers:h.resHeaders||{}, res_body:h.resBody||''
      }}; if(cache) cache.set(String(id),localSnap); return localSnap;
    }
    const r=await fetch('/api/history/'+encodeURIComponent(id),{credentials:'same-origin'});
    let d={}; try{d=await r.json();}catch(_){ }
    if(!r.ok || !d.ok || !d.entry) throw new Error(d.error||'Could not load history entry');
    const snap={history:h,entry:d.entry}; if(cache) cache.set(String(id),snap); return snap;
  }

  async function openSnapshot(aew,id){
    try{
      const snap=await snapshotFor(aew,id); if(!snap) return;
      const h=snap.history,e=snap.entry||{};
      const base=JSON.parse(JSON.stringify(h.req||{}));
      const raw=String(e.req_body||'');
      let req=Object.assign({
        name:e.url||'History request',method:'GET',url:'',params:[{on:true,k:'',v:'',d:''}],headers:[],
        auth:{type:'none',token:'',user:'',pass:'',key:'',val:'',addTo:'header'},
        body:{mode:'none',raw:'',lang:'json',form:[{on:true,k:'',v:'',d:''}],urlenc:[{on:true,k:'',v:'',d:''}]},
        tests:'',preRequest:'',settings:{},autoHeaders:[]
      },base,{method:e.method||'GET',url:e.url||'',name:(base&&base.name)||e.url||'History request'});
      req=normalizeRequest(req);
      req.headers=headerRows(asObject(e.req_headers));
      req.body=Object.assign({mode:'none',raw:'',lang:'json',form:[{on:true,k:'',v:'',d:''}],urlenc:[{on:true,k:'',v:'',d:''}]},req.body||{});
      req.body.form=kvArray(req.body.form);
      req.body.urlenc=kvArray(req.body.urlenc);
      if(raw){ req.body.mode='raw'; req.body.raw=raw; req.body.lang=looksJson(raw)?'json':(req.body.lang||'text'); }

      const responseText=String(e.res_body||'');
      // History must decide the initial view BEFORE renderAll(). The generic large-response
      // guard runs on a timer, which is too late: a multi-MB JSON snapshot could be parsed
      // synchronously by Pretty/Tree and freeze the app before the guard got a chance to run.
      const HISTORY_RAW_THRESHOLD=1024*1024; // 1 MiB
      const initialView=responseText.length>HISTORY_RAW_THRESHOLD?'raw':'pretty';
      const t={id:uid(),req,metadata:{historyId:String(id),historySnapshot:true},savedId:null,dirty:true,
        rt:'params',st:'body',view:initialView,res:{status:Number(e.status)||0,statusText:e.status_text||'',time:Number(e.time_ms)||0,
          headers:asObject(e.res_headers),rawHeaders:rawHeaders(asObject(e.res_headers)),text:responseText,method:e.method||'',sentUrl:e.url||'',stored:true},
        loading:false,tests:[],search:'',wrap:true,folds:{},lang:'auto',showAuto:false,requestPaneHeight:null,responsePaneOpen:true};
      if(initialView==='raw')t.__aewLargeGuarded=true;
      aew.state.tabs.push(t); aew.state.active=t.id; aew.renderAll();
      if(typeof aew.queueSave==='function') aew.queueSave(250);
    }catch(err){ toast(err.message||'Could not load history entry','error'); }
  }

  function closeMenus(){ document.querySelectorAll('.aew-history-menu').forEach(x=>x.remove()); }
  function menuAt(x,y,items){
    closeMenus();
    const m=document.createElement('div'); m.className='menu aew-history-menu';
    Object.assign(m.style,{position:'fixed',left:x+'px',top:y+'px',zIndex:'10050',minWidth:'190px'});
    items.forEach(it=>{
      if(it.sep){ const hr=document.createElement('div'); hr.className='sep'; m.appendChild(hr); return; }
      const b=document.createElement('button'); b.type='button'; b.textContent=it.label; if(it.danger) b.classList.add('danger');
      b.addEventListener('click',ev=>{ev.stopPropagation();closeMenus();it.run();}); m.appendChild(b);
    });
    document.body.appendChild(m);
    const r=m.getBoundingClientRect();
    if(r.right>innerWidth) m.style.left=Math.max(4,innerWidth-r.width-4)+'px';
    if(r.bottom>innerHeight) m.style.top=Math.max(4,innerHeight-r.height-4)+'px';
  }

  async function deleteHistory(aew,id){
    const h=(aew.state.history||[]).find(x=>String(x.id)===String(id));
    if(h && h.resBody!==undefined){
      aew.state.history=aew.state.history.filter(x=>String(x.id)!==String(id)); aew.renderAll(); toast('History entry removed'); return;
    }
    try{
      const r=await fetch('/api/history/'+encodeURIComponent(id),{method:'DELETE',credentials:'same-origin'});
      let d={}; try{d=await r.json();}catch(_){ }
      if(!r.ok||!d.ok) throw new Error(d.error||'Could not delete history entry');
      aew.state.history=aew.state.history.filter(x=>String(x.id)!==String(id));
      if(window.__AEW_RUNTIME_V8__) window.__AEW_RUNTIME_V8__.historyCache.delete(String(id));
      aew.renderAll(); toast('History entry deleted');
    }catch(err){toast(err.message,'error');}
  }
  async function deleteRun(aew,id){
    try{
      const r=await fetch('/api/runs/'+encodeURIComponent(id),{method:'DELETE',credentials:'same-origin'});
      let d={}; try{d=await r.json();}catch(_){ }
      if(!r.ok||!d.ok) throw new Error(d.error||'Could not delete run');
      aew.state.runHistory=(aew.state.runHistory||[]).filter(x=>String(x.id)!==String(id)); aew.renderAll(); toast('Run deleted');
    }catch(err){toast(err.message,'error');}
  }
  const __aewAsk=(m,o)=>window.AEWDialog?window.AEWDialog.confirm(Object.assign({message:m},o||{})):Promise.resolve(window.confirm(m));   // V103: themed confirm
  async function clearAll(aew){
    if(!(await __aewAsk('Clear all request history and collection run history?\n\nThis action cannot be undone.',{title:'Clear history',ok:'Clear all',danger:true}))) return;
    try{
      const r=await fetch('/api/history?includeRuns=1',{method:'DELETE',credentials:'same-origin'});
      let d={}; try{d=await r.json();}catch(_){ }
      if(!r.ok||!d.ok) throw new Error(d.error||'Could not clear history');
      aew.state.history=[]; aew.state.runHistory=[]; aew.state.historyOpen={};
      try{localStorage.removeItem(COLLAPSE_KEY);}catch(_){ }
      aew.renderAll(); if(typeof aew.queueSave==='function')aew.queueSave(0); toast('History cleared');
    }catch(err){toast(err.message,'error');}
  }

  api().then(aew=>{
    if(!aew) return;
    restoreCollapsed(aew); aew.renderAll();

    document.addEventListener('click',e=>{
      // V12: rows of the History Pro panel are handled by history-pro.js.
      if(e.target.closest&&e.target.closest('.hx-root')) return;
      const clear=e.target.closest&&e.target.closest('#clearHist');
      if(clear){ e.preventDefault(); e.stopImmediatePropagation(); clearAll(aew); return; }

      const compare=e.target.closest&&e.target.closest('[data-hist-compare]');
      if(compare) return;
      const row=e.target.closest&&e.target.closest('[data-hist]');
      if(row){ e.preventDefault(); e.stopImmediatePropagation(); openSnapshot(aew,row.getAttribute('data-hist')); return; }

      const day=e.target.closest&&e.target.closest('[data-hist-day]');
      if(day){ setTimeout(()=>persistCollapsed(aew),0); return; }
      const toggle=e.target.closest&&e.target.closest('#histToggleAll');
      if(toggle){ setTimeout(()=>persistCollapsed(aew),0); return; }
      if(!e.target.closest || !e.target.closest('.aew-history-menu')) closeMenus();
    },true);

    document.addEventListener('contextmenu',e=>{
      if(e.target.closest&&e.target.closest('.hx-root')) return;
      const row=e.target.closest&&e.target.closest('[data-hist]');
      if(row){
        e.preventDefault();e.stopImmediatePropagation();const id=row.getAttribute('data-hist');
        const h=(aew.state.history||[]).find(x=>String(x.id)===String(id));
        menuAt(e.clientX,e.clientY,[
          {label:'Open snapshot',run:()=>openSnapshot(aew,id)},
          {label:'Copy URL',run:()=>{const u=h&&(h.url||(h.req&&h.req.url))||'';navigator.clipboard&&navigator.clipboard.writeText(u);toast('URL copied');}},
          {label:'Compare response…',run:()=>{const b=document.querySelector('[data-hist-compare="'+CSS.escape(String(id))+'"]');if(b)b.click();}},
          {sep:true},{label:'Delete from history',danger:true,run:()=>deleteHistory(aew,id)}
        ]); return;
      }
      const run=e.target.closest&&e.target.closest('[data-hist-run]');
      if(run){
        e.preventDefault();e.stopImmediatePropagation();const id=run.getAttribute('data-hist-run');
        menuAt(e.clientX,e.clientY,[
          {label:'Open run results',run:()=>run.click()},
          {sep:true},{label:'Delete run',danger:true,run:()=>deleteRun(aew,id)}
        ]);
      }
    },true);
  });
})();
