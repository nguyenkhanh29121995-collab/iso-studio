/* AEW Runner Advanced settings (V12) — Postman's collection-run options, working end to end.
 *
 *  ☑ Persist responses for a session     ☐ Turn off logs during run
 *  ☐ Stop run if an error occurs          ☑ Keep variable values
 *  ☐ Run collection without using stored cookies
 *  ☑ Save cookies after collection run
 *
 * UI: injected into Runner › Advanced settings (source + built bundle share the markup), remembered
 * per runner tab and as the default for new runners.
 * Wire: a jQuery prefilter adds {advanced:{…}, scriptBridge:true} to collection runs (POST /api/run).
 * Scripts: the server has no JavaScript engine, so while a run executes this browser long-polls
 * /api/run-tasks/<runId>, runs each pre-request / test script in the Worker sandbox with the run's
 * live variables, and posts the result back — so pm.environment.set() in one request is visible to
 * the next one, test results and console output are recorded as the run goes, and "Keep variable
 * values" writes the final environment changes into the active environment when the run ends.
 */
(function(){
  'use strict';
  if(window.AEWRunnerAdvanced) return;

  const STORE_KEY='aew.runnerAdvanced.v1';
  const OPTIONS=[
    ['persistResponses','Persist responses for a session',true,
      'Keep every response (headers and body) in the run results and run history. Off: responses are visible while this session has the run open, but are not written to the database.'],
    ['disableLogs','Turn off logs during run',false,
      'Do not record console output while the collection runs — neither the request log in the Console nor console.log() from scripts. Faster for large runs.'],
    ['stopOnError','Stop run if an error occurs',false,
      'Stop the run when a request cannot be sent (network, DNS, TLS, timeout) or a pre-request / test script throws.'],
    ['keepVariableValues','Keep variable values',true,
      'Environment variables set by scripts during the run (pm.environment.set / unset) are saved to the environment when the run ends. Off: the environment is left as it was.'],
    ['noStoredCookies','Run collection without using stored cookies',false,
      'Start the run with an empty cookie jar. Cookies set by a response are still sent by the next requests of the same run.'],
    ['saveCookies','Save cookies after collection run',true,
      'Cookies received during the run are saved to the cookie jar when the run ends. Off: they are discarded.']
  ];
  const A=()=>window.__AEW&&window.__AEW.state?window.__AEW:null;
  const activeTab=()=>{ const a=A(); return a&&(a.state.tabs||[]).find(t=>String(t.id)===String(a.state.active)); };
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function defaults(){
    const d={}; OPTIONS.forEach(([k,,v])=>{ d[k]=v; });
    try{ const saved=JSON.parse(localStorage.getItem(STORE_KEY)||'{}'); OPTIONS.forEach(([k])=>{ if(typeof saved[k]==='boolean') d[k]=saved[k]; }); }catch(_){ }
    return d;
  }
  function optionsFor(t){
    const cfg=t&&t.runnerConfig; if(!cfg) return defaults();
    if(!cfg.advanced||typeof cfg.advanced!=='object') cfg.advanced=defaults();
    OPTIONS.forEach(([k,,v])=>{ if(typeof cfg.advanced[k]!=='boolean') cfg.advanced[k]=v; });
    return cfg.advanced;
  }

  /* ------------------------------------------------------------- the panel */
  const INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/></svg>';
  function inject(){
    const t=activeTab(); if(!t||t.kind!=='runner'||t.configTab==='performance'||!t.advOpen) return;
    const adv=document.querySelector('#rrBody .rr-adv'); if(!adv||adv.querySelector('.ra-block')) return;
    injectCss();
    // The older "Stop on error" switch stops on any failed request (4xx/5xx); say so, next to Postman's option.
    adv.querySelectorAll('.rr-field > label').forEach(l=>{ if(l.textContent.trim()==='Stop on error') l.textContent='Stop on failed request (4xx/5xx)'; });
    const o=optionsFor(t);
    const block=document.createElement('div');
    block.className='ra-block';
    block.innerHTML=OPTIONS.map(([k,label,,help])=>`<label class="ra-opt">
        <input type="checkbox" data-ra-opt="${k}"${o[k]?' checked':''}>
        <span>${esc(label)}</span>
        <span class="ra-info" tabindex="0" role="img" aria-label="${esc(help)}" data-ra-tip="${esc(help)}">${INFO}</span>
      </label>`).join('');
    adv.appendChild(block);
  }
  document.addEventListener('change',e=>{
    const el=e.target; if(!el.matches||!el.matches('[data-ra-opt]')) return;
    const t=activeTab(); if(!t) return;
    const o=optionsFor(t); o[el.dataset.raOpt]=el.checked;
    try{ localStorage.setItem(STORE_KEY,JSON.stringify(o)); }catch(_){ }
    const a=A(); if(a&&typeof a.queueSave==='function') a.queueSave(400);
  });
  // tooltip for the ⓘ icons
  let tip=null;
  function showTip(el){
    hideTip(); tip=document.createElement('div'); tip.className='ra-tip'; tip.textContent=el.dataset.raTip;
    document.body.appendChild(tip);
    const r=el.getBoundingClientRect(), w=Math.min(320,innerWidth-16);
    tip.style.maxWidth=w+'px';
    const tw=tip.getBoundingClientRect().width;
    tip.style.left=Math.max(8,Math.min(r.left+r.width/2-tw/2,innerWidth-tw-8))+'px';
    tip.style.top=(r.bottom+6)+'px';
  }
  function hideTip(){ if(tip){ tip.remove(); tip=null; } }
  document.addEventListener('mouseover',e=>{ const el=e.target.closest&&e.target.closest('[data-ra-tip]'); if(el) showTip(el); });
  document.addEventListener('mouseout',e=>{ if(e.target.closest&&e.target.closest('[data-ra-tip]')) hideTip(); });
  document.addEventListener('focusin',e=>{ const el=e.target.closest&&e.target.closest('[data-ra-tip]'); if(el) showTip(el); });
  document.addEventListener('focusout',e=>{ if(e.target.closest&&e.target.closest('[data-ra-tip]')) hideTip(); });
  // ⓘ inside a <label> must not toggle the checkbox
  document.addEventListener('click',e=>{ if(e.target.closest&&e.target.closest('.ra-info')){ e.preventDefault(); } },true);

  /* ------------------------------------------------- send options with a run */
  const runEnv=new Map();       // runId -> {env, options}
  function installAjax(){
    if(!window.jQuery||!jQuery.ajaxPrefilter) return false;
    jQuery.ajaxPrefilter(function(opts){
      if(String(opts.type||opts.method||'').toUpperCase()!=='POST'||!/^\/api\/run(\?|$)/.test(String(opts.url||''))) return;
      if(typeof opts.data!=='string') return;
      let d; try{ d=JSON.parse(opts.data); }catch(_){ return; }
      if(!d||typeof d!=='object'||!d.collectionId||d.mode||d.source) return;    // collection runs only
      const t=activeTab();
      const o=Object.assign({},optionsFor(t&&t.runnerConfig?t:null));
      d.advanced=o; d.scriptBridge=true;
      opts.data=JSON.stringify(d);
      opts.__raRun={env:d.environmentName||(A()&&A().state.env)||'',options:o};
    });
    jQuery(document).ajaxComplete(function(_e,xhr,settings){
      const url=String(settings&&settings.url||'');
      if(settings&&settings.__raRun&&/^\/api\/run(\?|$)/.test(url)){
        const d=xhr&&xhr.responseJSON;
        if(d&&d.ok&&d.runId) startPump(d.runId,settings.__raRun.env,settings.__raRun.options);
        return;
      }
      // A run that is still going when its results are (re)opened — e.g. after a reload — gets a pump again.
      const m=/^\/api\/run\/([0-9a-f]{8,})/.exec(url);
      if(m){ const d=xhr&&xhr.responseJSON; if(d&&d.status==='running'&&d.options&&!pumps.has(m[1])) startPump(m[1],(d.meta&&d.meta.environment)||'',d.options); }
    });
    return true;
  }
  if(!installAjax()){ let n=0; const iv=setInterval(()=>{ if(installAjax()||++n>400) clearInterval(iv); },50); }

  /* ------------------------------------------------------- the script pump */
  const pumps=new Set();
  async function startPump(runId,envName,options){
    if(pumps.has(runId)) return;
    pumps.add(runId); runEnv.set(runId,{env:envName,options});
    let misses=0;
    try{
      for(;;){
        let d;
        try{
          const r=await fetch('/api/run-tasks/'+encodeURIComponent(runId),{credentials:'same-origin',cache:'no-store'});
          if(r.status===404) break;
          d=await r.json();
        }catch(_){ if(++misses>20) break; await sleep(500); continue; }
        misses=0;
        const tasks=d.tasks||[];
        if(tasks.length) await Promise.all(tasks.map(task=>runTask(runId,task,options)));
        if(d.status&&d.status!=='running'&&!tasks.length){ finish(runId,d,envName,options); break; }
      }
    } finally { pumps.delete(runId); }
  }
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));

  async function runTask(runId,task,options){
    let out={};
    const sandbox=window.__AEW_SCRIPT_SANDBOX__;
    try{
      if(!sandbox||!sandbox.run) throw new Error('Script sandbox is not available. Refresh the application.');
      const req=task.request||{};
      const headersObj=req.headers&&typeof req.headers==='object'&&!Array.isArray(req.headers)?req.headers:{};
      const reqForSandbox={name:task.name||req.name||'',method:req.method||'GET',url:req.url||'',
        headers:Object.entries(headersObj).map(([k,v])=>({on:true,k,v:String(v),d:''})),
        body:{mode:req.raw?'raw':'none',raw:req.raw||''},settings:{}};
      const res=task.response||null;
      const ctx={request:reqForSandbox,requestBody:req.raw||'',requestHeaders:headersObj,
        variables:Object.assign({},task.variables||{}),environment:Object.assign({},task.env||{}),
        collectionVariables:Object.assign({},task.collection||{}),cookies:{},
        // V103 pm.iterationData / pm.info / pm.execution in run scripts
        iterationData:Object.assign({},task.row||{}),iteration:Math.max(0,(Number(task.iteration)||1)-1),iterationCount:Number(task.iterationCount)||1,
        eventName:task.kind==='pre'?'prerequest':'test',requestId:task.requestId||''};   // V101: pm.collectionVariables.get in run scripts
      if(res){ Object.assign(ctx,{response:res,responseBody:res.text||'',responseCode:res.status||0,
        responseHeaders:res.headers||{},responseTime:res.time||0}); }
      const result=await sandbox.run({code:String(task.script||''),timeoutMs:10000,maxRequests:10,context:ctx,applyContext:{}});
      const logs=options&&options.disableLogs?[]:((result&&result.logs)||[]).map(l=>l&&typeof l==='object'&&l.level
        ?{level:l.level,text:(l.args||[]).map(x=>typeof x==='string'?x:safeJson(x)).join(' ')}:{level:'log',text:String(l)});
      out={environment:result&&result.environment||{},variables:result&&result.variables||{},
        collectionVariables:result&&result.collectionVariables||{},globals:result&&result.globals||{},skipRequest:!!(result&&result.skipRequest),nextRequestSet:!!(result&&result.nextRequestSet),nextRequest:result&&result.nextRequestSet?result.nextRequest:undefined,tests:(result&&result.tests)||[],logs,
        error:result&&result.error||null};
      if(task.kind==='pre'&&result&&result.request){
        const q=result.request;
        if(typeof q.url==='string'&&q.url!==reqForSandbox.url) out.requestUrl=q.url;
        if(Array.isArray(q.headers)){
          const h={}; q.headers.forEach(x=>{ if(x&&x.k&&x.on!==false) h[x.k]=x.v; });
          if(JSON.stringify(h)!==JSON.stringify(headersObj)) out.requestHeaders=h;
        }
      }
    }catch(err){ out={error:err&&err.message||String(err),tests:[],logs:[]}; }
    try{
      await fetch('/api/run-tasks/'+encodeURIComponent(runId)+'/'+encodeURIComponent(task.id),{method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(out)});
    }catch(_){ }
  }
  function safeJson(v){ try{ return JSON.stringify(v); }catch(_){ return String(v); } }

  function finish(runId,d,envName,options){
    if(!options||!options.keepVariableValues) return;
    const ch=(d.variables&&d.variables.environment)||{}, removed=(d.variables&&d.variables.removed)||[];
    const keys=Object.keys(ch);
    if(!keys.length&&!removed.length) return;
    const a=A(); if(!a) return;
    const name=envName||a.state.env;
    const list=a.state.envs&&a.state.envs[name];
    if(!Array.isArray(list)){ toast(`Run changed ${keys.length} variable(s), but environment “${name}” no longer exists`,true); return; }
    keys.forEach(k=>{
      const row=list.find(x=>x&&x.k===k);
      if(row){ row.v=String(ch[k]); row.on=true; }
      else list.splice(Math.max(0,list.length-(list.length&&!list[list.length-1].k?1:0)),0,{on:true,k,v:String(ch[k]),d:''});
    });
    removed.forEach(k=>{ const i=list.findIndex(x=>x&&x.k===k); if(i>=0) list.splice(i,1); });
    if(typeof a.saveNow==='function') a.saveNow(); else if(typeof a.queueSave==='function') a.queueSave(0);
    a.renderAll();
    toast(`Kept ${keys.length+removed.length} variable change${keys.length+removed.length===1?'':'s'} in “${name}”`);
  }
  function toast(msg,bad){
    const el=document.getElementById('toast'); if(!el) return;
    el.textContent=msg; el.style.borderLeftColor=bad?'var(--err)':'var(--ok)'; el.classList.add('show');
    clearTimeout(window.__raToast); window.__raToast=setTimeout(()=>el.classList.remove('show'),2600);
  }

  /* --------------------------------------------------------------- wiring */
  (function watch(){
    let n=0;
    const iv=setInterval(()=>{
      const pane=document.getElementById('specialPane');
      if(pane&&A()){
        clearInterval(iv);
        let queued=false;
        new MutationObserver(()=>{ if(queued) return; queued=true; queueMicrotask(()=>{ queued=false; inject(); }); })
          .observe(pane,{childList:true,subtree:true});
        inject();
      } else if(++n>600) clearInterval(iv);
    },50);
  })();

  function injectCss(){
    if(document.getElementById('ra-style')) return;
    const css=`
.ra-block{display:flex;flex-direction:column;gap:10px;margin:12px 0 4px 2px}
.ra-opt{display:flex;align-items:center;gap:10px;font-size:13px;color:var(--fg);cursor:pointer;user-select:none;width:max-content;max-width:100%}
.ra-opt input{width:16px;height:16px;margin:0;flex:none;accent-color:var(--accent);cursor:pointer}
.ra-info{display:inline-grid;place-items:center;width:16px;height:16px;color:var(--fg3);cursor:help;border-radius:50%}
.ra-info:hover,.ra-info:focus-visible{color:var(--fg);outline:none}
.ra-info svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
.ra-tip{position:fixed;z-index:10070;padding:7px 10px;border-radius:7px;background:var(--bg3,#2a2a2a);color:var(--fg);border:1px solid var(--line2,var(--line));font-size:12px;line-height:1.45;box-shadow:0 8px 24px rgba(0,0,0,.28);pointer-events:none}
`;
    const el=document.createElement('style'); el.id='ra-style'; el.textContent=css; document.head.appendChild(el);
  }

  window.AEWRunnerAdvanced={version:'v12-runner-advanced',OPTIONS,defaults,optionsFor,_pumps:pumps};
})();
