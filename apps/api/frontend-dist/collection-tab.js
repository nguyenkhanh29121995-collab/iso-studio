(function(){"use strict";if(window.AEWCollectionTab)return;const dn="Asia/Ho_Chi_Minh",l=t=>String(t??"").replace(/[&<>"']/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[e]),ne=t=>`var(--${String(t||"get").toLowerCase()},var(--fg2))`,q=()=>window.__AEW&&window.__AEW.state?window.__AEW:null,D=()=>{const t=q();return t&&(t.state.tabs||[]).find(e=>String(e.id)===String(t.state.active))},O=t=>{const e=q();return e&&(e.state.collections||[]).find(n=>String(n.id)===String(t))},xe=t=>!!t&&(!!t.folder||!!t.req&&!t.req.method&&!t.req.url||Array.isArray(t.items)&&!t.req);function ce(t,e,n,a){(t||[]).forEach(o=>{e(o,n||0,a||[]),xe(o)&&ce(o.items,e,(n||0)+1,(a||[]).concat(o.name||""))})}function ae(t){const e=[];return ce(t&&t.items,n=>{xe(n)||e.push(n)}),e}function Ve(t){const e=[];return ce(t&&t.items,n=>{xe(n)&&e.push(n)}),e}function Y(t){const e=q();if(!e||!t)return null;for(const n of e.state.collections||[]){let a=!1;if(ce(n.items,o=>{String(o.id)===String(t)&&(a=!0)}),a)return n}return null}function G(t){const e=q();let n=null;return(e&&e.state.collections||[]).forEach(a=>ce(a.items,o=>{String(o.id)===String(t)&&(n=o)})),n}const z=t=>{const e=q();e&&typeof e.queueSave=="function"&&e.queueSave(t??400)};function A(t,e){const n=document.getElementById("toast");n&&(n.textContent=t,n.style.borderLeftColor=e?"var(--err)":"var(--ok)",n.classList.add("show"),clearTimeout(window.__ctToast),window.__ctToast=setTimeout(()=>n.classList.remove("show"),2200))}async function I(t,e){const n=await fetch(t,Object.assign({credentials:"same-origin"},e||{}));let a={};try{a=await n.json()}catch{}if(!n.ok||a.ok===!1)throw new Error(a.error||"HTTP "+n.status);return a}function R(t,e){try{return new Intl.DateTimeFormat("en-US",Object.assign({timeZone:dn},e)).format(new Date(t))}catch{return String(t||"")}}const Fe=t=>R(t,{year:"numeric",month:"2-digit",day:"2-digit"}),L=new Map,Ce=new Map,le=new Set,Ue=6e4;async function U(t,e){if(!t)return null;const n=L.get(t),a=Date.now();if(n&&!e&&a-(n.at||0)<Ue)return n;if(Ce.has(t))return Ce.get(t);const o=(async()=>{try{const r=await I("/api/variables?collection="+encodeURIComponent(t)),s=c=>{const d={};return(c||[]).forEach(u=>{u&&u.name&&u.enabled!==0&&u.enabled!==!1&&(d[u.name]=String(u.value??""))}),d},i={global:s(r.global),collection:s(r.collection),rows:(r.collection||[]).map(c=>({name:c.name,value:String(c.value??""),initial:c.initial_value==null?String(c.value??""):String(c.initial_value),enabled:c.enabled!==0&&c.enabled!==!1,secret:!!c.secret})),at:Date.now()};return L.set(t,i),i}catch{return n||null}finally{Ce.delete(t)}})();return Ce.set(t,o),o}function He(){const t=q();if(!t)return{};const e=t.state.envs&&t.state.envs[t.state.env]||[],n={};return(Array.isArray(e)?e:[]).forEach(a=>{a&&a.k&&a.on!==!1&&(n[a.k]=String(a.v??""))}),n}function pn(t){const e=t&&t.savedId?Y(t.savedId):t&&t.kind==="collection"?O(t.collectionId):null;if(!e){const a=F;return a&&Date.now()-a.at<Ue?Object.assign({},a.global):(le.has("__global")||(le.add("__global"),bt().then(o=>{const r=JSON.stringify(a&&a.global||{})!==JSON.stringify(o&&o.global||{}),s=q(),i=s&&typeof s.T=="function"?s.T():null;r&&i&&i.req&&!i.kind&&typeof s.renderAll=="function"&&(typeof requestAnimationFrame=="function"?requestAnimationFrame:setTimeout)(()=>s.renderAll())}).catch(()=>{}).finally(()=>le.delete("__global"))),a?Object.assign({},a.global):{})}const n=L.get(e.id);return n?Object.assign({},n.global,n.collection):(le.has(e.id)||(le.add(e.id),U(e.id).then(a=>{if(!a)return;const o=()=>{const r=q();r&&typeof r.renderAll=="function"&&r.renderAll()};typeof requestAnimationFrame=="function"?requestAnimationFrame(o):setTimeout(o,0)}).catch(()=>{}).finally(()=>le.delete(e.id))),{})}function Ke(t){return t&&t.savedId?Y(t.savedId):t&&t.kind==="collection"?O(t.collectionId):null}async function un(t){const e=Ke(t),n=e?await U(e.id):await bt();return{collectionId:e?e.id:null,collection:Object.assign({},e&&n&&n.collection||{}),global:Object.assign({},n&&n.global||{})}}let F=null;function hn(t){const e=Ke(t),n=e?L.get(e.id):F;return{collectionId:e?e.id:null,loaded:!!n,collection:Object.assign({},e&&n&&n.collection||{}),global:Object.assign({},n&&n.global||{})}}async function bt(){if(F&&Date.now()-F.at<Ue)return F;try{const t=await I("/api/variables"),e={};(t.global||[]).forEach(n=>{n&&n.name&&n.enabled!==0&&n.enabled!==!1&&(e[n.name]=String(n.value??""))}),F={global:e,collection:{},at:Date.now()}}catch{F=F||{global:{},collection:{},at:0}}return F}function Je(t,e){Object.keys(e||{}).forEach(n=>{e[n]===null?delete t[n]:t[n]=String(e[n])})}async function fn(t,e){e=e||{};const n=e.collection||{},a=e.global||{},o=Ke(t),r=[];if(o&&Object.keys(n).length){const s=L.get(o.id)||{global:{},collection:{},rows:[],at:Date.now()};Je(s.collection,n),Object.keys(n).forEach(d=>{const u=s.rows.findIndex(f=>f.name===d);n[d]===null?u>=0&&s.rows.splice(u,1):u>=0?(s.rows[u].value=String(n[d]),s.rows[u].enabled=!0):s.rows.push({name:d,value:String(n[d]),enabled:!0,secret:!1})}),L.set(o.id,s);const i={},c=[];Object.keys(n).forEach(d=>n[d]===null?c.push(d):i[d]=n[d]),r.push(I("/api/variables/patch",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({scope:"collection",collectionId:o.id,set:i,unset:c})}))}if(Object.keys(a).length){L.forEach(c=>Je(c.global,a)),F&&Je(F.global,a);const s={},i=[];Object.keys(a).forEach(c=>a[c]===null?i.push(c):s[c]=a[c]),r.push(I("/api/variables/patch",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({scope:"global",set:s,unset:i})}))}if(!r.length)return{saved:!1};try{await Promise.all(r),(q()&&q().state.tabs||[]).forEach(i=>{o&&i.kind==="collection"&&i.collectionId===o.id&&!i.ctVarsDirty&&(i.ctVarsDraft=null)});const s=D();return o&&s&&s.kind==="collection"&&s.collectionId===o.id&&s.ctab==="variables"&&!s.ctVarsDirty&&De(s,o),{saved:!0,collectionId:o?o.id:null}}catch(s){return A("Could not keep script variables: "+(s&&s.message||s),!0),{saved:!1,error:String(s&&s.message||s)}}}function Qe(t){const e=t&&L.get(t.id);return Object.assign({},e?e.global:{},e?e.collection:{},He())}const mn=/\{\{\s*([\w.\-]+)\s*\}\}/g,E=(t,e)=>typeof t!="string"?t:window.AEWDynamicVars&&window.AEWDynamicVars.substitute?window.AEWDynamicVars.substitute(t,e):t.replace(mn,(n,a)=>Object.prototype.hasOwnProperty.call(e,a)?e[a]:n);function We(t,e){const n=t||{},a={},o=[];return(n.type==="bearer"||n.type==="oauth2")&&n.token?a.Authorization="Bearer "+E(n.token,e):n.type==="basic"&&(n.user||n.pass)?a.Authorization="Basic "+btoa(unescape(encodeURIComponent(E(n.user||"",e)+":"+E(n.pass||"",e)))):n.type==="apikey"&&n.key&&(n.addTo==="query"?o.push([E(n.key,e),E(n.val||"",e)]):a[E(n.key,e)]=E(n.val||"",e)),{headers:a,query:o}}function xt(t,e){return e.length?t+(t.includes("?")?"&":"?")+e.map(([n,a])=>encodeURIComponent(n)+"="+encodeURIComponent(a)).join("&"):t}function Ae(t,e){const n=String(t||"").trim(),a=String(e||"").trim();return n?`/* collection script */
{
`+n+`
}
`+(a?`/* request script */
{
`+a+`
}
`:""):e||""}function gn(t,e,n){const a=t&&t.savedId?Y(t.savedId):null;return a?Ae(e==="pre"?a.preRequest:a.tests,n):n||""}function oe(t){return{none:"No Auth",bearer:"Bearer Token",basic:"Basic Auth",apikey:"API Key",oauth2:"OAuth 2.0"}[t]||"No Auth"}function vn(t){const e=t&&t.savedId?Y(t.savedId):null;if(!e)return`<div class="ct-inherit"><div class="ct-inherit-h">Nothing to inherit</div><div class="hint">Save this request into a collection to use the collection's authorization. Until then it is sent without authorization.</div></div>`;const n=e.auth||{type:"none"},a=n.type||"none",o=s=>(s=String(s||""),s?/^\{\{.+\}\}$/.test(s.trim())?`<code>${l(s)}</code>`:`<code>${l(s.slice(0,3))}\u2022\u2022\u2022\u2022\u2022\u2022</code>`:'<i class="ct-muted">empty</i>');let r="";return a==="bearer"?r=`<div class="ct-inherit-row"><span>Header</span><code>Authorization: Bearer \u2026</code></div><div class="ct-inherit-row"><span>Token</span>${o(n.token)}</div>`:a==="basic"?r=`<div class="ct-inherit-row"><span>Header</span><code>Authorization: Basic \u2026</code></div><div class="ct-inherit-row"><span>Username</span><code>${l(n.user||"")}</code></div><div class="ct-inherit-row"><span>Password</span>${o(n.pass)}</div>`:a==="apikey"?r=`<div class="ct-inherit-row"><span>${n.addTo==="query"?"Query param":"Header"}</span><code>${l(n.key||"")}</code></div><div class="ct-inherit-row"><span>Value</span>${o(n.val)}</div>`:r='<div class="hint">The collection uses <b>No Auth</b>, so this request is sent without authorization.</div>',`<div class="ct-inherit"><div class="ct-inherit-h">This request is using <b>${l(oe(a))}</b> from collection <a href="#" data-ct-open="${l(e.id)}" data-ct-goto="auth">${l(e.name)}</a></div>
      ${r}<div class="ct-inherit-foot"><a href="#" data-ct-open="${l(e.id)}" data-ct-goto="auth">Edit collection authorization &rarr;</a></div></div>`}(function(){const e=`.ct-inherit{margin-top:12px;border:1px solid var(--line);border-radius:9px;padding:12px 14px;max-width:560px;display:flex;flex-direction:column;gap:8px;font-size:12.5px}
.ct-inherit-h{color:var(--fg)}.ct-inherit-h a,.ct-inherit-foot a{color:var(--accent);text-decoration:none}.ct-inherit-h a:hover,.ct-inherit-foot a:hover{text-decoration:underline}
.ct-inherit-row{display:grid;grid-template-columns:110px 1fr;gap:10px;align-items:center}.ct-inherit-row span{color:var(--fg3)}
.ct-inherit-row code{font:12px var(--mono,monospace);background:color-mix(in srgb,var(--fg) 6%,transparent);padding:2px 6px;border-radius:4px;justify-self:start}
.ct-inherit-foot{font-size:12px}`,n=()=>{if(document.getElementById("ct-inherit-style"))return;const a=document.createElement("style");a.id="ct-inherit-style",a.textContent=e,document.head.appendChild(a)};document.head?n():document.addEventListener("DOMContentLoaded",n)})();function yt(){return!window.jQuery||!jQuery.ajaxPrefilter?!1:(jQuery.ajaxPrefilter(function(t){const e=String(t.url||"");if(!(String(t.type||t.method||"").toUpperCase()!=="POST"||typeof t.data!="string")){if(/^\/api\/send(\/start)?(\?|$)/.test(e))return bn(t);if(/^\/api\/run(\?|$)/.test(e))return xn(t)}}),!0)}if(!yt()){let t=0;const e=setInterval(()=>{(yt()||++t>400)&&clearInterval(e)},50)}function bn(t){let e;try{e=JSON.parse(t.data)}catch{return}if(!e||!e.requestId)return;const n=Y(e.requestId),a=G(e.requestId);if(!n)return;const o=Qe(n),r=D();if((r&&String(r.savedId)===String(e.requestId)&&r.req&&r.req.auth?r.req.auth.type:a&&a.req&&a.req.auth?a.req.auth.type:"none")==="inherit"){const i=We(n.auth,o);e.headers=Object.assign({},i.headers,e.headers||{}),e.url=xt(e.url||"",i.query)}if(e.url=E(e.url,o),e.headers){const i={};Object.entries(e.headers).forEach(([c,d])=>{i[E(c,o)]=E(d,o)}),e.headers=i}typeof e.raw=="string"&&(e.raw=E(e.raw,o)),Array.isArray(e.form)&&(e.form=e.form.map(i=>i&&!i.fileData?Object.assign({},i,{k:E(i.k,o),v:E(i.v,o)}):i)),t.data=JSON.stringify(e)}function xn(t){let e;try{e=JSON.parse(t.data)}catch{return}if(!e||!e.collectionId||e.mode==="performance"||e.source)return;const n=O(e.collectionId);if(!n)return;const a=L.get(n.id);e.collectionVariables=Object.assign({},a?a.global:{},a?a.collection:{}),(!e.environmentName||e.environmentName===(q()&&q().state.env))&&(e.env=He());const o=Object.assign({},e.collectionVariables,e.env||{});(e.requests||[]).forEach(r=>{const s=G(r.requestId);if(s&&s.req&&s.req.auth&&s.req.auth.type==="inherit"){const i=We(n.auth,o);r.headers=Object.assign({},i.headers,r.headers||{}),r.url=xt(r.url||"",i.query)}r.preRequest=Ae(n.preRequest,r.preRequest),r.tests=Ae(n.tests,r.tests)}),t.data=JSON.stringify(e)}function ze(t,e){const n=q(),a=O(t);if(!n||!a)return;let o=(n.state.tabs||[]).find(r=>r.kind==="collection"&&String(r.collectionId)===String(t));if(o)e&&(o.ctab=e);else{if(typeof n.newSpecialTab!="function"){A("Reload the app to open collection pages",!0);return}o=n.newSpecialTab("collection",e?{collectionId:t,ctab:e}:{collectionId:t}),n.state.tabs.push(o)}n.state.active=o.id,U(a.id),n.renderAll(),z(300)}const Ge="#sideBody [data-col]:not([data-open]):not([data-folder])";let M={cid:null,at:0,x:0,y:0};document.addEventListener("click",t=>{if(t.button!==0||!t.target.closest)return;const e=Date.now(),n=t.target.closest("#sideBody .caret")&&t.target.closest(Ge);if(n){M={cid:null,at:0,x:0,y:0,caret:n.getAttribute("data-col"),cx:t.clientX,cy:t.clientY,cat:e};return}if(M.caret&&e-M.cat<450&&Math.abs(t.clientX-M.cx)<8&&Math.abs(t.clientY-M.cy)<8){const r=document.querySelector(`#sideBody [data-col="${CSS.escape(M.caret)}"]:not([data-open]):not([data-folder]) .caret`);if(M={cid:null,at:0,x:0,y:0},r){t.preventDefault(),t.stopPropagation(),t.stopImmediatePropagation(),r.click();return}}if(M.cid&&e-M.at<450&&Math.abs(t.clientX-M.x)<8&&Math.abs(t.clientY-M.y)<8&&t.target.closest("#sideBody")){const r=M.cid,s=O(r);if(M={cid:null,at:0,x:0,y:0},s){t.preventDefault(),t.stopPropagation(),t.stopImmediatePropagation(),s.open=!0,ze(r);return}}const a=t.target.closest(Ge);if(!a||t.target.closest("button,input,.inline-name")){M={cid:null,at:0,x:0,y:0};return}M={cid:a.getAttribute("data-col"),at:e,x:t.clientX,y:t.clientY};const o=O(a.getAttribute("data-col"));o&&o.open&&!t.target.closest(".caret")&&(t.preventDefault(),t.stopPropagation(),t.stopImmediatePropagation())},!0),document.addEventListener("dblclick",t=>{if(!(!(t.target.closest&&t.target.closest(Ge))||t.target.closest("button,input,.inline-name"))){if(t.target.closest(".caret")){t.stopPropagation(),t.stopImmediatePropagation();return}t.preventDefault(),t.stopPropagation(),t.stopImmediatePropagation(),getSelection&&getSelection().removeAllRanges()}},!0);const yn=[["overview","Overview"],["docs","Documentation"],["runs","Runs"],["changelog","Changelog"]];new MutationObserver(()=>{document.querySelectorAll(".menu").forEach(t=>{if(t.dataset.ctSections)return;const e=t.querySelector('[data-node-action="rename-col"][data-col-id]');if(!e)return;t.dataset.ctSections="1";const n=e.getAttribute("data-col-id"),a=yn.map(([o,r])=>`<button type="button" data-ct-menu-open="${l(n)}" data-ct-menu-sec="${o}">${o==="overview"?"<b>"+r+"</b>":r}</button>`).join("")+"<hr>";t.insertAdjacentHTML("afterbegin",a)})}).observe(document.body||document.documentElement,{childList:!0}),document.addEventListener("click",t=>{const e=t.target.closest&&t.target.closest("[data-ct-menu-open]");if(!e)return;t.preventDefault();const n=e.getAttribute("data-ct-menu-open"),a=e.getAttribute("data-ct-menu-sec")||"overview";document.querySelectorAll(".menu").forEach(o=>o.remove()),ze(n,a)},!0),document.addEventListener("click",t=>{const e=t.target.closest&&t.target.closest("[data-ct-open]");e&&(t.preventDefault(),ze(e.getAttribute("data-ct-open"),e.getAttribute("data-ct-goto")||null))}),document.addEventListener("click",t=>{const e=t.target.closest&&t.target.closest("[data-open]");if(!e)return;const n=Y(e.getAttribute("data-open"));if(!n)return;U(n.id);const a=q(),o=n.defaultEnv;a&&o&&a.state.envs&&a.state.envs[o]&&a.state.env!==o&&setTimeout(()=>{wt(o),A(`Environment \u201C${o}\u201D selected (default for ${n.name})`)},0)},!0);function wt(t){const e=q();if(!e||!e.state.envs||!e.state.envs[t])return;e.state.env=t;const n=document.getElementById("envSel");if(n&&n.tagName==="SELECT"){if(![...n.options].some(a=>a.value===t)){const a=document.createElement("option");a.value=t,a.textContent=t,n.appendChild(a)}n.value=t,n.dispatchEvent(new Event("change",{bubbles:!0}))}e.state.env!==t&&(e.state.env=t),e.renderAll(),z(0)}function wn(t){const e=O(t.collectionId);return{icon:"&#128450;",label:e?e.name:"Collection"}}const de=new Map,_e=new Map,re=new Map,$t=["ctab","runsView","ctScript","clFilter","docLang","ctFilter","ctDocFilter","vrQ"],kt=t=>"aew.collectionView."+t,St="aew.collectionTabIds";function qt(){try{return JSON.parse(localStorage.getItem(St)||"{}")||{}}catch{return{}}}function $n(t){if(!t.collectionId)return;const e=qt();if(e[t.id]!==t.collectionId){e[t.id]=t.collectionId;const n=Object.keys(e);n.length>200&&delete e[n[0]];try{localStorage.setItem(St,JSON.stringify(e))}catch{}}}function kn(t){if(!t.collectionId){const e=qt()[t.id];e&&(t.collectionId=e)}if($n(t),!t.__viewRestored){t.__viewRestored=!0;try{const e=JSON.parse(localStorage.getItem(kt(t.collectionId))||"null");e&&$t.forEach(n=>{e[n]!=null&&t[n]==null&&(t[n]=e[n])})}catch{}}}function Sn(t){try{const e={};$t.forEach(n=>{t[n]!=null&&t[n]!==""&&(e[n]=t[n])}),localStorage.setItem(kt(t.collectionId),JSON.stringify(e))}catch{}}document.addEventListener("wheel",t=>{const e=t.target.closest&&t.target.closest(".ct-tabs");!e||e.scrollWidth<=e.clientWidth||Math.abs(t.deltaY)>Math.abs(t.deltaX)&&(e.scrollLeft+=t.deltaY,t.preventDefault())},{passive:!1});function k(t){la(),kn(t);const e=document.getElementById("specialPane");if(!e)return;const n=O(t.collectionId);if(!n){e.innerHTML='<div class="sp-empty">This collection is no longer in the workspace.</div>';return}const a=t.ctab||"overview",o=[["overview","Overview"],["docs","Documentation"],["auth","Authorization"],["scripts","Scripts"],["variables","Variables"],["runs","Runs"],["changelog","Changelog"]],r=e.querySelector(".ct-root")&&e.dataset.ctFor===String(t.id)+":"+a,s=e.querySelector(".ct-body"),i=e.querySelector(".doc-main"),c=e.querySelector(".doc-toc-list"),d=r?{body:s?s.scrollTop:0,doc:i?i.scrollTop:0,toc:c?c.scrollTop:0}:null,u=m=>m==="auth"&&n.auth&&n.auth.type&&n.auth.type!=="none"||m==="scripts"&&((n.preRequest||"").trim()||(n.tests||"").trim())?'<i class="ct-dot"></i>':"";e.innerHTML=`<div class="ct-root" data-ct="${l(n.id)}">
      <div class="ct-head">
        <span class="ct-head-ico">${x.coll}</span>
        <div class="ct-title" data-ct-rename title="Click to rename">${l(n.name)}</div>
        <span class="ct-grow"></span>
        <button type="button" class="btn ct-btn" data-ct-act="new-request" title="Add request (N)">${x.plus}Add request</button>
        <button type="button" class="btn ct-btn" data-ct-run title="Run collection (${Te}+Enter)">${x.run}Run</button>
        <button type="button" class="btn ct-btn" data-ct-export title="Export (${Te}+Shift+E)">${x.exp}Export</button>
        <button type="button" class="btn ct-btn ct-more" data-ct-more title="More actions" aria-label="More actions" aria-haspopup="menu">${x.dots}</button>
        <button type="button" class="ct-icon ct-kbd-btn" data-ct-shortcuts title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">${x.kbd}</button>
      </div>
      <div class="ct-tabs" role="tablist">${o.map(([m,v])=>`<button type="button" role="tab" class="subtab ct-tab${a===m?" on active":""}" data-ct-tab="${m}" aria-selected="${a===m}">${v}${u(m)}</button>`).join("")}</div>
      <div class="ct-body${a==="docs"?" fill":""}">${En(t,n,a)}</div>
    </div>`,e.dataset.ctFor=String(t.id)+":"+a,Sn(t);const f=e.querySelector(".ct-tab.active");f&&f.scrollIntoView&&f.scrollIntoView({block:"nearest",inline:"nearest"});const h=e.querySelector(".ov-desc.clamp");if(h&&h.scrollHeight>h.clientHeight+4){h.classList.add("over");const m=e.querySelector(".ov-more");m&&(m.hidden=!1)}if(e.scrollTop=0,e.scrollLeft=0,d){const m=e.querySelector(".ct-body"),v=e.querySelector(".doc-main"),y=e.querySelector(".doc-toc-list");m&&(m.scrollTop=d.body),v&&(v.scrollTop=d.doc),y&&(y.scrollTop=d.toc)}if(a==="overview"&&Nn(t,n),a==="docs"&&Hn(),a==="scripts"){const m=e.querySelector("[data-pm-script]"),v=q();m&&v&&typeof v.syncEditor=="function"&&v.syncEditor(m)}if(a==="changelog"){const m=Z.get(n.id),v=[t.clFilter||"all",t.clQ||""].join("|");(!m||m.key!==v)&&it(t,n)}a==="variables"&&De(t,n),a==="runs"&&(re.has(n.id)&&me(t,n),ie(t,n))}function qn(t){const e=D();e&&e===t&&k(t)}const x={run:'<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M10 8.5v7l5.5-3.5z"/></svg>',exp:'<svg viewBox="0 0 24 24"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>',req:'<svg viewBox="0 0 24 24"><path d="M4 7h11"/><path d="m12 4 3 3-3 3"/><path d="M20 17H9"/><path d="m12 14-3 3 3 3"/></svg>',fold:'<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',runs:'<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 7v5l3 2"/></svg>',user:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',clock:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',plus:'<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',chev:'<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',doc:'<svg viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',pen:'<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',search:'<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',copy:'<svg viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',dots:'<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>',kbd:'<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg>',lock:'<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',eye:'<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',coll:'<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 10h18"/></svg>'};function En(t,e,n){return n==="auth"?Xn(e,t):n==="scripts"?Yn(t,e):n==="variables"?'<div class="ct-pad"><div class="ct-loading">Loading variables\u2026</div></div>':n==="runs"?ea(t,e):n==="docs"?Un(t,e):n==="changelog"?It(t,e):Dn(t,e)}const Tn=/^(https?:|mailto:|#|\/(?!\/))/i,Cn=/^(https?:|data:image\/(png|jpe?g|gif|webp|svg\+xml);)/i;function ye(t){const e=[];let n=l(t).replace(/`([^`]+)`/g,(a,o)=>(e.push(o),"\0"+(e.length-1)+"\0"));return n=n.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g,(a,o,r)=>{const s=r.replace(/&amp;/g,"&");return Cn.test(s)?`<img src="${l(s)}" alt="${o}" loading="lazy">`:a}).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,(a,o,r)=>{const s=r.replace(/&amp;/g,"&");return Tn.test(s)?`<a href="${l(s)}" target="_blank" rel="noopener noreferrer">${o}</a>`:a}).replace(/(^|[\s(])(https?:\/\/[^\s<]+[^\s<.,;:)])/g,(a,o,r)=>`${o}<a href="${r}" target="_blank" rel="noopener noreferrer">${r}</a>`).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>").replace(/__([^_]+)__/g,"<strong>$1</strong>").replace(/(^|[^*])\*([^*\s][^*]*)\*/g,"$1<em>$2</em>").replace(/(^|[^\w])_([^_\s][^_]*)_(?!\w)/g,"$1<em>$2</em>").replace(/~~([^~]+)~~/g,"<del>$1</del>"),n.replace(/\u0000(\d+)\u0000/g,(a,o)=>`<code>${e[Number(o)]}</code>`)}function pe(t){const e=String(t||"").replace(/\r\n?/g,`
`).split(`
`);let n=0,a="";const o=s=>!s.trim(),r=/^(\s*)([-*+]|\d+[.)])\s+(.*)$/;for(;n<e.length;){const s=e[n];if(o(s)){n++;continue}let i;if(i=/^\s*```\s*([\w+-]*)\s*$/.exec(s)){const d=i[1],u=[];for(n++;n<e.length&&!/^\s*```\s*$/.test(e[n]);)u.push(e[n++]);n++,a+=`<pre class="md-code"${d?` data-lang="${l(d)}"`:""}><code>${l(u.join(`
`))}</code></pre>`;continue}if(i=/^(#{1,4})\s+(.*)$/.exec(s)){const d=i[1].length;a+=`<h${d}>${ye(i[2].replace(/\s+#+\s*$/,""))}</h${d}>`,n++;continue}if(/^\s*([-*_])(\s*\1){2,}\s*$/.test(s)){a+="<hr>",n++;continue}if(/^\s*>/.test(s)){const d=[];for(;n<e.length&&/^\s*>/.test(e[n]);)d.push(e[n++].replace(/^\s*>\s?/,""));a+=`<blockquote>${pe(d.join(`
`))}</blockquote>`;continue}if(s.includes("|")&&n+1<e.length&&/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(e[n+1])){const d=m=>m.trim().replace(/^\|/,"").replace(/\|$/,"").split("|").map(v=>v.trim()),u=d(s),f=d(e[n+1]).map(m=>/^:-+:$/.test(m)?"center":/-+:$/.test(m)?"right":"left");n+=2;const h=[];for(;n<e.length&&e[n].includes("|")&&!o(e[n]);)h.push(d(e[n++]));a+=`<div class="md-table"><table><thead><tr>${u.map((m,v)=>`<th style="text-align:${f[v]||"left"}">${ye(m)}</th>`).join("")}</tr></thead><tbody>${h.map(m=>`<tr>${u.map((v,y)=>`<td style="text-align:${f[y]||"left"}">${ye(m[y]||"")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;continue}if(r.test(s)){const d=[];for(;n<e.length&&(r.test(e[n])||!o(e[n])&&/^\s{2,}\S/.test(e[n])&&d.length);){const h=r.exec(e[n]);h?d.push({indent:h[1].replace(/\t/g,"  ").length,ordered:/\d/.test(h[2]),text:h[3]}):d[d.length-1].text+=" "+e[n].trim(),n++}const u=(h,m)=>{let v="",y=h,S=d[h].ordered?"ol":"ul";for(v+=`<${S}>`;y<d.length&&d[y].indent>=m;){if(d[y].indent>m){const te=u(y,d[y].indent);v=v.replace(/<\/li>$/,"")+te.html+"</li>",y=te.next;continue}let T=d[y].text,_="";const Q=/^\[([ xX])\]\s+(.*)$/.exec(T);Q&&(_=`<input type="checkbox" disabled${Q[1].trim()?" checked":""}> `,T=Q[2]),v+=`<li${_?' class="task"':""}>${_}${ye(T)}</li>`,y++}return{html:v+`</${S}>`,next:y}};let f=0;for(;f<d.length;){const h=u(f,d[f].indent);a+=h.html,f=h.next}continue}const c=[];for(;n<e.length&&!o(e[n])&&!/^(#{1,4})\s|^\s*```|^\s*>/.test(e[n])&&!r.test(e[n]);)c.push(e[n++]);a+=`<p>${c.map((d,u)=>ye(d.replace(/\s{2,}$/,""))+(u<c.length-1?/\s{2,}$/.test(d)?"<br>":" ":"")).join("")}</p>`}return a}const H=new Map,An=[["h","Heading","<b>H</b>"],["bold","Bold (Ctrl+B)","<b>B</b>"],["italic","Italic (Ctrl+I)","<i>I</i>"],["strike","Strikethrough","<s>S</s>"],null,["ul","Bulleted list",'<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/></svg>'],["ol","Numbered list",'<svg viewBox="0 0 24 24"><path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 5h1v4M4 9h2M4 15h2l-2 3h2"/></svg>'],["task","Checklist",'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="6" height="6" rx="1"/><path d="m4.5 7 1 1 2-2M12 7h9M3 15h6v6H3zM12 18h9"/></svg>'],null,["quote","Quote",'<svg viewBox="0 0 24 24"><path d="M7 7h4v4c0 3-2 5-4 6M15 7h4v4c0 3-2 5-4 6"/></svg>'],["code","Inline code (Ctrl+E)",'<svg viewBox="0 0 24 24"><path d="m8 7-5 5 5 5M16 7l5 5-5 5"/></svg>'],["codeblock","Code block",'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m9 10-2 2 2 2M15 10l2 2-2 2"/></svg>'],null,["link","Link (Ctrl+K)",'<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/></svg>'],["image","Image",'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/></svg>'],["table","Table",'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/></svg>'],["hr","Divider",'<svg viewBox="0 0 24 24"><path d="M3 12h18"/></svg>']];function Ie(t,e,n){return t+":"+e+":"+(n||"")}function Xe(t,e,n){if(t==="collection")return e.description||"";if(t==="folder")return e.folderDocs&&e.folderDocs[n]||"";const a=G(n);return a&&a.req&&a.req.description||""}function Et(t,e,n,a){const o=Ie(t,e.id,n);let r=H.get(o);r||(r={kind:t,cid:e.id,id:n,original:Xe(t,e,n),mode:"split"},r.value=r.original,H.set(o,r));const s=(r.value.trim().match(/\S+/g)||[]).length;return`<div class="md-ed mode-${r.mode}" data-md="${l(o)}">
      <div class="md-bar" role="toolbar" aria-label="Formatting">
        ${An.map(i=>i?`<button type="button" class="md-tool" data-md-cmd="${i[0]}" title="${l(i[1])}" aria-label="${l(i[1])}">${i[2]}</button>`:'<span class="md-sep"></span>').join("")}
        <span class="ct-grow"></span>
        <div class="md-modes" role="tablist">${[["write","Write"],["split","Split"],["preview","Preview"]].map(([i,c])=>`<button type="button" class="mini ct-seg ${r.mode===i?"on":""}" data-md-mode="${i}">${c}</button>`).join("")}</div>
      </div>
      <div class="md-panes">
        <textarea class="md-input" data-md-input spellcheck="true" placeholder="${l(a||"Write documentation in Markdown\u2026")}">${l(r.value)}</textarea>
        <div class="md-preview md-body">${r.value.trim()?pe(r.value):'<p class="md-empty">Nothing to preview yet.</p>'}</div>
      </div>
      <div class="md-foot"><span class="md-help">Markdown \xB7 <kbd>Ctrl</kbd>+<kbd>B</kbd> bold \xB7 <kbd>Ctrl</kbd>+<kbd>I</kbd> italic \xB7 <kbd>Ctrl</kbd>+<kbd>K</kbd> link \xB7 <kbd>Ctrl</kbd>+<kbd>S</kbd> save</span>
        <span class="ct-grow"></span><span class="md-count">${s} word${s===1?"":"s"}${r.value!==r.original?" \xB7 <b>unsaved</b>":""}</span>
        <button type="button" class="btn ct-btn" data-md-cancel>Cancel</button><button type="button" class="btn primary ct-btn" data-md-save>Save</button></div>
    </div>`}function Ye(t,e,n){return H.has(Ie(t,e,n))}function we(t){const e=t.closest(".md-ed");return e?{box:e,ed:H.get(e.dataset.md),ta:e.querySelector("[data-md-input]")}:null}function zn(t){const e=t.box.querySelector(".md-preview");e&&(e.innerHTML=t.ed.value.trim()?pe(t.ed.value):'<p class="md-empty">Nothing to preview yet.</p>');const n=(t.ed.value.trim().match(/\S+/g)||[]).length,a=t.box.querySelector(".md-count");a&&(a.innerHTML=`${n} word${n===1?"":"s"}${t.ed.value!==t.ed.original?" \xB7 <b>unsaved</b>":""}`)}function N(t,e,n,a){t.focus(),t.setSelectionRange(0,t.value.length),(!document.execCommand||!document.execCommand("insertText",!1,e))&&(t.value=e),t.setSelectionRange(n,a),t.dispatchEvent(new Event("input",{bubbles:!0}))}function ue(t,e){const n=t.value,a=t.selectionStart,o=t.selectionEnd,r=n.slice(a,o),s=(f,h,m)=>{const v=r||m;N(t,n.slice(0,a)+f+v+h+n.slice(o),a+f.length,a+f.length+v.length)},i=n.lastIndexOf(`
`,a-1)+1,c=n.indexOf(`
`,o)<0?n.length:n.indexOf(`
`,o),d=n.slice(i,c),u=f=>{const m=d.split(`
`).map(f).join(`
`);N(t,n.slice(0,i)+m+n.slice(c),i,i+m.length)};switch(e){case"bold":return s("**","**","bold text");case"italic":return s("_","_","italic text");case"strike":return s("~~","~~","text");case"code":return r.includes(`
`)?ue(t,"codeblock"):s("`","`","code");case"codeblock":{const f=r||"code",h=(a>0&&n[a-1]!==`
`?`
`:"")+"```json\n";return N(t,n.slice(0,a)+h+f+"\n```\n"+n.slice(o),a+h.length,a+h.length+f.length)}case"link":{const f=r||"link text",h="https://",m=`[${f}](${h})`,v=a+f.length+3;return N(t,n.slice(0,a)+m+n.slice(o),v,v+h.length)}case"image":{const f=`![${r||"alt text"}](https://)`,h=a+f.length-9;return N(t,n.slice(0,a)+f+n.slice(o),h,h+8)}case"h":return u(f=>{const h=/^(#{1,4})\s+/.exec(f);return h?h[1].length>=4?f.replace(/^#{1,4}\s+/,""):"#"+f:"## "+f});case"ul":return u(f=>/^\s*[-*+]\s+/.test(f)?f.replace(/^(\s*)[-*+]\s+/,"$1"):"- "+f);case"ol":{let f=0;return u(h=>/^\s*\d+[.)]\s+/.test(h)?h.replace(/^(\s*)\d+[.)]\s+/,"$1"):++f+". "+h)}case"task":return u(f=>/^\s*[-*]\s+\[[ xX]\]\s+/.test(f)?f.replace(/^(\s*)[-*]\s+\[[ xX]\]\s+/,"$1"):"- [ ] "+f);case"quote":return u(f=>/^\s*>\s?/.test(f)?f.replace(/^\s*>\s?/,""):"> "+f);case"hr":{const f=(a>0&&n[a-1]!==`
`?`
`:"")+`
---

`;return N(t,n.slice(0,a)+f+n.slice(o),a+f.length,a+f.length)}case"table":{const f=(a>0&&n[a-1]!==`
`?`

`:"")+`| Field | Type | Description |
| --- | --- | --- |
| id | string | Unique identifier |
`;return N(t,n.slice(0,a)+f+n.slice(o),a+f.indexOf("Field"),a+f.indexOf("Field")+5)}}}function _n(t,e){const n=t.key.toLowerCase(),a=t.ctrlKey||t.metaKey;if(a&&n==="b")return t.preventDefault(),ue(e,"bold");if(a&&n==="i")return t.preventDefault(),ue(e,"italic");if(a&&n==="k")return t.preventDefault(),ue(e,"link");if(a&&n==="e")return t.preventDefault(),ue(e,"code");if(a&&(n==="s"||n==="enter")){t.preventDefault();const c=e.closest(".md-ed").querySelector("[data-md-save]");c&&c.click();return}if(n==="escape"){t.preventDefault();const c=e.closest(".md-ed").querySelector("[data-md-cancel]");c&&c.click();return}const o=e.value,r=e.selectionStart,s=o.lastIndexOf(`
`,r-1)+1,i=o.slice(s,r);if(n==="tab"){if(t.preventDefault(),/^\s*([-*+]|\d+[.)])\s/.test(o.slice(s))){const c=t.shiftKey?o.slice(0,s)+o.slice(s).replace(/^ {1,2}/,""):o.slice(0,s)+"  "+o.slice(s),d=c.length-o.length;return N(e,c,r+d,r+d)}return t.shiftKey?void 0:N(e,o.slice(0,r)+"  "+o.slice(e.selectionEnd),r+2,r+2)}if(n==="enter"&&!t.shiftKey&&!a){const c=/^(\s*)([-*+]\s+\[[ xX]\]\s+|[-*+]\s+|(\d+)([.)])\s+)(.*)$/.exec(i);if(!c)return;if(t.preventDefault(),!c[5].trim())return N(e,o.slice(0,s)+o.slice(r),s,s);let d=c[2];c[3]?d=Number(c[3])+1+c[4]+" ":/\[[ xX]\]/.test(d)&&(d=d.replace(/\[[xX]\]/,"[ ]"));const u=`
`+c[1]+d;return N(e,o.slice(0,r)+u+o.slice(e.selectionEnd),r+u.length,r+u.length)}}function In(t,e){const{ed:n}=t,a=O(n.cid);if(!a)return;const o=n.value;if(n.kind==="collection")a.description=o;else if(n.kind==="folder")a.folderDocs=Object.assign({},a.folderDocs||{}),o.trim()?a.folderDocs[n.id]=o:delete a.folderDocs[n.id];else{const r=G(n.id);if(!r||!r.req)return;r.req.description=o;const s=q();(s&&s.state.tabs||[]).forEach(i=>{String(i.savedId)===String(n.id)&&i.req&&(i.req.description=o)})}H.delete(t.box.dataset.md),z(0),A("Documentation saved"),qn(e),setTimeout(()=>{de.delete(a.id),Z.delete(a.id)},1200)}function se(t){const e=new Date(t),n=(Date.now()-e.getTime())/1e3;return isNaN(n)?"":n<45?"just now":n<3600?Math.round(n/60)+" min ago":n<86400?Math.round(n/3600)+" h ago":n<86400*7?Math.round(n/86400)+" d ago":R(t,{month:"short",day:"numeric",year:"numeric"})}function Tt(t){const e=Fe(t),n=Fe(new Date().toISOString()),a=Fe(new Date(Date.now()-864e5).toISOString());return e===n?"Today":e===a?"Yesterday":R(t,{weekday:"short",month:"long",day:"numeric",year:"numeric"})}const Ze={added:["Added","add","+"],created:["Created","add","\u2605"],changed:["Edited","edit","\u270E"],renamed:["Renamed","ren","\u21BA"],removed:["Deleted","del","\u2212"],restored:["Restored","ren","\u27F2"]};function Ln(t){const e=Ze[t.action]||[t.action,"edit","\u2022"],n=t.target_type==="collection"?t.action==="created"?"collection":"collection settings":"request";return`<span class="chg-verb ${e[1]}">${l(e[0])}</span> ${l(n)} <b>${l(t.target_name||"")}</b>`}function Mn(t){const e=t.detail&&t.detail.fields||[];if(t.action==="renamed"){const a=e.find(o=>o.field==="name");return a?`<span class="chg-sub">from <s>${l(a.before)}</s></span>`:""}if(e.length)return`<span class="chg-chips">${e.slice(0,4).map(a=>`<span class="chg-chip">${l(a.label||a.field)}</span>`).join("")}${e.length>4?`<span class="chg-chip">+${e.length-4}</span>`:""}</span>`;const n=t.detail||{};return n.method||n.url?`<span class="chg-sub"><span class="ct-meth" style="color:${ne(n.method)}">${l(n.method||"")}</span> <code>${l(n.url||"")}</code></span>`:n.requests!=null?`<span class="chg-sub">${l(n.requests)} request${n.requests===1?"":"s"}</span>`:n.note?`<span class="chg-sub">${l(n.note)}</span>`:""}function jn(t){if(!t)return'<div class="ct-skel"></div><div class="ct-skel short"></div>';const e=(t.changes||[]).slice(0,6);if(!e.length)return'<div class="ov-empty-small">No changes yet. Edits to requests, docs and settings appear here.</div>';let n="";return`<ol class="ov-timeline">${e.map(a=>{const o=Tt(a.created_at),r=o!==n?`<li class="ov-tl-day">${l(o)}</li>`:"";n=o;const s=Ze[a.action]||["","edit","\u2022"];return r+`<li class="ov-tl-item"><span class="ov-tl-dot ${s[1]}">${s[2]}</span>
        <div class="ov-tl-main"><div class="ov-tl-title">${Ln(a)}</div>${Mn(a)}
        <div class="ov-tl-meta">${l(a.user||"")}${a.user?" \xB7 ":""}<time title="${l(R(a.created_at,{dateStyle:"medium",timeStyle:"short"}))}">${l(se(a.created_at))}</time></div></div></li>`}).join("")}</ol>`}function Dn(t,e){const n=ae(e),a=Ve(e),o=de.get(e.id),r=L.get(e.id),s=_e.get(e.id),i=String(e.description||""),c=q(),d=Object.keys(c&&c.state.envs||{}),u=Array.isArray(e.pinnedEnvs)?e.pinnedEnvs:[],f=e.auth&&e.auth.type||"none",h=n.filter(b=>b.req&&b.req.auth&&b.req.auth.type==="inherit").length,m=[(e.preRequest||"").trim()?"Pre-request":"",(e.tests||"").trim()?"Post-response":""].filter(Boolean),v={};n.forEach(b=>{const V=String(b.req&&b.req.method||"GET").toUpperCase();v[V]=(v[V]||0)+1});const y=n.filter(b=>b.req&&String(b.req.description||"").trim()).length,S=(s||[]).filter(b=>b.mode!=="performance"),T=S[0],_=S.filter(b=>b.status==="passed").length,Q=S.length?Math.round(_/S.length*100):null,te=S.length?Math.round(S.reduce((b,V)=>b+(Number(V.avg_time_ms)||0),0)/S.length):null,K=(b,V,Pe,be)=>`<${be?'a href="#" data-ct-tab="'+be+'"':"div"} class="kpi"><span class="kpi-l">${b}</span><b class="kpi-v">${V}</b><span class="kpi-s">${Pe||"&nbsp;"}</span></${be?"a":"div"}>`,Be=Ye("collection",e.id)?Et("collection",e,null,"Describe what this collection is for, how to authenticate, which environment to use\u2026"):i.trim()?`<div class="md-body ov-desc${t.ctDescMore?" expanded":" clamp"}">${pe(i)}</div><button type="button" class="ct-link-btn ov-more" data-ct-desc-more${t.ctDescMore?"":" hidden"}>${t.ctDescMore?"Show less":"Show more"}</button>`:`<div class="ov-empty"><div class="ov-empty-icon">${x.doc}</div><div><b>No description yet</b><p>Explain what this collection covers, how to authenticate and which environment to use.</p></div>
          <button type="button" class="btn primary ct-btn" data-ct-doc-edit="collection">${x.pen}Write description</button></div>`;return`<div class="ov">
      <section class="kpis">
        ${K("Requests",n.length,Object.entries(v).sort((b,V)=>V[1]-b[1]).slice(0,4).map(([b,V])=>`<span style="color:${ne(b)}">${l(b)}</span> ${V}`).join(" \xB7 ")||"none yet")}
        ${K("Folders",a.length,`${y}/${n.length} documented`,"docs")}
        ${K("Last run",T?`<span class="rn-status ${(Oe[T.status]||["",""])[1]}"><i></i>${l((Oe[T.status]||[T.status])[0])}</span>`:"\u2014",T?l(se(T.started_at)):"never run","runs")}
        ${K("Pass rate",Q==null?"\u2014":Q+"%",S.length?`${_} of ${S.length} runs`:"no runs yet","runs")}
        ${K("Avg. response",te==null?"\u2014":te+" ms",S.length?"across recent runs":"&nbsp;","runs")}
        ${K("Variables",r?Object.keys(r.collection||{}).length:"\u2026","collection scope","variables")}
      </section>
      <div class="ov-grid">
        <div class="ov-main">
          <section class="card">
            <header class="card-h"><h3>About this collection</h3><span class="ct-grow"></span>
              ${i.trim()&&!Ye("collection",e.id)?`<button type="button" class="mini ct-btn" data-ct-doc-edit="collection">${x.pen}Edit</button>`:""}
              <button type="button" class="mini ct-btn" data-ct-tab="docs">${x.doc}Documentation</button></header>
            <div class="card-b">${Be}</div>
          </section>
          <section class="card">
            <header class="card-h"><h3>Run history</h3><span class="ct-muted">last ${Math.min(S.length,30)} functional runs</span><span class="ct-grow"></span><a href="#" class="ct-link" data-ct-tab="runs">All runs &rarr;</a></header>
            <div class="card-b">${On(S.slice(0,30).reverse())}</div>
          </section>
          <section class="card">
            <header class="card-h"><h3>Requests <span class="ct-count">${n.length}</span></h3><span class="ct-grow"></span>
              <label class="ov-search">${x.search}<input class="field" data-ct-filter value="${l(t.ctFilter||"")}" placeholder="Filter by name, method or URL" spellcheck="false"></label></header>
            <div class="card-b flush"><div class="ct-reqs">${et(e,t.ctFilter||"",t)}</div></div>
          </section>
        </div>
        <aside class="ov-side">
          <section class="card">
            <header class="card-h"><h3>Details</h3></header>
            <dl class="ov-facts">
              <dt>Authorization</dt><dd><a href="#" data-ct-tab="auth">${l(oe(f))}</a>${f!=="none"?` <span class="ct-muted">\xB7 ${h} inherit${h===1?"s":""}</span>`:""}</dd>
              <dt>Scripts</dt><dd><a href="#" data-ct-tab="scripts">${m.length?l(m.join(" + ")):"None"}</a></dd>
              <dt>Created by</dt><dd>${l(o&&o.owner||"You")}</dd>
              <dt>Last updated</dt><dd>${o&&o.updatedAt?`<time title="${l(R(o.updatedAt,{dateStyle:"medium",timeStyle:"short"}))}">${l(se(o.updatedAt))}</time>`:"\u2014"}</dd>
              <dt>Monitors</dt><dd>${o?o.monitors.length?`<a href="#" data-ct-tab="runs" data-rn-goto="scheduled">${o.monitors.length} active</a>`:"None":"\u2026"}</dd>
              <dt>Mocks</dt><dd>${o?o.mocks.length?o.mocks.length+" endpoint"+(o.mocks.length===1?"":"s"):"None":"\u2026"}</dd>
            </dl>
          </section>
          <section class="card">
            <header class="card-h"><h3>Pinned environments</h3><span class="ct-grow"></span>
              <button type="button" class="ct-icon" data-ct-pin-menu title="Pin an environment" aria-label="Pin an environment">${x.plus}</button></header>
            <div class="card-b">
            ${u.length?u.map(b=>`<div class="ct-env${c&&c.state.env===b?" active":""}${d.includes(b)?"":" missing"}">
                <span class="ct-env-dot"></span><button type="button" class="ct-env-name" data-ct-env="${l(b)}" title="Use this environment">${l(b)}</button>
                ${e.defaultEnv===b?'<span class="ct-badge">DEFAULT</span>':""}
                <span class="ct-grow"></span>
                <span class="ct-env-acts">${e.defaultEnv===b?`<button type="button" data-ct-env-undefault="${l(b)}">Unset default</button>`:`<button type="button" data-ct-env-default="${l(b)}">Set default</button>`}
                  <button type="button" data-ct-env-unpin="${l(b)}" title="Unpin" aria-label="Unpin">&times;</button></span></div>`).join(""):'<div class="ov-empty-small">Pin the environments this collection is used with. The default one is selected when you open a request from it.</div>'}
            </div>
          </section>
          <section class="card">
            <header class="card-h"><h3>Recent activity</h3><span class="ct-grow"></span><a href="#" class="ct-link" data-ct-tab="changelog">Full changelog &rarr;</a></header>
            <div class="card-b">${jn(o)}</div>
          </section>
        </aside>
      </div>
    </div>`}function On(t){if(!t.length)return'<div class="ov-empty-small">No functional runs yet. <a href="#" data-ct-run>Run this collection</a> to see its history here.</div>';const e=Math.max(...t.map(n=>Number(n.duration_ms)||0),1);return`<div class="ov-chart" role="img" aria-label="Duration of recent runs">${t.map(n=>{const a=Math.max(6,Math.round((Number(n.duration_ms)||0)/e*100)),o=Oe[n.status]||["",""];return`<button type="button" class="ov-bar ${o[1]}" style="--h:${a}%" data-ar-open="${l(n.id)}" title="${l(o[0])} \xB7 ${l(R(n.started_at,{dateStyle:"medium",timeStyle:"short"}))} \xB7 ${l(pt(n.duration_ms))}"></button>`}).join("")}</div>
    <div class="ov-chart-legend"><span><i class="ok"></i>Passed</span><span><i class="bad"></i>Failed</span><span><i class="warn"></i>Stopped</span><span class="ct-grow"></span><span class="ct-muted">bar height = duration</span></div>`}function Rn(t){return t=Number(t)||0,t%86400===0?t/86400+" day(s)":t%3600===0?t/3600+" hour(s)":Math.round(t/60)+" min"}function et(t,e,n){const a=String(e||"").trim().toLowerCase(),o=n&&n.ctClosedFolders||{},r=(d,u)=>!a||[d.name,d.req&&d.req.method,d.req&&d.req.url,...u||[]].filter(Boolean).join(" ").toLowerCase().includes(a),s=(d,u)=>`<button type="button" class="ct-tree-row" style="--d:${u}" data-ct-open-req="${l(d.id)}">
        <span class="ct-meth" style="color:${ne(d.req&&d.req.method)}">${l(d.req&&d.req.method||"")}</span>
        <span class="ct-tree-main"><span class="ct-tree-name">${l(d.name)}</span><span class="ct-tree-url">${l(d.req&&d.req.url||"")}</span></span>
        ${d.req&&d.req.description?`<span class="ct-chip doc" title="Has documentation">${x.doc}</span>`:""}
        ${d.req&&d.req.auth&&d.req.auth.type==="inherit"?'<span class="ct-chip" title="Uses the collection authorization">inherits auth</span>':""}</button>`,i=(d,u,f)=>{let h="";return(d||[]).forEach(m=>{if(xe(m)){const v=i(m.items,u+1,f.concat(m.name||"")),y=ae({items:m.items}).length;if(a&&!v)return;const S=a||!o[m.id];h+=`<div class="ct-folder${S?" open":""}"><button type="button" class="ct-tree-row folder" style="--d:${u}" data-ct-folder-toggle="${l(m.id)}">${x.chev}${x.fold}<span class="ct-tree-name">${l(m.name)}</span><span class="ct-count">${y}</span></button>${S?v:""}</div>`}else r(m,f)&&(h+=s(m,u))}),h};return i(t.items,0,[])||(a?'<div class="ov-empty-small center">No requests match your filter.</div>':'<div class="ov-empty-small center">No requests yet.</div>')}async function Nn(t,e){I("/api/runs?collection="+encodeURIComponent(e.id)+"&limit=40").then(n=>{const a=JSON.stringify(_e.get(e.id)||null);_e.set(e.id,n.runs||[]),a!==JSON.stringify(_e.get(e.id))&&tt(t)}).catch(()=>{});try{const n=await I("/api/collections/"+encodeURIComponent(e.id)+"/overview"),a=de.get(e.id);de.set(e.id,n),(!a||JSON.stringify(a)!==JSON.stringify(n))&&tt(t)}catch{}L.get(e.id)||await U(e.id)&&tt(t)}function tt(t){const e=D();!e||e!==t||document.activeElement&&document.activeElement.closest&&document.activeElement.closest(".md-ed,[data-ct-filter],.chg-search")||k(t)}const nt=/^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|api-?key|x-auth-token|x-access-token|x-csrf-token|x-xsrf-token|token|access_token|refresh_token|client_secret)$|secret|password|passwd|session/i;function he(t,e,n){if(e=String(e??""),n||!nt.test(String(t))||!e||/^\s*\{\{[^}]+\}\}\s*$/.test(e))return e;const a=/^(Bearer|Basic|Token|Digest)\s+/i.exec(e);return(a?a[0]:"")+"\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022"}function Le(t,e,n){const a=t.body||{};return window.AEWShared.curlCommand({method:t.method,url:t.url,headers:Ct(t,e,n).map(o=>[o.k,o.v]),body:a.mode==="raw"&&a.raw||"",urlencoded:a.mode==="urlenc"?(a.urlenc||[]).filter(o=>o&&o.k&&o.on!==!1).map(o=>({k:o.k,v:he(o.k,o.v,n)})):null,form:a.mode==="form"?(a.form||[]).filter(o=>o&&o.k&&o.on!==!1).map(o=>({k:o.k,type:o.type,fileName:o.fileName,v:he(o.k,o.v,n)})):null,skipHeaders:[]})}function Ct(t,e,n){const a=(t.headers||[]).filter(s=>s&&s.k&&s.on!==!1).map(s=>({k:s.k,v:he(s.k,s.v||"",n)})),o=t.auth&&t.auth.type==="inherit"?e:t.auth;o&&o.type==="bearer"&&a.push({k:"Authorization",v:"Bearer "+(o.token&&/^\{\{.+\}\}$/.test(String(o.token).trim())?o.token:"<token>")}),o&&o.type==="basic"&&a.push({k:"Authorization",v:"Basic <credentials>"}),o&&o.type==="apikey"&&o.key&&o.addTo!=="query"&&a.push({k:o.key,v:"<api-key>"});const r=t.body||{};return r.mode==="raw"&&r.raw&&!a.some(s=>/^content-type$/i.test(s.k))&&a.push({k:"Content-Type",v:(r.lang||"json")==="json"?"application/json":r.lang==="xml"?"application/xml":"text/plain"}),a}function at(t,e,n){let a=t.url||"",o="";const r=/^(?:https?:\/\/)?([^/?#]*)(.*)$/i.exec(a);r&&(o=r[1],a=r[2]||"/");const s=[`${t.method||"GET"} ${a||"/"} HTTP/1.1`];o&&s.push("Host: "+o),Ct(t,e,n).forEach(d=>s.push(d.k+": "+d.v));const i=t.body||{};let c="";return i.mode==="raw"&&i.raw&&(c=i.raw),i.mode==="urlenc"&&(c=(i.urlenc||[]).filter(d=>d&&d.k&&d.on!==!1).map(d=>encodeURIComponent(d.k)+"="+encodeURIComponent(he(d.k,d.v||"",n))).join("&")),i.mode==="form"&&(c=(i.form||[]).filter(d=>d&&d.k&&d.on!==!1).map(d=>`--boundary
Content-Disposition: form-data; name="${d.k}"

${d.type==="file"?"<file>":he(d.k,d.v||"",n)}`).join(`
`)+`
--boundary--`),s.join(`
`)+(c?`

`+c:"")}const X=t=>t.replace(/\{\{\s*[\w.\-]+\s*\}\}/g,e=>`<span class="dk-var">${e}</span>`);function $e(t){return l(t).replace(/(&quot;(?:[^&\\]|\\.|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,(e,n,a,o,r)=>n?a?`<span class="dk-key">${n}</span>${a}`:`<span class="dk-str">${X(n)}</span>`:o?`<span class="dk-lit">${o}</span>`:`<span class="dk-num">${r}</span>`)}function At(t){const e=/(--data(?:-raw)? )'([\s\S]*)'\s*$/.exec(t);if(e){const n=t.slice(0,e.index),a=e[2].replace(/'\\''/g,"'");let o;try{JSON.parse(a),o=$e(a)}catch{o=/^\s*[{[]/.test(a)?$e(a):`<span class="dk-str">${X(l(a))}</span>`}return zt(n)+`<span class="dk-flag">${e[1].trim()}</span> <span class="dk-q">'</span>${o}<span class="dk-q">'</span>`}return zt(t)}function zt(t){return l(t).split(`
`).map(e=>e.replace(/^(\s*)(curl)\b/,'$1<span class="dk-cmd">$2</span>').replace(/(\s)(--?[a-zA-Z][\w-]*)/g,'$1<span class="dk-flag">$2</span>').replace(/(&#39;)(.*?)(&#39;)(?=\s|$)/g,(n,a,o,r)=>{const s=/^([\w-]+)(:\s)(.*)$/.exec(o),i=s?`<span class="dk-hname">${s[1]}</span>${s[2]}<span class="dk-hval">${X(s[3])}</span>`:`<span class="dk-str">${X(o)}</span>`;return`<span class="dk-q">${a}</span>${i}<span class="dk-q">${r}</span>`}).replace(/(\s)(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)(\s)/,'$1<span class="dk-method">$2</span>$3').replace(/\\$/,'<span class="dk-cont">\\</span>')).join(`
`)}function _t(t){const[e,...n]=String(t).split(`

`);let o=e.split(`
`).map((r,s)=>{if(s===0){const c=/^(\S+)\s+(\S+)\s+(HTTP\/[\d.]+)$/.exec(r);return c?`<span class="dk-method">${l(c[1])}</span> <span class="dk-str">${X(l(c[2]))}</span> <span class="dk-flag">${l(c[3])}</span>`:l(r)}const i=/^([^:]+)(:\s?)(.*)$/.exec(r);return i?`<span class="dk-hname">${l(i[1])}</span>${l(i[2])}<span class="dk-hval">${X(l(i[3]))}</span>`:l(r)}).join(`
`);if(n.length){const r=n.join(`

`);let s=r;try{s=JSON.stringify(JSON.parse(r),null,2),o+=`

`+$e(s)}catch{o+=`

`+X(l(r))}}return o}function Bn(t,e){return t?l(t).replace(/\{\{\s*([\w.\-]+)\s*\}\}/g,(n,a)=>{const o=Object.prototype.hasOwnProperty.call(e,a);return`<span class="doc-var${o?"":" missing"}" title="${l(o?a+" = "+e[a]:a+" is not defined in the active environment or this collection")}">${n}</span>`}).replace(/([?&])([^=&<]+)=/g,'$1<span class="doc-qk">$2</span>='):'<span class="doc-url-empty">No URL</span>'}const ot=8;function Me(t,e,n){n=n||{};const a=(t||[]).filter(i=>i&&String(i.k||"").trim());if(!a.length)return"";const o=a.filter(i=>nt.test(String(i.k))&&i.v&&!/^\s*\{\{[^}]+\}\}\s*$/.test(String(i.v))).length,r=i=>{const c=nt.test(String(i.k))&&i.v&&!/^\s*\{\{[^}]+\}\}\s*$/.test(String(i.v)),d=he(i.k,i.v||"",n.reveal),u=String(d).length>140;return`<div class="doc-kv-row${i.on===!1?" off":""}">
        <div class="doc-k">${l(i.k)}${i.on===!1?"<em>disabled</em>":""}${c?`<em class="doc-sens">${x.lock}${n.reveal?"sensitive":"hidden"}</em>`:""}</div>
        <div class="doc-v${u?" long":""}"><code>${d?X(l(d)):'<span class="ct-muted">empty</span>'}</code>${u?'<button type="button" class="ct-link-btn doc-v-more" data-doc-vmore>Show more</button>':""}${i.d?`<p>${l(i.d)}</p>`:""}</div></div>`},s=a.length-ot;return`<section class="doc-sec"><h4>${l(e)}<span>${a.length}</span>${o&&n.id?`<button type="button" class="ct-link-btn doc-reveal" data-doc-reveal="${l(n.id)}">${n.reveal?"Hide":"Show"} ${o} sensitive value${o===1?"":"s"}</button>`:""}</h4>
      <div class="doc-kv${s>0?" collapsible":""}">${a.slice(0,ot).map(r).join("")}
        ${s>0?`<div class="doc-kv-more" hidden>${a.slice(ot).map(r).join("")}</div><button type="button" class="doc-kv-toggle" data-doc-kvmore>Show ${s} more</button>`:""}</div></section>`}function Pn(t,e){if(!t||t.mode==="none"||!t.mode)return"";if(t.mode==="raw"&&String(t.raw||"").trim()){let n=String(t.raw),a=t.lang||"text",o;if(a==="json"){try{n=JSON.stringify(JSON.parse(n),null,2)}catch{}o=$e(n)}else o=X(l(n));return`<section class="doc-sec"><h4>Body<span>${l(a)}</span></h4><pre class="md-code doc-pre"><code>${o}</code></pre></section>`}return t.mode==="form"?Me(t.form,"Body \xB7 form-data",e):t.mode==="urlenc"?Me(t.urlenc,"Body \xB7 x-www-form-urlencoded",e):""}function rt(t,e,n,a,o){return Ye(t,e.id,n)?Et(t,e,n):a.trim()?`<div class="doc-desc md-body" data-ct-doc-edit="${t}" data-ct-doc-id="${l(n||"")}" title="Click to edit">${pe(a)}<span class="doc-desc-edit">${x.pen}Edit</span></div>`:`<button type="button" class="doc-add" data-ct-doc-edit="${t}" data-ct-doc-id="${l(n||"")}">${x.plus}${l(o)}</button>`}const J=new Map;function st(t){const e=J.get(t);if(!e||e.state==="loading")return'<div class="doc-ex-body"><div class="ct-skel"></div><div class="ct-skel short"></div></div>';if(e.state==="none")return'<div class="doc-ex-empty">No response yet. Send the request once and its latest response appears here.</div>';if(e.state==="error")return'<div class="doc-ex-empty">Could not load the last response.</div>';let n=String(e.body||""),a="";const o=String(e.headers&&(e.headers["content-type"]||e.headers["Content-Type"])||"");if(/json/i.test(o)||/^\s*[{[]/.test(n))try{n=JSON.stringify(JSON.parse(n),null,2),a="json"}catch{}const r=n.split(`
`),s=r.length>40||n.length>6e3,i=s&&!e.full?r.slice(0,40).join(`
`).slice(0,6e3):n,c=Number(e.status)||0;return`<div class="doc-ex-meta"><span class="doc-status ${c>=200&&c<300?"ok":c>=300&&c<400?"warn":"bad"}">${l(c||"ERR")} ${l(e.statusText||"")}</span>
        <span>${l(e.time||0)} ms</span><span title="${l(R(e.at,{dateStyle:"medium",timeStyle:"short"}))}">${l(se(e.at))}</span><span class="ct-grow"></span>
        <button type="button" class="ct-link-btn" data-ct-copy-resp="${l(t)}">Copy</button></div>
      ${n?`<pre class="md-code doc-pre"${a?` data-lang="${a}"`:""}><code>${a==="json"?$e(i):l(i)}</code></pre>${s&&!e.full?`<button type="button" class="ct-link-btn doc-more" data-ct-resp-more="${l(t)}">Show full response (${r.length} lines)</button>`:""}`:'<div class="doc-ex-empty">Empty body.</div>'}`}async function Vn(t){if(J.has(t))return;J.set(t,{state:"loading"});const e=()=>{document.querySelectorAll(`[data-doc-example="${CSS.escape(t)}"]`).forEach(n=>{n.innerHTML=st(t)})};try{const a=((await I("/api/history/request?key="+encodeURIComponent("saved:"+t)+"&limit=1")).items||[])[0];if(!a){J.set(t,{state:"none"}),e();return}const r=(await I("/api/history/"+encodeURIComponent(a.id))).entry||{};let s=r.res_headers;if(typeof s=="string")try{s=JSON.parse(s)}catch{s={}}J.set(t,{state:"ok",status:r.status,statusText:r.status_text,time:r.time_ms,headers:s||{},body:r.res_body||"",at:r.created_at||a.at})}catch{J.set(t,{state:"error"})}e()}function Fn(t,e,n,a,o){const r=n.req||{},s=e.auth||{type:"none"},i=r.auth&&r.auth.type==="inherit",c=i?s:r.auth||{type:"none"},d=t.docLang&&t.docLang[n.id]||"curl",u=!!(t.docReveal&&t.docReveal[n.id]),f=d==="http"?at(r,s,u):Le(r,s,u);return`<article class="doc-req" id="doc-${l(n.id)}" data-doc-id="${l(n.id)}">
      <header class="doc-req-h">
        <span class="doc-meth" style="--m:${ne(r.method)}">${l(r.method||"GET")}</span>
        <div class="doc-req-title"><h3>${l(n.name)}</h3>${a.length?`<div class="doc-crumb">${a.map(l).join(" <span>/</span> ")}</div>`:""}</div>
        <span class="ct-grow"></span>
        <button type="button" class="mini ct-btn" data-ct-open-req="${l(n.id)}">Open request</button>
      </header>
      <div class="doc-url"><code>${Bn(r.url,o)}</code>${r.url?`<button type="button" class="ct-icon" data-ct-copy="${l(r.url)}" title="Copy URL" aria-label="Copy URL">${x.copy}</button>`:""}</div>
      <div class="doc-cols">
        <div class="doc-left">
          ${rt("request",e,n.id,String(r.description||""),"Add description")}
          <section class="doc-sec"><h4>Authorization</h4>
            <div class="doc-auth"><b>${l(oe(c.type||"none"))}</b>${i?'<span class="ct-chip">inherited from collection</span>':""}</div></section>
          ${Me(r.params,"Query params",{id:n.id,reveal:u})}${Me(r.headers,"Headers",{id:n.id,reveal:u})}${Pn(r.body,{id:n.id,reveal:u})}
        </div>
        <aside class="doc-right">
          <div class="doc-ex">
            <div class="doc-ex-h"><span>Example request</span><span class="ct-grow"></span>
              <div class="md-modes sm">${[["curl","cURL"],["http","HTTP"]].map(([h,m])=>`<button type="button" class="mini ct-seg ${d===h?"on":""}" data-doc-lang="${h}" data-doc-for="${l(n.id)}">${m}</button>`).join("")}</div>
              <button type="button" class="ct-link-btn" data-ct-copy-code="${l(n.id)}">Copy</button></div>
            <pre class="md-code doc-pre doc-code" data-doc-codelang="${d}"><code>${d==="http"?_t(f):At(f)}</code></pre>
          </div>
          <div class="doc-ex">
            <div class="doc-ex-h"><span>Example response</span></div>
            <div data-doc-example="${l(n.id)}">${st(n.id)}</div>
          </div>
        </aside>
      </div>
    </article>`}function Un(t,e){const n=String(t.ctDocFilter||"").trim().toLowerCase(),a=Object.assign({},(L.get(e.id)||{}).global||{},(L.get(e.id)||{}).collection||{},He()),o=[],r=[],s=e.auth||{type:"none"};let i=0;const c=(d,u,f)=>{(d||[]).forEach(h=>{if(xe(h)){const v=r.length,y=o.length;o.push(`<a href="#" class="doc-toc-row folder" style="--d:${u}" data-ct-doc-jump="doc-${l(h.id)}">${x.fold}<span>${l(h.name)}</span></a>`);const S=e.folderDocs&&e.folderDocs[h.id]||"";r.push(`<section class="doc-folder" id="doc-${l(h.id)}" data-doc-id="${l(h.id)}"><h2 class="doc-h2">${x.fold}${l(h.name)}</h2>${rt("folder",e,h.id,S,"Add folder description")}</section>`),c(h.items,u+1,f.concat(h.name)),n&&r.length===v+1&&(r.length=v,o.length=y);return}const m=h.req||{};n&&![h.name,m.method,m.url,...f].join(" ").toLowerCase().includes(n)||(i++,o.push(`<a href="#" class="doc-toc-row" style="--d:${u}" data-ct-doc-jump="doc-${l(h.id)}"><span class="ct-meth" style="color:${ne(m.method)}">${l(m.method||"")}</span><span>${l(h.name)}</span></a>`),r.push(Fn(t,e,h,f,a)))})};return c(e.items,0,[]),`<div class="doc">
      <nav class="doc-toc" aria-label="Documentation contents">
        <label class="ov-search">${x.search}<input class="field" data-ct-doc-filter value="${l(t.ctDocFilter||"")}" placeholder="Search docs" spellcheck="false"></label>
        <div class="doc-toc-list"><a href="#" class="doc-toc-row intro" data-ct-doc-jump="doc-intro">Introduction</a>${o.join("")}</div>
      </nav>
      <div class="doc-main">
        <section class="doc-intro" id="doc-intro" data-doc-id="intro">
          <h1 class="doc-h1">${l(e.name)}</h1>
          <div class="doc-meta"><span>${x.req}${ae(e).length} request${ae(e).length===1?"":"s"}</span><span>${x.fold}${Ve(e).length} folder${Ve(e).length===1?"":"s"}</span>
            <span>Authorization: <b>${l(oe(s.type||"none"))}</b></span>${(e.pinnedEnvs||[]).length?`<span>Environments: ${(e.pinnedEnvs||[]).map(d=>`<b>${l(d)}</b>`).join(", ")}</span>`:""}</div>
          ${rt("collection",e,null,String(e.description||""),"Add a collection description")}
        </section>
        ${r.join("")||`<div class="ov-empty-small center">${n?"No requests match your search.":"This collection has no requests yet."}</div>`}
      </div>
    </div>`}let ke=null,je=null;function Hn(){const t=document.querySelector(".ct-root .doc-main");if(!t)return;ke&&ke.disconnect(),je&&je.disconnect(),ke=new IntersectionObserver(n=>n.forEach(a=>{if(a.isIntersecting){const o=a.target.dataset.docExample;ke.unobserve(a.target),Vn(o)}}),{root:t,rootMargin:"300px 0px"}),t.querySelectorAll("[data-doc-example]").forEach(n=>{(!J.has(n.dataset.docExample)||J.get(n.dataset.docExample).state==="loading")&&ke.observe(n)});const e=new Map([...document.querySelectorAll(".ct-root [data-ct-doc-jump]")].map(n=>[n.dataset.ctDocJump,n]));je=new IntersectionObserver(n=>{const a=n.filter(r=>r.isIntersecting).sort((r,s)=>r.boundingClientRect.top-s.boundingClientRect.top)[0];if(!a)return;e.forEach(r=>r.classList.remove("on"));const o=e.get(a.target.id);o&&(o.classList.add("on"),o.scrollIntoView({block:"nearest"}))},{root:t,rootMargin:"0px 0px -65% 0px"}),t.querySelectorAll(".doc-intro,.doc-folder,.doc-req").forEach(n=>je.observe(n))}const Z=new Map;function It(t,e){const n=Z.get(e.id),a=t.clFilter||"all",o=n&&n.counts||{},r=[["all","All",n?n.total:null],["edited","Edited",o.edited],["added","Added",o.added],["renamed","Renamed",o.renamed],["deleted","Deleted",o.deleted]];return`<div class="chg">
      <div class="chg-head">
        <div class="chg-title"><h2>Changelog</h2><p>Every change to requests, documentation and settings of <b>${l(e.name)}</b>, newest first.</p></div>
        <span class="ct-grow"></span>
        <label class="ov-search chg-search">${x.search}<input class="field" data-cl-q value="${l(t.clQ||"")}" placeholder="Search by request name" spellcheck="false"></label>
        <button type="button" class="mini ct-btn" data-cl-expand>${t.clExpandAll?"Collapse all":"Expand all"}</button>
      </div>
      <div class="chg-filters" role="tablist">${r.map(([s,i,c])=>`<button type="button" class="mini ct-btn chg-pill${a===s?" on":""}" data-cl-filter="${s}" aria-selected="${a===s}">${i}${c!=null?`<span>${c}</span>`:""}</button>`).join("")}</div>
      <div class="chg-list">${Lt(t,e,n)}</div>
    </div>`}function Kn(t){const e=String(t||"?").trim().split(/\s+/);return((e[0]||"?")[0]+(e.length>1?e[e.length-1][0]:"")).toUpperCase()}function Jn(t){let e=0;for(const n of String(t||""))e=e*31+n.charCodeAt(0)>>>0;return`hsl(${e%360} 55% 45%)`}const Qn={added:"added",created:"created",changed:"edited",renamed:"renamed",removed:"deleted",restored:"restored"};function Lt(t,e,n){if(!n||n.loading&&!n.changes.length)return'<div class="ct-skel"></div><div class="ct-skel"></div><div class="ct-skel short"></div>';if(!n.changes.length)return`<div class="rn-empty">${x.clock}<b>No changes ${t.clQ||t.clFilter&&t.clFilter!=="all"?"match":"yet"}</b><span>${t.clQ||t.clFilter&&t.clFilter!=="all"?"Try another filter or search.":"Edits to requests, documentation and settings will be recorded here."}</span></div>`;const a=t.clOpen||(t.clOpen={}),o=[];n.changes.forEach(s=>{const i=Tt(s.created_at),c=o[o.length-1];c&&c.d===i?c.items.push(s):o.push({d:i,items:[s]})});let r=o.map(s=>`<section class="chg-day"><header class="chg-day-h"><span>${l(s.d)}</span><span class="chg-day-n">${s.items.length} change${s.items.length===1?"":"s"}</span></header>
      ${s.items.map(i=>{const c=Ze[i.action]||["","edit","\u2022"],d=i.detail||{},u=d.fields||[],f=u.length>0,h=f&&(t.clExpandAll?a[i.id]!==!1:!!a[i.id]),m=i.target_type==="request"?G(i.target_id):null,v=d.method||m&&m.req&&m.req.method||"",y=d.url||m&&m.req&&m.req.url||"",S=m?Wn(e,m.id):[],T=i.user||"Someone";return`<article class="chg-item${h?" open":""}" data-cl-id="${l(i.id)}">
          <span class="chg-avatar" style="background:${Jn(T)}" title="${l(T)}">${l(Kn(T))}</span>
          <div class="chg-main">
            <div class="chg-line"><b>${l(T)}</b> <span class="chg-verb ${c[1]}">${l(Qn[i.action]||i.action)}</span>
              ${i.target_type==="collection"?i.action==="created"?"the collection":"collection settings":"request"} <b class="chg-target">${l(i.target_name||"")}</b>
              <span class="chg-type ${c[1]}">${c[2]}</span></div>
            <div class="chg-sub">
              ${v||y?`<span class="chg-req"><span class="ct-meth" style="color:${ne(v)}">${l(v)}</span><code>${l(y||"\u2014")}</code></span>`:""}
              ${S.length?`<span class="chg-path">${x.fold}${S.map(l).join(" / ")}</span>`:""}
              ${i.action==="renamed"&&u.find(_=>_.field==="name")?`<span class="chg-from">was <s>${l(u.find(_=>_.field==="name").before)}</s></span>`:""}
              ${d.requests!=null?`<span>${l(d.requests)} request${d.requests===1?"":"s"}</span>`:""}
              ${d.note?`<span class="chg-note">${l(d.note)}</span>`:""}
            </div>
            ${u.length&&i.action!=="renamed"?`<div class="chg-chips">${u.map(_=>`<span class="cl-chip">${l(_.label||_.field)}</span>`).join("")}</div>`:""}
            ${f?`<button type="button" class="ct-link-btn chg-toggle" data-cl-toggle="${l(i.id)}">${h?"Hide changes":`View ${u.length} change${u.length===1?"":"s"}`}</button>`:""}
            ${h?`<div class="chg-diff">${u.map(Gn).join("")}</div>`:""}
          </div>
          <div class="chg-side">
            <time title="${l(R(i.created_at,{dateStyle:"full",timeStyle:"medium"}))}">${l(R(i.created_at,{hour:"numeric",minute:"2-digit"}))}</time>
            <span class="ct-muted">${l(se(i.created_at))}</span>
            ${m&&i.action!=="removed"?`<button type="button" class="mini ct-btn" data-ct-open-req="${l(i.target_id)}">Open</button>`:""}
          </div>
        </article>`}).join("")}
    </section>`).join("");return n.hasMore?r+=`<div class="chg-more"><button type="button" class="btn ct-btn" data-cl-more${n.loading?" disabled":""}>${n.loading?"Loading\u2026":"Load older changes"}</button></div>`:r+=`<div class="chg-end">That\u2019s everything \u2014 ${n.total} change${n.total===1?"":"s"} in total.</div>`,r}function Wn(t,e){let n=null;return ce(t.items,(a,o,r)=>{String(a.id)===String(e)&&(n=r)}),n||[]}function Gn(t){const e=String(t.before??""),n=String(t.after??"");if(!e.includes(`
`)&&!n.includes(`
`)&&e.length<160&&n.length<160)return`<div class="chg-field"><div class="chg-field-h">${l(t.label||t.field)}</div>
      <div class="chg-inline">${e?`<span class="chg-del">${l(e)}</span>`:'<span class="ct-muted">(empty)</span>'}<span class="chg-arrow">\u2192</span>${n?`<span class="chg-ins">${l(n)}</span>`:'<span class="ct-muted">(empty)</span>'}</div></div>`;const o=e?e.split(`
`):[],r=n?n.split(`
`):[];let s;window.AEWCompare&&window.AEWCompare._diff&&o.length+r.length<4e3?s=window.AEWCompare._diff(o,r):s=o.map((u,f)=>({t:"-",a:f})).concat(r.map((u,f)=>({t:"+",b:f})));const i=new Uint8Array(s.length);s.forEach((u,f)=>{if(u.t!=="=")for(let h=Math.max(0,f-2);h<=Math.min(s.length-1,f+2);h++)i[h]=1});let c="",d=0;return s.forEach((u,f)=>{if(!i[f]){d++;return}d&&(c+=`<div class="chg-dl fold">\u22EF ${d} unchanged line${d===1?"":"s"}</div>`,d=0);const h=u.t==="+"?r[u.b]:o[u.a];c+=`<div class="chg-dl ${u.t==="+"?"ins":u.t==="-"?"del":""}"><span class="chg-sign">${u.t==="="?" ":u.t}</span><code>${l(h)||"&nbsp;"}</code></div>`}),d&&(c+=`<div class="chg-dl fold">\u22EF ${d} unchanged line${d===1?"":"s"}</div>`),`<div class="chg-field"><div class="chg-field-h">${l(t.label||t.field)}</div><div class="chg-lines">${c}</div></div>`}async function it(t,e,n){const a=[t.clFilter||"all",t.clQ||""].join("|");let o=Z.get(e.id);(!o||o.key!==a||!n)&&(o={key:a,changes:n&&o?o.changes:[],hasMore:!1,next:null,total:o?o.total:0,loading:!0}),o.loading=!0,Z.set(e.id,o),n&&ct(t,e);const r=new URLSearchParams({limit:"40"});t.clFilter&&t.clFilter!=="all"&&r.set("action",t.clFilter),t.clQ&&r.set("q",t.clQ),n&&o.next&&r.set("before",o.next);try{const s=await I("/api/collections/"+encodeURIComponent(e.id)+"/changelog?"+r);if(Z.get(e.id)!==o)return;const i=new Set(o.changes.map(c=>c.id));o.changes=o.changes.concat((s.changes||[]).filter(c=>!i.has(c.id))),o.hasMore=!!s.hasMore,o.next=s.next,o.total=s.total,o.counts=s.counts||o.counts}catch(s){A("Could not load the changelog: "+s.message,!0)}o.loading=!1,ct(t,e)}function ct(t,e){if(D()!==t||t.ctab!=="changelog")return;const a=document.querySelector(".ct-root .chg-list");a&&(a.innerHTML=Lt(t,e,Z.get(e.id)));const o=Z.get(e.id),r=document.querySelector(".ct-root .chg-filters");if(r&&o){const s=document.createElement("div");s.innerHTML=It(t,e);const i=s.querySelector(".chg-filters");i&&(r.innerHTML=i.innerHTML)}}const Mt={none:["No Auth","Requests that inherit are sent without an Authorization header."],bearer:["Bearer Token","Sends <code>Authorization: Bearer &lt;token&gt;</code> with every request that inherits \u2014 the usual choice for JWT / OAuth access tokens."],basic:["Basic Auth","Sends <code>Authorization: Basic base64(username:password)</code>."],apikey:["API Key","Sends a key/value pair as a header or a query parameter, e.g. <code>X-API-Key</code>."],oauth2:["OAuth 2.0","Gets an access token from your identity provider (client credentials, refresh token or authorization code) and sends <code>Authorization: Bearer &lt;access token&gt;</code> with every request that inherits."]};function fe(t,e,n,a){return`<div class="au-field"><label for="au-${t}">${l(e)}</label>
      <div class="au-input"><input id="au-${t}" class="field" type="password" name="aew-col-${t}" data-ct-auth="${t}" value="${l(n||"")}" placeholder="${l(a||"")}" autocomplete="new-password" data-lpignore="true" data-1p-ignore="true" spellcheck="false">
      <button type="button" class="ct-icon" data-au-eye="${t}" title="Show / hide" aria-label="Show or hide ${l(e)}">${x.eye}</button></div></div>`}function ee(t,e,n,a){return`<div class="au-field"><label for="au-${t}">${l(e)}</label><div class="au-input"><input id="au-${t}" class="field" name="aew-col-${t}" data-ct-auth="${t}" value="${l(n||"")}" placeholder="${l(a||"")}" autocomplete="off" data-lpignore="true" data-1p-ignore="true" spellcheck="false"></div></div>`}function jt(t,e){const n=t.auth||{type:"none"},a=We(n,Qe(t)),o=Object.entries(a.headers).map(([i,c])=>[i,c]).concat(a.query.map(([i,c])=>["?"+i,c]));if(!o.length)return'<div class="au-prev-empty">Nothing is added to inheriting requests.</div>';const r=i=>{if(e)return l(i);const c=/^(Bearer |Basic )?(.*)$/.exec(String(i)),d=c[2]||"";return l((c[1]||"")+(d.length>12?d.slice(0,3):"")+"\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022")},s=o.some(([,i])=>/\{\{.+?\}\}/.test(i));return`<pre class="au-prev"><code>${o.map(([i,c])=>`<b>${l(i.startsWith("?")?"query "+i.slice(1):i)}:</b> ${r(c)}`).join(`
`)}</code></pre>
      ${s?'<div class="au-warn">Some {{variables}} are not defined in the active environment or this collection.</div>':""}`}function Xn(t,e){const n=t.auth||{type:"none"},a=n.type||"none",o=Mt[a]||Mt.none,r=ae(t),s=r.filter(c=>c.req&&c.req.auth&&c.req.auth.type==="inherit");let i="";if(a==="bearer"&&(i=fe("token","Token",n.token,"{{token}}")),a==="basic"&&(i=ee("user","Username",n.user,"")+fe("pass","Password",n.pass,"")),a==="apikey"&&(i=ee("key","Key",n.key,"X-API-Key")+fe("val","Value",n.val,"{{apiKey}}")+`<div class="au-field"><label>Add to</label><div class="au-input"><select class="field sel" data-ct-auth="addTo"><option value="header"${n.addTo!=="query"?" selected":""}>Header</option><option value="query"${n.addTo==="query"?" selected":""}>Query params</option></select></div></div>`),a==="oauth2"){const c=n.grantType||"client_credentials";i=fe("token","Access token",n.token,"Fetched below, or paste one / {{accessToken}}")+ee("tokenUrl","Token URL",n.tokenUrl,"https://issuer/oauth/token")+`<div class="au-field"><label>Grant type</label><div class="au-input"><select class="field sel" data-ct-auth="grantType">${[["client_credentials","Client credentials"],["refresh_token","Refresh token"],["authorization_code","Authorization code"]].map(([d,u])=>`<option value="${d}"${c===d?" selected":""}>${u}</option>`).join("")}</select></div></div>`+ee("clientId","Client ID",n.clientId,"{{clientId}}")+fe("clientSecret","Client secret",n.clientSecret,"{{clientSecret}}")+ee("scope","Scope",n.scope,"read write")+(c==="refresh_token"?fe("refreshToken","Refresh token",n.refreshToken,""):"")+(c==="authorization_code"?ee("code","Authorization code",n.code,"")+ee("redirectUri","Redirect URI",n.redirectUri,"https://app/callback")+ee("codeVerifier","PKCE code verifier",n.codeVerifier,"optional"):"")+`<div class="au-field"><label></label><div class="au-input au-fetch"><button type="button" class="btn primary ct-btn" data-au-fetch>Get new access token</button><span class="au-fetch-status" data-au-fetch-status>${n.tokenFetchedAt?"Token fetched "+l(se(n.tokenFetchedAt)):""}</span></div></div>`}return`<div class="sec-page au">
      <div class="sec-intro"><h2>Authorization</h2><p>Set it once here; every request set to <b>Inherit auth from parent</b> uses it, in Send and in the Collection Runner.</p></div>
      <div class="au-grid">
        <section class="card">
          <header class="card-h"><h3>Type</h3></header>
          <div class="card-b au-type">
            <select class="field sel" data-ct-auth="type" aria-label="Auth type">${["none","bearer","basic","apikey","oauth2"].map(c=>`<option value="${c}"${a===c?" selected":""}>${oe(c)}</option>`).join("")}</select>
            <p class="au-desc">${o[1]}</p>
            <p class="ct-muted">Values can use variables such as <code>{{token}}</code>: the active environment wins, then this collection\u2019s variables.</p>
          </div>
        </section>
        <section class="card">
          <header class="card-h"><h3>${l(o[0])}</h3><span class="ct-grow"></span>${a!=="none"?`<button type="button" class="mini ct-btn" data-au-reveal>${e.auReveal?"Hide values":"Show values"}</button>`:""}</header>
          <div class="card-b">${i||'<div class="au-prev-empty">No fields \u2014 pick a type on the left to add authorization.</div>'}
            <div class="au-sub">Preview of what inheriting requests send</div>
            <div data-au-preview>${jt(t,!!e.auReveal)}</div>
          </div>
        </section>
      </div>
      <section class="card au-reqs">
        <header class="card-h"><h3>Requests <span class="ct-count">${s.length} of ${r.length} inherit</span></h3><span class="ct-grow"></span>
          ${r.length>s.length?'<button type="button" class="mini ct-btn" data-ct-inherit-all>Make all inherit</button>':""}</header>
        <div class="card-b flush">${r.length?r.map(c=>{const d=c.req&&c.req.auth&&c.req.auth.type||"none",u=d==="inherit";return`<div class="au-row"><span class="ct-meth" style="color:${ne(c.req&&c.req.method)}">${l(c.req&&c.req.method||"")}</span>
            <button type="button" class="au-name" data-ct-open-req="${l(c.id)}">${l(c.name)}</button><span class="ct-grow"></span>
            ${u?`<span class="ct-chip">inherits \xB7 ${l(oe(a))}</span>`:`<span class="au-own">own: ${l(d==="none"?"No Auth":oe(d)||d)}</span>`}
            <button type="button" class="mini ct-btn" data-au-set="${l(c.id)}" data-au-mode="${u?"none":"inherit"}">${u?"Use No Auth":"Inherit"}</button></div>`}).join(""):'<div class="ov-empty-small center">No requests in this collection yet.</div>'}</div>
      </section>
    </div>`}const Dt={pre:[["Set an environment variable",'pm.environment.set("variable_key", "variable_value");'],["Get an environment variable",'const value = pm.environment.get("variable_key");'],["Set a collection variable",'pm.collectionVariables.set("variable_key", "variable_value");'],["Timestamp variable",'pm.environment.set("timestamp", Date.now());'],["Random request id",'pm.variables.set("requestId", crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));'],["Log request URL","console.log(pm.request.url.toString());"],["Send a request",`pm.sendRequest("https://postman-echo.com/get", (err, res) => {
  console.log(err ? err : res.json());
});`]],post:[["Status code is 200",`pm.test("Status code is 200", () => {
  pm.response.to.have.status(200);
});`],["Status code is 2xx",`pm.test("Status code is 2xx", () => {
  pm.expect(pm.response.code).to.be.within(200, 299);
});`],["Response time < 500 ms",`pm.test("Response time is less than 500ms", () => {
  pm.expect(pm.response.responseTime).to.be.below(500);
});`],["JSON value check",`pm.test("Body has expected value", () => {
  const json = pm.response.json();
  pm.expect(json.status).to.eql("OK");
});`],["Body contains string",`pm.test("Body contains text", () => {
  pm.expect(pm.response.text()).to.include("string_you_want_to_search");
});`],["Content-Type is JSON",`pm.test("Content-Type is JSON", () => {
  pm.response.to.have.header("Content-Type");
  pm.expect(pm.response.headers.get("Content-Type")).to.include("json");
});`],["Save a value from the response",`const json = pm.response.json();
pm.environment.set("token", json.token);`],["Log the response","console.log(pm.response.code, pm.response.json());"]]};function Se(t){return t?String(t).split(`
`).length:0}function Yn(t,e){const n=t.ctScript==="post"?"post":"pre",a=n==="pre"?e.preRequest||"":e.tests||"",o=[["pre","Pre-request","Before every request",e.preRequest],["post","Post-response","After every response",e.tests]],r=Math.max(Se(a),1);return`<div class="sec-page sc">
      <div class="sec-intro"><h2>Scripts</h2><p>Collection scripts run for <b>every request</b> in this collection \u2014 before the request\u2019s own script \u2014 in Send and in the Collection Runner.</p></div>
      <div class="sc-grid">
        <nav class="sc-nav card">${o.map(([s,i,c,d])=>`<button type="button" class="sc-nav-item${n===s?" on":""}" data-ct-script="${s}">
            <span class="sc-nav-t">${i}${String(d||"").trim()?'<i class="ct-dot"></i>':""}</span><span class="sc-nav-s">${c}</span>
            <span class="sc-nav-n">${String(d||"").trim()?Se(d)+" line"+(Se(d)===1?"":"s"):"empty"}</span></button>`).join("")}</nav>
        <section class="card sc-editor">
          <header class="card-h"><h3>${n==="pre"?"Pre-request script":"Post-response script"}</h3><span class="ct-grow"></span>
            <span class="sc-state" data-sc-state>Saved</span>
            <button type="button" class="mini ct-btn" data-sc-clear${a.trim()?"":" disabled"}>Clear</button></header>
          <div class="sc-code">
            <!-- the request panel's own script editor: same syntax colours, pm.* / {{variable}} suggestions,
                 auto-indent and bracket pairing (the runtime keys them off .json-editor + data-pm-script) -->
            <div class="editor req-script-editor sc-ed">
              <pre class="hl" aria-hidden="true"></pre>
              <textarea class="raw json-editor" data-lang="js" data-pm-script="${n==="pre"?"pre":"test"}" data-ct-script-code="${n}" spellcheck="false"
                placeholder="${n==="pre"?"pm.environment.set(&quot;timestamp&quot;, Date.now());":"pm.test(&quot;Status code is 200&quot;, function () { pm.response.to.have.status(200); });"}">${l(a)}</textarea>
            </div></div>
          <footer class="sc-foot">Type <code>pm.</code> for suggestions \xB7 <code>{{</code> for variables \xB7 Tab indents \xB7 saved automatically</footer>
        </section>
        <aside class="card sc-snips">
          <header class="card-h"><h3>Snippets</h3></header>
          <div class="sc-snip-list">${Dt[n].map((s,i)=>`<button type="button" class="sc-snip" data-sc-snip="${i}" title="${l(s[1])}">${l(s[0])}</button>`).join("")}</div>
        </aside>
      </div>
    </div>`}async function De(t,e){const n=await U(e.id,!0);if(D()!==t||t.ctab!=="variables")return;const o=document.querySelector(".ct-root .ct-body");if(!o)return;const r=t.ctVarsDraft&&t.ctVarsDraftFor===e.id?t.ctVarsDraft:n?n.rows.map(s=>Object.assign({},s)):[];t.ctVarsDraft=r,t.ctVarsDraftFor=e.id,o.innerHTML=qe(t,e)}function Zn(t){const e={},n=[];return ae(t).forEach(a=>{const o=a.req||{};n.push([a.name,JSON.stringify([o.url,o.headers,o.params,o.body,o.auth,o.preRequest,o.tests])])}),n.push(["collection",JSON.stringify([t.auth,t.preRequest,t.tests])]),a=>{if(!a)return 0;if(e[a]!=null)return e[a];const o=new RegExp("\\{\\{\\s*"+a.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+`\\s*\\}\\}|["']`+a.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+`["']`);return e[a]=n.filter(([,r])=>o.test(r)).length}}function lt(t,e,n,a){return`<tr data-ct-var="${e}" class="${a?"new":""}${t.enabled===!1?" off":""}">
      <td class="vr-chk"><input type="checkbox" data-ct-var-f="enabled"${t.enabled!==!1?" checked":""}${a?" disabled":""} aria-label="Enabled"></td>
      <td><input class="vr-in" data-ct-var-f="name" value="${l(t.name||"")}" placeholder="${a?"Add a variable":""}" spellcheck="false" aria-label="Variable name"></td>
      <td><input class="vr-in mono${!a&&(t.initial??t.value??"")!==(t.value??"")?" iv-differs":""}" data-ct-var-f="initial" value="${l(t.initial??t.value??"")}" ${t.secret?'type="password"':""} placeholder="${a?"Initial value":""}" spellcheck="false" aria-label="Initial value" title="Shared value: what is exported, and what Reset returns to"></td>
      <td><div class="vr-val"><input class="vr-in mono" data-ct-var-f="value" value="${l(t.value||"")}" ${t.secret?'type="password"':""} spellcheck="false" aria-label="Current value" title="Used by your requests; scripts change this one">
        ${!a&&t.secret?`<button type="button" class="ct-icon" data-vr-eye title="Show / hide" aria-label="Show value">${x.eye}</button>`:""}</div></td>
      <td class="vr-type">${a?"":`<button type="button" class="mini ct-btn${t.secret?" on":""}" data-vr-secret="${e}" title="Secret values are masked on screen">${t.secret?"secret":"default"}</button>`}</td>
      <td class="vr-use">${a||!t.name?"":(()=>{const o=n(t.name);return o?`<span class="ct-chip">${o} use${o===1?"":"s"}</span>`:'<span class="ct-muted">unused</span>'})()}</td>
      <td class="vr-del">${a?"":`<button type="button" class="ct-icon" data-ct-var-del="${e}" title="Delete" aria-label="Delete variable">&times;</button>`}</td></tr>`}function qe(t,e){const n=t.ctVarsDraft||[],a=!!t.ctVarsDirty,o=String(t.vrQ||"").toLowerCase(),r=Zn(e),s=n.map((i,c)=>[i,c]).filter(([i])=>!o||String(i.name).toLowerCase().includes(o)||String(i.value).toLowerCase().includes(o));return`<div class="sec-page vr">
      <div class="sec-intro"><h2>Variables</h2><p>Used by every request in this collection when the active environment does not define the same name. Precedence: <b>environment</b> \u203A <b>collection</b> \u203A <b>global</b>.</p></div>
      <section class="card">
        <header class="card-h"><h3>Collection variables <span class="ct-count">${n.length}</span></h3><span class="ct-grow"></span>
          <label class="ov-search vr-search">${x.search}<input class="field" data-vr-q value="${l(t.vrQ||"")}" placeholder="Filter variables" spellcheck="false"></label>
          <span class="vr-state${a?" dirty":""}" data-vr-state>${a?"Unsaved changes":"All changes saved"}</span>
          <button type="button" class="mini ct-btn" data-vr-reset title="Current value \u2190 initial value, for every variable">Reset all</button>
          <button type="button" class="mini ct-btn" data-vr-persist title="Initial value \u2190 current value, for every variable">Persist all</button>
          <button type="button" class="mini ct-btn" data-vr-discard${a?"":" disabled"}>Discard</button>
          <button type="button" class="btn primary ct-btn" data-ct-vars-save${a?"":" disabled"}>Save</button></header>
        <div class="card-b flush"><table class="vr-table"><thead><tr><th class="vr-chk"></th><th>Variable</th><th>Initial value</th><th>Current value</th><th class="vr-type">Type</th><th class="vr-use">Usage</th><th class="vr-del"></th></tr></thead>
          <tbody>${s.map(([i,c])=>lt(i,c,r,!1)).join("")}${o?"":lt({name:"",value:"",enabled:!0},n.length,r,!0)}</tbody></table>
          ${o&&!s.length?'<div class="ov-empty-small center">No variables match.</div>':""}</div>
      </section>
      <p class="ct-muted vr-hint">Use them as <code>{{name}}</code> in URLs, params, headers, bodies and auth. Enter or Ctrl+S saves.</p>
    </div>`}function Ot(t){t.ctVarsDirty=!0;const e=document.querySelector("[data-ct-vars-save]");e&&(e.disabled=!1);const n=document.querySelector("[data-vr-discard]");n&&(n.disabled=!1);const a=document.querySelector("[data-vr-state]");a&&(a.textContent="Unsaved changes",a.classList.add("dirty"))}async function Rt(t,e){const n=(t.ctVarsDraft||[]).filter(r=>String(r.name||"").trim()),a=new Set,o=[];n.forEach(r=>{const s=String(r.name).trim();a.has(s.toLowerCase())||(a.add(s.toLowerCase()),o.push({name:s,value:String(r.value||""),initialValue:String(r.initial??r.value??""),enabled:r.enabled!==!1,secret:!!r.secret}))});try{await I("/api/variables",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({scope:"collection",collectionId:e.id,variables:o})}),t.ctVarsDirty=!1,t.ctVarsDraft=null,await U(e.id,!0),A(`Saved ${o.length} variable${o.length===1?"":"s"}`),D()===t&&De(t,e)}catch(r){A("Could not save variables: "+r.message,!0)}}const dt=new Map,Oe={passed:["Passed","ok"],failed:["Failed","bad"],stopped:["Stopped","warn"],running:["Running","run"]};function ea(t,e){const n=t.runsView||"functional",a=[["functional","Functional"],["scheduled","Scheduled"],["performance","Performance"]],o={functional:"Runs triggered for this collection from the Collection Runner and the CLI.",scheduled:"Runs started by monitors on a schedule, and the monitors that start them.",performance:"Performance runs of this collection: virtual users, throughput and error rate."}[n];return`<div class="rn">
      <div class="rn-top">
        <div class="md-modes rn-views" role="tablist">${a.map(([r,s])=>`<button type="button" role="tab" class="mini ct-seg ${n===r?"on":""}" data-rn-view="${r}" aria-selected="${n===r}">${s}<span class="rn-n" data-rn-count="${r}"></span></button>`).join("")}</div>
        <span class="ct-grow"></span>
        <button type="button" class="btn primary ct-btn" data-rn-new="${n}">${x.run}${n==="scheduled"?"Schedule runs":n==="performance"?"Run performance test":"Run collection"}</button>
      </div>
      <p class="rn-lead">${l(o)}</p>
      ${n==="scheduled"?'<div class="rn-monitors" data-rn-monitors></div>':""}
      <div class="rn-filters" data-rn-filters></div>
      <div class="rn-table-wrap" data-rn-table><div class="ct-skel"></div><div class="ct-skel"></div><div class="ct-skel short"></div></div>
    </div>`}function Nt(t,e){const n=t.runsView||"functional";return(e||[]).filter(a=>n==="performance"?a.mode==="performance":n==="scheduled"?a.mode!=="performance"&&a.sourceKind==="monitor":a.mode!=="performance"&&a.sourceKind!=="monitor")}function Re(t,e,n,a){return`<label class="rn-filter${n?" on":""}"><span class="rn-filter-l">${l(e)}</span>
      <select class="sel" data-rn-filter="${t}" aria-label="${l(e)}">${a.map(([o,r])=>`<option value="${l(o)}"${String(n)===String(o)?" selected":""}>${l(r)}</option>`).join("")}</select></label>`}function me(t,e){if(D()!==t||t.ctab!=="runs")return;const a=document.querySelector(".ct-root .rn");if(!a)return;const o=re.get(e.id)||[],r=Nt(t,o),s=t.runsView||"functional";["functional","scheduled","performance"].forEach(h=>{const m=a.querySelector(`[data-rn-count="${h}"]`);if(m){const v=Nt({runsView:h},o).length;m.textContent=v?String(v):""}});const i=[...new Set(r.map(h=>h.runBy).filter(Boolean))].sort(),c=[...new Set(r.map(h=>h.source).filter(Boolean))].sort(),d=a.querySelector("[data-rn-filters]");d&&(d.innerHTML=Re("limit","Show",t.runsLimit||100,[[25,"Last 25 runs"],[50,"Last 50 runs"],[100,"Last 100 runs"],[500,"Last 500 runs"]])+Re("by","Run by",t.runsBy||"",[["","Anyone"]].concat(i.map(h=>[h,h])))+Re("status","Run status",t.runsStatus||"",[["","Any status"],["passed","Passed"],["failed","Failed"],["stopped","Stopped"],["running","Running"]])+(s==="functional"?Re("source","Source",t.runsSource||"",[["","Any source"]].concat(c.map(h=>[h,h]))):"")+(t.runsBy||t.runsStatus||t.runsSource?'<button type="button" class="ct-link-btn" data-rn-clear>Clear filters</button>':""));let u=r;t.runsBy&&(u=u.filter(h=>h.runBy===t.runsBy)),t.runsStatus&&(u=u.filter(h=>h.status===t.runsStatus)),t.runsSource&&s==="functional"&&(u=u.filter(h=>h.source===t.runsSource));const f=a.querySelector("[data-rn-table]");if(f&&(f.innerHTML=na(t,u,s,r.length)),s==="scheduled"){const h=a.querySelector("[data-rn-monitors]");h&&(h.innerHTML=aa(e))}}const pt=t=>t==null?"\u2014":t<1e3?Math.round(t)+" ms":t<6e4?(t/1e3).toFixed(t<1e4?2:1)+" s":Math.floor(t/6e4)+" m "+Math.round(t%6e4/1e3)+" s",ta=t=>t==null||t===""?"\u2014":String(t);function Bt(t){const e=Oe[t.status]||["\u2014",""];return`<span class="rn-status ${e[1]}" title="${l(e[0])}"><i></i>${l(e[0])}</span>`}function Pt(t){return`<td class="rn-comment" data-rn-comment="${l(t.id)}">${t.comment?`<span class="rn-comment-text" title="${l(t.comment)}">${l(t.comment)}</span>`:'<span class="rn-comment-add">Add comment</span>'}</td>`}function na(t,e,n,a){if(!a)return`<div class="rn-empty">${x.runs}<b>${n==="scheduled"?"No scheduled runs yet":n==="performance"?"No performance runs yet":"This collection has not been run yet"}</b>
      <span>${n==="scheduled"?"Create a monitor to run this collection on a schedule.":n==="performance"?"Simulate load with virtual users and see response times and errors.":"Run it with the Collection Runner to see results here."}</span>
      <button type="button" class="btn primary ct-btn" data-rn-new="${n}">${n==="scheduled"?"Schedule runs":n==="performance"?"Run performance test":"Run collection"}</button></div>`;if(!e.length)return'<div class="rn-empty small">No runs match these filters. <button type="button" class="ct-link-btn" data-rn-clear>Clear filters</button></div>';const o=r=>`<span class="rn-when" title="${l(R(r.started_at,{dateStyle:"medium",timeStyle:"medium"}))}">${l(R(r.started_at,{month:"short",day:"numeric",year:"numeric"}))}<small>${l(R(r.started_at,{hour:"numeric",minute:"2-digit",second:"2-digit"}))}</small></span>`;return n==="performance"?`<table class="rn-table"><thead><tr><th>Status</th><th>Start time</th><th>Virtual users</th><th>Duration</th><th class="n">Requests</th><th class="n">Errors</th><th class="n">Error rate</th><th class="n">Avg. Resp. Time</th><th>Run by</th><th>Comments</th></tr></thead><tbody>
        ${e.map(r=>{const s=(r.ok_count||0)+(r.fail_count||0),i=s?(r.fail_count||0)/s*100:0;return`<tr data-ar-open="${l(r.id)}" tabindex="0" title="Open results">
            <td>${Bt(r)}</td><td>${o(r)}</td><td>${ta(r.vus)}</td><td>${l(pt(r.duration_ms))}</td>
            <td class="n">${s}</td><td class="n ${r.fail_count?"bad":""}">${r.fail_count||0}</td><td class="n ${i?"bad":""}">${i.toFixed(i&&i<1?2:1)}%</td>
            <td class="n">${r.avg_time_ms!=null?l(r.avg_time_ms)+" ms":"\u2014"}</td><td>${l(r.runBy||"\u2014")}</td>${Pt(r)}</tr>`}).join("")}
      </tbody></table>`:`<table class="rn-table"><thead><tr><th>Status</th><th>Start time</th><th>Source</th><th>Duration</th><th class="n">All tests</th><th class="n">Passed</th><th class="n">Failed</th><th class="n">Skipped</th><th class="n">Avg. Resp. Time</th><th>Run by</th><th>Comments</th></tr></thead><tbody>
      ${e.map(r=>{const s=r.all_tests!=null;return`<tr data-ar-open="${l(r.id)}" tabindex="0" title="Open results">
          <td>${Bt(r)}</td><td>${o(r)}</td>
          <td><span class="rn-src">${l(r.source||"Runner")}</span>${r.environment?`<small class="rn-env">${l(r.environment)}</small>`:""}</td>
          <td>${l(pt(r.duration_ms))}</td>
          <td class="n">${s?l(r.all_tests):"\u2014"}</td><td class="n ok">${s?l(r.passed_tests||0):"\u2014"}</td>
          <td class="n ${s&&r.failed_tests?"bad":""}">${s?l(r.failed_tests||0):"\u2014"}</td><td class="n">${r.skipped||0}</td>
          <td class="n">${r.avg_time_ms!=null?l(r.avg_time_ms)+" ms":"\u2014"}</td><td>${l(r.runBy||"\u2014")}</td>${Pt(r)}</tr>`}).join("")}
    </tbody></table>`}function aa(t){const e=dt.get(t.id);return e?e.length?`<div class="rn-mon-grid">${e.map(n=>`<div class="rn-mon${n.enabled?"":" off"}">
        <div class="rn-mon-h"><span class="ct-dot2 ${n.enabled?"on":""}"></span><b>${l(n.name)}</b><span class="ct-grow"></span>
          <label class="rn-switch" title="${n.enabled?"Pause":"Resume"} this monitor"><input type="checkbox" data-rn-mon-toggle="${l(n.id)}" data-interval="${l(n.interval_seconds)}"${n.enabled?" checked":""}><span></span></label></div>
        <div class="rn-mon-meta">Every ${l(Rn(n.interval_seconds))}${n.environment?` \xB7 ${l(n.environment)}`:""}</div>
        <div class="rn-mon-meta">Last: ${n.last_run_at?`${l(se(n.last_run_at))} \xB7 <span class="${/fail|error/i.test(n.last_status||"")?"ct-bad":"ct-ok"}">${l(n.last_status||"")}</span>`:"never"}${n.enabled&&n.next_run_at?` \xB7 Next ${l(R(n.next_run_at,{hour:"numeric",minute:"2-digit"}))}`:""}</div>
        <div class="rn-mon-act"><button type="button" class="mini ct-btn" data-rn-mon-run="${l(n.id)}">Run now</button></div>
      </div>`).join("")}</div>`:"":'<div class="ct-skel"></div>'}async function ie(t,e){const n=t.runsLimit||100;try{re.set(e.id,(await I("/api/runs?collection="+encodeURIComponent(e.id)+"&limit="+n)).runs||[])}catch{re.has(e.id)||re.set(e.id,[])}me(t,e);try{const a=await I("/api/monitors");dt.set(e.id,(a.monitors||[]).filter(o=>String(o.collection_id)===String(e.id)))}catch{dt.set(e.id,[])}me(t,e),clearTimeout(ie.timer),(re.get(e.id)||[]).some(a=>a.status==="running")&&(ie.timer=setTimeout(()=>{D()===t&&t.ctab==="runs"&&ie(t,e)},2500))}function ut(t,e){B("data-run",t.id);const n=q(),a=n&&(n.state.tabs||[]).find(o=>String(o.id)===String(n.state.active));a&&a.kind==="runner"&&(e==="performance"?a.configTab="performance":(a.configTab="functional",a.runnerConfig=a.runnerConfig||{},a.runnerConfig.how=e==="scheduled"?"schedule":"manual"),n.renderAll())}function oa(t,e,n){if(n.querySelector("input"))return;const a=n.dataset.rnComment,o=(re.get(e.id)||[]).find(c=>c.id===a);if(!o)return;n.innerHTML=`<input class="field rn-comment-input" maxlength="500" value="${l(o.comment||"")}" placeholder="Add a comment" spellcheck="true">`;const r=n.querySelector("input");r.focus(),r.select();let s=!1;const i=async c=>{if(!s){if(s=!0,c&&r.value!==o.comment)try{await I("/api/run-comment/"+encodeURIComponent(a),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({comment:r.value})}),o.comment=r.value}catch(d){A("Could not save the comment: "+d.message,!0)}me(t,e)}};r.addEventListener("keydown",c=>{c.stopPropagation(),c.key==="Enter"&&(c.preventDefault(),i(!0)),c.key==="Escape"&&(c.preventDefault(),i(!1))}),r.addEventListener("blur",()=>i(!0)),r.addEventListener("click",c=>c.stopPropagation())}function Ee(t){const e=t.closest&&t.closest(".ct-root");if(!e)return null;const n=D(),a=O(e.dataset.ct);return n&&a?{t:n,c:a,root:e}:null}function B(t,e,n){const a=document.createElement("button");a.setAttribute(t,e),n&&Object.entries(n).forEach(([o,r])=>a.setAttribute(o,r)),a.style.display="none",document.body.appendChild(a),a.click(),a.remove()}function Ne(t,e){const n=()=>A(e||"Copied");navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(t).then(n,()=>a()):a();function a(){const o=document.createElement("textarea");o.value=t,o.style.cssText="position:fixed;opacity:0",document.body.appendChild(o),o.select();try{document.execCommand("copy"),n()}catch{}o.remove()}}function Vt(){setTimeout(()=>{const t=document.querySelector(".ct-root .md-ed [data-md-input]");t&&(t.focus(),t.setSelectionRange(t.value.length,t.value.length))},0)}document.addEventListener("click",t=>{const e=t.target,n=Ee(e);if(!n)return;const{t:a,c:o}=n,r=e.closest("[data-md-cmd]");if(r){t.preventDefault();const p=we(r);p&&ue(p.ta,r.dataset.mdCmd);return}const s=e.closest("[data-md-mode]");if(s){const p=we(s);p&&(p.ed.mode=s.dataset.mdMode,p.box.className="md-ed mode-"+p.ed.mode,p.box.querySelectorAll("[data-md-mode]").forEach(g=>g.classList.toggle("on",g===s)),p.ed.mode!=="preview"&&p.ta.focus());return}if(e.closest("[data-md-save]")){const p=we(e);p&&In(p,a);return}if(e.closest("[data-md-cancel]")){const p=we(e);if(!p)return;if(p.ed.value!==p.ed.original){mt({title:"Discard changes?",body:"Your edits to this documentation have not been saved.",ok:"Discard",danger:!0}).then(g=>{g&&(H.delete(p.box.dataset.md),k(a))});return}H.delete(p.box.dataset.md),k(a);return}const i=e.closest("[data-ct-doc-edit]");if(i){if(e.closest("a,input"))return;t.preventDefault();const p=i.dataset.ctDocEdit,g=i.dataset.ctDocId||null,C=Ie(p,o.id,g);if(!H.has(C)){const w=Xe(p,o,g);H.set(C,{kind:p,cid:o.id,id:g,original:w,value:w,mode:"split"})}k(a),Vt();return}const c=e.closest("[data-ct-tab]");if(c){t.preventDefault(),a.ctab=c.dataset.ctTab,c.dataset.rnGoto&&(a.runsView=c.dataset.rnGoto),k(a),z();return}if(e.closest("[data-ct-run]")){t.preventDefault(),B("data-run",o.id);return}const d=e.closest("[data-ct-act]");if(d){const p=P.find(g=>g.id===d.dataset.ctAct);p&&p.run(a,o);return}const u=e.closest("[data-ct-more]");if(u){setTimeout(()=>ia(a,o,u),0);return}if(e.closest("[data-ct-shortcuts]")){Xt();return}if(e.closest("[data-ct-export]")){B("data-exp",o.id);return}const f=e.closest("[data-ct-open-req]");if(f){B("data-open",f.dataset.ctOpenReq,{"data-col":o.id});return}if(e.closest("[data-ct-rename]")){Jt(a,o,e.closest("[data-ct-rename]"));return}const h=e.closest("[data-ct-folder-toggle]");if(h){a.ctClosedFolders=a.ctClosedFolders||{};const p=h.dataset.ctFolderToggle;a.ctClosedFolders[p]=!a.ctClosedFolders[p];const g=n.root.querySelector(".ct-reqs");g&&(g.innerHTML=et(o,a.ctFilter||"",a));return}if(e.closest("[data-ct-desc-more]")){a.ctDescMore=!a.ctDescMore,k(a);return}const m=e.closest("[data-ct-doc-jump]");if(m){t.preventDefault();const p=document.getElementById(m.dataset.ctDocJump);p&&p.scrollIntoView({behavior:"smooth",block:"start"}),n.root.querySelectorAll(".doc-toc-row.on").forEach(g=>g.classList.remove("on")),m.classList.add("on");return}const v=e.closest("[data-ct-copy]");if(v){Ne(v.dataset.ctCopy,"URL copied");return}const y=e.closest("[data-doc-lang]");if(y){a.docLang=a.docLang||{},a.docLang[y.dataset.docFor]=y.dataset.docLang;const p=G(y.dataset.docFor),g=y.closest(".doc-req");if(p&&g){const C=g.querySelector(".doc-code code"),w=!!(a.docReveal&&a.docReveal[p.id]);C.innerHTML=y.dataset.docLang==="http"?_t(at(p.req||{},o.auth||{},w)):At(Le(p.req||{},o.auth||{},w)),g.querySelectorAll("[data-doc-lang]").forEach($=>$.classList.toggle("on",$===y))}return}const S=e.closest("[data-ct-copy-code]");if(S){const p=G(S.dataset.ctCopyCode);if(p){const g=a.docLang&&a.docLang[p.id]||"curl";Ne(g==="http"?at(p.req||{},o.auth||{},!0):Le(p.req||{},o.auth||{},!0),"Example request copied (with real values)")}return}const T=e.closest("[data-doc-reveal]");if(T){a.docReveal=a.docReveal||{},a.docReveal[T.dataset.docReveal]=!a.docReveal[T.dataset.docReveal],k(a);return}const _=e.closest("[data-doc-vmore]");if(_){const g=_.closest(".doc-v").classList.toggle("open");_.textContent=g?"Show less":"Show more";return}const Q=e.closest("[data-doc-kvmore]");if(Q){const p=Q.parentNode.querySelector(".doc-kv-more"),g=p.hidden;p.hidden=!g,Q.textContent=g?"Show fewer":`Show ${p.children.length} more`;return}const te=e.closest("[data-ct-copy-resp]");if(te){const p=J.get(te.dataset.ctCopyResp);p&&Ne(String(p.body||""),"Response copied");return}const K=e.closest("[data-ct-resp-more]");if(K){const p=J.get(K.dataset.ctRespMore);if(p){p.full=!0;const g=K.closest("[data-doc-example]");g&&(g.innerHTML=st(K.dataset.ctRespMore))}return}const Be=e.closest("[data-ct-copy-curl]");if(Be){const p=G(Be.dataset.ctCopyCurl);p&&Ne(Le(p.req||{},o.auth||{}),"cURL copied");return}const b=e.closest("[data-rn-view]");if(b){a.runsView=b.dataset.rnView,a.runsBy=a.runsStatus=a.runsSource="",k(a),z();return}const V=e.closest("[data-rn-new]");if(V){ut(o,V.dataset.rnNew);return}if(e.closest("[data-rn-clear]")){a.runsBy=a.runsStatus=a.runsSource="",me(a,o);return}const Pe=e.closest("[data-rn-mon-run]");if(Pe){I("/api/monitors",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({runNow:Pe.dataset.rnMonRun})}).then(()=>{A("Monitor started"),setTimeout(()=>ie(a,o),800)}).catch(p=>A(p.message,!0));return}const be=e.closest("[data-cl-filter]");if(be){a.clFilter=be.dataset.clFilter,a.clOpen={},k(a);return}const Yt=e.closest("[data-cl-toggle]");if(Yt){a.clOpen=a.clOpen||{};const p=Yt.dataset.clToggle,g=a.clExpandAll?a.clOpen[p]!==!1:!!a.clOpen[p];a.clOpen[p]=!g,ct(a,o);return}if(e.closest("[data-cl-expand]")){a.clExpandAll=!a.clExpandAll,a.clOpen={},k(a);return}if(e.closest("[data-cl-more]")){it(a,o,!0);return}const Zt=e.closest("[data-ct-env]");if(Zt){wt(Zt.dataset.ctEnv),k(a);return}const en=e.closest("[data-ct-env-default]");if(en){o.defaultEnv=en.dataset.ctEnvDefault,z(0),k(a);return}if(e.closest("[data-ct-env-undefault]")){delete o.defaultEnv,z(0),k(a);return}const tn=e.closest("[data-ct-env-unpin]");if(tn){const p=tn.dataset.ctEnvUnpin;o.pinnedEnvs=(o.pinnedEnvs||[]).filter(g=>g!==p),o.defaultEnv===p&&delete o.defaultEnv,z(0),k(a);return}const nn=e.closest("[data-ct-pin-menu]");if(nn){setTimeout(()=>ra(a,o,nn),0);return}const an=e.closest("[data-ct-script]");if(an){a.ctScript=an.dataset.ctScript,k(a);return}if(e.closest("[data-ct-inherit-all]")){const p=ae(o).filter(g=>g.req&&(!g.req.auth||!g.req.auth.type||g.req.auth.type==="none"));if(!p.length)return;mt({title:"Make requests inherit?",body:`Set <b>${p.length}</b> request${p.length===1?"":"s"} that use \u201CNo Auth\u201D to <b>Inherit auth from parent</b>, so they send this collection's authorization.`,ok:"Make them inherit"}).then(g=>{if(!g)return;const C=q();p.forEach(w=>{w.req.auth=Object.assign({},w.req.auth||{},{type:"inherit"}),(C.state.tabs||[]).forEach($=>{$.savedId===w.id&&$.req&&!$.dirty&&($.req.auth=Object.assign({},$.req.auth||{},{type:"inherit"}))})}),z(0),k(a),A(`${p.length} request(s) now inherit the collection auth`)});return}const on=e.closest("[data-ct-var-del]");if(on){a.ctVarsDraft.splice(Number(on.dataset.ctVarDel),1),a.ctVarsDirty=!0,document.querySelector(".ct-root .ct-body").innerHTML=qe(a,o);return}const rn=e.closest("[data-vr-secret]");if(rn){const p=(a.ctVarsDraft||[])[Number(rn.dataset.vrSecret)];p&&(p.secret=!p.secret,a.ctVarsDirty=!0,document.querySelector(".ct-root .ct-body").innerHTML=qe(a,o));return}const sn=e.closest("[data-vr-eye]");if(sn){const p=sn.parentNode.querySelector("input");p&&(p.type=p.type==="password"?"text":"password");return}if(e.closest("[data-vr-reset],[data-vr-persist]")){const p=!!e.closest("[data-vr-reset]"),g=a.ctVarsDraft||[];let C=0;if(g.forEach($=>{if(!String($.name||"").trim())return;const j=$.initial??$.value??"",W=$.value??"";j!==W&&(C++,p?$.value=j:$.initial=W)}),!C){A("Initial and current values are already the same");return}a.ctVarsDirty=!0;const w=document.querySelector(".ct-root .ct-body");w&&(w.innerHTML=qe(a,o)),A((p?"Reset ":"Persisted ")+C+" variable"+(C===1?"":"s")+" \u2014 Save to keep it");return}if(e.closest("[data-vr-discard]")){a.ctVarsDraft=null,a.ctVarsDirty=!1,De(a,o);return}const cn=e.closest("[data-au-eye]");if(cn){const p=cn.parentNode.querySelector("input");p&&(p.type=p.type==="password"?"text":"password");return}if(e.closest("[data-au-fetch]")){const p=o.auth||{},g=n.root.querySelector("[data-au-fetch-status]"),C=e.closest("[data-au-fetch]"),w=Qe(o),$=(j,W)=>{g&&(g.textContent=j,g.className="au-fetch-status "+(W===!0?"ok":W===!1?"bad":""))};if(!p.tokenUrl){$("Token URL is required.",!1);return}C.disabled=!0,$("Fetching\u2026"),I("/api/oauth/token",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({tokenUrl:E(p.tokenUrl,w),grantType:p.grantType||"client_credentials",clientId:E(p.clientId||"",w),clientSecret:E(p.clientSecret||"",w),scope:E(p.scope||"",w),refreshToken:E(p.refreshToken||"",w),code:E(p.code||"",w),redirectUri:E(p.redirectUri||"",w),codeVerifier:E(p.codeVerifier||"",w)})}).then(j=>{const W=j&&j.token&&(j.token.access_token||j.token.id_token);if(!W){$("No access_token returned.",!1);return}o.auth=Object.assign({},o.auth,{token:W,tokenFetchedAt:new Date().toISOString()}),j.token.refresh_token&&(o.auth.refreshToken=j.token.refresh_token),z(0),de.delete(o.id),k(a),A("Access token acquired \u2014 inheriting requests use it now")}).catch(j=>$(j.message||"Token request failed.",!1)).finally(()=>{C.disabled=!1});return}if(e.closest("[data-au-reveal]")){a.auReveal=!a.auReveal,k(a);return}const gt=e.closest("[data-au-set]");if(gt){const p=G(gt.dataset.auSet),g=gt.dataset.auMode;if(p&&p.req){p.req.auth=Object.assign({},p.req.auth||{},{type:g});const C=q();(C&&C.state.tabs||[]).forEach(w=>{String(w.savedId)===String(p.id)&&w.req&&!w.dirty&&(w.req.auth=Object.assign({},w.req.auth||{},{type:g}))}),z(0),k(a),A(`${p.name}: ${g==="inherit"?"now inherits the collection auth":"set to No Auth"}`)}return}const ln=e.closest("[data-sc-snip]");if(ln){const p=n.root.querySelector("[data-ct-script-code]");if(!p)return;const g=p.dataset.ctScriptCode,C=Dt[g==="pre"?"pre":"post"][Number(ln.dataset.scSnip)][1],w=p.value,$=p.selectionStart,j=p.selectionEnd,W=($>0&&w[$-1]!==`
`?`
`:"")+($>0&&w.slice(0,$).trim()?`
`:""),vt=W+C+`
`;N(p,w.slice(0,$)+vt+w.slice(j),$+vt.length,$+vt.length);return}if(e.closest("[data-sc-clear]")){const p=n.root.querySelector("[data-ct-script-code]");p&&p.value.trim()&&mt({title:"Clear this script?",body:"The script is removed for every request in this collection. You can undo with Ctrl+Z.",ok:"Clear",danger:!0}).then(g=>{g&&N(p,"",0,0)});return}if(e.closest("[data-ct-vars-save]")){Rt(a,o);return}}),document.addEventListener("click",t=>{const e=t.target.closest&&t.target.closest(".ct-root [data-rn-comment]");if(!e)return;t.stopPropagation(),t.preventDefault();const n=Ee(e);n&&oa(n.t,n.c,e)},!0),document.addEventListener("keydown",t=>{const e=t.target.closest&&t.target.closest(".ct-root .rn-table tr[data-ar-open]");e&&t.key==="Enter"&&t.target===e&&(t.preventDefault(),e.click())}),document.addEventListener("scroll",t=>{const e=t.target;if(e&&e.classList&&e.classList.contains("sc-input")){const n=e.parentNode.querySelector(".sc-gutter");n&&(n.scrollTop=e.scrollTop)}},!0);let Ft=0,Ut=0,Ht=0,Kt=0;document.addEventListener("input",t=>{const e=t.target,n=Ee(e);if(!n)return;const{t:a,c:o}=n;if(e.matches("[data-md-input]")){const s=we(e);if(!s)return;s.ed.value=e.value,clearTimeout(Ut),Ut=setTimeout(()=>zn(s),120);return}if(e.matches("[data-ct-filter]")){a.ctFilter=e.value;const s=n.root.querySelector(".ct-reqs");s&&(s.innerHTML=et(o,a.ctFilter,a));return}if(e.matches("[data-ct-doc-filter]")){a.ctDocFilter=e.value,clearTimeout(Ht),Ht=setTimeout(()=>{k(a);const s=document.querySelector("[data-ct-doc-filter]");s&&(s.focus(),s.setSelectionRange(s.value.length,s.value.length))},180);return}if(e.matches("[data-cl-q]")){a.clQ=e.value.trim(),clearTimeout(Kt),Kt=setTimeout(()=>it(a,o),250);return}if(e.matches("[data-vr-q]")){a.vrQ=e.value;const s=e.selectionStart;document.querySelector(".ct-root .ct-body").innerHTML=qe(a,o);const i=document.querySelector("[data-vr-q]");i&&(i.focus(),i.setSelectionRange(s,s));return}if(e.matches("[data-ct-script-code]")){e.dataset.ctScriptCode==="pre"?o.preRequest=e.value:o.tests=e.value;const s=n.root.querySelector("[data-sc-state]");s&&(s.textContent="Saving\u2026",s.classList.add("busy"));const i=n.root.querySelector(`.sc-nav-item[data-ct-script="${e.dataset.ctScriptCode}"] .sc-nav-n`);i&&(i.textContent=e.value.trim()?Se(e.value)+" line"+(Se(e.value)===1?"":"s"):"empty");const c=n.root.querySelector("[data-sc-clear]");c&&(c.disabled=!e.value.trim()),clearTimeout(Ft),Ft=setTimeout(()=>{z(0);const u=document.querySelector("[data-sc-state]");u&&(u.textContent="Saved",u.classList.remove("busy"))},500);const d=document.querySelector('.ct-tab[data-ct-tab="scripts"]');d&&!d.querySelector(".ct-dot")&&e.value.trim()&&d.insertAdjacentHTML("beforeend",'<i class="ct-dot"></i>');return}if(e.matches("[data-ct-auth]")){const s=n.root.querySelector("[data-au-preview]");s&&(o.auth=Object.assign({type:"none"},o.auth||{}),o.auth[e.dataset.ctAuth]=e.value,s.innerHTML=jt(o,!!a.auReveal))}const r=e.closest("[data-ct-var]");if(r&&e.dataset.ctVarF){const s=Number(r.dataset.ctVar),i=a.ctVarsDraft||(a.ctVarsDraft=[]);if(s>=i.length&&i.push({name:"",value:"",initial:"",enabled:!0}),e.dataset.ctVarF==="initial"){const c=i[s].initial??i[s].value??"";if((i[s].value??"")===c){i[s].value=e.value;const d=r.querySelector('[data-ct-var-f="value"]');d&&(d.value=e.value)}}i[s][e.dataset.ctVarF]=e.type==="checkbox"?e.checked:e.value,e.dataset.ctVarF==="value"&&i[s].initial==null&&(i[s].initial="");{const c=r.querySelector('[data-ct-var-f="initial"]');c&&!r.classList.contains("new")&&c.classList.toggle("iv-differs",(i[s].initial??i[s].value??"")!==(i[s].value??""))}if(r.classList.contains("new")&&e.dataset.ctVarF!=="enabled"){r.classList.remove("new");const c=r.querySelector('[data-ct-var-f="enabled"]');c&&(c.disabled=!1),r.querySelector(".vr-type").innerHTML=`<button type="button" class="mini ct-btn" data-vr-secret="${s}">default</button>`,r.querySelector(".vr-del").innerHTML=`<button type="button" class="ct-icon" data-ct-var-del="${s}" title="Delete" aria-label="Delete variable">&times;</button>`,r.insertAdjacentHTML("afterend",lt({name:"",value:"",initial:"",enabled:!0},i.length,()=>0,!0))}r.classList.toggle("off",i[s].enabled===!1),Ot(a)}});function ht(t){const e=t.target,n=Ee(e);if(!n)return;const{t:a,c:o}=n;if(e.matches("[data-rn-filter]")){const r=e.dataset.rnFilter,s=e.value;r==="limit"?(a.runsLimit=Number(s)||100,ie(a,o)):(r==="by"&&(a.runsBy=s),r==="status"&&(a.runsStatus=s),r==="source"&&(a.runsSource=s),me(a,o));return}if(e.matches("[data-rn-mon-toggle]")){const r=e.dataset.rnMonToggle;I("/api/monitors",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({toggle:r,enabled:e.checked,intervalSeconds:Number(e.dataset.interval)||3600})}).then(()=>{A(e.checked?"Monitor resumed":"Monitor paused"),ie(a,o)}).catch(s=>A("Could not update the monitor: "+s.message,!0));return}if(e.matches("[data-ct-auth]")){o.auth=Object.assign({type:"none"},o.auth||{}),o.auth[e.dataset.ctAuth]=e.value,z(0),de.delete(o.id),(e.dataset.ctAuth==="type"||e.dataset.ctAuth==="addTo"||e.dataset.ctAuth==="grantType")&&k(a);return}if(e.matches('[data-ct-var-f="enabled"]')){const r=e.closest("[data-ct-var]"),s=Number(r.dataset.ctVar);a.ctVarsDraft&&a.ctVarsDraft[s]&&(a.ctVarsDraft[s].enabled=e.checked,r.classList.toggle("off",!e.checked),Ot(a))}}(function(){if(window.jQuery&&jQuery.fn&&jQuery.fn.on){jQuery(document).on("change",".ct-root select, .ct-root input",function(a){ht({target:this,originalEvent:a})});return}let e=0;const n=setInterval(()=>{window.jQuery&&jQuery.fn&&jQuery.fn.on?(clearInterval(n),jQuery(document).on("change",".ct-root select, .ct-root input",function(a){ht({target:this,originalEvent:a})})):++e>200&&(clearInterval(n),document.addEventListener("change",ht))},50)})(),document.addEventListener("input",t=>{if(t.target.matches&&t.target.matches("[data-ct-auth]")){const e=Ee(t.target);if(!e)return;e.c.auth=Object.assign({type:"none"},e.c.auth||{}),e.c.auth[t.target.dataset.ctAuth]=t.target.value,z()}}),document.addEventListener("keydown",t=>{const e=t.target;if(e.matches&&e.matches("[data-md-input]")){_n(t,e);return}if(e.matches&&e.matches(".ct-codearea")&&t.key==="Tab"&&!t.shiftKey){t.preventDefault();const n=e.selectionStart,a=e.selectionEnd;e.setRangeText("  ",n,a,"end"),e.dispatchEvent(new Event("input",{bubbles:!0}))}if(e.matches&&e.matches("[data-ct-var] input")&&t.key==="Enter"){const n=document.querySelector("[data-ct-vars-save]");n&&!n.disabled&&n.click()}if((t.ctrlKey||t.metaKey)&&t.key.toLowerCase()==="s"){const n=D();if(n&&n.kind==="collection"&&n.ctab==="variables"&&n.ctVarsDirty){t.preventDefault();const a=O(n.collectionId);a&&Rt(n,a)}}});function Jt(t,e,n){const a=document.createElement("input");a.className="field ct-rename",a.value=e.name,n.replaceWith(a),a.focus(),a.select();const o=r=>{const s=a.value.trim();r&&s&&s!==e.name&&(e.name=s,z(0));const i=q();i&&i.renderAll()};a.addEventListener("keydown",r=>{r.key==="Enter"&&(r.preventDefault(),a.blur()),r.key==="Escape"&&(a.dataset.cancel="1",a.blur())}),a.addEventListener("blur",()=>o(!a.dataset.cancel))}function ra(t,e,n){ge();const a=q(),o=Object.keys(a&&a.state.envs||{}).filter(i=>!(e.pinnedEnvs||[]).includes(i)),r=document.createElement("div");r.className="menu ct-menu",r.setAttribute("role","menu"),r.innerHTML=o.length?o.map(i=>`<button type="button" data-ct-pin="${l(i)}">${l(i)}</button>`).join(""):'<div class="ct-muted" style="padding:8px 10px">Every environment is pinned.</div>',document.body.appendChild(r);const s=n.getBoundingClientRect();r.style.top=s.bottom+4+"px",r.style.left=Math.max(8,s.right-220)+"px",r.addEventListener("click",i=>{const c=i.target.closest("[data-ct-pin]");c&&(e.pinnedEnvs=(e.pinnedEnvs||[]).concat(c.dataset.ctPin),!e.defaultEnv&&e.pinnedEnvs.length===1&&(e.defaultEnv=c.dataset.ctPin),z(0),ge(),k(t))}),setTimeout(()=>document.addEventListener("mousedown",ft,!0),0)}function ft(t){t.target.closest&&t.target.closest(".ct-menu")||ge()}function ge(){document.querySelectorAll(".ct-menu").forEach(t=>t.remove()),document.removeEventListener("mousedown",ft,!0)}function Qt(t,e){const n=document.getElementById("modal"),a=document.getElementById("overlay");return!n||!a?null:(n.className="modal"+(e?" "+e:""),n.style.width="",n.style.height="",n.setAttribute("data-modal-feature",e||"collection"),n.innerHTML=t,a.classList.add("show"),n)}function Wt(){const t=document.getElementById("overlay");t&&t.classList.remove("show")}function mt(t){return window.AEWDialog?window.AEWDialog.confirm({title:t.title,html:t.body||"",ok:t.ok,cancel:t.cancel,danger:!!t.danger}):new Promise(e=>{const n=Qt(`<h3>${l(t.title)}</h3><div class="mbody"><div class="hint" style="font-size:13px;line-height:1.55">${t.body||""}</div></div>
        <div class="mfoot"><button type="button" class="btn" data-ct-confirm="0">${l(t.cancel||"Cancel")}</button><button type="button" class="btn ${t.danger?"danger":"primary"}" data-ct-confirm="1">${l(t.ok||"OK")}</button></div>`,"ct-confirm");if(!n){e(window.confirm(t.title));return}let a=!1;const o=c=>{a||(a=!0,Wt(),document.removeEventListener("keydown",r,!0),i.disconnect(),e(c))},r=c=>{c.key==="Escape"?(c.preventDefault(),c.stopPropagation(),o(!1)):c.key==="Enter"&&!c.target.closest("textarea")&&(c.preventDefault(),c.stopPropagation(),o(!0))};n.addEventListener("click",c=>{const d=c.target.closest("[data-ct-confirm]");d&&o(d.dataset.ctConfirm==="1")}),document.addEventListener("keydown",r,!0);const s=document.getElementById("overlay"),i=new MutationObserver(()=>{s.classList.contains("show")||o(!1)});i.observe(s,{attributes:!0,attributeFilter:["class"]}),setTimeout(()=>{const c=n.querySelector('[data-ct-confirm="1"]');c&&c.focus()},40)})}const Te=/Mac|iPhone|iPad/.test(navigator.platform||"")?"\u2318":"Ctrl",Gt=[["o","overview","Overview"],["d","docs","Documentation"],["a","auth","Authorization"],["s","scripts","Scripts"],["v","variables","Variables"],["r","runs","Runs"],["c","changelog","Changelog"]],P=[{id:"new-request",label:"Add request",keys:["N"],run:(t,e)=>B("data-node-action","new-request",{"data-col-id":e.id})},{id:"new-folder",label:"Add folder",keys:["Shift","N"],run:(t,e)=>B("data-node-action","new-folder",{"data-col-id":e.id})},{id:"run",label:"Run collection",keys:[Te,"Enter"],run:(t,e)=>B("data-run",e.id)},{id:"schedule",label:"Schedule runs",keys:["Shift","R"],run:(t,e)=>ut(e,"scheduled")},{id:"perf",label:"Performance test",keys:["Shift","P"],run:(t,e)=>ut(e,"performance")},{id:"edit-docs",label:"Edit description",keys:["E"],run:(t,e)=>{t.ctab=t.ctab==="docs"?"docs":"overview";const n=Ie("collection",e.id,null);if(!H.has(n)){const a=Xe("collection",e,null);H.set(n,{kind:"collection",cid:e.id,id:null,original:a,value:a,mode:"split"})}k(t),Vt()}},{id:"rename",label:"Rename collection",keys:["F2"],run:(t,e)=>{const n=document.querySelector(".ct-root [data-ct-rename]");n&&Jt(t,e,n)}},{id:"search",label:"Search in this section",keys:["/"],run:(t,e)=>sa(t)},{id:"duplicate",label:"Duplicate collection",keys:[],run:(t,e)=>B("data-node-action","duplicate-col",{"data-col-id":e.id})},{id:"share",label:"Share",keys:[],run:(t,e)=>B("data-node-action","share-col",{"data-col-id":e.id})},{id:"export",label:"Export collection",keys:[Te,"Shift","E"],run:(t,e)=>B("data-exp",e.id)},{id:"openapi",label:"Export as OpenAPI\u2026",keys:[],run:(t,e)=>B("data-node-action","export-openapi",{"data-col-id":e.id})},{id:"contract",label:"Generate contract tests",keys:[],run:(t,e)=>B("data-node-action","contract-tests",{"data-col-id":e.id})},{id:"delete",label:"Delete collection",keys:[],danger:!0,run:(t,e)=>B("data-node-action","delete-col",{"data-col-id":e.id})}],ve=t=>t.map(e=>`<kbd>${l(e)}</kbd>`).join("");function sa(t){const e={overview:"[data-ct-filter]",docs:"[data-ct-doc-filter]",variables:"[data-vr-q]",changelog:"[data-cl-q]"}[t.ctab||"overview"],n=e&&document.querySelector(".ct-root "+e);return n?(n.focus(),n.select(),!0):!1}function ia(t,e,n){ge();const a=document.createElement("div");a.className="menu ct-menu ct-more-menu",a.setAttribute("role","menu");const o=[["new-request","new-folder"],["run","schedule","perf"],["edit-docs","rename","duplicate","share"],["export","openapi","contract"],["delete"]];a.innerHTML=o.map(i=>i.map(c=>{const d=P.find(u=>u.id===c);return`<button type="button" role="menuitem" class="${d.danger?"danger":""}" data-ct-action="${d.id}"><span>${l(d.label)}</span><span class="kbd ct-menu-kbd">${ve(d.keys)}</span></button>`}).join("")).join("<hr>"),document.body.appendChild(a);const r=n.getBoundingClientRect();a.style.width="270px",a.style.top=r.bottom+4+"px",a.style.left=Math.max(8,Math.min(r.right-270,innerWidth-278))+"px",a.addEventListener("click",i=>{const c=i.target.closest("[data-ct-action]");if(!c)return;ge();const d=P.find(u=>u.id===c.dataset.ctAction);d&&d.run(t,e)}),a.addEventListener("keydown",i=>{const c=[...a.querySelectorAll("button")],d=c.indexOf(document.activeElement);i.key==="ArrowDown"?(i.preventDefault(),(c[d+1]||c[0]).focus()):i.key==="ArrowUp"?(i.preventDefault(),(c[d-1]||c[c.length-1]).focus()):i.key==="Escape"&&(i.preventDefault(),ge(),n.focus())});const s=a.querySelector("button");s&&s.focus(),setTimeout(()=>document.addEventListener("mousedown",ft,!0),0)}function Xt(){Qt(`<h3>Collection shortcuts</h3><div class="mbody"><div class="ct-kbd-cols">
        <section><h4>Go to</h4>${Gt.map(([t,,e])=>`<div class="ct-kbd-row"><span>${l(e)}</span><span>${ve([t.toUpperCase()])}</span></div>`).join("")}</section>
        <section><h4>Actions</h4>${P.filter(t=>t.keys.length).map(t=>`<div class="ct-kbd-row"><span>${l(t.label)}</span><span>${ve(t.keys)}</span></div>`).join("")}
          <div class="ct-kbd-row"><span>Save (variables, docs editor)</span><span>${ve([Te,"S"])}</span></div>
          <div class="ct-kbd-row"><span>This help</span><span>${ve(["?"])}</span></div>
          <div class="ct-kbd-row"><span>Close menus / editors</span><span>${ve(["Esc"])}</span></div></section>
      </div><p class="hint">Single-key shortcuts work while the collection tab is open and you are not typing in a field.</p></div>
      <div class="mfoot"><button type="button" class="btn" data-close-modal>Close</button></div>`,"ct-kbd-modal")}function ca(){const t=document.getElementById("modal");t&&t.classList.contains("ct-kbd-modal")&&Wt()}document.addEventListener("keydown",t=>{const e=D();if(!e||e.kind!=="collection")return;const n=O(e.collectionId);if(!n)return;const a=document.getElementById("overlay");if(a&&a.classList.contains("show")){const d=document.getElementById("modal");d&&d.classList.contains("ct-kbd-modal")&&(t.key==="Escape"||t.key==="?")&&(t.preventDefault(),t.stopPropagation(),ca());return}if(document.querySelector(".ct-menu")||document.querySelector(".aew-tour"))return;const o=t.target,r=o&&(o.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(o.tagName)),s=t.ctrlKey||t.metaKey,i=t.key;let c=null;if(s&&!t.altKey&&!t.shiftKey&&i==="Enter"&&!r)c=P.find(d=>d.id==="run");else if(s&&t.shiftKey&&!t.altKey&&(i==="E"||i==="e"))c=P.find(d=>d.id==="export");else if(!s&&!t.altKey&&!r){if(i==="?"){t.preventDefault(),t.stopPropagation(),Xt();return}if(i==="F2")c=P.find(d=>d.id==="rename");else if(i==="/")c=P.find(d=>d.id==="search");else if(t.shiftKey&&(i==="N"||i==="n"))c=P.find(d=>d.id==="new-folder");else if(t.shiftKey&&(i==="R"||i==="r"))c=P.find(d=>d.id==="schedule");else if(t.shiftKey&&(i==="P"||i==="p"))c=P.find(d=>d.id==="perf");else if(!t.shiftKey&&(i==="n"||i==="N"))c=P.find(d=>d.id==="new-request");else if(!t.shiftKey&&(i==="e"||i==="E"))c=P.find(d=>d.id==="edit-docs");else if(!t.shiftKey){const d=Gt.find(([u])=>u===i.toLowerCase());if(d){t.preventDefault(),t.stopPropagation(),e.ctab=d[1],k(e),z();return}}}c&&(t.preventDefault(),t.stopPropagation(),c.run(e,n))},!0),(function(){let e=0;const n=setInterval(()=>{const a=q();if(a&&Array.isArray(a.state.collections)){clearInterval(n);const o=D(),r=o&&o.kind==="collection"?O(o.collectionId):o&&o.savedId?Y(o.savedId):null;r&&U(r.id)}else++e>200&&clearInterval(n)},100)})(),window.jQuery&&jQuery(document).ajaxComplete((t,e,n)=>{if(!/^\/api\/variables/.test(String(n&&n.url||""))||String(n.type||"").toUpperCase()!=="POST")return;let a={};try{a=typeof n.data=="string"?JSON.parse(n.data):n.data||{}}catch{}const o=q(),r=D(),s=r&&r.kind==="collection"?O(r.collectionId):r&&r.savedId?Y(r.savedId):null;a.scope==="collection"&&a.collectionId?(L.delete(a.collectionId),s&&String(s.id)===String(a.collectionId)&&U(a.collectionId,!0)):(L.clear(),s&&U(s.id,!0))});function la(){if(document.getElementById("ct-style"))return;const t=`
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
   vertical scrollbar at the right end (the tiny \u25B2\u25BC). */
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
`,e=document.createElement("style");e.id="ct-style",e.textContent=t,document.head.appendChild(e)}window.AEWCollectionTab={version:"v16-collection-docs-changelog",render:k,title:wn,script:gn,inheritHint:vn,varsFor:pn,scopes:un,scopesNow:hn,applyScriptVars:fn,invalidate:()=>{L.clear(),F=null},open:ze,loadVars:U,_combine:Ae,_md:pe}})();
