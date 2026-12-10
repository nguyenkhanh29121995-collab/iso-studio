/* API Discovery — base URL variable + environment (V66 — split out of app-fixes.js)
 *
 * The "API base URL" block after choosing what to scan, and writing the variable into the chosen
 * environment when the Discovery sync is applied (window.AEWDiscoveryBase).
 */
(function(){
  'use strict';
  // the single batched page observer of app-fixes.js (loaded before this file)
  const onDomChange = fn => window.AEWAppFixes.onDomChange(fn);

  /* -------------------------------------------------- API Discovery: base URL variable + environment */
  // After choosing what to scan, the user names the base-URL variable ({{baseUrl}} by default), picks the
  // environment that should hold it (or a new one) and its value. The scan generates {{variable}}/path
  // requests; when the result is applied the variable is written into that environment.
  const BU_KEY='aew.discovery.baseUrl';
  const DiscoveryBase={
    // V67: per project (discovery-project.js) — never another project's values
    saved(){ const P=window.AEWDiscoveryProject; if(P) return P.load('baseUrl'); try{ return JSON.parse(localStorage.getItem(BU_KEY)||'{}')||{}; }catch(_){ return {}; } },
    // "No environment" is the workspace's 'none selected' entry, not a place to keep variables
    envs(){ const a=window.__AEW; return a&&a.state&&a.state.envs?Object.keys(a.state.envs).filter(n=>n!=='No environment'):[]; },
    active(){ const a=window.__AEW, e=(a&&a.state&&a.state.env)||''; return e==='No environment'?'':e; },
    envValue(env,name){ const a=window.__AEW; const list=a&&a.state&&a.state.envs&&a.state.envs[env]; const row=(list||[]).find(r=>r&&String(r.k||'').trim()===name); return row?String(row.v||''):''; },
    defaults(){ const s=this.saved(), envs=this.envs(); let env=s.environment; if(env!=='__new__'&&!envs.includes(env)) env=this.active()||envs[0]||'__new__';
      const variable=s.variable||'baseUrl', fromEnv=env!=='__new__'?this.envValue(env,variable):'';
      // a URL the user typed is kept; otherwise show what the chosen environment already holds
      return {variable, environment:env, newEnv:s.newEnv||'Local', value:(s.typed&&s.value)?s.value:fromEnv, typed:!!(s.typed&&s.value), activate:s.activate!==false}; },
    read(){ const f=k=>document.querySelector('[data-bu="'+k+'"]'); const g=k=>{ const el=f(k); return el?(el.type==='checkbox'?el.checked:String(el.value||'').trim()):undefined; };
      const d=this.defaults(), vEl=f('value');
      return {variable:g('variable')||d.variable, environment:g('environment')||d.environment, newEnv:g('newEnv')||d.newEnv, value:(g('value')??d.value)||'',
              typed:vEl?vEl.dataset.auto==='0':d.typed, activate:g('activate')??d.activate}; },
    save(){ const v=this.read(), P=window.AEWDiscoveryProject; if(P) P.save('baseUrl',v); else try{ localStorage.setItem(BU_KEY,JSON.stringify(v)); }catch(_){ } return v; },
    payload(){ const v=this.save(); return {variable:v.variable, value:v.value, environment:v.environment==='__new__'?(v.newEnv||'Local'):v.environment}; },
    sync(changed){
      const v=this.read(), nw=document.querySelector('.eng-bu-new'); if(nw) nw.hidden=v.environment!=='__new__';
      const val=document.querySelector('[data-bu="value"]');
      if(val&&changed==='init') val.dataset.auto=this.defaults().typed?'0':'1';
      // switching environment / variable shows that environment's current value (unless the user typed one)
      if(val&&(changed==='environment'||changed==='variable')&&(!val.value||val.dataset.auto!=='0')){
        const cur=v.environment==='__new__'?'':this.envValue(v.environment,v.variable); val.value=cur; val.dataset.auto='1';
      }
      const hint=document.querySelector('.eng-bu-preview'); if(hint) hint.textContent='{{'+(v.variable||'baseUrl')+'}}/…  →  '+((val&&val.value)||'(set the URL)')+'/…';
      this.save();
    },
    apply(){
      const a=window.__AEW; if(!a||!a.state) return;
      const p=this.payload(); if(!p.variable) return;
      const envs=a.state.envs||(a.state.envs={});
      const list=envs[p.environment]||(envs[p.environment]=[]);
      const row=list.find(r=>r&&String(r.k||'').trim()===p.variable);
      if(row){ if(p.value){ row.v=p.value; row.on=true; } }
      else { const blank=list.findIndex(r=>r&&!String(r.k||'').trim()); const nr={on:true,k:p.variable,v:p.value||'',d:'API base URL (API Discovery)'}; if(blank>=0) list.splice(blank,0,nr); else list.push(nr); }
      if(this.read().activate) a.state.env=p.environment;
      try{ a.renderAll&&a.renderAll(); a.saveNow&&a.saveNow(); }catch(_){ }
    }
  };
  window.AEWDiscoveryBase=DiscoveryBase;
  const buChange=e=>{ const el=e.target; if(!el||!el.matches||!el.matches('[data-bu]')) return; if(el.dataset.bu==='value'&&e.type==='input') el.dataset.auto=el.value.trim()?'0':'1'; DiscoveryBase.sync(el.dataset.bu); };
  document.addEventListener('input',buChange,true); document.addEventListener('change',buChange,true);
  (function hookJq(){ if(!window.jQuery) return void setTimeout(hookJq,100); jQuery(document).on('change','[data-bu]',function(){ DiscoveryBase.sync(this.dataset.bu); }); })();
  addEventListener('engineering:discovery-applied',()=>{ try{ DiscoveryBase.apply(); }catch(_){ } });
  function projectNote(box){
    const P=window.AEWDiscoveryProject; if(!P||!box) return;
    const head=box.querySelector('header'); if(!head||head.querySelector('.eng-bu-project')) return;
    const note=document.createElement('span'); note.className='eng-bu-project';
    note.textContent='Saved for project: '+(P.label()||'—');
    head.appendChild(note);
    const old=P.legacy('baseUrl');
    if(old&&!Object.keys(P.load('baseUrl')).length&&(old.value||old.variable)){
      const offer=document.createElement('div'); offer.className='eng-bu-legacy';
      offer.innerHTML='<span></span><button type="button" class="mini" data-bu-legacy="use">Use previous setting</button><button type="button" class="mini" data-bu-legacy="drop">Discard</button>';
      offer.querySelector('span').textContent='A setting saved before settings were per project: {{'+(old.variable||'baseUrl')+'}} = '+(old.value||'(empty)')+(old.environment&&old.environment!=='__new__'?' in '+old.environment:'');
      head.after(offer);
      offer.addEventListener('click',e=>{
        const b=e.target.closest('[data-bu-legacy]'); if(!b) return;
        if(b.dataset.buLegacy==='use'){
          const set=(k,v)=>{ const el=box.querySelector('[data-bu="'+k+'"]'); if(el&&v!=null){ el.value=v; if(k==='value') el.dataset.auto='0'; } };
          set('variable',old.variable); set('value',old.value);
          const sel=box.querySelector('[data-bu="environment"]'); if(sel&&old.environment&&[...sel.options].some(o=>o.value===old.environment)){ sel.value=old.environment; if(window.jQuery) jQuery(sel).trigger('change'); }
          DiscoveryBase.sync('legacy');
        }
        P.dropLegacy('baseUrl'); offer.remove();
      });
    }
  }
  onDomChange(()=>{ const box=document.querySelector('.eng-baseurl:not([data-ready])'); if(box){ box.dataset.ready='1'; projectNote(box); DiscoveryBase.sync('init'); } });



})();
