/* Read-only license banner (V66 — split out of app-fixes.js)
 *
 * One clear banner when the trial / license has ended (instead of a toast on every save), and the
 * pending edits are saved as soon as a license is imported.
 */
(function(){
  'use strict';

  /* -------------------------------------------------- read-only license banner */
  // When the trial / license has ended the server rejects every write with 402. Instead of a red
  // "could not save" toast on each edit, show one clear banner with the way out; after a license is
  // imported the pending changes are saved right away (no reload, nothing lost).
  function licenseBanner(state){
    let bar=document.getElementById('aewLicenseBar');
    if(!state||!state.readOnly){ if(bar) bar.remove(); return; }
    if(!bar){
      bar=document.createElement('div'); bar.id='aewLicenseBar'; bar.setAttribute('role','alert');
      document.body.appendChild(bar);
      bar.addEventListener('click',e=>{
        if(e.target.closest('[data-lic-open]')){
          const b=document.getElementById('openWorkspaceSettings')||document.querySelector('[data-open-workspace-settings]');
          if(b) b.click();
          let tries=0; const iv=setInterval(()=>{ const t=document.querySelector('[data-aew-ws-tab="license"]'); if(t){ clearInterval(iv); t.click(); } else if(++tries>40) clearInterval(iv); },50);
        }
        if(e.target.closest('[data-lic-hide]')) bar.classList.add('min');
      });
    }
    const why=state.mode==='trial-expired'?'The 14-day trial has ended':state.mode==='expired'?'The license has expired':state.mode==='invalid'?('The license is not valid'+(state.error?' ('+state.error+')':'')):'No active license';
    bar.innerHTML=`<b>Read-only</b><span>${why} — changes are not being saved. Your data is safe.</span><button type="button" class="btn primary" data-lic-open>Import license…</button><button type="button" class="ct-icon" data-lic-hide aria-label="Minimise" title="Minimise">–</button>`;
  }
  async function checkLicense(){ try{ const r=await fetch('/api/license/status',{credentials:'same-origin'}); const d=await r.json(); licenseBanner(d&&d.license); return d&&d.license; }catch(_){ return null; } }
  (function hookLicense(){
    if(!window.jQuery) return void setTimeout(hookLicense,100);
    jQuery(document).ajaxComplete((_e,xhr)=>{ if(xhr&&xhr.status===402){ const lic=xhr.responseJSON&&xhr.responseJSON.license; licenseBanner(lic||{readOnly:true,mode:'unknown'}); } });
  })();
  addEventListener('aew:license-changed',async()=>{ const lic=await checkLicense(); if(lic&&!lic.readOnly){ try{ window.__AEW&&window.__AEW.saveNow&&window.__AEW.saveNow(); }catch(_){ } } });
  setTimeout(checkLicense,1500);
  const lst=document.createElement('style');
  lst.textContent=`#aewLicenseBar{position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:10070;display:flex;align-items:center;gap:12px;max-width:min(860px,94vw);padding:9px 10px 9px 16px;border-radius:12px;background:color-mix(in srgb,var(--err,#e5484d) 16%,var(--bg2,#1e1e1e));border:1px solid color-mix(in srgb,var(--err,#e5484d) 55%,transparent);box-shadow:0 12px 34px rgba(0,0,0,.35);color:var(--fg);font-size:12.5px;animation:popIn .18s var(--ease,ease)}
#aewLicenseBar b{color:var(--err,#e5484d);text-transform:uppercase;font-size:11px;letter-spacing:.06em}
#aewLicenseBar span{flex:1;line-height:1.45}
#aewLicenseBar.min span,#aewLicenseBar.min [data-lic-hide]{display:none}`;
  (document.head||document.documentElement).appendChild(lst);

})();
