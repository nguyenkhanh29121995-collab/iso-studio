(function(){"use strict";if(window.AEWAppFixes)return;const E=`
.request-workspace .pane-res{border-top-color:transparent!important}
/* autofill detector (see below) */
@keyframes aewAutofillStart{from{opacity:.999}to{opacity:1}}
input:-webkit-autofill{animation-name:aewAutofillStart;animation-duration:.001s}
/* flow toolbar */
.flow-toolbar-inner button svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;display:block}
.flow-toolbar-inner button.aew-ftb-text{width:auto!important;padding:0 10px!important;display:inline-flex!important;align-items:center;gap:6px;font-family:var(--sans,inherit)!important;font-size:12.5px;font-weight:600;white-space:nowrap}
.flow-toolbar-inner button[disabled]{opacity:.4;cursor:default}
.flow-toolbar-inner .ftb-run{display:inline-flex!important;align-items:center;gap:6px}
.flow-toolbar-inner .ftb-run svg{width:12px;height:12px;fill:currentColor;stroke:none}
.flow-toolbar-inner .ftb-debug{width:auto!important;padding:0 10px!important;display:inline-flex!important;align-items:center;gap:6px;font-family:var(--sans,inherit)!important;font-size:12.5px}
/* sidebar tree: a real chevron with a comfortable hit area instead of the tiny \u25B8 glyph */
/* the box never rotates (rotating it moved the hover background and shifted the icon) \u2014 only the chevron does */
#sideBody .node .caret,#sideBody .node.open .caret,#sideBody .node .caret.open{width:20px!important;height:20px;display:inline-grid!important;place-items:center;font-size:0!important;color:var(--fg3);border-radius:5px;flex:none;margin-left:-5px;transform:none!important;transition:background .12s,color .12s;cursor:pointer}
#sideBody .node .caret::before{content:"";width:6px;height:6px;border-right:1.7px solid currentColor;border-bottom:1.7px solid currentColor;box-sizing:border-box;transform:translateX(-1px) rotate(-45deg);transition:transform .14s ease}
#sideBody .node.open .caret::before,#sideBody .node .caret.open::before{transform:translateY(-1px) rotate(45deg)}
#sideBody .node:hover .caret{color:var(--fg)}
#sideBody .node .caret:hover{background:var(--hover);color:var(--fg)}
/* Engineering Center: native resize grip (no "Resize" button); coloured scan progress.
   The grip sits in a 16px strip below the content: without it the grip overlapped the bottom of the
   content's scrollbar (Windows scrollbars have a \u25BC button there), so grabbing it scrolled the page down. */
.engineering-resizer{display:none!important}
.engineering-overlay>section{resize:both;overflow:hidden;min-width:min(680px,calc(100vw - 24px));min-height:min(480px,calc(100vh - 24px));max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);padding-bottom:16px;box-sizing:border-box;border-bottom-right-radius:10px!important}
.engineering-overlay>section::after{content:"";position:absolute;right:3px;bottom:3px;width:11px;height:11px;pointer-events:none;opacity:.55;background:linear-gradient(135deg,transparent 0 45%,var(--fg3) 45% 52%,transparent 52% 66%,var(--fg3) 66% 73%,transparent 73% 87%,var(--fg3) 87% 94%,transparent 94%)}
.engineering-overlay>section:hover::after{opacity:.9}
.eng-scan-progress-track{height:8px!important}
.eng-scan-progress-track i{background-color:var(--accent)!important;background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.22) 0 7px,transparent 7px 14px),linear-gradient(90deg,var(--accent),color-mix(in srgb,var(--ok,#22c55e) calc(var(--p,0) * 1%),var(--accent)))!important;background-size:19.8px 19.8px,100% 100%!important;animation:aewScanStripes .7s linear infinite}
.eng-scan-progress.error .eng-scan-progress-track i{background:var(--err,#ef4444)!important;animation:none}
@keyframes aewScanStripes{to{background-position:19.8px 0,0 0}}
@media (prefers-reduced-motion:reduce){.eng-scan-progress-track i{animation:none}}
/* API Discovery: unresolved path constants form */
.eng-const-form{display:flex;flex-direction:column;gap:10px;padding:12px 14px;border:1px solid color-mix(in srgb,var(--warn,#d9a400) 45%,var(--line));border-radius:12px;background:color-mix(in srgb,var(--warn,#d9a400) 6%,var(--bg2))}
.eng-const-form header{display:flex;flex-direction:column;gap:3px}.eng-const-form header b{font-size:12px}.eng-const-form header span{font-size:11px;color:var(--fg3)}
.eng-const-rows{display:flex;flex-direction:column;gap:6px;max-height:260px;overflow:auto}
.eng-const-rows label{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) auto;gap:10px;align-items:center}
.eng-const-rows code{font:11.5px var(--mono,monospace);color:var(--fg2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.eng-const-rows input{height:30px;font:12px var(--mono,monospace)}.eng-const-rows span{font-size:10.5px;color:var(--fg3);white-space:nowrap}
.eng-const-form>.btn{align-self:flex-start}
.eng-const-form header span,.eng-const-form code,.eng-const-form label span,.eng-const-form header b{text-transform:none!important;letter-spacing:0!important}
.eng-const-form header span{font:11px/1.5 var(--font,inherit)!important;color:var(--fg3)!important}
.eng-const-form code{font:11.5px var(--mono,monospace)!important}
/* API Discovery: library chips + 'added after this scan' notice */
.eng-lib-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.eng-lib-chips span{display:inline-flex;align-items:center;gap:6px;padding:3px 4px 3px 8px;border:1px solid var(--line);border-radius:999px;background:var(--bg2);font:11.5px var(--mono,monospace)!important;color:var(--fg2)!important;text-transform:none!important;letter-spacing:0!important}
.eng-lib-chips i{font:700 9px var(--font,inherit);text-transform:uppercase;color:var(--accent);font-style:normal}
.eng-lib-chips button{border:0;background:transparent;color:var(--fg3);cursor:pointer;width:18px;height:18px;border-radius:50%;line-height:1;padding:0}
.eng-lib-chips button:hover{background:var(--hover);color:var(--fg)}
.eng-lib-pending{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;border:1px solid color-mix(in srgb,var(--accent) 45%,var(--line));border-radius:12px;background:color-mix(in srgb,var(--accent) 8%,var(--bg2));font-size:12px}
.eng-lib-pending span{text-transform:none!important;letter-spacing:0!important;color:var(--fg)!important}
.eng-lib-pending .btn{flex:none}
/* Engineering Center: HTTP methods in their usual colours (the labels already carry "method get"\u2026 classes) */
.engineering-overlay .method.get{--m:var(--get,#00a862)}
.engineering-overlay .method.post{--m:var(--post,#f2c94c)}
.engineering-overlay .method.put{--m:var(--put,#2f80ed)}
.engineering-overlay .method.patch{--m:var(--patch,#8e44ad)}
.engineering-overlay .method.delete{--m:var(--delete,#eb5757)}
.engineering-overlay .method.head{--m:var(--head,#00a862)}
.engineering-overlay .method.options{--m:var(--options,#d946ef)}
.engineering-overlay .method{--m:var(--fg2)}
.engineering-overlay .eng-endpoints em.method,.engineering-overlay .method.get,.engineering-overlay .method.post,.engineering-overlay .method.put,.engineering-overlay .method.patch,.engineering-overlay .method.delete,.engineering-overlay .method.head,.engineering-overlay .method.options{color:var(--m)!important;background:color-mix(in srgb,var(--m) 14%,transparent);border:1px solid color-mix(in srgb,var(--m) 35%,transparent);border-radius:6px;padding:2px 0;text-align:center;font:800 10px/1.4 var(--mono,monospace)!important;letter-spacing:.02em;justify-self:start;min-width:52px}
.engineering-overlay .eng-endpoints>details{border-left:3px solid var(--line)}
.engineering-overlay .eng-endpoints>details:has(em.method.get){border-left-color:var(--get,#00a862)}
.engineering-overlay .eng-endpoints>details:has(em.method.post){border-left-color:var(--post,#f2c94c)}
.engineering-overlay .eng-endpoints>details:has(em.method.put){border-left-color:var(--put,#2f80ed)}
.engineering-overlay .eng-endpoints>details:has(em.method.patch){border-left-color:var(--patch,#8e44ad)}
.engineering-overlay .eng-endpoints>details:has(em.method.delete){border-left-color:var(--delete,#eb5757)}
/* API Discovery: base URL block */
.eng-baseurl{display:flex;flex-direction:column;gap:10px;padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--bg2)}
.eng-baseurl header{display:flex;flex-direction:column;gap:3px}.eng-baseurl header b{font-size:12px}
.eng-baseurl header span,.eng-baseurl label>span{text-transform:none!important;letter-spacing:0!important;font:11px/1.4 var(--font,inherit)!important;color:var(--fg3)!important}
.eng-baseurl-grid{display:grid;grid-template-columns:minmax(140px,.7fr) minmax(160px,.8fr) minmax(220px,1.6fr);gap:10px;align-items:end}
.eng-baseurl-grid label{display:flex;flex-direction:column;gap:4px;min-width:0}
.eng-baseurl-grid label[hidden]{display:none}
.eng-baseurl-grid input,.eng-baseurl-grid select{height:32px}
.eng-baseurl-grid [data-bu="variable"],.eng-baseurl-grid [data-bu="value"]{font-family:var(--mono,monospace)}
.eng-baseurl-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.eng-bu-active{display:inline-flex!important;flex-direction:row!important;align-items:center;gap:6px;font-size:11.5px}
.eng-bu-preview{font:11px var(--mono,monospace)!important;color:var(--fg2)!important;text-transform:none!important;letter-spacing:0!important}
@media (max-width:820px){.eng-baseurl-grid{grid-template-columns:1fr}}
.eng-baseurl .eng-bu-active{text-transform:none!important;letter-spacing:0!important;font:12px/1.4 var(--font,inherit)!important;color:var(--fg2)!important}
/* dropdown menus are portalled to <body> with z-index 1000 \u2014 under the Engineering Center overlay (1600) */
.cselect-menu.open{z-index:10050!important}
.eng-baseurl .cselect-btn{height:32px;font:12.5px var(--font,inherit)!important;text-transform:none!important;letter-spacing:0!important}
/* tab strip "+" (new request) and "\u2304" (all tabs) buttons: a clear hover / pressed / focus state in every theme */
#tabstrip ~ .newtab,.tabstrip-row .newtab,.tabstrip-row .tab-overflow-btn{transition:background-color .14s ease,color .14s ease,border-color .14s ease,transform .1s ease!important;cursor:pointer}
.tabstrip-row .newtab:hover,.tabstrip-row .tab-overflow-btn:hover,.tabstrip-row .tab-overflow.open .tab-overflow-btn{background:color-mix(in srgb,var(--fg) 14%,transparent)!important;border-color:color-mix(in srgb,var(--fg) 26%,transparent)!important;color:var(--fg)!important}
.tabstrip-row .newtab:hover{color:var(--accent)!important}
.tabstrip-row .newtab:active,.tabstrip-row .tab-overflow-btn:active{transform:scale(.92);background:color-mix(in srgb,var(--fg) 16%,transparent)!important}
.tabstrip-row .newtab:focus-visible,.tabstrip-row .tab-overflow-btn:focus-visible{outline:2px solid var(--accent)!important;outline-offset:-2px}
/* Tree view: long values without spaces (JSON-in-a-string, token lists\u2026) wrap instead of running
   off the right edge, where they were cut off with no way to scroll to them (V58) */
.res-tree .tnode{overflow-wrap:anywhere;word-break:break-word;min-width:0}
.res-tree .tval-wrap,.res-tree .j-s{overflow-wrap:anywhere;word-break:break-word}
/* comments in XML / HTML (and JSONC) responses and bodies (V60) */
.code .j-c,.cl .j-c{color:var(--fg3);font-style:italic}
/* V86: the "Query parameters" caption of the Params tab reuses the sidebar's .side-head class, whose
   sticky / 44px / z-index rules made it float over the parameter rows while the table scrolled */
#reqPanel>.side-head{position:static!important;top:auto!important;z-index:auto!important;height:auto!important;min-height:0!important;padding:0 0 6px!important;background:none!important;backdrop-filter:none!important;border:0!important;box-shadow:none!important}
/* V93: no backdrop blur behind the full-screen Engineering Center / flow overlays. The blur was redone on every
   scroll frame of the content above it (\u224870 ms per frame with a long API Discovery list \u2014 dragging the
   scrollbar froze the page); the backdrop is already 78% dark, so it is barely visible anyway. */
.engineering-overlay,.studio-flow-overlay{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:rgba(3,6,16,.84)!important}
/* V93: while the Engineering Center covers the screen, the app behind it is not drawn at all \u2014 its blurred
   panels and (Orbit) animated sky were repainted under every scroll frame of the overlay */
html.aew-ec-open body>#root{visibility:hidden!important}
html.aew-ec-open #orbitSky{visibility:hidden!important}
/* V94: sidebar rows line up like Postman \u2014 a folder's name starts where its sibling requests' names start
   (its arrow sits in the method column), at every depth and in every theme */
#sideBody .children>.node[data-folder]>.caret{margin-left:0!important}
/* console rail button */
.right-rail button[data-right-panel="console"].aew-foot-on{color:var(--accent)!important;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--accent) 40%,transparent)!important;background:color-mix(in srgb,var(--accent) 10%,transparent)!important}
`,i=document.createElement("style");i.id="aew-app-fixes",i.textContent=E,(document.head||document.documentElement).appendChild(i);const A=t=>t.matches('input[type=password],[autocomplete="current-password"],[autocomplete="username"]');function g(t){(t.querySelectorAll?t:document).querySelectorAll("input[type=password]:not([data-aew-ac])").forEach(e=>{e.setAttribute("autocomplete","new-password"),e.setAttribute("data-aew-ac","1"),e.setAttribute("data-lpignore","true"),e.setAttribute("data-1p-ignore","true")}),(t.querySelectorAll?t:document).querySelectorAll('input[type=search]:not([data-aew-ac]),input[id*="Search"]:not([data-aew-ac]),input[placeholder^="Search"]:not([data-aew-ac]),input[placeholder^="Filter"]:not([data-aew-ac])').forEach(e=>{e.closest('#loginForm,.login,form[action*="login"]')||(e.setAttribute("autocomplete","off"),e.setAttribute("data-aew-ac","1"),e.setAttribute("data-lpignore","true"),e.setAttribute("data-1p-ignore","true"),e.name||(e.name="aew-"+(e.id||"search")+"-"+Math.random().toString(36).slice(2,7)))})}document.addEventListener("animationstart",t=>{if(t.animationName!=="aewAutofillStart")return;const e=t.target;if(!e||A(e)||e.closest("#loginForm,.login")||e.type==="password")return;const n=e.value;setTimeout(()=>{e.value&&e.value===n&&(e.value="",e.dispatchEvent(new Event("input",{bubbles:!0})))},0)},!0);const s={flowUndo:'<svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>',flowRedo:'<svg viewBox="0 0 24 24"><path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/></svg>',flowZoomOut:'<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M8 11h6M20 20l-4-4"/></svg>',flowZoomIn:'<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M8 11h6M11 8v6M20 20l-4-4"/></svg>',flowZoomFit:'<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',flowHistoryBtn:'<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 7v5l3 2"/></svg>',flowAddCondition:'<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="12" r="2"/><path d="M6 8v8M8 6h3a5 5 0 0 1 5 5M8 18h3a5 5 0 0 0 5-5"/></svg>',flowAddNote:'<svg viewBox="0 0 24 24"><path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8 9h8M8 13h5"/></svg>'},m={flowAddStep:['<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',"Block"],flowAddCondition:[s.flowAddCondition,"If / else"],flowAddNote:[s.flowAddNote,"Note"]};function u(){const t=document.querySelector(".flow-toolbar-inner");if(!t||t.dataset.aewIcons==="1")return;t.dataset.aewIcons="1",Object.entries(s).forEach(([n,o])=>{const r=t.querySelector("#"+n);r&&!m[n]&&(r.innerHTML=o,r.getAttribute("aria-label")||r.setAttribute("aria-label",r.title||n))}),Object.entries(m).forEach(([n,[o,r]])=>{const a=t.querySelector("#"+n);a&&(a.innerHTML=o+"<span>"+r+"</span>",a.classList.add("aew-ftb-text"))});const e=t.querySelector("#flowRunBtn");e&&!e.querySelector("svg")&&(e.innerHTML=e.innerHTML.replace(/^\s*(▶|&#9654;)\s*/,'<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>'))}function f(){const t=document.querySelector('.right-rail button[data-right-panel="console"]');if(!t)return;const e=document.getElementById("footbar"),n=!!(e&&e.classList.contains("open")&&e.querySelector('.foot-tabs [data-foot="console"].active'));t.classList.toggle("aew-foot-on",n),t.setAttribute("aria-pressed",n?"true":"false")}(function(){let e=null,n=0;const o=()=>{if(clearTimeout(n),n=0,e)try{e()}catch{}},r=function(){n||(n=setTimeout(o,300))};r.flush=o;try{Object.defineProperty(window,"__AEWFastSave",{configurable:!0,get(){return e?r:void 0},set(a){e=typeof a=="function"?a:null}})}catch{}addEventListener("pagehide",o,{capture:!0}),addEventListener("beforeunload",o,{capture:!0})})();const b=[],l=t=>{b.push(t)};let d=!1;const c=()=>{d=!1;for(const t of b)try{t()}catch(e){console.warn("[AEW app-fixes]",e)}},h=()=>{d||(d=!0,requestAnimationFrame(c))};window.AEWDom?window.AEWDom.observe(h,{attributeFilter:["class"]}):new MutationObserver(h).observe(document.documentElement,{childList:!0,subtree:!0,attributes:!0,attributeFilter:["class"]}),l(()=>{g(document),u(),f()}),l(()=>{const t=!!document.querySelector("body > .engineering-overlay"),e=document.documentElement;e.classList.contains("aew-ec-open")!==t&&(e.classList.toggle("aew-ec-open",t),dispatchEvent(new Event("aew:ec-toggle")))}),document.readyState!=="loading"?setTimeout(c,0):document.addEventListener("DOMContentLoaded",c);function v(t){return["data-col","data-folder","data-open"].map(e=>t.getAttribute(e)||"").join("|")}function S(t){return[...document.querySelectorAll("#sideBody .node")].find(e=>v(e)===t)}addEventListener("click",t=>{const e=t.target&&t.target.closest&&t.target.closest("#sideBody .node");if(!e)return;const n=document.getElementById("sideBody");if(!n)return;const o=v(e),r=e.getBoundingClientRect().top,a=()=>{const y=S(o);if(!y)return;const k=y.getBoundingClientRect().top-r;Math.abs(k)>=1&&(n.scrollTop+=k)};requestAnimationFrame(()=>{a(),requestAnimationFrame(a)}),setTimeout(a,120)},!0);const p=["input","textarea","select",'[contenteditable]:not([contenteditable="false"])',"pre","code","#resPanel",".md-body",".md-preview",".md-input",".doc-main",".chg-diff",".cl-lines",".rx-body",".rx-section",".aew-help-content",".cx-body","#footbar .foot-body","#footbar pre",".hint",".mbody p","td",".ct-tree-url",".au-prev",".doc-url",".selectable","[data-selectable]"].join(",");addEventListener("mousedown",t=>{if(t.detail<2||t.button!==0)return;const e=t.target;!e||!e.closest||e.closest(p)||t.preventDefault()},!0),addEventListener("dblclick",t=>{const e=t.target;if(!e||!e.closest||e.closest(p))return;const n=getSelection();n&&!n.isCollapsed&&!(document.activeElement&&document.activeElement.closest&&document.activeElement.closest(p))&&n.removeAllRanges()},!0);const x=document.createElement("style");x.textContent=`
#sideBody .node,#sideBody .node *,.left-rail,.right-rail,#tabstrip .rtab,.subtab,.subtabs,.menu,.menu *,
.ct-tabs,.ct-tab,.ct-head .ct-btn,.mini,.btn,.iconbtn,.cselect-btn,.cselect-opt,.rr-tab,.foot-tabs,
.md-bar,.md-modes,.chg-filters,.rn-views,.rn-filters,.doc-toc-row,.sc-nav-item,.sc-snip,.ov-stat,.kpi-l,.card-h h3,
.flow-toolbar-inner,.hx-day-head,.hist-day,.hist-item{-webkit-user-select:none;user-select:none}
`,(document.head||document.documentElement).appendChild(x),addEventListener("pointerdown",t=>{const e=t.target&&t.target.closest&&t.target.closest(".engineering-overlay>section");if(!e||t.target!==e)return;const n=e.getBoundingClientRect();t.clientX<n.right-22||t.clientY<n.bottom-22||Object.assign(e.style,{position:"fixed",left:n.left+"px",top:n.top+"px",margin:"0",transform:"none",width:n.width+"px",height:n.height+"px"})},!0);let w=!1;addEventListener("pagehide",()=>{if(!w){w=!0;try{const t=window.__AEW;if(!t||typeof t.payload!="function"||window.__AEW_SWITCHING_USER)return;const e=typeof t.unloadPayload=="function"?t.unloadPayload():t.payload();if(!e||e.length>6e4)return;const n={"Content-Type":"application/json"},o=typeof window.__AEW_WORKSPACE_OWNER=="function"?window.__AEW_WORKSPACE_OWNER():null;o&&(n["X-AEW-Workspace-Owner"]=String(o)),fetch("/api/workspace",{method:"POST",keepalive:!0,credentials:"same-origin",headers:n,body:e})}catch{}}},{capture:!0}),window.AEWAppFixes=Object.assign(window.AEWAppFixes||{},{version:"v66-split",onDomChange:l,harden:g,fixFlowToolbar:u,syncConsoleRail:f})})();
