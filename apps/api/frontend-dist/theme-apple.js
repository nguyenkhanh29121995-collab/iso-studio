(function(){"use strict";if(window.__AEW_THEME_APPLE__)return;window.__AEW_THEME_APPLE__=!0;const e='html[data-theme="apple"]',a='html[data-theme="apple-dark"]',t='html:is([data-theme="apple"],[data-theme="apple-dark"])',o="input.field,input.inp,.inp,select.sel,select.field,textarea.field,.srch,.side-search,.modal input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.modal select:not(:where([data-aew-plain])),.modal textarea:not(:where([data-aew-plain])),.engineering-overlay input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea",i=`
/* ---------------------------------------------------------------- tokens */
${e}{
  color-scheme:light;
  --accent:#0071e3; --choice:#0071e3; --choice-soft:rgba(0,113,227,.28);
  --bg:#ffffff; --bg2:#f5f5f7; --bg3:#ebebf0; --hover:rgba(0,0,0,.045);
  --line:rgba(0,0,0,.09); --line2:rgba(0,0,0,.14);
  --fg:#1d1d1f; --fg2:#515154; --fg3:#6e6e73;
  --input:#ffffff; --shadow:0 12px 40px rgba(0,0,0,.12),0 2px 6px rgba(0,0,0,.06);
  --ok:#248a3d; --warn:#c93400; --err:#d70015; --var-ok:#0071e3; --var-bad:#d70015;
  --j-key:#0b4f79; --j-str:#c41a16; --j-num:#1c00cf; --j-bool:#9b2393; --j-null:#6c7986; --j-punct:#515154;
  --code-key:#0b4f79; --code-string:#c41a16; --code-number:#1c00cf; --code-keyword:#9b2393; --code-comment:#5d6c79;
  --syn-ident:#1d1d1f; --syn-prop:#326d74; --syn-fn:#0f68a0; --syn-pm:#6c36a9; --syn-kw:#9b2393; --syn-str:#c41a16;
  --syn-num:#1c00cf; --syn-lit:#9b2393; --syn-comment:#5d6c79; --syn-op:#515154; --syn-punc:#6e6e73; --syn-assert:#0f68a0;
  --syn-chain:#6c36a9; --syn-not:#c41a16; --syn-title:#643820; --syn-tint:transparent; --syn-not-bg:rgba(215,0,21,.08);
  --aew-accent-text:#0066cc; --aew-ok-text:#1f7a35;
  --apple-glass:rgba(246,246,248,.78); --apple-glass-strong:rgba(255,255,255,.86);
  --apple-seg:rgba(118,118,128,.12); --apple-seg-pill:#ffffff;
  --apple-card-shadow:0 1px 2px rgba(0,0,0,.06),0 2px 10px rgba(0,0,0,.05);
  --get:#248a3d; --post:#c93400; --put:#0071e3; --patch:#8944ab; --delete:#d70015; --head:#6e6e73; --options:#6e6e73;
  --apple-sidebar:rgba(236,236,241,.82); --apple-sidebar-solid:#ececf1; --apple-sep:rgba(60,60,67,.18); --apple-icon:#6e6e73;
}
${a}{
  color-scheme:dark;
  --accent:#0a84ff; --choice:#0a84ff; --choice-soft:rgba(10,132,255,.35);
  --bg:#1c1c1e; --bg2:#161618; --bg3:#2c2c2e; --hover:rgba(255,255,255,.07);
  --line:rgba(255,255,255,.1); --line2:rgba(255,255,255,.16);
  --fg:#f5f5f7; --fg2:#c7c7cc; --fg3:#98989d;
  --input:#2c2c2e; --shadow:0 14px 44px rgba(0,0,0,.5),0 2px 8px rgba(0,0,0,.3);
  --ok:#30d158; --warn:#ff9f0a; --err:#ff453a; --var-ok:#0a84ff; --var-bad:#ff453a;
  --j-key:#67b7a4; --j-str:#fc6a5d; --j-num:#d0bf69; --j-bool:#fc5fa3; --j-null:#a1a1a6; --j-punct:#c7c7cc;
  --code-key:#67b7a4; --code-string:#fc6a5d; --code-number:#d0bf69; --code-keyword:#fc5fa3; --code-comment:#7f8c98;
  --syn-ident:#f5f5f7; --syn-prop:#67b7a4; --syn-fn:#67b7a4; --syn-pm:#a167e6; --syn-kw:#fc5fa3; --syn-str:#fc6a5d;
  --syn-num:#d0bf69; --syn-lit:#fc5fa3; --syn-comment:#7f8c98; --syn-op:#c7c7cc; --syn-punc:#a1a1a6; --syn-assert:#5dd8ff;
  --syn-chain:#a167e6; --syn-not:#ff8170; --syn-title:#fd8f3f; --syn-tint:transparent; --syn-not-bg:rgba(255,69,58,.14);
  --aew-accent-text:#4da3ff; --aew-ok-text:#30d158;
  --apple-glass:rgba(30,30,32,.72); --apple-glass-strong:rgba(44,44,46,.82);
  --apple-seg:rgba(118,118,128,.24); --apple-seg-pill:#636366;
  --apple-card-shadow:0 1px 0 rgba(255,255,255,.04) inset,0 2px 12px rgba(0,0,0,.35);
  --get:#30d158; --post:#ff9f0a; --put:#0a84ff; --patch:#bf5af2; --delete:#ff453a; --head:#98989d; --options:#98989d;
  --apple-sidebar:rgba(40,40,44,.78); --apple-sidebar-solid:#29292d; --apple-sep:rgba(84,84,88,.6); --apple-icon:#98989d;
}
${t}{
  --sans:-apple-system,BlinkMacSystemFont,"SF Pro Text","SF Pro Display","Helvetica Neue","Segoe UI Variable Text","Segoe UI",Inter,Roboto,sans-serif;
  --mono:"SF Mono",ui-monospace,Menlo,"Cascadia Code","JetBrains Mono",Consolas,monospace;
  --r:8px; --r-lg:10px;
  --studio-violet:var(--accent); --studio-cyan:var(--accent); --studio-pink:var(--accent);
  --studio-glass:var(--apple-glass); --studio-border:var(--line); --studio-glow:none;
}
${t} body{font-family:var(--sans);-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;letter-spacing:-.003em;background:var(--bg2)}
${t} .studio-ambient{display:none!important}
${t} ::selection{background:color-mix(in srgb,var(--accent) 28%,transparent)}

/* ---------------------------------------------------------------- vibrancy chrome */
${t} :is(.topbar,.left-rail,.sidebar,.side-body,.footbar,.tabstrip-row){
  background:var(--apple-glass)!important;backdrop-filter:saturate(180%) blur(22px);-webkit-backdrop-filter:saturate(180%) blur(22px);
  box-shadow:none!important;background-image:none!important}
${t} .topbar{border-bottom:1px solid var(--line)!important}
${t} .footbar{border-top:1px solid var(--line)!important}
${t} :is(.left-rail,.sidebar){border-right:1px solid var(--line)!important}
${t} .logo,${t} .brand{letter-spacing:-.01em}

/* sidebar rows: rounded selection like Finder */
${t} .node{border-radius:6px!important}
${t} .node:hover{background:var(--hover)!important}
${t} .node.sel{background:color-mix(in srgb,var(--accent) 14%,transparent)!important;box-shadow:none!important;color:var(--fg)!important}

/* ---------------------------------------------------------------- tabs (Safari-like) */
${t} .rtab{border-radius:8px!important;margin:5px 2px!important;height:32px!important;border:0!important;background:transparent!important;box-shadow:none!important}
${t} .rtab:hover{background:var(--hover)!important}
${t} .rtab.active{background:var(--apple-glass-strong)!important;box-shadow:var(--apple-card-shadow)!important}

/* sub tabs \u2192 segmented control */
${t} .subtabs{border-bottom:0!important;gap:2px;padding:6px 12px!important}
${t} .subtab{border:0!important;border-radius:7px;padding:5px 11px!important;color:var(--fg2)!important;font-weight:500}
${t} .subtab:hover{background:var(--hover)}
${t} .subtab.active{background:var(--apple-seg-pill)!important;color:var(--fg)!important;box-shadow:0 1px 3px rgba(0,0,0,.12),0 0 0 .5px rgba(0,0,0,.04)!important}
${t} :is(.eng-segment,.viewsel){background:var(--apple-seg)!important;border:0!important;border-radius:9px!important;padding:2px!important;box-shadow:none!important}
${t} :is(.eng-segment,.viewsel)>button{border-radius:7px!important;border:0!important;background:transparent!important;color:var(--fg2)!important;box-shadow:none!important}
${t} :is(.eng-segment,.viewsel)>button.active{background:var(--apple-seg-pill)!important;color:var(--fg)!important;box-shadow:0 1px 3px rgba(0,0,0,.14),0 0 0 .5px rgba(0,0,0,.04)!important}

/* ---------------------------------------------------------------- buttons */
${t} :is(.btn,.iconbtn){border-radius:8px!important;border:0!important;background:var(--apple-seg)!important;color:var(--fg)!important;
  box-shadow:none!important;background-image:none!important;font-weight:500}
${t} :is(.btn,.iconbtn):hover{background:color-mix(in srgb,var(--fg) 12%,transparent)!important}
${t} :is(.btn,.iconbtn):active{transform:none;filter:brightness(.96)}
${t} .btn.primary,${t} .send-button,${t} #send{background:var(--accent)!important;color:#fff!important;font-weight:600}
${t} .btn.primary:hover,${t} .send-button:hover,${t} #send:hover{background:color-mix(in srgb,var(--accent) 88%,#000)!important}
${t} .btn.danger{background:color-mix(in srgb,var(--err) 14%,transparent)!important;color:var(--err)!important}
${t} :is(.btn,.iconbtn,.cselect-btn,.subtab,.rtab):focus-visible{outline:none!important;box-shadow:0 0 0 4px var(--choice-soft)!important}

/* ---------------------------------------------------------------- fields (outside == Engineering Center) */
${t} :is(${o}){
  background:var(--input)!important;background-image:none!important;border:1px solid var(--line2)!important;border-radius:8px!important;
  box-shadow:0 .5px 1px rgba(0,0,0,.05)!important;color:var(--fg)!important}
${t} :is(${o}):focus{border-color:var(--accent)!important;box-shadow:0 0 0 4px var(--choice-soft)!important;outline:none!important}
${t} select:is(.sel,.field),${t} .engineering-overlay select{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='14' viewBox='0 0 10 14'%3E%3Cpath d='M2 5l3-3 3 3M2 9l3 3 3-3' fill='none' stroke='%2386868b' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")!important;
  background-repeat:no-repeat!important;background-position:right 9px center!important}
${t} .cselect-btn{background:var(--input)!important;background-image:none!important;border:1px solid var(--line2)!important;border-radius:8px!important;
  box-shadow:0 .5px 1px rgba(0,0,0,.05)!important;color:var(--fg)!important}
${t} .cselect.open>.cselect-btn,${t} .cselect-btn:focus{border-color:var(--accent)!important;box-shadow:0 0 0 4px var(--choice-soft)!important}
${t} input[type=checkbox],${t} input[type=radio]{accent-color:var(--accent)}
/* Code laboratory picker: the wrapper is the field, the inner dropdown button has no frame of its own */
${t} #codePane .code-toolbar .code-language{background:var(--input)!important;border:1px solid var(--line2)!important;border-radius:8px!important;box-shadow:0 .5px 1px rgba(0,0,0,.05)!important}
${t} #codePane .code-toolbar .code-language:focus-within{border-color:var(--accent)!important;box-shadow:0 0 0 4px var(--choice-soft)!important}
${t} #codePane .code-toolbar .code-language .cselect-btn{border:0!important;box-shadow:none!important;background:transparent!important;border-radius:0!important}

/* menus & popovers: vibrant, rounded, highlighted row in system blue */
${t} :is(.cselect-menu,.menu,.sugg){background:var(--apple-glass-strong)!important;backdrop-filter:saturate(180%) blur(26px);-webkit-backdrop-filter:saturate(180%) blur(26px);
  border:.5px solid var(--line2)!important;border-radius:10px!important;box-shadow:var(--shadow)!important;padding:5px!important}
${t} :is(.cselect-opt,.menu>button){border-radius:6px!important}
${t} :is(.cselect-opt,.menu>button):is(:hover,:focus-visible){background:var(--accent)!important;color:#fff!important}
${t} .cselect-opt.selected{font-weight:600}

/* ---------------------------------------------------------------- cards, modals, Engineering Center */
${t} :is(.modal,.modal-card,.dialog){border-radius:14px!important;border:.5px solid var(--line2)!important;box-shadow:var(--shadow)!important}
${t} .engineering-overlay>section{border-radius:14px!important;border:.5px solid var(--line2)!important;box-shadow:var(--shadow)!important;background:var(--bg)!important}
${t} .engineering-overlay>section>header{background:var(--apple-glass)!important;backdrop-filter:saturate(180%) blur(22px);-webkit-backdrop-filter:saturate(180%) blur(22px);background-image:none!important}
${t} .engineering-overlay .eng-list article{border:0!important;border-radius:10px!important;background:var(--bg)!important;box-shadow:var(--apple-card-shadow)!important}
${t} .engineering-overlay .eng-nav-child.active,${t} .engineering-overlay .eng-nav-group.active>button{background:color-mix(in srgb,var(--accent) 14%,transparent)!important;color:var(--fg)!important;box-shadow:none!important}

/* response / code surfaces */
${t} :is(.code,.out,.res-body,pre.hl,.proto-result){font-family:var(--mono)}
${t} .pill{border-radius:999px}

/* thin overlay-style scrollbars */
${t} *{scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--fg) 26%,transparent) transparent}
${t} ::-webkit-scrollbar{width:10px;height:10px}
${t} ::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--fg) 24%,transparent);border-radius:10px;border:3px solid transparent;background-clip:content-box}
${t} ::-webkit-scrollbar-track{background:transparent}

/* ================================================================ macOS window
   One sidebar (source list) instead of rail + panel + borders; a unified toolbar; flat white content
   with hairline separators; Safari-style address field; inset-grouped tables; no decoration. */
${t} body,${t} #root{background:var(--bg)!important}
${t} .main,${t} .request-workspace,${t} .pane-req,${t} .pane-res,${t} #reqPanel,${t} #resPanel{background:var(--bg)!important;background-image:none!important}


/* ================================================================ macOS window structure
   Big Sur+ layout: the SIDEBAR runs the full height of the window (traffic lights at its top), the
   toolbar sits only over the content, the navigator icons are a horizontal bar at the top of the sidebar
   (Xcode navigator selector), and the status bar lives under the content. Done by turning #root into a
   grid and letting .body's children join it (display:contents) \u2014 no DOM changes, other themes untouched. */
${t} #root{display:grid!important;grid-template-columns:auto auto minmax(0,1fr) auto auto!important;
  grid-template-rows:auto auto minmax(0,1fr) auto!important;height:100vh!important;overflow:hidden}
${t} .body{display:contents!important}
${t} aside#leftSidebar{grid-column:1;grid-row:1/5;min-height:0;display:flex!important;flex-direction:column!important;container-type:inline-size;position:relative;z-index:2}
${t} #sideSplitter{grid-column:2;grid-row:1/5}
${t} .topbar{grid-column:3/6;grid-row:1;min-width:0}
${t} #viewingBar{grid-column:3/6;grid-row:2}
${t} main.main{grid-column:3;grid-row:3;min-height:0;min-width:0}
${t} #rightSplitter{grid-column:4;grid-row:3}
${t} aside#rightSidebar{grid-column:5;grid-row:3;min-height:0}
${t} footer#footbar{grid-column:3/6;grid-row:4;min-width:0}

/* window controls at the top of the sidebar (decorative, same row as the toolbar) */
${t} aside#leftSidebar::before{content:"";flex:none;height:52px;margin-left:14px;
  background:radial-gradient(circle at 6px 26px,#ff5f57 5.5px,transparent 6px),radial-gradient(circle at 26px 26px,#febc2e 5.5px,transparent 6px),radial-gradient(circle at 46px 26px,#28c840 5.5px,transparent 6px);
  width:60px;filter:drop-shadow(0 0 .4px rgba(0,0,0,.35))}
${a} aside#leftSidebar::before{filter:none}

/* navigator selector: rail becomes a horizontal icon bar under the window controls */
${t} aside#leftSidebar>.left-rail{flex-direction:row!important;width:auto!important;min-width:0!important;height:34px!important;flex:none;
  padding:0 10px!important;gap:2px!important;align-items:center!important;justify-content:flex-start;border-bottom:.5px solid var(--apple-sep)!important}
${t} aside#leftSidebar>.left-rail>button{width:28px!important;height:26px!important;flex:none}
${t} aside#leftSidebar>.left-rail>button svg{width:16px;height:16px}
${t} aside#leftSidebar>.left-rail .rail-spacer{flex:1}
${t} aside#leftSidebar>.side-body{flex:1;min-height:0;width:auto!important}
/* collapsed sidebar (50px): keep the icons vertical, hide the controls */
@container (max-width: 90px){
  ${t} aside#leftSidebar>.left-rail{flex-direction:column!important;height:auto!important;padding:6px 0!important;border-bottom:0!important}
}
${t} aside#leftSidebar.collapsed::before{width:0;margin:0}

/* toolbar over the content: title style on the left, controls on the right */
${t} .topbar{padding-left:16px!important}
${t} .topbar .logo .brand-mark{display:none!important}
${t} .topbar .logo b{font:700 15px/1 var(--sans)!important;letter-spacing:-.015em!important}
${t} .topbar .studio-identity b{font:400 12px var(--sans)!important;color:var(--fg3)!important}
${t} .topbar .studio-identity::before{content:"\u2014";color:var(--fg3);margin-right:6px}

/* toolbar */
${t} .topbar{height:52px!important;padding:0 14px!important;gap:10px!important;background:var(--apple-glass)!important;border-bottom:.5px solid var(--apple-sep)!important}
${t} .brand-mark{width:28px!important;height:28px!important;border-radius:7px!important;background:var(--accent)!important;box-shadow:none!important}
${t} .logo b{font:600 13px/1.1 var(--sans)!important;letter-spacing:-.01em!important;color:var(--fg)!important}
${t} .logo small,${t} .studio-identity small,${t} .studio-identity .identity-orbit,${t} .rail-orbit,${t} .rail-cap{display:none!important}
${t} .studio-identity{border:0!important;background:none!important;padding:0 6px!important;box-shadow:none!important}
${t} .studio-identity b{font:500 13px var(--sans)!important;color:var(--fg2)!important}
${t} #modeBadge.lockpill{border:0!important;background:none!important;color:var(--fg3)!important;font:500 11.5px var(--sans)!important;font-family:var(--sans)!important;letter-spacing:0!important;padding:0 4px!important;box-shadow:none!important}
${t} #modeBadge.lockpill::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--ok);margin-right:6px;vertical-align:0}
${t} .command-hint{background:var(--apple-seg)!important;border:0!important;border-radius:8px!important;height:30px!important;min-width:210px;color:var(--fg3)!important;box-shadow:none!important;font:400 13px var(--sans)!important}
${t} .command-hint kbd{background:transparent!important;border:0!important;box-shadow:none!important;color:var(--fg3)!important;font:500 11px var(--sans)!important}
${t} .offline-toggle,${t} .envbar{border:0!important;background:none!important;box-shadow:none!important;padding:0!important}
${t} .env-caption{display:none!important}
${t} #envButton,${t} #envButton.method-button{background:var(--apple-seg)!important;border:0!important;border-radius:8px!important;height:30px!important;box-shadow:none!important;font:500 13px var(--sans)!important;min-width:150px}
${t} .topbar .iconbtn,${t} .right-rail button,${t} .left-rail button{background:transparent!important;border:0!important;box-shadow:none!important;color:var(--apple-icon)!important;border-radius:7px!important}
${t} .topbar .iconbtn:hover,${t} .right-rail button:hover,${t} .left-rail button:hover{background:var(--hover)!important;color:var(--fg)!important}
${t} .acct-avatar{background:linear-gradient(#a1a1a6,#8e8e93)!important;color:#fff!important;font:600 12px var(--sans)!important}

/* sidebar = rail + collections as ONE translucent source list */
${t} aside.sidebar,${t} .right-sidebar{background:var(--apple-sidebar)!important;backdrop-filter:saturate(180%) blur(24px);-webkit-backdrop-filter:saturate(180%) blur(24px);border-right:.5px solid var(--apple-sep)!important}
${t} .right-sidebar{border-right:0!important;border-left:.5px solid var(--apple-sep)!important}
${t} .left-rail,${t} .right-rail,${t} .side-body{background:transparent!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;border:0!important}
${t} .left-rail button.active,${t} .right-rail button.active{background:color-mix(in srgb,var(--accent) 16%,transparent)!important;color:var(--accent)!important}
${t} .left-rail button.active::before,${t} .right-rail button.active::before{display:none!important}
${t} .side-head{background:none!important;border:0!important;text-transform:none!important;letter-spacing:0!important;font:600 11px/1 var(--sans)!important;color:var(--fg3)!important;padding:12px 12px 6px!important}
${t} .side-head .linkbtn{color:var(--accent)!important;font:500 12px var(--sans)!important;background:transparent!important;border:0!important;box-shadow:none!important;border-radius:6px!important}
${t} .side-head .linkbtn:hover{background:var(--hover)!important}
/* sticky bars inside the translucent sidebar must be opaque, or the scrolling list shows through them */
${t} #sideBody>.side-head,${t} #sideBody .hist-day{background:var(--apple-sidebar-solid)!important}
${t} #sideBody .hist-day{border-bottom:.5px solid var(--apple-sep)!important;text-transform:none!important;letter-spacing:0!important;font:600 12px/1 var(--sans)!important}
${t} .side-search{background:var(--apple-seg)!important;border:0!important;border-radius:8px!important;box-shadow:none!important;margin:2px 10px 8px!important;height:28px;display:flex;align-items:center;padding-left:8px!important}
${t} .side-search>span{font-size:0!important;width:14px;height:14px;flex:none;background:var(--apple-icon);
  -webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Ccircle cx='7' cy='7' r='4.6' fill='none' stroke='black' stroke-width='1.6'/%3E%3Cpath d='M10.5 10.5L14 14' stroke='black' stroke-width='1.6' stroke-linecap='round'/%3E%3C/svg%3E") center/contain no-repeat;
          mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Ccircle cx='7' cy='7' r='4.6' fill='none' stroke='black' stroke-width='1.6'/%3E%3Cpath d='M10.5 10.5L14 14' stroke='black' stroke-width='1.6' stroke-linecap='round'/%3E%3C/svg%3E") center/contain no-repeat}
${t} .side-search input:not(:where([data-aew-plain])){background:transparent!important;border:0!important;box-shadow:none!important;font:400 13px var(--sans)!important;color:var(--fg)!important;outline:none!important}
${t} .side-search:focus-within{box-shadow:0 0 0 3px var(--choice-soft)!important}
${t} .node{height:28px!important;min-height:28px!important;margin:1px 8px!important;width:calc(100% - 16px)!important;font:400 13px var(--sans)!important;color:var(--fg)!important}
${t} .node .caret{color:var(--fg3)!important;font-size:9px!important}
${t} .node.sel,${t} .node.active{background:color-mix(in srgb,var(--accent) 16%,transparent)!important}
${t} .meth{font:700 10px/1 var(--sans)!important;letter-spacing:.02em!important}
${t} .side-splitter,${t} .right-splitter{background:transparent!important;border:0!important}

/* request tabs */
${t} .tabstrip-row{background:var(--bg2)!important;border-bottom:.5px solid var(--apple-sep)!important}
${t} .rtab .tname{font:500 12.5px var(--sans)!important}
${t} .newtab,${t} .tab-overflow-btn{background:transparent!important;border:0!important;box-shadow:none!important;color:var(--apple-icon)!important;border-radius:7px!important}

/* Safari-style address field + toolbar buttons */
${t} .urlbar{padding:12px 16px 6px!important;gap:8px!important;background:none!important}
${t} .urlwrap{background:var(--apple-seg)!important;border:0!important;border-radius:10px!important;box-shadow:none!important;min-height:36px}
${t} .urlwrap:focus-within{background:var(--input)!important;box-shadow:0 0 0 4px var(--choice-soft),0 0 0 1px var(--accent) inset!important}
${t} #methodButton{background:transparent!important;border:0!important;border-right:.5px solid var(--apple-sep)!important;border-radius:0!important;box-shadow:none!important;font:700 12px var(--sans)!important}
${t} #url,${t} .url-hl{font-size:13px!important}
${t} #send{background:var(--accent)!important;color:#fff!important;border:0!important;border-radius:8px!important;height:32px!important;padding:0 18px!important;font:600 13px var(--sans)!important;box-shadow:none!important}
${t} #save,${t} #code,${t} #reqDocs,${t} #cancelSend{background:var(--apple-seg)!important;color:var(--fg)!important;border:0!important;border-radius:8px!important;height:32px!important;box-shadow:none!important;font:500 13px var(--sans)!important}
${t} #save svg,${t} #code svg,${t} #reqDocs svg,${t} #send svg{display:none}
${t} .resolved{padding:0 18px 6px!important;font-size:11.5px!important;color:var(--fg3)!important}
${t} .resolved .env-inline{background:none!important;border:0!important;box-shadow:none!important;color:var(--fg3)!important}

/* request/response section headers + tables \u2192 inset grouped list */
${t} .req-tabs-head,${t} .res-head{background:none!important;border-bottom:.5px solid var(--apple-sep)!important}
${t} .subtab .cnt{background:none!important;color:var(--fg3)!important;font:500 11px var(--sans)!important;padding:0 0 0 3px!important}
${t} #reqPanel>.side-head{padding:14px 2px 6px!important}
${t} table.kv{border-collapse:separate!important;border-spacing:0;border:0!important;border-radius:10px!important;overflow:hidden;background:var(--bg)!important;box-shadow:0 0 0 .5px var(--apple-sep),var(--apple-card-shadow)!important}
${t} table.kv :is(td,th){border-left:0!important;border-right:0!important;border-top:0!important;border-bottom:.5px solid var(--apple-sep)!important;background:transparent!important}
${t} table.kv tr:last-child td{border-bottom:0!important}
${t} table.kv thead :is(td,th){font:500 11px var(--sans)!important;color:var(--fg3)!important;background:var(--bg2)!important;text-transform:none!important;letter-spacing:0!important}
${t} table.kv td :is(input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),textarea){background:transparent!important;border:0!important;box-shadow:none!important;font-size:12.5px!important}
${t} table.kv td :is(input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),textarea):focus{background:color-mix(in srgb,var(--accent) 6%,transparent)!important;box-shadow:none!important}
${t} .splitter{background:transparent!important;border-top:.5px solid var(--apple-sep)!important;height:6px!important}
${t} .splitter::before,${t} .splitter::after{display:none!important}

/* segmented controls sit in a gray track, like UISegmentedControl / NSSegmentedControl */
${t} .req-tabs-head,${t} .res-head{padding:10px 16px 8px!important;align-items:center}
${t} :is(#reqTabs,#resTabs).subtabs{display:inline-flex!important;width:auto!important;max-width:100%;flex:0 1 auto!important;background:var(--apple-seg)!important;border-radius:9px!important;padding:2px!important;gap:0!important;margin:0!important;border:0!important}
${t} :is(#reqTabs,#resTabs) .subtab{padding:4px 12px!important;font:500 12.5px var(--sans)!important;border-radius:7px!important}
${t} .side-head button:not(.linkbtn),${t} .side-head .iconbtn{background:transparent!important;border:0!important;box-shadow:none!important;color:var(--apple-icon)!important;border-radius:6px!important}
${t} .side-head button:not(.linkbtn):hover{background:var(--hover)!important;color:var(--fg)!important}

/* response */
${t} .response-pro-actions .pro-action,${t} .mini{background:var(--apple-seg)!important;border:0!important;border-radius:7px!important;box-shadow:none!important;color:var(--fg)!important;font:500 12px var(--sans)!important}
${t} #resMenu{background:transparent!important;border:0!important;color:var(--apple-icon)!important}
${t} .waiting{color:var(--fg3)!important;font:400 13px var(--sans)!important}
${t} .waiting b,${t} kbd,${t} .aew-kbd-row b{background:var(--bg2)!important;border:.5px solid var(--apple-sep)!important;border-bottom-width:1.5px!important;border-radius:5px!important;
  box-shadow:none!important;color:var(--fg2)!important;font:500 11px var(--sans)!important;padding:2px 6px!important}

/* status bar */
/* Only the CLOSED bar is slimmed. The open console / monitor log is sized by the app (inline height set
   by the toggle and the drag handle) \u2014 a fixed !important height here kept it shut (bug in v3). */
${t} .footbar{background:var(--bg2)!important;border-top:.5px solid var(--apple-sep)!important;font:400 12px var(--sans)!important}
${t} .footbar:not(.open){height:30px!important}
${t} .footbar :is(button,.btn,.iconbtn){background:transparent!important;border:0!important;box-shadow:none!important;color:var(--fg2)!important}

@media (prefers-reduced-transparency:reduce){
  ${t} :is(.topbar,.left-rail,.sidebar,.side-body,.footbar,.tabstrip-row,.cselect-menu,.menu,.sugg){backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:var(--bg2)!important}
}
`;function n(){if(document.getElementById("aew-theme-apple"))return;const r=document.createElement("style");r.id="aew-theme-apple",r.textContent=i,(document.head||document.documentElement).appendChild(r)}document.head?n():document.addEventListener("DOMContentLoaded",n,{once:!0})})();
