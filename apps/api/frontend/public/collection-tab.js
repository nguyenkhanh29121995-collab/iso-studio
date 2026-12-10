/* AEW Collection tab (V12) — Postman's collection page.
 *
 * Clicking a collection in the sidebar opens a tab (kind "collection") with
 *   Overview · Authorization · Scripts · Variables · Runs
 * and, on Overview, a side column with request/folder/run counts, owner, Pinned Environments,
 * Recent changes (recorded by the server on every save), Monitors and Mocks.
 *
 * Everything on it is live, not decorative:
 *  • Authorization — requests set to "Inherit auth from parent" send the collection's auth
 *    (Send + Runner).
 *  • Scripts — the collection's pre-request / post-response scripts run before each request's own
 *    (Send: runtime hook; Runner: merged into each request's scripts).
 *  • Variables — collection (and global) variables fill {{placeholders}} the environment does not
 *    define (Postman precedence: environment > collection > global) on Send and in the Runner.
 *  • Pinned environments — the collection's default environment is selected when you open one of
 *    its requests.
 * Description, auth, scripts and pinned environments are saved with the collection
 * (collections.meta); variables use the existing collection-variable store (/api/variables).
 */
(function(){
  'use strict';
  if(window.AEWCollectionTab) return;

  const APP_TZ='Asia/Ho_Chi_Minh';
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mcolor=m=>`var(--${String(m||'get').toLowerCase()},var(--fg2))`;
  const A=()=>window.__AEW&&window.__AEW.state?window.__AEW:null;
  const activeTab=()=>{ const a=A(); return a&&(a.state.tabs||[]).find(t=>String(t.id)===String(a.state.active)); };
  const colById=id=>{ const a=A(); return a&&(a.state.collections||[]).find(c=>String(c.id)===String(id)); };
  const isFolder=it=>!!it&&(!!it.folder||(!!it.req&&!it.req.method&&!it.req.url)||(Array.isArray(it.items)&&!it.req));
  function walk(items,fn,depth,path){ (items||[]).forEach(it=>{ fn(it,depth||0,path||[]); if(isFolder(it)) walk(it.items,fn,(depth||0)+1,(path||[]).concat(it.name||'')); }); }
  function requestsOf(c){ const out=[]; walk(c&&c.items,it=>{ if(!isFolder(it)) out.push(it); }); return out; }
  function foldersOf(c){ const out=[]; walk(c&&c.items,it=>{ if(isFolder(it)) out.push(it); }); return out; }
  function collectionOfItem(id){
    const a=A(); if(!a||!id) return null;
    for(const c of a.state.collections||[]){ let hit=false; walk(c.items,it=>{ if(String(it.id)===String(id)) hit=true; }); if(hit) return c; }
    return null;
  }
  function itemById(id){ const a=A(); let hit=null; (a&&a.state.collections||[]).forEach(c=>walk(c.items,it=>{ if(String(it.id)===String(id)) hit=it; })); return hit; }
  const save=(ms)=>{ const a=A(); if(a&&typeof a.queueSave==='function') a.queueSave(ms==null?400:ms); };
  function toast(msg,bad){
    const el=document.getElementById('toast'); if(!el) return;
    el.textContent=msg; el.style.borderLeftColor=bad?'var(--err)':'var(--ok)'; el.classList.add('show');
    clearTimeout(window.__ctToast); window.__ctToast=setTimeout(()=>el.classList.remove('show'),2200);
  }
  async function getJSON(url,opts){
    const r=await fetch(url,Object.assign({credentials:'same-origin'},opts||{}));
    let d={}; try{ d=await r.json(); }catch(_){ }
    if(!r.ok||d.ok===false) throw new Error(d.error||('HTTP '+r.status));
    return d;
  }
  function fmtDate(iso,opts){ try{ return new Intl.DateTimeFormat('en-US',Object.assign({timeZone:APP_TZ},opts)).format(new Date(iso)); }catch(_){ return String(iso||''); } }
  const dayKey=iso=>fmtDate(iso,{year:'numeric',month:'2-digit',day:'2-digit'});

  /* ------------------------------------------------------------ variables cache */
  const VARS=new Map();       // cid -> {global:{k:v}, collection:{k:v}, rows:[…], at}
  const VARS_INFLIGHT=new Map();
  const VARS_RENDER_PENDING=new Set(); // one UI refresh per collection load, not one per varsFor() call
  const VARS_TTL=60000;       // avoid re-fetching on every render; explicit saves invalidate immediately
  async function loadVars(cid,force){
    if(!cid) return null;
    const hit=VARS.get(cid), now=Date.now();
    if(hit&&!force&&now-(hit.at||0)<VARS_TTL) return hit;
    // renderAll()/envMap() can ask for the same scope several times in one frame.
    // Share one request instead of starting duplicate GET /api/variables calls.
    if(VARS_INFLIGHT.has(cid)) return VARS_INFLIGHT.get(cid);
    const req=(async()=>{
      try{
        const d=await getJSON('/api/variables?collection='+encodeURIComponent(cid));
        const pick=list=>{ const o={}; (list||[]).forEach(v=>{ if(v&&v.name&&v.enabled!==0&&v.enabled!==false) o[v.name]=String(v.value??''); }); return o; };
        const v={global:pick(d.global),collection:pick(d.collection),rows:(d.collection||[]).map(x=>({name:x.name,value:String(x.value??''),initial:x.initial_value==null?String(x.value??''):String(x.initial_value),enabled:x.enabled!==0&&x.enabled!==false,secret:!!x.secret})),at:Date.now()};
        VARS.set(cid,v); return v;
      }catch(_){ return hit||null; }
      finally{ VARS_INFLIGHT.delete(cid); }
    })();
    VARS_INFLIGHT.set(cid,req);
    return req;
  }
  function envMapNow(){
    const a=A(); if(!a) return {};
    const list=(a.state.envs&&a.state.envs[a.state.env])||[], o={};
    (Array.isArray(list)?list:[]).forEach(v=>{ if(v&&v.k&&v.on!==false) o[v.k]=String(v.v??''); });
    return o;
  }
  // Global + collection variables for the tab's collection (the runtime's envMap() layers the environment on top).
  function varsFor(t){
    const c=t&&t.savedId?collectionOfItem(t.savedId):(t&&t.kind==='collection'?colById(t.collectionId):null);
    if(!c){
      // V105: a request that is not saved in a collection still sees the global variables (as in Postman)
      const cur=GLOBAL_ONLY;
      if(cur&&Date.now()-cur.at<VARS_TTL) return Object.assign({},cur.global);
      if(!VARS_RENDER_PENDING.has('__global')){
        VARS_RENDER_PENDING.add('__global');
        loadGlobalOnly().then(v=>{
          // re-render only when the globals really changed, and only for a request tab — a Flow, a collection
          // or any other view is not rebuilt under the user's fingers (it lost the field being typed in)
          const changed=JSON.stringify((cur&&cur.global)||{})!==JSON.stringify((v&&v.global)||{});
          const a=A(), at=a&&typeof a.T==='function'?a.T():null;
          if(changed&&at&&at.req&&!at.kind&&typeof a.renderAll==='function')
            (typeof requestAnimationFrame==='function'?requestAnimationFrame:setTimeout)(()=>a.renderAll());
        }).catch(()=>{}).finally(()=>VARS_RENDER_PENDING.delete('__global'));
      }
      return cur?Object.assign({},cur.global):{};                       // the last known values while it reloads
    }
    const v=VARS.get(c.id);
    if(!v){
      // envMap()/resolved-url rendering can call varsFor() many times in one render pass.
      // The network request is deduplicated by VARS_INFLIGHT, but attaching a .then(renderAll)
      // for every caller would still cause a render storm when that single request resolves.
      if(!VARS_RENDER_PENDING.has(c.id)){
        VARS_RENDER_PENDING.add(c.id);
        loadVars(c.id).then(x=>{
          if(!x) return;
          const refresh=()=>{
            const a=A();
            if(a&&typeof a.renderAll==='function') a.renderAll();
          };
          if(typeof requestAnimationFrame==='function') requestAnimationFrame(refresh);
          else setTimeout(refresh,0);
        }).catch(()=>{}).finally(()=>VARS_RENDER_PENDING.delete(c.id));
      }
      return {};
    }
    return Object.assign({},v.global,v.collection);
  }
  /* V101: the scopes on their own, for scripts: pm.collectionVariables reads the collection, pm.globals the
     globals — not the environment (which is what they used to get). Loaded first if not cached yet. */
  function collectionFor(t){ return t&&t.savedId?collectionOfItem(t.savedId):(t&&t.kind==='collection'?colById(t.collectionId):null); }
  async function scopes(t){
    const c=collectionFor(t);
    const v=c?await loadVars(c.id):await loadGlobalOnly();
    return {collectionId:c?c.id:null, collection:Object.assign({},(c&&v&&v.collection)||{}), global:Object.assign({},(v&&v.global)||{})};
  }
  let GLOBAL_ONLY=null;
  /* V105: what is cached right now, by scope (no network) — for labels in the {{ list and Quick Look */
  function scopesNow(t){
    const c=collectionFor(t), v=c?VARS.get(c.id):GLOBAL_ONLY;
    return {collectionId:c?c.id:null, loaded:!!v, collection:Object.assign({},(c&&v&&v.collection)||{}), global:Object.assign({},(v&&v.global)||{})};
  }
  async function loadGlobalOnly(){
    if(GLOBAL_ONLY&&Date.now()-GLOBAL_ONLY.at<VARS_TTL) return GLOBAL_ONLY;
    try{ const d=await getJSON('/api/variables'); const o={}; (d.global||[]).forEach(x=>{ if(x&&x.name&&x.enabled!==0&&x.enabled!==false) o[x.name]=String(x.value??''); });
      GLOBAL_ONLY={global:o,collection:{},at:Date.now()}; }catch(_){ GLOBAL_ONLY=GLOBAL_ONLY||{global:{},collection:{},at:0}; }
    return GLOBAL_ONLY;
  }
  /* V101: what a script did with pm.collectionVariables / pm.globals is KEPT, as in Postman: the cache
     changes at once (so the next {{name}} sees it) and the server stores only those names. null = unset. */
  function applyChanges(map,changes){ Object.keys(changes||{}).forEach(k=>{ if(changes[k]===null) delete map[k]; else map[k]=String(changes[k]); }); }
  async function applyScriptVars(t,changes){
    changes=changes||{};
    const col=changes.collection||{}, glob=changes.global||{};
    const c=collectionFor(t), jobs=[];
    if(c&&Object.keys(col).length){
      const v=VARS.get(c.id)||{global:{},collection:{},rows:[],at:Date.now()};
      applyChanges(v.collection,col);
      Object.keys(col).forEach(k=>{
        const i=v.rows.findIndex(r=>r.name===k);
        if(col[k]===null){ if(i>=0) v.rows.splice(i,1); }
        else if(i>=0){ v.rows[i].value=String(col[k]); v.rows[i].enabled=true; }
        else v.rows.push({name:k,value:String(col[k]),enabled:true,secret:false});
      });
      VARS.set(c.id,v);
      const set={}, unset=[]; Object.keys(col).forEach(k=>col[k]===null?unset.push(k):(set[k]=col[k]));
      jobs.push(getJSON('/api/variables/patch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'collection',collectionId:c.id,set,unset})}));
    }
    if(Object.keys(glob).length){
      VARS.forEach(v=>applyChanges(v.global,glob));
      if(GLOBAL_ONLY) applyChanges(GLOBAL_ONLY.global,glob);
      const set={}, unset=[]; Object.keys(glob).forEach(k=>glob[k]===null?unset.push(k):(set[k]=glob[k]));
      jobs.push(getJSON('/api/variables/patch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'global',set,unset})}));
    }
    if(!jobs.length) return {saved:false};
    try{
      await Promise.all(jobs);
      // an open Collection › Variables tab shows the new values (unless the user is editing it)
      (A()&&A().state.tabs||[]).forEach(x=>{ if(c&&x.kind==='collection'&&x.collectionId===c.id&&!x.ctVarsDirty){ x.ctVarsDraft=null; } });
      const at=activeTab(); if(c&&at&&at.kind==='collection'&&at.collectionId===c.id&&at.ctab==='variables'&&!at.ctVarsDirty) loadVariablesTab(at,c);
      return {saved:true,collectionId:c?c.id:null};
    }
    catch(err){ toast('Could not keep script variables: '+(err&&err.message||err),true); return {saved:false,error:String(err&&err.message||err)}; }
  }
  function scopeFor(c){ const v=c&&VARS.get(c.id); return Object.assign({},v?v.global:{},v?v.collection:{},envMapNow()); }
  const VAR=/\{\{\s*([\w.\-]+)\s*\}\}/g;
  const fill=(s,vars)=>typeof s!=='string'?s:(window.AEWDynamicVars&&window.AEWDynamicVars.substitute?window.AEWDynamicVars.substitute(s,vars):s.replace(VAR,(m,k)=>Object.prototype.hasOwnProperty.call(vars,k)?vars[k]:m));   // V102: the shared substitution

  /* ------------------------------------------------------------ auth / scripts */
  function authHeaders(auth,vars){
    const a=auth||{}, h={}, q=[];
    if((a.type==='bearer'||a.type==='oauth2')&&a.token) h.Authorization='Bearer '+fill(a.token,vars);
    else if(a.type==='basic'&&(a.user||a.pass)) h.Authorization='Basic '+btoa(unescape(encodeURIComponent(fill(a.user||'',vars)+':'+fill(a.pass||'',vars))));
    else if(a.type==='apikey'&&a.key){ if(a.addTo==='query') q.push([fill(a.key,vars),fill(a.val||'',vars)]); else h[fill(a.key,vars)]=fill(a.val||'',vars); }
    return {headers:h,query:q};
  }
  function addQuery(url,pairs){
    if(!pairs.length) return url;
    return url+(url.includes('?')?'&':'?')+pairs.map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');
  }
  function combine(colCode,own){
    const c=String(colCode||'').trim(), o=String(own||'').trim();
    if(!c) return own||'';
    return '/* collection script */\n{\n'+c+'\n}\n'+(o?'/* request script */\n{\n'+o+'\n}\n':'');
  }
  function script(t,kind,own){
    const c=t&&t.savedId?collectionOfItem(t.savedId):null;
    if(!c) return own||'';
    return combine(kind==='pre'?c.preRequest:c.tests,own);
  }
  function authLabel(type){ return {none:'No Auth',bearer:'Bearer Token',basic:'Basic Auth',apikey:'API Key',oauth2:'OAuth 2.0'}[type]||'No Auth'; }
  function inheritHint(t){
    const c=t&&t.savedId?collectionOfItem(t.savedId):null;
    if(!c) return '<div class="ct-inherit"><div class="ct-inherit-h">Nothing to inherit</div><div class="hint">Save this request into a collection to use the collection\'s authorization. Until then it is sent without authorization.</div></div>';
    const a=c.auth||{type:'none'}, type=a.type||'none';
    const mask=v=>{ v=String(v||''); return !v?'<i class="ct-muted">empty</i>':/^\{\{.+\}\}$/.test(v.trim())?`<code>${esc(v)}</code>`:`<code>${esc(v.slice(0,3))}••••••</code>`; };
    let rows='';
    if(type==='bearer') rows=`<div class="ct-inherit-row"><span>Header</span><code>Authorization: Bearer …</code></div><div class="ct-inherit-row"><span>Token</span>${mask(a.token)}</div>`;
    else if(type==='basic') rows=`<div class="ct-inherit-row"><span>Header</span><code>Authorization: Basic …</code></div><div class="ct-inherit-row"><span>Username</span><code>${esc(a.user||'')}</code></div><div class="ct-inherit-row"><span>Password</span>${mask(a.pass)}</div>`;
    else if(type==='apikey') rows=`<div class="ct-inherit-row"><span>${a.addTo==='query'?'Query param':'Header'}</span><code>${esc(a.key||'')}</code></div><div class="ct-inherit-row"><span>Value</span>${mask(a.val)}</div>`;
    else rows='<div class="hint">The collection uses <b>No Auth</b>, so this request is sent without authorization.</div>';
    return `<div class="ct-inherit"><div class="ct-inherit-h">This request is using <b>${esc(authLabel(type))}</b> from collection <a href="#" data-ct-open="${esc(c.id)}" data-ct-goto="auth">${esc(c.name)}</a></div>
      ${rows}<div class="ct-inherit-foot"><a href="#" data-ct-open="${esc(c.id)}" data-ct-goto="auth">Edit collection authorization &rarr;</a></div></div>`;
  }
  // The request's Authorization panel is rendered by the workspace; make sure it shows our styles.
  (function inheritCss(){ const css=`.ct-inherit{margin-top:12px;border:1px solid var(--line);border-radius:9px;padding:12px 14px;max-width:560px;display:flex;flex-direction:column;gap:8px;font-size:12.5px}
.ct-inherit-h{color:var(--fg)}.ct-inherit-h a,.ct-inherit-foot a{color:var(--accent);text-decoration:none}.ct-inherit-h a:hover,.ct-inherit-foot a:hover{text-decoration:underline}
.ct-inherit-row{display:grid;grid-template-columns:110px 1fr;gap:10px;align-items:center}.ct-inherit-row span{color:var(--fg3)}
.ct-inherit-row code{font:12px var(--mono,monospace);background:color-mix(in srgb,var(--fg) 6%,transparent);padding:2px 6px;border-radius:4px;justify-self:start}
.ct-inherit-foot{font-size:12px}`; const add=()=>{ if(document.getElementById('ct-inherit-style')) return; const el=document.createElement('style'); el.id='ct-inherit-style'; el.textContent=css; document.head.appendChild(el); }; if(document.head) add(); else document.addEventListener('DOMContentLoaded',add); })();

  /* ------------------------------------------------- Send + Runner integration */
  function installAjax(){
    if(!window.jQuery||!jQuery.ajaxPrefilter) return false;
    jQuery.ajaxPrefilter(function(opts){
      const url=String(opts.url||''), method=String(opts.type||opts.method||'').toUpperCase();
      if(method!=='POST'||typeof opts.data!=='string') return;
      if(/^\/api\/send(\/start)?(\?|$)/.test(url)) return patchSend(opts);
      if(/^\/api\/run(\?|$)/.test(url)) return patchRun(opts);
    });
    return true;
  }
  if(!installAjax()){ let n=0; const iv=setInterval(()=>{ if(installAjax()||++n>400) clearInterval(iv); },50); }
  function patchSend(opts){
    let d; try{ d=JSON.parse(opts.data); }catch(_){ return; }
    if(!d||!d.requestId) return;
    const c=collectionOfItem(d.requestId), item=itemById(d.requestId);
    if(!c) return;
    const vars=scopeFor(c);
    // The open tab's (possibly unsaved) auth type wins over the stored request.
    const t=activeTab();
    const type=t&&String(t.savedId)===String(d.requestId)&&t.req&&t.req.auth?t.req.auth.type
      :(item&&item.req&&item.req.auth?item.req.auth.type:'none');
    if(type==='inherit'){
      const ah=authHeaders(c.auth,vars);
      d.headers=Object.assign({},ah.headers,d.headers||{});
      d.url=addQuery(d.url||'',ah.query);
    }
    d.url=fill(d.url,vars);
    if(d.headers){ const h={}; Object.entries(d.headers).forEach(([k,v])=>{ h[fill(k,vars)]=fill(v,vars); }); d.headers=h; }
    if(typeof d.raw==='string') d.raw=fill(d.raw,vars);
    if(Array.isArray(d.form)) d.form=d.form.map(f=>f&&!f.fileData?Object.assign({},f,{k:fill(f.k,vars),v:fill(f.v,vars)}):f);
    opts.data=JSON.stringify(d);
  }
  function patchRun(opts){
    let d; try{ d=JSON.parse(opts.data); }catch(_){ return; }
    if(!d||!d.collectionId||d.mode==='performance'||d.source) return;
    const c=colById(d.collectionId); if(!c) return;
    const v=VARS.get(c.id);
    // Lowest-precedence scope in the runner: environment and data rows still win.
    d.collectionVariables=Object.assign({},v?v.global:{},v?v.collection:{});
    // envMap() now includes collection/global variables; send the environment on its own so the
    // runner keeps the scopes apart ("Keep variable values" only writes real environment changes).
    if(!d.environmentName||d.environmentName===(A()&&A().state.env)) d.env=envMapNow();
    const vars=Object.assign({},d.collectionVariables,d.env||{});
    (d.requests||[]).forEach(r=>{
      const it=itemById(r.requestId);
      if(it&&it.req&&it.req.auth&&it.req.auth.type==='inherit'){
        const ah=authHeaders(c.auth,vars);
        r.headers=Object.assign({},ah.headers,r.headers||{});
        r.url=addQuery(r.url||'',ah.query);
      }
      r.preRequest=combine(c.preRequest,r.preRequest);
      r.tests=combine(c.tests,r.tests);
    });
    opts.data=JSON.stringify(d);
  }

  /* --------------------------------------------------------------- opening */
  function openTab(cid,section){
    const a=A(), c=colById(cid); if(!a||!c) return;
    let t=(a.state.tabs||[]).find(x=>x.kind==='collection'&&String(x.collectionId)===String(cid));
    if(!t){
      if(typeof a.newSpecialTab!=='function'){ toast('Reload the app to open collection pages',true); return; }
      t=a.newSpecialTab('collection',section?{collectionId:cid,ctab:section}:{collectionId:cid});
      a.state.tabs.push(t);
    } else if(section) t.ctab=section;
    a.state.active=t.id; loadVars(c.id); a.renderAll(); save(300);
  }
  // Sidebar: a single click only expands / collapses the collection (as everywhere else in the tree);
  // a DOUBLE click opens its page. Double-click used to rename inline — rename stays available from the
  // right-click menu and with F2 on the collection page.
  // The first click re-renders the tree (expand/collapse), so the browser's own dblclick never fires on
  // the replaced row — detect the double click ourselves: a second click on the same collection within
  // 450 ms opens its page and leaves the collection expanded.
  const COLROW='#sideBody [data-col]:not([data-open]):not([data-folder])';
  // Matched by time and pointer position, not by element: expanding can re-render (and shift) the tree
  // under the pointer, so the second click may land on a different row.
  let lastColClick={cid:null,at:0,x:0,y:0};
  document.addEventListener('click',e=>{
    if(e.button!==0||!e.target.closest) return;
    // The chevron only expands / collapses: clicking it twice quickly is two toggles, never a "double
    // click" that opens the collection page.
    const now=Date.now();
    const caretRow=e.target.closest('#sideBody .caret')&&e.target.closest(COLROW);
    if(caretRow){ lastColClick={cid:null,at:0,x:0,y:0,caret:caretRow.getAttribute('data-col'),cx:e.clientX,cy:e.clientY,cat:now}; return; }
    // a second quick click at the same spot as a chevron click is meant for that chevron, even if the
    // tree moved under the pointer: toggle that collection again instead of opening what is under it
    if(lastColClick.caret&&now-lastColClick.cat<450&&Math.abs(e.clientX-lastColClick.cx)<8&&Math.abs(e.clientY-lastColClick.cy)<8){
      const cv=document.querySelector(`#sideBody [data-col="${CSS.escape(lastColClick.caret)}"]:not([data-open]):not([data-folder]) .caret`);
      lastColClick={cid:null,at:0,x:0,y:0};
      if(cv){ e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); cv.click(); return; }
    }
    if(lastColClick.cid&&now-lastColClick.at<450&&Math.abs(e.clientX-lastColClick.x)<8&&Math.abs(e.clientY-lastColClick.y)<8&&e.target.closest('#sideBody')){
      const cid=lastColClick.cid, c=colById(cid);
      lastColClick={cid:null,at:0,x:0,y:0};
      if(c){
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        c.open=true;
        openTab(cid);
        return;
      }
    }
    const row=e.target.closest(COLROW);
    if(!row||e.target.closest('button,input,.inline-name')){ lastColClick={cid:null,at:0,x:0,y:0}; return; }
    lastColClick={cid:row.getAttribute('data-col'),at:now,x:e.clientX,y:e.clientY};
    // Clicking the row opens (expands) a collection but never closes it — collapsing is done with the
    // chevron on the left, like Postman.
    const c=colById(row.getAttribute('data-col'));
    if(c&&c.open&&!e.target.closest('.caret')){ e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); }
  },true);
  // the native dblclick (when it does fire) must not start the old inline rename
  document.addEventListener('dblclick',e=>{
    const row=e.target.closest&&e.target.closest(COLROW);
    if(!row||e.target.closest('button,input,.inline-name')) return;
    if(e.target.closest('.caret')){ e.stopPropagation(); e.stopImmediatePropagation(); return; }   // no rename, no page
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    getSelection&&getSelection().removeAllRanges();
  },true);
  // Right-click menu of a collection: "Overview" (and the other sections) on top.
  const MENU_SECTIONS=[['overview','Overview'],['docs','Documentation'],['runs','Runs'],['changelog','Changelog']];
  new MutationObserver(()=>{
    document.querySelectorAll('.menu').forEach(m=>{
      if(m.dataset.ctSections) return;
      const anchor=m.querySelector('[data-node-action="rename-col"][data-col-id]'); if(!anchor) return;
      m.dataset.ctSections='1';
      const cid=anchor.getAttribute('data-col-id');
      const html=MENU_SECTIONS.map(([k,l])=>`<button type="button" data-ct-menu-open="${esc(cid)}" data-ct-menu-sec="${k}">${k==='overview'?'<b>'+l+'</b>':l}</button>`).join('')+'<hr>';
      m.insertAdjacentHTML('afterbegin',html);
    });
  }).observe(document.body||document.documentElement,{childList:true});
  document.addEventListener('click',e=>{
    const b=e.target.closest&&e.target.closest('[data-ct-menu-open]'); if(!b) return;
    e.preventDefault();
    const cid=b.getAttribute('data-ct-menu-open'), sec=b.getAttribute('data-ct-menu-sec')||'overview';
    document.querySelectorAll('.menu').forEach(m=>m.remove());
    openTab(cid,sec);
  },true);
  document.addEventListener('click',e=>{
    const link=e.target.closest&&e.target.closest('[data-ct-open]');
    if(!link) return;
    e.preventDefault(); openTab(link.getAttribute('data-ct-open'),link.getAttribute('data-ct-goto')||null);
  });
  // Default pinned environment: opening a request of the collection selects it.
  document.addEventListener('click',e=>{
    const row=e.target.closest&&e.target.closest('[data-open]'); if(!row) return;
    const c=collectionOfItem(row.getAttribute('data-open')); if(!c) return;
    loadVars(c.id);
    const a=A(), env=c.defaultEnv;
    if(a&&env&&a.state.envs&&a.state.envs[env]&&a.state.env!==env){
      setTimeout(()=>{ switchEnv(env); toast(`Environment “${env}” selected (default for ${c.name})`); },0);
    }
  },true);
  function switchEnv(name){
    const a=A(); if(!a||!a.state.envs||!a.state.envs[name]) return;
    a.state.env=name;
    // Keep the header's environment picker in step without firing its change handler (its option
    // list may predate environments created since the last refresh).
    const sel=document.getElementById('envSel');
    if(sel&&sel.tagName==='SELECT'){
      if(![...sel.options].some(o=>o.value===name)){ const o=document.createElement('option'); o.value=name; o.textContent=name; sel.appendChild(o); }
      sel.value=name;
      sel.dispatchEvent(new Event('change',{bubbles:true}));     // the picker's own handler refreshes its label
    }
    if(a.state.env!==name) a.state.env=name;
    a.renderAll(); save(0);
  }

  /* -------------------------------------------------------------- tab title */
  function title(t){ const c=colById(t.collectionId); return {icon:'&#128450;',label:c?c.name:'Collection'}; }

  /* ------------------------------------------------------------------ render */
  const OV=new Map();         // cid -> overview payload
  const OVRUNS=new Map();     // cid -> recent runs for the overview
  const RUNS=new Map();       // cid -> runs
  // Remember where you were on each collection page (section, runs view, script, filters) — the
  // workspace only persists a tab's kind and collection id, so F5 used to land on Overview.
  const VIEW_KEYS=['ctab','runsView','ctScript','clFilter','docLang','ctFilter','ctDocFilter','vrQ'];
  const viewKey=cid=>'aew.collectionView.'+cid;
  // Belt and braces for tabs saved by older builds without their collection id.
  const TAB_MAP='aew.collectionTabIds';
  function tabMap(){ try{ return JSON.parse(localStorage.getItem(TAB_MAP)||'{}')||{}; }catch(_){ return {}; } }
  function rememberTab(t){ if(!t.collectionId) return; const m=tabMap(); if(m[t.id]!==t.collectionId){ m[t.id]=t.collectionId; const ks=Object.keys(m); if(ks.length>200) delete m[ks[0]]; try{ localStorage.setItem(TAB_MAP,JSON.stringify(m)); }catch(_){ } } }
  function restoreView(t){
    if(!t.collectionId){ const cid=tabMap()[t.id]; if(cid) t.collectionId=cid; }
    rememberTab(t);
    if(t.__viewRestored) return; t.__viewRestored=true;
    try{ const v=JSON.parse(localStorage.getItem(viewKey(t.collectionId))||'null'); if(v) VIEW_KEYS.forEach(k=>{ if(v[k]!=null&&t[k]==null) t[k]=v[k]; }); }catch(_){ }
  }
  function rememberView(t){
    try{ const v={}; VIEW_KEYS.forEach(k=>{ if(t[k]!=null&&t[k]!=='') v[k]=t[k]; }); localStorage.setItem(viewKey(t.collectionId),JSON.stringify(v)); }catch(_){ }
  }
  document.addEventListener('wheel',e=>{
    const row=e.target.closest&&e.target.closest('.ct-tabs'); if(!row||row.scrollWidth<=row.clientWidth) return;
    if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){ row.scrollLeft+=e.deltaY; e.preventDefault(); }
  },{passive:false});
  function render(t){
    injectCss();
    restoreView(t);
    const pane=document.getElementById('specialPane'); if(!pane) return;
    const c=colById(t.collectionId);
    if(!c){ pane.innerHTML='<div class="sp-empty">This collection is no longer in the workspace.</div>'; return; }
    const sec=t.ctab||'overview';
    const tabs=[['overview','Overview'],['docs','Documentation'],['auth','Authorization'],['scripts','Scripts'],['variables','Variables'],['runs','Runs'],['changelog','Changelog']];
    // The tab body (and, on Documentation, the content pane) is the scroller — header and tabs never
    // move, the scrollbar never jumps, and re-renders keep the scroll position.
    const same=pane.querySelector('.ct-root')&&pane.dataset.ctFor===String(t.id)+':'+sec;
    const oldBody=pane.querySelector('.ct-body'), oldDoc=pane.querySelector('.doc-main'), oldToc=pane.querySelector('.doc-toc-list');
    const keep=same?{body:oldBody?oldBody.scrollTop:0,doc:oldDoc?oldDoc.scrollTop:0,toc:oldToc?oldToc.scrollTop:0}:null;
    const dot=k=>k==='auth'&&c.auth&&c.auth.type&&c.auth.type!=='none'||k==='scripts'&&((c.preRequest||'').trim()||(c.tests||'').trim())?'<i class="ct-dot"></i>':'';
    pane.innerHTML=`<div class="ct-root" data-ct="${esc(c.id)}">
      <div class="ct-head">
        <span class="ct-head-ico">${ICON.coll}</span>
        <div class="ct-title" data-ct-rename title="Click to rename">${esc(c.name)}</div>
        <span class="ct-grow"></span>
        <button type="button" class="btn ct-btn" data-ct-act="new-request" title="Add request (N)">${ICON.plus}Add request</button>
        <button type="button" class="btn ct-btn" data-ct-run title="Run collection (${MOD}+Enter)">${ICON.run}Run</button>
        <button type="button" class="btn ct-btn" data-ct-export title="Export (${MOD}+Shift+E)">${ICON.exp}Export</button>
        <button type="button" class="btn ct-btn ct-more" data-ct-more title="More actions" aria-label="More actions" aria-haspopup="menu">${ICON.dots}</button>
        <button type="button" class="ct-icon ct-kbd-btn" data-ct-shortcuts title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">${ICON.kbd}</button>
      </div>
      <div class="ct-tabs" role="tablist">${tabs.map(([k,l])=>`<button type="button" role="tab" class="subtab ct-tab${sec===k?' on active':''}" data-ct-tab="${k}" aria-selected="${sec===k}">${l}${dot(k)}</button>`).join('')}</div>
      <div class="ct-body${sec==='docs'?' fill':''}">${section(t,c,sec)}</div>
    </div>`;
    pane.dataset.ctFor=String(t.id)+':'+sec;
    rememberView(t);
    const activeTabEl=pane.querySelector('.ct-tab.active'); if(activeTabEl&&activeTabEl.scrollIntoView) activeTabEl.scrollIntoView({block:'nearest',inline:'nearest'});
    const clamp=pane.querySelector('.ov-desc.clamp');
    if(clamp&&clamp.scrollHeight>clamp.clientHeight+4){ clamp.classList.add('over'); const b=pane.querySelector('.ov-more'); if(b) b.hidden=false; }
    pane.scrollTop=0; pane.scrollLeft=0;
    if(keep){ const b=pane.querySelector('.ct-body'), d=pane.querySelector('.doc-main'), tl=pane.querySelector('.doc-toc-list');
      if(b) b.scrollTop=keep.body; if(d) d.scrollTop=keep.doc; if(tl) tl.scrollTop=keep.toc; }
    if(sec==='overview') loadOverview(t,c);
    if(sec==='docs') wireDocs();
    if(sec==='scripts'){ const ta=pane.querySelector('[data-pm-script]'); const a=A(); if(ta&&a&&typeof a.syncEditor==='function') a.syncEditor(ta); }
    if(sec==='changelog'){ const st=CL.get(c.id), key=[t.clFilter||'all',t.clQ||''].join('|'); if(!st||st.key!==key) loadChangelog(t,c); }
    if(sec==='variables') loadVariablesTab(t,c);
    if(sec==='runs'){ if(RUNS.has(c.id)) renderRuns(t,c); loadRuns(t,c); }
  }
  function rerender(t){ const at=activeTab(); if(at&&at===t) render(t); }
  const ICON={
    run:'<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M10 8.5v7l5.5-3.5z"/></svg>',
    exp:'<svg viewBox="0 0 24 24"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>',
    req:'<svg viewBox="0 0 24 24"><path d="M4 7h11"/><path d="m12 4 3 3-3 3"/><path d="M20 17H9"/><path d="m12 14-3 3 3 3"/></svg>',
    fold:'<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    runs:'<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 7v5l3 2"/></svg>',
    user:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    clock:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    plus:'<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    chev:'<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',
    doc:'<svg viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
    pen:'<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
    search:'<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    copy:'<svg viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',
    dots:'<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>',
    kbd:'<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg>',
    lock:'<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    eye:'<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    coll:'<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 10h18"/></svg>'
  };
  function section(t,c,sec){
    if(sec==='auth') return authSection(c,t);
    if(sec==='scripts') return scriptsSection(t,c);
    if(sec==='variables') return '<div class="ct-pad"><div class="ct-loading">Loading variables…</div></div>';
    if(sec==='runs') return runsSection(t,c);
    if(sec==='docs') return docsSection(t,c);
    if(sec==='changelog') return changelogSection(t,c);
    return overviewSection(t,c);
  }


  /* ===================================================== Markdown (safe subset) */
  const SAFE_URL=/^(https?:|mailto:|#|\/(?!\/))/i, SAFE_IMG=/^(https?:|data:image\/(png|jpe?g|gif|webp|svg\+xml);)/i;
  function mdInline(s){
    const codes=[];
    let h=esc(s).replace(/`([^`]+)`/g,(m,c)=>{ codes.push(c); return '\u0000'+(codes.length-1)+'\u0000'; });
    h=h.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g,(m,alt,u)=>{ const url=u.replace(/&amp;/g,'&'); return SAFE_IMG.test(url)?`<img src="${esc(url)}" alt="${alt}" loading="lazy">`:m; })
       .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,(m,txt,u)=>{ const url=u.replace(/&amp;/g,'&'); return SAFE_URL.test(url)?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${txt}</a>`:m; })
       .replace(/(^|[\s(])(https?:\/\/[^\s<]+[^\s<.,;:)])/g,(m,pre,u)=>`${pre}<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`)
       .replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/__([^_]+)__/g,'<strong>$1</strong>')
       .replace(/(^|[^*])\*([^*\s][^*]*)\*/g,'$1<em>$2</em>').replace(/(^|[^\w])_([^_\s][^_]*)_(?!\w)/g,'$1<em>$2</em>')
       .replace(/~~([^~]+)~~/g,'<del>$1</del>');
    return h.replace(/\u0000(\d+)\u0000/g,(m,i)=>`<code>${codes[Number(i)]}</code>`);
  }
  function md(src){
    const lines=String(src||'').replace(/\r\n?/g,'\n').split('\n');
    let i=0, out='';
    const isBlank=l=>!l.trim();
    const listRe=/^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
    while(i<lines.length){
      const line=lines[i];
      if(isBlank(line)){ i++; continue; }
      let m;
      if((m=/^\s*```\s*([\w+-]*)\s*$/.exec(line))){
        const lang=m[1]; const buf=[]; i++;
        while(i<lines.length&&!/^\s*```\s*$/.test(lines[i])) buf.push(lines[i++]);
        i++;
        out+=`<pre class="md-code"${lang?` data-lang="${esc(lang)}"`:''}><code>${esc(buf.join('\n'))}</code></pre>`; continue;
      }
      if((m=/^(#{1,4})\s+(.*)$/.exec(line))){ const n=m[1].length; out+=`<h${n}>${mdInline(m[2].replace(/\s+#+\s*$/,''))}</h${n}>`; i++; continue; }
      if(/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)){ out+='<hr>'; i++; continue; }
      if(/^\s*>/.test(line)){ const buf=[]; while(i<lines.length&&/^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/,'')); out+=`<blockquote>${md(buf.join('\n'))}</blockquote>`; continue; }
      if(line.includes('|')&&i+1<lines.length&&/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i+1])){
        const cells=l=>l.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(x=>x.trim());
        const head=cells(line), align=cells(lines[i+1]).map(a=>/^:-+:$/.test(a)?'center':/-+:$/.test(a)?'right':'left');
        i+=2; const rows=[];
        while(i<lines.length&&lines[i].includes('|')&&!isBlank(lines[i])) rows.push(cells(lines[i++]));
        out+=`<div class="md-table"><table><thead><tr>${head.map((h,k)=>`<th style="text-align:${align[k]||'left'}">${mdInline(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${head.map((_,k)=>`<td style="text-align:${align[k]||'left'}">${mdInline(r[k]||'')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
        continue;
      }
      if(listRe.test(line)){
        // nested lists by indentation
        const items=[];
        while(i<lines.length&&(listRe.test(lines[i])||(!isBlank(lines[i])&&/^\s{2,}\S/.test(lines[i])&&items.length))){
          const lm=listRe.exec(lines[i]);
          if(lm) items.push({indent:lm[1].replace(/\t/g,'  ').length,ordered:/\d/.test(lm[2]),text:lm[3]});
          else items[items.length-1].text+=' '+lines[i].trim();
          i++;
        }
        const build=(start,indent)=>{
          let html='', k=start, tag=items[start].ordered?'ol':'ul';
          html+=`<${tag}>`;
          while(k<items.length&&items[k].indent>=indent){
            if(items[k].indent>indent){ const r=build(k,items[k].indent); html=html.replace(/<\/li>$/,'')+r.html+'</li>'; k=r.next; continue; }
            let text=items[k].text, task='';
            const tm=/^\[([ xX])\]\s+(.*)$/.exec(text);
            if(tm){ task=`<input type="checkbox" disabled${tm[1].trim()?' checked':''}> `; text=tm[2]; }
            html+=`<li${task?' class="task"':''}>${task}${mdInline(text)}</li>`; k++;
          }
          return {html:html+`</${tag}>`,next:k};
        };
        let k=0; while(k<items.length){ const r=build(k,items[k].indent); out+=r.html; k=r.next; }
        continue;
      }
      const buf=[];
      while(i<lines.length&&!isBlank(lines[i])&&!/^(#{1,4})\s|^\s*```|^\s*>/.test(lines[i])&&!listRe.test(lines[i])) buf.push(lines[i++]);
      out+=`<p>${buf.map((l,k)=>mdInline(l.replace(/\s{2,}$/,''))+(k<buf.length-1?(/\s{2,}$/.test(l)?'<br>':' '):'')).join('')}</p>`;
    }
    return out;
  }

  /* ================================================ Markdown editor (Postman-like) */
  const EDITORS=new Map();   // key -> {kind, cid, id, original}
  const TOOLS=[
    ['h','Heading','<b>H</b>'],['bold','Bold (Ctrl+B)','<b>B</b>'],['italic','Italic (Ctrl+I)','<i>I</i>'],['strike','Strikethrough','<s>S</s>'],null,
    ['ul','Bulleted list','<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/></svg>'],
    ['ol','Numbered list','<svg viewBox="0 0 24 24"><path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 5h1v4M4 9h2M4 15h2l-2 3h2"/></svg>'],
    ['task','Checklist','<svg viewBox="0 0 24 24"><rect x="3" y="4" width="6" height="6" rx="1"/><path d="m4.5 7 1 1 2-2M12 7h9M3 15h6v6H3zM12 18h9"/></svg>'],null,
    ['quote','Quote','<svg viewBox="0 0 24 24"><path d="M7 7h4v4c0 3-2 5-4 6M15 7h4v4c0 3-2 5-4 6"/></svg>'],
    ['code','Inline code (Ctrl+E)','<svg viewBox="0 0 24 24"><path d="m8 7-5 5 5 5M16 7l5 5-5 5"/></svg>'],
    ['codeblock','Code block','<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m9 10-2 2 2 2M15 10l2 2-2 2"/></svg>'],null,
    ['link','Link (Ctrl+K)','<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/></svg>'],
    ['image','Image','<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/></svg>'],
    ['table','Table','<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/></svg>'],
    ['hr','Divider','<svg viewBox="0 0 24 24"><path d="M3 12h18"/></svg>']
  ];
  function editorKey(kind,cid,id){ return kind+':'+cid+':'+(id||''); }
  function docValue(kind,c,id){
    if(kind==='collection') return c.description||'';
    if(kind==='folder') return (c.folderDocs&&c.folderDocs[id])||'';
    const it=itemById(id); return it&&it.req&&it.req.description||'';
  }
  function editorHtml(kind,c,id,placeholder){
    const key=editorKey(kind,c.id,id);
    let ed=EDITORS.get(key);
    if(!ed){ ed={kind,cid:c.id,id,original:docValue(kind,c,id),mode:'split'}; ed.value=ed.original; EDITORS.set(key,ed); }
    const words=(ed.value.trim().match(/\S+/g)||[]).length;
    return `<div class="md-ed mode-${ed.mode}" data-md="${esc(key)}">
      <div class="md-bar" role="toolbar" aria-label="Formatting">
        ${TOOLS.map(t=>t?`<button type="button" class="md-tool" data-md-cmd="${t[0]}" title="${esc(t[1])}" aria-label="${esc(t[1])}">${t[2]}</button>`:'<span class="md-sep"></span>').join('')}
        <span class="ct-grow"></span>
        <div class="md-modes" role="tablist">${[['write','Write'],['split','Split'],['preview','Preview']].map(([m,l])=>`<button type="button" class="mini ct-seg ${ed.mode===m?'on':''}" data-md-mode="${m}">${l}</button>`).join('')}</div>
      </div>
      <div class="md-panes">
        <textarea class="md-input" data-md-input spellcheck="true" placeholder="${esc(placeholder||'Write documentation in Markdown…')}">${esc(ed.value)}</textarea>
        <div class="md-preview md-body">${ed.value.trim()?md(ed.value):'<p class="md-empty">Nothing to preview yet.</p>'}</div>
      </div>
      <div class="md-foot"><span class="md-help">Markdown · <kbd>Ctrl</kbd>+<kbd>B</kbd> bold · <kbd>Ctrl</kbd>+<kbd>I</kbd> italic · <kbd>Ctrl</kbd>+<kbd>K</kbd> link · <kbd>Ctrl</kbd>+<kbd>S</kbd> save</span>
        <span class="ct-grow"></span><span class="md-count">${words} word${words===1?'':'s'}${ed.value!==ed.original?' · <b>unsaved</b>':''}</span>
        <button type="button" class="btn ct-btn" data-md-cancel>Cancel</button><button type="button" class="btn primary ct-btn" data-md-save>Save</button></div>
    </div>`;
  }
  function editing(kind,cid,id){ return EDITORS.has(editorKey(kind,cid,id)); }
  function edState(el){ const box=el.closest('.md-ed'); return box?{box,ed:EDITORS.get(box.dataset.md),ta:box.querySelector('[data-md-input]')}:null; }
  function refreshPreview(st){
    const pv=st.box.querySelector('.md-preview'); if(pv) pv.innerHTML=st.ed.value.trim()?md(st.ed.value):'<p class="md-empty">Nothing to preview yet.</p>';
    const words=(st.ed.value.trim().match(/\S+/g)||[]).length, cnt=st.box.querySelector('.md-count');
    if(cnt) cnt.innerHTML=`${words} word${words===1?'':'s'}${st.ed.value!==st.ed.original?' · <b>unsaved</b>':''}`;
  }
  function applyEdit(ta,next,selStart,selEnd){
    ta.focus(); ta.setSelectionRange(0,ta.value.length);
    // execCommand keeps the browser's undo stack; fall back to direct assignment
    if(!document.execCommand||!document.execCommand('insertText',false,next)) ta.value=next;
    ta.setSelectionRange(selStart,selEnd); ta.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function mdCommand(ta,cmd){
    const v=ta.value, s=ta.selectionStart, e=ta.selectionEnd, sel=v.slice(s,e);
    const wrap=(l,r,ph)=>{ const inner=sel||ph; applyEdit(ta,v.slice(0,s)+l+inner+r+v.slice(e),s+l.length,s+l.length+inner.length); };
    const ls=v.lastIndexOf('\n',s-1)+1, le=(v.indexOf('\n',e)<0?v.length:v.indexOf('\n',e));
    const block=v.slice(ls,le);
    const perLine=fn=>{ const lines=block.split('\n'); const out=lines.map(fn).join('\n'); applyEdit(ta,v.slice(0,ls)+out+v.slice(le),ls,ls+out.length); };
    switch(cmd){
      case 'bold': return wrap('**','**','bold text');
      case 'italic': return wrap('_','_','italic text');
      case 'strike': return wrap('~~','~~','text');
      case 'code': return sel.includes('\n')?mdCommand(ta,'codeblock'):wrap('`','`','code');
      case 'codeblock': { const inner=sel||'code'; const pre=(s>0&&v[s-1]!=='\n'?'\n':'')+'```json\n', post='\n```\n'; return applyEdit(ta,v.slice(0,s)+pre+inner+post+v.slice(e),s+pre.length,s+pre.length+inner.length); }
      case 'link': { const text=sel||'link text', url='https://'; const ins=`[${text}](${url})`; const at=s+text.length+3; return applyEdit(ta,v.slice(0,s)+ins+v.slice(e),at,at+url.length); }
      case 'image': { const ins=`![${sel||'alt text'}](https://)`; const at=s+ins.length-9; return applyEdit(ta,v.slice(0,s)+ins+v.slice(e),at,at+8); }
      case 'h': return perLine(l=>{ const m=/^(#{1,4})\s+/.exec(l); if(!m) return '## '+l; return m[1].length>=4?l.replace(/^#{1,4}\s+/,''):'#'+l; });
      case 'ul': return perLine(l=>/^\s*[-*+]\s+/.test(l)?l.replace(/^(\s*)[-*+]\s+/,'$1'):'- '+l);
      case 'ol': { let n=0; return perLine(l=>/^\s*\d+[.)]\s+/.test(l)?l.replace(/^(\s*)\d+[.)]\s+/,'$1'):(++n)+'. '+l); }
      case 'task': return perLine(l=>/^\s*[-*]\s+\[[ xX]\]\s+/.test(l)?l.replace(/^(\s*)[-*]\s+\[[ xX]\]\s+/,'$1'):'- [ ] '+l);
      case 'quote': return perLine(l=>/^\s*>\s?/.test(l)?l.replace(/^\s*>\s?/,''):'> '+l);
      case 'hr': { const ins=(s>0&&v[s-1]!=='\n'?'\n':'')+'\n---\n\n'; return applyEdit(ta,v.slice(0,s)+ins+v.slice(e),s+ins.length,s+ins.length); }
      case 'table': { const ins=(s>0&&v[s-1]!=='\n'?'\n\n':'')+'| Field | Type | Description |\n| --- | --- | --- |\n| id | string | Unique identifier |\n'; return applyEdit(ta,v.slice(0,s)+ins+v.slice(e),s+ins.indexOf('Field'),s+ins.indexOf('Field')+5); }
    }
  }
  function mdKeydown(e,ta){
    const k=e.key.toLowerCase(), mod=e.ctrlKey||e.metaKey;
    if(mod&&k==='b'){ e.preventDefault(); return mdCommand(ta,'bold'); }
    if(mod&&k==='i'){ e.preventDefault(); return mdCommand(ta,'italic'); }
    if(mod&&k==='k'){ e.preventDefault(); return mdCommand(ta,'link'); }
    if(mod&&k==='e'){ e.preventDefault(); return mdCommand(ta,'code'); }
    if(mod&&(k==='s'||k==='enter')){ e.preventDefault(); const b=ta.closest('.md-ed').querySelector('[data-md-save]'); if(b) b.click(); return; }
    if(k==='escape'){ e.preventDefault(); const b=ta.closest('.md-ed').querySelector('[data-md-cancel]'); if(b) b.click(); return; }
    const v=ta.value, s=ta.selectionStart, ls=v.lastIndexOf('\n',s-1)+1, line=v.slice(ls,s);
    if(k==='tab'){
      e.preventDefault();
      if(/^\s*([-*+]|\d+[.)])\s/.test(v.slice(ls))){ const next=e.shiftKey?v.slice(0,ls)+v.slice(ls).replace(/^ {1,2}/,''):v.slice(0,ls)+'  '+v.slice(ls); const d=next.length-v.length; return applyEdit(ta,next,s+d,s+d); }
      if(!e.shiftKey) return applyEdit(ta,v.slice(0,s)+'  '+v.slice(ta.selectionEnd),s+2,s+2);
      return;
    }
    if(k==='enter'&&!e.shiftKey&&!mod){
      const m=/^(\s*)([-*+]\s+\[[ xX]\]\s+|[-*+]\s+|(\d+)([.)])\s+)(.*)$/.exec(line);
      if(!m) return;
      e.preventDefault();
      if(!m[5].trim()){ return applyEdit(ta,v.slice(0,ls)+v.slice(s),ls,ls); }      // empty item ends the list
      let marker=m[2];
      if(m[3]) marker=(Number(m[3])+1)+m[4]+' ';
      else if(/\[[ xX]\]/.test(marker)) marker=marker.replace(/\[[xX]\]/,'[ ]');
      const ins='\n'+m[1]+marker;
      return applyEdit(ta,v.slice(0,s)+ins+v.slice(ta.selectionEnd),s+ins.length,s+ins.length);
    }
  }
  function saveDoc(st,t){
    const {ed}=st, c=colById(ed.cid); if(!c) return;
    const val=ed.value;
    if(ed.kind==='collection') c.description=val;
    else if(ed.kind==='folder'){ c.folderDocs=Object.assign({},c.folderDocs||{}); if(val.trim()) c.folderDocs[ed.id]=val; else delete c.folderDocs[ed.id]; }
    else{
      const it=itemById(ed.id); if(!it||!it.req) return;
      it.req.description=val;
      const a=A(); (a&&a.state.tabs||[]).forEach(tb=>{ if(String(tb.savedId)===String(ed.id)&&tb.req) tb.req.description=val; });
    }
    EDITORS.delete(st.box.dataset.md);
    save(0); toast('Documentation saved'); rerender(t);
    setTimeout(()=>{ OV.delete(c.id); CL.delete(c.id); },1200);
  }

  /* ====================================================================== Overview */
  function rel(iso){
    const d=new Date(iso), s=(Date.now()-d.getTime())/1000;
    if(isNaN(s)) return '';
    if(s<45) return 'just now'; if(s<3600) return Math.round(s/60)+' min ago'; if(s<86400) return Math.round(s/3600)+' h ago';
    if(s<86400*7) return Math.round(s/86400)+' d ago';
    return fmtDate(iso,{month:'short',day:'numeric',year:'numeric'});
  }
  function dayLabel(iso){
    const k=dayKey(iso), today=dayKey(new Date().toISOString()), yest=dayKey(new Date(Date.now()-86400000).toISOString());
    return k===today?'Today':k===yest?'Yesterday':fmtDate(iso,{weekday:'short',month:'long',day:'numeric',year:'numeric'});
  }
  const ACT={added:['Added','add','+'],created:['Created','add','★'],changed:['Edited','edit','✎'],renamed:['Renamed','ren','↺'],removed:['Deleted','del','−'],restored:['Restored','ren','⟲']};
  function changeTitle(ch){
    const a=ACT[ch.action]||[ch.action,'edit','•'], what=ch.target_type==='collection'?(ch.action==='created'?'collection':'collection settings'):'request';
    return `<span class="chg-verb ${a[1]}">${esc(a[0])}</span> ${esc(what)} <b>${esc(ch.target_name||'')}</b>`;
  }
  function fieldChips(ch){
    const f=(ch.detail&&ch.detail.fields)||[];
    if(ch.action==='renamed'){ const n=f.find(x=>x.field==='name'); return n?`<span class="chg-sub">from <s>${esc(n.before)}</s></span>`:''; }
    if(f.length) return `<span class="chg-chips">${f.slice(0,4).map(x=>`<span class="chg-chip">${esc(x.label||x.field)}</span>`).join('')}${f.length>4?`<span class="chg-chip">+${f.length-4}</span>`:''}</span>`;
    const d=ch.detail||{};
    if(d.method||d.url) return `<span class="chg-sub"><span class="ct-meth" style="color:${mcolor(d.method)}">${esc(d.method||'')}</span> <code>${esc(d.url||'')}</code></span>`;
    if(d.requests!=null) return `<span class="chg-sub">${esc(d.requests)} request${d.requests===1?'':'s'}</span>`;
    if(d.note) return `<span class="chg-sub">${esc(d.note)}</span>`;
    return '';
  }
  function activityHtml(ov){
    if(!ov) return '<div class="ct-skel"></div><div class="ct-skel short"></div>';
    const list=(ov.changes||[]).slice(0,6);
    if(!list.length) return '<div class="ov-empty-small">No changes yet. Edits to requests, docs and settings appear here.</div>';
    let lastDay='';
    return `<ol class="ov-timeline">${list.map(ch=>{
      const d=dayLabel(ch.created_at), head=d!==lastDay?`<li class="ov-tl-day">${esc(d)}</li>`:''; lastDay=d;
      const a=ACT[ch.action]||['','edit','•'];
      return head+`<li class="ov-tl-item"><span class="ov-tl-dot ${a[1]}">${a[2]}</span>
        <div class="ov-tl-main"><div class="ov-tl-title">${changeTitle(ch)}</div>${fieldChips(ch)}
        <div class="ov-tl-meta">${esc(ch.user||'')}${ch.user?' · ':''}<time title="${esc(fmtDate(ch.created_at,{dateStyle:'medium',timeStyle:'short'}))}">${esc(rel(ch.created_at))}</time></div></div></li>`;
    }).join('')}</ol>`;
  }
  function overviewSection(t,c){
    const reqs=requestsOf(c), folders=foldersOf(c), ov=OV.get(c.id), v=VARS.get(c.id), runs=OVRUNS.get(c.id);
    const desc=String(c.description||'');
    const a=A(), envNames=Object.keys((a&&a.state.envs)||{}), pinned=Array.isArray(c.pinnedEnvs)?c.pinnedEnvs:[];
    const authType=(c.auth&&c.auth.type)||'none', inherit=reqs.filter(r=>r.req&&r.req.auth&&r.req.auth.type==='inherit').length;
    const scripts=[(c.preRequest||'').trim()?'Pre-request':'',(c.tests||'').trim()?'Post-response':''].filter(Boolean);
    // methods breakdown
    const methods={}; reqs.forEach(r=>{ const m=String(r.req&&r.req.method||'GET').toUpperCase(); methods[m]=(methods[m]||0)+1; });
    const documented=reqs.filter(r=>r.req&&String(r.req.description||'').trim()).length;
    // runs health
    const fn=(runs||[]).filter(r=>r.mode!=='performance');
    const last=fn[0], passed=fn.filter(r=>r.status==='passed').length, rate=fn.length?Math.round(passed/fn.length*100):null;
    const avg=fn.length?Math.round(fn.reduce((s,r)=>s+(Number(r.avg_time_ms)||0),0)/fn.length):null;
    const kpi=(label,value,sub,tab)=>`<${tab?'a href="#" data-ct-tab="'+tab+'"':'div'} class="kpi"><span class="kpi-l">${label}</span><b class="kpi-v">${value}</b><span class="kpi-s">${sub||'&nbsp;'}</span></${tab?'a':'div'}>`;
    const about=editing('collection',c.id)
      ?editorHtml('collection',c,null,'Describe what this collection is for, how to authenticate, which environment to use…')
      :desc.trim()
        ?`<div class="md-body ov-desc${t.ctDescMore?' expanded':' clamp'}">${md(desc)}</div><button type="button" class="ct-link-btn ov-more" data-ct-desc-more${t.ctDescMore?'':' hidden'}>${t.ctDescMore?'Show less':'Show more'}</button>`
        :`<div class="ov-empty"><div class="ov-empty-icon">${ICON.doc}</div><div><b>No description yet</b><p>Explain what this collection covers, how to authenticate and which environment to use.</p></div>
          <button type="button" class="btn primary ct-btn" data-ct-doc-edit="collection">${ICON.pen}Write description</button></div>`;
    return `<div class="ov">
      <section class="kpis">
        ${kpi('Requests',reqs.length,Object.entries(methods).sort((x,y)=>y[1]-x[1]).slice(0,4).map(([m,n])=>`<span style="color:${mcolor(m)}">${esc(m)}</span> ${n}`).join(' · ')||'none yet')}
        ${kpi('Folders',folders.length,`${documented}/${reqs.length} documented`,'docs')}
        ${kpi('Last run',last?`<span class="rn-status ${(RUN_STATUS[last.status]||['',''])[1]}"><i></i>${esc((RUN_STATUS[last.status]||[last.status])[0])}</span>`:'—',last?esc(rel(last.started_at)):'never run','runs')}
        ${kpi('Pass rate',rate==null?'—':rate+'%',fn.length?`${passed} of ${fn.length} runs`:'no runs yet','runs')}
        ${kpi('Avg. response',avg==null?'—':avg+' ms',fn.length?'across recent runs':'&nbsp;','runs')}
        ${kpi('Variables',v?Object.keys(v.collection||{}).length:'…','collection scope','variables')}
      </section>
      <div class="ov-grid">
        <div class="ov-main">
          <section class="card">
            <header class="card-h"><h3>About this collection</h3><span class="ct-grow"></span>
              ${desc.trim()&&!editing('collection',c.id)?`<button type="button" class="mini ct-btn" data-ct-doc-edit="collection">${ICON.pen}Edit</button>`:''}
              <button type="button" class="mini ct-btn" data-ct-tab="docs">${ICON.doc}Documentation</button></header>
            <div class="card-b">${about}</div>
          </section>
          <section class="card">
            <header class="card-h"><h3>Run history</h3><span class="ct-muted">last ${Math.min(fn.length,30)} functional runs</span><span class="ct-grow"></span><a href="#" class="ct-link" data-ct-tab="runs">All runs &rarr;</a></header>
            <div class="card-b">${runChart(fn.slice(0,30).reverse())}</div>
          </section>
          <section class="card">
            <header class="card-h"><h3>Requests <span class="ct-count">${reqs.length}</span></h3><span class="ct-grow"></span>
              <label class="ov-search">${ICON.search}<input class="field" data-ct-filter value="${esc(t.ctFilter||'')}" placeholder="Filter by name, method or URL" spellcheck="false"></label></header>
            <div class="card-b flush"><div class="ct-reqs">${treeHtml(c,t.ctFilter||'',t)}</div></div>
          </section>
        </div>
        <aside class="ov-side">
          <section class="card">
            <header class="card-h"><h3>Details</h3></header>
            <dl class="ov-facts">
              <dt>Authorization</dt><dd><a href="#" data-ct-tab="auth">${esc(authLabel(authType))}</a>${authType!=='none'?` <span class="ct-muted">· ${inherit} inherit${inherit===1?'s':''}</span>`:''}</dd>
              <dt>Scripts</dt><dd><a href="#" data-ct-tab="scripts">${scripts.length?esc(scripts.join(' + ')):'None'}</a></dd>
              <dt>Created by</dt><dd>${esc(ov&&ov.owner||'You')}</dd>
              <dt>Last updated</dt><dd>${ov&&ov.updatedAt?`<time title="${esc(fmtDate(ov.updatedAt,{dateStyle:'medium',timeStyle:'short'}))}">${esc(rel(ov.updatedAt))}</time>`:'—'}</dd>
              <dt>Monitors</dt><dd>${ov?(ov.monitors.length?`<a href="#" data-ct-tab="runs" data-rn-goto="scheduled">${ov.monitors.length} active</a>`:'None'):'…'}</dd>
              <dt>Mocks</dt><dd>${ov?(ov.mocks.length?ov.mocks.length+' endpoint'+(ov.mocks.length===1?'':'s'):'None'):'…'}</dd>
            </dl>
          </section>
          <section class="card">
            <header class="card-h"><h3>Pinned environments</h3><span class="ct-grow"></span>
              <button type="button" class="ct-icon" data-ct-pin-menu title="Pin an environment" aria-label="Pin an environment">${ICON.plus}</button></header>
            <div class="card-b">
            ${pinned.length?pinned.map(n=>`<div class="ct-env${a&&a.state.env===n?' active':''}${envNames.includes(n)?'':' missing'}">
                <span class="ct-env-dot"></span><button type="button" class="ct-env-name" data-ct-env="${esc(n)}" title="Use this environment">${esc(n)}</button>
                ${c.defaultEnv===n?'<span class="ct-badge">DEFAULT</span>':''}
                <span class="ct-grow"></span>
                <span class="ct-env-acts">${c.defaultEnv===n?`<button type="button" data-ct-env-undefault="${esc(n)}">Unset default</button>`:`<button type="button" data-ct-env-default="${esc(n)}">Set default</button>`}
                  <button type="button" data-ct-env-unpin="${esc(n)}" title="Unpin" aria-label="Unpin">&times;</button></span></div>`).join('')
              :'<div class="ov-empty-small">Pin the environments this collection is used with. The default one is selected when you open a request from it.</div>'}
            </div>
          </section>
          <section class="card">
            <header class="card-h"><h3>Recent activity</h3><span class="ct-grow"></span><a href="#" class="ct-link" data-ct-tab="changelog">Full changelog &rarr;</a></header>
            <div class="card-b">${activityHtml(ov)}</div>
          </section>
        </aside>
      </div>
    </div>`;
  }
  // tiny bar chart: one bar per run, height = duration, colour = status
  function runChart(list){
    if(!list.length) return '<div class="ov-empty-small">No functional runs yet. <a href="#" data-ct-run>Run this collection</a> to see its history here.</div>';
    const max=Math.max(...list.map(r=>Number(r.duration_ms)||0),1);
    return `<div class="ov-chart" role="img" aria-label="Duration of recent runs">${list.map(r=>{
      const h=Math.max(6,Math.round((Number(r.duration_ms)||0)/max*100)), st=(RUN_STATUS[r.status]||['','']);
      return `<button type="button" class="ov-bar ${st[1]}" style="--h:${h}%" data-ar-open="${esc(r.id)}" title="${esc(st[0])} · ${esc(fmtDate(r.started_at,{dateStyle:'medium',timeStyle:'short'}))} · ${esc(dur(r.duration_ms))}"></button>`;
    }).join('')}</div>
    <div class="ov-chart-legend"><span><i class="ok"></i>Passed</span><span><i class="bad"></i>Failed</span><span><i class="warn"></i>Stopped</span><span class="ct-grow"></span><span class="ct-muted">bar height = duration</span></div>`;
  }
  function every(sec){ sec=Number(sec)||0; return sec%86400===0?sec/86400+' day(s)':sec%3600===0?sec/3600+' hour(s)':Math.round(sec/60)+' min'; }
  function treeHtml(c,query,t){
    const q=String(query||'').trim().toLowerCase(), closed=(t&&t.ctClosedFolders)||{};
    const match=(it,path)=>!q||[it.name,it.req&&it.req.method,it.req&&it.req.url,...(path||[])].filter(Boolean).join(' ').toLowerCase().includes(q);
    const row=(it,depth)=>`<button type="button" class="ct-tree-row" style="--d:${depth}" data-ct-open-req="${esc(it.id)}">
        <span class="ct-meth" style="color:${mcolor(it.req&&it.req.method)}">${esc(it.req&&it.req.method||'')}</span>
        <span class="ct-tree-main"><span class="ct-tree-name">${esc(it.name)}</span><span class="ct-tree-url">${esc(it.req&&it.req.url||'')}</span></span>
        ${it.req&&it.req.description?`<span class="ct-chip doc" title="Has documentation">${ICON.doc}</span>`:''}
        ${it.req&&it.req.auth&&it.req.auth.type==='inherit'?'<span class="ct-chip" title="Uses the collection authorization">inherits auth</span>':''}</button>`;
    const render=(items,depth,path)=>{
      let html='';
      (items||[]).forEach(it=>{
        if(isFolder(it)){
          const inner=render(it.items,depth+1,path.concat(it.name||''));
          const n=requestsOf({items:it.items}).length;
          if(q&&!inner) return;
          const open=q||!closed[it.id];
          html+=`<div class="ct-folder${open?' open':''}"><button type="button" class="ct-tree-row folder" style="--d:${depth}" data-ct-folder-toggle="${esc(it.id)}">${ICON.chev}${ICON.fold}<span class="ct-tree-name">${esc(it.name)}</span><span class="ct-count">${n}</span></button>${open?inner:''}</div>`;
        } else if(match(it,path)) html+=row(it,depth);
      });
      return html;
    };
    const html=render(c.items,0,[]);
    return html||(q?'<div class="ov-empty-small center">No requests match your filter.</div>':'<div class="ov-empty-small center">No requests yet.</div>');
  }
  async function loadOverview(t,c){
    getJSON('/api/runs?collection='+encodeURIComponent(c.id)+'&limit=40').then(d=>{ const prev=JSON.stringify(OVRUNS.get(c.id)||null); OVRUNS.set(c.id,d.runs||[]); if(prev!==JSON.stringify(OVRUNS.get(c.id))) softRerender(t); }).catch(()=>{});
    try{
      const d=await getJSON('/api/collections/'+encodeURIComponent(c.id)+'/overview');
      const prev=OV.get(c.id);
      OV.set(c.id,d);
      if(!prev||JSON.stringify(prev)!==JSON.stringify(d)) softRerender(t);
    }catch(_){ }
    if(!VARS.get(c.id)){ const v=await loadVars(c.id); if(v) softRerender(t); }
  }
  // Re-render without throwing away an open editor or the filter box focus.
  function softRerender(t){
    const at=activeTab(); if(!at||at!==t) return;
    if(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('.md-ed,[data-ct-filter],.chg-search')) return;
    render(t);
  }

  /* ================================================================= Documentation */
  // Postman-style docs: TOC on the left; each request is a two-column block — what it is (URL,
  // description, auth, params, headers, body) on the left, a sticky "Example request / Example
  // response" panel on the right. Responses come from the request's own Response History.
  /* ---- sensitive values: tokens, cookies and keys are hidden in the docs unless revealed */
  const SENSITIVE_KEY=/^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|api-?key|x-auth-token|x-access-token|x-csrf-token|x-xsrf-token|token|access_token|refresh_token|client_secret)$|secret|password|passwd|session/i;
  function maskVal(k,v,reveal){
    v=String(v??'');
    if(reveal||!SENSITIVE_KEY.test(String(k))||!v||/^\s*\{\{[^}]+\}\}\s*$/.test(v)) return v;
    const m=/^(Bearer|Basic|Token|Digest)\s+/i.exec(v);
    return (m?m[0]:'')+'••••••••';
  }
  function curlFor(req,cAuth,reveal){
    // one cURL builder for the whole app (aew-shared.js); values are masked here unless revealed
    const b=req.body||{};
    return window.AEWShared.curlCommand({method:req.method, url:req.url, headers:headerList(req,cAuth,reveal).map(h=>[h.k,h.v]),
      body:b.mode==='raw'?b.raw||'':'',
      urlencoded:b.mode==='urlenc'?(b.urlenc||[]).filter(x=>x&&x.k&&x.on!==false).map(x=>({k:x.k,v:maskVal(x.k,x.v,reveal)})):null,
      form:b.mode==='form'?(b.form||[]).filter(x=>x&&x.k&&x.on!==false).map(x=>({k:x.k,type:x.type,fileName:x.fileName,v:maskVal(x.k,x.v,reveal)})):null,
      skipHeaders:[]});
  }
  function headerList(req,cAuth,reveal){
    const hs=(req.headers||[]).filter(h=>h&&h.k&&h.on!==false).map(h=>({k:h.k,v:maskVal(h.k,h.v||'',reveal)}));
    const auth=req.auth&&req.auth.type==='inherit'?cAuth:req.auth;
    if(auth&&auth.type==='bearer') hs.push({k:'Authorization',v:'Bearer '+(auth.token&&/^\{\{.+\}\}$/.test(String(auth.token).trim())?auth.token:'<token>')});
    if(auth&&auth.type==='basic') hs.push({k:'Authorization',v:'Basic <credentials>'});
    if(auth&&auth.type==='apikey'&&auth.key&&auth.addTo!=='query') hs.push({k:auth.key,v:'<api-key>'});
    const b=req.body||{};
    if(b.mode==='raw'&&b.raw&&!hs.some(h=>/^content-type$/i.test(h.k))) hs.push({k:'Content-Type',v:(b.lang||'json')==='json'?'application/json':(b.lang==='xml'?'application/xml':'text/plain')});
    return hs;
  }
  function httpFor(req,cAuth,reveal){
    let path=req.url||'', host='';
    const m=/^(?:https?:\/\/)?([^/?#]*)(.*)$/i.exec(path); if(m){ host=m[1]; path=m[2]||'/'; }
    const lines=[`${req.method||'GET'} ${path||'/'} HTTP/1.1`];
    if(host) lines.push('Host: '+host);
    headerList(req,cAuth,reveal).forEach(h=>lines.push(h.k+': '+h.v));
    const b=req.body||{};
    let body='';
    if(b.mode==='raw'&&b.raw) body=b.raw;
    if(b.mode==='urlenc') body=(b.urlenc||[]).filter(x=>x&&x.k&&x.on!==false).map(x=>encodeURIComponent(x.k)+'='+encodeURIComponent(maskVal(x.k,x.v||'',reveal))).join('&');
    if(b.mode==='form') body=(b.form||[]).filter(x=>x&&x.k&&x.on!==false).map(x=>`--boundary\nContent-Disposition: form-data; name="${x.k}"\n\n${x.type==='file'?'<file>':maskVal(x.k,x.v||'',reveal)}`).join('\n')+'\n--boundary--';
    return lines.join('\n')+(body?'\n\n'+body:'');
  }
  /* ---- syntax colours for the docs (cURL, HTTP, JSON) — escaped first, then wrapped in spans */
  const hlVars=h=>h.replace(/\{\{\s*[\w.\-]+\s*\}\}/g,m=>`<span class="dk-var">${m}</span>`);
  function hlJson(text){
    return esc(text).replace(/(&quot;(?:[^&\\]|\\.|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
      (m,str,colon,lit,num)=>str?(colon?`<span class="dk-key">${str}</span>${colon}`:`<span class="dk-str">${hlVars(str)}</span>`)
        :lit?`<span class="dk-lit">${lit}</span>`:`<span class="dk-num">${num}</span>`);
  }
  function hlCurl(text){
    // A --data-raw body is multi-line JSON (or text): colour it as JSON so keys and values differ.
    const m=/(--data(?:-raw)? )'([\s\S]*)'\s*$/.exec(text);
    if(m){
      const head=text.slice(0,m.index), body=m[2].replace(/'\\''/g,"'");
      let inner; try{ JSON.parse(body); inner=hlJson(body); }catch(_){ inner=/^\s*[{[]/.test(body)?hlJson(body):`<span class="dk-str">${hlVars(esc(body))}</span>`; }
      return hlCurlLines(head)+`<span class="dk-flag">${m[1].trim()}</span> <span class="dk-q">'</span>${inner}<span class="dk-q">'</span>`;
    }
    return hlCurlLines(text);
  }
  function hlCurlLines(text){
    return esc(text).split('\n').map(line=>line
      .replace(/^(\s*)(curl)\b/,'$1<span class="dk-cmd">$2</span>')
      .replace(/(\s)(--?[a-zA-Z][\w-]*)/g,'$1<span class="dk-flag">$2</span>')
      .replace(/(&#39;)(.*?)(&#39;)(?=\s|$)/g,(m,a,body,b)=>{
        const hm=/^([\w-]+)(:\s)(.*)$/.exec(body);
        const inner=hm?`<span class="dk-hname">${hm[1]}</span>${hm[2]}<span class="dk-hval">${hlVars(hm[3])}</span>`:`<span class="dk-str">${hlVars(body)}</span>`;
        return `<span class="dk-q">${a}</span>${inner}<span class="dk-q">${b}</span>`;
      })
      .replace(/(\s)(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)(\s)/,'$1<span class="dk-method">$2</span>$3')
      .replace(/\\$/,'<span class="dk-cont">\\</span>')).join('\n');
  }
  function hlHttp(text){
    const [head,...rest]=String(text).split('\n\n');
    const lines=head.split('\n');
    let html=lines.map((l,i)=>{
      if(i===0){ const m=/^(\S+)\s+(\S+)\s+(HTTP\/[\d.]+)$/.exec(l); return m?`<span class="dk-method">${esc(m[1])}</span> <span class="dk-str">${hlVars(esc(m[2]))}</span> <span class="dk-flag">${esc(m[3])}</span>`:esc(l); }
      const m=/^([^:]+)(:\s?)(.*)$/.exec(l); return m?`<span class="dk-hname">${esc(m[1])}</span>${esc(m[2])}<span class="dk-hval">${hlVars(esc(m[3]))}</span>`:esc(l);
    }).join('\n');
    if(rest.length){ const body=rest.join('\n\n'); let pretty=body; try{ pretty=JSON.stringify(JSON.parse(body),null,2); html+='\n\n'+hlJson(pretty); }catch(_){ html+='\n\n'+hlVars(esc(body)); } }
    return html;
  }
  function urlHtml(url,scope){
    if(!url) return '<span class="doc-url-empty">No URL</span>';
    return esc(url).replace(/\{\{\s*([\w.\-]+)\s*\}\}/g,(m,k)=>{
      const has=Object.prototype.hasOwnProperty.call(scope,k);
      return `<span class="doc-var${has?'':' missing'}" title="${esc(has?k+' = '+scope[k]:k+' is not defined in the active environment or this collection')}">${m}</span>`;
    }).replace(/([?&])([^=&<]+)=/g,'$1<span class="doc-qk">$2</span>=');
  }
  const KV_VISIBLE=8;
  function kvDoc(rows,title,opt){
    opt=opt||{};
    const list=(rows||[]).filter(r=>r&&String(r.k||'').trim());
    if(!list.length) return '';
    const hidden=list.filter(r=>SENSITIVE_KEY.test(String(r.k))&&r.v&&!/^\s*\{\{[^}]+\}\}\s*$/.test(String(r.v))).length;
    const row=r=>{
      const sens=SENSITIVE_KEY.test(String(r.k))&&r.v&&!/^\s*\{\{[^}]+\}\}\s*$/.test(String(r.v));
      const val=maskVal(r.k,r.v||'',opt.reveal), long=String(val).length>140;
      return `<div class="doc-kv-row${r.on===false?' off':''}">
        <div class="doc-k">${esc(r.k)}${r.on===false?'<em>disabled</em>':''}${sens?`<em class="doc-sens">${ICON.lock}${opt.reveal?'sensitive':'hidden'}</em>`:''}</div>
        <div class="doc-v${long?' long':''}"><code>${val?hlVars(esc(val)):'<span class="ct-muted">empty</span>'}</code>${long?'<button type="button" class="ct-link-btn doc-v-more" data-doc-vmore>Show more</button>':''}${r.d?`<p>${esc(r.d)}</p>`:''}</div></div>`;
    };
    const extra=list.length-KV_VISIBLE;
    return `<section class="doc-sec"><h4>${esc(title)}<span>${list.length}</span>${hidden&&opt.id?`<button type="button" class="ct-link-btn doc-reveal" data-doc-reveal="${esc(opt.id)}">${opt.reveal?'Hide':'Show'} ${hidden} sensitive value${hidden===1?'':'s'}</button>`:''}</h4>
      <div class="doc-kv${extra>0?' collapsible':''}">${list.slice(0,KV_VISIBLE).map(row).join('')}
        ${extra>0?`<div class="doc-kv-more" hidden>${list.slice(KV_VISIBLE).map(row).join('')}</div><button type="button" class="doc-kv-toggle" data-doc-kvmore>Show ${extra} more</button>`:''}</div></section>`;
  }
  function bodyDoc(b,opt){
    if(!b||b.mode==='none'||!b.mode) return '';
    if(b.mode==='raw'&&String(b.raw||'').trim()){
      let txt=String(b.raw), lang=b.lang||'text', html;
      if(lang==='json'){ try{ txt=JSON.stringify(JSON.parse(txt),null,2); }catch(_){ } html=hlJson(txt); } else html=hlVars(esc(txt));
      return `<section class="doc-sec"><h4>Body<span>${esc(lang)}</span></h4><pre class="md-code doc-pre"><code>${html}</code></pre></section>`;
    }
    if(b.mode==='form') return kvDoc(b.form,'Body · form-data',opt);
    if(b.mode==='urlenc') return kvDoc(b.urlenc,'Body · x-www-form-urlencoded',opt);
    return '';
  }
  function docBlock(kind,c,id,value,emptyText){
    if(editing(kind,c.id,id)) return editorHtml(kind,c,id);
    return value.trim()
      ?`<div class="doc-desc md-body" data-ct-doc-edit="${kind}" data-ct-doc-id="${esc(id||'')}" title="Click to edit">${md(value)}<span class="doc-desc-edit">${ICON.pen}Edit</span></div>`
      :`<button type="button" class="doc-add" data-ct-doc-edit="${kind}" data-ct-doc-id="${esc(id||'')}">${ICON.plus}${esc(emptyText)}</button>`;
  }
  const EXAMPLES=new Map();     // request id -> {state:'loading'|'none'|'ok'|'error', ...}
  function exampleResponseHtml(id){
    const ex=EXAMPLES.get(id);
    if(!ex||ex.state==='loading') return '<div class="doc-ex-body"><div class="ct-skel"></div><div class="ct-skel short"></div></div>';
    if(ex.state==='none') return '<div class="doc-ex-empty">No response yet. Send the request once and its latest response appears here.</div>';
    if(ex.state==='error') return '<div class="doc-ex-empty">Could not load the last response.</div>';
    let body=String(ex.body||''), lang='';
    const ct=String((ex.headers&&(ex.headers['content-type']||ex.headers['Content-Type']))||'');
    if(/json/i.test(ct)||/^\s*[{[]/.test(body)){ try{ body=JSON.stringify(JSON.parse(body),null,2); lang='json'; }catch(_){ } }
    const lines=body.split('\n'), long=lines.length>40||body.length>6000;
    const shown=long&&!ex.full?lines.slice(0,40).join('\n').slice(0,6000):body;
    const st=Number(ex.status)||0;
    return `<div class="doc-ex-meta"><span class="doc-status ${st>=200&&st<300?'ok':st>=300&&st<400?'warn':'bad'}">${esc(st||'ERR')} ${esc(ex.statusText||'')}</span>
        <span>${esc(ex.time||0)} ms</span><span title="${esc(fmtDate(ex.at,{dateStyle:'medium',timeStyle:'short'}))}">${esc(rel(ex.at))}</span><span class="ct-grow"></span>
        <button type="button" class="ct-link-btn" data-ct-copy-resp="${esc(id)}">Copy</button></div>
      ${body?`<pre class="md-code doc-pre"${lang?` data-lang="${lang}"`:''}><code>${lang==='json'?hlJson(shown):esc(shown)}</code></pre>${long&&!ex.full?`<button type="button" class="ct-link-btn doc-more" data-ct-resp-more="${esc(id)}">Show full response (${lines.length} lines)</button>`:''}`
        :'<div class="doc-ex-empty">Empty body.</div>'}`;
  }
  async function loadExample(id){
    if(EXAMPLES.has(id)) return;
    EXAMPLES.set(id,{state:'loading'});
    const paint=()=>{ document.querySelectorAll(`[data-doc-example="${CSS.escape(id)}"]`).forEach(el=>{ el.innerHTML=exampleResponseHtml(id); }); };
    try{
      const list=await getJSON('/api/history/request?key='+encodeURIComponent('saved:'+id)+'&limit=1');
      const first=(list.items||[])[0];
      if(!first){ EXAMPLES.set(id,{state:'none'}); paint(); return; }
      const d=await getJSON('/api/history/'+encodeURIComponent(first.id));
      const e=d.entry||{};
      let headers=e.res_headers; if(typeof headers==='string'){ try{ headers=JSON.parse(headers); }catch(_){ headers={}; } }
      EXAMPLES.set(id,{state:'ok',status:e.status,statusText:e.status_text,time:e.time_ms,headers:headers||{},body:e.res_body||'',at:e.created_at||first.at});
    }catch(_){ EXAMPLES.set(id,{state:'error'}); }
    paint();
  }
  function requestDoc(t,c,it,path,scope){
    const r=it.req||{}, cAuth=c.auth||{type:'none'};
    const inherited=r.auth&&r.auth.type==='inherit';
    const auth=inherited?cAuth:(r.auth||{type:'none'});
    const lang=(t.docLang&&t.docLang[it.id])||'curl', reveal=!!(t.docReveal&&t.docReveal[it.id]);
    const code=lang==='http'?httpFor(r,cAuth,reveal):curlFor(r,cAuth,reveal);
    return `<article class="doc-req" id="doc-${esc(it.id)}" data-doc-id="${esc(it.id)}">
      <header class="doc-req-h">
        <span class="doc-meth" style="--m:${mcolor(r.method)}">${esc(r.method||'GET')}</span>
        <div class="doc-req-title"><h3>${esc(it.name)}</h3>${path.length?`<div class="doc-crumb">${path.map(esc).join(' <span>/</span> ')}</div>`:''}</div>
        <span class="ct-grow"></span>
        <button type="button" class="mini ct-btn" data-ct-open-req="${esc(it.id)}">Open request</button>
      </header>
      <div class="doc-url"><code>${urlHtml(r.url,scope)}</code>${r.url?`<button type="button" class="ct-icon" data-ct-copy="${esc(r.url)}" title="Copy URL" aria-label="Copy URL">${ICON.copy}</button>`:''}</div>
      <div class="doc-cols">
        <div class="doc-left">
          ${docBlock('request',c,it.id,String(r.description||''),'Add description')}
          <section class="doc-sec"><h4>Authorization</h4>
            <div class="doc-auth"><b>${esc(authLabel(auth.type||'none'))}</b>${inherited?`<span class="ct-chip">inherited from collection</span>`:''}</div></section>
          ${kvDoc(r.params,'Query params',{id:it.id,reveal})}${kvDoc(r.headers,'Headers',{id:it.id,reveal})}${bodyDoc(r.body,{id:it.id,reveal})}
        </div>
        <aside class="doc-right">
          <div class="doc-ex">
            <div class="doc-ex-h"><span>Example request</span><span class="ct-grow"></span>
              <div class="md-modes sm">${[['curl','cURL'],['http','HTTP']].map(([k,l])=>`<button type="button" class="mini ct-seg ${lang===k?'on':''}" data-doc-lang="${k}" data-doc-for="${esc(it.id)}">${l}</button>`).join('')}</div>
              <button type="button" class="ct-link-btn" data-ct-copy-code="${esc(it.id)}">Copy</button></div>
            <pre class="md-code doc-pre doc-code" data-doc-codelang="${lang}"><code>${lang==='http'?hlHttp(code):hlCurl(code)}</code></pre>
          </div>
          <div class="doc-ex">
            <div class="doc-ex-h"><span>Example response</span></div>
            <div data-doc-example="${esc(it.id)}">${exampleResponseHtml(it.id)}</div>
          </div>
        </aside>
      </div>
    </article>`;
  }
  function docsSection(t,c){
    const q=String(t.ctDocFilter||'').trim().toLowerCase();
    const scope=Object.assign({},(VARS.get(c.id)||{}).global||{},(VARS.get(c.id)||{}).collection||{},envMapNow());
    const toc=[], body=[];
    const cAuth=c.auth||{type:'none'};
    let count=0;
    const walkDocs=(items,depth,path)=>{
      (items||[]).forEach(it=>{
        if(isFolder(it)){
          const before=body.length, tocAt=toc.length;
          toc.push(`<a href="#" class="doc-toc-row folder" style="--d:${depth}" data-ct-doc-jump="doc-${esc(it.id)}">${ICON.fold}<span>${esc(it.name)}</span></a>`);
          const fd=(c.folderDocs&&c.folderDocs[it.id])||'';
          body.push(`<section class="doc-folder" id="doc-${esc(it.id)}" data-doc-id="${esc(it.id)}"><h2 class="doc-h2">${ICON.fold}${esc(it.name)}</h2>${docBlock('folder',c,it.id,fd,'Add folder description')}</section>`);
          walkDocs(it.items,depth+1,path.concat(it.name));
          if(q&&body.length===before+1){ body.length=before; toc.length=tocAt; }      // nothing matched inside
          return;
        }
        const r=it.req||{};
        if(q&&![it.name,r.method,r.url,...path].join(' ').toLowerCase().includes(q)) return;
        count++;
        toc.push(`<a href="#" class="doc-toc-row" style="--d:${depth}" data-ct-doc-jump="doc-${esc(it.id)}"><span class="ct-meth" style="color:${mcolor(r.method)}">${esc(r.method||'')}</span><span>${esc(it.name)}</span></a>`);
        body.push(requestDoc(t,c,it,path,scope));
      });
    };
    walkDocs(c.items,0,[]);
    return `<div class="doc">
      <nav class="doc-toc" aria-label="Documentation contents">
        <label class="ov-search">${ICON.search}<input class="field" data-ct-doc-filter value="${esc(t.ctDocFilter||'')}" placeholder="Search docs" spellcheck="false"></label>
        <div class="doc-toc-list"><a href="#" class="doc-toc-row intro" data-ct-doc-jump="doc-intro">Introduction</a>${toc.join('')}</div>
      </nav>
      <div class="doc-main">
        <section class="doc-intro" id="doc-intro" data-doc-id="intro">
          <h1 class="doc-h1">${esc(c.name)}</h1>
          <div class="doc-meta"><span>${ICON.req}${requestsOf(c).length} request${requestsOf(c).length===1?'':'s'}</span><span>${ICON.fold}${foldersOf(c).length} folder${foldersOf(c).length===1?'':'s'}</span>
            <span>Authorization: <b>${esc(authLabel(cAuth.type||'none'))}</b></span>${(c.pinnedEnvs||[]).length?`<span>Environments: ${(c.pinnedEnvs||[]).map(n=>`<b>${esc(n)}</b>`).join(', ')}</span>`:''}</div>
          ${docBlock('collection',c,null,String(c.description||''),'Add a collection description')}
        </section>
        ${body.join('')||`<div class="ov-empty-small center">${q?'No requests match your search.':'This collection has no requests yet.'}</div>`}
      </div>
    </div>`;
  }
  // after render: lazy example responses + scroll spy for the TOC
  let docIO=null, spyIO=null;
  function wireDocs(){
    const pane=document.querySelector('.ct-root .doc-main'); if(!pane) return;
    if(docIO) docIO.disconnect(); if(spyIO) spyIO.disconnect();
    docIO=new IntersectionObserver(entries=>entries.forEach(en=>{ if(en.isIntersecting){ const id=en.target.dataset.docExample; docIO.unobserve(en.target); loadExample(id); } }),{root:pane,rootMargin:'300px 0px'});
    pane.querySelectorAll('[data-doc-example]').forEach(el=>{ if(!EXAMPLES.has(el.dataset.docExample)||EXAMPLES.get(el.dataset.docExample).state==='loading') docIO.observe(el); });
    const rows=new Map([...document.querySelectorAll('.ct-root [data-ct-doc-jump]')].map(a=>[a.dataset.ctDocJump,a]));
    spyIO=new IntersectionObserver(entries=>{
      const vis=entries.filter(e=>e.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top)[0];
      if(!vis) return;
      rows.forEach(r=>r.classList.remove('on'));
      const row=rows.get(vis.target.id); if(row){ row.classList.add('on'); row.scrollIntoView({block:'nearest'}); }
    },{root:pane,rootMargin:'0px 0px -65% 0px'});
    pane.querySelectorAll('.doc-intro,.doc-folder,.doc-req').forEach(el=>spyIO.observe(el));
  }

  /* ===================================================================== Changelog */
  const CL=new Map();   // cid -> {key, changes, hasMore, next, total, loading}
  function changelogSection(t,c){
    const st=CL.get(c.id), f=t.clFilter||'all', counts=(st&&st.counts)||{};
    const filters=[['all','All',st?st.total:null],['edited','Edited',counts.edited],['added','Added',counts.added],['renamed','Renamed',counts.renamed],['deleted','Deleted',counts.deleted]];
    return `<div class="chg">
      <div class="chg-head">
        <div class="chg-title"><h2>Changelog</h2><p>Every change to requests, documentation and settings of <b>${esc(c.name)}</b>, newest first.</p></div>
        <span class="ct-grow"></span>
        <label class="ov-search chg-search">${ICON.search}<input class="field" data-cl-q value="${esc(t.clQ||'')}" placeholder="Search by request name" spellcheck="false"></label>
        <button type="button" class="mini ct-btn" data-cl-expand>${t.clExpandAll?'Collapse all':'Expand all'}</button>
      </div>
      <div class="chg-filters" role="tablist">${filters.map(([k,l,n])=>`<button type="button" class="mini ct-btn chg-pill${f===k?' on':''}" data-cl-filter="${k}" aria-selected="${f===k}">${l}${n!=null?`<span>${n}</span>`:''}</button>`).join('')}</div>
      <div class="chg-list">${changelogList(t,c,st)}</div>
    </div>`;
  }
  function initials(name){ const p=String(name||'?').trim().split(/\s+/); return ((p[0]||'?')[0]+(p.length>1?p[p.length-1][0]:'')).toUpperCase(); }
  function avatarColor(name){ let h=0; for(const ch of String(name||'')) h=(h*31+ch.charCodeAt(0))>>>0; return `hsl(${h%360} 55% 45%)`; }
  const VERB={added:'added',created:'created',changed:'edited',renamed:'renamed',removed:'deleted',restored:'restored'};
  function changelogList(t,c,st){
    if(!st||st.loading&&!st.changes.length) return '<div class="ct-skel"></div><div class="ct-skel"></div><div class="ct-skel short"></div>';
    if(!st.changes.length) return `<div class="rn-empty">${ICON.clock}<b>No changes ${t.clQ||t.clFilter&&t.clFilter!=='all'?'match':'yet'}</b><span>${t.clQ||t.clFilter&&t.clFilter!=='all'?'Try another filter or search.':'Edits to requests, documentation and settings will be recorded here.'}</span></div>`;
    const open=t.clOpen||(t.clOpen={});
    // group by day
    const days=[]; st.changes.forEach(ch=>{ const d=dayLabel(ch.created_at); const g=days[days.length-1]; if(g&&g.d===d) g.items.push(ch); else days.push({d,items:[ch]}); });
    let html=days.map(g=>`<section class="chg-day"><header class="chg-day-h"><span>${esc(g.d)}</span><span class="chg-day-n">${g.items.length} change${g.items.length===1?'':'s'}</span></header>
      ${g.items.map(ch=>{
        const a=ACT[ch.action]||['','edit','•'], d=ch.detail||{}, fields=d.fields||[], can=fields.length>0;
        const isOpen=can&&(t.clExpandAll?open[ch.id]!==false:!!open[ch.id]);
        const it=ch.target_type==='request'?itemById(ch.target_id):null;
        const meth=d.method||(it&&it.req&&it.req.method)||'', url=d.url||(it&&it.req&&it.req.url)||'';
        const path=it?folderPath(c,it.id):[];
        const who=ch.user||'Someone';
        return `<article class="chg-item${isOpen?' open':''}" data-cl-id="${esc(ch.id)}">
          <span class="chg-avatar" style="background:${avatarColor(who)}" title="${esc(who)}">${esc(initials(who))}</span>
          <div class="chg-main">
            <div class="chg-line"><b>${esc(who)}</b> <span class="chg-verb ${a[1]}">${esc(VERB[ch.action]||ch.action)}</span>
              ${ch.target_type==='collection'?(ch.action==='created'?'the collection':'collection settings'):'request'} <b class="chg-target">${esc(ch.target_name||'')}</b>
              <span class="chg-type ${a[1]}">${a[2]}</span></div>
            <div class="chg-sub">
              ${meth||url?`<span class="chg-req"><span class="ct-meth" style="color:${mcolor(meth)}">${esc(meth)}</span><code>${esc(url||'—')}</code></span>`:''}
              ${path.length?`<span class="chg-path">${ICON.fold}${path.map(esc).join(' / ')}</span>`:''}
              ${ch.action==='renamed'&&fields.find(x=>x.field==='name')?`<span class="chg-from">was <s>${esc(fields.find(x=>x.field==='name').before)}</s></span>`:''}
              ${d.requests!=null?`<span>${esc(d.requests)} request${d.requests===1?'':'s'}</span>`:''}
              ${d.note?`<span class="chg-note">${esc(d.note)}</span>`:''}
            </div>
            ${fields.length&&ch.action!=='renamed'?`<div class="chg-chips">${fields.map(x=>`<span class="cl-chip">${esc(x.label||x.field)}</span>`).join('')}</div>`:''}
            ${can?`<button type="button" class="ct-link-btn chg-toggle" data-cl-toggle="${esc(ch.id)}">${isOpen?'Hide changes':`View ${fields.length} change${fields.length===1?'':'s'}`}</button>`:''}
            ${isOpen?`<div class="chg-diff">${fields.map(diffField).join('')}</div>`:''}
          </div>
          <div class="chg-side">
            <time title="${esc(fmtDate(ch.created_at,{dateStyle:'full',timeStyle:'medium'}))}">${esc(fmtDate(ch.created_at,{hour:'numeric',minute:'2-digit'}))}</time>
            <span class="ct-muted">${esc(rel(ch.created_at))}</span>
            ${it&&ch.action!=='removed'?`<button type="button" class="mini ct-btn" data-ct-open-req="${esc(ch.target_id)}">Open</button>`:''}
          </div>
        </article>`; }).join('')}
    </section>`).join('');
    if(st.hasMore) html+=`<div class="chg-more"><button type="button" class="btn ct-btn" data-cl-more${st.loading?' disabled':''}>${st.loading?'Loading…':'Load older changes'}</button></div>`;
    else html+=`<div class="chg-end">That’s everything — ${st.total} change${st.total===1?'':'s'} in total.</div>`;
    return html;
  }
  function folderPath(c,id){
    let found=null;
    walk(c.items,(it,depth,path)=>{ if(String(it.id)===String(id)) found=path; });
    return found||[];
  }
  function diffField(f){
    const b=String(f.before??''), a=String(f.after??'');
    const single=!b.includes('\n')&&!a.includes('\n')&&b.length<160&&a.length<160;
    if(single) return `<div class="chg-field"><div class="chg-field-h">${esc(f.label||f.field)}</div>
      <div class="chg-inline">${b?`<span class="chg-del">${esc(b)}</span>`:'<span class="ct-muted">(empty)</span>'}<span class="chg-arrow">→</span>${a?`<span class="chg-ins">${esc(a)}</span>`:'<span class="ct-muted">(empty)</span>'}</div></div>`;
    const A=b?b.split('\n'):[], B=a?a.split('\n'):[];
    let ops;
    if(window.AEWCompare&&window.AEWCompare._diff&&A.length+B.length<4000) ops=window.AEWCompare._diff(A,B);
    else ops=A.map((_,i)=>({t:'-',a:i})).concat(B.map((_,j)=>({t:'+',b:j})));
    // show changed lines with 2 lines of context, fold the rest
    const keep=new Uint8Array(ops.length);
    ops.forEach((o,i)=>{ if(o.t!=='=') for(let k=Math.max(0,i-2);k<=Math.min(ops.length-1,i+2);k++) keep[k]=1; });
    let rows='', skipped=0;
    ops.forEach((o,i)=>{
      if(!keep[i]){ skipped++; return; }
      if(skipped){ rows+=`<div class="chg-dl fold">⋯ ${skipped} unchanged line${skipped===1?'':'s'}</div>`; skipped=0; }
      const txt=o.t==='+'?B[o.b]:A[o.a];
      rows+=`<div class="chg-dl ${o.t==='+'?'ins':o.t==='-'?'del':''}"><span class="chg-sign">${o.t==='='?' ':o.t}</span><code>${esc(txt)||'&nbsp;'}</code></div>`;
    });
    if(skipped) rows+=`<div class="chg-dl fold">⋯ ${skipped} unchanged line${skipped===1?'':'s'}</div>`;
    return `<div class="chg-field"><div class="chg-field-h">${esc(f.label||f.field)}</div><div class="chg-lines">${rows}</div></div>`;
  }
  async function loadChangelog(t,c,more){
    const key=[t.clFilter||'all',t.clQ||''].join('|');
    let st=CL.get(c.id);
    if(!st||st.key!==key||!more) st={key,changes:more&&st?st.changes:[],hasMore:false,next:null,total:st?st.total:0,loading:true};
    st.loading=true; CL.set(c.id,st);
    if(more) softList(t,c);
    const p=new URLSearchParams({limit:'40'});
    if(t.clFilter&&t.clFilter!=='all') p.set('action',t.clFilter);
    if(t.clQ) p.set('q',t.clQ);
    if(more&&st.next) p.set('before',st.next);
    try{
      const d=await getJSON('/api/collections/'+encodeURIComponent(c.id)+'/changelog?'+p);
      if(CL.get(c.id)!==st) return;
      const seen=new Set(st.changes.map(x=>x.id));
      st.changes=st.changes.concat((d.changes||[]).filter(x=>!seen.has(x.id)));
      st.hasMore=!!d.hasMore; st.next=d.next; st.total=d.total; st.counts=d.counts||st.counts;
    }catch(err){ toast('Could not load the changelog: '+err.message,true); }
    st.loading=false; softList(t,c);
  }
  function softList(t,c){
    const at=activeTab(); if(at!==t||t.ctab!=='changelog') return;
    const box=document.querySelector('.ct-root .chg-list'); if(box) box.innerHTML=changelogList(t,c,CL.get(c.id));
    const st=CL.get(c.id), fbox=document.querySelector('.ct-root .chg-filters');
    if(fbox&&st){ const tmp=document.createElement('div'); tmp.innerHTML=changelogSection(t,c); const nf=tmp.querySelector('.chg-filters'); if(nf) fbox.innerHTML=nf.innerHTML; }
  }


  /* ----------------------------------------------------------- Authorization */
  const AUTH_INFO={
    none:['No Auth','Requests that inherit are sent without an Authorization header.'],
    bearer:['Bearer Token','Sends <code>Authorization: Bearer &lt;token&gt;</code> with every request that inherits — the usual choice for JWT / OAuth access tokens.'],
    basic:['Basic Auth','Sends <code>Authorization: Basic base64(username:password)</code>.'],
    apikey:['API Key','Sends a key/value pair as a header or a query parameter, e.g. <code>X-API-Key</code>.'],
    oauth2:['OAuth 2.0','Gets an access token from your identity provider (client credentials, refresh token or authorization code) and sends <code>Authorization: Bearer &lt;access token&gt;</code> with every request that inherits.']
  };
  function secretField(k,label,value,ph){
    return `<div class="au-field"><label for="au-${k}">${esc(label)}</label>
      <div class="au-input"><input id="au-${k}" class="field" type="password" name="aew-col-${k}" data-ct-auth="${k}" value="${esc(value||'')}" placeholder="${esc(ph||'')}" autocomplete="new-password" data-lpignore="true" data-1p-ignore="true" spellcheck="false">
      <button type="button" class="ct-icon" data-au-eye="${k}" title="Show / hide" aria-label="Show or hide ${esc(label)}">${ICON.eye}</button></div></div>`;
  }
  function plainField(k,label,value,ph){
    return `<div class="au-field"><label for="au-${k}">${esc(label)}</label><div class="au-input"><input id="au-${k}" class="field" name="aew-col-${k}" data-ct-auth="${k}" value="${esc(value||'')}" placeholder="${esc(ph||'')}" autocomplete="off" data-lpignore="true" data-1p-ignore="true" spellcheck="false"></div></div>`;
  }
  function authPreview(c,reveal){
    const a=c.auth||{type:'none'}, ah=authHeaders(a,scopeFor(c));
    const lines=Object.entries(ah.headers).map(([k,v])=>[k,v]).concat(ah.query.map(([k,v])=>['?'+k,v]));
    if(!lines.length) return '<div class="au-prev-empty">Nothing is added to inheriting requests.</div>';
    // short secrets are hidden completely; long ones keep 3 characters so you can tell them apart
    const mask=v=>{ if(reveal) return esc(v); const m=/^(Bearer |Basic )?(.*)$/.exec(String(v)); const sec=m[2]||''; return esc((m[1]||'')+(sec.length>12?sec.slice(0,3):'')+'••••••••'); };
    const unresolved=lines.some(([,v])=>/\{\{.+?\}\}/.test(v));
    return `<pre class="au-prev"><code>${lines.map(([k,v])=>`<b>${esc(k.startsWith('?')?'query '+k.slice(1):k)}:</b> ${mask(v)}`).join('\n')}</code></pre>
      ${unresolved?'<div class="au-warn">Some {{variables}} are not defined in the active environment or this collection.</div>':''}`;
  }
  function authSection(c,t){
    const a=c.auth||{type:'none'}, type=a.type||'none', info=AUTH_INFO[type]||AUTH_INFO.none;
    const reqs=requestsOf(c), inherit=reqs.filter(r=>r.req&&r.req.auth&&r.req.auth.type==='inherit');
    let fields='';
    if(type==='bearer') fields=secretField('token','Token',a.token,'{{token}}');
    if(type==='basic') fields=plainField('user','Username',a.user,'')+secretField('pass','Password',a.pass,'');
    if(type==='apikey') fields=plainField('key','Key',a.key,'X-API-Key')+secretField('val','Value',a.val,'{{apiKey}}')+
      `<div class="au-field"><label>Add to</label><div class="au-input"><select class="field sel" data-ct-auth="addTo"><option value="header"${a.addTo!=='query'?' selected':''}>Header</option><option value="query"${a.addTo==='query'?' selected':''}>Query params</option></select></div></div>`;
    if(type==='oauth2'){
      const grant=a.grantType||'client_credentials';
      fields=secretField('token','Access token',a.token,'Fetched below, or paste one / {{accessToken}}')+
        plainField('tokenUrl','Token URL',a.tokenUrl,'https://issuer/oauth/token')+
        `<div class="au-field"><label>Grant type</label><div class="au-input"><select class="field sel" data-ct-auth="grantType">${[['client_credentials','Client credentials'],['refresh_token','Refresh token'],['authorization_code','Authorization code']].map(([v,l])=>`<option value="${v}"${grant===v?' selected':''}>${l}</option>`).join('')}</select></div></div>`+
        plainField('clientId','Client ID',a.clientId,'{{clientId}}')+
        secretField('clientSecret','Client secret',a.clientSecret,'{{clientSecret}}')+
        plainField('scope','Scope',a.scope,'read write')+
        (grant==='refresh_token'?secretField('refreshToken','Refresh token',a.refreshToken,''):'')+
        (grant==='authorization_code'?plainField('code','Authorization code',a.code,'')+plainField('redirectUri','Redirect URI',a.redirectUri,'https://app/callback')+plainField('codeVerifier','PKCE code verifier',a.codeVerifier,'optional'):'')+
        `<div class="au-field"><label></label><div class="au-input au-fetch"><button type="button" class="btn primary ct-btn" data-au-fetch>Get new access token</button><span class="au-fetch-status" data-au-fetch-status>${a.tokenFetchedAt?'Token fetched '+esc(rel(a.tokenFetchedAt)):''}</span></div></div>`;
    }
    return `<div class="sec-page au">
      <div class="sec-intro"><h2>Authorization</h2><p>Set it once here; every request set to <b>Inherit auth from parent</b> uses it, in Send and in the Collection Runner.</p></div>
      <div class="au-grid">
        <section class="card">
          <header class="card-h"><h3>Type</h3></header>
          <div class="card-b au-type">
            <select class="field sel" data-ct-auth="type" aria-label="Auth type">${['none','bearer','basic','apikey','oauth2'].map(x=>`<option value="${x}"${type===x?' selected':''}>${authLabel(x)}</option>`).join('')}</select>
            <p class="au-desc">${info[1]}</p>
            <p class="ct-muted">Values can use variables such as <code>{{token}}</code>: the active environment wins, then this collection’s variables.</p>
          </div>
        </section>
        <section class="card">
          <header class="card-h"><h3>${esc(info[0])}</h3><span class="ct-grow"></span>${type!=='none'?`<button type="button" class="mini ct-btn" data-au-reveal>${t.auReveal?'Hide values':'Show values'}</button>`:''}</header>
          <div class="card-b">${fields||'<div class="au-prev-empty">No fields — pick a type on the left to add authorization.</div>'}
            <div class="au-sub">Preview of what inheriting requests send</div>
            <div data-au-preview>${authPreview(c,!!t.auReveal)}</div>
          </div>
        </section>
      </div>
      <section class="card au-reqs">
        <header class="card-h"><h3>Requests <span class="ct-count">${inherit.length} of ${reqs.length} inherit</span></h3><span class="ct-grow"></span>
          ${reqs.length>inherit.length?`<button type="button" class="mini ct-btn" data-ct-inherit-all>Make all inherit</button>`:''}</header>
        <div class="card-b flush">${reqs.length?reqs.map(r=>{ const own=r.req&&r.req.auth&&r.req.auth.type||'none', inh=own==='inherit';
          return `<div class="au-row"><span class="ct-meth" style="color:${mcolor(r.req&&r.req.method)}">${esc(r.req&&r.req.method||'')}</span>
            <button type="button" class="au-name" data-ct-open-req="${esc(r.id)}">${esc(r.name)}</button><span class="ct-grow"></span>
            ${inh?`<span class="ct-chip">inherits · ${esc(authLabel(type))}</span>`:`<span class="au-own">own: ${esc(own==='none'?'No Auth':authLabel(own)||own)}</span>`}
            <button type="button" class="mini ct-btn" data-au-set="${esc(r.id)}" data-au-mode="${inh?'none':'inherit'}">${inh?'Use No Auth':'Inherit'}</button></div>`; }).join('')
          :'<div class="ov-empty-small center">No requests in this collection yet.</div>'}</div>
      </section>
    </div>`;
  }

  /* ---------------------------------------------------------------- Scripts */
  const SNIPPETS={
    pre:[
      ['Set an environment variable',"pm.environment.set(\"variable_key\", \"variable_value\");"],
      ['Get an environment variable',"const value = pm.environment.get(\"variable_key\");"],
      ['Set a collection variable',"pm.collectionVariables.set(\"variable_key\", \"variable_value\");"],
      ['Timestamp variable',"pm.environment.set(\"timestamp\", Date.now());"],
      ['Random request id',"pm.variables.set(\"requestId\", crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));"],
      ['Log request URL',"console.log(pm.request.url.toString());"],
      ['Send a request',"pm.sendRequest(\"https://postman-echo.com/get\", (err, res) => {\n  console.log(err ? err : res.json());\n});"]
    ],
    post:[
      ['Status code is 200',"pm.test(\"Status code is 200\", () => {\n  pm.response.to.have.status(200);\n});"],
      ['Status code is 2xx',"pm.test(\"Status code is 2xx\", () => {\n  pm.expect(pm.response.code).to.be.within(200, 299);\n});"],
      ['Response time < 500 ms',"pm.test(\"Response time is less than 500ms\", () => {\n  pm.expect(pm.response.responseTime).to.be.below(500);\n});"],
      ['JSON value check',"pm.test(\"Body has expected value\", () => {\n  const json = pm.response.json();\n  pm.expect(json.status).to.eql(\"OK\");\n});"],
      ['Body contains string',"pm.test(\"Body contains text\", () => {\n  pm.expect(pm.response.text()).to.include(\"string_you_want_to_search\");\n});"],
      ['Content-Type is JSON',"pm.test(\"Content-Type is JSON\", () => {\n  pm.response.to.have.header(\"Content-Type\");\n  pm.expect(pm.response.headers.get(\"Content-Type\")).to.include(\"json\");\n});"],
      ['Save a value from the response',"const json = pm.response.json();\npm.environment.set(\"token\", json.token);"],
      ['Log the response',"console.log(pm.response.code, pm.response.json());"]
    ]
  };
  function lineCount(s){ return s?String(s).split('\n').length:0; }
  function scriptsSection(t,c){
    const which=t.ctScript==='post'?'post':'pre';
    const code=which==='pre'?c.preRequest||'':c.tests||'';
    const nav=[['pre','Pre-request','Before every request',c.preRequest],['post','Post-response','After every response',c.tests]];
    const n=Math.max(lineCount(code),1);
    return `<div class="sec-page sc">
      <div class="sec-intro"><h2>Scripts</h2><p>Collection scripts run for <b>every request</b> in this collection — before the request’s own script — in Send and in the Collection Runner.</p></div>
      <div class="sc-grid">
        <nav class="sc-nav card">${nav.map(([k,l,s,v])=>`<button type="button" class="sc-nav-item${which===k?' on':''}" data-ct-script="${k}">
            <span class="sc-nav-t">${l}${String(v||'').trim()?'<i class="ct-dot"></i>':''}</span><span class="sc-nav-s">${s}</span>
            <span class="sc-nav-n">${String(v||'').trim()?lineCount(v)+' line'+(lineCount(v)===1?'':'s'):'empty'}</span></button>`).join('')}</nav>
        <section class="card sc-editor">
          <header class="card-h"><h3>${which==='pre'?'Pre-request script':'Post-response script'}</h3><span class="ct-grow"></span>
            <span class="sc-state" data-sc-state>Saved</span>
            <button type="button" class="mini ct-btn" data-sc-clear${code.trim()?'':' disabled'}>Clear</button></header>
          <div class="sc-code">
            <!-- the request panel's own script editor: same syntax colours, pm.* / {{variable}} suggestions,
                 auto-indent and bracket pairing (the runtime keys them off .json-editor + data-pm-script) -->
            <div class="editor req-script-editor sc-ed">
              <pre class="hl" aria-hidden="true"></pre>
              <textarea class="raw json-editor" data-lang="js" data-pm-script="${which==='pre'?'pre':'test'}" data-ct-script-code="${which}" spellcheck="false"
                placeholder="${which==='pre'?'pm.environment.set(&quot;timestamp&quot;, Date.now());':'pm.test(&quot;Status code is 200&quot;, function () { pm.response.to.have.status(200); });'}">${esc(code)}</textarea>
            </div></div>
          <footer class="sc-foot">Type <code>pm.</code> for suggestions · <code>{{</code> for variables · Tab indents · saved automatically</footer>
        </section>
        <aside class="card sc-snips">
          <header class="card-h"><h3>Snippets</h3></header>
          <div class="sc-snip-list">${SNIPPETS[which].map((s,i)=>`<button type="button" class="sc-snip" data-sc-snip="${i}" title="${esc(s[1])}">${esc(s[0])}</button>`).join('')}</div>
        </aside>
      </div>
    </div>`;
  }

  /* -------------------------------------------------------------- Variables */
  async function loadVariablesTab(t,c){
    const v=await loadVars(c.id,true);
    const at=activeTab(); if(at!==t||t.ctab!=='variables') return;
    const body=document.querySelector('.ct-root .ct-body'); if(!body) return;
    const rows=(t.ctVarsDraft&&t.ctVarsDraftFor===c.id)?t.ctVarsDraft:(v?v.rows.map(r=>Object.assign({},r)):[]);
    t.ctVarsDraft=rows; t.ctVarsDraftFor=c.id;
    body.innerHTML=varsHtml(t,c);
  }
  function varUsage(c){
    const used={}, hay=[];
    requestsOf(c).forEach(r=>{ const q=r.req||{}; hay.push([r.name,JSON.stringify([q.url,q.headers,q.params,q.body,q.auth,q.preRequest,q.tests])]); });
    hay.push(['collection',JSON.stringify([c.auth,c.preRequest,c.tests])]);
    return name=>{ if(!name) return 0; if(used[name]!=null) return used[name];
      const re=new RegExp('\\{\\{\\s*'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*\\}\\}|["\']'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'["\']');
      return (used[name]=hay.filter(([,h])=>re.test(h)).length); };
  }
  function varRowHtml(r,i,usage,isNew){
    return `<tr data-ct-var="${i}" class="${isNew?'new':''}${r.enabled===false?' off':''}">
      <td class="vr-chk"><input type="checkbox" data-ct-var-f="enabled"${r.enabled!==false?' checked':''}${isNew?' disabled':''} aria-label="Enabled"></td>
      <td><input class="vr-in" data-ct-var-f="name" value="${esc(r.name||'')}" placeholder="${isNew?'Add a variable':''}" spellcheck="false" aria-label="Variable name"></td>
      <td><input class="vr-in mono${!isNew&&(r.initial??r.value??'')!==(r.value??'')?' iv-differs':''}" data-ct-var-f="initial" value="${esc(r.initial??r.value??'')}" ${r.secret?'type="password"':''} placeholder="${isNew?'Initial value':''}" spellcheck="false" aria-label="Initial value" title="Shared value: what is exported, and what Reset returns to"></td>
      <td><div class="vr-val"><input class="vr-in mono" data-ct-var-f="value" value="${esc(r.value||'')}" ${r.secret?'type="password"':''} spellcheck="false" aria-label="Current value" title="Used by your requests; scripts change this one">
        ${!isNew&&r.secret?`<button type="button" class="ct-icon" data-vr-eye title="Show / hide" aria-label="Show value">${ICON.eye}</button>`:''}</div></td>
      <td class="vr-type">${isNew?'':`<button type="button" class="mini ct-btn${r.secret?' on':''}" data-vr-secret="${i}" title="Secret values are masked on screen">${r.secret?'secret':'default'}</button>`}</td>
      <td class="vr-use">${isNew||!r.name?'':(()=>{ const n=usage(r.name); return n?`<span class="ct-chip">${n} use${n===1?'':'s'}</span>`:'<span class="ct-muted">unused</span>'; })()}</td>
      <td class="vr-del">${isNew?'':`<button type="button" class="ct-icon" data-ct-var-del="${i}" title="Delete" aria-label="Delete variable">&times;</button>`}</td></tr>`;
  }
  function varsHtml(t,c){
    const rows=t.ctVarsDraft||[], dirty=!!t.ctVarsDirty, q=String(t.vrQ||'').toLowerCase(), usage=varUsage(c);
    const shown=rows.map((r,i)=>[r,i]).filter(([r])=>!q||String(r.name).toLowerCase().includes(q)||String(r.value).toLowerCase().includes(q));
    return `<div class="sec-page vr">
      <div class="sec-intro"><h2>Variables</h2><p>Used by every request in this collection when the active environment does not define the same name. Precedence: <b>environment</b> › <b>collection</b> › <b>global</b>.</p></div>
      <section class="card">
        <header class="card-h"><h3>Collection variables <span class="ct-count">${rows.length}</span></h3><span class="ct-grow"></span>
          <label class="ov-search vr-search">${ICON.search}<input class="field" data-vr-q value="${esc(t.vrQ||'')}" placeholder="Filter variables" spellcheck="false"></label>
          <span class="vr-state${dirty?' dirty':''}" data-vr-state>${dirty?'Unsaved changes':'All changes saved'}</span>
          <button type="button" class="mini ct-btn" data-vr-reset title="Current value ← initial value, for every variable">Reset all</button>
          <button type="button" class="mini ct-btn" data-vr-persist title="Initial value ← current value, for every variable">Persist all</button>
          <button type="button" class="mini ct-btn" data-vr-discard${dirty?'':' disabled'}>Discard</button>
          <button type="button" class="btn primary ct-btn" data-ct-vars-save${dirty?'':' disabled'}>Save</button></header>
        <div class="card-b flush"><table class="vr-table"><thead><tr><th class="vr-chk"></th><th>Variable</th><th>Initial value</th><th>Current value</th><th class="vr-type">Type</th><th class="vr-use">Usage</th><th class="vr-del"></th></tr></thead>
          <tbody>${shown.map(([r,i])=>varRowHtml(r,i,usage,false)).join('')}${q?'':varRowHtml({name:'',value:'',enabled:true},rows.length,usage,true)}</tbody></table>
          ${q&&!shown.length?'<div class="ov-empty-small center">No variables match.</div>':''}</div>
      </section>
      <p class="ct-muted vr-hint">Use them as <code>{{name}}</code> in URLs, params, headers, bodies and auth. Enter or Ctrl+S saves.</p>
    </div>`;
  }
  function markVarsDirty(t){
    t.ctVarsDirty=true;
    const b=document.querySelector('[data-ct-vars-save]'); if(b) b.disabled=false;
    const d=document.querySelector('[data-vr-discard]'); if(d) d.disabled=false;
    const s=document.querySelector('[data-vr-state]'); if(s){ s.textContent='Unsaved changes'; s.classList.add('dirty'); }
  }
  async function saveVars(t,c){
    const rows=(t.ctVarsDraft||[]).filter(r=>String(r.name||'').trim());
    const seen=new Set(), list=[];
    rows.forEach(r=>{ const k=String(r.name).trim(); if(seen.has(k.toLowerCase())) return; seen.add(k.toLowerCase()); list.push({name:k,value:String(r.value||''),initialValue:String(r.initial??r.value??''),enabled:r.enabled!==false,secret:!!r.secret}); });
    try{
      await getJSON('/api/variables',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'collection',collectionId:c.id,variables:list})});
      t.ctVarsDirty=false; t.ctVarsDraft=null;
      await loadVars(c.id,true);
      toast(`Saved ${list.length} variable${list.length===1?'':'s'}`);
      if(activeTab()===t) loadVariablesTab(t,c);
    }catch(err){ toast('Could not save variables: '+err.message,true); }
  }

  /* ------------------------------------------------------------------- Runs */
  // Postman-style: Functional · Scheduled · Performance, with filters and a full-width table.
  const MONS=new Map();   // cid -> monitors of the collection
  const RUN_STATUS={passed:['Passed','ok'],failed:['Failed','bad'],stopped:['Stopped','warn'],running:['Running','run']};
  function runsSection(t,c){
    const view=t.runsView||'functional';
    const views=[['functional','Functional'],['scheduled','Scheduled'],['performance','Performance']];
    const lead={functional:'Runs triggered for this collection from the Collection Runner and the CLI.',
      scheduled:'Runs started by monitors on a schedule, and the monitors that start them.',
      performance:'Performance runs of this collection: virtual users, throughput and error rate.'}[view];
    return `<div class="rn">
      <div class="rn-top">
        <div class="md-modes rn-views" role="tablist">${views.map(([k,l])=>`<button type="button" role="tab" class="mini ct-seg ${view===k?'on':''}" data-rn-view="${k}" aria-selected="${view===k}">${l}<span class="rn-n" data-rn-count="${k}"></span></button>`).join('')}</div>
        <span class="ct-grow"></span>
        <button type="button" class="btn primary ct-btn" data-rn-new="${view}">${ICON.run}${view==='scheduled'?'Schedule runs':view==='performance'?'Run performance test':'Run collection'}</button>
      </div>
      <p class="rn-lead">${esc(lead)}</p>
      ${view==='scheduled'?'<div class="rn-monitors" data-rn-monitors></div>':''}
      <div class="rn-filters" data-rn-filters></div>
      <div class="rn-table-wrap" data-rn-table><div class="ct-skel"></div><div class="ct-skel"></div><div class="ct-skel short"></div></div>
    </div>`;
  }
  function viewRuns(t,all){
    const view=t.runsView||'functional';
    return (all||[]).filter(r=>view==='performance'?r.mode==='performance':view==='scheduled'?r.mode!=='performance'&&r.sourceKind==='monitor':r.mode!=='performance'&&r.sourceKind!=='monitor');
  }
  function filterSelect(key,label,current,options){
    return `<label class="rn-filter${current?' on':''}"><span class="rn-filter-l">${esc(label)}</span>
      <select class="sel" data-rn-filter="${key}" aria-label="${esc(label)}">${options.map(([v,l])=>`<option value="${esc(v)}"${String(current)===String(v)?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
  }
  function renderRuns(t,c){
    const at=activeTab(); if(at!==t||t.ctab!=='runs') return;
    const root=document.querySelector('.ct-root .rn'); if(!root) return;
    const all=RUNS.get(c.id)||[], inView=viewRuns(t,all), view=t.runsView||'functional';
    // counts on the view switch
    ['functional','scheduled','performance'].forEach(v=>{ const el=root.querySelector(`[data-rn-count="${v}"]`); if(el){ const n=viewRuns({runsView:v},all).length; el.textContent=n?String(n):''; } });
    const users=[...new Set(inView.map(r=>r.runBy).filter(Boolean))].sort();
    const sources=[...new Set(inView.map(r=>r.source).filter(Boolean))].sort();
    const fbox=root.querySelector('[data-rn-filters]');
    if(fbox) fbox.innerHTML=
      filterSelect('limit','Show',t.runsLimit||100,[[25,'Last 25 runs'],[50,'Last 50 runs'],[100,'Last 100 runs'],[500,'Last 500 runs']])+
      filterSelect('by','Run by',t.runsBy||'',[['','Anyone']].concat(users.map(u=>[u,u])))+
      filterSelect('status','Run status',t.runsStatus||'',[['','Any status'],['passed','Passed'],['failed','Failed'],['stopped','Stopped'],['running','Running']])+
      (view==='functional'?filterSelect('source','Source',t.runsSource||'',[['','Any source']].concat(sources.map(s=>[s,s]))):'')+
      ((t.runsBy||t.runsStatus||t.runsSource)?'<button type="button" class="ct-link-btn" data-rn-clear>Clear filters</button>':'');
    let rows=inView;
    if(t.runsBy) rows=rows.filter(r=>r.runBy===t.runsBy);
    if(t.runsStatus) rows=rows.filter(r=>r.status===t.runsStatus);
    if(t.runsSource&&view==='functional') rows=rows.filter(r=>r.source===t.runsSource);
    const box=root.querySelector('[data-rn-table]');
    if(box) box.innerHTML=runsTable(t,rows,view,inView.length);
    if(view==='scheduled'){ const m=root.querySelector('[data-rn-monitors]'); if(m) m.innerHTML=monitorsHtml(c); }
  }
  const dur=ms=>ms==null?'—':ms<1000?Math.round(ms)+' ms':ms<60000?(ms/1000).toFixed(ms<10000?2:1)+' s':Math.floor(ms/60000)+' m '+Math.round(ms%60000/1000)+' s';
  const num=v=>v==null||v===''?'—':String(v);
  function statusCell(r){ const s=RUN_STATUS[r.status]||['—','']; return `<span class="rn-status ${s[1]}" title="${esc(s[0])}"><i></i>${esc(s[0])}</span>`; }
  function commentCell(r){
    return `<td class="rn-comment" data-rn-comment="${esc(r.id)}">${r.comment?`<span class="rn-comment-text" title="${esc(r.comment)}">${esc(r.comment)}</span>`:'<span class="rn-comment-add">Add comment</span>'}</td>`;
  }
  function runsTable(t,rows,view,total){
    if(!total) return `<div class="rn-empty">${ICON.runs}<b>${view==='scheduled'?'No scheduled runs yet':view==='performance'?'No performance runs yet':'This collection has not been run yet'}</b>
      <span>${view==='scheduled'?'Create a monitor to run this collection on a schedule.':view==='performance'?'Simulate load with virtual users and see response times and errors.':'Run it with the Collection Runner to see results here.'}</span>
      <button type="button" class="btn primary ct-btn" data-rn-new="${view}">${view==='scheduled'?'Schedule runs':view==='performance'?'Run performance test':'Run collection'}</button></div>`;
    if(!rows.length) return '<div class="rn-empty small">No runs match these filters. <button type="button" class="ct-link-btn" data-rn-clear>Clear filters</button></div>';
    const when=r=>`<span class="rn-when" title="${esc(fmtDate(r.started_at,{dateStyle:'medium',timeStyle:'medium'}))}">${esc(fmtDate(r.started_at,{month:'short',day:'numeric',year:'numeric'}))}<small>${esc(fmtDate(r.started_at,{hour:'numeric',minute:'2-digit',second:'2-digit'}))}</small></span>`;
    if(view==='performance'){
      return `<table class="rn-table"><thead><tr><th>Status</th><th>Start time</th><th>Virtual users</th><th>Duration</th><th class="n">Requests</th><th class="n">Errors</th><th class="n">Error rate</th><th class="n">Avg. Resp. Time</th><th>Run by</th><th>Comments</th></tr></thead><tbody>
        ${rows.map(r=>{ const req=(r.ok_count||0)+(r.fail_count||0), rate=req?((r.fail_count||0)/req*100):0;
          return `<tr data-ar-open="${esc(r.id)}" tabindex="0" title="Open results">
            <td>${statusCell(r)}</td><td>${when(r)}</td><td>${num(r.vus)}</td><td>${esc(dur(r.duration_ms))}</td>
            <td class="n">${req}</td><td class="n ${r.fail_count?'bad':''}">${r.fail_count||0}</td><td class="n ${rate?'bad':''}">${rate.toFixed(rate&&rate<1?2:1)}%</td>
            <td class="n">${r.avg_time_ms!=null?esc(r.avg_time_ms)+' ms':'—'}</td><td>${esc(r.runBy||'—')}</td>${commentCell(r)}</tr>`; }).join('')}
      </tbody></table>`;
    }
    return `<table class="rn-table"><thead><tr><th>Status</th><th>Start time</th><th>Source</th><th>Duration</th><th class="n">All tests</th><th class="n">Passed</th><th class="n">Failed</th><th class="n">Skipped</th><th class="n">Avg. Resp. Time</th><th>Run by</th><th>Comments</th></tr></thead><tbody>
      ${rows.map(r=>{ const known=r.all_tests!=null;
        return `<tr data-ar-open="${esc(r.id)}" tabindex="0" title="Open results">
          <td>${statusCell(r)}</td><td>${when(r)}</td>
          <td><span class="rn-src">${esc(r.source||'Runner')}</span>${r.environment?`<small class="rn-env">${esc(r.environment)}</small>`:''}</td>
          <td>${esc(dur(r.duration_ms))}</td>
          <td class="n">${known?esc(r.all_tests):'—'}</td><td class="n ok">${known?esc(r.passed_tests||0):'—'}</td>
          <td class="n ${known&&r.failed_tests?'bad':''}">${known?esc(r.failed_tests||0):'—'}</td><td class="n">${r.skipped||0}</td>
          <td class="n">${r.avg_time_ms!=null?esc(r.avg_time_ms)+' ms':'—'}</td><td>${esc(r.runBy||'—')}</td>${commentCell(r)}</tr>`; }).join('')}
    </tbody></table>`;
  }
  function monitorsHtml(c){
    const list=MONS.get(c.id);
    if(!list) return '<div class="ct-skel"></div>';
    if(!list.length) return '';
    return `<div class="rn-mon-grid">${list.map(m=>`<div class="rn-mon${m.enabled?'':' off'}">
        <div class="rn-mon-h"><span class="ct-dot2 ${m.enabled?'on':''}"></span><b>${esc(m.name)}</b><span class="ct-grow"></span>
          <label class="rn-switch" title="${m.enabled?'Pause':'Resume'} this monitor"><input type="checkbox" data-rn-mon-toggle="${esc(m.id)}" data-interval="${esc(m.interval_seconds)}"${m.enabled?' checked':''}><span></span></label></div>
        <div class="rn-mon-meta">Every ${esc(every(m.interval_seconds))}${m.environment?` · ${esc(m.environment)}`:''}</div>
        <div class="rn-mon-meta">Last: ${m.last_run_at?`${esc(rel(m.last_run_at))} · <span class="${/fail|error/i.test(m.last_status||'')?'ct-bad':'ct-ok'}">${esc(m.last_status||'')}</span>`:'never'}${m.enabled&&m.next_run_at?` · Next ${esc(fmtDate(m.next_run_at,{hour:'numeric',minute:'2-digit'}))}`:''}</div>
        <div class="rn-mon-act"><button type="button" class="mini ct-btn" data-rn-mon-run="${esc(m.id)}">Run now</button></div>
      </div>`).join('')}</div>`;
  }
  async function loadRuns(t,c){
    const limit=t.runsLimit||100;
    try{ RUNS.set(c.id,(await getJSON('/api/runs?collection='+encodeURIComponent(c.id)+'&limit='+limit)).runs||[]); }catch(_){ if(!RUNS.has(c.id)) RUNS.set(c.id,[]); }
    renderRuns(t,c);
    try{ const d=await getJSON('/api/monitors'); MONS.set(c.id,(d.monitors||[]).filter(m=>String(m.collection_id)===String(c.id))); }catch(_){ MONS.set(c.id,[]); }
    renderRuns(t,c);
    // keep a running run's row current
    clearTimeout(loadRuns.timer);
    if((RUNS.get(c.id)||[]).some(r=>r.status==='running')) loadRuns.timer=setTimeout(()=>{ const at=activeTab(); if(at===t&&t.ctab==='runs') loadRuns(t,c); },2500);
  }
  function openRunner(c,view){
    clickVia('data-run',c.id);
    const a=A(), rt=a&&(a.state.tabs||[]).find(x=>String(x.id)===String(a.state.active));
    if(rt&&rt.kind==='runner'){
      if(view==='performance') rt.configTab='performance';
      else{ rt.configTab='functional'; rt.runnerConfig=rt.runnerConfig||{}; rt.runnerConfig.how=view==='scheduled'?'schedule':'manual'; }
      a.renderAll();
    }
  }
  function startCommentEdit(t,c,td){
    if(td.querySelector('input')) return;
    const id=td.dataset.rnComment, r=(RUNS.get(c.id)||[]).find(x=>x.id===id); if(!r) return;
    td.innerHTML=`<input class="field rn-comment-input" maxlength="500" value="${esc(r.comment||'')}" placeholder="Add a comment" spellcheck="true">`;
    const inp=td.querySelector('input'); inp.focus(); inp.select();
    let done=false;
    const finish=async ok=>{
      if(done) return; done=true;
      if(ok&&inp.value!==r.comment){
        try{ await getJSON('/api/run-comment/'+encodeURIComponent(id),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({comment:inp.value})}); r.comment=inp.value; }
        catch(err){ toast('Could not save the comment: '+err.message,true); }
      }
      renderRuns(t,c);
    };
    inp.addEventListener('keydown',ev=>{ ev.stopPropagation(); if(ev.key==='Enter'){ ev.preventDefault(); finish(true); } if(ev.key==='Escape'){ ev.preventDefault(); finish(false); } });
    inp.addEventListener('blur',()=>finish(true));
    inp.addEventListener('click',ev=>ev.stopPropagation());
  }


  /* ----------------------------------------------------------------- events */
  function ctx(el){ const root=el.closest&&el.closest('.ct-root'); if(!root) return null; const t=activeTab(); const c=colById(root.dataset.ct); return t&&c?{t,c,root}:null; }
  function clickVia(attr,val,extra){
    // reuse the workspace's own delegated handlers (Runner, Export, open request)
    const b=document.createElement('button'); b.setAttribute(attr,val); if(extra) Object.entries(extra).forEach(([k,v])=>b.setAttribute(k,v));
    b.style.display='none'; document.body.appendChild(b); b.click(); b.remove();
  }
  function copyText(text,msg){
    const ok=()=>toast(msg||'Copied');
    if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok,()=>fallback());
    else fallback();
    function fallback(){ const ta=document.createElement('textarea'); ta.value=text; ta.style.cssText='position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); ok(); }catch(_){ } ta.remove(); }
  }
  function focusEditor(){ setTimeout(()=>{ const ta=document.querySelector('.ct-root .md-ed [data-md-input]'); if(ta){ ta.focus(); ta.setSelectionRange(ta.value.length,ta.value.length); } },0); }
  document.addEventListener('click',e=>{
    const el=e.target; const x=ctx(el); if(!x) return;
    const {t,c}=x;
    // ---- markdown editor
    const cmd=el.closest('[data-md-cmd]'); if(cmd){ e.preventDefault(); const st=edState(cmd); if(st) mdCommand(st.ta,cmd.dataset.mdCmd); return; }
    const mode=el.closest('[data-md-mode]'); if(mode){ const st=edState(mode); if(st){ st.ed.mode=mode.dataset.mdMode; st.box.className='md-ed mode-'+st.ed.mode; st.box.querySelectorAll('[data-md-mode]').forEach(b=>b.classList.toggle('on',b===mode)); if(st.ed.mode!=='preview') st.ta.focus(); } return; }
    if(el.closest('[data-md-save]')){ const st=edState(el); if(st) saveDoc(st,t); return; }
    if(el.closest('[data-md-cancel]')){ const st=edState(el); if(!st) return; if(st.ed.value!==st.ed.original){ appConfirm({title:'Discard changes?',body:'Your edits to this documentation have not been saved.',ok:'Discard',danger:true}).then(ok=>{ if(ok){ EDITORS.delete(st.box.dataset.md); render(t); } }); return; } EDITORS.delete(st.box.dataset.md); render(t); return; }
    const docEdit=el.closest('[data-ct-doc-edit]');
    if(docEdit){ if(el.closest('a,input')) return; e.preventDefault(); const kind=docEdit.dataset.ctDocEdit, id=docEdit.dataset.ctDocId||null;
      const key=editorKey(kind,c.id,id); if(!EDITORS.has(key)){ const v=docValue(kind,c,id); EDITORS.set(key,{kind,cid:c.id,id,original:v,value:v,mode:'split'}); }
      render(t); focusEditor(); return; }
    // ---- navigation
    const tab=el.closest('[data-ct-tab]'); if(tab){ e.preventDefault(); t.ctab=tab.dataset.ctTab; if(tab.dataset.rnGoto) t.runsView=tab.dataset.rnGoto; render(t); save(); return; }
    if(el.closest('[data-ct-run]')){ e.preventDefault(); clickVia('data-run',c.id); return; }
    const act=el.closest('[data-ct-act]'); if(act){ const a=ACTIONS.find(x=>x.id===act.dataset.ctAct); if(a) a.run(t,c); return; }
    const more=el.closest('[data-ct-more]'); if(more){ setTimeout(()=>openMoreMenu(t,c,more),0); return; }
    if(el.closest('[data-ct-shortcuts]')){ showShortcuts(); return; }
    if(el.closest('[data-ct-export]')){ clickVia('data-exp',c.id); return; }
    const oreq=el.closest('[data-ct-open-req]'); if(oreq){ clickVia('data-open',oreq.dataset.ctOpenReq,{'data-col':c.id}); return; }
    if(el.closest('[data-ct-rename]')){ startRename(t,c,el.closest('[data-ct-rename]')); return; }
    const ft=el.closest('[data-ct-folder-toggle]'); if(ft){ t.ctClosedFolders=t.ctClosedFolders||{}; const id=ft.dataset.ctFolderToggle; t.ctClosedFolders[id]=!t.ctClosedFolders[id]; const box=x.root.querySelector('.ct-reqs'); if(box) box.innerHTML=treeHtml(c,t.ctFilter||'',t); return; }
    if(el.closest('[data-ct-desc-more]')){ t.ctDescMore=!t.ctDescMore; render(t); return; }
    const jump=el.closest('[data-ct-doc-jump]'); if(jump){ e.preventDefault(); const target=document.getElementById(jump.dataset.ctDocJump); if(target) target.scrollIntoView({behavior:'smooth',block:'start'});
      x.root.querySelectorAll('.doc-toc-row.on').forEach(r=>r.classList.remove('on')); jump.classList.add('on'); return; }
    const cp=el.closest('[data-ct-copy]'); if(cp){ copyText(cp.dataset.ctCopy,'URL copied'); return; }
    const dl=el.closest('[data-doc-lang]'); if(dl){ t.docLang=t.docLang||{}; t.docLang[dl.dataset.docFor]=dl.dataset.docLang; const it=itemById(dl.dataset.docFor);
      const art=dl.closest('.doc-req'); if(it&&art){ const pre=art.querySelector('.doc-code code'); const rv=!!(t.docReveal&&t.docReveal[it.id]); pre.innerHTML=dl.dataset.docLang==='http'?hlHttp(httpFor(it.req||{},c.auth||{},rv)):hlCurl(curlFor(it.req||{},c.auth||{},rv)); art.querySelectorAll('[data-doc-lang]').forEach(b=>b.classList.toggle('on',b===dl)); } return; }
    const ccode=el.closest('[data-ct-copy-code]'); if(ccode){ const it=itemById(ccode.dataset.ctCopyCode); if(it){ const lang=(t.docLang&&t.docLang[it.id])||'curl';
        copyText(lang==='http'?httpFor(it.req||{},c.auth||{},true):curlFor(it.req||{},c.auth||{},true),'Example request copied (with real values)'); } return; }
    const rvl=el.closest('[data-doc-reveal]'); if(rvl){ t.docReveal=t.docReveal||{}; t.docReveal[rvl.dataset.docReveal]=!t.docReveal[rvl.dataset.docReveal]; render(t); return; }
    const vm=el.closest('[data-doc-vmore]'); if(vm){ const v=vm.closest('.doc-v'); const open=v.classList.toggle('open'); vm.textContent=open?'Show less':'Show more'; return; }
    const km=el.closest('[data-doc-kvmore]'); if(km){ const box=km.parentNode.querySelector('.doc-kv-more'); const open=box.hidden; box.hidden=!open; km.textContent=open?'Show fewer':`Show ${box.children.length} more`; return; }
    const cresp=el.closest('[data-ct-copy-resp]'); if(cresp){ const ex=EXAMPLES.get(cresp.dataset.ctCopyResp); if(ex) copyText(String(ex.body||''),'Response copied'); return; }
    const rmore=el.closest('[data-ct-resp-more]'); if(rmore){ const ex=EXAMPLES.get(rmore.dataset.ctRespMore); if(ex){ ex.full=true; const box=rmore.closest('[data-doc-example]'); if(box) box.innerHTML=exampleResponseHtml(rmore.dataset.ctRespMore); } return; }
    const cc=el.closest('[data-ct-copy-curl]'); if(cc){ const it=itemById(cc.dataset.ctCopyCurl); if(it) copyText(curlFor(it.req||{},c.auth||{}),'cURL copied'); return; }
    // ---- runs
    const rv=el.closest('[data-rn-view]'); if(rv){ t.runsView=rv.dataset.rnView; t.runsBy=t.runsStatus=t.runsSource=''; render(t); save(); return; }
    const rnew=el.closest('[data-rn-new]'); if(rnew){ openRunner(c,rnew.dataset.rnNew); return; }
    if(el.closest('[data-rn-clear]')){ t.runsBy=t.runsStatus=t.runsSource=''; renderRuns(t,c); return; }
    const mrun=el.closest('[data-rn-mon-run]'); if(mrun){ getJSON('/api/monitors',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({runNow:mrun.dataset.rnMonRun})}).then(()=>{ toast('Monitor started'); setTimeout(()=>loadRuns(t,c),800); }).catch(err=>toast(err.message,true)); return; }
    // ---- changelog
    const clf=el.closest('[data-cl-filter]'); if(clf){ t.clFilter=clf.dataset.clFilter; t.clOpen={}; render(t); return; }
    const clt=el.closest('[data-cl-toggle]'); if(clt){ t.clOpen=t.clOpen||{}; const id=clt.dataset.clToggle; const cur=t.clExpandAll?t.clOpen[id]!==false:!!t.clOpen[id]; t.clOpen[id]=!cur; softList(t,c); return; }
    if(el.closest('[data-cl-expand]')){ t.clExpandAll=!t.clExpandAll; t.clOpen={}; render(t); return; }
    if(el.closest('[data-cl-more]')){ loadChangelog(t,c,true); return; }
    // ---- environments
    const env=el.closest('[data-ct-env]'); if(env){ switchEnv(env.dataset.ctEnv); render(t); return; }
    const def=el.closest('[data-ct-env-default]'); if(def){ c.defaultEnv=def.dataset.ctEnvDefault; save(0); render(t); return; }
    if(el.closest('[data-ct-env-undefault]')){ delete c.defaultEnv; save(0); render(t); return; }
    const unpin=el.closest('[data-ct-env-unpin]'); if(unpin){ const n=unpin.dataset.ctEnvUnpin; c.pinnedEnvs=(c.pinnedEnvs||[]).filter(x=>x!==n); if(c.defaultEnv===n) delete c.defaultEnv; save(0); render(t); return; }
    const pinMenu=el.closest('[data-ct-pin-menu]'); if(pinMenu){ setTimeout(()=>openPinMenu(t,c,pinMenu),0); return; }
    // ---- other sections
    const sc=el.closest('[data-ct-script]'); if(sc){ t.ctScript=sc.dataset.ctScript; render(t); return; }
    if(el.closest('[data-ct-inherit-all]')){
      const list=requestsOf(c).filter(r=>r.req&&(!r.req.auth||!r.req.auth.type||r.req.auth.type==='none'));
      if(!list.length) return;
      appConfirm({title:'Make requests inherit?',body:`Set <b>${list.length}</b> request${list.length===1?'':'s'} that use “No Auth” to <b>Inherit auth from parent</b>, so they send this collection's authorization.`,ok:'Make them inherit'}).then(ok=>{ if(!ok) return;
      const a=A();
      list.forEach(r=>{ r.req.auth=Object.assign({},r.req.auth||{},{type:'inherit'});
        (a.state.tabs||[]).forEach(tb=>{ if(tb.savedId===r.id&&tb.req&&!tb.dirty) tb.req.auth=Object.assign({},tb.req.auth||{},{type:'inherit'}); }); });
      save(0); render(t); toast(`${list.length} request(s) now inherit the collection auth`); });
      return;
    }
    const vdel=el.closest('[data-ct-var-del]'); if(vdel){ t.ctVarsDraft.splice(Number(vdel.dataset.ctVarDel),1); t.ctVarsDirty=true; document.querySelector('.ct-root .ct-body').innerHTML=varsHtml(t,c); return; }
    const vsec=el.closest('[data-vr-secret]'); if(vsec){ const r=(t.ctVarsDraft||[])[Number(vsec.dataset.vrSecret)]; if(r){ r.secret=!r.secret; t.ctVarsDirty=true; document.querySelector('.ct-root .ct-body').innerHTML=varsHtml(t,c); } return; }
    const veye=el.closest('[data-vr-eye]'); if(veye){ const inp=veye.parentNode.querySelector('input'); if(inp) inp.type=inp.type==='password'?'text':'password'; return; }
    if(el.closest('[data-vr-reset],[data-vr-persist]')){   // V103: Reset all / Persist all (then Save, like any edit)
      const reset=!!el.closest('[data-vr-reset]'), rows=t.ctVarsDraft||[];
      let n=0; rows.forEach(r=>{ if(!String(r.name||'').trim()) return; const ini=r.initial??r.value??'', cur=r.value??''; if(ini===cur) return; n++; if(reset) r.value=ini; else r.initial=cur; });
      if(!n){ toast('Initial and current values are already the same'); return; }
      t.ctVarsDirty=true; const body=document.querySelector('.ct-root .ct-body'); if(body) body.innerHTML=varsHtml(t,c);
      toast((reset?'Reset ':'Persisted ')+n+' variable'+(n===1?'':'s')+' — Save to keep it'); return;
    }
    if(el.closest('[data-vr-discard]')){ t.ctVarsDraft=null; t.ctVarsDirty=false; loadVariablesTab(t,c); return; }
    // ---- authorization
    const aeye=el.closest('[data-au-eye]'); if(aeye){ const inp=aeye.parentNode.querySelector('input'); if(inp) inp.type=inp.type==='password'?'text':'password'; return; }
    if(el.closest('[data-au-fetch]')){
      const a=c.auth||{}, st=x.root.querySelector('[data-au-fetch-status]'), btn=el.closest('[data-au-fetch]'), vars=scopeFor(c);
      const say=(text,ok)=>{ if(st){ st.textContent=text; st.className='au-fetch-status '+(ok===true?'ok':ok===false?'bad':''); } };
      if(!a.tokenUrl){ say('Token URL is required.',false); return; }
      btn.disabled=true; say('Fetching…');
      getJSON('/api/oauth/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        tokenUrl:fill(a.tokenUrl,vars), grantType:a.grantType||'client_credentials', clientId:fill(a.clientId||'',vars), clientSecret:fill(a.clientSecret||'',vars),
        scope:fill(a.scope||'',vars), refreshToken:fill(a.refreshToken||'',vars), code:fill(a.code||'',vars), redirectUri:fill(a.redirectUri||'',vars), codeVerifier:fill(a.codeVerifier||'',vars)})})
        .then(d=>{ const tok=d&&d.token&&(d.token.access_token||d.token.id_token);
          if(!tok){ say('No access_token returned.',false); return; }
          c.auth=Object.assign({},c.auth,{token:tok,tokenFetchedAt:new Date().toISOString()});
          if(d.token.refresh_token) c.auth.refreshToken=d.token.refresh_token;
          save(0); OV.delete(c.id); render(t); toast('Access token acquired — inheriting requests use it now'); })
        .catch(err=>say(err.message||'Token request failed.',false))
        .finally(()=>{ btn.disabled=false; });
      return;
    }
    if(el.closest('[data-au-reveal]')){ t.auReveal=!t.auReveal; render(t); return; }
    const aset=el.closest('[data-au-set]'); if(aset){ const it=itemById(aset.dataset.auSet), mode=aset.dataset.auMode; if(it&&it.req){ it.req.auth=Object.assign({},it.req.auth||{},{type:mode});
        const a=A(); (a&&a.state.tabs||[]).forEach(tb=>{ if(String(tb.savedId)===String(it.id)&&tb.req&&!tb.dirty) tb.req.auth=Object.assign({},tb.req.auth||{},{type:mode}); });
        save(0); render(t); toast(`${it.name}: ${mode==='inherit'?'now inherits the collection auth':'set to No Auth'}`); } return; }
    // ---- scripts
    const snip=el.closest('[data-sc-snip]'); if(snip){ const ta=x.root.querySelector('[data-ct-script-code]'); if(!ta) return; const which=ta.dataset.ctScriptCode;
      const code=SNIPPETS[which==='pre'?'pre':'post'][Number(snip.dataset.scSnip)][1];
      const v=ta.value, s0=ta.selectionStart, e0=ta.selectionEnd;
      const pre=(s0>0&&v[s0-1]!=='\n'?'\n':'')+(s0>0&&v.slice(0,s0).trim()?'\n':''), ins=pre+code+'\n';
      applyEdit(ta,v.slice(0,s0)+ins+v.slice(e0),s0+ins.length,s0+ins.length); return; }
    if(el.closest('[data-sc-clear]')){ const ta=x.root.querySelector('[data-ct-script-code]'); if(ta&&ta.value.trim()) appConfirm({title:'Clear this script?',body:'The script is removed for every request in this collection. You can undo with Ctrl+Z.',ok:'Clear',danger:true}).then(ok=>{ if(ok) applyEdit(ta,'',0,0); }); return; }
    if(el.closest('[data-ct-vars-save]')){ saveVars(t,c); return; }
  });
  document.addEventListener('click',e=>{
    const td=e.target.closest&&e.target.closest('.ct-root [data-rn-comment]'); if(!td) return;
    e.stopPropagation(); e.preventDefault();
    const x=ctx(td); if(x) startCommentEdit(x.t,x.c,td);
  },true);
  document.addEventListener('keydown',e=>{
    const tr=e.target.closest&&e.target.closest('.ct-root .rn-table tr[data-ar-open]');
    if(tr&&e.key==='Enter'&&e.target===tr){ e.preventDefault(); tr.click(); }
  });
  document.addEventListener('scroll',e=>{ const ta=e.target; if(ta&&ta.classList&&ta.classList.contains('sc-input')){ const g=ta.parentNode.querySelector('.sc-gutter'); if(g) g.scrollTop=ta.scrollTop; } },true);
  let scriptTimer=0, previewTimer=0, docFilterTimer=0, clTimer=0;
  document.addEventListener('input',e=>{
    const el=e.target; const x=ctx(el); if(!x) return;
    const {t,c}=x;
    if(el.matches('[data-md-input]')){
      const st=edState(el); if(!st) return;
      st.ed.value=el.value;
      clearTimeout(previewTimer); previewTimer=setTimeout(()=>refreshPreview(st),120);
      return;
    }
    if(el.matches('[data-ct-filter]')){
      t.ctFilter=el.value;
      const box=x.root.querySelector('.ct-reqs');
      if(box) box.innerHTML=treeHtml(c,t.ctFilter,t);
      return;
    }
    if(el.matches('[data-ct-doc-filter]')){
      t.ctDocFilter=el.value;
      clearTimeout(docFilterTimer); docFilterTimer=setTimeout(()=>{ render(t); const f=document.querySelector('[data-ct-doc-filter]'); if(f){ f.focus(); f.setSelectionRange(f.value.length,f.value.length); } },180);
      return;
    }
    if(el.matches('[data-cl-q]')){
      t.clQ=el.value.trim();
      clearTimeout(clTimer); clTimer=setTimeout(()=>loadChangelog(t,c),250);
      return;
    }
    if(el.matches('[data-vr-q]')){
      t.vrQ=el.value; const pos=el.selectionStart;
      document.querySelector('.ct-root .ct-body').innerHTML=varsHtml(t,c);
      const f=document.querySelector('[data-vr-q]'); if(f){ f.focus(); f.setSelectionRange(pos,pos); }
      return;
    }
    if(el.matches('[data-ct-script-code]')){
      if(el.dataset.ctScriptCode==='pre') c.preRequest=el.value; else c.tests=el.value;
      const st=x.root.querySelector('[data-sc-state]'); if(st){ st.textContent='Saving…'; st.classList.add('busy'); }
      const nav=x.root.querySelector(`.sc-nav-item[data-ct-script="${el.dataset.ctScriptCode}"] .sc-nav-n`); if(nav) nav.textContent=el.value.trim()?lineCount(el.value)+' line'+(lineCount(el.value)===1?'':'s'):'empty';
      const clr=x.root.querySelector('[data-sc-clear]'); if(clr) clr.disabled=!el.value.trim();
      clearTimeout(scriptTimer); scriptTimer=setTimeout(()=>{ save(0); const s2=document.querySelector('[data-sc-state]'); if(s2){ s2.textContent='Saved'; s2.classList.remove('busy'); } },500);
      const tabDot=document.querySelector('.ct-tab[data-ct-tab="scripts"]');
      if(tabDot&&!tabDot.querySelector('.ct-dot')&&el.value.trim()) tabDot.insertAdjacentHTML('beforeend','<i class="ct-dot"></i>');
      return;
    }
    if(el.matches('[data-ct-auth]')){ const pv=x.root.querySelector('[data-au-preview]'); if(pv){ c.auth=Object.assign({type:'none'},c.auth||{}); c.auth[el.dataset.ctAuth]=el.value; pv.innerHTML=authPreview(c,!!t.auReveal); } }
    const vf=el.closest('[data-ct-var]');
    if(vf&&el.dataset.ctVarF){
      const i=Number(vf.dataset.ctVar), rows=t.ctVarsDraft||(t.ctVarsDraft=[]);
      if(i>=rows.length){ rows.push({name:'',value:'',initial:'',enabled:true}); }
      if(el.dataset.ctVarF==='initial'){            // V103: current follows initial while they were the same
        const before=rows[i].initial??rows[i].value??'';
        if((rows[i].value??'')===before){ rows[i].value=el.value; const cur=vf.querySelector('[data-ct-var-f="value"]'); if(cur) cur.value=el.value; }
      }
      rows[i][el.dataset.ctVarF]=el.type==='checkbox'?el.checked:el.value;
      if(el.dataset.ctVarF==='value'&&rows[i].initial==null) rows[i].initial='';
      { const ini=vf.querySelector('[data-ct-var-f="initial"]'); if(ini&&!vf.classList.contains('new')) ini.classList.toggle('iv-differs',(rows[i].initial??rows[i].value??'')!==(rows[i].value??'')); }
      if(vf.classList.contains('new')&&el.dataset.ctVarF!=='enabled'){
        // the "Add a variable" row became a real one: enable it and give a fresh empty row below
        vf.classList.remove('new');
        const cb=vf.querySelector('[data-ct-var-f="enabled"]'); if(cb) cb.disabled=false;
        vf.querySelector('.vr-type').innerHTML=`<button type="button" class="mini ct-btn" data-vr-secret="${i}">default</button>`;
        vf.querySelector('.vr-del').innerHTML=`<button type="button" class="ct-icon" data-ct-var-del="${i}" title="Delete" aria-label="Delete variable">&times;</button>`;
        vf.insertAdjacentHTML('afterend',varRowHtml({name:'',value:'',initial:'',enabled:true},rows.length,()=>0,true));
      }
      vf.classList.toggle('off',rows[i].enabled===false);
      markVarsDirty(t);
    }
  });
  // The app turns every <select class="sel"> into its own dropdown, which reports a pick with
  // jQuery's .trigger('change') — a native addEventListener('change') never hears it. That is why
  // choosing an auth type "did nothing". Listen through jQuery when it is there (it also receives
  // real native change events), natively otherwise.
  function onChange(e){
    const el=e.target; const x=ctx(el); if(!x) return;
    const {t,c}=x;
    if(el.matches('[data-rn-filter]')){
      const k=el.dataset.rnFilter, v=el.value;
      if(k==='limit'){ t.runsLimit=Number(v)||100; loadRuns(t,c); }
      else{ if(k==='by') t.runsBy=v; if(k==='status') t.runsStatus=v; if(k==='source') t.runsSource=v; renderRuns(t,c); }
      return;
    }
    if(el.matches('[data-rn-mon-toggle]')){
      const id=el.dataset.rnMonToggle;
      getJSON('/api/monitors',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({toggle:id,enabled:el.checked,intervalSeconds:Number(el.dataset.interval)||3600})})
        .then(()=>{ toast(el.checked?'Monitor resumed':'Monitor paused'); loadRuns(t,c); }).catch(err=>toast('Could not update the monitor: '+err.message,true));
      return;
    }
    if(el.matches('[data-ct-auth]')){
      c.auth=Object.assign({type:'none'},c.auth||{});
      c.auth[el.dataset.ctAuth]=el.value;
      save(0);
      OV.delete(c.id);
      if(el.dataset.ctAuth==='type'||el.dataset.ctAuth==='addTo'||el.dataset.ctAuth==='grantType') render(t);
      return;
    }
    if(el.matches('[data-ct-var-f="enabled"]')){
      const tr=el.closest('[data-ct-var]'), i=Number(tr.dataset.ctVar); if(t.ctVarsDraft&&t.ctVarsDraft[i]){ t.ctVarsDraft[i].enabled=el.checked; tr.classList.toggle('off',!el.checked); markVarsDirty(t); }
    }
  }
  (function bindChange(){
    if(window.jQuery&&jQuery.fn&&jQuery.fn.on){ jQuery(document).on('change','.ct-root select, .ct-root input',function(ev){ onChange({target:this,originalEvent:ev}); }); return; }
    let n=0; const iv=setInterval(()=>{ if(window.jQuery&&jQuery.fn&&jQuery.fn.on){ clearInterval(iv); jQuery(document).on('change','.ct-root select, .ct-root input',function(ev){ onChange({target:this,originalEvent:ev}); }); } else if(++n>200){ clearInterval(iv); document.addEventListener('change',onChange); } },50);
  })();
  document.addEventListener('input',e=>{ if(e.target.matches&&e.target.matches('[data-ct-auth]')){ const x=ctx(e.target); if(!x) return; x.c.auth=Object.assign({type:'none'},x.c.auth||{}); x.c.auth[e.target.dataset.ctAuth]=e.target.value; save(); } });
  document.addEventListener('keydown',e=>{
    const el=e.target;
    if(el.matches&&el.matches('[data-md-input]')){ mdKeydown(e,el); return; }
    if(el.matches&&el.matches('.ct-codearea')&&e.key==='Tab'&&!e.shiftKey){
      e.preventDefault(); const s=el.selectionStart, en=el.selectionEnd; el.setRangeText('  ',s,en,'end'); el.dispatchEvent(new Event('input',{bubbles:true}));
    }
    if(el.matches&&el.matches('[data-ct-var] input')&&e.key==='Enter'){ const b=document.querySelector('[data-ct-vars-save]'); if(b&&!b.disabled) b.click(); }
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){ const t=activeTab(); if(t&&t.kind==='collection'&&t.ctab==='variables'&&t.ctVarsDirty){ e.preventDefault(); const c=colById(t.collectionId); if(c) saveVars(t,c); } }
  });

  function startRename(t,c,el){
    const input=document.createElement('input'); input.className='field ct-rename'; input.value=c.name;
    el.replaceWith(input); input.focus(); input.select();
    const done=ok=>{ const v=input.value.trim(); if(ok&&v&&v!==c.name){ c.name=v; save(0); } const a=A(); if(a) a.renderAll(); };
    input.addEventListener('keydown',ev=>{ if(ev.key==='Enter'){ ev.preventDefault(); input.blur(); } if(ev.key==='Escape'){ input.dataset.cancel='1'; input.blur(); } });
    input.addEventListener('blur',()=>done(!input.dataset.cancel));
  }
  function openPinMenu(t,c,btn){
    closePinMenu();
    const a=A(), names=Object.keys((a&&a.state.envs)||{}).filter(n=>!(c.pinnedEnvs||[]).includes(n));
    const m=document.createElement('div'); m.className='menu ct-menu'; m.setAttribute('role','menu');
    m.innerHTML=names.length?names.map(n=>`<button type="button" data-ct-pin="${esc(n)}">${esc(n)}</button>`).join(''):'<div class="ct-muted" style="padding:8px 10px">Every environment is pinned.</div>';
    document.body.appendChild(m);
    const r=btn.getBoundingClientRect(); m.style.top=(r.bottom+4)+'px'; m.style.left=Math.max(8,r.right-220)+'px';
    m.addEventListener('click',ev=>{ const b=ev.target.closest('[data-ct-pin]'); if(!b) return;
      c.pinnedEnvs=(c.pinnedEnvs||[]).concat(b.dataset.ctPin); if(!c.defaultEnv&&c.pinnedEnvs.length===1) c.defaultEnv=b.dataset.ctPin;
      save(0); closePinMenu(); render(t); });
    setTimeout(()=>document.addEventListener('mousedown',closeOnOut,true),0);
  }
  function closeOnOut(e){ if(!(e.target.closest&&e.target.closest('.ct-menu'))) closePinMenu(); }
  function closePinMenu(){ document.querySelectorAll('.ct-menu').forEach(m=>m.remove()); document.removeEventListener('mousedown',closeOnOut,true); }

  /* ------------------------------------------------- app-style dialogs */
  // Use the workspace's own modal (#modal inside #overlay): same look, open/close animation, Esc and
  // backdrop behaviour as every other dialog — instead of window.confirm() or a home-made sheet.
  function appModal(html,cls){
    const modal=document.getElementById('modal'), overlay=document.getElementById('overlay');
    if(!modal||!overlay) return null;
    modal.className='modal'+(cls?' '+cls:''); modal.style.width=''; modal.style.height='';
    modal.setAttribute('data-modal-feature',cls||'collection');
    modal.innerHTML=html; overlay.classList.add('show');
    return modal;
  }
  function closeAppModal(){ const o=document.getElementById('overlay'); if(o) o.classList.remove('show'); }
  function appConfirm(opt){
    // V103: the shared themed dialog (aew-dialog.js) when it is there
    if(window.AEWDialog) return window.AEWDialog.confirm({title:opt.title,html:opt.body||'',ok:opt.ok,cancel:opt.cancel,danger:!!opt.danger});
    return new Promise(resolve=>{
      const m=appModal(`<h3>${esc(opt.title)}</h3><div class="mbody"><div class="hint" style="font-size:13px;line-height:1.55">${opt.body||''}</div></div>
        <div class="mfoot"><button type="button" class="btn" data-ct-confirm="0">${esc(opt.cancel||'Cancel')}</button><button type="button" class="btn ${opt.danger?'danger':'primary'}" data-ct-confirm="1">${esc(opt.ok||'OK')}</button></div>`,'ct-confirm');
      if(!m){ resolve(window.confirm(opt.title)); return; }
      let done=false;
      const finish=v=>{ if(done) return; done=true; closeAppModal(); document.removeEventListener('keydown',onKey,true); obs.disconnect(); resolve(v); };
      const onKey=e=>{ if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); finish(false); } else if(e.key==='Enter'&&!e.target.closest('textarea')){ e.preventDefault(); e.stopPropagation(); finish(true); } };
      m.addEventListener('click',e=>{ const b=e.target.closest('[data-ct-confirm]'); if(b) finish(b.dataset.ctConfirm==='1'); });
      document.addEventListener('keydown',onKey,true);
      // closed some other way (backdrop click, app Esc handler) → treat as Cancel
      const ov=document.getElementById('overlay'); const obs=new MutationObserver(()=>{ if(!ov.classList.contains('show')) finish(false); }); obs.observe(ov,{attributes:true,attributeFilter:['class']});
      setTimeout(()=>{ const ok=m.querySelector('[data-ct-confirm="1"]'); if(ok) ok.focus(); },40);
    });
  }

  /* ------------------------------------------------- actions + keyboard shortcuts */
  const MOD=/Mac|iPhone|iPad/.test(navigator.platform||'')?'⌘':'Ctrl';
  const SECTION_KEYS=[['o','overview','Overview'],['d','docs','Documentation'],['a','auth','Authorization'],['s','scripts','Scripts'],['v','variables','Variables'],['r','runs','Runs'],['c','changelog','Changelog']];
  // one table drives the ⋯ menu, the shortcut sheet and the key handler
  const ACTIONS=[
    {id:'new-request',label:'Add request',keys:['N'],run:(t,c)=>clickVia('data-node-action','new-request',{'data-col-id':c.id})},
    {id:'new-folder',label:'Add folder',keys:['Shift','N'],run:(t,c)=>clickVia('data-node-action','new-folder',{'data-col-id':c.id})},
    {id:'run',label:'Run collection',keys:[MOD,'Enter'],run:(t,c)=>clickVia('data-run',c.id)},
    {id:'schedule',label:'Schedule runs',keys:['Shift','R'],run:(t,c)=>openRunner(c,'scheduled')},
    {id:'perf',label:'Performance test',keys:['Shift','P'],run:(t,c)=>openRunner(c,'performance')},
    {id:'edit-docs',label:'Edit description',keys:['E'],run:(t,c)=>{ t.ctab=t.ctab==='docs'?'docs':'overview'; const key=editorKey('collection',c.id,null); if(!EDITORS.has(key)){ const v=docValue('collection',c,null); EDITORS.set(key,{kind:'collection',cid:c.id,id:null,original:v,value:v,mode:'split'}); } render(t); focusEditor(); }},
    {id:'rename',label:'Rename collection',keys:['F2'],run:(t,c)=>{ const el=document.querySelector('.ct-root [data-ct-rename]'); if(el) startRename(t,c,el); }},
    {id:'search',label:'Search in this section',keys:['/'],run:(t,c)=>focusSectionSearch(t)},
    {id:'duplicate',label:'Duplicate collection',keys:[],run:(t,c)=>clickVia('data-node-action','duplicate-col',{'data-col-id':c.id})},
    {id:'share',label:'Share',keys:[],run:(t,c)=>clickVia('data-node-action','share-col',{'data-col-id':c.id})},
    {id:'export',label:'Export collection',keys:[MOD,'Shift','E'],run:(t,c)=>clickVia('data-exp',c.id)},
    {id:'openapi',label:'Export as OpenAPI…',keys:[],run:(t,c)=>clickVia('data-node-action','export-openapi',{'data-col-id':c.id})},
    {id:'contract',label:'Generate contract tests',keys:[],run:(t,c)=>clickVia('data-node-action','contract-tests',{'data-col-id':c.id})},
    {id:'delete',label:'Delete collection',keys:[],danger:true,run:(t,c)=>clickVia('data-node-action','delete-col',{'data-col-id':c.id})}
  ];
  const kbd=keys=>keys.map(k=>`<kbd>${esc(k)}</kbd>`).join('');
  function focusSectionSearch(t){
    const sel={overview:'[data-ct-filter]',docs:'[data-ct-doc-filter]',variables:'[data-vr-q]',changelog:'[data-cl-q]'}[t.ctab||'overview'];
    const el=sel&&document.querySelector('.ct-root '+sel);
    if(el){ el.focus(); el.select(); return true; }
    return false;
  }
  function openMoreMenu(t,c,btn){
    closePinMenu();
    const m=document.createElement('div'); m.className='menu ct-menu ct-more-menu'; m.setAttribute('role','menu');
    const groups=[['new-request','new-folder'],['run','schedule','perf'],['edit-docs','rename','duplicate','share'],['export','openapi','contract'],['delete']];
    m.innerHTML=groups.map(g=>g.map(id=>{ const a=ACTIONS.find(x=>x.id===id); return `<button type="button" role="menuitem" class="${a.danger?'danger':''}" data-ct-action="${a.id}"><span>${esc(a.label)}</span><span class="kbd ct-menu-kbd">${kbd(a.keys)}</span></button>`; }).join('')).join('<hr>');
    document.body.appendChild(m);
    const r=btn.getBoundingClientRect(); m.style.width='270px'; m.style.top=(r.bottom+4)+'px'; m.style.left=Math.max(8,Math.min(r.right-270,innerWidth-278))+'px';
    m.addEventListener('click',ev=>{ const b=ev.target.closest('[data-ct-action]'); if(!b) return; closePinMenu(); const a=ACTIONS.find(x=>x.id===b.dataset.ctAction); if(a) a.run(t,c); });
    m.addEventListener('keydown',ev=>{ const items=[...m.querySelectorAll('button')], i=items.indexOf(document.activeElement);
      if(ev.key==='ArrowDown'){ ev.preventDefault(); (items[i+1]||items[0]).focus(); } else if(ev.key==='ArrowUp'){ ev.preventDefault(); (items[i-1]||items[items.length-1]).focus(); }
      else if(ev.key==='Escape'){ ev.preventDefault(); closePinMenu(); btn.focus(); } });
    const first=m.querySelector('button'); if(first) first.focus();
    setTimeout(()=>document.addEventListener('mousedown',closeOnOut,true),0);
  }
  function showShortcuts(){
    appModal(`<h3>Collection shortcuts</h3><div class="mbody"><div class="ct-kbd-cols">
        <section><h4>Go to</h4>${SECTION_KEYS.map(([k,,l])=>`<div class="ct-kbd-row"><span>${esc(l)}</span><span>${kbd([k.toUpperCase()])}</span></div>`).join('')}</section>
        <section><h4>Actions</h4>${ACTIONS.filter(a=>a.keys.length).map(a=>`<div class="ct-kbd-row"><span>${esc(a.label)}</span><span>${kbd(a.keys)}</span></div>`).join('')}
          <div class="ct-kbd-row"><span>Save (variables, docs editor)</span><span>${kbd([MOD,'S'])}</span></div>
          <div class="ct-kbd-row"><span>This help</span><span>${kbd(['?'])}</span></div>
          <div class="ct-kbd-row"><span>Close menus / editors</span><span>${kbd(['Esc'])}</span></div></section>
      </div><p class="hint">Single-key shortcuts work while the collection tab is open and you are not typing in a field.</p></div>
      <div class="mfoot"><button type="button" class="btn" data-close-modal>Close</button></div>`,'ct-kbd-modal');
  }
  function closeShortcuts(){ const m=document.getElementById('modal'); if(m&&m.classList.contains('ct-kbd-modal')) closeAppModal(); }
  document.addEventListener('keydown',e=>{
    const t=activeTab(); if(!t||t.kind!=='collection') return;
    const c=colById(t.collectionId); if(!c) return;
    const ov=document.getElementById('overlay');
    if(ov&&ov.classList.contains('show')){ const m=document.getElementById('modal'); if(m&&m.classList.contains('ct-kbd-modal')&&(e.key==='Escape'||e.key==='?')){ e.preventDefault(); e.stopPropagation(); closeShortcuts(); } return; }   // an app dialog is open
    if(document.querySelector('.ct-menu')) return;                                                     // a menu handles its own keys
    if(document.querySelector('.aew-tour')) return;                                                    // guided tour has the keys
    const el=e.target, typing=el&&(el.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
    const mod=e.ctrlKey||e.metaKey, k=e.key;
    let hit=null;
    if(mod&&!e.altKey&&!e.shiftKey&&k==='Enter'&&!typing) hit=ACTIONS.find(a=>a.id==='run');
    else if(mod&&e.shiftKey&&!e.altKey&&(k==='E'||k==='e')) hit=ACTIONS.find(a=>a.id==='export');
    else if(!mod&&!e.altKey&&!typing){
      if(k==='?'){ e.preventDefault(); e.stopPropagation(); showShortcuts(); return; }
      if(k==='F2') hit=ACTIONS.find(a=>a.id==='rename');
      else if(k==='/') hit=ACTIONS.find(a=>a.id==='search');
      else if(e.shiftKey&&(k==='N'||k==='n')) hit=ACTIONS.find(a=>a.id==='new-folder');
      else if(e.shiftKey&&(k==='R'||k==='r')) hit=ACTIONS.find(a=>a.id==='schedule');
      else if(e.shiftKey&&(k==='P'||k==='p')) hit=ACTIONS.find(a=>a.id==='perf');
      else if(!e.shiftKey&&(k==='n'||k==='N')) hit=ACTIONS.find(a=>a.id==='new-request');
      else if(!e.shiftKey&&(k==='e'||k==='E')) hit=ACTIONS.find(a=>a.id==='edit-docs');
      else if(!e.shiftKey){ const sk=SECTION_KEYS.find(([key])=>key===k.toLowerCase()); if(sk){ e.preventDefault(); e.stopPropagation(); t.ctab=sk[1]; render(t); save(); return; } }
    }
    if(hit){ e.preventDefault(); e.stopPropagation(); hit.run(t,c); }
  },true);

  /* -------------------------------------------- lazy variable warm-up */
  // V12 used to fetch /api/variables once for EVERY collection at startup. With seven collections
  // that produced seven identical-looking calls before the user did anything. Only warm the active
  // request/collection; other scopes are loaded on first use and deduplicated by VARS_INFLIGHT.
  (function warmActive(){
    let n=0;
    const iv=setInterval(()=>{
      const a=A();
      if(a&&Array.isArray(a.state.collections)){
        clearInterval(iv);
        const t=activeTab();
        const c=t&&t.kind==='collection'?colById(t.collectionId):(t&&t.savedId?collectionOfItem(t.savedId):null);
        if(c) loadVars(c.id);
      } else if(++n>200) clearInterval(iv);
    },100);
  })();
  // Variables edited in Workspace tools › Variables: refresh only the affected scope. A global
  // write invalidates all caches, but still performs at most one immediate GET for the active scope.
  if(window.jQuery){ jQuery(document).ajaxComplete((_e,_x,s)=>{
    if(!/^\/api\/variables/.test(String(s&&s.url||''))||String(s.type||'').toUpperCase()!=='POST') return;
    let payload={}; try{ payload=typeof s.data==='string'?JSON.parse(s.data):(s.data||{}); }catch(_){ }
    const a=A(), t=activeTab();
    const activeCollection=t&&t.kind==='collection'?colById(t.collectionId):(t&&t.savedId?collectionOfItem(t.savedId):null);
    if(payload.scope==='collection'&&payload.collectionId){
      VARS.delete(payload.collectionId);
      if(activeCollection&&String(activeCollection.id)===String(payload.collectionId)) loadVars(payload.collectionId,true);
    } else {
      VARS.clear();
      if(activeCollection) loadVars(activeCollection.id,true);
    }
  }); }

  /* ----------------------------------------------------------------- styles */
  function injectCss(){
    if(document.getElementById('ct-style')) return;
    const css=`
.ct-root{--ct-card:color-mix(in srgb,var(--bg2,var(--bg)) 70%,var(--bg));--ct-soft:color-mix(in srgb,var(--fg) 4%,transparent);--ct-r:10px;
  display:flex;flex-direction:column;min-height:100%;color:var(--fg);font-size:13px;background:var(--bg)}
/* header + tabs */
/* Never touch #specialPane's display: the workspace hides it with an inline display:none when a request
   tab is active, and a forced display here kept the collection page painted under the request (V21 bug). */
#specialPane:has(> .ct-root){padding:0!important;overflow:hidden!important}
.ct-root{height:100%;min-height:0;box-sizing:border-box}
.ct-head{display:flex;align-items:center;gap:10px;padding:14px 28px 10px;flex:none;background:var(--bg)}
.ct-head-ico{display:grid;place-items:center;width:30px;height:30px;border-radius:8px;background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--accent);flex:none}
.ct-head-ico svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8}
.ct-title{font-weight:650;font-size:16px;cursor:text;padding:3px 6px;border-radius:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ct-title:hover{background:var(--hover)}
.ct-rename{font-weight:600;font-size:15px;max-width:420px}
.ct-grow{flex:1}
/* The tab row scrolls sideways when the page is narrow, with a thin, visible scrollbar. It never
   scrolls vertically: the old -1px margin made it 1px taller than its box, which produced a squashed
   vertical scrollbar at the right end (the tiny ▲▼). */
.ct-tabs{display:flex;gap:4px;padding:0 24px 4px;border-bottom:1px solid var(--line);flex:none;background:var(--bg);overflow-x:auto;overflow-y:hidden;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--fg) 28%,transparent) transparent}
.ct-tabs::-webkit-scrollbar{height:6px}
.ct-tabs::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--fg) 25%,transparent);border-radius:6px}
.ct-tabs::-webkit-scrollbar-thumb:hover{background:color-mix(in srgb,var(--fg) 40%,transparent)}
.ct-tabs::-webkit-scrollbar-track{background:transparent}
.ct-tabs::-webkit-scrollbar-button{display:none;width:0;height:0}
.ct-tab{display:inline-flex;align-items:center;gap:6px;cursor:pointer;flex:none;white-space:nowrap}
.ct-dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--ok)}
.ct-body{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;scrollbar-gutter:stable}
.ct-body.fill{overflow:hidden}
/* buttons: the app's own .btn / .btn.primary / .mini (themed); only layout here */
.ct-btn{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;line-height:1.2}
.btn.ct-btn{min-height:32px;padding:6px 14px}
.mini.ct-btn{padding:4px 10px}
.ct-btn[disabled]{opacity:.5;cursor:default}
.ct-btn svg,.ct-icon svg,.ov-search svg,.ct-tree-row svg,.ov-empty-icon svg,.doc-add svg,.doc-h2 svg,.doc-toc-row svg,.ct-chip svg,.md-tool svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.ct-icon{display:inline-grid;place-items:center;width:26px;height:26px;border:0;border-radius:6px;background:transparent;color:var(--fg2);cursor:pointer}
.ct-icon:hover{background:var(--hover);color:var(--fg)}
.ct-link,.ct-link-btn{color:var(--accent);text-decoration:none;background:none;border:0;padding:0;font-size:12px;cursor:pointer}
.ct-link:hover,.ct-link-btn:hover{text-decoration:underline}
.ct-muted{color:var(--fg3);font-size:12px;line-height:1.5}
.ct-count{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 6px;border-radius:9px;background:var(--ct-soft);color:var(--fg3);font:600 11px/1 var(--sans,inherit);margin-left:4px}
.ct-meth{font:700 10.5px/1 var(--mono,monospace);min-width:40px;letter-spacing:.02em}
.doc-toc-row .ct-meth{min-width:34px;font-size:9.5px}
.ct-chip{display:inline-flex;align-items:center;gap:4px;font-size:10.5px;color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 35%,transparent);border-radius:9px;padding:1px 7px;white-space:nowrap}
.ct-chip.doc{color:var(--fg3);border-color:var(--line2,var(--line));padding:1px 5px}
.ct-skel{height:12px;border-radius:6px;background:linear-gradient(90deg,var(--ct-soft),color-mix(in srgb,var(--fg) 9%,transparent),var(--ct-soft));background-size:200% 100%;animation:ctSk 1.2s linear infinite;margin:8px 0}
.ct-skel.short{width:60%}
@keyframes ctSk{from{background-position:200% 0}to{background-position:0 0}}
/* cards */
.card{border:1px solid var(--line);border-radius:var(--ct-r);background:var(--ct-card);min-width:0}
.card-h{display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid color-mix(in srgb,var(--line) 70%,transparent)}
.card-h h3{margin:0;font-size:13px;font-weight:650;display:flex;align-items:center}
.card-h.sub{border-top:1px solid color-mix(in srgb,var(--line) 70%,transparent)}
.card-b{padding:14px 16px}
.card-b.flush{padding:6px}
/* overview: KPI strip + two columns, fills wide screens */
.ov{padding:22px 28px 44px;max-width:1680px;margin:0 auto;box-sizing:border-box;width:100%;display:flex;flex-direction:column;gap:20px}
.kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));border:1px solid var(--line);border-radius:var(--ct-r);background:var(--ct-card);overflow:hidden}
.kpi{display:flex;flex-direction:column;gap:4px;padding:14px 18px;color:var(--fg);text-decoration:none;border-right:1px solid color-mix(in srgb,var(--line) 70%,transparent);min-width:0}
.kpi:last-child{border-right:0}
a.kpi:hover{background:var(--ct-soft)}
.kpi-l{font-size:11px;font-weight:600;color:var(--fg3);text-transform:uppercase;letter-spacing:.05em}
.kpi-v{font-size:22px;font-weight:650;line-height:1.15;display:flex;align-items:center;min-height:26px}
.kpi-v .rn-status{font-size:15px}
.kpi-s{font-size:11.5px;color:var(--fg3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ov-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(320px,400px);gap:20px;align-items:start}
.ov-main,.ov-side{display:flex;flex-direction:column;gap:20px;min-width:0}
@media (max-width:1200px){.kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.kpi:nth-child(3n){border-right:0}.kpi:nth-child(-n+3){border-bottom:1px solid color-mix(in srgb,var(--line) 70%,transparent)}}
@media (max-width:1060px){.ov-grid{grid-template-columns:1fr}.ov-side{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:700px){.ov{padding:14px}.ov-side{grid-template-columns:1fr}.kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}
.ov-desc.clamp{max-height:320px;overflow:hidden}.ov-desc.clamp.over{-webkit-mask-image:linear-gradient(#000 78%,transparent);mask-image:linear-gradient(#000 78%,transparent)}
.ov-more{margin-top:8px}.ov-more[hidden]{display:none}
#specialPane:has(> .ct-root){padding:0!important}
.ov-empty{display:flex;align-items:center;gap:16px}
.ov-empty b{font-size:13.5px}.ov-empty p{margin:4px 0 0;color:var(--fg3);line-height:1.5;font-size:12.5px}
.ov-empty>div:nth-child(2){flex:1}
.ov-empty-icon{display:grid;place-items:center;width:40px;height:40px;border-radius:10px;background:var(--ct-soft);color:var(--fg3);flex:none}
.ov-empty-icon svg{width:20px;height:20px}
.ov-empty-small{color:var(--fg3);font-size:12.5px;line-height:1.55}.ov-empty-small.center{text-align:center;padding:22px 8px}
.ov-empty-small a{color:var(--accent)}
.ov-search{position:relative;display:flex;align-items:center;width:min(320px,50%)}
.ov-search svg{position:absolute;left:9px;color:var(--fg3);pointer-events:none}
.ov-search input{width:100%;height:32px;padding-left:30px!important;box-sizing:border-box}
.ov-facts{display:grid;grid-template-columns:max-content 1fr;gap:10px 16px;margin:0;padding:14px 16px;font-size:12.5px}
.ov-facts dt{color:var(--fg3)}.ov-facts dd{margin:0;min-width:0;overflow:hidden;text-overflow:ellipsis}
.ov-facts a{color:var(--fg);text-decoration:none;border-bottom:1px dashed var(--line2,var(--line))}.ov-facts a:hover{color:var(--accent)}
.ov-chart{display:flex;align-items:flex-end;gap:4px;height:96px;padding:4px 2px 0;border-bottom:1px solid var(--line)}
.ov-bar{flex:1;max-width:28px;min-width:6px;height:var(--h);border:0;border-radius:4px 4px 0 0;background:var(--fg3);opacity:.85;cursor:pointer;padding:0}
.ov-bar:hover{opacity:1;outline:2px solid color-mix(in srgb,var(--fg) 30%,transparent)}
.ov-bar.ok{background:var(--ok)}.ov-bar.bad{background:var(--err)}.ov-bar.warn{background:var(--warn,#d9a400)}.ov-bar.run{background:var(--accent)}
.ov-chart-legend{display:flex;align-items:center;gap:14px;margin-top:8px;font-size:11.5px;color:var(--fg3)}
.ov-chart-legend i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px;vertical-align:0}
.ov-chart-legend i.ok{background:var(--ok)}.ov-chart-legend i.bad{background:var(--err)}.ov-chart-legend i.warn{background:var(--warn,#d9a400)}
/* request list */
.ct-reqs{display:flex;flex-direction:column;max-height:520px;overflow:auto}
.ct-tree-row{display:flex;align-items:center;gap:10px;width:100%;border:0;background:transparent;color:var(--fg);text-align:left;padding:7px 10px 7px calc(10px + var(--d,0) * 18px);border-radius:7px;font-size:12.5px;cursor:pointer;min-height:36px}
.ct-tree-row:hover{background:var(--hover)}
.ct-tree-row.folder{color:var(--fg2);font-weight:600;min-height:32px}
.ct-tree-row.folder>svg:first-child{transition:transform .15s;color:var(--fg3)}
.ct-folder.open>.ct-tree-row.folder>svg:first-child{transform:rotate(90deg)}
.ct-tree-main{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
.ct-tree-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ct-tree-url{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--fg3);font:10.5px/1.3 var(--mono,monospace)}
/* timeline */
.ov-timeline{list-style:none;margin:0;padding:0;position:relative}
.ov-timeline::before{content:"";position:absolute;left:11px;top:26px;bottom:8px;width:1px;background:var(--line)}
.ov-tl-day{font-size:11px;font-weight:650;color:var(--fg3);text-transform:uppercase;letter-spacing:.05em;margin:12px 0 6px 32px}
.ov-tl-day:first-child{margin-top:0}
.ov-tl-item{display:flex;gap:10px;padding:5px 0;position:relative}
.ov-tl-dot{flex:none;display:grid;place-items:center;width:23px;height:23px;border-radius:50%;font:700 12px/1 var(--sans,inherit);background:var(--ct-card);border:1px solid var(--line);position:relative;z-index:1}
.ov-tl-dot.add{color:var(--ok);border-color:color-mix(in srgb,var(--ok) 45%,transparent);background:color-mix(in srgb,var(--ok) 12%,var(--ct-card))}
.ov-tl-dot.edit{color:var(--warn,#d9a400);border-color:color-mix(in srgb,var(--warn,#d9a400) 45%,transparent);background:color-mix(in srgb,var(--warn,#d9a400) 12%,var(--ct-card))}
.ov-tl-dot.del{color:var(--err);border-color:color-mix(in srgb,var(--err) 45%,transparent);background:color-mix(in srgb,var(--err) 12%,var(--ct-card))}
.ov-tl-dot.ren{color:var(--accent);border-color:color-mix(in srgb,var(--accent) 45%,transparent);background:color-mix(in srgb,var(--accent) 12%,var(--ct-card))}
.ov-tl-main{min-width:0;flex:1;display:flex;flex-direction:column;gap:3px;padding-top:2px}
.ov-tl-title{font-size:12.5px;line-height:1.4;overflow-wrap:anywhere}
.ov-tl-meta{font-size:11px;color:var(--fg3)}
.chg-verb{font-weight:650}.chg-verb.add{color:var(--ok)}.chg-verb.edit{color:var(--warn,#d9a400)}.chg-verb.del{color:var(--err)}.chg-verb.ren{color:var(--accent)}
.chg-chips{display:flex;flex-wrap:wrap;gap:4px}
.chg-chip{font-size:10.5px;color:var(--fg2);background:var(--ct-soft);border-radius:4px;padding:1px 6px}
.chg-sub{font-size:11.5px;color:var(--fg3);display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden}
.chg-sub code{font:11px var(--mono,monospace);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* environments, lists */
.ct-env{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:7px}
.ct-env:hover{background:var(--hover)}
.ct-env-dot{width:7px;height:7px;border-radius:50%;background:var(--line2,var(--line));flex:none}
.ct-env.active .ct-env-dot{background:var(--ok)}
.ct-env.active .ct-env-name{color:var(--fg);font-weight:650}
.ct-env.missing .ct-env-name{color:var(--fg3);text-decoration:line-through}
.ct-env-name{border:0;background:transparent;color:var(--fg2);cursor:pointer;padding:2px 0;font-size:12.5px}
.ct-badge{font-size:9.5px;letter-spacing:.05em;color:var(--fg3);border:1px solid var(--line2,var(--line));border-radius:3px;padding:1px 5px}
.ct-env-acts{display:none;gap:2px}
.ct-env:hover .ct-env-acts,.ct-env:focus-within .ct-env-acts{display:inline-flex}
.ct-env-acts button{border:0;background:transparent;color:var(--fg3);font-size:11px;cursor:pointer;padding:2px 6px;border-radius:4px}
.ct-env-acts button:hover{color:var(--fg);background:var(--ct-soft)}
.ct-li{display:flex;align-items:center;gap:8px;padding:4px 0;font-size:12px;min-width:0}
.ct-li code{font:11.5px var(--mono,monospace);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ct-dot2{width:7px;height:7px;border-radius:50%;background:var(--fg3);flex:none}.ct-dot2.on{background:var(--ok)}
/* markdown body */
.md-body{line-height:1.65;color:var(--fg);font-size:13.5px;overflow-wrap:anywhere}
.md-body>:first-child{margin-top:0}.md-body>:last-child{margin-bottom:0}
.md-body h1{font-size:22px;margin:.9em 0 .4em;font-weight:650}.md-body h2{font-size:18px;margin:.9em 0 .4em;font-weight:650;padding-bottom:.25em;border-bottom:1px solid var(--line)}
.md-body h3{font-size:15px;margin:.9em 0 .35em;font-weight:650}.md-body h4{font-size:13.5px;margin:.8em 0 .3em;font-weight:650}
.md-body p{margin:.55em 0}.md-body ul,.md-body ol{margin:.5em 0;padding-left:1.5em}.md-body ul{list-style:disc}.md-body ol{list-style:decimal}.md-body ul ul{list-style:circle}
.md-body li{margin:.2em 0}.md-body li.task{list-style:none;margin-left:-1.3em}.md-body li.task input{margin:0 6px 0 0;vertical-align:-1px}
.md-body a{color:var(--accent)}
.md-body code{font:12px var(--mono,monospace);background:var(--ct-soft);padding:1px 5px;border-radius:4px}
.md-body blockquote{margin:.7em 0;padding:4px 14px;border-left:3px solid color-mix(in srgb,var(--accent) 55%,transparent);color:var(--fg2);background:var(--ct-soft);border-radius:0 6px 6px 0}
.md-body hr{border:0;border-top:1px solid var(--line);margin:1.2em 0}
.md-body img{max-width:100%;border-radius:6px}
.md-code{margin:.7em 0;padding:10px 12px;border-radius:7px;background:var(--bg);border:1px solid var(--line);overflow:auto;font:12px/1.55 var(--mono,monospace);position:relative;white-space:pre}
.md-code code{background:none;padding:0;font:inherit}
.md-code[data-lang]::before{content:attr(data-lang);position:absolute;top:4px;right:8px;font:10px var(--sans,inherit);color:var(--fg3);text-transform:uppercase}
.md-table{overflow:auto;margin:.7em 0}.md-table table{border-collapse:collapse;font-size:12.5px;min-width:60%}
.md-table th,.md-table td{border:1px solid var(--line);padding:6px 10px}.md-table th{background:var(--ct-soft);font-weight:600}
.md-empty{color:var(--fg3)}
/* markdown editor */
.md-ed{border:1px solid var(--line2,var(--line));border-radius:9px;background:var(--bg);overflow:hidden;display:flex;flex-direction:column}
.md-ed:focus-within{border-color:color-mix(in srgb,var(--accent) 55%,var(--line))}
.md-bar{display:flex;align-items:center;gap:2px;padding:6px 8px;border-bottom:1px solid var(--line);background:var(--ct-soft);flex-wrap:wrap}
.md-tool{display:inline-grid;place-items:center;min-width:28px;height:28px;border:0;border-radius:6px;background:transparent;color:var(--fg2);cursor:pointer;font-size:13px}
.md-tool:hover{background:var(--hover);color:var(--fg)}
.md-sep{width:1px;height:18px;background:var(--line);margin:0 4px}
.md-modes{display:inline-flex;gap:4px;flex:none;flex-wrap:wrap}
.ct-seg{display:inline-flex;align-items:center;gap:6px;cursor:pointer}
.md-panes{display:grid;grid-template-columns:1fr 1fr;min-height:260px}
.md-ed.mode-write .md-panes,.md-ed.mode-preview .md-panes{grid-template-columns:1fr}
.md-ed.mode-write .md-preview,.md-ed.mode-preview .md-input{display:none}
.md-input{border:0;outline:0;resize:vertical;min-height:260px;padding:14px 16px;background:transparent;color:var(--fg);font:13px/1.6 var(--mono,monospace);tab-size:2}
.md-ed.mode-split .md-input{border-right:1px solid var(--line)}
.md-preview{padding:14px 18px;overflow:auto;max-height:560px}
.md-foot{display:flex;align-items:center;gap:8px;padding:8px 10px;border-top:1px solid var(--line);font-size:11.5px;color:var(--fg3);flex-wrap:wrap}
.md-foot kbd{font:10.5px var(--mono,monospace);border:1px solid var(--line2,var(--line));border-bottom-width:2px;border-radius:4px;padding:0 4px;background:var(--bg)}
.md-count b{color:var(--warn,#d9a400);font-weight:600}
@media (max-width:900px){.md-ed.mode-split .md-panes{grid-template-columns:1fr}.md-ed.mode-split .md-input{border-right:0;border-bottom:1px solid var(--line)}}
/* documentation */
.doc{display:grid;grid-template-columns:260px minmax(0,1fr);height:100%;min-height:0}
.doc-toc{height:100%;min-height:0;display:flex;flex-direction:column;box-sizing:border-box}
.doc-toc .ov-search{width:auto;flex:none;margin:16px 12px 10px 16px}            /* pinned: only the list below scrolls */
.doc-toc-list{flex:1 1 auto;min-height:0;overflow-y:auto;padding:0 10px 24px 16px;display:flex;flex-direction:column;gap:1px;scrollbar-gutter:stable}
.doc-toc-row{display:flex;align-items:center;gap:8px;padding:6px 8px 6px calc(8px + var(--d,0) * 14px);border-radius:6px;color:var(--fg2);text-decoration:none;font-size:12.5px;min-width:0;border-left:2px solid transparent}
.doc-toc-row span:last-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.doc-toc-row:hover{background:var(--hover);color:var(--fg)}
.doc-toc-row.on{background:color-mix(in srgb,var(--accent) 11%,transparent);color:var(--fg);border-left-color:var(--accent)}
.doc-toc-row.intro{font-weight:650;color:var(--fg)}.doc-toc-row.folder{font-weight:600;color:var(--fg);margin-top:6px}
.doc-toc-row .ct-meth{min-width:38px;font-size:9.5px}
.doc-main{padding:28px 40px 120px;border-left:1px solid var(--line);min-width:0;height:100%;overflow-y:auto;overflow-x:hidden;box-sizing:border-box;scrollbar-gutter:stable}
.doc-main>*{max-width:1400px;margin-left:auto;margin-right:auto}
.doc-intro{padding-bottom:28px;scroll-margin-top:16px}
.doc-h1{font-size:28px;font-weight:700;margin:0 0 10px;letter-spacing:-.01em}
.doc-meta{display:flex;flex-wrap:wrap;gap:18px;margin:0 0 18px;color:var(--fg3);font-size:12px}
.doc-meta span{display:inline-flex;align-items:center;gap:6px}.doc-meta b{color:var(--fg2)}
.doc-meta svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.8}
.doc-folder{margin-top:36px;padding:18px 0 4px;border-top:2px solid var(--line);scroll-margin-top:16px}
.doc-h2{display:flex;align-items:center;gap:8px;font-size:20px;font-weight:650;margin:0 0 8px}
.doc-req{margin-top:20px;padding:22px 24px 24px;border:1px solid var(--line);border-radius:12px;background:var(--ct-card);scroll-margin-top:16px}
.doc-req-h{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.doc-req-title{min-width:0}
.doc-req-title h3{margin:0;font-size:16px;font-weight:650;overflow-wrap:anywhere}
.doc-crumb{font-size:11.5px;color:var(--fg3);margin-top:2px}.doc-crumb span{opacity:.6;margin:0 2px}
.doc-meth{flex:none;font:700 11px/1 var(--mono,monospace);color:var(--m);background:color-mix(in srgb,var(--m) 14%,transparent);padding:6px 8px;border-radius:6px;min-width:42px;text-align:center}
.doc-url{display:flex;align-items:center;gap:6px;padding:8px 8px 8px 14px;border:1px solid var(--line);border-radius:8px;background:var(--bg);margin-bottom:18px}
.doc-url code{flex:1;font:12.5px/1.5 var(--mono,monospace);overflow-wrap:anywhere;color:var(--fg)}
.doc-var{color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,transparent);border-radius:4px;padding:0 2px}
.doc-var.missing{color:var(--err);background:color-mix(in srgb,var(--err) 10%,transparent)}
.doc-url-empty{color:var(--fg3);font-family:var(--sans,inherit);font-style:italic}
.doc-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(340px,46%);gap:28px;align-items:start}
@media (max-width:1180px){.doc-cols{grid-template-columns:1fr}}
@media (max-width:900px){.doc{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr)}.doc-toc{height:auto;max-height:240px;border-bottom:1px solid var(--line)}.doc-main{padding:20px;border-left:0}}
.doc-left{display:flex;flex-direction:column;gap:18px;min-width:0}
.doc-right{position:sticky;top:16px;display:flex;flex-direction:column;gap:14px;min-width:0}
.doc-desc{position:relative;cursor:text;border-radius:8px;padding:8px 10px;margin:-8px -10px 0;border:1px solid transparent}
.doc-desc:hover{border-color:var(--line);background:var(--ct-soft)}
.doc-desc-edit{position:absolute;top:6px;right:8px;display:none;align-items:center;gap:4px;font-size:11.5px;color:var(--fg3)}
.doc-desc-edit svg{width:12px;height:12px;fill:none;stroke:currentColor;stroke-width:1.8}
.doc-desc:hover .doc-desc-edit{display:inline-flex}
.doc-add{align-self:flex-start;display:inline-flex;align-items:center;gap:6px;border:0;background:transparent;color:var(--fg3);padding:2px 0;cursor:pointer;font-size:12.5px}
.doc-add:hover{color:var(--accent)}
.doc-intro .doc-add{border:1px dashed var(--line2,var(--line));border-radius:8px;padding:10px 14px}
.doc-sec h4{display:flex;align-items:center;gap:8px;margin:0 0 8px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--fg3)}
.doc-sec h4 span{font-weight:600;text-transform:none;letter-spacing:0;color:var(--fg3);background:var(--ct-soft);border-radius:8px;padding:0 6px}
.doc-auth{display:flex;align-items:center;gap:8px;font-size:13px}
.doc-kv{border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--bg)}
.doc-kv-row{display:grid;grid-template-columns:minmax(120px,32%) minmax(0,1fr);gap:16px;padding:9px 14px;font-size:12.5px;border-top:1px solid color-mix(in srgb,var(--line) 60%,transparent)}
.doc-kv-row:first-child{border-top:0}.doc-kv-row.off{opacity:.55}
.doc-k{font-weight:600;overflow-wrap:anywhere;display:flex;flex-direction:column;gap:2px}.doc-k em{font-style:normal;font-weight:400;font-size:10.5px;color:var(--fg3)}
.doc-v{min-width:0}.doc-v code{font:12px var(--mono,monospace);color:var(--fg);overflow-wrap:anywhere}
.doc-v p{margin:3px 0 0;color:var(--fg3);font-size:12px}
.doc-ex{border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--bg)}
.doc-ex-h{display:flex;align-items:center;gap:8px;padding:8px 10px 8px 14px;border-bottom:1px solid var(--line);font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--fg3);background:var(--ct-soft)}
.md-modes.sm .ct-seg{padding:2px 8px;font-size:11px;text-transform:none;letter-spacing:0}
.doc-ex .doc-pre{margin:0;border:0;border-radius:0;max-height:340px}
.doc-code{white-space:pre-wrap;word-break:break-all}
.doc-ex-body{padding:10px 14px}
.doc-ex-meta{display:flex;align-items:center;gap:12px;padding:8px 14px;font-size:12px;color:var(--fg3);border-bottom:1px solid color-mix(in srgb,var(--line) 60%,transparent)}
.doc-status{font:700 11.5px var(--mono,monospace);padding:2px 7px;border-radius:5px}
.doc-status.ok{color:var(--ok);background:color-mix(in srgb,var(--ok) 13%,transparent)}
.doc-status.warn{color:var(--warn,#d9a400);background:color-mix(in srgb,var(--warn,#d9a400) 13%,transparent)}
.doc-status.bad{color:var(--err);background:color-mix(in srgb,var(--err) 13%,transparent)}
.doc-ex-empty{padding:16px 14px;color:var(--fg3);font-size:12.5px;line-height:1.5}
.doc-more{margin:6px 14px 10px}
.doc-pre{max-height:420px}
/* docs: readable tables + syntax colours */
.doc-kv-row{grid-template-columns:minmax(140px,30%) minmax(0,1fr)!important;align-items:start}
.doc-k{color:var(--fg);font-weight:600;font-size:12.5px}
.doc-sens{display:inline-flex;align-items:center;gap:4px;color:var(--warn,#d9a400)!important;font-size:10.5px}
.doc-sens svg{width:11px;height:11px;fill:none;stroke:currentColor;stroke-width:2}
.doc-v code{color:var(--fg2)!important;font-size:12px;line-height:1.55;word-break:break-all}
.doc-v.long code{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.doc-v.long.open code{display:block;-webkit-line-clamp:unset}
.doc-v-more{display:block;margin-top:4px;font-size:11.5px}
.doc-kv-toggle{display:block;width:100%;border:0;border-top:1px solid color-mix(in srgb,var(--line) 60%,transparent);background:var(--ct-soft);color:var(--accent);padding:7px 14px;font-size:12px;text-align:left;cursor:pointer}
.doc-kv-toggle:hover{background:var(--hover)}
.doc-reveal{margin-left:auto;text-transform:none;letter-spacing:0;font-weight:500}
.doc-qk{color:var(--fg2)}
.dk-key{color:var(--accent)}.dk-str{color:var(--ok)}.dk-num{color:var(--warn,#d9a400)}.dk-lit{color:var(--post,#c792ea)}
.dk-cmd{color:var(--post,#c792ea);font-weight:700}.dk-flag{color:var(--fg3)}.dk-q{color:var(--fg3)}.dk-cont{color:var(--fg3)}
.dk-method{color:var(--accent);font-weight:700}
.dk-hname{color:var(--accent)}.dk-hval{color:var(--fg)}
.dk-var{color:var(--put,#58a6ff);background:color-mix(in srgb,var(--put,#58a6ff) 12%,transparent);border-radius:3px}
.doc-ex .doc-pre code,.doc-sec .doc-pre code{color:var(--fg2)}
/* changelog */
.chg{padding:24px 28px 60px;max-width:1440px;margin:0 auto;width:100%;box-sizing:border-box}
.chg-head{display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap}
.chg-title h2{margin:0;font-size:22px;font-weight:650}.chg-title p{margin:6px 0 0;color:var(--fg3);font-size:13px}
.chg-search{width:280px}
.chg-filters{display:flex;gap:6px;flex-wrap:wrap;margin:18px 0 6px}
.chg-pill span{font-size:11px;opacity:.75;margin-left:2px}
.chg-day{margin-top:22px}
.chg-day-h{display:flex;align-items:baseline;gap:10px;padding:0 0 10px;border-bottom:1px solid var(--line);margin-bottom:4px}
.chg-day-h span:first-child{font-size:13.5px;font-weight:650}
.chg-day-n{font-size:12px;color:var(--fg3)}
.chg-item{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:14px;padding:16px 10px;border-bottom:1px solid color-mix(in srgb,var(--line) 55%,transparent);border-radius:8px}
.chg-item:hover{background:var(--ct-soft)}
.chg-avatar{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;color:#fff;font:600 12.5px/1 var(--sans,inherit)}
.chg-main{min-width:0;display:flex;flex-direction:column;gap:7px}
.chg-line{font-size:14px;line-height:1.45;overflow-wrap:anywhere;display:flex;align-items:center;flex-wrap:wrap;gap:5px}
.chg-verb{font-weight:600}.chg-verb.add{color:var(--ok)}.chg-verb.edit{color:var(--warn,#d9a400)}.chg-verb.del{color:var(--err)}.chg-verb.ren{color:var(--accent)}
.chg-type{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;font-size:11px;margin-left:2px;background:var(--ct-soft)}
.chg-type.add{color:var(--ok)}.chg-type.edit{color:var(--warn,#d9a400)}.chg-type.del{color:var(--err)}.chg-type.ren{color:var(--accent)}
.chg-sub{display:flex;align-items:center;gap:14px;flex-wrap:wrap;font-size:12.5px;color:var(--fg3)}
.chg-req{display:inline-flex;align-items:center;gap:8px;min-width:0;max-width:100%}
.chg-req code{font:12px var(--mono,monospace);color:var(--fg2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:720px}
.chg-path{display:inline-flex;align-items:center;gap:5px}.chg-path svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.8}
.chg-note{font-style:italic}
.chg-chips{display:flex;gap:6px;flex-wrap:wrap}
.chg-toggle{align-self:flex-start;font-size:12.5px}
.chg-side{display:flex;flex-direction:column;align-items:flex-end;gap:4px;font-size:12.5px;white-space:nowrap}
.chg-side time{color:var(--fg2);font-weight:500}
.chg-diff{display:flex;flex-direction:column;gap:10px;margin-top:4px}
.chg-more{text-align:center;padding:18px}.chg-end{text-align:center;padding:22px;color:var(--fg3);font-size:12px}
.cl-chip{font-size:11.5px;color:var(--fg2);background:var(--ct-soft);border:1px solid color-mix(in srgb,var(--line) 70%,transparent);border-radius:5px;padding:2px 8px}
.chg-field{border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--bg)}
.chg-field-h{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--fg3);padding:7px 12px;background:var(--ct-soft);border-bottom:1px solid var(--line)}
.chg-inline{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 12px;font:12.5px var(--mono,monospace)}
.chg-del{background:color-mix(in srgb,var(--err) 14%,transparent);color:var(--fg);text-decoration:line-through;text-decoration-color:color-mix(in srgb,var(--err) 60%,transparent);padding:1px 6px;border-radius:4px;overflow-wrap:anywhere}
.chg-ins{background:color-mix(in srgb,var(--ok) 15%,transparent);padding:1px 6px;border-radius:4px;overflow-wrap:anywhere}
.chg-arrow{color:var(--fg3)}
.chg-lines{max-height:420px;overflow:auto;font:12.5px/1.6 var(--mono,monospace);padding:4px 0}
.chg-dl{display:flex;gap:10px;padding:0 12px;white-space:pre-wrap;overflow-wrap:anywhere}
.chg-dl.ins{background:color-mix(in srgb,var(--ok) 13%,transparent)}.chg-dl.del{background:color-mix(in srgb,var(--err) 13%,transparent)}
.chg-dl.fold{color:var(--fg3);font-family:var(--sans,inherit);font-size:11.5px;background:var(--ct-soft);padding:3px 12px}
.chg-sign{flex:none;width:10px;color:var(--fg3);user-select:none}.chg-dl.ins .chg-sign{color:var(--ok)}.chg-dl.del .chg-sign{color:var(--err)}
.chg-dl code{background:none;font:inherit}
@media (max-width:760px){.chg-item{grid-template-columns:30px minmax(0,1fr)}.chg-side{grid-column:2;flex-direction:row;align-items:center}}
/* runs */
.rn{padding:20px 28px 48px;width:100%;box-sizing:border-box}
.rn-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.rn-views .ct-seg{padding:6px 14px;font-size:12.5px}
.rn-n{font-size:10.5px;color:var(--fg3);font-weight:600}.rn-n:empty{display:none}
.rn-lead{color:var(--fg3);margin:12px 0 14px;font-size:12.5px}
.rn-filters{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.rn-filter{display:inline-flex;align-items:center;gap:8px;font-size:12.5px}
.rn-filter-l{color:var(--fg3)}
.rn-filter .cselect-btn{min-width:140px;padding:5px 10px;font-size:12.5px}
.rn-filter.on .cselect-btn{border-color:var(--accent)}
.rn-table-wrap{border:1px solid var(--line);border-radius:10px;overflow:auto;background:var(--ct-card)}
.rn-table{width:100%;border-collapse:collapse;font-size:12.5px;min-width:960px}
.rn-table th{position:sticky;top:0;text-align:left;font-weight:600;color:var(--fg2);padding:10px 14px;border-bottom:1px solid var(--line);background:var(--ct-card);white-space:nowrap;font-size:12px}
.rn-table td{padding:10px 14px;border-bottom:1px solid color-mix(in srgb,var(--line) 55%,transparent);white-space:nowrap;vertical-align:middle}
.rn-table tbody tr{cursor:pointer}.rn-table tbody tr:hover{background:var(--hover)}.rn-table tbody tr:last-child td{border-bottom:0}
.rn-table tbody tr:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.rn-table .n{text-align:right;font-variant-numeric:tabular-nums}
.rn-table td.ok{color:var(--ok)}.rn-table td.bad{color:var(--err)}
.rn-when{display:flex;flex-direction:column;gap:1px}.rn-when small,.rn-env{color:var(--fg3);font-size:11px}
.rn-src{display:block}.rn-env{display:block}
.rn-status{display:inline-flex;align-items:center;gap:6px;font-size:12px}
.rn-status i{width:8px;height:8px;border-radius:50%;background:var(--fg3)}
.rn-status.ok i{background:var(--ok)}.rn-status.bad i{background:var(--err)}.rn-status.warn i{background:var(--warn,#d9a400)}
.rn-status.run i{background:var(--accent);animation:rnPulse 1s ease-in-out infinite}
@keyframes rnPulse{50%{opacity:.35}}
.rn-comment{max-width:260px;min-width:140px;white-space:normal!important}
.rn-comment-text{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:240px}
.rn-comment-add{color:var(--fg3);opacity:0}.rn-table tr:hover .rn-comment-add{opacity:1}
.rn-comment-input{width:100%;height:28px;box-sizing:border-box}
.rn-empty{display:flex;flex-direction:column;align-items:center;gap:8px;padding:44px 16px;text-align:center;color:var(--fg3)}
.rn-empty svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:1.6}
.rn-empty b{color:var(--fg);font-size:14px}.rn-empty.small{flex-direction:row;justify-content:center;padding:26px}
.rn-mon-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;margin-bottom:16px}
.rn-mon{border:1px solid var(--line);border-radius:10px;background:var(--ct-card);padding:12px 14px;display:flex;flex-direction:column;gap:5px}
.rn-mon.off{opacity:.75}
.rn-mon-h{display:flex;align-items:center;gap:8px}
.rn-mon-meta{color:var(--fg3);font-size:12px}
.rn-mon-act{margin-top:4px}
.rn-switch{position:relative;width:32px;height:18px;flex:none;cursor:pointer}
.rn-switch input{opacity:0;position:absolute;inset:0;margin:0;cursor:pointer}
.rn-switch span{position:absolute;inset:0;border-radius:9px;background:var(--line2,var(--line));transition:background .15s;pointer-events:none}
.rn-switch span::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;transition:transform .15s}
.rn-switch input:checked+span{background:var(--ok)}.rn-switch input:checked+span::after{transform:translateX(14px)}
/* settings pages: Authorization / Scripts / Variables */
.sec-page{padding:24px 28px 48px;max-width:1440px;margin:0 auto;box-sizing:border-box;width:100%;display:flex;flex-direction:column;gap:20px}
.sec-intro h2{margin:0;font-size:20px;font-weight:650}.sec-intro p{margin:6px 0 0;color:var(--fg3);font-size:13px;line-height:1.55;max-width:860px}
.sec-intro code,.au-desc code,.sc-foot code,.vr-hint code,.ct-muted code{font:12px var(--mono,monospace);background:var(--ct-soft);padding:1px 5px;border-radius:4px}
/* authorization */
.au-grid{display:grid;grid-template-columns:minmax(260px,360px) minmax(0,1fr);gap:20px;align-items:start}
@media (max-width:900px){.au-grid{grid-template-columns:1fr}}
.au-type .cselect,.au-type select{width:100%}
.au-desc{margin:14px 0 8px;line-height:1.6;color:var(--fg2);font-size:13px}
.au-field{display:grid;grid-template-columns:120px minmax(0,1fr);align-items:center;gap:14px;margin-bottom:12px}
.au-field label{color:var(--fg2);font-size:13px}
.au-input{display:flex;align-items:center;gap:6px;min-width:0}
.au-input .field,.au-input .cselect{flex:1;min-width:0}
.au-input .field{height:34px;box-sizing:border-box;font-family:var(--mono,monospace);font-size:12.5px}
.au-sub{margin:18px 0 8px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--fg3)}
.au-prev{margin:0;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--bg);font:12.5px/1.6 var(--mono,monospace);white-space:pre-wrap;overflow-wrap:anywhere}
.au-prev b{color:var(--accent);font-weight:600}
.au-fetch{gap:10px!important;flex-wrap:wrap}
.au-fetch-status{font-size:12px;color:var(--fg3)}.au-fetch-status.ok{color:var(--ok)}.au-fetch-status.bad{color:var(--err)}
.au-prev-empty{color:var(--fg3);font-size:12.5px;padding:6px 0}
.au-warn{margin-top:8px;color:var(--warn,#d9a400);font-size:12px}
.au-row{display:flex;align-items:center;gap:10px;padding:8px 14px;border-top:1px solid color-mix(in srgb,var(--line) 55%,transparent)}
.au-row:first-child{border-top:0}.au-row:hover{background:var(--ct-soft)}
.au-name{border:0;background:transparent;color:var(--fg);cursor:pointer;font-size:13px;padding:0;text-align:left;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.au-name:hover{color:var(--accent)}
.au-own{font-size:12px;color:var(--fg3)}
/* scripts */
.sc-grid{display:grid;grid-template-columns:220px minmax(0,1fr) 260px;gap:20px;align-items:stretch;min-height:480px}
@media (max-width:1180px){.sc-grid{grid-template-columns:200px minmax(0,1fr)}.sc-snips{grid-column:1/-1}}
@media (max-width:760px){.sc-grid{grid-template-columns:1fr}}
.sc-nav{display:flex;flex-direction:column;padding:6px;gap:4px;align-self:start}
.sc-nav-item{display:grid;gap:2px;text-align:left;border:1px solid transparent;background:transparent;color:var(--fg2);padding:10px 12px;border-radius:8px;cursor:pointer}
.sc-nav-item:hover{background:var(--hover);color:var(--fg)}
.sc-nav-item.on{background:color-mix(in srgb,var(--accent) 12%,transparent);border-color:color-mix(in srgb,var(--accent) 35%,transparent);color:var(--fg)}
.sc-nav-t{display:flex;align-items:center;gap:6px;font-weight:600;font-size:13px}
.sc-nav-s{font-size:11.5px;color:var(--fg3)}.sc-nav-n{font-size:11px;color:var(--fg3)}
.sc-editor{display:flex;flex-direction:column;min-height:480px;overflow:hidden}
.sc-state{font-size:11.5px;color:var(--ok)}.sc-state.busy{color:var(--fg3)}
.sc-code{flex:1;display:flex;flex-direction:column;min-height:440px;padding:10px;box-sizing:border-box}
.sc-code .editor.sc-ed{flex:1;height:auto;min-height:420px;max-height:none;resize:none}
.sc-gutter{flex:none;width:44px;padding:12px 8px 12px 0;text-align:right;color:var(--fg3);font:12.5px/1.6 var(--mono,monospace);white-space:pre;overflow:hidden;user-select:none;border-right:1px solid color-mix(in srgb,var(--line) 70%,transparent);background:var(--ct-soft);box-sizing:border-box}
.sc-input{flex:1;min-width:0;border:0;outline:0;resize:none;padding:12px 14px;background:transparent;color:var(--fg);font:12.5px/1.6 var(--mono,monospace);tab-size:2;white-space:pre;overflow:auto;min-height:420px}
.sc-foot{padding:8px 14px;border-top:1px solid var(--line);font-size:11.5px;color:var(--fg3)}
.sc-snips{display:flex;flex-direction:column;align-self:start;max-height:560px}
.sc-snip-list{display:flex;flex-direction:column;padding:6px;overflow:auto}
.sc-snip{text-align:left;border:0;background:transparent;color:var(--accent);padding:7px 10px;border-radius:6px;cursor:pointer;font-size:12.5px}
.sc-snip:hover{background:var(--hover)}
/* variables */
.vr-search{width:220px}
.vr-state{font-size:12px;color:var(--fg3);white-space:nowrap;flex:none}.vr-state.dirty{color:var(--warn,#d9a400)}
.vr-table{width:100%;border-collapse:collapse;font-size:13px;table-layout:fixed}
.vr-table .iv-differs{color:var(--fg3);font-style:italic}
.vr-table th{text-align:left;font-weight:600;color:var(--fg3);font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;padding:10px 12px;border-bottom:1px solid var(--line)}
.vr-table td{padding:0;border-bottom:1px solid color-mix(in srgb,var(--line) 55%,transparent);vertical-align:middle}
.vr-table td+td{border-left:1px solid color-mix(in srgb,var(--line) 45%,transparent)}
.vr-table tr:hover td{background:var(--ct-soft)}
.vr-table tr.off .vr-in{opacity:.5;text-decoration:line-through}
.vr-table tr.new .vr-in::placeholder{color:var(--fg3)}
.vr-chk{width:44px;text-align:center}.vr-type{width:110px}.vr-use{width:110px}.vr-del{width:44px;text-align:center}
.vr-table td.vr-type,.vr-table td.vr-use{padding:0 10px}
.vr-in{width:100%;box-sizing:border-box;height:38px;border:0;outline:0;background:transparent;color:var(--fg);padding:0 12px;font-size:13px}
.vr-in.mono{font-family:var(--mono,monospace);font-size:12.5px}
.vr-in:focus{background:var(--input,var(--bg));box-shadow:inset 0 0 0 1px var(--accent)}
.vr-val{display:flex;align-items:center}.vr-val .ct-icon{margin-right:6px}
.vr-hint{margin:0}
/* actions menu + shortcut sheet */
.ct-more{padding:6px 10px!important}
.ct-menu.ct-more-menu{max-height:min(560px,75vh)}
.ct-more-menu button{display:flex!important;align-items:center;gap:12px}
.ct-more-menu button span:first-child{flex:1}
.ct-more-menu button.danger{color:var(--err)}
.ct-menu-kbd{display:inline-flex;gap:3px}
.ct-menu-sep{height:1px;background:var(--line);margin:4px 6px}
.ct-menu kbd,.ct-kbd-modal kbd{font:600 10.5px/1 var(--mono,monospace);color:var(--fg2);border:1px solid var(--line2,var(--line));border-bottom-width:2px;border-radius:4px;padding:2px 5px;background:var(--bg);min-width:12px;text-align:center}
.ct-kbd-sheet{position:fixed;inset:0;z-index:10080;background:color-mix(in srgb,#000 45%,transparent);display:grid;place-items:center}
.ct-kbd-card{width:min(720px,92vw);max-height:84vh;overflow:auto;background:var(--bg2,var(--panel,#1e1e1e));border:1px solid var(--line2,var(--line));border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,.4);padding:18px 22px;color:var(--fg)}
.ct-kbd-card header{display:flex;align-items:center;margin-bottom:10px}.ct-kbd-card h3{margin:0;font-size:16px}
.ct-kbd-cols{display:grid;grid-template-columns:1fr 1.4fr;gap:24px}
@media (max-width:640px){.ct-kbd-cols{grid-template-columns:1fr}}
.ct-kbd-cols h4{margin:6px 0 8px;font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--fg3)}
.ct-kbd-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid color-mix(in srgb,var(--line) 50%,transparent);font-size:13px}
.ct-kbd-row span:last-child{display:inline-flex;gap:3px}
/* other sections */
.ct-pad{padding:22px 28px;max-width:1100px}
.ct-narrow{max-width:680px}
.ct-loading,.ct-empty{color:var(--fg3);padding:24px 0}
.ct-textarea{width:100%;min-height:180px;resize:vertical;box-sizing:border-box;padding:10px 12px;border-radius:8px;border:1px solid var(--line2,var(--line));background:var(--input,var(--bg));color:var(--fg);font:13px/1.55 inherit}
.ct-codearea{min-height:320px;font:12.5px/1.55 var(--mono,monospace);tab-size:2}
.ct-row-actions{display:flex;align-items:center;gap:10px;margin-top:10px}
.ct-lead{color:var(--fg2);line-height:1.6;margin:0 0 16px}
.ct-lead code,.ct-hint code{font-family:var(--mono,monospace);font-size:12px;background:var(--ct-soft);padding:1px 4px;border-radius:4px}
.ct-hint{color:var(--fg3);font-size:12px;margin:12px 0}
.ct-field{display:grid;grid-template-columns:120px minmax(0,1fr);align-items:center;gap:12px;margin-bottom:12px}
.ct-field label{color:var(--fg2)}
.ct-subtabs{display:inline-flex;gap:4px;margin-bottom:12px}
.ct-table-wrap{overflow:auto;border:1px solid var(--line);border-radius:8px}
.ct-table{width:100%;border-collapse:collapse;font-size:12.5px}
.ct-table th{text-align:left;font-weight:600;color:var(--fg2);padding:8px 10px;border-bottom:1px solid var(--line);background:var(--ct-soft)}
.ct-table td{padding:4px 6px;border-bottom:1px solid color-mix(in srgb,var(--line) 60%,transparent)}
.ct-table td .field{width:100%;box-sizing:border-box}
.ct-runs tbody tr{cursor:pointer}.ct-runs tbody tr:hover{background:var(--hover)}.ct-runs td{padding:8px 10px}
.ct-ok{color:var(--ok)}.ct-bad{color:var(--err)}
.menu.ct-menu{z-index:10060;width:240px;max-height:320px;overflow:auto}
`;
    const el=document.createElement('style'); el.id='ct-style'; el.textContent=css; document.head.appendChild(el);
  }

  window.AEWCollectionTab={version:'v16-collection-docs-changelog',render,title,script,inheritHint,varsFor,scopes,scopesNow,applyScriptVars,invalidate:()=>{ VARS.clear(); GLOBAL_ONLY=null; },open:openTab,loadVars,_combine:combine,_md:md};
})();
