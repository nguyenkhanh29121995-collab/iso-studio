/* V51 UI polish.
 *
 * Quick-win UI fixes that do not need a frontend rebuild. Everything here is a
 * thin, idempotent layer over the runtime's DOM and is meant to be folded into
 * workspace.css / workspaceRuntime.js the next time the frontend is rebuilt
 * (see docs/prompts/api/V51_UI_POLISH.md). It never replaces React-owned nodes: icons are
 * swapped with CSS masks, labels are added as attributes, and new UI is only
 * appended into runtime-rendered (jQuery) containers.
 */
(function () {
  'use strict';
  if (window.__AEW_UI_POLISH__) return;
  window.__AEW_UI_POLISH__ = true;

  const $q = (s, r) => (r || document).querySelector(s);
  const $all = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const aew = () => window.__AEW || null;
  const tab = () => { try { return aew() && aew().T(); } catch (_) { return null; } };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { } },
    del(k) { try { localStorage.removeItem(k); } catch (_) { } }
  };
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');
  const MOD = isMac ? '⌘' : 'Ctrl';

  /* ------------------------------------------------------------------ CSS */
  // A sliders icon for "Edit environment variables", so it no longer looks
  // identical to the neighbouring Proxy-settings gear.
  const SLIDERS = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6'/%3E%3C/svg%3E\")";
  const css = `
  :root{--aew-radius:8px;--aew-fs-min:11px}
  /* The runtime hides the request UI for Flow / special tabs with
     .special-hidden{display:none!important}. Helper rules that force a display
     value with !important (.pane-res.aew-split{display:grid}, .resolved{display:flex})
     beat it on specificity or order, so the response pane and the resolved URL
     stayed on top of the flow canvas. Triple class = (0,3,0): always wins. */
  .special-hidden.special-hidden.special-hidden{display:none!important}
  .flow-toolbar-inner button{white-space:nowrap}
  /* 1. Resolved URL: the variable value is what people check, so it must not be
     the part that gets cut. The input sizes to its value; the path ellipsizes. */
  .resolved:not(.special-hidden){display:flex!important;align-items:center;gap:0;min-width:0;overflow:hidden;white-space:nowrap}
  .resolved>input.env-inline{flex:0 1 auto!important;min-width:0;max-width:min(70%,640px);margin:0 0 0 4px!important;text-overflow:ellipsis}
  .resolved>.aew-res-path{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  /* 2. Environment editor gets its own icon (Proxy settings keeps the gear). */
  #envEdit>svg{display:none!important}
  #envEdit::before{content:"";width:17px;height:17px;background:currentColor;-webkit-mask:${SLIDERS} center/contain no-repeat;mask:${SLIDERS} center/contain no-repeat}
  #envEdit{display:inline-flex;align-items:center;justify-content:center}
  /* 3. Minimum readable text size (8–10px labels measured across the app). */
  .logo small,.topbar small,.env-caption,.drawer-kicker,.lockpill,.command-hint kbd,.code-heading>p,.rtab>.meth,.node>.meth{font-size:var(--aew-fs-min)!important;letter-spacing:.04em}
  .urlbar:before{content:none!important}
  /* 4. Hit targets of at least 24px. */
  .kill,.rowkill,.rtab>.close{min-width:24px!important;min-height:24px!important;display:inline-flex!important;align-items:center;justify-content:center}
  .linkbtn{min-height:24px;padding-block:2px!important;border-radius:6px}
  .linkbtn:focus-visible,.kill:focus-visible,.rowkill:focus-visible,.rtab>.close:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
  /* 5. Right rail: can be hidden completely; an edge tab brings it back. */
  body.aew-rail-hidden .right-sidebar{display:none!important}
  #aewRailShow{display:none;position:fixed;right:0;top:50%;z-index:40;width:14px;height:56px;transform:translateY(-50%);border:1px solid var(--line);border-right:0;border-radius:8px 0 0 8px;background:var(--bg2);color:var(--fg3);cursor:pointer;padding:0;font-size:11px}
  #aewRailShow:hover{color:var(--accent);width:18px}
  body.aew-rail-hidden #aewRailShow{display:block}
  #aewRailHide{margin-top:4px;opacity:.65}
  #aewRailHide:hover{opacity:1}
  /* 6. Empty response state: last run + shortcuts instead of a blank pane. */
  #resPanel>.waiting.aew-has-extra{align-content:center}
  .aew-empty-extra{margin-top:14px;display:grid;gap:10px;justify-items:center;color:var(--fg3);font-size:12px}
  .aew-last-run{display:flex;gap:10px;align-items:center;padding:6px 12px;border:1px solid var(--line);border-radius:var(--aew-radius);background:color-mix(in srgb,var(--bg2) 60%,transparent)}
  .aew-last-run b{font-weight:600}
  .aew-kbd-row{display:flex;flex-wrap:wrap;gap:6px 14px;justify-content:center;max-width:520px}
  .aew-kbd-row kbd,.aew-help kbd{font:600 11px var(--mono);padding:1px 6px;border:1px solid var(--line2,var(--line));border-bottom-width:2px;border-radius:5px;background:var(--bg2);color:var(--fg2)}
  /* 7. "No body" quick picks. */
  .aew-body-quick{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:4px 2px 0}
  .aew-body-quick .btn{height:28px;padding:0 10px;font-size:12px}
  /* 9. Consistency: one shape language for primary actions and buttons. */
  #send{clip-path:none!important;border-radius:var(--aew-radius)!important}
  .btn,.iconbtn,button.mini{border-radius:var(--aew-radius)}
  /* 10. Responsive steps (≥1400 full, 1100–1400 compact, <1100 minimal). */
  @media (max-width:1400px){.logo small,.topbar span>small{display:none!important}}
  @media (max-width:1250px){.command-hint>span{display:none!important}.env-caption{display:none!important}}
  @media (max-width:1100px){body:not(.aew-rail-pinned) .right-sidebar:not(.open){display:none!important}
    body:not(.aew-rail-pinned) #aewRailShow{display:block}}
  /* 11. Light themes: accent/variable text that fell below 4.5:1 on white. */
  html[data-theme="light"],html[data-theme="paper"],html[data-theme="ghlight"],html[data-theme="solarized-light"]{--aew-accent-text:#b4400f;--aew-ok-text:#0f7a3a}
  html[data-theme="light"] .linkbtn,html[data-theme="paper"] .linkbtn,html[data-theme="ghlight"] .linkbtn,html[data-theme="solarized-light"] .linkbtn{color:var(--aew-accent-text)!important}
  html[data-theme="light"] .lockpill.ok,html[data-theme="paper"] .lockpill.ok,html[data-theme="ghlight"] .lockpill.ok,html[data-theme="solarized-light"] .lockpill.ok{color:var(--aew-ok-text)!important;border-color:color-mix(in srgb,var(--aew-ok-text) 45%,transparent)!important}
  /* 12. Shortcut help. */
  .aew-help{position:fixed;inset:0;z-index:100001;display:grid;place-items:center;background:rgba(0,0,0,.5)}
  .aew-help>div{width:min(560px,92vw);max-height:80vh;overflow:auto;background:var(--bg2);color:var(--fg);border:1px solid var(--line);border-radius:12px;padding:16px 18px;box-shadow:0 20px 60px #0008}
  .aew-help h3{margin:0 0 10px;font-size:15px}
  .aew-help table{width:100%;border-collapse:collapse;font-size:13px}
  .aew-help td{padding:6px 4px;border-top:1px solid var(--line)}
  .aew-help td:last-child{text-align:right;white-space:nowrap}

  /* ===== V51.2 group 2: semantic colours =====
     accent (orange) = actions/brand · variable (teal) = {{vars}} · warn (amber) = unsaved
     ok (green) = active/success · err (red) = errors/unresolved. Before, orange meant all five. */
  :root{--aew-c-var:#2dd4bf}
  html[data-theme="light"],html[data-theme="paper"],html[data-theme="ghlight"],html[data-theme="solarized-light"]{--aew-c-var:#0f766e}
  html[data-theme]{--var-ok:var(--aew-c-var)!important}
  .rtab .dirty{background:var(--warn)!important;box-shadow:0 0 0 2px color-mix(in srgb,var(--warn) 25%,transparent)}
  .env-dot{border-radius:50%}
  .env-dot.on,.env-live-dot{background:var(--ok)!important;border-color:var(--ok)!important;box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 22%,transparent)!important}
  .env-node.active{background:color-mix(in srgb,var(--ok) 9%,transparent)!important;box-shadow:inset 2px 0 0 var(--ok)}
  /* ===== group 1: response header / toolbar ===== */
  /* status pill sits on the right, just before the response tools */
  .res-head>#resStat{order:1;margin-left:auto;margin-right:4px}
  .res-head{flex-wrap:nowrap!important;min-width:0}
  .res-head.aew-res-wrap{flex-wrap:wrap!important;row-gap:0!important}
  .res-head.aew-res-wrap>#resTabs{order:5;flex:1 0 100%!important;overflow:visible}
  .res-head>#resTabs{order:0;flex:0 1 auto!important;min-width:0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;flex-wrap:nowrap!important}
  .res-head>#resTabs::-webkit-scrollbar{display:none}
  .res-head>#resTabs>.subtab{flex:none}
  .res-head>#resStat,.res-head>.response-pro-actions,.res-head>#resMenu{flex:none}
  @media (max-width:1250px){#resStat>span:nth-child(3){display:none}}
  .res-head>.response-pro-actions{order:2;margin-left:8px}
  .res-head>#resMenu{order:3}
  #resStat .pill{font-size:13px!important;font-weight:700!important;padding:3px 10px!important;border-radius:999px!important;background:color-mix(in srgb,currentColor 14%,transparent)!important;border:1px solid color-mix(in srgb,currentColor 35%,transparent)!important;white-space:nowrap}
  #resPanel>.res-toolbar{padding:5px 12px!important;gap:6px!important;min-height:0!important;align-items:center}
  #resPanel>.res-toolbar .cselect{padding:0 6px!important;height:28px;display:inline-flex;align-items:center}
  #resPanel>.res-toolbar .srch{height:28px}
  #resPanel>.res-toolbar .viewsel button{padding:3px 9px}
  .aew-in-more{display:none!important}
  .aew-more{position:relative}
  .aew-more-menu{position:absolute;right:0;top:calc(100% + 4px);z-index:50;min-width:170px;display:none;flex-direction:column;padding:4px;border:1px solid var(--line);border-radius:var(--aew-radius);background:var(--bg2);box-shadow:0 12px 32px #0006}
  .aew-more.open .aew-more-menu{display:flex}
  .aew-more-menu button{all:unset;cursor:pointer;padding:7px 10px;border-radius:6px;font-size:12.5px;color:var(--fg)}
  .aew-more-menu button:hover,.aew-more-menu button:focus-visible{background:var(--hover,color-mix(in srgb,var(--fg) 8%,transparent))}
  .aew-res-hint{display:flex;gap:10px;align-items:flex-start;margin:6px 12px 2px;padding:8px 10px;border:1px solid color-mix(in srgb,var(--aew-hint-c) 40%,transparent);border-left:3px solid var(--aew-hint-c);border-radius:var(--aew-radius);background:color-mix(in srgb,var(--aew-hint-c) 8%,transparent);font-size:12.5px;line-height:1.45}
  .aew-res-hint b{color:var(--aew-hint-c)}
  .aew-res-hint .aew-hint-text{flex:1;min-width:0}
  .aew-res-hint .aew-hint-acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
  .aew-res-hint .btn{height:26px!important;min-height:0!important;padding:0 9px!important;font-size:12px!important}
  .aew-res-hint .aew-hint-x{all:unset;cursor:pointer;color:var(--fg3);padding:0 4px;font-size:15px;line-height:1}
  /* ===== group 3: instant tooltips ===== */
  #aewTip{position:fixed;z-index:100002;pointer-events:none;padding:5px 9px;border-radius:6px;background:var(--bg3,#222);color:var(--fg);border:1px solid var(--line2,var(--line));box-shadow:0 8px 24px #0006;font-size:12px;white-space:nowrap;opacity:0;transform:translateY(2px);transition:opacity .08s,transform .08s}
  #aewTip.show{opacity:1;transform:none}
  #aewTip kbd{font:600 10.5px var(--mono);margin-left:6px;padding:0 4px;border:1px solid var(--line2,var(--line));border-radius:4px;color:var(--fg3)}
  /* ===== group 7: one notification stack ===== */
  body.aew-notify-on #toast{display:none!important}
  #aewToasts{position:fixed;right:62px;bottom:48px;z-index:100000;display:flex;flex-direction:column;gap:8px;align-items:flex-end;pointer-events:none;max-width:min(440px,calc(100vw - 32px))}
  body.aew-rail-hidden #aewToasts{right:16px}
  @media (max-width:1100px){body:not(.aew-rail-pinned) #aewToasts{right:16px}}
  .aew-toast{pointer-events:auto;display:flex;gap:10px;align-items:flex-start;width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid var(--line);border-left:3px solid var(--aew-t-c,var(--ok));background:color-mix(in srgb,var(--bg3,var(--bg2)) 96%,transparent);color:var(--fg);box-shadow:0 14px 40px #0007;font-size:13px;line-height:1.45;animation:aewToastIn .16s ease-out}
  .aew-toast .aew-t-ico{flex:none;width:18px;height:18px;border-radius:50%;display:grid;place-items:center;font:700 11px/1 var(--sans);color:var(--bg);background:var(--aew-t-c,var(--ok));margin-top:1px}
  .aew-toast .aew-t-msg{flex:1;min-width:0;overflow-wrap:anywhere}
  .aew-toast .aew-t-count{margin-left:6px;padding:0 6px;border-radius:999px;background:color-mix(in srgb,var(--fg) 12%,transparent);font-size:11px}
  .aew-toast .aew-t-acts{display:flex;gap:6px;margin-top:6px}
  .aew-toast .aew-t-acts .btn{height:26px!important;min-height:0!important;padding:0 10px!important;font-size:12px!important}
  .aew-toast .aew-t-x{all:unset;cursor:pointer;color:var(--fg3);font-size:16px;line-height:1;padding:0 2px}
  .aew-toast .aew-t-x:hover{color:var(--fg)}
  .aew-toast.leaving{opacity:0;transform:translateX(12px);transition:opacity .15s,transform .15s}
  @keyframes aewToastIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
  @media (prefers-reduced-motion:reduce){.aew-toast{animation:none}#aewTip{transition:none}}

  /* ===== V52.5: icon buttons instead of "Import" / "+ New" text, and a real download icon ===== */
  :root .side-head :is(.linkbtn[data-aew-ico],#importCol,#flowSidebarImport,#newCol,#envSidebarAdd,#flowSidebarAdd,#knowledgeSidebarAdd){font-size:0!important;width:28px;height:28px;min-width:28px;padding:0!important;margin-left:6px!important;display:inline-flex!important;align-items:center;justify-content:center;vertical-align:middle;
    border-radius:8px!important;border:1px solid var(--line);color:var(--fg2)!important;background:transparent;text-decoration:none!important;transition:none}
  :root .side-head :is(.linkbtn[data-aew-ico],#importCol,#flowSidebarImport,#newCol,#envSidebarAdd,#flowSidebarAdd,#knowledgeSidebarAdd)::before{content:"";width:16px;height:16px;background:currentColor;-webkit-mask:var(--aew-ico) center/contain no-repeat;mask:var(--aew-ico) center/contain no-repeat}
  :root .side-head :is(.linkbtn[data-aew-ico],#importCol,#flowSidebarImport,#newCol,#envSidebarAdd,#flowSidebarAdd,#knowledgeSidebarAdd):hover{color:var(--accent)!important;border-color:color-mix(in srgb,var(--accent) 55%,transparent);background:color-mix(in srgb,var(--accent) 10%,transparent)}
  :is(.linkbtn[data-aew-ico="import"],#importCol,#flowSidebarImport){--aew-ico:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 3v12'/%3E%3Cpath d='m8 11 4 4 4-4'/%3E%3Cpath d='M8 5H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-4'/%3E%3C/svg%3E")}
  :is(.linkbtn[data-aew-ico="folder-plus"],#newCol){--aew-ico:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 10v6'/%3E%3Cpath d='M9 13h6'/%3E%3Cpath d='M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z'/%3E%3C/svg%3E")}
  :is(.linkbtn[data-aew-ico="plus"],#envSidebarAdd,#flowSidebarAdd,#knowledgeSidebarAdd){--aew-ico:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect width='18' height='18' x='3' y='3' rx='3'/%3E%3Cpath d='M8 12h8'/%3E%3Cpath d='M12 8v8'/%3E%3C/svg%3E")}
  :root #resMenu{font-size:0!important;display:inline-flex!important;align-items:center;justify-content:center}
  :root #resMenu::before{content:"";width:18px;height:18px;background:currentColor;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 3v11'/%3E%3Cpath d='m7 9.5 5 5 5-5'/%3E%3Cpath d='M4 15.5V18a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-2.5'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 3v11'/%3E%3Cpath d='m7 9.5 5 5 5-5'/%3E%3Cpath d='M4 15.5V18a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-2.5'/%3E%3C/svg%3E") center/contain no-repeat}

  /* ===== V65: response body scrolls inside its code box =====
     Pretty / Raw (.code) and Preview (pre.out) grew to their full height and #resPanel scrolled
     instead, so the scrollbar sat at the panel edge, outside the code box, and the toolbar scrolled away.
     Tree and Table already work this way (.panel-flex); these views now do too. */
  #resPanel.aew-scrollbox:not(.panel-flex){display:flex!important;flex-direction:column!important;overflow:hidden!important;min-height:0}
  #resPanel.aew-scrollbox:not(.panel-flex) > *{flex:none}
  #resPanel:not(.panel-flex) > :is(.code, pre.out){flex:1 1 auto!important;min-height:0!important;max-height:none!important;overflow:auto!important;overscroll-behavior:contain}
  #resPanel:not(.panel-flex) > iframe{flex:1 1 auto!important;min-height:0!important}
  #resPanel > :is(.code, pre.out)::-webkit-scrollbar{width:10px;height:10px}
  #resPanel > :is(.code, pre.out)::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--fg3) 45%,transparent);border-radius:10px;border:3px solid transparent;background-clip:content-box}
  #resPanel > :is(.code, pre.out)::-webkit-scrollbar-thumb:hover{background-color:color-mix(in srgb,var(--fg2) 60%,transparent)}
  #resPanel > :is(.code, pre.out)::-webkit-scrollbar-track{background:transparent}
  #resPanel > :is(.code, pre.out)::-webkit-scrollbar-corner{background:transparent}

  /* ===== V66: the response body always scrolls inside ONE code-wrap box — the panel never scrolls =====
     V65 covered Pretty / Raw / Preview, but (a) Tree had no box of its own, so its scrollbar sat on the
     panel edge, and (b) in a short response pane the toolbar + the multi-line error hint left the box
     almost no height, so #resPanel overflowed and showed its own scrollbar again. */
  #resPanel:is(.panel-flex,.aew-scrollbox,:has(> .code, > pre.out, > .res-tree, > iframe)){display:flex!important;flex-direction:column!important;overflow:hidden!important;min-height:0}
  #resPanel:is(.panel-flex,.aew-scrollbox,:has(> .code, > pre.out, > .res-tree, > iframe)) > *{flex:none!important}
  #resPanel > :is(.code, pre.out, .res-tree, .data-wrap, iframe){flex:1 1 0!important;min-height:0!important;max-height:none!important}
  #resPanel > :is(.code, pre.out, .res-tree){overflow:auto!important;overscroll-behavior:contain}
  #resPanel > .res-tree{background:var(--input);border:1px solid var(--line);border-radius:var(--r,8px)}
  #resPanel > .res-tree::-webkit-scrollbar{width:10px;height:10px}
  #resPanel > .res-tree::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--fg3) 45%,transparent);border-radius:10px;border:3px solid transparent;background-clip:content-box}
  #resPanel > .res-tree::-webkit-scrollbar-track,#resPanel > .res-tree::-webkit-scrollbar-corner{background:transparent}
  /* the error hint is one compact line (full text in its tooltip) so it never steals the box's height */
  .aew-res-hint{align-items:center!important;padding:5px 8px 5px 10px!important;margin:2px 0 8px!important}
  .aew-res-hint .aew-hint-text{display:flex;align-items:center;gap:10px;min-width:0}
  .aew-res-hint .aew-hint-msg{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .aew-res-hint .aew-hint-acts{margin-top:0!important;flex:none;flex-wrap:nowrap!important}

  /* ===== V68: big responses — off-screen lines skip style/layout/paint =====
     The runtime re-inserts the (cached) code node whenever the response area re-renders, which re-styled
     every line of a large body on each re-render. Lines outside the viewport are now skipped by the
     browser until they scroll into view (sizes are remembered, so the scrollbar stays stable). */
  #resPanel > .code > .cl{content-visibility:auto;contain-intrinsic-size:auto 20px}
  /* ===== V68: drag shield (see BODY_STATE_MAP) ===== */
  #aewResizeShield{position:fixed;inset:0;z-index:2147483646;display:none;background:transparent}
  body:is(.col-resizing,.row-resizing,.engineering-resizing) > #aewResizeShield{display:block}
  /* ===== V67: "+N chars" on a truncated response line is a button that reveals the whole line ===== */
  .code .cl.aew-expanded-line{background:color-mix(in srgb,var(--accent) 10%,transparent)}
  .code .cl .tx > .more:is(.more-chars,[data-aew-chars]){cursor:pointer;user-select:none;transition:background-color .12s,color .12s,border-color .12s}
  .code .cl .tx > .more:is(.more-chars,[data-aew-chars]):is(:hover,:focus-visible){color:var(--accent)!important;border-color:color-mix(in srgb,var(--accent) 60%,transparent)!important;background:color-mix(in srgb,var(--accent) 12%,transparent)!important;outline:none}

  /* ===== V68: long responses — rows outside the visible part of the code box skip layout and paint =====
     A 2,000-line response is ~13,000 elements; resizing the pane, toggling Wrap or any style change used
     to lay all of them out. With content-visibility only the rows on screen are rendered; the rest keep
     their last measured height, so the scrollbar stays accurate. */
  #resPanel .code > .cl{content-visibility:auto;contain-intrinsic-size:auto 20px}

  /* ===================== V69/V71 — P0: the response body can no longer disappear =====================
     V71: stored responses keep their original look (always listed, the runtime's own styling) and the
     response pane can again be dragged all the way down / collapsed like before — only the body box keeps a
     usable minimum *while the pane has room for it*. */
  #resPanel#resPanel > :is(.code, pre.out, .res-tree, .data-wrap){min-height:120px!important}   /* beats the older (1,2,0) min-height:0 */
  /* when the pane gets short, the stored-responses list (same look) yields first and scrolls; if you keep
     dragging, the pane itself still goes all the way down — its content is simply clipped */
  /* same look; in a short pane the list gives the body box room first (header row always visible) */
  #savedResPanel{max-height:max(32px,min(160px,calc(100% - 226px)))!important;min-height:32px!important;overflow:auto!important}
  .pane-res{min-height:0!important}
  #resPanel{min-height:0!important;flex-shrink:1!important}
  /* the panel never scrolls — not even programmatically (focus / scrollIntoView) when a short pane clips the box */
  #resPanel#resPanel:is(.panel-flex,.aew-scrollbox,:has(> .code, > pre.out, > .res-tree, > iframe)){overflow:clip!important}
  /* ===================== V69 — P0: truncated sidebar names ===================== */
  .side-head{min-width:0}
  .side-head > span:first-child{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .side-head > :not(span:first-child){flex:none}

  /* ===================== V69 — P2: tabs, header, resolved line ===================== */
  .tabstrip > .rtab .tname{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .tabstrip.aew-fade-l{-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 28px);mask-image:linear-gradient(90deg,transparent 0,#000 28px)}
  .tabstrip.aew-fade-r{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 28px),transparent)}
  .tabstrip.aew-fade-l.aew-fade-r{-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 28px,#000 calc(100% - 28px),transparent);mask-image:linear-gradient(90deg,transparent 0,#000 28px,#000 calc(100% - 28px),transparent)}
  /* resolved-URL line only when the URL contains variables (flag set by fixResolved; no :has) */
  #resolved.aew-no-vars{display:none!important}
  @media (max-width:1500px){
    .studio-identity small{display:none!important}
    #offlineWrap > span{display:none!important}
    #offlineWrap{gap:6px!important;padding-inline:8px!important}
  }
  @media (max-width:1320px){
    #modeBadge{font-size:0!important;width:22px;height:22px;padding:0!important;display:inline-flex!important;align-items:center;justify-content:center}
    #modeBadge::before{margin:0!important}
    .studio-identity > span:last-child{display:none!important}
  }
  `;
  function ensureStyle() {
    if ($q('#aew-ui-polish')) return;
    const st = document.createElement('style'); st.id = 'aew-ui-polish'; st.textContent = css;
    document.head.appendChild(st);
  }

  /* ------------------------------------------------ 1. resolved URL line */
  let measureCtx = null;
  function sizeInline(inp) {
    const cs = getComputedStyle(inp);
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
    measureCtx.font = cs.font || (cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily);
    const text = String(inp.value || inp.placeholder || '');
    const extra = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((n, k) => n + (parseFloat(cs[k]) || 0), 0);
    // V12: size in `ch` — the resolved line is monospace, and unlike a canvas measurement taken before the
    // web font has loaded (which left a wide gap between the variable and the path), `ch` follows the font
    // the browser actually renders with. No 48px floor: a short value must not push the path away.
    const chars = Math.max(1, Array.from(text).length);
    const px = 'calc(' + chars + 'ch + ' + Math.ceil(extra + 1) + 'px)';
    if (inp.style.getPropertyValue('width') !== px) inp.style.setProperty('width', px, 'important');
  }
  function fixResolved() {
    const r = $q('#resolved'); if (!r) return;
    const inp = $q('input.env-inline', r);
    if (inp) {
      // Fit the chip exactly to its text. The old `size` attribute used the
      // font's *average* character width, which overestimates for these URLs
      // and left an empty gap at the end of the chip.
      sizeInline(inp);
      if (!inp.dataset.aewSized) { inp.dataset.aewSized = '1'; inp.addEventListener('input', () => sizeInline(inp)); }
    }
    // Wrap the trailing path text so it can ellipsize on its own.
    for (const n of Array.from(r.childNodes)) {
      if (n.nodeType === 3 && n.textContent.trim() && n.textContent.trim() !== '→' && n.previousSibling && n.previousSibling.nodeType === 1) {
        const s = document.createElement('span'); s.className = 'aew-res-path'; s.textContent = n.textContent;
        r.replaceChild(s, n);
      }
    }
    const full = (r.textContent || '').replace(/^\s*→\s*/, '').trim();
    const value = inp ? String(inp.value || '') : '';
    const path = $q('.aew-res-path', r);
    const url = inp ? value + (path ? path.textContent : '') : full;
    if (url && r.title !== url) r.title = url;
  }

  /* ---------------------------------------- 4/5. labels, a11y, rail toggle */
  function labelButtons() {
    // class-name collections are live and fast; whole-document :not([attr]) queries ran on every refresh
    const byCls = c => Array.from(document.getElementsByClassName(c));
    for (const rail of byCls('right-rail')) for (const b of rail.getElementsByTagName('button')) if (b.title && !b.hasAttribute('aria-label')) b.setAttribute('aria-label', b.title);
    for (const b of byCls('cselect-btn')) {
      if (b.hasAttribute('aria-label')) continue;
      const wrap = b.closest('.cselect');
      const sel = wrap && wrap.querySelector('select');
      const name = sel && (sel.getAttribute('aria-label') || sel.title || sel.name || sel.id);
      b.setAttribute('aria-label', name ? 'Choose ' + String(name).replace(/[-_]/g, ' ') : 'Choose an option');
    }
    for (const b of byCls('close')) if (!b.hasAttribute('aria-label') && b.parentElement && b.parentElement.classList.contains('rtab')) b.setAttribute('aria-label', 'Close tab');
    for (const b of byCls('rowkill')) if (!b.hasAttribute('aria-label')) b.setAttribute('aria-label', 'Remove row');
  }
  function railInit() {
    if (store.get('aew:right-rail-hidden') === '1') document.body.classList.add('aew-rail-hidden');
    if (!$q('#aewRailShow')) {
      const show = document.createElement('button');
      show.id = 'aewRailShow'; show.type = 'button'; show.textContent = '‹';
      show.title = 'Show the right tool rail (Alt+Shift+R)'; show.setAttribute('aria-label', 'Show right tool rail');
      show.addEventListener('click', () => setRail(true));
      document.body.appendChild(show);
    }
  }
  function ensureRailHideButton() {
    const rail = $q('.right-rail'); if (!rail || $q('#aewRailHide', rail)) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'aewRailHide'; b.title = 'Hide this rail (Alt+Shift+R)'; b.setAttribute('aria-label', 'Hide right tool rail');
    b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m13 17 5-5-5-5"/><path d="m6 17 5-5-5-5"/></svg>';
    b.addEventListener('click', () => setRail(false));
    rail.appendChild(b);
  }
  function setRail(visible) {
    document.body.classList.toggle('aew-rail-hidden', !visible);
    // On narrow windows the rail is hidden by default; showing it explicitly pins it.
    document.body.classList.toggle('aew-rail-pinned', !!visible && window.innerWidth <= 1100);
    if (visible) store.del('aew:right-rail-hidden'); else store.set('aew:right-rail-hidden', '1');
  }

  /* ------------------------------------------------ 6. empty response */
  function historyKey(t) { return 'aew:response-history:' + (t.savedId || (t.req && t.req.url) || t.id); }
  function ago(iso) {
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (!isFinite(s)) return '';
    if (s < 60) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago';
  }
  function enhanceEmptyResponse() {
    const panel = $q('#resPanel'); if (!panel) return;
    const waiting = $q(':scope > .waiting', panel);
    if (!waiting || $q('.aew-empty-extra', waiting) || !/Send the request/.test(waiting.textContent)) return;
    const t = tab(); if (!t || t.kind) return;
    let last = null;
    try { const arr = JSON.parse(store.get(historyKey(t)) || '[]'); if (Array.isArray(arr) && arr.length) last = arr[0]; } catch (_) { }
    const box = document.createElement('div'); box.className = 'aew-empty-extra';
    let html = '';
    if (last && last.status !== undefined) {
      const col = !last.status ? 'var(--err)' : last.status < 300 ? 'var(--ok)' : last.status < 400 ? 'var(--warn)' : 'var(--err)';
      html += '<div class="aew-last-run" title="From this request\'s response history (Diff uses the same history)">Last run <b style="color:' + col + '">' + esc(last.status || 'Error') + ' ' + esc(last.statusText || '') + '</b><span>' + esc(last.time || 0) + ' ms</span><span>' + esc(ago(last.at)) + '</span></div>';
    }
    html += '<div class="aew-kbd-row"><span><kbd>' + MOD + '</kbd> <kbd>Enter</kbd> send</span><span><kbd>' + MOD + '</kbd> <kbd>S</kbd> save</span><span><kbd>' + MOD + '</kbd> <kbd>L</kbd> URL</span><span><kbd>Alt</kbd> <kbd>1</kbd>–<kbd>8</kbd> request tabs</span><span><kbd>' + MOD + '</kbd> <kbd>/</kbd> all shortcuts</span></div>';
    box.innerHTML = html;
    // The runtime's own one-line shortcut hint is now part of the list above.
    const hint = Array.from(waiting.children).find(c => /Shortcut:/.test(c.textContent));
    if (hint) hint.style.display = 'none';
    waiting.appendChild(box);
    waiting.classList.add('aew-has-extra');
  }

  /* ------------------------------------------------ 7. body = none */
  function enhanceBodyNone() {
    const p = $q('#reqPanel'); if (!p) return;
    const none = $q('input[name="bmode"][value="none"]:checked', p);
    if (!none || $q('.aew-body-quick', p)) return;
    const hint = Array.from(p.children).find(c => c.classList.contains('hint') && /doesn't have a body/.test(c.textContent));
    if (!hint) return;
    const q = document.createElement('div'); q.className = 'aew-body-quick';
    q.innerHTML = '<span class="hint" style="padding:0">Add a body:</span><button type="button" class="btn" data-aew-body="raw">Raw (JSON, XML, text)</button><button type="button" class="btn" data-aew-body="form">form-data</button><button type="button" class="btn" data-aew-body="urlenc">x-www-form-urlencoded</button>';
    q.addEventListener('click', e => {
      const b = e.target.closest('[data-aew-body]'); if (!b) return;
      const r = $q('input[name="bmode"][value="' + b.dataset.aewBody + '"]', p); if (r) r.click();
    });
    hint.after(q);
  }

  /* ------------------------------------------------ 8. key/value columns */
  // The runtime's default split was Key 18% · Value 52% · Description 30%.
  // Only the untouched default is rebalanced; a width the user dragged stays.
  function rebalanceKvColumns() {
    for (const table of Array.from(document.getElementsByClassName('kv'))) {
      if (table.tagName !== 'TABLE') continue;
      const cols = $all('col', table).filter(c => /%$/.test(c.style.width || ''));
      if (cols.length !== 3) continue;
      const w = cols.map(c => c.style.width).join(',');
      if (w === '18%,52%,30%') { cols[0].style.width = '28%'; cols[1].style.width = '47%'; cols[2].style.width = '25%'; }
    }
  }

  /* ------------------------------------------------ 12. undo close */
  // V113: since V103 the × asks Save / Don't save / Cancel first, so Undo is offered when the runtime reports
  // that the edits were really dropped ("Don't save") — not on the click, before anyone has chosen.
  document.addEventListener('aew:tab-discarded', e => {
    const d = e.detail || {}; if (!d.copy) return;
    setTimeout(() => showUndo(d.copy, d.idx, d.wasLast), 0);
  });
  function onCloseClick(e) {
    if (window.AEWDialog) return;            // the runtime asks first and announces a discard (above)
    const btn = e.target.closest && e.target.closest('.rtab [data-close]'); if (!btn) return;
    const a = aew(); if (!a || !a.state || typeof a.renderAll !== 'function') return;
    const id = btn.getAttribute('data-close');
    const idx = a.state.tabs.findIndex(t => t.id === id);
    const t = a.state.tabs[idx];
    if (!t || !t.dirty || t.kind) return; // clean tabs close exactly as before
    let copy;
    try { copy = JSON.parse(JSON.stringify(Object.assign({}, t, { res: t.res || null }))); } catch (_) { return; }
    // Let the runtime close the tab as usual (no new confirmation step); offer Undo.
    const wasLast = a.state.tabs.length === 1;
    setTimeout(() => showUndo(copy, idx, wasLast), 0);
  }
  function showUndo(copy, idx, wasLast) {
    notify('', {
      level: 'warn', timeout: 8000, key: 'undo|' + copy.id,
      html: 'Closed <b>' + esc(copy.req && copy.req.name || 'tab') + '</b> with unsaved changes.',
      actions: [{ label: 'Undo', primary: true, run: () => restoreTab(copy, idx, wasLast) }]
    });
  }
  function restoreTab(copy, idx, wasLast) {
    const a = aew(); if (!a) return;
    const tabs = a.state.tabs;
    if (tabs.some(t => t.id === copy.id)) { a.state.active = copy.id; a.renderAll(); return; }
    // closeTab() adds a blank tab only when the LAST tab closes; drop that one again.
    if (wasLast && tabs.length === 1 && !tabs[0].dirty && !tabs[0].savedId && !(tabs[0].req && tabs[0].req.url)) tabs.splice(0, 1);
    tabs.splice(Math.min(idx, tabs.length), 0, copy);
    a.state.active = copy.id;
    a.renderAll();
    if (typeof a.saveNow === 'function') a.saveNow();
  }

  /* ------------------------------------------------ keyboard shortcuts */
  const SHORTCUTS = [
    [MOD + ' Enter', 'Send the request'], [MOD + ' S', 'Save the request'], [MOD + ' L', 'Focus the URL'],
    [MOD + ' K', 'Quick actions'], [MOD + ' P', 'Global search'],
    ['Alt 1 … 8', 'Go to request tab 1 … 8 (Alt 9: the last tab)'],
    ['Alt Shift 1 … 8', 'Params · Authorization · Headers · Body · Scripts · Schema · Settings · Knowledge'],
    [MOD + ' Alt ← / →', 'Previous / next request tab'], [MOD + ' W', 'Close tab (asks if unsaved)'], [MOD + ' Alt W', 'Close tab immediately'],
    ['Alt Shift R', 'Show / hide the right tool rail'], [MOD + ' /', 'This list'], ['Esc', 'Cancel a running send / close dialogs']
  ];
  function showHelp() {
    let el = $q('.aew-help'); if (el) { el.remove(); return; }
    el = document.createElement('div'); el.className = 'aew-help'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Keyboard shortcuts');
    el.innerHTML = '<div><h3>Keyboard shortcuts</h3><table>' + SHORTCUTS.map(([k, d]) => '<tr><td>' + esc(d) + '</td><td>' + k.split(' ').map(x => x === '/' || x === '…' ? esc(x) : '<kbd>' + esc(x) + '</kbd>').join(' ') + '</td></tr>').join('') + '</table></div>';
    el.addEventListener('click', e => { if (e.target === el) el.remove(); });
    document.body.appendChild(el);
  }
  function inOverlay() { return !!$q('#modal.open, .cmdk, .aew-help, #aewProModal, .engineering-overlay'); }
  function onKey(e) {
    const mod = e.ctrlKey || e.metaKey;
    const k = (e.key || '').toLowerCase();
    if (e.key === 'Escape' && $q('.aew-help')) { e.preventDefault(); $q('.aew-help').remove(); return; }
    if (mod && !e.altKey && (e.key === '/' || e.code === 'Slash')) { e.preventDefault(); showHelp(); return; }
    if (e.altKey && e.shiftKey && !mod && e.code === 'KeyR') { e.preventDefault(); setRail(document.body.classList.contains('aew-rail-hidden') || (window.innerWidth <= 1100 && !document.body.classList.contains('aew-rail-pinned'))); return; }
    if (inOverlay()) return;
    // V92: Alt+1…8 switch between the open request tabs (Alt+9: the last one), like a browser's tab keys;
    // the sections of a request (Params, Authorization, Headers…) moved to Alt+Shift+1…8
    if (e.altKey && !mod && !e.shiftKey && /^Digit[1-9]$/.test(e.code) && !(isMac && e.target && e.target.closest && e.target.closest('input,textarea,[contenteditable]'))) {
      const tabs = $all('#tabstrip .rtab[data-tab]'), n = Number(e.code.slice(5));
      const b = n === 9 ? tabs[tabs.length - 1] : tabs[n - 1];
      if (b) { e.preventDefault(); b.click(); b.scrollIntoView && b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
      return;
    }
    const t = tab(); if (!t || t.kind) return;
    if (mod && !e.altKey && !e.shiftKey && k === 'l') {
      const u = $q('#url'); if (u) { e.preventDefault(); u.focus(); if (u.select) u.select(); else { const s = getSelection(), r = document.createRange(); r.selectNodeContents(u); s.removeAllRanges(); s.addRange(r); } }
      return;
    }
    const editable = e.target && e.target.closest && e.target.closest('input,textarea,[contenteditable],[contenteditable=""],[contenteditable="plaintext-only"]');
    if (e.altKey && e.shiftKey && !mod && /^Digit[1-8]$/.test(e.code) && !(isMac && editable)) {
      const btns = $all('#reqTabs [data-rt]'); const b = btns[Number(e.code.slice(5)) - 1];
      if (b) { e.preventDefault(); b.click(); b.focus && b.focus({ preventScroll: true }); }
      return;
    }
    if (mod && e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const tabs = $all('#tabstrip .rtab[data-tab]'); if (tabs.length < 2) return;
      const i = tabs.findIndex(x => x.classList.contains('active'));
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      e.preventDefault(); next.click();
    }
  }


  /* ============================================ group 7: notifications */
  const LEVEL = {
    error: { c: 'var(--err)', ico: '!', ms: 9000, role: 'alert' },
    warn: { c: 'var(--warn)', ico: '!', ms: 7000, role: 'status' },
    success: { c: 'var(--ok)', ico: '✓', ms: 3200, role: 'status' },
    info: { c: 'var(--accent)', ico: 'i', ms: 4000, role: 'status' }
  };
  function toastStack() {
    let el = $q('#aewToasts');
    if (!el) { el = document.createElement('div'); el.id = 'aewToasts'; el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
    return el;
  }
  function dismissToast(el) {
    if (!el || !el.isConnected || el.classList.contains('leaving')) return;
    clearTimeout(el._timer); el.classList.add('leaving'); setTimeout(() => el.remove(), 160);
  }
  function armToast(el, ms) {
    clearTimeout(el._timer);
    if (ms > 0) el._timer = setTimeout(() => dismissToast(el), ms);
  }
  /* notify(message, {level, actions:[{label, primary, run}], timeout, key}) */
  function notify(message, opts) {
    opts = opts || {};
    const lv = LEVEL[opts.level] || LEVEL.info;
    const stack = toastStack();
    const key = opts.key || (opts.level || 'info') + '|' + message;
    const same = Array.from(stack.children).find(x => x._key === key && !x.classList.contains('leaving'));
    const ms = opts.timeout != null ? opts.timeout : lv.ms;
    if (same) {                                  // repeated message: count it, don't stack copies
      same._count = (same._count || 1) + 1;
      let c = $q('.aew-t-count', same);
      if (!c) { c = document.createElement('span'); c.className = 'aew-t-count'; $q('.aew-t-msg', same).appendChild(c); }
      c.textContent = '×' + same._count; armToast(same, ms); return same;
    }
    const el = document.createElement('div');
    el.className = 'aew-toast'; el._key = key; el.setAttribute('role', lv.role);
    el.style.setProperty('--aew-t-c', lv.c);
    el.innerHTML = '<span class="aew-t-ico" aria-hidden="true">' + lv.ico + '</span><div class="aew-t-msg"></div><button type="button" class="aew-t-x" aria-label="Dismiss">×</button>';
    const msg = $q('.aew-t-msg', el); msg.textContent = message;
    if (opts.html) msg.innerHTML = opts.html;
    if (opts.actions && opts.actions.length) {
      const acts = document.createElement('div'); acts.className = 'aew-t-acts';
      opts.actions.forEach(a => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (a.primary ? ' primary' : ''); b.textContent = a.label;
        b.addEventListener('click', () => { try { a.run(); } finally { dismissToast(el); } });
        acts.appendChild(b);
      });
      msg.appendChild(acts);
    }
    $q('.aew-t-x', el).addEventListener('click', () => dismissToast(el));
    el.addEventListener('mouseenter', () => clearTimeout(el._timer));
    el.addEventListener('mouseleave', () => armToast(el, 2500));
    stack.appendChild(el);
    // Keep at most 4 visible toasts. dismissToast() only *starts* the exit animation (the node stays
    // for 160 ms, marked .leaving), so the old `while (children > 4) dismiss(first)` never shrank the
    // stack once 5 toasts were up and spun forever — freezing the whole app after a burst of toasts.
    const live = Array.from(stack.children).filter(n => !n.classList.contains('leaving'));
    for (let i = 0; i < live.length - 4; i++) dismissToast(live[i]);
    armToast(el, ms);
    return el;
  }
  // Route the runtime's single, 1.9-second #toast into the stack: long
  // warnings (e.g. credentials not stored) used to vanish before they could
  // be read, and a second message replaced the first.
  function levelFromColor(c) {
    c = String(c || '');
    if (/err|danger|#f0483e|240,\s*72/.test(c)) return 'error';
    if (/warn|#ffb800|255,\s*184/.test(c)) return 'warn';
    return 'success';
  }
  function captureRuntimeToast() {
    const t = $q('#toast'); if (!t || t.dataset.aewCaptured) return;
    t.dataset.aewCaptured = '1';
    let last = '', lastAt = 0;
    const take = () => {
      if (!t.classList.contains('show')) return;
      const text = (t.textContent || '').trim(); if (!text) return;
      const sig = text + '|' + t.style.borderLeftColor;
      if (sig === last && Date.now() - lastAt < 400) return;
      last = sig; lastAt = Date.now();
      notify(text, { level: levelFromColor(t.style.borderLeftColor) });
    };
    new MutationObserver(take).observe(t, { attributes: true, attributeFilter: ['class', 'style'], childList: true, characterData: true, subtree: true });
    document.body.classList.add('aew-notify-on');
    take();
  }

  /* ============================================ group 3: instant tooltips */
  const TIP_SCOPE = '.left-rail button, .right-rail button, .topbar .iconbtn, #envEdit, .res-head .iconbtn, #aewRailShow, .urlbar .btn, .side-head .linkbtn[data-aew-ico]';
  const TIP_KEYS = { 'Send': MOD + '+Enter', 'Save': MOD + '+S', 'Hide this rail (Alt+Shift+R)': 'Alt+Shift+R' };
  let tipEl = null, tipFor = null, tipTimer = 0;
  function tipText(el) {
    if (el.title) { el.dataset.aewTip = el.title; if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', el.title); el.removeAttribute('title'); }
    return el.dataset.aewTip || el.getAttribute('aria-label') || '';
  }
  function showTip(el) {
    const text = tipText(el); if (!text) return;
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'aewTip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
    const clean = text.replace(/\s*\((?:Alt|Ctrl|⌘)[^)]*\)\s*$/, '');
    const key = TIP_KEYS[text] || ((text.match(/\(((?:Alt|Ctrl|⌘)[^)]*)\)\s*$/) || [])[1]) || '';
    tipEl.innerHTML = esc(clean) + (key ? '<kbd>' + esc(key) + '</kbd>' : '');
    tipEl.classList.remove('show'); tipEl.style.left = '-9999px'; tipEl.style.top = '0';
    const r = el.getBoundingClientRect(), tr = tipEl.getBoundingClientRect();
    let x, y;
    if (el.closest('.left-rail')) { x = r.right + 8; y = r.top + r.height / 2 - tr.height / 2; }
    else if (el.closest('.right-rail') || el.id === 'aewRailShow') { x = r.left - tr.width - 8; y = r.top + r.height / 2 - tr.height / 2; }
    else { x = r.left + r.width / 2 - tr.width / 2; y = r.bottom + 6; }
    x = Math.max(6, Math.min(innerWidth - tr.width - 6, x)); y = Math.max(6, Math.min(innerHeight - tr.height - 6, y));
    tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
    tipFor = el; requestAnimationFrame(() => tipEl && tipEl.classList.add('show'));
  }
  function hideTip() { clearTimeout(tipTimer); tipFor = null; if (tipEl) tipEl.classList.remove('show'); }
  function bindTips() {
    document.addEventListener('pointerover', e => {
      const el = e.target.closest && e.target.closest(TIP_SCOPE);
      if (!el || el === tipFor) return;
      tipText(el);                               // strip the native title at once (it is slow and would double up)
      clearTimeout(tipTimer); tipTimer = setTimeout(() => showTip(el), 70);
    }, true);
    document.addEventListener('pointerout', e => {
      const el = e.target.closest && e.target.closest(TIP_SCOPE);
      if (el && (!e.relatedTarget || !el.contains(e.relatedTarget))) hideTip();
    }, true);
    document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest(TIP_SCOPE); if (el && el.matches(':focus-visible')) showTip(el); });
    document.addEventListener('focusout', hideTip);
    ['pointerdown', 'scroll', 'keydown'].forEach(ev => document.addEventListener(ev, hideTip, true));
  }

  /* ============================================ group 1: response area */
  /* One row when it fits; if the tabs would not fit next to the status and the
     tools, wrap onto a second row rather than hide a tab (every response tab
     must stay visible, e.g. with the AI drawer open at 1280px). The decision
     uses measured content widths, so it cannot oscillate between the modes. */
  let headRO = null, headDirty = true, headSeen = null;
  function markTabOverflow() {
    const head = $q('.res-head'), tabs = head && $q(':scope > #resTabs', head); if (!tabs) return;
    if (window.ResizeObserver) {
      if (!headRO) headRO = new ResizeObserver(() => { headDirty = true; requestAnimationFrame(markTabOverflow); });
      if (headSeen !== head) { headSeen = head; headRO.observe(head); headDirty = true; }
      const sig = head.childElementCount + '|' + tabs.childElementCount + '|' + (($q('#resStat', head) || {}).textContent || '');
      if (!headDirty && head.__aewSig === sig) return;
      head.__aewSig = sig; headDirty = false;
    }
    const cs = getComputedStyle(head), gap = parseFloat(cs.columnGap) || 0;
    const tabGap = parseFloat(getComputedStyle(tabs).columnGap) || 0;
    const subtabs = $all(':scope > .subtab', tabs);
    const tabsNeed = subtabs.reduce((n, b) => n + b.getBoundingClientRect().width, 0) + tabGap * Math.max(0, subtabs.length - 1)
      + (parseFloat(getComputedStyle(tabs).paddingLeft) || 0) + (parseFloat(getComputedStyle(tabs).paddingRight) || 0);
    const others = Array.from(head.children).filter(c => c !== tabs && getComputedStyle(c).display !== 'none');
    const need = tabsNeed + others.reduce((n, c) => n + c.getBoundingClientRect().width, 0) + gap * others.length
      + (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const wrap = need > head.clientWidth + 1;
    if (head.classList.contains('aew-res-wrap') !== wrap) head.classList.toggle('aew-res-wrap', wrap);
    if (!head.dataset.aewOv) { head.dataset.aewOv = '1'; addEventListener('resize', () => requestAnimationFrame(markTabOverflow)); if (window.ResizeObserver) new ResizeObserver(() => requestAnimationFrame(markTabOverflow)).observe(head); }
  }
  function enhanceResponseToolbar() {
    const tb = $q('#resPanel > .res-toolbar'); if (!tb || $q('.aew-more', tb)) return;
    const items = ['#dlRes', '#saveRes'].map(s => $q(s, tb)).filter(Boolean);
    if (!items.length) return;
    items.forEach(b => b.classList.add('aew-in-more'));
    const wrap = document.createElement('div'); wrap.className = 'aew-more';
    wrap.innerHTML = '<button type="button" class="mini" aria-haspopup="menu" aria-expanded="false" aria-label="More response actions">⋯</button><div class="aew-more-menu" role="menu"></div>';
    const menu = $q('.aew-more-menu', wrap), toggle = wrap.firstElementChild;
    items.forEach(orig => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem');
      b.textContent = orig.textContent.trim(); if (orig.title) b.title = orig.title;
      b.addEventListener('click', () => { close(); orig.click(); });
      menu.appendChild(b);
    });
    const close = () => { wrap.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); };
    toggle.addEventListener('click', e => {
      e.stopPropagation(); const on = !wrap.classList.contains('open');
      wrap.classList.toggle('open', on); toggle.setAttribute('aria-expanded', String(on));
      if (on) { const f = $q('button', menu); if (f) f.focus(); }
    });
    wrap.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); toggle.focus(); } });
    document.addEventListener('click', e => { if (!wrap.contains(e.target)) close(); });
    items[items.length - 1].after(wrap);
  }
  const HINTS = {
    0: ['Could not reach the server', 'Check the URL and {{variables}}, the proxy/SSL settings, and whether Offline mode or a VPN is blocking the request.', ['settings', 'debug']],
    400: ['Bad request', 'The server rejected the request format. Check the body against its schema, required fields and the Content-Type header.', ['body', 'schema', 'debug']],
    401: ['Not authenticated', 'The credentials are missing, wrong or expired. Check the Authorization tab and the token variable in the active environment.', ['auth', 'env', 'debug']],
    403: ['Not allowed', 'You are authenticated, but this account/token lacks permission or scope for this resource.', ['auth', 'debug']],
    404: ['Not found', 'Check the path and the {{baseUrl}} of the active environment — the endpoint may live under another prefix or version.', ['env', 'debug']],
    405: ['Method not allowed', 'This endpoint exists but not for this HTTP method. Check GET/POST/PUT/PATCH/DELETE.', ['debug']],
    408: ['Request timed out', 'The server took too long. Increase the timeout in Settings or check the service health.', ['settings', 'debug']],
    409: ['Conflict', 'The resource state conflicts with the request (duplicate, version, or concurrent change).', ['body', 'debug']],
    413: ['Payload too large', 'Reduce the body/upload size or raise the server limit.', ['body']],
    415: ['Unsupported media type', 'The Content-Type header does not match the body. Check Headers and the body mode.', ['headers', 'body']],
    422: ['Validation failed', 'The body is well-formed but some fields are invalid. The response usually lists them.', ['body', 'schema', 'debug']],
    429: ['Rate limited', 'Too many requests. Wait (see Retry-After in the response headers) or slow down the runner.', ['resheaders']],
    500: ['Server error', 'The server failed while handling the request. Look at the response body/trace; AI Debug can summarise likely causes.', ['debug']],
    502: ['Bad gateway', 'A proxy/gateway could not reach the upstream service. The service may be down or restarting.', ['debug']],
    503: ['Service unavailable', 'The service is down, overloaded or in maintenance. Retry later.', ['resheaders', 'debug']],
    504: ['Gateway timeout', 'An upstream service did not answer in time behind the gateway.', ['settings', 'debug']]
  };
  const HINT_ACTS = {
    auth: ['Authorization', () => clickReqTab('auth')], body: ['Body', () => clickReqTab('body')], schema: ['Schema', () => clickReqTab('schema')],
    headers: ['Headers', () => clickReqTab('headers')], settings: ['Settings', () => clickReqTab('settings')],
    env: ['Environment', () => { const b = $q('#envEdit'); if (b) b.click(); }],
    resheaders: ['Response headers', () => { const b = $q('#resTabs [data-st="headers"]'); if (b) b.click(); }],
    debug: ['AI Debug', () => { const b = $q('#aewAiDebug'); if (b) b.click(); }]
  };
  function clickReqTab(rt) { const b = $q('#reqTabs [data-rt="' + rt + '"]'); if (b) b.click(); }
  const dismissedHints = new WeakSet();
  function enhanceResponseHint() {
    const panel = $q('#resPanel'); if (!panel) return;
    const t = tab(); const res = t && !t.kind && !t.loading ? t.res : null;
    const existing = $q(':scope > .aew-res-hint', panel);
    const status = res ? Number(res.status || 0) : null;
    const want = res && (status === 0 || status >= 400) && !dismissedHints.has(res) && $q(':scope > .res-toolbar', panel);
    if (!want) { if (existing) existing.remove(); return; }
    if (existing && existing._res === res) return;
    if (existing) existing.remove();
    const h = HINTS[status] || (status >= 500 ? HINTS[500] : status >= 400 ? ['Client error', 'The server rejected the request. Check the response body for details.', ['body', 'auth', 'debug']] : HINTS[0]);
    const el = document.createElement('div'); el.className = 'aew-res-hint'; el._res = res; el.setAttribute('role', 'note');
    el.style.setProperty('--aew-hint-c', status >= 500 || status === 0 ? 'var(--err)' : 'var(--warn)');
    el.title = (status || 'No response') + ' · ' + h[0] + ' — ' + h[1];
    el.innerHTML = '<div class="aew-hint-text"><span class="aew-hint-msg"><b>' + esc((status || 'No response') + ' · ' + h[0]) + '</b> — ' + esc(h[1]) + '</span><div class="aew-hint-acts"></div></div><button type="button" class="aew-hint-x" aria-label="Hide this hint">×</button>';
    const acts = $q('.aew-hint-acts', el);
    h[2].forEach(k => {
      const a = HINT_ACTS[k]; if (!a) return;
      if (k === 'debug' && !$q('#aewAiDebug')) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = a[0];
      b.addEventListener('click', a[1]); acts.appendChild(b);
    });
    $q('.aew-hint-x', el).addEventListener('click', () => { dismissedHints.add(res); el.remove(); });
    $q(':scope > .res-toolbar', panel).after(el);
  }

  /* ---- V52.5: side-panel text actions become icon buttons (name kept for a11y + tooltip) ---- */
  function iconizeSideActions() {
    for (const b of Array.from(document.getElementsByClassName('linkbtn'))) {
      if (b.hasAttribute('data-aew-ico') || !b.closest('.side-head')) continue;
      const txt = (b.textContent || '').trim().replace(/^\+\s*/, '+ ');
      let ico = null, label = '';
      const scope = (b.closest('.side-head') && b.closest('.side-head').firstElementChild && b.closest('.side-head').firstElementChild.textContent.trim()) || '';
      const noun = scope.replace(/s$/, '').toLowerCase() || 'item';
      if (/^import$/i.test(txt)) { ico = 'import'; label = 'Import ' + (scope ? scope.toLowerCase() : ''); }
      else if (/^\+ ?new$/i.test(txt) || /^new$/i.test(txt)) { ico = b.id === 'newCol' ? 'folder-plus' : 'plus'; label = 'New ' + noun; }
      if (!ico) continue;
      b.dataset.aewIco = ico;
      const name = label.trim().replace(/^\w/, c => c.toUpperCase());
      if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', name);
      if (!b.title && !b.dataset.aewTip) b.title = name;
    }
    const m = $q('#resMenu');
    if (m && !m.getAttribute('aria-label')) m.setAttribute('aria-label', m.title || 'Save response');
  }

  /* ---- V67: expand a truncated response line ("+45,092 chars") in place ----
     The runtime shows the first 2,000 characters of very long lines (minified payloads) to keep the
     view fast. Clicking the counter marks that line as expanded on the tab and re-renders the body;
     the code box keeps its scroll position. Copy / Download always use the full body. */
  // same token classes as the runtime's hlJSONText (used only when an older, cached bundle renders the chip)
  function hlJsonLine(text) {
    const out = []; let i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (ch === '"' || ch === "'") {
        let j = i + 1;
        while (j < text.length) { if (text[j] === '\\') { j += 2; continue; } if (text[j] === ch) { j++; break; } j++; }
        const tok = text.slice(i, j), cls = /^\s*:/.test(text.slice(j)) ? 'j-k' : 'j-s';
        out.push('<span class="' + cls + '">' + esc(tok) + '</span>'); i = j; continue;
      }
      const num = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i));
      if (num && !/[\w.]/.test(text[i - 1] || '')) { out.push('<span class="j-n">' + esc(num[0]) + '</span>'); i += num[0].length; continue; }
      const w = /^(true|false|null)\b/.exec(text.slice(i));
      if (w && !/[\w"]/.test(text[i - 1] || '')) { out.push('<span class="' + (w[0] === 'null' ? 'j-null' : 'j-b') + '">' + w[0] + '</span>'); i += w[0].length; continue; }
      if ('{}[]:,'.includes(ch)) { out.push('<span class="j-p">' + esc(ch) + '</span>'); i++; continue; }
      out.push(esc(ch)); i++;
    }
    return out.join('');
  }
  function tagCharChips() {
    const code = $q('#resPanel > .code');
    if (!code || code.__aewChips) return;           // each rendered code node is scanned once
    code.__aewChips = true;
    const more = code.getElementsByClassName('more');
    if (!more.length || more[0].classList.contains('more-chars') || code.getElementsByClassName('more-chars').length) return;  // current bundle tags them itself
    for (const c of Array.from(more)) {
      if (!/chars$/.test(c.textContent.trim())) continue;
      c.setAttribute('data-aew-chars', '1'); c.setAttribute('role', 'button'); c.tabIndex = 0; c.title = 'Show the full line';
    }
  }
  function expandCodeLine(chip) {
    const tab = aew() && aew().T && aew().T(); if (!tab) return;
    const row = chip.closest('.cl'), box = chip.closest('.code');
    const no = row && row.querySelector('.no'); if (!row || !no) return;
    const line = Number(no.textContent) - 1; if (!(line >= 0)) return;
    const top = box ? box.scrollTop : 0, left = box ? box.scrollLeft : 0;
    const flash = r => { if (!r) return; r.classList.add('aew-expanded-line'); setTimeout(() => r.classList.remove('aew-expanded-line'), 1200); };
    if (chip.hasAttribute('data-expand-line')) {
      // current bundle: the runtime renders the full line itself (same highlighter, search marks, cache)
      (tab.__codeExpanded = tab.__codeExpanded || {})[line] = 1;
      const active = $q('#resTabs .subtab.active'); if (active) active.click();
      requestAnimationFrame(() => {
        const nb = $q('#resPanel > .code'); if (!nb) return;
        nb.scrollTop = top; nb.scrollLeft = left;
        flash([...nb.querySelectorAll('.cl')].find(r => (r.querySelector('.no') || {}).textContent === String(line + 1)));
      });
      return;
    }
    // older (cached) bundle: take the full line from the exact text the runtime rendered and patch the row
    const text = typeof tab.__codeFor === 'string' ? tab.__codeFor : '';
    const full = text.split('\n')[line]; if (full == null) return;
    const tx = row.querySelector('.tx'); if (!tx) return;
    const colored = !!tx.querySelector('[class^="j-"]');
    tx.innerHTML = (colored ? hlJsonLine(full) : esc(full)) || '&nbsp;';
    if (box) { box.scrollTop = top; box.scrollLeft = left; }
    flash(row);
  }
  document.addEventListener('click', e => {
    const chip = e.target.closest && e.target.closest('.code .cl .tx > .more');
    if (!chip || !/chars$/.test(chip.textContent.trim())) return;
    e.preventDefault(); e.stopPropagation();
    expandCodeLine(chip);
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const chip = e.target.closest && e.target.closest('.code .cl .tx > .more');
    if (!chip || !/chars$/.test(chip.textContent.trim())) return;
    e.preventDefault(); expandCodeLine(chip);
  }, true);

  /* ---- V68: state classes replace has-selectors (see syncResPanelFlags / fixBundleHasRules) ---- */
  function flag(el, cls, on) { if (el && el.classList.contains(cls) !== on) el.classList.toggle(cls, on); }
  function syncResPanelFlags() {
    const p = $q('#resPanel'); if (!p) return;
    let box = false;
    for (const c of p.children) { if (c.classList.contains('code') || c.classList.contains('res-tree') || (c.tagName === 'PRE' && c.classList.contains('out')) || c.tagName === 'IFRAME') { box = true; break; } }
    flag(p, 'aew-scrollbox', box);
  }
  function syncBundleFlags() {
    for (const r of document.getElementsByClassName('radios')) for (const l of r.getElementsByTagName('label')) { const i = l.querySelector('input'); flag(l, 'aew-checked', !!(i && i.checked)); }
    const m = $q('#modal'); if (m) flag(m, 'aew-has-cmdk', !!m.querySelector('.cmdk'));
    for (const c of document.getElementsByClassName('code-language')) flag(c, 'aew-has-open', !!c.querySelector('.cselect.open'));
    const rp = $q('#reqPanel'); if (rp) flag(rp, 'aew-rp-schema', !!rp.querySelector('#schemaText'));
  }
  // The built stylesheet has four has-selectors; the same selectors with state classes behave the same
  // but no longer make every DOM change re-check large subtrees. Rewritten once, in place (CSSOM).
  const HAS_MAP = [
    [/label:has\(input:checked\)/g, 'label.aew-checked'],
    [/#modal:has\(\.cmdk\)/g, '#modal.aew-has-cmdk'],
    [/\.code-language:has\(\.cselect\.open\)/g, '.code-language.aew-has-open'],
    [/#reqPanel:has\(#schemaText\)/g, '#reqPanel.aew-rp-schema']
  ];
  // Drag-state rules in the built stylesheet use a universal subject ("body.col-resizing *"): toggling the
  // class at the start/end of every splitter / column / flow drag re-styled the entire document (~200 ms
  // with a large response open). Same effect, limited to the elements that actually resize / move.
  const RESIZE_TARGETS = ':is(#leftSidebar,#rightSidebar,.sidebar,.right-sidebar,.side-body,.left-rail,.right-rail,.main,.request-workspace,.pane-req,.pane-res,.splitter,.side-splitter,.right-splitter,.urlbar,.tabstrip-row,.data-wrap,.data-table,.data-table-scroll,table,th,col,.kv)';
  // cursor / user-select are inherited: setting them on <body> at drag start/end re-styled every element.
  // A full-window shield carries the drag cursor instead (it also blocks accidental selection/hover);
  // the flow editor keeps its own subtree non-selectable.
  const BODY_STATE_MAP = {
    'body.col-resizing': 'body.col-resizing > #aewResizeShield',
    'body.row-resizing': 'body.row-resizing > #aewResizeShield',
    'body.engineering-resizing': 'body.engineering-resizing > #aewResizeShield',
    'body.flow-dragging': 'body.flow-dragging #specialPane'
  };
  const UNIVERSAL_MAP = {
    'body.col-resizing *, body.row-resizing *, body.flow-dragging *':
      'body:is(.col-resizing,.row-resizing) ' + RESIZE_TARGETS + ', body.flow-dragging :is(.fnode,.fcond,.flow-svg path)',
    '.flow-dragging *': '.flow-dragging :is(.fnode,.fcond,.flow-svg path)'
  };
  function rewriteRules(rules) {
    for (const r of Array.from(rules || [])) {
      if (r.cssRules && !r.selectorText) { rewriteRules(r.cssRules); continue; }
      const sel = r.selectorText; if (!sel) continue;
      if (UNIVERSAL_MAP[sel]) { try { r.selectorText = UNIVERSAL_MAP[sel]; } catch (_) { } continue; }
      if (BODY_STATE_MAP[sel]) { try { r.selectorText = BODY_STATE_MAP[sel]; } catch (_) { } continue; }
      if (sel.indexOf(':has(') < 0) continue;
      let next = sel; for (const [rx, rep] of HAS_MAP) next = next.replace(rx, rep);
      if (next !== sel) { try { r.selectorText = next; } catch (_) { } }
    }
  }
  function ensureResizeShield() {
    if (!document.body || $q('#aewResizeShield')) return;
    const sh = document.createElement('div'); sh.id = 'aewResizeShield'; sh.setAttribute('aria-hidden', 'true');
    document.body.appendChild(sh);
  }
  function fixBundleHasRules() {
    for (const sh of Array.from(document.styleSheets)) {
      const node = sh.ownerNode; if (!node || (node.id && /^aew/.test(node.id))) continue;
      let rules; try { rules = sh.cssRules; } catch (_) { continue; }
      if (!sh.__aewHasFixed) { sh.__aewHasFixed = true; rewriteRules(rules); }
    }
  }

  /* ---- V69: full-name tooltip for truncated sidebar / tab names (set lazily on hover) ---- */
  document.addEventListener('pointerover', e => {
    const el = e.target.closest && e.target.closest('#sideBody .node, .tabstrip > .rtab'); if (!el || el.title) return;
    const name = el.querySelector('.name, .tname, .nm') || el;
    if (name.scrollWidth > name.clientWidth + 1) el.title = (name.textContent || '').trim();
  }, { passive: true });
  /* ---- V69: keep the active request tab visible; fade the edges that have more tabs ---- */
  let lastActiveTab = null;
  function tabStripState() {
    const strip = $q('.tabstrip'); if (!strip) return;
    const act = $q(':scope > .rtab.active', strip);
    if (act && act !== lastActiveTab) {
      lastActiveTab = act;
      const sl = strip.scrollLeft, a = act.offsetLeft, b = a + act.offsetWidth;
      if (a < sl + 8) strip.scrollLeft = Math.max(0, a - 28);
      else if (b > sl + strip.clientWidth - 8) strip.scrollLeft = b - strip.clientWidth + 28;
    }
    const l = strip.scrollLeft > 2, r = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 2;
    flag(strip, 'aew-fade-l', l); flag(strip, 'aew-fade-r', r);
    if (!strip.dataset.aewFade) { strip.dataset.aewFade = '1'; strip.addEventListener('scroll', () => requestAnimationFrame(tabStripState), { passive: true }); addEventListener('resize', () => requestAnimationFrame(tabStripState)); }
  }
  function flagResolved() {
    const r = $q('#resolved'); if (!r) return;
    flag(r, 'aew-no-vars', !r.querySelector('input.env-inline, .var, .v-bad, .v-ok, b'));
  }

  /* ---- V69 (P4): paste a cURL command straight into the URL bar ----
     Uses the runtime's own importer (same parser as Import → cURL): method, URL, params, headers,
     auth and body are filled into a new draft tab, nothing is lost from the current one. */
  document.addEventListener('paste', e => {
    const u = e.target && e.target.id === 'url' ? e.target : null; if (!u) return;
    const text = (e.clipboardData && e.clipboardData.getData('text/plain') || '').trim();
    const A = aew();
    /* V95: cURL, "Copy as fetch" and PowerShell Invoke-WebRequest (runtime decides); older bundles: cURL only. */
    const isCmd = A && typeof A.isHttpCommand === 'function' ? A.isHttpCommand(text) : /^curl(\.exe)?\s/i.test(text);
    if (!isCmd) return; if (!A || (typeof A.applyCurl !== 'function' && typeof A.importCurl !== 'function')) return;   // older bundle: normal paste
    e.preventDefault(); e.stopPropagation();
    /* V94: fill the CURRENT request (scripts, name and settings kept; Ctrl+Z undoes). */
    if (typeof A.applyCurl === 'function') A.applyCurl(text); else A.importCurl(text);
  }, true);

  /* ---- V69 (P4): name unsaved "Untitled request" tabs after their method + path ----
     Only while the request is unsaved and still carries the default (or our own automatic) name; a name
     you type yourself is never touched. The name updates live in the tab and becomes the Save default. */
  let autoNameTimer = 0;
  function autoNameFrom(req) {
    const url = String(req.url || '').trim(); if (!url) return '';
    let path = '';
    try { path = new URL(url.replace(/\{\{[^}]+\}\}/g, 'x').replace(/^(?![a-z][\w+.-]*:\/\/)/i, 'http://x/')).pathname; }
    catch (_) { path = url.split('?')[0]; }
    path = path.replace(/\/+$/, '') || '/';
    const segs = path.split('/').filter(Boolean);
    const short = segs.length > 3 ? '/…/' + segs.slice(-2).join('/') : path;
    return (String(req.method || 'GET').toUpperCase() + ' ' + short).slice(0, 60);
  }
  function autoNameTab() {
    const t = tab(); if (!t || t.kind || t.savedId || !t.req) return;
    const cur = t.req.name || '';
    if (cur && cur !== 'Untitled request' && cur !== t.__aewAutoName) return;
    const name = autoNameFrom(t.req);
    if (!name || name === cur) return;
    t.req.name = name; t.__aewAutoName = name;
    const el = $q('.tabstrip > .rtab.active .tname'); if (el) el.textContent = name;
    const crumb = $q('.orbit-crumbs .oc-path b'); if (crumb) crumb.textContent = name;
    const A = aew(); if (A && typeof A.queueSave === 'function') A.queueSave();
  }
  document.addEventListener('input', e => { if (e.target && e.target.id === 'url') { clearTimeout(autoNameTimer); autoNameTimer = setTimeout(autoNameTab, 500); } }, true);
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.method-option')) { clearTimeout(autoNameTimer); autoNameTimer = setTimeout(autoNameTab, 200); } }, true);
  /* ------------------------------------------------ wiring */
  let queued = false;
  function refresh() {
    queued = false;
    try { ensureStyle(); fixResolved(); labelButtons(); ensureRailHideButton(); enhanceEmptyResponse(); enhanceBodyNone(); rebalanceKvColumns(); enhanceResponseToolbar(); enhanceResponseHint(); markTabOverflow(); captureRuntimeToast(); iconizeSideActions(); tagCharChips(); syncResPanelFlags(); syncBundleFlags(); fixBundleHasRules(); ensureResizeShield(); tabStripState(); flagResolved(); }
    catch (err) { console.warn('[AEW ui-polish]', err); }
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(refresh); } }
  function boot() {
    ensureStyle(); railInit(); bindTips(); refresh();
    (window.AEWDom?window.AEWDom.observe(schedule,{scope:'body'}):new MutationObserver(schedule).observe(document.body,{ childList: true, subtree: true }));   // V102: via AEWDom
    document.addEventListener('click', onCloseClick, true);
    document.addEventListener('keydown', onKey, true);
    ['change', 'click'].forEach(ev => document.addEventListener(ev, () => requestAnimationFrame(syncBundleFlags), true));
    document.documentElement.dataset.aewUiPolish = 'ready';
  }
  window.__AEW_UI_POLISH_API__ = { showHelp, setRail, restoreTab, notify };
  window.AEWNotify = notify;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
