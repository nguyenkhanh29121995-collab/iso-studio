/* AEW Runner Console (V12) — Run Results › Console Log, Postman-style.
 *
 * The workspace runtime delegates two functions here (source + built bundle):
 *   scoreItem(x)  → AEWRunnerConsole.score(x)   test scripts are async (Worker sandbox); the old
 *                   synchronous call did `promise.filter(...)`, threw, and left Run Results opened
 *                   from History stuck on "Loading…" with an empty console.
 *   rvConsole(t)  → AEWRunnerConsole.render(t)  one expandable entry per request with everything
 *                   that was recorded: overview, network/TLS, timing breakdown, redirects, sent
 *                   headers, bodies (pretty JSON), tests, script console output, iteration data,
 *                   schema validation, certificate. Search, level filter, expand/collapse all,
 *                   Copy cURL / response, Open in tab. Bodies render lazily (only open entries).
 * Test results + script logs are computed once and persisted (/api/run-scripts/<runId>), so
 * reopening a run from History never re-executes scripts or their side effects.
 */
(function(){
  'use strict';
  if(window.AEWRunnerConsole) return;

  const APP_TZ='Asia/Ho_Chi_Minh', PAGE=200, BODY_PREVIEW=200*1024;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mcolor=m=>`var(--${String(m||'get').toLowerCase()},var(--fg2))`;
  const A=()=>window.__AEW&&window.__AEW.state?window.__AEW:null;
  const keyOf=x=>(x.iteration||1)+'-'+(x.seq||0);

  /* ------------------------------------------------------------- helpers */
  function bytes(n){ n=Number(n)||0; if(n<1024) return n+' B'; if(n<1048576) return (n/1024).toFixed(n<10240?1:0)+' KB'; return (n/1048576).toFixed(1)+' MB'; }
  function ms(v){ const n=Number(v)||0; return (n>=100?Math.round(n):Math.round(n*10)/10)+' ms'; }
  function clock(iso){
    if(!iso) return '';
    try{ const d=new Date(iso); if(isNaN(d)) return '';
      const t=new Intl.DateTimeFormat('en-GB',{timeZone:APP_TZ,hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(d);
      return t+'.'+String(d.getMilliseconds()).padStart(3,'0'); }catch(_){ return ''; }
  }
  function fullTime(iso){ try{ return new Intl.DateTimeFormat('en-GB',{timeZone:APP_TZ,dateStyle:'medium',timeStyle:'medium'}).format(new Date(iso)); }catch(_){ return String(iso||''); } }
  function statusClass(x){ if(x.error||!x.status) return 'err'; if(x.status>=400) return 'err'; if(x.status>=300) return 'warn'; return 'ok'; }
  function itemState(x){ if(x.error) return 'error'; if(x.scoring) return 'pending'; return x.ok?'passed':'failed'; }
  function headerObj(h){
    if(!h) return {};
    if(Array.isArray(h)){ const o={}; h.forEach(r=>{ if(r&&r.k&&r.on!==false) o[r.k]=r.v; }); return o; }
    return typeof h==='object'?h:{};
  }
  function looksJson(s){ s=String(s||'').trim(); return !!s&&(s[0]==='{'||s[0]==='['); }
  function pretty(text){
    const s=String(text??'');
    if(s.length<=2*1024*1024&&looksJson(s)){ try{ return {text:JSON.stringify(JSON.parse(s),null,2),json:true}; }catch(_){ } }
    return {text:s,json:false};
  }
  function highlightJson(text){
    // Escaped first, then coloured: keys, strings, numbers, literals.
    return esc(text).replace(/(&quot;(?:[^&]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
      (m,str,colon,lit,num)=>str?(colon?`<span class="rx-k">${str}</span>${colon}`:`<span class="rx-s">${str}</span>`)
        :lit?`<span class="rx-l">${lit}</span>`:`<span class="rx-n">${num}</span>`);
  }
  function kvTable(obj,emptyText){
    const rows=Object.entries(obj||{});
    if(!rows.length) return `<div class="rx-empty">${esc(emptyText||'None')}</div>`;
    return `<table class="rx-kv"><tbody>${rows.map(([k,v])=>`<tr><th>${esc(k)}</th><td>${esc(Array.isArray(v)?v.join(', '):typeof v==='object'&&v!==null?JSON.stringify(v):v)}</td></tr>`).join('')}</tbody></table>`;
  }
  function bodyBlock(text,id,opts){
    opts=opts||{};
    const raw=String(text??'');
    if(!raw) return `<div class="rx-empty">${esc(opts.empty||'No body')}</div>`;
    const full=opts.full;
    const shown=!full&&raw.length>BODY_PREVIEW?raw.slice(0,BODY_PREVIEW):raw;
    const p=pretty(shown.length===raw.length?raw:shown);
    const html=p.json&&p.text.length<=400*1024?highlightJson(p.text):esc(p.text);
    const more=!full&&raw.length>BODY_PREVIEW?`<div class="rx-note">Showing the first ${bytes(BODY_PREVIEW)} of ${bytes(raw.length)}. <button type="button" class="rx-link" data-rx-fullbody="${esc(id)}">Show all</button></div>`:'';
    return `<pre class="rx-pre${p.json?' json':''}">${html}</pre>${more}`;
  }
  function curlOf(x){
    // one cURL builder for the whole app (aew-shared.js)
    return window.AEWShared.curlCommand({method:x.method, url:x.url,
      headers:headerObj(x.sentHeaders&&Object.keys(x.sentHeaders).length?x.sentHeaders:x.reqHeaders),
      form:x.reqForm&&x.reqForm.length?x.reqForm:null, body:x.reqBody||''});
  }
  function copy(text,msg){
    const done=()=>toast(msg||'Copied');
    if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(String(text??'')).then(done,()=>fallback());
    else fallback();
    function fallback(){ const ta=document.createElement('textarea'); ta.value=String(text??''); ta.style.cssText='position:fixed;opacity:0';
      document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); done(); }catch(_){ } ta.remove(); }
  }
  function toast(msg){
    const el=document.getElementById('toast'); if(!el) return;
    el.textContent=msg; el.style.borderLeftColor='var(--ok)'; el.classList.add('show');
    clearTimeout(window.__rxToast); window.__rxToast=setTimeout(()=>el.classList.remove('show'),1800);
  }
  function tabById(id){ const a=A(); return a&&(a.state.tabs||[]).find(t=>String(t.id)===String(id)); }
  function activeTab(){ const a=A(); return a&&(a.state.tabs||[]).find(t=>String(t.id)===String(a.state.active)); }

  /* -------------------------------------------------------------- scoring */
  const queue=[]; let running=0; const MAX_PARALLEL=2;
  const persistQ=new Map();        // runId -> Map(key -> payload)
  let rerenderTimer=0;

  function finalize(x){
    const r=Array.isArray(x.results)?x.results:[];
    x.tpass=r.filter(y=>y&&y.ok).length; x.tfail=r.length-x.tpass;
    x.ok=!x.error&&x.status>=200&&x.status<400&&!x.tfail&&!(x.validation&&x.validation.ok===false);
    return x;
  }
  function score(x){
    if(!x||typeof x!=='object') return x;
    if(Array.isArray(x.scriptResults)){
      x.results=x.scriptResults.slice(); x.scriptLogs=x.scriptLogs||[]; x.scoring=false;
      return finalize(x);
    }
    x.results=[]; x.scriptLogs=x.scriptLogs||[];
    const code=String(x.tests||'').trim();
    if(!code){ x.scoring=false; return finalize(x); }
    x.scoring=true; finalize(x); x.ok=!x.error&&x.status>=200&&x.status<400;
    queue.push(x); pump();
    return x;
  }
  function envObject(t){
    const a=A(); if(!a) return {};
    const name=(t&&t.rvMeta&&t.rvMeta.environment)||a.state.env;
    const arr=(a.state.envs&&a.state.envs[name])||[];
    const o={}; (Array.isArray(arr)?arr:[]).forEach(v=>{ if(v&&v.k&&v.on!==false) o[v.k]=v.v; }); return o;
  }
  function ownerOf(x){ const a=A(); return a&&(a.state.tabs||[]).find(t=>t.kind==='run-results'&&Array.isArray(t.rvItems)&&t.rvItems.includes(x)); }
  function pump(){
    while(running<MAX_PARALLEL&&queue.length){
      const x=queue.shift(); running++;
      runTests(x).finally(()=>{ running--; afterScored(x); pump(); });
    }
  }
  async function runTests(x){
    const sandbox=window.__AEW_SCRIPT_SANDBOX__;
    const t=ownerOf(x);
    if(!sandbox||!sandbox.run){ x.results=[{name:'Script error',ok:false,msg:'Script sandbox is not available. Refresh the application.'}]; x.scoring=false; finalize(x); return; }
    const reqHeaders=headerObj(x.reqHeaders);
    const res={status:x.status||0,statusText:x.statusText||'',time:x.time||0,headers:x.headers||{},text:x.body||''};
    const env=envObject(t);
    try{
      const result=await sandbox.run({code:String(x.tests),timeoutMs:3000,maxRequests:5,
        context:{request:{name:x.name,method:x.method,url:x.url,
            headers:Object.entries(reqHeaders).map(([k,v])=>({on:true,k,v:String(v),d:''})),
            body:{mode:x.reqBody?'raw':'none',raw:x.reqBody||''},settings:{}},
          response:res,requestBody:x.reqBody||'',requestHeaders:reqHeaders,responseBody:res.text,responseCode:res.status,
          responseHeaders:res.headers,responseTime:res.time,variables:Object.assign({},x.row||{}),
          environment:env,collectionVariables:env,cookies:{}},
        applyContext:{}});                       // viewing results never mutates the workspace
      const logs=(result&&result.logs||[]).map(l=>l&&typeof l==='object'&&l.level?{level:l.level,text:(l.args||[]).join(' ')}:{level:'log',text:String(l)});
      x.results=(result&&result.error?[{name:'Script error',ok:false,msg:result.error}]:[]).concat((result&&result.tests)||[]);
      x.scriptLogs=x.logsDisabled?[]:logs; x.scriptError=result&&result.error||null;
    }catch(err){
      x.results=[{name:'Script error',ok:false,msg:err&&err.message||String(err)}];
      x.scriptError=err&&err.message||String(err);
    }
    x.scoring=false; finalize(x);
  }
  function afterScored(x){
    const t=ownerOf(x);
    if(t&&t.runId){
      let m=persistQ.get(t.runId); if(!m){ m=new Map(); persistQ.set(t.runId,m); }
      m.set(keyOf(x),{iteration:x.iteration,seq:x.seq,results:x.results,logs:x.scriptLogs||[],error:x.scriptError||null});
      clearTimeout(afterScored.timer); afterScored.timer=setTimeout(flushPersist,700);
    }
    clearTimeout(rerenderTimer);
    rerenderTimer=setTimeout(()=>{
      const a=A(), at=activeTab();
      if(a&&at&&at.kind==='run-results'&&Array.isArray(at.rvItems)&&at.rvItems.includes(x)) a.renderAll();
    },120);
  }
  function flushPersist(){
    persistQ.forEach((m,runId)=>{
      if(!m.size) return;
      const items=[...m.values()]; m.clear();
      fetch('/api/run-scripts/'+encodeURIComponent(runId),{method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({items})}).catch(()=>{});
      const a=A(), t=a&&(a.state.tabs||[]).find(x=>x.kind==='run-results'&&x.runId===runId);
      if(t&&!t.rvPolling&&!(t.rvItems||[]).some(x=>x.scoring)) postStats(t);
    });
  }
  function postStats(t){
    const items=t.rvItems||[];
    const all=items.reduce((a,x)=>a+(x.tpass||0)+(x.tfail||0),0), pass=items.reduce((a,x)=>a+(x.tpass||0),0);
    const avg=items.length?Math.round(items.reduce((a,x)=>a+(x.time||0),0)/items.length):0;
    fetch('/api/run-stats/'+encodeURIComponent(t.runId),{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({allTests:all,passedTests:pass,failedTests:all-pass,avgTimeMs:avg})}).catch(()=>{});
  }

  /* ------------------------------------------------------------ rendering */
  function counts(items){
    const c={all:items.length,errors:0,failed:0,passed:0,pending:0};
    items.forEach(x=>{ const s=itemState(x); if(s==='error') c.errors++; else if(s==='failed') c.failed++; else if(s==='pending') c.pending++; else c.passed++; });
    return c;
  }
  function matches(x,q){
    if(!q) return true;
    const hay=[x.method,x.url,x.name,x.status,x.statusText,x.error,x.hint,x.finalUrl,
      (x.results||[]).map(r=>r.name+' '+(r.msg||'')).join(' '),(x.scriptLogs||[]).map(l=>l.text).join(' '),
      String(x.body||'').slice(0,200000),String(x.reqBody||'').slice(0,50000)].join('\n').toLowerCase();
    return q.split(/\s+/).filter(Boolean).every(w=>hay.includes(w));
  }
  function filtered(t){
    const level=t.rxLevel||'all', q=String(t.rxQuery||'').trim().toLowerCase();
    return (t.rvItems||[]).filter(x=>{
      const s=itemState(x);
      if(level==='errors'&&s!=='error') return false;
      if(level==='failed'&&s!=='failed') return false;
      if(level==='passed'&&s!=='passed') return false;
      return matches(x,q);
    });
  }
  function render(t){
    if(!t) return '';
    injectCss();
    t.rxOpen=t.rxOpen||{}; t.rxSec=t.rxSec||{};
    const items=t.rvItems||[], c=counts(items), list=filtered(t), limit=t.rxLimit||PAGE;
    const iterations=new Set(items.map(x=>x.iteration||1)).size;
    const shown=list.slice(0,limit);
    let lastIter=null, rows='';
    shown.forEach(x=>{
      if(iterations>1&&x.iteration!==lastIter){
        lastIter=x.iteration;
        const inIter=list.filter(y=>y.iteration===x.iteration);
        rows+=`<div class="rx-iter">Iteration ${esc(x.iteration)} <span>${inIter.length} request${inIter.length===1?'':'s'}</span></div>`;
      }
      rows+=entry(t,x);
    });
    const seg=[['all','All',c.all],['errors','Errors',c.errors],['failed','Failed',c.failed],['passed','Passed',c.passed]];
    const legacy=items.length&&items.every(x=>!x.network&&!x.timeline&&!x.statusText&&x.at!==undefined&&!x.sentHeaders);
    setTimeout(()=>restoreView(t),0);
    return `<div class="rx-console" data-rx-tab="${esc(t.id)}">
      <div class="rx-toolbar">
        <label class="rx-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input class="rx-q" type="search" placeholder="Filter by URL, status, test, log or body text" value="${esc(t.rxQuery||'')}" aria-label="Filter console"></label>
        <div class="rx-seg" role="tablist">${seg.map(([id,label,n])=>`<button type="button" class="mini ${(t.rxLevel||'all')===id?'on':''}" data-rx-level="${id}">${label} <b>${n}</b></button>`).join('')}</div>
        <span class="rx-grow"></span>
        ${c.pending?`<span class="rx-pending"><span class="rx-spin"></span>Running tests ${c.all-c.pending}/${c.all}</span>`:''}
        <button type="button" class="mini rx-btn" data-rx-expand title="Expand every visible entry">Expand all</button>
        <button type="button" class="mini rx-btn" data-rx-collapse>Collapse all</button>
      </div>
      ${legacy?'<div class="rx-banner">This run was recorded before V12: network, timing and sent-header details were not stored. New runs record everything.</div>':''}
      <div class="rx-list">${rows||`<div class="rx-none">${items.length?'No entries match this filter.':'Nothing logged yet.'}</div>`}
      ${list.length>limit?`<button type="button" class="rx-more" data-rx-more>Show ${Math.min(PAGE,list.length-limit)} more of ${list.length-limit} remaining</button>`:''}</div>
    </div>`;
  }
  function entry(t,x){
    const k=keyOf(x), open=!!t.rxOpen[k], sc=statusClass(x), st=itemState(x);
    const name=x.name&&x.name!==x.url?x.name:'';
    const tests=(x.results||[]).length?`<span class="rx-tag ${x.tfail?'bad':'good'}" title="Tests">${x.tpass}/${x.tpass+x.tfail} tests</span>`
      :x.scoring?'<span class="rx-tag" title="Running tests"><span class="rx-spin"></span>tests</span>':'';
    const logs=(x.scriptLogs||[]).length?`<span class="rx-tag" title="Script console output">${x.scriptLogs.length} log${x.scriptLogs.length===1?'':'s'}</span>`:'';
    const tries=(x.attempts||1)>1?`<span class="rx-tag warn" title="Retried">×${x.attempts}</span>`:'';
    const schema=x.validation&&x.validation.ok===false?'<span class="rx-tag bad">schema</span>':'';
    return `<details class="rx-entry ${st}" data-rx-key="${esc(k)}"${open?' open':''}>
      <summary class="rx-head">
        <span class="rx-chev" aria-hidden="true"></span>
        <span class="rx-at">${esc(clock(x.at))}</span>
        <span class="rx-meth" style="color:${mcolor(x.method)}">${esc(x.method||'')}</span>
        <span class="rx-url" title="${esc(x.url)}">${name?`<b>${esc(name)}</b> `:''}<span>${esc(x.url||'')}</span></span>
        ${tests}${logs}${tries}${schema}
        <span class="rx-status ${sc}">${x.error?'ERR':esc(x.status||'—')}${x.statusText&&!x.error?' '+esc(x.statusText):''}</span>
        <span class="rx-time">${ms(x.time)}</span>
        <span class="rx-size">${bytes(x.size)}</span>
      </summary>
      <div class="rx-body">${open?body(t,x):''}</div>
    </details>`;
  }
  function sec(t,x,id,title,meta,content,defaultOpen){
    const k=keyOf(x)+'|'+id, state=t.rxSec[k], open=state===undefined?!!defaultOpen:state;
    return `<details class="rx-sec" data-rx-sec="${esc(id)}"${open?' open':''}><summary><span class="rx-chev" aria-hidden="true"></span>${esc(title)}${meta?`<span class="rx-meta">${meta}</span>`:''}</summary><div class="rx-sec-body">${content}</div></details>`;
  }
  function overview(x){
    const net=x.network||{}, addr=net.addresses||{}, tls=net.tls||null;
    const rows=[
      ['Request',x.name||'—'],
      ['URL',x.url],
      x.finalUrl&&x.finalUrl!==x.url?['Final URL',x.finalUrl]:null,
      ['Iteration / step',`${x.iteration||1} / ${x.seq||'—'}`],
      x.at?['Started',fullTime(x.at)]:null,
      ['Status',x.error?'Error':`${x.status||'—'} ${x.statusText||''}`.trim()],
      ['Duration',ms(x.time)],
      ['Response size',bytes(x.size)+(x.contentType?' · '+x.contentType:'')],
      (x.attempts||1)>1?['Attempts',String(x.attempts)]:null,
      addr.remote?['Remote address',`${addr.remote.address}:${addr.remote.port} (${addr.remote.family})`]:null,
      addr.local?['Local address',`${addr.local.address}:${addr.local.port}`]:null,
      tls?['TLS',`${tls.protocol||''} · ${(tls.cipher&&tls.cipher.name)||''}${tls.authorized===false?' · not verified':''}`]:null,
      net.connectionReused!==undefined?['Connection',net.connectionReused?'Reused (keep-alive)':'New connection']:null,
      x.executionId?['Execution ID',x.executionId]:null
    ].filter(Boolean);
    return `<div class="rx-overview">${rows.map(([k,v])=>`<div class="rx-ov-k">${esc(k)}</div><div class="rx-ov-v">${esc(v)}</div>`).join('')}</div>`;
  }
  function timeline(x){
    const hops=Array.isArray(x.timeline)?x.timeline:[];
    if(!hops.length) return '';
    const total=hops.reduce((a,h)=>a+(Number(h.totalMs)||0),0)||1;
    const phase=[['dnsMs','DNS lookup','dns'],['connectMs','Connect + TLS','con'],['ttfbMs','Waiting (TTFB)','ttfb'],['downloadMs','Download','dl']];
    return hops.map((h,i)=>{
      let left=0;
      const bars=phase.map(([k,label,cls])=>{ const v=Number(h[k])||0, w=Math.max(v/total*100,v?0.6:0);
        const bar=`<div class="rx-tl-row"><span class="rx-tl-l">${label}</span><span class="rx-tl-track"><i class="${cls}" style="left:${left.toFixed(2)}%;width:${w.toFixed(2)}%"></i></span><span class="rx-tl-v">${ms(v)}</span></div>`;
        left+=v/total*100; return bar; }).join('');
      return `${hops.length>1?`<div class="rx-tl-hop">Hop ${i+1} · ${esc(h.url||'')}</div>`:''}${bars}<div class="rx-tl-row total"><span class="rx-tl-l">Total</span><span></span><span class="rx-tl-v">${ms(h.totalMs)}${h.connectionReused?' · reused':''}</span></div>`;
    }).join('');
  }
  function body(t,x){
    const k=keyOf(x), full=!!(t.rxFull&&t.rxFull[k]);
    const sent=headerObj(x.sentHeaders&&Object.keys(x.sentHeaders).length?x.sentHeaders:x.reqHeaders);
    const resH=x.headers||{};
    const results=x.results||[], logs=x.scriptLogs||[];
    const cert=x.network&&x.network.tls&&x.network.tls.peerCertificate;
    const parts=[];
    parts.push(`<div class="rx-actions"><button type="button" class="mini rx-btn" data-rv-open="${esc(k)}">Open in tab</button>
      <button type="button" class="mini rx-btn" data-rx-copy="curl">Copy as cURL</button>
      <button type="button" class="mini rx-btn" data-rx-copy="response"${x.body?'':' disabled'}>Copy response</button>
      <button type="button" class="mini rx-btn" data-rx-copy="url">Copy URL</button></div>`);
    if(x.error) parts.push(`<div class="rx-error"><b>${esc(x.error)}</b>${x.hint?`<div>${esc(x.hint)}</div>`:''}</div>`);
    parts.push(overview(x));
    const tl=timeline(x);
    if(tl) parts.push(sec(t,x,'timing','Timing',ms(x.time),tl,true));
    if(Array.isArray(x.redirects)&&x.redirects.length) parts.push(sec(t,x,'redirects','Redirects',String(x.redirects.length),
      x.redirects.map(r=>`<div class="rx-redir"><span class="rx-status ${r.status>=400?'err':r.status>=300?'warn':'ok'}">${esc(r.status)}</span> ${esc(r.url)}</div>`).join(''),true));
    parts.push(sec(t,x,'reqh','Request Headers',Object.keys(sent).length+'',kvTable(sent,'No headers'),true));
    if(x.reqForm&&x.reqForm.length) parts.push(sec(t,x,'form','Request Body · form-data',x.reqForm.length+' fields',
      kvTable(Object.fromEntries(x.reqForm.map(f=>[f.k||'',f.type==='file'?'(file) '+(f.v||''):(f.v||'')])),'No fields'),true));
    else parts.push(sec(t,x,'reqb','Request Body',x.reqBody?bytes(String(x.reqBody).length):'',bodyBlock(x.reqBody,k+':req',{empty:'No request body',full}),!!x.reqBody));
    parts.push(sec(t,x,'resh','Response Headers',Object.keys(resH).length+'',kvTable(resH,x.error?'No response':'No headers'),true));
    if(x.responseNotPersisted&&!x.body) parts.push('<div class="rx-note">The response was not saved: “Persist responses for a session” was off for this run.</div>');
    const notes=[x.bodyTruncated?'The response was larger than the request’s preview limit; only the first part was downloaded.':'',
      x.storedBodyTruncated?'Only the first 200,000 characters of this response are kept in run history.':''].filter(Boolean)
      .map(n=>`<div class="rx-note">${esc(n)}</div>`).join('');
    parts.push(sec(t,x,'resb','Response Body',x.body?bytes(String(x.body).length):'',notes+bodyBlock(x.body,k+':res',{empty:x.error?'No response':'Empty body',full}),true));
    if(results.length||x.scoring) parts.push(sec(t,x,'tests','Tests',x.scoring?'running…':`${x.tpass} passed · ${x.tfail} failed`,
      x.scoring?'<div class="rx-empty"><span class="rx-spin"></span> Running test script…</div>'
        :results.map(r=>`<div class="rx-test ${r.ok?'pass':'fail'}"><span>${r.ok?'PASS':'FAIL'}</span><div><div>${esc(r.name||'Test')}</div>${r.ok?'':`<div class="rx-msg">${esc(r.msg||'Failed')}</div>`}</div></div>`).join(''),true));
    if(logs.length) parts.push(sec(t,x,'logs','Console',String(logs.length),
      `<div class="rx-logs">${logs.map(l=>`<div class="rx-log ${esc(l.level||'log')}"><span>${esc(l.level||'log')}</span><code>${l.phase==='pre-request'?'<i class="rx-phase">pre-request</i> ':''}${esc(l.text)}</code></div>`).join('')}</div>`,true));
    else if(x.logsDisabled&&(x.tests||x.preRequest)) parts.push('<div class="rx-note">Console output was not recorded: “Turn off logs during run” was on.</div>');
    if(x.validation) parts.push(sec(t,x,'schema','Schema validation',x.validation.ok===false?'failed':'passed',
      `<pre class="rx-pre json">${highlightJson(JSON.stringify(x.validation,null,2))}</pre>`,x.validation.ok===false));
    if(x.row&&Object.keys(x.row).length) parts.push(sec(t,x,'data','Iteration Data',Object.keys(x.row).length+' values',kvTable(x.row),false));
    if(cert) parts.push(sec(t,x,'cert','Certificate','',kvTable({
      'Subject':cert.subject&&cert.subject.commonName,'Issuer':cert.issuer&&[cert.issuer.commonName,cert.issuer.organization].filter(Boolean).join(' · '),
      'Valid from':cert.validFrom,'Valid to':cert.validTo,'Alternative names':cert.alternativeNames,'Serial':cert.serialNumber,'SHA-1 fingerprint':cert.fingerprint}),false));
    if(x.preRequest) parts.push(sec(t,x,'pre','Pre-request Script','',`<pre class="rx-pre">${esc(x.preRequest)}</pre>`,false));
    if(x.tests) parts.push(sec(t,x,'script','Test Script','',`<pre class="rx-pre">${esc(x.tests)}</pre>`,false));
    return parts.join('');
  }

  /* ------------------------------------------------ view state across re-renders */
  function restoreView(t){
    const root=document.querySelector(`.rx-console[data-rx-tab="${CSS.escape(String(t.id))}"]`); if(!root) return;
    const sc=scroller(root);
    if(sc&&t.rxScroll!==undefined&&Math.abs(sc.scrollTop-t.rxScroll)>1) sc.scrollTop=t.rxScroll;
    if(t.rxFocus){ const q=root.querySelector('.rx-q'); if(q&&document.activeElement!==q){ q.focus({preventScroll:true}); const n=q.value.length; try{ q.setSelectionRange(n,n); }catch(_){ } } }
  }
  // The Run Results pane (#specialPane) is emptied and refilled on every render, which resets its
  // scroll position; remember it and put it back so live polling / filtering never jumps to the top.
  function scroller(el){
    for(let e=el&&el.parentElement;e;e=e.parentElement){
      const oy=getComputedStyle(e).overflowY;
      if((oy==='auto'||oy==='scroll')&&e.scrollHeight>e.clientHeight+1) return e;
    }
    return null;
  }
  function rerender(t){ const a=A(); if(!a) return; const r=document.querySelector('.rx-console'), sc=r&&scroller(r); if(sc) t.rxScroll=sc.scrollTop; a.renderAll(); }
  function ctx(el){
    const root=el.closest&&el.closest('.rx-console'); if(!root) return null;
    const t=tabById(root.dataset.rxTab); if(!t) return null;
    const e=el.closest('.rx-entry'), k=e&&e.dataset.rxKey;
    const x=k&&(t.rvItems||[]).find(i=>keyOf(i)===k);
    return {root,t,entry:e,key:k,x};
  }
  document.addEventListener('toggle',ev=>{
    const d=ev.target; if(!(d instanceof HTMLDetailsElement)) return;
    const c=ctx(d); if(!c) return;
    if(d.classList.contains('rx-entry')){
      if(d.open){ c.t.rxOpen[c.key]=true; const b=d.querySelector(':scope > .rx-body'); if(b&&!b.firstChild&&c.x) b.innerHTML=body(c.t,c.x); }
      else delete c.t.rxOpen[c.key];
    } else if(d.classList.contains('rx-sec')&&c.key){
      c.t.rxSec[c.key+'|'+d.dataset.rxSec]=d.open;
    }
  },true);
  document.addEventListener('click',ev=>{
    const el=ev.target; if(!el.closest) return;
    const c=ctx(el); if(!c) return;
    const lvl=el.closest('[data-rx-level]');
    if(lvl){ c.t.rxLevel=lvl.dataset.rxLevel; c.t.rxLimit=PAGE; rerender(c.t); return; }
    if(el.closest('[data-rx-expand]')){
      filtered(c.t).slice(0,c.t.rxLimit||PAGE).forEach(x=>{ c.t.rxOpen[keyOf(x)]=true; }); rerender(c.t); return;
    }
    if(el.closest('[data-rx-collapse]')){ c.t.rxOpen={}; rerender(c.t); return; }
    if(el.closest('[data-rx-more]')){ c.t.rxLimit=(c.t.rxLimit||PAGE)+PAGE; rerender(c.t); return; }
    const full=el.closest('[data-rx-fullbody]');
    if(full&&c.x){ c.t.rxFull=c.t.rxFull||{}; c.t.rxFull[c.key]=true; const b=c.entry.querySelector(':scope > .rx-body'); if(b) b.innerHTML=body(c.t,c.x); return; }
    const cp=el.closest('[data-rx-copy]');
    if(cp&&c.x){ ev.preventDefault(); const what=cp.dataset.rxCopy;
      if(what==='curl') copy(curlOf(c.x),'cURL copied'); else if(what==='url') copy(c.x.url,'URL copied'); else copy(c.x.body,'Response copied'); }
  });
  document.addEventListener('input',ev=>{
    const q=ev.target; if(!q.classList||!q.classList.contains('rx-q')) return;
    const c=ctx(q); if(!c) return;
    c.t.rxQuery=q.value; c.t.rxLimit=PAGE; c.t.rxFocus=true;
    clearTimeout(q.__rxT); q.__rxT=setTimeout(()=>rerender(c.t),220);
  });
  document.addEventListener('focusin',ev=>{ if(ev.target.classList&&ev.target.classList.contains('rx-q')){ const c=ctx(ev.target); if(c) c.t.rxFocus=true; } });
  document.addEventListener('pointerdown',ev=>{
    const at=activeTab(); if(!at||at.kind!=='run-results') return;
    if(!(ev.target.closest&&ev.target.closest('.rx-q'))) at.rxFocus=false;
  },true);
  document.addEventListener('keydown',ev=>{
    if(ev.key==='Escape'&&ev.target.classList&&ev.target.classList.contains('rx-q')&&ev.target.value){
      ev.target.value=''; ev.target.dispatchEvent(new Event('input',{bubbles:true}));
    }
  });
  document.addEventListener('scroll',ev=>{
    const sc=ev.target; if(!(sc instanceof HTMLElement)||!sc.querySelector) return;
    const root=sc.querySelector('.rx-console'); if(!root) return;
    const t=tabById(root.dataset.rxTab); if(t) t.rxScroll=sc.scrollTop;
  },{capture:true,passive:true});

  /* ---------------------------------------------------------------- styles */
  function injectCss(){
    if(document.getElementById('rx-style')) return;
    const css=`
.rx-console{display:flex;flex-direction:column;min-width:0;font-size:12px;color:var(--fg)}
/* .rv-list is overflow:auto but never scrolls (#specialPane does); let the toolbar stick to the real scroller. */
.rv-list:has(> .rx-console){overflow:visible!important;padding-top:0}
.rx-toolbar{position:sticky;top:0;z-index:5;display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 10px;background:var(--bg2,var(--bg));border-bottom:1px solid var(--line)}
.rx-search{display:flex;align-items:center;gap:6px;flex:1 1 260px;max-width:440px;min-width:180px;height:30px;padding:0 8px;border:1px solid var(--line2,var(--line));border-radius:7px;background:var(--input,var(--bg))}
.rx-search svg{width:13px;height:13px;flex:none;fill:none;stroke:var(--fg3);stroke-width:2}
.rx-search input{flex:1;min-width:0;border:0;outline:0;background:transparent;color:var(--fg);font-size:12px}
.rx-seg{display:inline-flex;gap:4px}
.rx-seg button b{font-weight:600;opacity:.75;margin-left:2px}
.rx-grow{flex:1}
.rx-btn{white-space:nowrap}
.rx-btn[disabled]{opacity:.45;cursor:default}
.rx-pending{display:inline-flex;align-items:center;gap:6px;color:var(--fg3);font-size:11.5px}
.rx-banner{margin:8px 10px 0;padding:7px 10px;border-radius:7px;background:color-mix(in srgb,var(--warn,#d9a400) 12%,transparent);color:var(--fg2);font-size:11.5px}
.rx-list{padding:4px 0 16px}
.rx-iter{display:flex;gap:8px;align-items:baseline;padding:12px 12px 4px;color:var(--fg3);font:600 10.5px/1 var(--sans,inherit);letter-spacing:.06em;text-transform:uppercase}
.rx-iter span{font-weight:500;letter-spacing:0;text-transform:none}
.rx-none{padding:28px;text-align:center;color:var(--fg3)}
.rx-more{display:block;margin:10px auto;border:1px dashed var(--line2,var(--line));background:transparent;color:var(--fg2);border-radius:7px;padding:6px 14px;cursor:pointer}
.rx-entry{border-bottom:1px solid color-mix(in srgb,var(--line) 70%,transparent)}
.rx-entry > summary{list-style:none}
.rx-entry > summary::-webkit-details-marker,.rx-sec > summary::-webkit-details-marker{display:none}
.rx-head{display:flex;align-items:center;gap:9px;min-width:0;padding:7px 12px;cursor:pointer;user-select:none}
.rx-head:hover{background:var(--hover)}
.rx-entry[open] > .rx-head{background:color-mix(in srgb,var(--fg) 4%,transparent)}
.rx-entry.error > .rx-head{box-shadow:inset 3px 0 0 var(--err)}
.rx-entry.failed > .rx-head{box-shadow:inset 3px 0 0 color-mix(in srgb,var(--err) 65%,transparent)}
.rx-chev{flex:none;width:0;height:0;border-top:4px solid transparent;border-bottom:4px solid transparent;border-left:5.5px solid var(--fg3);transition:transform .12s}
details[open] > summary > .rx-chev{transform:rotate(90deg)}
.rx-at{flex:none;color:var(--fg3);font:11px/1 var(--mono,monospace);min-width:84px}
.rx-meth{flex:none;font:700 11px/1 var(--mono,monospace);min-width:44px}
.rx-url{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--mono,monospace);font-size:12px}
.rx-url b{font-family:var(--sans,inherit);font-weight:600;margin-right:4px}
.rx-url span{color:var(--fg2)}
.rx-tag{flex:none;display:inline-flex;align-items:center;gap:4px;font:600 10.5px/1 var(--sans,inherit);padding:3px 6px;border-radius:5px;color:var(--fg2);background:color-mix(in srgb,var(--fg) 8%,transparent)}
.rx-tag.good{color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,transparent)}
.rx-tag.bad{color:var(--err);background:color-mix(in srgb,var(--err) 12%,transparent)}
.rx-tag.warn{color:var(--warn,#d9a400);background:color-mix(in srgb,var(--warn,#d9a400) 14%,transparent)}
.rx-status{flex:none;font:600 11px/1 var(--mono,monospace);padding:3px 6px;border-radius:5px;white-space:nowrap}
.rx-status.ok{color:var(--ok);background:color-mix(in srgb,var(--ok) 11%,transparent)}
.rx-status.warn{color:var(--warn,#d9a400);background:color-mix(in srgb,var(--warn,#d9a400) 12%,transparent)}
.rx-status.err{color:var(--err);background:color-mix(in srgb,var(--err) 11%,transparent)}
.rx-time,.rx-size{flex:none;color:var(--fg3);font:11px/1 var(--mono,monospace);min-width:56px;text-align:right}
.rx-body{padding:8px 14px 14px 30px;background:color-mix(in srgb,var(--bg) 55%,transparent)}
.rx-actions{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
.rx-error{margin-bottom:10px;padding:8px 10px;border-radius:7px;border:1px solid color-mix(in srgb,var(--err) 40%,transparent);background:color-mix(in srgb,var(--err) 9%,transparent);color:var(--err)}
.rx-error div{color:var(--fg2);margin-top:3px}
.rx-overview{display:grid;grid-template-columns:max-content 1fr;gap:4px 16px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;margin-bottom:8px}
.rx-ov-k{color:var(--fg3)}
.rx-ov-v{min-width:0;overflow-wrap:anywhere;font-family:var(--mono,monospace);font-size:11.5px}
.rx-sec{margin-top:6px;border:1px solid var(--line);border-radius:8px;overflow:hidden}
.rx-sec > summary{display:flex;align-items:center;gap:8px;padding:6px 10px;cursor:pointer;font-weight:600;color:var(--fg2);user-select:none;list-style:none}
.rx-sec > summary:hover{color:var(--fg);background:var(--hover)}
.rx-meta{margin-left:auto;font-weight:500;color:var(--fg3);font-size:11px}
.rx-sec-body{padding:6px 10px 10px;border-top:1px solid color-mix(in srgb,var(--line) 70%,transparent)}
.rx-kv{width:100%;border-collapse:collapse;font-size:11.5px;table-layout:fixed}
.rx-kv th{width:32%;text-align:left;font-weight:600;color:var(--fg2);padding:3px 10px 3px 0;vertical-align:top;overflow-wrap:anywhere}
.rx-kv td{padding:3px 0;font-family:var(--mono,monospace);color:var(--fg);overflow-wrap:anywhere}
.rx-kv tr+tr th,.rx-kv tr+tr td{border-top:1px solid color-mix(in srgb,var(--line) 55%,transparent)}
.rx-pre{margin:0;max-height:420px;overflow:auto;padding:8px 10px;border-radius:6px;background:var(--bg);border:1px solid color-mix(in srgb,var(--line) 70%,transparent);font:11.5px/1.5 var(--mono,monospace);white-space:pre-wrap;overflow-wrap:anywhere;color:var(--fg)}
.rx-k{color:var(--accent)}.rx-s{color:var(--ok)}.rx-n{color:var(--warn,#d9a400)}.rx-l{color:var(--post,var(--accent))}
.rx-note{margin:4px 0 6px;color:var(--fg3);font-size:11px}
.rx-link{border:0;background:transparent;color:var(--accent);cursor:pointer;padding:0;font-size:11px}
.rx-empty{color:var(--fg3);font-style:italic;display:flex;align-items:center;gap:6px}
.rx-test{display:flex;gap:8px;align-items:flex-start;padding:3px 0}
.rx-test > span{flex:none;font:700 9.5px/1 var(--mono,monospace);padding:3px 5px;border-radius:4px}
.rx-test.pass > span{color:var(--ok);background:color-mix(in srgb,var(--ok) 13%,transparent)}
.rx-test.fail > span{color:var(--err);background:color-mix(in srgb,var(--err) 13%,transparent)}
.rx-msg{color:var(--err);font-family:var(--mono,monospace);font-size:11px;margin-top:2px}
.rx-logs{display:grid;gap:2px}
.rx-log{display:flex;gap:8px;align-items:baseline}
.rx-log > span{flex:none;min-width:38px;font:700 9.5px/1 var(--mono,monospace);text-transform:uppercase;color:var(--fg3)}
.rx-log code{font:11.5px/1.45 var(--mono,monospace);white-space:pre-wrap;overflow-wrap:anywhere;color:var(--fg)}
.rx-log.warn > span,.rx-log.warn code{color:var(--warn,#d9a400)}
.rx-log.error > span,.rx-log.error code{color:var(--err)}
.rx-log.info > span{color:var(--accent)}
.rx-phase{font-style:normal;color:var(--fg3);font-size:10.5px}
.rx-redir{padding:2px 0;font-family:var(--mono,monospace);overflow-wrap:anywhere}
.rx-tl-hop{margin:6px 0 2px;color:var(--fg3);font-size:11px;overflow-wrap:anywhere}
.rx-tl-row{display:grid;grid-template-columns:120px 1fr 90px;align-items:center;gap:10px;padding:2px 0}
.rx-tl-row.total{border-top:1px solid color-mix(in srgb,var(--line) 60%,transparent);margin-top:3px;padding-top:4px;font-weight:600}
.rx-tl-l{color:var(--fg2)}
.rx-tl-v{text-align:right;font-family:var(--mono,monospace);color:var(--fg2)}
.rx-tl-track{position:relative;height:8px;border-radius:4px;background:color-mix(in srgb,var(--fg) 6%,transparent)}
.rx-tl-track i{position:absolute;top:0;bottom:0;border-radius:4px}
.rx-tl-track i.dns{background:#8b7cf6}.rx-tl-track i.con{background:#f59e0b}.rx-tl-track i.ttfb{background:#22c55e}.rx-tl-track i.dl{background:#38bdf8}
.rx-spin{display:inline-block;width:10px;height:10px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--fg) 25%,transparent);border-top-color:var(--accent);animation:rxSpin .7s linear infinite}
@keyframes rxSpin{to{transform:rotate(360deg)}}
@media (max-width:900px){.rx-at,.rx-size{display:none}}
`;
    const el=document.createElement('style'); el.id='rx-style'; el.textContent=css; document.head.appendChild(el);
  }

  window.AEWRunnerConsole={version:'v12-runner-console',score,render,curlOf,_queue:queue};
})();
