(function(){"use strict";if(window.__AEW_UI_FIXES_V38__)return;window.__AEW_UI_FIXES_V38__=!0;const v=`
/* Request URL bar: icon-only actions when the centre column is narrow, wrap as a last resort */
.urlbar{flex-wrap:wrap;row-gap:8px}
.urlbar .urlwrap{min-width:220px}
.main.aew-compact .urlbar .action-button>span{display:none}
.main.aew-compact .urlbar .action-button{padding-left:10px;padding-right:10px}
/* Response header: tabs always fully visible; actions and status wrap to a second row */
.res-head{flex-wrap:wrap;row-gap:6px}
.res-head #resTabs{flex:1 0 auto;min-width:max-content}
.res-head.aew-res-stack #resTabs{flex:1 0 100%}
/* Environments drawer at its default (narrow) width */
#envPane .drawer-body>.row{flex-wrap:wrap;gap:6px}
#envPane .drawer-body>.row>label{flex:0 0 100%;margin:0}
#envPane .drawer-body>.row>.cselect{flex:1 1 110px;min-width:110px}
#envPane .drawer-body>.row>.btn{flex:0 0 auto;padding-left:10px;padding-right:10px}
#envPane table.kv td.act{white-space:nowrap}
#envPane table.kv col.action-col{width:58px!important}
#envPane.aew-narrow table.kv col:nth-child(2){width:32%!important}
#envPane.aew-narrow table.kv col:nth-child(3){width:43%!important}
#envPane.aew-narrow table.kv col:nth-child(4){width:25%!important}
/* Code Laboratory without Monaco (offline / CDN blocked): show the built-in renderer */
.aew-monaco-offline #codePane .monaco-snippet,.aew-monaco-offline #codePane .monaco-deferred{display:none!important}
.aew-monaco-offline #codePane .legacy-code-source{opacity:1!important;pointer-events:auto!important;width:auto!important;height:auto!important;position:relative!important;overflow:auto!important;flex:1 1 auto!important;min-height:0!important}
.aew-monaco-offline #codePane .studio-code-body::before{content:"Offline viewer: Monaco editor could not be loaded";display:block;flex:0 0 auto;padding:6px 12px;font:600 10.5px/1.4 var(--font,inherit);color:var(--fg3);border-bottom:1px solid var(--line)}
.eng-editor-offline{min-height:0}
.eng-editor-fallback{display:block;width:100%;box-sizing:border-box;margin:0;padding:10px 12px;resize:vertical;border:1px solid var(--line2,var(--line));border-radius:8px;background:var(--input,var(--bg2));color:var(--fg);font:12px/1.55 var(--mono,monospace);tab-size:2;white-space:pre;overflow:auto}
#resPanel .code-more{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0 4px;padding:8px 12px;border:1px dashed var(--line2,var(--line));border-radius:8px;color:var(--fg2);font-size:12px}
#resPanel .code-more span{flex:1;min-width:160px}
/* Error boundaries (V40): a failed feature shows a small card instead of blanking the app */
.aew-feature-error{position:fixed;right:60px;bottom:44px;z-index:2147483000;display:grid;gap:6px;max-width:min(420px,calc(100vw - 32px));padding:12px 14px;border:1px solid color-mix(in srgb,var(--err,#f0483e) 55%,var(--line,#333));border-left-width:4px;border-radius:10px;background:var(--bg2,#1f1f1f);color:var(--fg,#e6e6e6);box-shadow:var(--shadow,0 8px 28px #0008);font:12.5px/1.45 var(--sans,system-ui,sans-serif)}
.aew-feature-error b{color:var(--fg,#e6e6e6);font-weight:600}
.aew-feature-error span{color:var(--fg2,#a6a6a6);font:11.5px/1.45 var(--mono,monospace);overflow-wrap:anywhere;max-height:5.8em;overflow:auto}
.aew-feature-error div{display:flex;gap:6px;flex-wrap:wrap}
.aew-feature-error div button:last-child{margin-left:auto}
.aew-crash{position:fixed;inset:0;z-index:2147483600;display:grid;place-items:center;padding:24px;background:var(--bg,#1c1c1c);color:var(--fg,#e6e6e6);font:14px/1.55 var(--sans,system-ui,sans-serif)}
.aew-crash-card{width:min(560px,100%);padding:24px;border:1px solid var(--line,#333);border-radius:12px;background:var(--bg2,#212121);box-shadow:var(--shadow,0 8px 28px #0008)}
.aew-crash-card h1{margin:0 0 8px;font-size:18px}
.aew-crash-card p{margin:0 0 12px;color:var(--fg2,#a6a6a6)}
.aew-crash-card pre{margin:0 0 16px;padding:10px 12px;max-height:160px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;border-radius:8px;background:var(--input,#1a1a1a);color:var(--err,#f0483e);font:12px/1.5 var(--mono,monospace)}
.aew-crash-actions{display:flex;gap:8px}
/* Engineering Center: keep the resize grip from covering the last row */
.engineering-overlay .aew-eng-scroll{padding-bottom:48px!important}
`,s=document.createElement("style");s.id="aew-ui-fixes-v38",s.textContent=v,(document.head||document.documentElement).appendChild(s);const f=new WeakSet,u=typeof ResizeObserver=="function"?new ResizeObserver(e=>{for(const t of e){const o=t.target,n=t.contentRect.width;o.classList.contains("main")&&o.classList.toggle("aew-compact",n<820),o.id==="envPane"&&o.classList.toggle("aew-narrow",n>0&&n<440),o.classList.contains("res-head")&&w(o)}}):null;function b(){if(u)for(const e of document.querySelectorAll(".main, #envPane, .res-head"))f.has(e)||(f.add(e),u.observe(e))}function w(e){const t=e.querySelector("#resTabs");if(!t)return;const o=[...t.querySelectorAll(".subtab")].filter(a=>a.offsetParent);if(!o.length)return;const n=getComputedStyle(t),i=o[o.length-1].getBoundingClientRect().right-o[0].getBoundingClientRect().left+(parseFloat(n.paddingLeft)||0)+(parseFloat(n.paddingRight)||0),p=getComputedStyle(e),S=parseFloat(p.columnGap)||0,L=[...e.children].filter(a=>a!==t&&a.offsetParent),C=i+L.reduce((a,A)=>a+A.getBoundingClientRect().width+S,0),P=e.clientWidth-(parseFloat(p.paddingLeft)||0)-(parseFloat(p.paddingRight)||0);e.classList.toggle("aew-res-stack",C>P+.5)}document.addEventListener("click",e=>{const t=e.target.closest&&e.target.closest("[data-code-more],[data-code-all]");if(!t)return;const o=window.__AEW&&window.__AEW.T&&window.__AEW.T();if(!o)return;const n=Math.max(o.__codeShown||0,2e3);o.__codeShown=t.hasAttribute("data-code-all")?1/0:n+5e3;const i=document.querySelector("#resTabs .subtab.active");i&&i.click()});const y=15e3,r=new WeakMap;function c(e){window.__AEW_MONACO_OFFLINE__||(window.__AEW_MONACO_OFFLINE__=!0,document.documentElement.classList.add("aew-monaco-offline"),window.dispatchEvent(new CustomEvent("aew:monaco-offline",{detail:{reason:e}})))}window.addEventListener("error",e=>{const t=e.target;t&&t.tagName==="SCRIPT"&&/monaco-editor|\/vs\/loader/.test(t.src||"")&&c("script-error")},!0),window.addEventListener("unhandledrejection",e=>{const t=e.reason,o=t&&t.target;t instanceof Event&&o&&o.tagName==="SCRIPT"&&/monaco-editor|\/vs\/loader/.test(o.src||"")&&(e.preventDefault(),c("loader-rejected"))});function _(){if(window.__AEW_MONACO_OFFLINE__)return;const e=Date.now();for(const t of document.querySelectorAll("#codePane.active .monaco-snippet, .engineering-overlay .eng-editor")){if(t.querySelector(".monaco-editor")){r.delete(t);continue}if(!r.has(t))r.set(t,e);else if(e-r.get(t)>y){c("timeout");return}}}function d(){return document.querySelector(".engineering-overlay")}function g(){const e=document.querySelector('.engineering-overlay [aria-label="Close Engineering Center"]');return e?(e.click(),!0):!1}document.addEventListener("keydown",e=>{if(e.key!=="Escape"||e.defaultPrevented||!d())return;const t=e.target;t&&t.closest&&t.closest(".monaco-editor")||document.querySelector(".eng-select-menu")||g()&&e.preventDefault()});let l=!1;document.addEventListener("pointerdown",e=>{l=e.target===d()},!0),document.addEventListener("click",e=>{const t=d();t&&l&&e.target===t&&g(),l=!1},!0);function E(){const e=document.querySelector(".engineering-overlay section");if(!e)return;for(const o of e.querySelectorAll("*"))if(o.classList.contains("aew-eng-scroll"))return;let t=null;for(const o of e.querySelectorAll("div,main,section")){const n=getComputedStyle(o);/(auto|scroll)/.test(n.overflowY)&&o.clientHeight>200&&(!t||o.clientWidth*o.clientHeight>t.clientWidth*t.clientHeight)&&(t=o)}t&&t.classList.add("aew-eng-scroll")}function k(){const e=document.getElementById("save");e&&!e.title&&(e.title="Save request")}function m(){let e=44;for(const t of document.querySelectorAll(".aew-feature-error"))t.style.bottom=e+"px",e+=t.getBoundingClientRect().height+8}window.addEventListener("aew:component-error",()=>requestAnimationFrame(()=>requestAnimationFrame(m)));function h(){m(),b(),_(),E(),k();const e=document.querySelector(".res-head");e&&w(e)}const x=()=>{h(),setInterval(h,1e3)};document.readyState==="loading"?document.addEventListener("DOMContentLoaded",x):x()})();
