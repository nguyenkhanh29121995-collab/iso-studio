(function(){"use strict";if(window.__AEW_THEME_CHIBI__)return;window.__AEW_THEME_CHIBI__=!0;const t='html[data-theme="chibi"]',r='html[data-theme="chibi"]:not(#aew-chibi-k):not(#aew-chibi-k2)',p=(e,a)=>(a||document).querySelector(e),k=(e,a)=>Array.from((a||document).querySelectorAll(e)),F=e=>String(e??"").replace(/[&<>"']/g,a=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[a]),h=()=>document.documentElement.getAttribute("data-theme")==="chibi",xt=`
.chibi-tagline,.chibi-crumbs,#chibiSky{display:none}
${t}{
  color-scheme:dark;background:#03050c!important;
  --accent:#ff78b6; --accent-2:#a98cff; --accent-deep:#e95b9f;
  --choice:#3b82f6; --choice-soft:rgba(59,130,246,.3);
  --bg:#070c18; --bg2:#0f1727; --bg3:#152034; --hover:#1a2740;
  --line:#1c2940; --line2:#26354f;
  --fg:#e9eff9; --fg2:#a4b2c7; --fg3:#6c7b93;
  --input:#0a1221; --shadow:0 18px 48px rgba(0,0,0,.55);
  --ok:#2bd46b; --warn:#f6a723; --err:#ff5a52;
  --get:#3ddc84; --post:#ff91ba; --put:#5b9cff; --patch:#c084fc; --delete:#ff5b5b; --head:#3ddc84; --options:#e879f9;
  --mono:'JetBrains Mono','SF Mono',Menlo,Consolas,monospace;
  --sans:'Inter','Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,sans-serif;
  --j-key:#79b8ff; --j-str:#f5a970; --j-num:#b5cea8; --j-bool:#c792ea; --j-null:#ff79c6; --j-punct:#8fa3bf;
  --code-key:#79b8ff; --code-string:#f5a970; --code-number:#b5cea8; --code-keyword:#c792ea; --code-comment:#6f829e;
  --studic-violet:#ff78b6; --studic-cyan:#73c9ff; --studic-border:rgba(148,163,184,.14);
  --studic-glass:rgba(14,21,36,.78); --studic-glow:0 16px 50px rgba(255,122,26,.10);
  --r:8px; --r-lg:14px;
  --c-radius:18px; --c-radius-sm:12px;
  --c-glass:linear-gradient(180deg,rgba(21,30,49,.86),rgba(11,17,30,.88));
  --c-card:linear-gradient(180deg,rgba(24,34,55,.72),rgba(15,23,39,.72));
  --c-rim:linear-gradient(140deg,rgba(255,255,255,.16),rgba(148,163,184,.08) 38%,rgba(148,163,184,.06) 62%,rgba(255,138,48,.42));
  --c-edge:rgba(148,163,184,.13);
  --c-bevel:inset 0 1px 0 rgba(255,255,255,.07),inset 0 -1px 0 rgba(0,0,0,.35);
  --c-lift:0 22px 60px rgba(0,0,0,.55),0 2px 6px rgba(0,0,0,.35);
  --c-orange-grad:linear-gradient(180deg,#a98cff 0%,#ff78b6 45%,#d75a9c 100%);
  /* mirror glass: a crisp horizontal reflection line + two soft diagonal streaks */
  --c-gloss:linear-gradient(180deg,rgba(255,255,255,.075) 0,rgba(255,255,255,.022) 44px,rgba(255,255,255,0) 45px),linear-gradient(115deg,transparent 0 20%,rgba(255,255,255,.04) 28%,transparent 36%,transparent 60%,rgba(255,255,255,.025) 66%,transparent 72%);
  --c-streak:linear-gradient(115deg,transparent 0 20%,rgba(255,255,255,.035) 28%,transparent 36%,transparent 60%,rgba(255,255,255,.022) 66%,transparent 72%);
  --c-gloss-btn:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,.05) 50%,rgba(0,0,0,.07) 50.5%,rgba(0,0,0,0));
  --c-card-top:rgba(19,28,47,.96);
  --c-grain:url("/theme-chibi-grain.webp?v=69");   /* V68: pre-rendered noise tile \u2014 an SVG feTurbulence filter re-rasterised on repaints */
  --c-card-body:rgba(15,23,39,.90);
  --c-field:rgba(7,12,23,.78);
  --c-field-edge:rgba(148,163,184,.18);
}
/* ---------- backdrop ---------- */
${t} body{background:transparent!important}
${t} .studic-ambient{display:none!important}
${t} #chibiSky{display:block;position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;background:radial-gradient(120% 90% at 50% 40%,#120d0a 0%,#090d17 36%,#050812 70%,#02040a 100%)}
${t} #chibiSky .cs-galaxy{position:absolute;inset:-18%;background:url("/theme-chibi-galaxy.webp") center/cover no-repeat;opacity:.98;filter:saturate(1.16) hue-rotate(-8deg);will-change:transform,opacity;
  animation:chibiDrift 30s ease-in-out infinite alternate,chibiGalaxyPulse 7s ease-in-out infinite alternate}
${t} #chibiSky .cs-stars{position:absolute;inset:-14%;background:url("/theme-chibi-stars.webp") 0 0/1024px 1024px repeat;filter:brightness(1.4) contrast(1.16) sepia(.08);will-change:transform,opacity;
  animation:chibiTwinkle 1.7s ease-in-out infinite alternate,chibiParallax 42s linear infinite}
${t} #chibiSky .cs-stars.cs-b{background-size:720px 720px;background-position:333px 211px;opacity:.94;animation-duration:1.35s,58s;animation-delay:-.9s,-20s}
${t} #chibiSky .cs-fintech{position:absolute;inset:0;overflow:hidden;opacity:.9}
${t} #chibiSky .cs-fin-grid{position:absolute;inset:-8% -6% auto -6%;height:78%;border-radius:50%;border:1px solid rgba(92,156,255,.08);transform:perspective(1200px) rotateX(73deg) translateY(12%);box-shadow:0 0 80px rgba(68,138,255,.05);animation:chibiGridSweep 18s linear infinite}
${t} #chibiSky .cs-fin-grid::before,${t} #chibiSky .cs-fin-grid::after{content:"";position:absolute;inset:0;border-radius:inherit}
${t} #chibiSky .cs-fin-grid::before{background:repeating-radial-gradient(circle at 50% 50%,rgba(255,181,93,.14) 0 1px,transparent 1px 42px)}
${t} #chibiSky .cs-fin-grid::after{background:repeating-linear-gradient(90deg,rgba(255,187,104,.1) 0 1px,transparent 1px 72px),repeating-linear-gradient(0deg,rgba(96,160,255,.08) 0 1px,transparent 1px 48px);opacity:.48}
${t} #chibiSky .cs-fin-radar{position:absolute;left:8%;top:10%;width:min(28vw,360px);height:min(28vw,360px);min-width:180px;min-height:180px;border-radius:50%;border:1px solid rgba(255,190,118,.14);box-shadow:0 0 40px rgba(255,156,74,.12),0 0 18px rgba(74,155,255,.08);animation:chibiRadarFloat 8s ease-in-out infinite alternate}
${t} #chibiSky .cs-fin-radar::before{content:"";position:absolute;inset:12%;border-radius:50%;border:1px dashed rgba(255,196,126,.18)}
${t} #chibiSky .cs-fin-radar::after{content:"";position:absolute;left:50%;top:50%;width:50%;height:2px;transform-origin:left center;background:linear-gradient(90deg,rgba(255,191,110,.98),rgba(104,185,255,.32),rgba(104,185,255,0));box-shadow:0 0 16px rgba(255,176,92,.42);animation:chibiRadarSweep 4.2s linear infinite}
${t} #chibiSky .cs-data-ring{position:absolute;border-radius:50%;border:1px dashed rgba(255,183,100,.18);box-shadow:0 0 32px rgba(255,154,84,.08),0 0 18px rgba(49,121,236,.06)}
${t} #chibiSky .cs-data-ring.dr1{left:11%;bottom:16%;width:min(20vw,260px);height:min(20vw,260px);min-width:140px;min-height:140px;animation:chibiDataSpin 10s linear infinite}
${t} #chibiSky .cs-data-ring.dr2{left:28%;top:12%;width:min(13vw,170px);height:min(13vw,170px);min-width:110px;min-height:110px;animation:chibiDataSpin 7s linear infinite reverse}
${t} #chibiSky .cs-data-node{position:absolute;width:10px;height:10px;border-radius:50%;background:radial-gradient(circle,#fff6e9 0,#ffc979 38%,#ff8b34 66%,#2f6ac5 100%);box-shadow:0 0 16px rgba(255,183,97,.72),0 0 10px rgba(115,191,255,.32);animation:chibiNodePulse 2.2s ease-in-out infinite alternate}
${t} #chibiSky .cs-data-node.n1{left:8%;top:46%}
${t} #chibiSky .cs-data-node.n2{right:12%;top:24%;animation-delay:-.7s}
${t} #chibiSky .cs-data-node.n3{left:54%;bottom:-5px;animation-delay:-1.1s}
${t} #chibiSky .cs-data-node.n4{left:-2px;top:46%;animation-delay:-.4s}
${t} #chibiSky .cs-data-node.n5{right:20%;bottom:6%;animation-delay:-1.2s}
${t} #chibiSky .cs-data-node.n6{left:40%;top:-3px;animation-delay:-.9s}
${t} #chibiSky .cs-planets{position:absolute;inset:0;overflow:hidden;will-change:transform;animation:chibiPlanetField 22s linear infinite}
${t} #chibiSky .cs-planet{position:absolute;border-radius:50%;box-shadow:inset -18px -20px 32px rgba(0,0,0,.52),inset 10px 9px 22px rgba(255,255,255,.12),0 0 34px rgba(64,154,255,.13);opacity:.94}
${t} #chibiSky .cs-planet::after{display:none;content:"";position:absolute;left:-24%;right:-24%;top:46%;height:13%;border:1px solid rgba(181,211,255,.32);border-radius:50%;transform:rotate(-17deg);box-shadow:0 0 14px rgba(93,173,255,.16)}
${t} #chibiSky .cs-planet.p1{width:94px;height:94px;left:4.5%;top:11%;background:radial-gradient(circle at 35% 33%,#eaf7ff 0 7%,#7ab4ff 20%,#2d6cad 36%,#245445 56%,#16324e 74%,#0d172a 100%);animation:chibiPlanetBob 4.8s ease-in-out infinite alternate}
${t} #chibiSky .cs-planet.p2{width:60px;height:60px;right:7%;top:19%;background:radial-gradient(circle at 35% 30%,#fff0c7 0 10%,#dda66a 28%,#93573d 57%,#24140e 100%);animation:chibiPlanetBob 3.9s ease-in-out -2s infinite alternate}
${t} #chibiSky .cs-planet.p3{width:44px;height:44px;right:20%;bottom:13%;background:radial-gradient(circle at 33% 30%,#e8fbff 0 12%,#7bd6f4 31%,#3484c6 56%,#122845 100%);animation:chibiPlanetBob 3.3s ease-in-out -3s infinite alternate}
${t} #chibiSky .cs-planet.p4{width:70px;height:70px;left:16%;bottom:9%;background:radial-gradient(circle at 34% 28%,#ffd8c8 0 8%,#eb8b5f 28%,#a24a31 58%,#341712 100%);animation:chibiPlanetBob 4.1s ease-in-out -1.2s infinite alternate}
${t} #chibiSky .cs-planet.p5{width:92px;height:92px;right:34%;top:7%;background:radial-gradient(circle at 34% 30%,#fff3d8 0 8%,#e1c295 22%,#ad8758 40%,#73563a 58%,#34261b 82%,#17110d 100%);animation:chibiPlanetBob 4.8s ease-in-out -2.8s infinite alternate}
${t} #chibiSky .cs-planet.p5::after{display:block;left:-38%;right:-38%;top:41%;height:19%;border:2px solid rgba(238,219,174,.52);transform:rotate(-14deg);box-shadow:0 0 18px rgba(250,216,168,.18)}
${t} #chibiSky .cs-planet.p6{width:56px;height:56px;left:36%;top:7%;background:radial-gradient(circle at 33% 30%,#d4ecff 0 8%,#78b7ff 24%,#396bcc 52%,#132349 100%);animation:chibiPlanetBob 3.5s ease-in-out -1.6s infinite alternate}
${t} #chibiSky .cs-planet.p7{width:28px;height:28px;left:48%;bottom:8%;background:radial-gradient(circle at 35% 35%,#f1f4f9 0 10%,#cbd4df 38%,#687a91 70%,#18202c 100%);animation:chibiPlanetBob 2.9s ease-in-out -2.1s infinite alternate}
${t} #chibiSky .cs-finance-chibi{position:absolute;left:50%;top:50%;width:min(78vw,1080px);height:min(52vw,720px);transform:translate(-50%,-50%) rotate(-8deg);border:1px solid rgba(255,196,123,.16);border-radius:50%;box-shadow:0 0 86px rgba(255,160,88,.08),0 0 40px rgba(55,120,220,.05);animation:chibiFinanceSpin 32s linear infinite}
${t} #chibiSky .cs-finance-chibi::before,${t} #chibiSky .cs-finance-chibi::after{content:"";position:absolute;border-radius:50%;background:#ffd39f;box-shadow:0 0 14px rgba(255,181,98,.85)}
${t} #chibiSky .cs-finance-chibi::before{width:7px;height:7px;left:13%;top:17%}
${t} #chibiSky .cs-finance-chibi::after{width:6px;height:6px;right:17%;bottom:19%;background:#9fc7ff;box-shadow:0 0 14px rgba(105,171,255,.78)}
${t} #chibiSky .cs-solar{position:absolute;right:3.5%;top:4.5%;width:min(42vw,560px);height:min(42vw,560px);min-width:300px;min-height:300px;opacity:.98;will-change:transform;animation:chibiSolarDrift 10s ease-in-out infinite alternate}
${t} #chibiSky .cs-sun{position:absolute;left:50%;top:50%;width:98px;height:98px;border-radius:50%;transform:translate(-50%,-50%);background:radial-gradient(circle at 35% 35%,#fffdf2 0 10%,#ffe7a5 22%,#ffc35f 44%,#ff8d2d 68%,#b03a0b 100%);box-shadow:0 0 42px rgba(255,202,105,.76),0 0 116px rgba(255,133,39,.48),0 0 176px rgba(255,200,114,.36);animation:chibiSunPulse 1.9s ease-in-out infinite alternate}
${t} #chibiSky .cs-sun::before{content:"";position:absolute;inset:-26px;border-radius:50%;background:radial-gradient(circle,rgba(255,193,85,.3),rgba(255,165,67,.1) 48%,transparent 72%)}
${t} #chibiSky .cs-solar-ring{position:absolute;left:50%;top:50%;border:1px solid rgba(255,210,145,.22);border-radius:50%;transform:translate(-50%,-50%)}
${t} #chibiSky .cs-solar-ring.r1{width:144px;height:144px;animation:chibiSolarSpin 5.3s linear infinite}
${t} #chibiSky .cs-solar-ring.r2{width:214px;height:214px;animation:chibiSolarSpin 8.2s linear infinite reverse}
${t} #chibiSky .cs-solar-ring.r3{width:292px;height:292px;animation:chibiSolarSpin 12s linear infinite}
${t} #chibiSky .cs-solar-ring.r4{width:382px;height:382px;animation:chibiSolarSpin 16s linear infinite reverse}
${t} #chibiSky .cs-solar-ring.r5{width:470px;height:470px;animation:chibiSolarSpin 21s linear infinite}
${t} #chibiSky .cs-solar-ring.r6{width:540px;height:540px;animation:chibiSolarSpin 26s linear infinite reverse}
${t} #chibiSky .cs-chibier{position:absolute;left:50%;top:50%;border-radius:50%;transform:translate(-50%,-50%);box-shadow:inset -10px -12px 16px rgba(0,0,0,.45),inset 7px 7px 12px rgba(255,255,255,.12),0 0 18px rgba(255,255,255,.16)}
${t} #chibiSky .cs-solar-ring.r1 .cs-chibier{width:14px;height:14px;top:-1px;background:radial-gradient(circle at 35% 35%,#ffefd2 0 22%,#d8a86c 50%,#7f5231 78%,#261509 100%)}
${t} #chibiSky .cs-solar-ring.r2 .cs-chibier{width:20px;height:20px;top:-2px;background:radial-gradient(circle at 35% 35%,#ffe5b4 0 20%,#d89b4a 42%,#7a4526 74%,#23150d 100%)}
${t} #chibiSky .cs-solar-ring.r3 .cs-chibier{width:24px;height:24px;top:-4px;background:radial-gradient(circle at 35% 35%,#dff4ff 0 18%,#6ab2ff 38%,#2960a0 66%,#0d2144 100%)}
${t} #chibiSky .cs-solar-ring.r3 .cs-chibier::after{content:"";position:absolute;width:8px;height:8px;border-radius:50%;right:-10px;top:7px;background:radial-gradient(circle,#f1f6ff 0,#95bfff 48%,#24466c 100%);box-shadow:0 0 8px rgba(188,214,255,.35)}
${t} #chibiSky .cs-solar-ring.r4 .cs-chibier{width:18px;height:18px;top:-3px;background:radial-gradient(circle at 35% 35%,#ffd1bd 0 20%,#e07b56 42%,#863624 70%,#28110d 100%)}
${t} #chibiSky .cs-solar-ring.r5 .cs-chibier{width:36px;height:36px;top:-6px;background:radial-gradient(circle at 35% 35%,#ffefca 0 14%,#d0ad7b 26%,#8f6a43 52%,#403122 76%,#15110d 100%)}
${t} #chibiSky .cs-solar-ring.r5 .cs-chibier::after{content:"";position:absolute;left:-10px;right:-10px;top:14px;height:8px;border-radius:50%;border:1.5px solid rgba(232,214,173,.45);transform:rotate(-18deg);box-shadow:0 0 12px rgba(232,214,173,.18)}
${t} #chibiSky .cs-solar-ring.r6 .cs-chibier{width:26px;height:26px;top:-4px;background:radial-gradient(circle at 35% 35%,#dff8ff 0 15%,#76b9ff 34%,#3d67c7 60%,#132246 100%)}
${t} #chibiSky .cs-solar-ring.r6 .cs-chibier::before{content:"";position:absolute;inset:4px;border-radius:50%;border:1px dashed rgba(210,228,255,.22)}
@keyframes chibiDrift{from{transform:rotate(-2.6deg) scale(1.05) translate3d(0,0,0)}to{transform:rotate(3.2deg) scale(1.16) translate3d(-4.6%,3.4%,0)}}
@keyframes chibiGalaxyPulse{from{opacity:.84}to{opacity:1}}
@keyframes chibiTwinkle{from{opacity:.48}to{opacity:1}}
@keyframes chibiParallax{from{transform:translate3d(0,0,0)}to{transform:translate3d(-1180px,-720px,0)}}
@keyframes chibiGridSweep{from{transform:perspective(1200px) rotateX(73deg) translateY(12%) rotate(0deg)}to{transform:perspective(1200px) rotateX(73deg) translateY(12%) rotate(360deg)}}
@keyframes chibiRadarSweep{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
@keyframes chibiRadarFloat{from{transform:translate3d(0,-6px,0)}to{transform:translate3d(10px,7px,0)}}
@keyframes chibiDataSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
@keyframes chibiNodePulse{from{transform:scale(.9);opacity:.65}to{transform:scale(1.18);opacity:1}}
@keyframes chibiPlanetField{from{transform:translate3d(0,0,0) rotate(0deg)}to{transform:translate3d(-4.2%,3%,0) rotate(1.7deg)}}
@keyframes chibiPlanetBob{from{transform:translate3d(-5px,-12px,0)}to{transform:translate3d(12px,12px,0)}}
@keyframes chibiFinanceSpin{from{transform:translate(-50%,-50%) rotate(-8deg)}to{transform:translate(-50%,-50%) rotate(352deg)}}
@keyframes chibiSolarSpin{from{transform:translate(-50%,-50%) rotate(0deg)}to{transform:translate(-50%,-50%) rotate(360deg)}}
@keyframes chibiSunPulse{from{transform:translate(-50%,-50%) scale(.94)}to{transform:translate(-50%,-50%) scale(1.12)}}
@keyframes chibiSolarDrift{from{transform:translate3d(0,0,0) scale(.99)}to{transform:translate3d(-14px,12px,0) scale(1.04)}}
${t} #chibiSky :is(.cs-galaxy,.cs-stars,.cs-par,.cs-par-1,.cs-par-2,.cs-fin-grid,.cs-fin-radar,.cs-data-ring,.cs-planets,.cs-finance-chibi,.cs-solar,.cs-solar-ring,.cs-data-node,.cs-sun,.cs-planet){animation:none!important;transition:none!important}
@media (prefers-reduced-motion:reduce){${t} #chibiSky .cs-galaxy,${t} #chibiSky .cs-stars,${t} #chibiSky .cs-fintech,${t} #chibiSky .cs-fin-grid,${t} #chibiSky .cs-fin-radar,${t} #chibiSky .cs-data-ring,${t} #chibiSky .cs-planets,${t} #chibiSky .cs-solar,${t} #chibiSky .cs-solar-ring{animation:none!important}}
${t} #root{background:transparent!important;padding:12px 14px 12px 12px;gap:10px;position:relative;z-index:1}
${t} .body{background:transparent!important;gap:0;overflow:visible!important}
${t} .main{background:transparent!important}
${t} .request-workspace{background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0) 90px),rgba(9,14,26,.52) padding-box,var(--c-rim) border-box!important;
  border:1px solid transparent!important;border-radius:26px!important;padding:10px 12px 12px!important;box-shadow:var(--c-bevel),var(--c-lift)!important;
  -webkit-backdrop-filter:blur(14px) saturate(130%);backdrop-filter:blur(14px) saturate(130%)}
${t} .pane-res{box-shadow:var(--c-bevel),0 14px 36px rgba(0,0,0,.4)!important}

/* ---------- floating glass panels (with rim light) ---------- */
${t} .topbar,${t} .left-rail,${t} .side-body,${t} .right-rail,${t} .footbar,
${t} .chibi-card,${t} .pane-res{
  background:
    radial-gradient(520px circle at var(--mx,-999px) var(--my,-999px),rgba(255,170,100,.075),transparent 42%),
    var(--c-gloss),var(--c-grain),var(--c-glass) padding-box,
    radial-gradient(240px circle at var(--mx,-999px) var(--my,-999px),rgba(255,200,150,.95),rgba(192,132,252,.5) 30%,transparent 60%) border-box,
    conic-gradient(from var(--c-hue),rgba(255,122,26,.05),rgba(255,122,26,.45) 12%,rgba(192,132,252,.38) 28%,rgba(34,211,238,.38) 44%,rgba(255,122,26,.05) 60%,rgba(255,122,26,.05)) border-box,
    var(--c-rim) border-box!important;
  background-clip:padding-box,padding-box,padding-box,padding-box,padding-box,border-box,border-box,border-box!important;
  background-size:auto,auto,auto,160px 160px,auto,auto,auto,auto!important;
  animation:oHue 16s steps(64) infinite;
  border:1px solid transparent!important;border-radius:var(--c-radius)!important;
  box-shadow:var(--c-bevel),var(--c-lift)!important;
  -webkit-backdrop-filter:blur(14px) saturate(140%);backdrop-filter:blur(14px) saturate(140%);
}
/* ---------- top bar ---------- */
${t} .topbar{height:62px!important;padding:0 14px 0 16px!important;gap:12px!important;z-index:60}
${t} .logo{gap:12px}
${t} .brand-mark{width:40px!important;height:40px!important;border-radius:0!important;clip-path:none!important;box-shadow:none!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23ffc27a'/%3E%3Cstop offset='.45' stop-color='%23ff7a1a'/%3E%3Cstop offset='1' stop-color='%23b93c0a'/%3E%3C/linearGradient%3E%3ClinearGradient id='s' x1='0' y1='0' x2='0' y2='1'%3E%3Cstop offset='0' stop-color='%23fff' stop-opacity='.5'/%3E%3Cstop offset='.5' stop-color='%23fff' stop-opacity='.06'/%3E%3Cstop offset='.51' stop-color='%23fff' stop-opacity='0'/%3E%3C/linearGradient%3E%3CradialGradient id='p' cx='.35' cy='.3' r='.8'%3E%3Cstop offset='0' stop-color='%23fff'/%3E%3Cstop offset='.55' stop-color='%23ffe6cf'/%3E%3Cstop offset='1' stop-color='%23ffb27a'/%3E%3C/radialGradient%3E%3CclipPath id='h'%3E%3Cpath d='M24 3.5 41.8 13.8v20.4L24 44.5 6.2 34.2V13.8z'/%3E%3C/clipPath%3E%3CclipPath id='f'%3E%3Crect x='0' y='24.5' width='48' height='24'/%3E%3C/clipPath%3E%3C/defs%3E%3Cpath d='M24 3.5 41.8 13.8v20.4L24 44.5 6.2 34.2V13.8z' fill='url(%23g)' stroke='%23ffd9b5' stroke-opacity='.6' stroke-width='1.2' stroke-linejoin='round'/%3E%3Crect x='0' y='0' width='48' height='24' fill='url(%23s)' clip-path='url(%23h)'/%3E%3Cg transform='rotate(-22 24 24.5)'%3E%3Cellipse cx='24' cy='24.5' rx='15.5' ry='4.6' fill='none' stroke='%23fff' stroke-opacity='.45' stroke-width='1.6'/%3E%3C/g%3E%3Ccircle cx='24' cy='24.5' r='7' fill='url(%23p)'/%3E%3Cpath d='M19.2 22.6c1.8-.7 4.6-.9 7.4-.3' stroke='%23ff9a4d' stroke-opacity='.55' stroke-width='1.1' fill='none' stroke-linecap='round'/%3E%3Cg transform='rotate(-22 24 24.5)' clip-path='url(%23f)'%3E%3Cellipse cx='24' cy='24.5' rx='15.5' ry='4.6' fill='none' stroke='%23fff' stroke-width='1.9'/%3E%3C/g%3E%3Cpath d='M35.5 11.5l.9 2 2 .9-2 .9-.9 2-.9-2-2-.9 2-.9z' fill='%23fff'/%3E%3C/svg%3E") center/contain no-repeat!important;filter:drop-shadow(0 6px 14px rgba(255,122,26,.45)) drop-shadow(0 0 1px rgba(255,210,170,.6));transition:transform .3s cubic-bezier(.2,.8,.2,1),filter .3s}
${t} .brand-mark>svg{display:none!important}
${t} .logo:hover .brand-mark{transform:rotate(-8deg) scale(1.05);filter:drop-shadow(0 8px 20px rgba(255,122,26,.65)) drop-shadow(0 0 1px rgba(255,210,170,.8))}
${t} .left-rail .rail-cap{-webkit-box-reflect:below 3px linear-gradient(transparent 55%,rgba(255,255,255,.22))}

${t} .logo b{font-size:19px!important;font-weight:700!important;letter-spacing:-.015em;background:linear-gradient(180deg,#ffffff 30%,#ffd6b0);-webkit-background-clip:text;background-clip:text;color:transparent!important;text-shadow:none}
${t} .logo small{display:none!important}
${t} #modeBadge{border-radius:8px!important;padding:3px 9px!important;background:rgba(59,130,246,.12)!important;border:1px solid rgba(96,165,250,.55)!important;color:#8cc2ff!important;font-weight:600!important}
${t} .command-hint{flex:1 1 520px!important;max-width:560px;min-width:220px;height:40px!important;margin:0 auto!important;padding:0 10px 0 14px!important;border-radius:12px!important;justify-content:flex-start!important;gap:10px!important;
  background:rgba(8,13,25,.72)!important;border:1px solid var(--c-edge)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.04),inset 0 -8px 18px rgba(0,0,0,.25)!important;color:var(--fg3)!important}
${t} .command-hint:hover{border-color:rgba(255,138,48,.45)!important}
${t} .command-hint>span{font-size:0!important;flex:1;text-align:left}
${t} .command-hint>span::after{content:"Search requests, collections, or APIs\\2026";font-size:14px;color:var(--fg3);display:block!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${t} .command-hint>span{min-width:0;overflow:hidden}
${t} .studic-identity small,${t} .studic-identity b{white-space:nowrap}
${t} .command-hint kbd{margin-left:auto;background:rgba(255,255,255,.06)!important;border:1px solid var(--c-edge)!important;border-radius:6px!important;color:var(--fg2)!important;padding:2px 7px!important}
${t} .studic-identity,${t} .envbar{border-radius:12px!important;background:rgba(19,28,46,.8)!important;border:1px solid var(--c-edge)!important;box-shadow:var(--c-bevel)!important}
${t} .studic-identity{padding:4px 12px 4px 8px!important}
${t} .identity-chibi{background:rgba(43,212,107,.12)!important;border-color:rgba(43,212,107,.4)!important}
${t} .identity-chibi i{background:var(--ok)!important;box-shadow:0 0 10px var(--ok)!important}
${t} .studic-identity small,${t} .env-caption{color:var(--fg3)!important;letter-spacing:.06em}
${t} .offline-toggle{border-radius:12px!important;background:rgba(19,28,46,.6)!important;border:1px solid var(--c-edge)!important}
${t} .topbar .iconbtn{width:38px!important;height:38px!important;border-radius:12px!important;color:#c9d4e5!important}
${t} .topbar .iconbtn:hover{background:rgba(255,255,255,.06)!important;color:#fff!important}
${t} .bell-badge{background:var(--accent)!important;box-shadow:0 0 0 2px #0f1727,0 0 10px rgba(255,122,26,.7)!important}
${t} .acct-avatar{box-shadow:0 0 0 2px rgba(255,255,255,.15),0 0 0 4px rgba(255,122,26,.25)!important}

/* ---------- navigation rail (labelled, like a dock) ---------- */
${t} #leftSidebar{background:transparent!important;gap:10px;overflow:visible!important;min-width:86px!important;position:relative}
${t} .left-rail{width:76px!important;min-width:76px!important;padding:10px 6px 12px!important;gap:6px!important;height:calc(100% - 104px);align-self:flex-start}
${t} .left-rail .rail-cap{width:42px!important;height:42px!important;border-radius:12px!important;margin:2px 0 8px;background:var(--c-orange-grad)!important;color:#fff!important;font-weight:800;box-shadow:0 6px 18px rgba(255,122,26,.35),inset 0 1px 0 rgba(255,255,255,.35)!important}
${t} .left-rail>button{width:64px!important;height:60px!important;border-radius:14px!important;display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:5px;color:#aab6c9!important;transition:background .15s,color .15s}
${t} .left-rail>button svg{width:21px;height:21px}
${t} .left-rail>button::after{content:attr(data-chibi-label);font:500 11px/1.1 var(--sans);letter-spacing:.01em;max-width:62px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${t} .left-rail>button:hover{background:rgba(255,255,255,.05)!important;color:#fff!important}
${t} .left-rail>button.active{color:#e45aa1!important;background:linear-gradient(180deg,rgba(255,122,26,.30),rgba(255,122,26,.10))!important;box-shadow:inset 0 1px 0 rgba(255,190,130,.35),inset 0 0 0 1px rgba(255,138,48,.45),0 8px 22px rgba(255,122,26,.22)!important}
${t} .left-rail>button.active::before{display:none!important}
${t} .chibi-tagline{display:block;position:absolute;left:4px;bottom:0;width:84px;pointer-events:none;font:600 15px/1.2 var(--sans);color:#e9eff9;letter-spacing:-.01em;text-shadow:0 2px 12px rgba(0,0,0,.6)}
${t} .chibi-tagline b{display:block;color:var(--accent);font-weight:800}
${t} .side-body{margin-left:0;padding:10px 8px!important;overflow:auto}
${t} .side-head{flex-wrap:nowrap!important;white-space:nowrap;gap:8px;padding:6px 6px 10px!important;font-size:14px!important;font-weight:600!important;color:#f2f6fc!important;text-transform:none!important;letter-spacing:0!important;border-bottom:1px solid var(--c-edge);margin-bottom:8px}
${t} .side-head>span:first-child::before{content:"";display:inline-block;width:16px;height:14px;margin-right:9px;vertical-align:-2px;background:var(--accent);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'/%3E%3C/svg%3E") center/contain no-repeat}
${t} .side-search{margin:0 4px 10px!important;border-radius:10px!important;background:rgba(8,13,25,.7)!important;border:1px solid var(--c-edge)!important;height:36px}
${t} .side-body .node{border-radius:9px!important;min-height:30px;color:#d5deeb}
${t} .side-body .node:hover{background:rgba(255,255,255,.045)!important}
${t} .side-body .node.active,${t} .side-body .node.sel,${t} .side-body .node.selected{background:linear-gradient(90deg,rgba(59,130,246,.16),rgba(59,130,246,.06))!important;box-shadow:inset 2px 0 0 #60a5fa}
${t} .side-body .children{border-left:1px solid rgba(148,163,184,.14)!important;margin-left:13px!important;padding-left:4px!important}
${t} .side-body .children>.node{padding-left:calc(10px + var(--d,0) * 16px)!important}
${t} .side-body .node>.caret{width:14px;flex:none}
${t} .side-body .meth{font-weight:700!important;letter-spacing:.02em}
${t} .env-node.active{background:linear-gradient(90deg,rgba(43,212,107,.14),rgba(43,212,107,.04))!important}

/* ---------- request tabs ---------- */
${t} .tabstrip-row{background:transparent!important;border:0!important;height:52px!important;min-height:52px!important;padding:0!important;align-items:flex-end!important;overflow:visible!important;z-index:60!important}
${t} .tabstrip{gap:4px!important;padding:0 16px 0 0!important;align-items:flex-end!important;height:100%;overflow-y:visible!important}
${t} .rtab{height:44px!important;margin-bottom:0!important;border-radius:16px 16px 0 0!important;padding:0 16px!important;gap:10px!important;min-width:190px;position:relative;
  background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,0) 20px),rgba(10,16,28,.88)!important;border:1px solid rgba(148,163,184,.12)!important;border-bottom:0!important;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.05)!important;color:#b8c4d6!important;font-size:14px!important}
${t} .rtab .tname{font-weight:500}
${t} .rtab:hover{background:rgba(24,35,58,.85)!important}
${t} .rtab.active{height:50px!important;margin-bottom:-1px!important;border-radius:16px 16px 0 0!important;border-color:rgba(160,178,205,.26)!important;border-bottom:0!important;z-index:4;
  background:radial-gradient(160px 46px at 0 0,rgba(255,122,26,.22),transparent 70%),linear-gradient(180deg,rgba(255,255,255,.09),rgba(255,255,255,.02) 24px,rgba(255,255,255,0) 25px),var(--c-card-top)!important;
  color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 1px 1px 0 rgba(255,150,70,.35),-8px -8px 22px -12px rgba(255,122,26,.75)!important}
${t} .rtab.active .tname{font-weight:600}
${t} .rtab .dirty{width:9px!important;height:9px!important}
${t} .rtab.active:first-child::before{display:none!important}
${t} .request-workspace.c-first-active>.chibi-crumbs,${t} .request-workspace.c-first-active>#specialPane,${t} .request-workspace.c-first-active #specialPane{border-top-left-radius:0!important}
${t} .rtab.active::before,${t} .rtab.active::after{content:""!important;display:block!important;position:absolute!important;bottom:0!important;top:auto!important;width:14px!important;height:14px!important;border:0!important;opacity:1!important;box-shadow:none!important;pointer-events:none;
  background:radial-gradient(circle at 0 0,transparent 13.5px,var(--c-card-top) 14px)!important;left:-14px!important;right:auto!important;transform:none!important}
${t} .rtab.active::after{left:auto!important;right:-14px!important;background:radial-gradient(circle at 100% 0,transparent 13.5px,var(--c-card-top) 14px)!important}
${t} .rtab .meth{font-weight:700!important;font-size:11px!important}
${t} .rtab .dirty{background:var(--accent)!important;box-shadow:0 0 8px rgba(255,122,26,.8)!important}
${t} .newtab,${t} .tab-overflow-btn{width:38px!important;height:38px!important;margin-bottom:6px!important;border-radius:12px!important;background:var(--c-gloss-btn),rgba(15,23,39,.72)!important;border:1px solid var(--c-edge)!important;color:#c9d4e5!important;align-self:flex-end!important}
${t} .tab-overflow{align-self:flex-end;position:relative!important;z-index:80!important}
${t} .tab-overflow.open{z-index:120!important}
${t} .tab-overflow-menu{z-index:140!important;min-width:320px!important}
${t} .request-workspace,${t} .tabstrip{overflow:visible!important}

/* ---------- request card: breadcrumb + URL bar + tabs + editor ---------- */
${t} .chibi-crumbs,${t} .urlbar,${t} .resolved,${t} .pane-req{background:var(--c-card-body)!important;border-left:1px solid var(--c-edge)!important;border-right:1px solid var(--c-edge)!important;-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}
${t} .chibi-crumbs{display:flex;align-items:center;gap:16px;padding:18px 20px 8px;border-top:1px solid rgba(148,163,184,.2)!important;border-radius:var(--c-radius) var(--c-radius) 0 0;background:linear-gradient(180deg,var(--c-card-top),var(--c-card-body))!important;position:relative;z-index:1}
${t} .chibi-crumbs::before{content:"";position:absolute;inset:0;border-radius:var(--c-radius) var(--c-radius) 0 0;background:var(--c-streak);pointer-events:none}
${t} .chibi-crumbs .oc-ico{flex:none;width:34px;height:34px;border-radius:8px;display:grid;place-items:center;border:1px solid var(--c-edge);background:rgba(255,255,255,.03);color:#9fb0c8}
${t} .chibi-crumbs .oc-path{font-size:14.5px;color:#9fb0c8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${t} .chibi-crumbs .oc-path b{color:#f3f7fd;font-weight:700;font-size:16px}
${t} .chibi-crumbs .oc-path i{font-style:normal;margin:0 7px;color:#56657d}
${t} .chibi-crumbs .oc-desc{font-size:13px;color:#8b99af;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${t} .urlbar{padding:12px 16px 10px!important;gap:10px!important}
${t} .request-workspace:not(.c-has-crumbs) .urlbar{border-top:1px solid rgba(255,255,255,.12)!important;border-radius:var(--c-radius) var(--c-radius) 0 0}
${t} .urlwrap{height:50px!important;border-radius:12px!important;background:rgba(8,13,25,.72)!important;border:1px solid var(--c-edge)!important;box-shadow:inset 0 2px 10px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.03)!important}
${t} .urlwrap:focus-within{border-color:rgba(255,138,48,.55)!important;box-shadow:0 0 0 3px rgba(255,122,26,.14),inset 0 2px 10px rgba(0,0,0,.35)!important}
${t} #methodPicker{margin:-1px 0 -1px -1px;align-self:stretch;display:flex;width:auto!important;min-width:0!important;flex:none!important}
${t} .urlwrap .method-arrow{border-color:#c8d3e3!important;opacity:.9}
${t} .url-edit{margin-left:6px}
${t} #methodButton{height:auto!important;min-height:50px;min-width:170px!important;padding:0 18px!important;font-size:17px!important;font-weight:700!important;letter-spacing:.02em;
  border:1px solid rgba(160,178,205,.22)!important;border-radius:12px!important;background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.015) 50%,rgba(0,0,0,.05) 51%),rgba(24,34,54,.95)!important;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 6px 16px rgba(0,0,0,.4)!important;justify-content:space-between!important}
${t} .envbar{padding:4px 4px 4px 12px!important;gap:8px!important;height:46px}
${t} #envButton{height:36px!important;min-width:150px!important;padding:0 12px!important;border-radius:10px!important;font-weight:600!important}
${t} .urlwrap .url,${t} .urlwrap .url-hl{font-family:var(--sans)!important;font-size:16.5px!important;font-weight:500!important;letter-spacing:.005em;line-height:1.35!important}
${t} .urlwrap .url-hl{color:#eef3fb!important}
${t} #send,${t} .send-button{height:48px!important;min-width:150px!important;padding:0 26px!important;border-radius:12px!important;font-size:16px!important;font-weight:700!important;color:#fff!important;border:1px solid rgba(255,190,130,.55)!important;
  background:var(--c-gloss-btn),var(--c-orange-grad)!important;box-shadow:inset 0 1px 0 rgba(255,230,200,.55),inset 0 -2px 0 rgba(150,50,0,.35),0 10px 28px rgba(255,110,20,.45),0 0 0 1px rgba(255,122,26,.25)!important;text-shadow:0 1px 1px rgba(120,40,0,.4);
  -webkit-box-reflect:below 4px linear-gradient(transparent 58%,rgba(255,255,255,.18))}
${t} #send:hover{filter:brightness(1.07)}
${t} #send:active{transform:translateY(1px)}
${t} .urlbar .btn:not(#send):not(.primary),${t} .urlbar .iconbtn{height:40px!important;border-radius:11px!important;background:var(--c-gloss-btn),rgba(22,32,52,.85)!important;border:1px solid var(--c-edge)!important;box-shadow:var(--c-bevel)!important;color:#dbe4f2!important}
${t} .resolved{padding:0 18px 6px!important;height:auto!important;min-height:0}
${t} .resolved input.env-inline{background:rgba(45,212,191,.08)!important;border:1px solid rgba(45,212,191,.35)!important;border-radius:8px!important;box-shadow:none!important;height:24px}
${t} .pane-req{border-bottom:1px solid var(--c-edge)!important;border-radius:0 0 var(--c-radius) var(--c-radius)!important;box-shadow:0 22px 50px rgba(0,0,0,.45)!important;margin:0!important;padding:0 6px 8px}
${t} .splitter{height:12px!important;background:transparent!important;border:0!important}
${t} .splitter::after{background:transparent!important}
${t} .splitter::before{content:"";width:54px;height:4px;border-radius:4px;background:rgba(148,163,184,.28);box-shadow:inset 0 1px 0 rgba(255,255,255,.1)}
${t} .splitter:hover::before{background:var(--accent);box-shadow:0 0 12px rgba(255,122,26,.6)}

/* sub tabs: underline style (request + response) */
${t} #reqTabs,${t} #resTabs{gap:14px!important;border-bottom:1px solid var(--c-edge)!important;padding:0 14px!important}
${t} #reqTabs{overflow-x:auto!important;overflow-y:hidden!important;scrollbar-width:none!important;-ms-overflow-style:none!important;scrollbar-gutter:auto!important}
${t} #reqTabs::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}
${t} #reqTabs .subtab{font-size:15px!important}
${t} #reqTabs .subtab .cnt{text-shadow:0 0 10px rgba(43,212,107,.6)}
${t} #reqTabs .subtab,${t} #resTabs .subtab{height:48px!important;padding:0 16px!important;border-radius:0!important;background:transparent!important;border:0!important;box-shadow:none!important;color:#a9b6c9!important;font-size:14px!important;position:relative}
${t} #reqTabs .subtab:hover,${t} #resTabs .subtab:hover{color:#fff!important}
${t} #reqTabs .subtab.active,${t} #resTabs .subtab.active{color:#fff!important;font-weight:600}
${t} #reqTabs .subtab.active::after,${t} #resTabs .subtab.active::after{content:"";position:absolute;left:6px;right:6px;bottom:-1px;height:3px;border-radius:3px;background:linear-gradient(90deg,#a98cff,#ff6a0f);box-shadow:0 0 14px rgba(255,122,26,.85),0 0 4px rgba(255,160,90,.9)}
${t} .subtab .cnt{color:var(--ok)!important;background:transparent!important;font-weight:600}
${t} .subtabs .subtab{border-radius:9px!important}
${t} .subtabs .subtab.active{background:rgba(255,255,255,.07)!important;box-shadow:inset 0 0 0 1px var(--c-edge)!important}

/* tables */
${t} .pane-req>#reqPanel{margin:12px 14px 14px!important;padding:14px 14px 16px!important;border:1px solid rgba(148,163,184,.12)!important;border-radius:18px!important;
  background:linear-gradient(180deg,rgba(255,255,255,.03),rgba(255,255,255,0) 44px),rgba(6,10,20,.38)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.04),inset 0 10px 30px rgba(0,0,0,.18)!important}
${t} #reqPanel>.side-head{background:transparent!important;border:0!important;margin:0 0 10px!important;padding:0 2px!important;font-size:16px!important;font-weight:600!important;text-transform:capitalize!important;color:#e3eaf5!important;letter-spacing:0!important}
${t} #reqPanel>.side-head::before{display:none!important}
${t} table.kv,${t} .kv-table,${t} .t-inline-table{border-collapse:separate!important;border-spacing:0!important;border:1px solid var(--c-edge)!important;border-radius:12px!important;overflow:hidden;background:rgba(8,13,25,.35)!important}
${t} table.kv th{background:rgba(255,255,255,.035)!important;color:#aab7ca!important;font-weight:500!important;font-size:13px!important;height:38px;border-color:var(--c-edge)!important}
${t} table.kv td{border-color:var(--c-edge)!important;height:34px}
${t} .cookie-table-wrap{overflow:auto!important;max-width:100%!important}
${t} table.kv.cookietbl{table-layout:fixed!important;min-width:1180px!important}
${t} table.kv.cookietbl th{position:relative!important}
${t} table.kv.cookietbl td{padding:8px!important;white-space:normal!important;overflow-wrap:anywhere!important;word-break:break-word!important;vertical-align:top!important}
${t} table.kv.cookietbl td.cookie-flag{white-space:nowrap!important;text-align:center!important}
${t} .cookie-table-resize-handle{position:absolute!important;top:0!important;right:-4px!important;width:8px!important;height:100%!important;cursor:col-resize!important;z-index:5!important}
${t} .cookie-table-resize-handle:hover,${t} .cookie-table-resize-handle.dragging{background:var(--accent)!important;opacity:.7!important}
${t} table.kv input{color:#e7eef9!important}
${t} .section-title,${t} .panel-title,${t} #reqPanel .hint.upper{color:#dfe7f3!important}

/* ---------- response card ---------- */
${t} .pane-res{margin:0!important;border-top:1px solid transparent!important}
${t} .res-head{min-height:56px;padding:0 10px!important;border-bottom:1px solid var(--c-edge)!important;background:transparent!important}
${t} #resTabs{border-bottom:0!important}
${t} #resStat .pill{background:rgba(43,212,107,.12)!important;border:1px solid rgba(43,212,107,.35)!important;padding:5px 12px 5px 10px!important}
${t} #resStat .pill::before{content:"";display:inline-block;width:9px;height:9px;border-radius:50%;background:currentColor;margin-right:7px;box-shadow:0 0 10px currentColor;vertical-align:0}
${t} #resStat{color:#c5d0e0!important;font-size:13px!important}
${t} #resStat b{color:#fff!important}
${t} .res-toolbar{border-bottom:0!important;padding:10px 14px!important;background:transparent!important}
${t} .viewsel{background:rgba(8,13,25,.7)!important;border:1px solid var(--c-edge)!important;border-radius:11px!important;padding:3px!important}
${t} .viewsel button{border-radius:8px!important;height:32px;padding:0 16px!important;color:#a9b6c9!important;font-size:13px!important}
${t} .viewsel button.active{background:var(--c-gloss-btn),linear-gradient(180deg,rgba(55,70,100,.9),rgba(35,48,74,.9))!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 2px 6px rgba(0,0,0,.35)!important}
${t} #resPanel .code,${t} #resPanel pre,${t} .res-body,${t} #resPanel > .res-tree{background:rgba(6,10,20,.55)!important;border:1px solid var(--c-edge)!important;border-radius:12px!important}
${t} .code .ln,${t} .code .gutter,${t} .line-no{color:#4f5e76!important}
${t} .aew-dock,${t} #aewTestDock{background:rgba(12,19,33,.9)!important;border-left:1px solid var(--c-edge)!important}

/* ---------- buttons, inputs, menus ---------- */
${t} .btn,${t} button.mini{border-radius:10px!important;background:var(--c-gloss-btn),rgba(24,35,57,.85)!important;border:1px solid var(--c-edge)!important;color:#dbe4f2!important;box-shadow:var(--c-bevel)!important}
${t} .btn:hover,${t} button.mini:hover{background:rgba(34,48,76,.95)!important;color:#fff!important}
${t} .btn.primary,${t} button.primary,${t} .mini.on{background:var(--c-gloss-btn),var(--c-orange-grad)!important;border-color:rgba(255,190,130,.55)!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,230,200,.5),0 6px 18px rgba(255,110,20,.35)!important}
${t} .linkbtn{color:var(--accent)!important}
${t} .side-head :is(.linkbtn[data-aew-ico],#importCol,#flowSidebarImport,#newCol,#envSidebarAdd,#flowSidebarAdd,#knowledgeSidebarAdd){color:#c9d4e5!important;background:var(--c-gloss-btn),rgba(22,32,52,.85)!important;border:1px solid var(--c-edge)!important;box-shadow:var(--c-bevel)!important}
${t} .side-head :is(.linkbtn[data-aew-ico],#importCol,#flowSidebarImport,#newCol,#envSidebarAdd,#flowSidebarAdd,#knowledgeSidebarAdd):hover{color:#ffb070!important;border-color:rgba(255,138,48,.55)!important;box-shadow:0 0 14px rgba(255,122,26,.3),var(--c-bevel)!important}
${t} #resMenu:hover{color:#ffb070!important}
${t} :is(input.field,input.inp,.inp,select.sel,select.field,.cselect-btn,#envButton,.srch,textarea.raw,textarea.field,.side-search,.modal input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.modal select:not(:where([data-aew-plain])),.modal textarea:not(:where([data-aew-plain])),.engineering-overlay input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea,#specialPane input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),#specialPane select,#aewTestDock input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),#aewTestDock textarea){
  background:linear-gradient(180deg,rgba(0,0,0,.18),rgba(255,255,255,.012)),var(--c-field)!important;border:1px solid var(--c-field-edge)!important;border-radius:10px!important;
  box-shadow:inset 0 2px 6px rgba(0,0,0,.4),inset 0 1px 0 rgba(0,0,0,.2),0 1px 0 rgba(255,255,255,.04)!important;color:#e9eff9!important;outline:none!important;transition:border-color .15s,box-shadow .15s}
${t} :is(input.field,input.inp,.inp,select.sel,select.field,.cselect-btn,#envButton,.srch,.modal input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.modal select:not(:where([data-aew-plain])),.engineering-overlay input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.engineering-overlay select){min-height:36px}
${t} :is(input.field,input.inp,.inp,select.sel,.cselect-btn,#envButton,.srch,textarea.raw,.side-search,.modal input:not(:where([data-aew-plain])),.modal select:not(:where([data-aew-plain])),.modal textarea:not(:where([data-aew-plain]))):hover{border-color:rgba(148,163,184,.3)!important}
${t} :is(input.field,input.inp,.inp,select.sel,.cselect-btn,#envButton,.srch,textarea.raw,.modal input:not(:where([data-aew-plain])),.modal select:not(:where([data-aew-plain])),.modal textarea:not(:where([data-aew-plain]))):focus,${t} .side-search:focus-within,${t} .cselect.open>.cselect-btn,${t} .cselect-btn[aria-expanded="true"],${t} #envButton[aria-expanded="true"]{
  border-color:rgba(255,138,48,.65)!important;box-shadow:0 0 0 3px rgba(255,122,26,.16),inset 0 2px 6px rgba(0,0,0,.4)!important}
${t} .cselect{background:transparent!important;border:0!important;padding:0!important}
${t} .res-toolbar .cselect,${t} .res-toolbar .srch{background:transparent!important;border:0!important;box-shadow:none!important}
${t} .res-toolbar .cselect>.cselect-btn,${t} .res-toolbar .srch{height:36px!important;min-height:36px}
${t} .side-search input:not(:where([data-aew-plain])){background:transparent!important;border:0!important;box-shadow:none!important}
${t} .editor textarea.raw,${t} td input,${t} td textarea,${t} td select,${t} .urlwrap input,${t} .code textarea{background:transparent!important;border:0!important;box-shadow:none!important;border-radius:0!important}
${t} td:focus-within{box-shadow:inset 0 0 0 1px rgba(255,138,48,.55)}
${t} .method-menu,${t} .cselect-menu,${t} .theme-menu,${t} #themeMenu,${t} .acct-menu,${t} .bell-panel,${t} .tab-overflow-menu,${t} .ctx-menu,${t} .aew-more-menu,${t} .dropdown-menu{
  background:linear-gradient(180deg,rgba(24,34,55,.97),rgba(14,21,36,.97)) padding-box,var(--c-rim) border-box!important;border:1px solid transparent!important;border-radius:14px!important;box-shadow:0 24px 60px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.06)!important;-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px)}
${t} .method-option,${t} .cselect-opt,${t} .theme-opt{border-radius:9px!important}
${t} .method-option:hover,${t} .cselect-opt:hover,${t} .theme-opt:hover{background:rgba(255,255,255,.06)!important}
${t} .theme-opt.active{background:rgba(255,122,26,.14)!important}
${t} input[type="checkbox"]:checked{background:#3b82f6!important;border-color:#3b82f6!important}

/* ---------- modal / overlays ---------- */
${t} .overlay{background:rgba(3,6,14,.62)!important;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
${t} .modal,${t} .cmdk,${t} .engineering-overlay>div:first-child,${t} #aewProModal>div,${t} .aew-help>div{
  background:linear-gradient(180deg,rgba(22,31,50,.97),rgba(11,17,30,.97)) padding-box,var(--c-rim) border-box!important;border:1px solid transparent!important;border-radius:20px!important;
  box-shadow:0 40px 110px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.07)!important}
${t} .modal .mhead,${t} .modal-head,${t} .modal header{border-bottom:1px solid var(--c-edge)!important}
${t} .modal .mfoot,${t} .modal-foot,${t} .modal footer{border-top:1px solid var(--c-edge)!important;background:rgba(255,255,255,.02)!important}

/* ---------- right rail ---------- */
${t} .right-sidebar{background:transparent!important;border:0!important;margin-left:10px;overflow:visible!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;min-width:56px!important}
${t} .right-rail{width:56px!important;min-width:56px!important;padding:10px 0!important;gap:6px!important}
${t} .right-rail button{width:40px!important;height:40px!important;border-radius:12px!important;color:#aab6c9!important}
${t} .right-rail button:hover{background:rgba(255,255,255,.06)!important;color:#fff!important}
${t} .right-rail button.active{color:#e45aa1!important;background:rgba(255,122,26,.16)!important;box-shadow:inset 0 0 0 1px rgba(255,138,48,.4)!important}
${t} .rail-chibi{background:var(--c-orange-grad)!important;border-radius:12px!important;color:#fff!important}
${t} .right-sidebar.open{background:var(--c-glass)!important;border-radius:var(--c-radius)!important}
${t} .side-splitter,${t} .right-splitter{width:10px!important;background:transparent!important;border:0!important}

/* ---------- console footer ---------- */
${t} .footbar{margin-top:0;overflow:hidden;position:relative}
${t} .foot-drag{background:transparent!important}
${t} .foot-tabs{height:44px!important;padding:0 14px!important;gap:6px!important;border-bottom:1px solid var(--c-edge)}
${t} .foot-tabs>button[data-foot]{height:44px;padding:0 12px!important;color:#a9b6c9!important;font-size:13.5px;position:relative;background:transparent!important;border:0!important}
${t} .foot-tabs>button[data-foot].active{color:#fff!important;font-weight:600}
${t} .foot-tabs>button[data-foot].active::after{content:"";position:absolute;left:10px;right:10px;bottom:-1px;height:2px;border-radius:2px;background:var(--accent);box-shadow:0 0 12px rgba(255,122,26,.8)}
${t} .foot-body{background:transparent!important;font-family:var(--mono);font-size:12.5px}
${t} .foot-body .clog,${t} .foot-body .log-row,${t} .foot-body>div{border-color:rgba(148,163,184,.08)!important}
${t} .footbar::after{content:"\\201C Better APIs\\A build a brighter tomorrow.\\201D";white-space:pre;position:absolute;right:26px;bottom:14px;font:italic 500 12.5px/1.45 var(--sans);color:#aebbd0;opacity:.85;pointer-events:none;border-bottom:2px solid var(--accent);padding-bottom:4px}
${t} .footbar:not(.aew-chibi-tall)::after{display:none}

/* ---------- AI dock, flows, engineering, toasts, tooltips ---------- */
${t} .flow-toolbar-inner{background:var(--c-glass) padding-box,var(--c-rim) border-box!important;border:1px solid transparent!important;border-radius:16px!important;box-shadow:var(--c-lift)!important}
${t} #specialPane{background:var(--c-streak),linear-gradient(180deg,var(--c-card-top),rgba(10,16,29,.9) 140px)!important;border:1px solid rgba(148,163,184,.2)!important;border-radius:var(--c-radius)!important;overflow:hidden;box-shadow:var(--c-lift)!important}
${t} .flow-head{background:transparent!important;border-bottom:1px solid var(--c-edge)!important}
${t} .flow-settings{border-bottom:1px solid var(--c-edge)!important;background:transparent!important}
${t} .flow-canvas,${t} .fc-canvas{background-color:transparent!important;background-image:radial-gradient(rgba(148,163,184,.16) 1px,transparent 1px)!important;background-size:22px 22px!important}
${t} .aew-toast{background:linear-gradient(180deg,rgba(24,34,55,.97),rgba(14,21,36,.97))!important;border-color:var(--c-edge)!important;border-radius:14px!important}
${t} #aewTip{background:#18233a!important;border-color:rgba(148,163,184,.22)!important;border-radius:8px!important}
${t} .engineering-overlay{background:rgba(3,6,14,.6)!important}
${t} ::-webkit-scrollbar-thumb{background:rgba(148,163,184,.28);background-clip:content-box}
${t} ::selection{background:rgba(255,122,26,.35)}

/* ---------- responsive: large \u2192 small ---------- */
@media (max-width:1400px){
  ${t} .command-hint{flex-basis:360px!important}
  ${t} .rtab{min-width:120px}
}
@media (max-width:1200px){
  ${t} #root{padding:8px;gap:8px}
  ${t} .left-rail{width:64px!important;min-width:64px!important;height:100%}
  ${t} #leftSidebar{min-width:70px!important}
  ${t} .left-rail>button{width:54px!important;height:54px!important}
  ${t} .left-rail>button::after{font-size:10px}
  ${t} .chibi-tagline{display:none}
  ${t} .command-hint>span::after{content:"Search\\2026"}
  ${t} .side-head{font-size:13px!important}
  ${t} .rtab{min-width:140px;padding:0 12px!important}
  ${t} #reqTabs{gap:4px!important}
  ${t} #send{min-width:110px!important}
  ${t} #methodButton{min-width:112px!important;font-size:15px!important}
}
@media (max-width:900px){
  ${t} .left-rail>button::after{display:none}
  ${t} .left-rail{width:52px!important;min-width:52px!important}
  ${t} #leftSidebar{min-width:58px!important}
  ${t} .left-rail>button{width:40px!important;height:40px!important}
  ${t} .chibi-crumbs .oc-desc{display:none}
  ${t} .rtab{min-width:0}
}

/* ===================== V52.3 \u2014 "advanced" interaction layer ===================== */
@property --c-angle{syntax:'<angle>';inherits:false;initial-value:0deg}
@keyframes oAngle{to{--c-angle:360deg}}
@keyframes oSpin{to{transform:rotate(360deg)}}
@keyframes oScan{from{background-position:-40% 0}to{background-position:140% 0}}
@keyframes oSheen{from{transform:translateX(-120%) skewX(-18deg)}to{transform:translateX(220%) skewX(-18deg)}}
@keyframes oEnter{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes oPulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,currentColor 55%,transparent)}100%{box-shadow:0 0 0 14px transparent}}
@keyframes oLive{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.8)}}
@keyframes oShimmerText{from{background-position:200% 0}to{background-position:-200% 0}}

${t} .request-workspace{background:
    radial-gradient(640px circle at var(--mx,-999px) var(--my,-999px),rgba(255,170,100,.05),transparent 45%),
    linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0) 90px),var(--c-grain),var(--c-frame-tint,rgba(9,14,26,.52)) padding-box,
    radial-gradient(300px circle at var(--mx,-999px) var(--my,-999px),rgba(255,160,80,.75),transparent 60%) border-box,
    var(--c-rim) border-box!important;
  background-clip:padding-box,padding-box,padding-box,padding-box,border-box,border-box!important;
  background-size:auto,auto,160px 160px,auto,auto,auto!important}

/* crisp numerals everywhere numbers move */
${t} #resStat,${t} #resStat b,${t} .foot-body,${t} .rtab .meth,${t} .cnt,${t} .aew-last-run{font-variant-numeric:tabular-nums}

/* URL field + command palette: rotating light along the border while focused */
${t} .urlwrap:focus-within,${t} .cmdk-input:focus,${t} .cmdk input:focus{
  border-color:transparent!important;
  background:linear-gradient(rgba(7,12,23,.92),rgba(7,12,23,.92)) padding-box,
    conic-gradient(from var(--c-angle),rgba(255,122,26,.08),#ff78b6 12%,#ffe1ef 16%,#ff78b6 20%,rgba(148,163,184,.25) 38%,rgba(34,211,238,.35) 62%,rgba(148,163,184,.25) 80%,rgba(255,122,26,.08)) border-box!important;
  animation:oAngle 4.5s linear infinite;box-shadow:0 0 0 4px rgba(255,122,26,.10),0 0 28px rgba(255,122,26,.18),inset 0 2px 10px rgba(0,0,0,.35)!important}

/* Send: light sweep on hover, press depth */
${t} #send{position:relative;overflow:hidden;transition:transform .12s,filter .15s,box-shadow .2s}
${t} #send::after{content:"";position:absolute;top:-20%;bottom:-20%;left:0;width:38%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);transform:translateX(-120%) skewX(-18deg);pointer-events:none}
${t} #send:hover::after{animation:oSheen .9s cubic-bezier(.3,.6,.2,1)}
${t} #send:hover{box-shadow:inset 0 1px 0 rgba(255,230,200,.6),inset 0 -2px 0 rgba(150,50,0,.35),0 14px 36px rgba(255,110,20,.6),0 0 0 1px rgba(255,160,80,.5)!important}
${t} #send:active{transform:translateY(1px) scale(.985)}
${t} #cancelSend{height:48px!important;border-radius:12px!important;background:var(--c-gloss-btn),linear-gradient(180deg,#ff5f57,#d8342b)!important;border:1px solid rgba(255,160,150,.5)!important;color:#fff!important;box-shadow:0 10px 26px rgba(240,72,62,.4)!important}

/* AI actions: living gradient border */
${t} #aewAiDebug,${t} #aewAiTests{border-color:transparent!important;
  background:var(--c-gloss-btn),linear-gradient(rgba(20,29,48,.96),rgba(20,29,48,.96)) padding-box,conic-gradient(from var(--c-angle),#ff78b6,#c084fc,#22d3ee,#ff78b6) border-box!important;
  animation:oAngle 6s linear infinite}
${t} #aewAiDebug:hover,${t} #aewAiTests:hover{box-shadow:0 0 18px rgba(192,132,252,.35),0 0 8px rgba(255,122,26,.35)!important}

/* buttons, tabs, rail: lift + glow micrc-interactions */
${t} .btn,${t} button.mini,${t} .rtab,${t} .left-rail>button,${t} .right-rail button,${t} .topbar .iconbtn{transition:transform .14s cubic-bezier(.2,.8,.2,1),box-shadow .2s,background-color .2s,color .15s,filter .2s}
${t} .btn:hover:not(:disabled),${t} button.mini:hover:not(:disabled){transform:translateY(-1px);box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 8px 18px rgba(0,0,0,.35),0 0 0 1px rgba(255,160,80,.25)!important}
${t} .btn:active,${t} button.mini:active{transform:translateY(0) scale(.98)}
${t} .left-rail>button svg,${t} .right-rail button svg{transition:transform .2s cubic-bezier(.2,.8,.2,1),filter .2s}
${t} .left-rail>button:hover svg,${t} .right-rail button:hover svg{transform:translateY(-1px) scale(1.08);filter:drop-shadow(0 0 6px rgba(255,160,80,.55))}
${t} .left-rail>button.active svg{filter:drop-shadow(0 0 8px rgba(255,122,26,.8))}
${t} .rtab:not(.active):hover{background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,0) 20px),rgba(16,24,40,.92)!important;color:#fff!important}

/* sliding ink bar under the active sub-tab (replaces the per-tab underline) */
${t} #reqTabs,${t} #resTabs{position:relative}
${t} .c-inked>.subtab.active::after{display:none!important}
${t} .c-ink{position:absolute;bottom:-1px;left:0;height:3px;width:0;border-radius:3px;pointer-events:none;z-index:2;
  background:linear-gradient(90deg,#a98cff,#ff6a0f);box-shadow:0 0 14px rgba(255,122,26,.85),0 0 4px rgba(255,160,90,.9);
  transition:left .32s cubic-bezier(.2,.8,.2,1),width .32s cubic-bezier(.2,.8,.2,1)}
${t} .c-ink::after{content:"";position:absolute;left:50%;top:-10px;width:70%;height:12px;transform:translateX(-50%);background:radial-gradient(closest-side,rgba(255,140,60,.35),transparent);filter:blur(2px)}

/* panel content glides in when switching tabs */
${t} .c-enter>*{animation:oEnter .26s cubic-bezier(.2,.8,.2,1) both}

/* status pill: live dot + pulse when a new response lands */
${t} #resStat .pill.c-pulse{animation:oPulse .9s ease-out 1}
${t} #modeBadge::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;background:#60a5fa;box-shadow:0 0 8px #60a5fa;animation:oLive 2.4s ease-in-out infinite;vertical-align:1px}

/* waiting for a response: chibial spinner, scanning bar, shimmering label */
${t} .res-loading{position:relative;gap:14px!important;min-height:180px}
${t} .res-loading::before{content:"";position:absolute;top:0;left:0;right:0;height:2px;background:linear-gradient(90deg,transparent,#ff78b6,#ffe1ef,#ff78b6,transparent) no-repeat;background-size:40% 100%;animation:oScan 1.1s linear infinite}
${t} .res-loading .spinner{flex:none!important;min-height:46px;width:46px!important;height:46px!important;border:0!important;border-radius:50%!important;
  background:conic-gradient(from 0deg,transparent 0 55%,rgba(255,122,26,.35) 70%,#ff78b6 90%,#ffe2c4 100%)!important;
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));
  animation:oSpin .9s linear infinite!important;filter:drop-shadow(0 0 8px rgba(255,122,26,.6))}
${t} .res-loading>img{display:none!important}
${t} .res-loading.c-nospin::after{content:"";order:-1;flex:none;width:46px;height:46px;border-radius:50%;
  background:conic-gradient(from 0deg,transparent 0 55%,rgba(255,122,26,.35) 70%,#ff78b6 90%,#ffe2c4 100%);
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));
  animation:oSpin .9s linear infinite;filter:drop-shadow(0 0 8px rgba(255,122,26,.6))}
${t} .res-loading .btn.danger{background:var(--c-gloss-btn),rgba(60,20,24,.85)!important;border-color:rgba(255,90,82,.45)!important;color:#ffb4ae!important}
${t} .res-loading .msg{background:linear-gradient(90deg,#8b99af 0%,#ffffff 45%,#8b99af 60%);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent!important;animation:oShimmerText 2.2s linear infinite;font-weight:500}

/* code / response block: faint HUD corner brackets */
${t} #resPanel .code{position:relative}
${t} #resPanel .code::before{content:"";position:absolute;inset:6px;pointer-events:none;border-radius:8px;
  background:linear-gradient(#ff78b6,#ff78b6) top left/14px 1px,linear-gradient(#ff78b6,#ff78b6) top left/1px 14px,
    linear-gradient(#ff78b6,#ff78b6) bottom right/14px 1px,linear-gradient(#ff78b6,#ff78b6) bottom right/1px 14px;background-repeat:no-repeat;opacity:.55}

/* selection + focus polish */
${t} :focus-visible{outline:2px solid rgba(255,138,48,.8)!important;outline-offset:2px!important;border-radius:8px}
${t} :is(td,.urlwrap,.editor,.side-search,.cmdk) :focus-visible,${t} :is(input,textarea,select):focus-visible{outline:none!important}

@media (prefers-reduced-motion:reduce){
  ${t} *,${t} *::before,${t} *::after{animation:none!important;transition:none!important}
}

/* ===================== V52.4 \u2014 "Year 12026" layer ===================== */
@property --c-hue{syntax:'<angle>';inherits:false;initial-value:0deg}
@property --c-circuit{syntax:'<angle>';inherits:false;initial-value:0deg}
@keyframes oHue{to{--c-hue:360deg}}
@keyframes oCircuit{to{--c-circuit:360deg}}
@keyframes oChibi{from{transform:translate(-50%,-50%) rotate(-24deg) rotateX(0)}to{transform:translate(-50%,-50%) rotate(336deg) rotateX(0)}}
@keyframes oMaterialize{0%{opacity:0;transform:translateY(10px) scale(.985);filter:blur(6px) brightness(1.6)}60%{opacity:1;filter:blur(0) brightness(1.25)}100%{opacity:1;transform:none;filter:none}}
@keyframes oBootScan{from{transform:translateY(-10vh);opacity:1}to{transform:translateY(110vh);opacity:0}}
@keyframes oRipple{from{transform:translate(-50%,-50%) scale(.2);opacity:.9}to{transform:translate(-50%,-50%) scale(1);opacity:0}}
@keyframes oPillSheen{from{background-position:180% 0}to{background-position:-80% 0}}

/* energy circuit: a light pulse travels around the request window frame */
${t} .request-workspace{background:
    radial-gradient(640px circle at var(--mx,-999px) var(--my,-999px),rgba(255,170,100,.05),transparent 45%),
    linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0) 90px),var(--c-grain),var(--c-frame-tint,rgba(9,14,26,.52)) padding-box,
    conic-gradient(from var(--c-circuit),transparent 0 84%,rgba(255,122,26,.0) 86%,rgba(255,170,100,.95) 93%,#fff5e8 94.5%,rgba(34,211,238,.7) 96%,transparent 98%) border-box,
    radial-gradient(300px circle at var(--mx,-999px) var(--my,-999px),rgba(255,200,150,.8),rgba(192,132,252,.45) 30%,transparent 60%) border-box,
    var(--c-rim) border-box!important;
  background-clip:padding-box,padding-box,padding-box,padding-box,border-box,border-box,border-box!important;
  background-size:auto,auto,160px 160px,auto,auto,auto,auto!important;
  animation:oCircuit 7s steps(112) infinite}


/* status pill: holographic sheen */
${t} #resStat .pill{background:linear-gradient(110deg,rgba(43,212,107,.12) 35%,rgba(210,255,230,.32) 48%,rgba(43,212,107,.12) 60%) 0 0/260% 100%!important;animation:oPillSheen 5s linear infinite}
${t} #resStat .pill.c-pulse{animation:oPulse .9s ease-out 1,oPillSheen 5s linear infinite}

/* micro HUD labels */
${t} .studic-identity small,${t} .env-caption,${t} table.kv th,${t} .foot-tabs>button[data-foot]{letter-spacing:.08em}
${t} table.kv th{text-transform:uppercase;font-size:11.5px!important;color:#8fa0bb!important}
${t} #resStat{font-family:var(--mono)!important;font-size:12.5px!important;letter-spacing:.02em}
${t} #resStat .pill{font-family:var(--sans)}

/* parallax + constellation network in the sky */
${t} #chibiSky .cs-par{position:absolute;inset:0;will-change:transform}
${t} #chibiSky .cs-par-1{animation:chibiLayerOne 24s ease-in-out infinite alternate}
${t} #chibiSky .cs-par-2{animation:chibiLayerTwo 32s ease-in-out infinite alternate}
@keyframes chibiLayerOne{from{transform:translate3d(-1.2%,-.8%,0)}to{transform:translate3d(2.2%,1.6%,0)}}
@keyframes chibiLayerTwo{from{transform:translate3d(1.2%,.8%,0)}to{transform:translate3d(-2.4%,-1.7%,0)}}
${t} #chibiSky .cs-net{position:absolute;inset:0;width:100%;height:100%;opacity:.9;mix-blend-mode:screen}

/* materialize: panels assemble when the theme starts */
${t}.c-boot .topbar,${t}.c-boot .left-rail,${t}.c-boot .side-body,${t}.c-boot .request-workspace,${t}.c-boot .right-rail,${t}.c-boot .footbar{animation:oMaterialize .75s cubic-bezier(.2,.8,.2,1) both}
${t}.c-boot .left-rail,${t}.c-boot .right-rail{animation-delay:.08s}
${t}.c-boot .side-body{animation-delay:.14s}
${t}.c-boot .request-workspace{animation-delay:.2s}
${t}.c-boot .footbar{animation-delay:.28s}
${t}.c-boot body::after{content:"";position:fixed;left:0;right:0;top:0;height:120px;pointer-events:none;z-index:100005;
  background:linear-gradient(180deg,transparent,rgba(255,170,100,.08) 45%,rgba(255,220,190,.35) 50%,rgba(34,211,238,.10) 55%,transparent);animation:oBootScan .9s cubic-bezier(.4,0,.2,1) both}

/* energy ripple on press */
.c-ripple{position:fixed;z-index:100006;pointer-events:none;width:120px;height:120px;border-radius:50%;
  border:1.5px solid rgba(255,190,140,.9);box-shadow:0 0 18px rgba(255,122,26,.6),inset 0 0 14px rgba(34,211,238,.35);animation:oRipple .55s cubic-bezier(.2,.8,.2,1) forwards}

@media (prefers-reduced-motion:reduce){${t} #chibiSky .cs-net{display:none}.c-ripple{display:none}}

/* request in flight: an energy beam links the request window to the response card */
@keyframes oBeam{from{background-position:0 0}to{background-position:220px 0}}
@keyframes oBreath{0%,100%{box-shadow:var(--c-bevel),0 0 0 1px rgba(255,138,48,.25),0 0 22px rgba(255,122,26,.12)}50%{box-shadow:var(--c-bevel),0 0 0 1px rgba(255,170,100,.6),0 0 38px rgba(255,122,26,.35)}}
${t} .request-workspace.c-loading .splitter::before{width:calc(100% - 40px)!important;height:2px!important;border-radius:2px;
  background:repeating-linear-gradient(90deg,transparent 0 40px,rgba(255,170,100,.9) 70px,#fff3e6 80px,rgba(34,211,238,.8) 95px,transparent 125px 220px)!important;
  box-shadow:0 0 12px rgba(255,122,26,.7)!important;animation:oBeam .7s linear infinite}
${t} .pane-res.c-loading{animation:oBreath 1.6s ease-in-out infinite}
/* a new response materialises instead of popping in */
${t} #resPanel.c-arrive>*{animation:oMaterialize .6s cubic-bezier(.2,.8,.2,1) both}
${t} #resPanel.c-arrive>*:nth-child(2){animation-delay:.05s}
${t} #resPanel.c-arrive>*:nth-child(3){animation-delay:.1s}

/* adaptive quality: "lite" keeps every static visual but drops continuous motion */
${t}.c-lite #chibiSky .cs-galaxy,${t}.c-lite #chibiSky .cs-stars,${t}.c-lite .topbar,${t}.c-lite .left-rail,${t}.c-lite .side-body,${t}.c-lite .right-rail,${t}.c-lite .footbar,${t}.c-lite .pane-res,
${t}.c-lite .pane-res.c-loading,${t}.c-lite .request-workspace.c-loading .splitter::before,${t}.c-lite .request-workspace,${t}.c-lite #aewAiDebug,${t}.c-lite #aewAiTests,${t}.c-lite #resStat .pill,${t}.c-lite #modeBadge::before{animation:none!important}
${t}.c-lite #chibiSky .cs-net{display:none}
${t}.c-lite #chibiSky .cs-par{transition:none}

@media (max-height:760px){
  ${t} .chibi-tagline{display:none}
  ${t} .left-rail{height:100%}
  ${t} .chibi-crumbs{padding-top:10px}
}


/* ===================== V53 \u2014 smoothness + visual integration hotfix ===================== */
/* Keep scroll ownership inside the actual editors/panels. The workspace shell itself must
   never become an accidental scroller (this was the thin floating scrollbar at far right). */
${t} body,${t} #root,${t} .body,${t} .main{overflow:hidden!important}
${t} .request-workspace{overflow:hidden!important;contain:layout paint style}
${t} .tabstrip-row{overflow:visible!important}
${t} .tabstrip{overflow-x:auto!important;overflow-y:visible!important;scrollbar-width:none!important;scrollbar-gutter:auto!important}
${t} .tabstrip::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}

/* Request tabs visually merge into the request surface. Rounded tabs now clip their own
   glass/background correctly instead of looking like a rectangular layer with rounded ink. */
${t} .rtab{background-clip:padding-box!important;isolation:isolate;overflow:visible!important}
${t} .rtab.active{margin-bottom:-2px!important;border-bottom-color:transparent!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 1px 1px 0 rgba(255,150,70,.32),-8px -8px 22px -12px rgba(255,122,26,.65)!important}
${t} .chibi-crumbs{border-top-color:transparent!important}
${t} .request-workspace>.chibi-crumbs{box-shadow:inset 0 1px 0 rgba(148,163,184,.12)}
${t} .request-workspace.c-first-active>.chibi-crumbs{border-top-left-radius:0!important}

/* Send was visually over-weighted compared with the 50px URL field. Keep the orange 3D
   treatment but make it a compact primary action. */
${t} #send,${t} .send-button{height:42px!important;min-width:118px!important;padding:0 20px!important;border-radius:11px!important;font-size:14px!important;gap:8px!important;-webkit-box-reflect:none!important;box-shadow:inset 0 1px 0 rgba(255,230,200,.50),inset 0 -2px 0 rgba(150,50,0,.30),0 8px 20px rgba(255,110,20,.34),0 0 0 1px rgba(255,122,26,.22)!important}
${t} #send svg,${t} .send-button svg{width:16px!important;height:16px!important}
${t} #cancelSend{height:42px!important}

/* Script editors + AI-generated tests: higher minimum contrast on the dark Chibi palette.
   The textarea remains transparent by design; the highlighted mirror underneath is what the
   user sees, so all token classes need an explicit readable foreground. */
${t} .editor .hl,${t} #aewTestDock .aew-generated-highlight,${t} #aewProModal .aew-generated-highlight{color:#dce6f5!important;text-shadow:none!important;opacity:1!important}
${t} .editor .hl *,${t} #aewTestDock .aew-generated-highlight *,${t} #aewProModal .aew-generated-highlight *{text-shadow:none!important}
${t} .editor .hl .s-identifier,${t} .editor .hl .s-property{color:var(--syn-ident,#dce6f5)!important;opacity:1!important}
${t} .editor .hl .s-keyword,${t} #aewTestDock .tk-kw,${t} #aewTestDock .code-keyword{color:var(--syn-kw,#84b9ff)!important}
${t} .editor .hl .s-function,${t} .editor .hl .s-property,${t} #aewTestDock .tk-pm,${t} #aewTestDock .tk-fn{color:var(--syn-fn,#c7d9f2)!important}
${t} .editor .hl .s-string,${t} #aewTestDock .tk-str,${t} #aewTestDock .code-string{color:var(--syn-str,#ffad68)!important}
${t} .editor .hl .s-number,${t} #aewTestDock .tk-num,${t} #aewTestDock .tk-lit,${t} #aewTestDock .code-number{color:var(--syn-num,#ffc078)!important}
${t} .editor .hl .s-comment,${t} #aewTestDock .tk-comment,${t} #aewTestDock .code-comment{color:var(--syn-comment,#8595ad)!important}
${t} .editor .hl .s-operator{color:var(--syn-op,#9cc7ff)!important}
${t} #aewTestDock .aew-generated-highlight code{color:inherit!important}

/* V54 editor readability root-cause fix.
   The generic Chibi input selector above uses :is(...) with ID alternatives such as #envButton.
   Per CSS specificity rules, that gives the whole :is() selector ID-level specificity, so its
   semi-opaque field background could win over the transparent textarea rules used by the
   syntax-overlay editors. The textarea then sat *above* the highlighted mirror as a dark veil,
   making Pre-request, Post-response and AI Tests appear heavily dimmed even though token
   colours themselves were correct. Keep the native textarea transparent and sharp here with
   selectors that intentionally outrank that generic field rule; do not add filters/opacity. */
/* V55: the script editor markup does not carry .req-script-editor in the current runtime.
   Bind the fix to the real editor IDs so the transparent textarea can never cover the syntax
   mirror. ID-level selectors also safely outrank Chibi's generic :is(... #envButton ...) rule. */
${t} #reqPanel.aew-rp-script .editor,${t} #reqPanel.aew-rp-script .editor{background:#07101f!important}
${t} #reqPanel #preScript,${t} #reqPanel #testScript{background:transparent!important;background-image:none!important;border:0!important;box-shadow:none!important;border-radius:0!important;color:transparent!important;-webkit-text-fill-color:transparent!important;opacity:1!important;filter:none!important;mix-blend-mode:normal!important;z-index:2!important}
${t} #reqPanel.aew-rp-script .editor>.hl,${t} #reqPanel.aew-rp-script .editor>.hl{position:absolute!important;inset:0!important;z-index:1!important;border:0!important;background:#07101f!important;color:#e6edf7!important;opacity:1!important;filter:none!important;mix-blend-mode:normal!important;text-shadow:none!important}
${t} #reqPanel #preScript::placeholder,${t} #reqPanel #testScript::placeholder{color:#9aabc3!important;-webkit-text-fill-color:#9aabc3!important;opacity:.82!important}

/* V55 semantic JS palette: intentionally high separation between identifiers, member
   properties, functions, keywords, strings and numeric literals. Keep font metrics unchanged
   so the transparent textarea and highlight mirror remain pixel-aligned. */
${t} #reqPanel.aew-rp-script .editor .s-identifier,${t} #reqPanel.aew-rp-script .editor .s-identifier{color:var(--syn-ident,#e6edf7)!important}
${t} #reqPanel.aew-rp-script .editor .s-property,${t} #reqPanel.aew-rp-script .editor .s-property{color:var(--syn-prop,#79b8ff)!important;opacity:1!important}
${t} #reqPanel.aew-rp-script .editor .s-function,${t} #reqPanel.aew-rp-script .editor .s-function{color:var(--syn-fn,#56d4dd)!important}
${t} #reqPanel.aew-rp-script .editor .s-keyword,${t} #reqPanel.aew-rp-script .editor .s-keyword{color:var(--syn-kw,#c792ea)!important}
${t} #reqPanel.aew-rp-script .editor .s-string,${t} #reqPanel.aew-rp-script .editor .s-string{color:var(--syn-str,#f5a970)!important}
${t} #reqPanel.aew-rp-script .editor .s-number,${t} #reqPanel.aew-rp-script .editor .s-number{color:var(--syn-num,#b5cea8)!important}
${t} #reqPanel.aew-rp-script .editor .s-comment,${t} #reqPanel.aew-rp-script .editor .s-comment{color:var(--syn-comment,#7f8fa6)!important}
${t} #reqPanel.aew-rp-script .editor .s-operator,${t} #reqPanel.aew-rp-script .editor .s-operator{color:var(--syn-op,#d5deeb)!important}
${t} #aewTestDock #aewGeneratedTests{background:transparent!important;background-image:none!important;border:0!important;box-shadow:none!important;border-radius:0!important;color:transparent!important;-webkit-text-fill-color:transparent!important;opacity:1!important;filter:none!important;mix-blend-mode:normal!important}
${t} #aewTestDock .aew-generated-highlight{color:#dce6f5!important;opacity:1!important;filter:none!important;mix-blend-mode:normal!important}
${t} #aewTestDock .aew-dock-gutter{background:#081426!important;color:#7f93b8!important;opacity:1!important}
${t} #aewTestDock .aew-dock-gutter div{color:#7f93b8!important;opacity:1!important}
${t} #aewTestDock .tk-var,${t} #aewTestDock .tk-field{color:var(--syn-ident,#dce6f5)!important}
${t} #aewTestDock .tk-chain,${t} #aewTestDock .tk-punc{color:var(--syn-chain,#94a8c6)!important}
${t} #aewTestDock .tk-op{color:var(--syn-op,#a8bad4)!important}

/* V57 AI Tests semantic palette: make syntax categories and literal values visually distinct.
   The tokenizer already emits semantic tk-* classes; V56 used several near-white colours, so
   variables, fields, pm APIs and test titles visually collapsed together. This is a palette-only
   change: no DOM, editor, scroll, selection or performance logic is touched. */
${t} #aewTestDock .tk-kw{color:var(--syn-kw,#c792ea)!important;background:transparent!important;text-decoration:none!important}
${t} #aewTestDock .tk-pm{color:var(--syn-pm,#56d4dd)!important;background:transparent!important}
${t} #aewTestDock .tk-fn{color:var(--syn-fn,#82d2ff)!important;background:transparent!important}
${t} #aewTestDock .tk-var{color:var(--syn-ident,#e6edf7)!important;background:transparent!important}
${t} #aewTestDock .tk-field{color:var(--syn-prop,#79b8ff)!important;background:transparent!important;text-decoration:none!important}
${t} #aewTestDock .tk-assert{color:var(--syn-assert,#ff79c6)!important;background:transparent!important;text-decoration:none!important}
${t} #aewTestDock .tk-chain{color:var(--syn-chain,#b5a7ff)!important;background:transparent!important}
${t} #aewTestDock .tk-not{color:var(--syn-not,#ffcf70)!important;background:var(--syn-not-bg,rgba(255,207,112,.10))!important;text-decoration:none!important}
${t} #aewTestDock .tk-title{color:var(--syn-title,#f5a970)!important;background:transparent!important;font-style:normal!important}
${t} #aewTestDock .tk-str{color:var(--syn-str,#f5a970)!important;background:var(--syn-tint,rgba(245,169,112,.07))!important}
${t} #aewTestDock .tk-num{color:var(--syn-num,#b5cea8)!important;background:var(--syn-tint,rgba(181,206,168,.07))!important}
${t} #aewTestDock .tk-lit{color:var(--syn-lit,#ffd580)!important;background:var(--syn-tint,rgba(255,213,128,.07))!important}
${t} #aewTestDock .tk-op{color:var(--syn-op,#89ddff)!important;background:transparent!important}
${t} #aewTestDock .tk-punc{color:var(--syn-punc,#8fa3bf)!important;background:transparent!important}
${t} #aewTestDock .tk-comment{color:var(--syn-comment,#6f829e)!important;background:transparent!important;font-style:italic!important}
${t} #aewTestDock .aew-dock-legend .tk-str{color:var(--syn-str,#f5a970)!important}
${t} #aewTestDock .aew-dock-legend .tk-field{color:var(--syn-prop,#79b8ff)!important}
${t} #aewTestDock .aew-dock-legend .tk-assert{color:var(--syn-assert,#ff79c6)!important}
${t} #aewTestDock .aew-dock-legend .tk-pm{color:var(--syn-pm,#56d4dd)!important}
${t} #aewTestDock .aew-dock-legend .tk-kw{color:var(--syn-kw,#c792ea)!important}

/* V58 JSON semantics: Request Body JSON, Response Pretty JSON and Response Tree must
   distinguish keys from values at a glance. Keep the tokenizer/DOM unchanged and only
   strengthen semantic foregrounds, so there is no typing/scroll/render cost. */
${t} #reqPanel .editor .hl .j-k,${t} #resPanel .code .j-k,${t} #resPanel .out .j-k{color:var(--j-key)!important;font-weight:500!important}
${t} #reqPanel .editor .hl .j-s,${t} #resPanel .code .j-s,${t} #resPanel .out .j-s{color:var(--j-str)!important}
${t} #reqPanel .editor .hl .j-n,${t} #resPanel .code .j-n,${t} #resPanel .out .j-n{color:var(--j-num)!important}
${t} #reqPanel .editor .hl .j-b,${t} #resPanel .code .j-b,${t} #resPanel .out .j-b{color:var(--j-bool)!important}
${t} #reqPanel .editor .hl .j-null,${t} #resPanel .code .j-null,${t} #resPanel .out .j-null{color:var(--j-null)!important}
${t} #reqPanel .editor .hl .j-p,${t} #resPanel .code .j-p,${t} #resPanel .out .j-p{color:var(--j-punct)!important}
${t} #resPanel .res-tree .tkey{color:var(--j-key)!important;font-weight:600!important}
${t} #resPanel .res-tree .j-s{color:var(--j-str)!important}
${t} #resPanel .res-tree .j-n{color:var(--j-num)!important}
${t} #resPanel .res-tree .j-b{color:var(--j-bool)!important}
${t} #resPanel .res-tree .j-null{color:var(--j-null)!important}
${t} #resPanel .res-tree .thint{color:#8fa3bf!important}
${t} #resPanel .res-tree .tval-wrap{cursor:default!important}
/* Performance: preserve the 3D/glass appearance but stop continuously repainting large
   translucent surfaces. Interactive micrc-effects and the animated sky remain available. */
${t} .request-workspace,${t} .topbar,${t} .left-rail,${t} .side-body,${t} .right-rail,${t} .footbar,${t} .pane-res{animation:none!important}
${t} .request-workspace{-webkit-backdrop-filter:blur(8px) saturate(118%);backdrop-filter:blur(8px) saturate(118%)}
${t} .chibi-crumbs,${t} .urlbar,${t} .resolved,${t} .pane-req{-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
${t} .pane-res{contain:layout paint style}
${t} .c-ripple{will-change:transform,opacity}

/* ===================== V60 \u2014 sky performance =====================
   The galaxy stays exactly as it is. What made the app heavy was 13 live backdrop-filter surfaces
   (several nested: sidebar\u2192rail/panel, window frame\u2192tab row/crumbs/URL bar/request/response) sitting on
   top of an always-moving sky. Every sky frame (drift, twinkle, parallax, 15 fps canvas) and every drag
   frame forced the browser to re-blur all of them. */
${t} .topbar,${t} #leftSidebar,${t} .left-rail,${t} .side-body,${t} .right-rail,${t} .right-sidebar,${t} .footbar,
${t} .request-workspace,${t} .tabstrip-row,${t} .chibi-crumbs,${t} .urlbar,${t} .resolved,${t} .pane-req,${t} .pane-res,
${t} #specialPane,${t} .rtab,${t} .aew-dock,${t} #aewTestDock{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
/* the only translucent surface where the blur was visible: denser tint instead of live blur */
${t} .request-workspace{--c-frame-tint:rgba(9,14,26,.76)}
/* modal scrim blurs only while it is actually shown */
${t} .overlay:not(.show){-webkit-backdrop-filter:none!important;backdrop-filter:none!important}

/* sky: its own isolated, composited world \u2014 never part of page layout or paint invalidation */
${t} #chibiSky{contain:strict;isolation:isolate;transform:translateZ(0)}
${t} #chibiSky .cs-net{mix-blend-mode:normal!important}
${t} #chibiSky .cs-par{backface-visibility:hidden}

/* while the user drags / scrolls / resizes, or a dialog is open, the sky holds still
   (the last frame stays on screen \u2014 nothing disappears, it just stops moving for a moment) */
/* explicit layer classes: a universal subject (#chibiSky *) made every toggle of c-busy / c-modal on <html>
   re-style the whole document (~170 ms with a large response open) */
${t}.c-busy #chibiSky :is(.cs-galaxy,.cs-stars,.cs-par,.cs-par-1,.cs-par-2,.cs-net,.cs-fintech,.cs-fin-grid,.cs-fin-radar,.cs-data-ring,.cs-planets,.cs-solar,.cs-solar-ring),${t}.c-modal #chibiSky :is(.cs-galaxy,.cs-stars,.cs-par,.cs-par-1,.cs-par-2,.cs-net,.cs-fintech,.cs-fin-grid,.cs-fin-radar,.cs-data-ring,.cs-planets,.cs-solar,.cs-solar-ring){animation-play-state:paused!important;transition:none!important}
${t}.c-busy .request-workspace::after,${t}.c-busy .pane-res::before,${t}.c-busy .topbar::before{animation-play-state:paused!important}
/* always-on paint animations (not compositor-driven) are stepped: same look, 4\u20136\xD7 fewer repaints */
${t} .urlwrap:focus-within,${t} .cmdk-input:focus,${t} .cmdk input:focus{animation-timing-function:steps(54)!important}
${t} #aewAiDebug,${t} #aewAiTests{animation-timing-function:steps(60)!important}
${t} #resStat .pill,${t} #resStat .pill.c-pulse{animation-timing-function:ease-out,steps(40)!important}
${t} #resStat .pill:not(.c-pulse){animation-timing-function:steps(40)!important}
${t}.c-busy #aewAiDebug,${t}.c-busy #aewAiTests,${t}.c-busy #resStat .pill,${t}.c-busy .urlwrap{animation-play-state:paused!important}

/* ===================== V62 \u2014 request tabs + compact URL bar =====================
   Tabs: every tab has exactly the same shape (12px top corners, flat bottom) and one fill clipped
   to that shape. The extra 14px "concave feet" pseudc-elements are gone: with 4px between tabs they
   painted square patches over the neighbouring tab and made corners look uneven / rectangular.
   The active tab joins the card because the card's top edge is drawn with a gap exactly under it
   (the old 1\u20132px overlap was clipped by the horizontally scrolling tab strip, so a line remained). */
${t} .tabstrip{gap:6px!important;padding:0 12px 0 0!important}
${t} .tabstrip>.rtab,${t} .tabstrip>.rtab.active{
  height:40px!important;flex:0 1 196px!important;min-width:118px!important;max-width:240px;padding:0 14px!important;gap:9px!important;margin:0!important;font-size:13.5px!important;
  border-radius:12px 12px 0 0!important;border:1px solid rgba(148,163,184,.16)!important;border-bottom:0!important;
  background-clip:padding-box!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.06)!important;overflow:hidden!important;isolation:auto!important}
${t} .tabstrip>.rtab:not(.active){background-image:none!important;background-color:rgba(10,16,28,.9)!important;color:#b8c4d6!important}
${t} .tabstrip>.rtab:not(.active):hover{background-color:rgba(18,27,45,.95)!important;color:#fff!important}
${t} .tabstrip>.rtab.active{min-width:150px!important;z-index:4;color:#fff!important;border-color:rgba(160,178,205,.28)!important;
  background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,0) 18px),var(--c-card-top)!important;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 2px 0 -1px rgba(255,150,70,.35)!important}
${t} .tabstrip>.rtab::before,${t} .tabstrip>.rtab::after,${t} .tabstrip>.rtab.active::before,${t} .tabstrip>.rtab.active::after{content:none!important;display:none!important}
${t} .tabstrip>.rtab .dirty{width:8px!important;height:8px!important;flex:none}
${t} .tabstrip>.rtab .close{width:22px!important;height:22px!important;min-width:22px!important;min-height:22px!important}
${t} .newtab,${t} .tab-overflow-btn{width:34px!important;height:34px!important;margin-bottom:3px!important}
${t} .tabstrip-row{height:46px!important;min-height:46px!important}

/* card top edge with a gap under the active tab (JS measures --c-tab-l / --c-tab-w) */
${t} .request-workspace>.chibi-crumbs{box-shadow:none!important}
${t} .chibi-crumbs,${t} .request-workspace>#specialPane{border-top-color:transparent!important}
${t} .request-workspace>#specialPane{position:relative}
/* V64: tabs always start at the card's left edge, so the card's top-left corner is always square \u2014
   a rounded corner under an *inactive* first tab left a curved notch of sky between the two */
${t} .request-workspace>.chibi-crumbs,${t} .request-workspace>#specialPane,
${t} .request-workspace>.chibi-crumbs::before,${t} .request-workspace>.chibi-crumbs::after,${t} .request-workspace>#specialPane::after{border-top-left-radius:0!important}
/* gradients start at the border edge: with the default padding-box origin the transparent top border
   showed the repeated *bottom* of the gradient \u2014 a dark 1px seam right under the active tab */
${t} .request-workspace>#specialPane,${t} .request-workspace>.chibi-crumbs{background-origin:border-box!important;background-repeat:no-repeat!important}
/* tabs: fill stops inside the (semi-transparent) border, so the rounded border and the fill are the same shape */
${t} .tabstrip>.rtab.rtab,${t} .tabstrip>.rtab.active{background-clip:padding-box!important;background-origin:padding-box!important}
${t} .request-workspace>.chibi-crumbs::after,${t} .request-workspace>#specialPane::after{content:"";position:absolute;left:0;right:0;top:0;height:1px;pointer-events:none;z-index:3;
  border-radius:var(--c-radius) var(--c-radius) 0 0;
  background:linear-gradient(90deg,rgba(148,163,184,.24) 0 var(--c-tab-l,0px),transparent var(--c-tab-l,0px) calc(var(--c-tab-l,0px) + var(--c-tab-w,0px)),rgba(148,163,184,.24) calc(var(--c-tab-l,0px) + var(--c-tab-w,0px)))}

/* compact URL bar: method box + URL field + Send share one 40px height */
${t} .urlbar{padding:10px 16px 8px!important;gap:8px!important}
${t} .urlwrap{height:40px!important;border-radius:10px!important}
${t} #methodPicker{margin:-1px 0 -1px -1px!important}
${t} #methodButton{min-height:40px!important;height:40px!important;min-width:118px!important;padding:0 12px 0 14px!important;font-size:14px!important;letter-spacing:.03em!important;border-radius:10px!important}
${t} .urlwrap .url,${t} .urlwrap .url-hl{font-size:14px!important;font-weight:500!important}
${t} .url-edit{margin-left:4px!important}
${t} #send,${t} .send-button{height:40px!important}
${t} .urlbar .btn:not(#send):not(.primary),${t} .urlbar .iconbtn{height:36px!important}
${t} .chibi-crumbs{padding:12px 18px 4px!important;gap:12px!important}
${t} .chibi-crumbs .oc-ico{width:30px!important;height:30px!important}
${t} .chibi-crumbs .oc-path{font-size:13.5px!important}
${t} .chibi-crumbs .oc-path b{font-size:15px!important}
${t} #reqTabs .subtab,${t} #resTabs .subtab{height:42px!important;font-size:14px!important}
@media (max-width:1200px){${t} #methodButton{min-width:96px!important}${t} .tabstrip>.rtab{min-width:104px!important}}

/* ===================== V63 \u2014 left sidebar drag tracks the cursor =====================
   A min-width of 330/280/240 px (to make room for the wider labelled rail) froze the sidebar while the
   runtime kept shrinking it underneath; on release below 58 px it collapsed \u2014 the "jump to 0".
   Now the visible width is a continuous function of the runtime width (JS: --c-sbw-vis), so the panel
   follows the cursor all the way down to the rail and collapsing is seamless. */
${t} #leftSidebar:not(.collapsed){width:var(--c-sbw-vis,auto)!important;max-width:none!important}
${t} #leftSidebar .side-body{min-width:0!important;overflow:hidden auto}
${t} #leftSidebar.dragging .side-body{transition:none!important}

/* ===================== V65 \u2014 rounded shadows are never cut =====================
   .main and .body were overflow:hidden. .request-workspace fills .main exactly and the rails sit at the
   edges of .body, so their soft, rounded drop shadows were clipped by those rectangles \u2014 the shadow
   stopped in a straight line at the corners, which reads as broken CSS. The panels clip their own
   content, so the wrappers can let shadows through; #root still clips at the window edge. */
${t} .body,${t} .main,${t} #leftSidebar,${t} #rightSidebar,${t} .right-sidebar{overflow:visible!important}
${t} .main{contain:none!important}

/* ===================== V68 \u2014 performance: compositor-only spotlight, cheaper paints =====================*/
.c-spot,.c-spot-rim{display:none}
${t} .topbar,${t} .left-rail,${t} .side-body,${t} .right-rail,${t} .footbar{isolation:isolate}
${t} .topbar,${t} .left-rail,${t} .right-rail,${t} .footbar{position:relative}
${t} .c-spot,${t} .c-spot-rim{display:block;position:absolute;pointer-events:none;border-radius:inherit;overflow:hidden;z-index:-1;contain:strict}
${t} .c-spot{inset:0}
${t} .c-spot-rim{inset:-1px;padding:1px;
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
${t} .c-spot-glow{position:absolute;left:0;top:0;border-radius:50%;opacity:0;transition:opacity .25s;will-change:transform,opacity;pointer-events:none}
${t} .c-spot>.c-spot-glow{width:440px;height:440px;margin:-220px 0 0 -220px;background:radial-gradient(circle closest-side,rgba(255,170,100,.075),transparent)}
${t} .c-spot-rim>.c-spot-glow{width:290px;height:290px;margin:-145px 0 0 -145px;background:radial-gradient(circle closest-side,rgba(255,200,150,.95),rgba(192,132,252,.5) 50%,transparent)}
${t} .c-spot-on>.c-spot>.c-spot-glow,${t} .c-spot-on>.c-spot-rim>.c-spot-glow{opacity:1}
${t}.c-busy .c-spot-glow,${t}.c-lite .c-spot-glow{opacity:0!important}

/* ===================== V71 \u2014 default split =====================
   The response can again be dragged all the way down (no forced minimum). Instead, the *default* split \u2014
   used until you drag the splitter yourself (no inline height yet) \u2014 accounts for the breadcrumb, URL row
   and tab strip this theme adds above the request pane, so a laptop-height window still shows the body. */
${t} .request-workspace > .pane-req:not([style*="height"]){height:34%!important}
@media (max-height:800px){${t} .request-workspace > .pane-req:not([style*="height"]){height:28%!important}}

/* ===================== V81 \u2014 Chibi 3D "Studio" light layer =====================
   Replaces the V79 pastel layer and the V80 clean pass. Orbit geometry (floating cards,
   labelled rail, breadcrumb, tab gap, sliding ink) is kept; the look is a crisp light studio:
   #f3f5f9 page, white cards, pink primary, navy secondary, dark code surfaces.
   S = html[data-theme="chibi"]:not(#aew-chibi-k):not(#aew-chibi-k2) \u2014 the two :not(#id) add two ids
   of specificity, so this layer outranks the Orbit-derived base rules, including their #id and
   :is(#id \u2026) selectors, without touching the base. */
${r}{
  color-scheme:light!important;background:#f3f5f9!important;
  --accent:#f0438c;--accent-2:#8b5cf6;--accent-deep:#d9307a;
  --choice:#f0438c;--choice-soft:rgba(240,67,140,.12);
  --bg:#f3f5f9;--bg2:#ffffff;--bg3:#f7f8fb;--hover:#f5f6fa;
  --line:#e6e9f0;--line2:#d9dee8;
  --fg:#1b2230;--fg2:#5b6474;--fg3:#8a93a3;
  --input:#ffffff;--shadow:0 12px 32px rgba(16,24,40,.10);
  --ok:#16a34a;--warn:#d97706;--err:#e11d48;
  --get:#16a34a;--post:#e5337f;--put:#2563eb;--patch:#7c3aed;--delete:#dc2626;--head:#0d9488;--options:#a21caf;
  --j-key:#a5d6ff;--j-str:#ff7eb6;--j-num:#b9e28c;--j-bool:#c4b5fd;--j-null:#fda4af;--j-punct:#e6e8ee;
  --code-key:#a5d6ff;--code-string:#ff7eb6;--code-number:#b9e28c;--code-keyword:#c4b5fd;--code-comment:#8a93a3;
  --studio-violet:#f0438c;--studio-cyan:#3b82f6;--studio-border:#e6e9f0;--studio-glass:#fff;--studio-glow:none;
  --studic-violet:#f0438c;--studic-cyan:#3b82f6;--studic-border:#e6e9f0;--studic-glass:#fff;--studic-glow:none;
  --r:10px;--r-lg:14px;--c-radius:16px;--c-radius-sm:10px;
  --c-glass:#fff;--c-card:#fff;--c-rim:#e6e9f0;--c-edge:#e6e9f0;
  --c-bevel:0 0 0 transparent;--c-lift:0 1px 2px rgba(16,24,40,.04),0 8px 24px rgba(16,24,40,.05);
  --c-orange-grad:linear-gradient(180deg,#f65a9b,#ec3a86);
  --c-gloss:none;--c-streak:none;--c-gloss-btn:none;--c-grain:none;
  --c-card-top:#fff;--c-card-body:#fff;--c-field:#fff;--c-field-edge:#e0e4ec;
  --k-pink:#f0438c;--k-pink-2:#e5337f;--k-pink-soft:#fde8f1;--k-pink-line:#f9c6dc;
  --k-navy:#1e2a44;--k-navy-2:#27365a;
  --k-green:#16a34a;--k-green-soft:#e8f7ee;--k-green-line:#bfe8cf;
  --k-code:#1f2330;--k-code-2:#262b3a;--k-code-no:#6b7385;
  --k-card-shadow:0 1px 2px rgba(16,24,40,.04),0 6px 20px rgba(16,24,40,.05);
}
${r} body{background:#f3f5f9!important;color:var(--fg)!important;font-family:var(--sans)!important}
${r} #chibiSky,${r} .studio-ambient,${r} .studic-ambient,${r} .c-spot,${r} .c-spot-rim{display:none!important}
${r} .c-ripple{background:radial-gradient(circle,rgba(240,67,140,.18) 0%,transparent 65%)!important}
${r} ::selection{background:rgba(240,67,140,.18)}
${r} *:not(.logo b){-webkit-text-fill-color:currentColor!important}

/* ---------- cards ---------- */
${r} .topbar,${r} .side-body,${r} .right-rail,${r} .footbar,
${r} .request-workspace>.pane-req,${r} .request-workspace>.pane-res,${r} .request-workspace>.chibi-crumbs,${r} .request-workspace>.urlbar,${r} #specialPane{
  background:#fff!important;background-image:none!important;border-color:#e6e9f0!important;color:var(--fg)!important;
  -webkit-backdrop-filter:none!important;backdrop-filter:none!important}
${r} .topbar,${r} .side-body,${r} .right-rail,${r} .footbar{border:1px solid #e6e9f0!important;box-shadow:var(--k-card-shadow)!important}
${r} .topbar::before,${r} .topbar::after,${r} .side-body::before,${r} .side-body::after,${r} .right-rail::before,${r} .right-rail::after,
${r} .footbar::before,${r} .footbar::after,${r} .pane-req::before,${r} .pane-req::after,${r} .pane-res::before,${r} .pane-res::after,
${r} .left-rail::before,${r} .left-rail::after{background:none!important;box-shadow:none!important;opacity:0!important}
${r} .request-workspace{background:transparent!important}
${r} .request-workspace>.pane-req,${r} .request-workspace>.pane-res{box-shadow:var(--k-card-shadow)!important}

/* ---------- top bar ---------- */
${r} .brand-mark{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E %3Cpath d='M7 6l12 9-9 8z' fill='%23f07a3a'/%3E%3Cpath d='M41 6L29 15l9 8z' fill='%23f07a3a'/%3E %3Cpath d='M10 10l6 5-5 4z' fill='%23ffd2b8'/%3E%3Cpath d='M38 10l-6 5 5 4z' fill='%23ffd2b8'/%3E %3Cellipse cx='24' cy='27' rx='18' ry='15' fill='%23f58a45'/%3E %3Cpath d='M6.5 29c4 9 11 12 17.5 12s13.5-3 17.5-12c-5 3-9 3-11 1.5-2 3-4 4.5-6.5 4.5S19.5 33.5 17.5 30.5C15.5 32 11.5 32 6.5 29z' fill='%23fff4ec'/%3E %3Ccircle cx='17' cy='26' r='2.6' fill='%232b2233'/%3E%3Ccircle cx='31' cy='26' r='2.6' fill='%232b2233'/%3E %3Ccircle cx='17.9' cy='25.1' r='.9' fill='%23fff'/%3E%3Ccircle cx='31.9' cy='25.1' r='.9' fill='%23fff'/%3E %3Cellipse cx='12.5' cy='31' rx='2.6' ry='1.6' fill='%23ff9fbf' opacity='.8'/%3E%3Cellipse cx='35.5' cy='31' rx='2.6' ry='1.6' fill='%23ff9fbf' opacity='.8'/%3E %3Cpath d='M22.3 30.2h3.4L24 32z' fill='%232b2233'/%3E%3C/svg%3E") center/contain no-repeat!important;filter:drop-shadow(0 3px 5px rgba(240,122,58,.25))!important}
${r} .logo:hover .brand-mark{filter:drop-shadow(0 4px 8px rgba(240,122,58,.35))!important}
${r} .logo b{font-size:19px!important;font-weight:800!important;letter-spacing:-.02em!important}
${r} #modeBadge{background:#e8f1fe!important;border:1px solid #d3e3fb!important;color:#1d4ed8!important;font-weight:600!important;box-shadow:none!important;border-radius:999px!important}
${r} #modeBadge::before{background:#3b82f6!important;box-shadow:none!important}
${r} .command-hint{background:#f6f7fa!important;border:1px solid #e3e7ee!important;color:#8a93a3!important;box-shadow:none!important;border-radius:10px!important}
${r} .command-hint:hover{background:#fff!important;border-color:#d5dbe6!important}
${r} .command-hint span{color:#8a93a3!important}
${r} .command-hint kbd,${r} kbd{background:#fff!important;border:1px solid #e3e7ee!important;color:#5b6474!important;box-shadow:none!important}
${r} .studio-identity{background:transparent!important;border:0!important;border-left:1px solid #e6e9f0!important;border-radius:0!important;box-shadow:none!important}
${r} .studio-identity small{color:#1b2230!important;font-weight:700!important;letter-spacing:.02em}
${r} .studio-identity b{color:#5b6474!important;font-weight:500!important}
${r} .identity-orbit{background:#e8f1fe!important;border:2px solid #bcd5fa!important;box-shadow:none!important}
${r} .identity-orbit i{background:#3b82f6!important;box-shadow:0 0 0 3px #fff!important}
${r} .offline-toggle,${r} #offlineWrap{background:#fff!important;border:1px solid #e3e7ee!important;border-radius:999px!important;color:#1b2230!important;box-shadow:none!important}
${r} .envbar{background:#fff!important;border:1px solid #e6e9f0!important;border-radius:12px!important;box-shadow:none!important}
${r} .env-caption{color:#1b2230!important;font-weight:600!important}
${r} #envButton,${r} .env-picker .method-button{background:#f6f7fa!important;border:1px solid #e3e7ee!important;color:#1b2230!important;box-shadow:none!important;border-radius:10px!important}
${r} #envLabel{color:#1b2230!important;font-weight:500!important}
${r} .env-live-dot{background:#16a34a!important;box-shadow:0 0 0 3px #dcf5e6!important}
${r} .topbar .iconbtn{background:transparent!important;border-color:transparent!important;color:#334155!important;box-shadow:none!important}
${r} .topbar .iconbtn:hover{background:#f3f5f9!important;color:#1b2230!important}
${r} .acct-avatar{background:linear-gradient(180deg,#f65a9b,#ec3a86)!important;color:#fff!important;box-shadow:0 2px 6px rgba(240,67,140,.35)!important}

/* ---------- navigation rail: sits on the page, no card ---------- */
${r} .left-rail{background:transparent!important;border:0!important;box-shadow:none!important}
${r} .left-rail .rail-cap{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23fff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3.5' y='4.5' width='17' height='15' rx='3'/%3E%3Cpath d='M7.5 15V9l4.5 4 4.5-4v6'/%3E%3C/svg%3E") center/22px no-repeat,linear-gradient(180deg,#f65a9b,#ec3a86)!important;color:transparent!important;font-size:0!important;border-radius:12px!important;box-shadow:0 6px 14px rgba(240,67,140,.28)!important;-webkit-box-reflect:below 0 linear-gradient(transparent,transparent)!important}
${r} .left-rail>button{background:transparent!important;color:#5b6474!important;box-shadow:none!important;border:0!important}
${r} .left-rail>button svg{filter:none!important;padding:0;border-radius:10px;box-sizing:content-box;transition:background .15s,color .15s}
${r} .left-rail>button::after{color:inherit;font-weight:500}
${r} .left-rail>button:hover{background:transparent!important;color:#1b2230!important;transform:none!important}
${r} .left-rail>button:hover svg{filter:none!important;transform:none!important}
${r} .left-rail>button.active{background:transparent!important;color:var(--k-pink)!important;box-shadow:none!important}
${r} .left-rail>button.active svg{background:var(--k-pink-soft);padding:6px;margin:-6px 0 -2px;filter:none!important}
${r} .chibi-tagline{color:#1b2230!important;text-shadow:none!important;font:700 15px/1.2 var(--sans)!important;left:8px!important}
${r} .chibi-tagline b{color:var(--k-pink)!important;font-weight:800!important}
${r} .chibi-tagline::before{content:""!important;display:block!important;width:48px!important;height:45px!important;margin:0 0 10px 8px!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 60'%3E %3Cdefs%3E%3CradialGradient id='g' cx='38%25' cy='30%25' r='75%25'%3E%3Cstop offset='0' stop-color='%23fff1f7'/%3E%3Cstop offset='.55' stop-color='%23ffc3dc'/%3E%3Cstop offset='1' stop-color='%23f58bb8'/%3E%3C/radialGradient%3E%3C/defs%3E %3Cpath d='M14 14c-3-6-1-10 3-10 3 0 6 4 7 7M50 14c3-6 1-10-3-10-3 0-6 4-7 7' fill='%23ffc3dc'/%3E %3Cellipse cx='32' cy='33' rx='27' ry='24' fill='url%28%23g%29'/%3E %3Cellipse cx='23' cy='31' rx='4.2' ry='5' fill='%232b2233'/%3E%3Cellipse cx='41' cy='31' rx='4.2' ry='5' fill='%232b2233'/%3E %3Ccircle cx='24.4' cy='29.2' r='1.6' fill='%23fff'/%3E%3Ccircle cx='42.4' cy='29.2' r='1.6' fill='%23fff'/%3E %3Cellipse cx='16' cy='39' rx='4' ry='2.4' fill='%23ff7fae' opacity='.7'/%3E%3Cellipse cx='48' cy='39' rx='4' ry='2.4' fill='%23ff7fae' opacity='.7'/%3E %3Cpath d='M29 39q3 3 6 0' stroke='%232b2233' stroke-width='1.8' fill='none' stroke-linecap='round'/%3E%3C/svg%3E") center/contain no-repeat!important;border:0!important;box-shadow:none!important;border-radius:0!important;filter:drop-shadow(0 4px 6px rgba(240,67,140,.22))}
${r} .chibi-tagline::after{content:none!important;display:none!important}

/* ---------- collections sidebar ---------- */
${r} .side-head{color:#1b2230!important;border-bottom:0!important;font-weight:700!important}
${r} .side-head>span:first-child{font-size:15px!important;font-weight:700!important;color:#1b2230!important;text-transform:none!important;letter-spacing:0!important}
${r} .side-head>span:first-child::before{background:var(--k-pink)!important;color:var(--k-pink)!important}
${r} .side-head .linkbtn{background:#fff!important;border:1px solid #e3e7ee!important;color:#334155!important;box-shadow:none!important;border-radius:8px!important}
${r} .side-head .linkbtn:hover{background:#f6f7fa!important;color:var(--k-pink)!important}
${r} .side-search{background:#fff!important;border:1px solid #e3e7ee!important;box-shadow:none!important;border-radius:10px!important;color:#8a93a3!important}
${r} .side-search input:not(:where([data-aew-plain])){background:transparent!important;color:#1b2230!important}
${r} .side-body .node{color:#1b2230!important;background:transparent!important;border-radius:8px!important}
${r} .side-body .node .name{color:#1b2230!important}
${r} .side-body .node>span:last-child{color:#8a93a3!important}
${r} .side-body .node .caret{color:#5b6474!important}
${r} .side-body .node:hover{background:#f6f7fa!important}
${r} .side-body .node.active,${r} .side-body .node.sel,${r} .side-body .node.selected{background:var(--k-pink-soft)!important;box-shadow:none!important}
${r} .side-body .children{border-color:transparent!important}
${r} .side-body .meth,${r} .rtab .meth,${r} .meth{text-shadow:none!important;filter:none!important;font-weight:700!important}
${r} .kill{color:#8a93a3!important;background:transparent!important}
${r} .kill:hover{color:var(--k-pink)!important;background:#f6f7fa!important}

/* ---------- request tabs ---------- */
${r} .tabstrip-row{background:transparent!important}
${r} .tabstrip>.rtab:not(.active){background:#fff!important;background-image:none!important;border:1px solid #e6e9f0!important;border-bottom-color:transparent!important;color:#1b2230!important;box-shadow:none!important}
${r} .tabstrip>.rtab:not(.active):hover{background:#fafbfc!important;color:#1b2230!important}
${r} .tabstrip>.rtab.active{background:#fff!important;background-image:none!important;color:#1b2230!important;border:1px solid #f4a9c9!important;border-bottom:0!important;box-shadow:inset 0 2px 0 var(--k-pink)!important}
${r} .rtab .tname{color:inherit!important}
${r} .rtab.active .tname{font-weight:700!important}
${r} .rtab .dirty{background:var(--k-pink)!important;box-shadow:none!important}
${r} .rtab .close{color:#8a93a3!important;background:transparent!important}
${r} .rtab .close:hover{background:#f3f5f9!important;color:#1b2230!important}
${r} .newtab,${r} .tab-overflow-btn{background:transparent!important;border-color:transparent!important;color:#334155!important;box-shadow:none!important}
${r} .newtab:hover,${r} .tab-overflow-btn:hover{background:#fff!important;border-color:#e6e9f0!important}
${r} .tab-overflow-btn .method-arrow{border-color:#5b6474!important}

/* ---------- breadcrumb + URL bar ---------- */
${r} .chibi-crumbs .oc-ico{background:#fff!important;border:1px solid var(--k-pink-line)!important;color:var(--k-pink)!important;box-shadow:none!important}
${r} .chibi-crumbs .oc-path{color:#8a93a3!important}
${r} .chibi-crumbs .oc-path b{color:#1b2230!important;font-weight:700!important}
${r} .chibi-crumbs .oc-path i{color:#b5bcc8!important}
${r} .chibi-crumbs .oc-desc{color:#8a93a3!important}
${r} .urlwrap{background:#fff!important;border:1px solid #e0e4ec!important;box-shadow:none!important}
${r} .urlwrap:focus-within{border-color:#f4a9c9!important;box-shadow:0 0 0 3px rgba(240,67,140,.10)!important;animation:none!important}
${r} #methodButton,${r} .urlwrap .method-button{background:#f6f7fa!important;background-image:none!important;border:0!important;border-right:1px solid #e0e4ec!important;box-shadow:none!important;color:var(--get)!important}
${r} #methodLabel{font-weight:800!important;text-shadow:none!important}
${r} .urlwrap .method-arrow{border-color:#5b6474!important}
${r} .urlwrap .url-hl{color:#1b2230!important;font-family:var(--sans)!important}
${r} .urlwrap .url{caret-color:var(--k-pink)!important}
${r} .url-hl .var,${r} .url-hl .v,${r} .url-hl [class*="var"]{color:#1b2230!important;background:transparent!important;text-shadow:none!important}
${r} #send,${r} .send-button{background:linear-gradient(180deg,#f65a9b,#ec3a86)!important;background-image:linear-gradient(180deg,#f65a9b,#ec3a86)!important;color:#fff!important;border:1px solid #e0357d!important;box-shadow:0 4px 12px rgba(240,67,140,.30),inset 0 1px 0 rgba(255,255,255,.25)!important;-webkit-box-reflect:below 0 linear-gradient(transparent,transparent)!important;text-shadow:none!important}
${r} #send:hover{filter:brightness(1.04)!important;box-shadow:0 6px 16px rgba(240,67,140,.36),inset 0 1px 0 rgba(255,255,255,.25)!important}
${r} #send::after{background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent)!important}
${r} #save{background:var(--k-navy)!important;background-image:none!important;border:1px solid var(--k-navy)!important;color:#fff!important;box-shadow:0 2px 6px rgba(30,42,68,.25)!important}
${r} #save:hover{background:var(--k-navy-2)!important}
${r} #save svg,${r} #save span{color:#fff!important}
${r} .urlbar .btn:not(#send):not(#save):not(.primary){background:#fff!important;background-image:none!important;border:1px solid #e0e4ec!important;color:#1b2230!important;box-shadow:none!important}
${r} .urlbar .btn:not(#send):not(#save):not(.primary):hover{background:#f6f7fa!important;border-color:#d5dbe6!important}
${r} .urlbar .iconbtn{background:#fff!important;border:1px solid #e0e4ec!important;color:#334155!important;box-shadow:none!important}
${r} .resolved,${r} .resolved *{color:#5b6474!important;text-shadow:none!important}
${r} .resolved code,${r} .resolved .base,${r} .resolved>span:first-of-type,${r} .resolved b{background:#f6f7fa!important;border:1px solid #e6e9f0!important;color:#1b2230!important;box-shadow:none!important}

/* ---------- sub-tabs (request + response) ---------- */
${r} .subtabs{background:transparent!important;border-bottom:1px solid #eef0f4!important}
${r} .subtab{color:#5b6474!important;background:transparent!important;box-shadow:none!important;border:0!important;text-shadow:none!important;font-weight:500!important}
${r} .subtab:hover{color:#1b2230!important;background:transparent!important}
${r} .subtab.active{color:#1b2230!important;font-weight:700!important;background:transparent!important}
${r} .subtab.active::before,${r} .subtab.active::after{background:none!important;box-shadow:none!important}
${r} .c-ink{background:var(--k-pink)!important;box-shadow:none!important;height:2px!important;border-radius:2px!important}
${r} .cnt{color:var(--k-green)!important;text-shadow:none!important}
${r} .cnt:not(:empty){background:var(--k-green-soft)!important;border:1px solid var(--k-green-line)!important;border-radius:999px!important;padding:1px 6px!important;font-size:11px!important;font-weight:700!important;margin-left:6px!important;min-width:0!important;height:auto!important;line-height:14px!important}

/* ---------- request panel: forms, tables, light editor ---------- */
${r} #reqPanel,${r} .pane-req .panel{background:transparent!important;color:#1b2230!important}
${r} #reqPanel>*:not(.editor):not(.radios):not(.aew-body-quick):not(.hint){--fg:#1b2230}
${r} #reqPanel .hint,${r} .hint{color:#8a93a3!important}
${r} #reqPanel .radios label{color:#334155!important}
${r} #reqPanel .radios label.aew-checked{color:#1b2230!important}   /* no bold: a wider label pushed the next radios sideways */
${r} input[type=radio],${r} input[type=checkbox]{accent-color:var(--k-pink)!important}
${r} .pane-req table,${r} .panel table,${r} .kv{background:#fff!important;border-color:#e6e9f0!important;box-shadow:none!important}
${r} .pane-req th,${r} .panel th{background:#f8f9fb!important;color:#5b6474!important;border-color:#e6e9f0!important;text-shadow:none!important}
${r} .pane-req td,${r} .panel td{background:#fff!important;color:#1b2230!important;border-color:#eef0f4!important}
${r} .pane-req .section-title,${r} .panel h3,${r} .panel h4,${r} .panel .ttl{color:#1b2230!important;background:transparent!important}
${r} #reqPanel>div,${r} #reqPanel>section{background-image:none!important}
${r} #reqPanel [class*="card"],${r} #reqPanel .box,${r} #reqPanel .group{background:#fff!important;border-color:#e6e9f0!important;box-shadow:none!important}
${r} #reqPanel .editor,${r} .pane-req .editor{background:#fafbfd!important;border:1px solid #e6e9f0!important;box-shadow:none!important;border-radius:12px!important}
${r} #reqPanel .editor .gutter,${r} #reqPanel .editor .ln,${r} #reqPanel .editor .line-no,${r} #reqPanel .editor [class*="gutter"]{background:#fff!important;color:#5b6474!important;border-color:#eef0f4!important}
${r} #reqPanel .editor textarea,${r} #reqPanel .editor .hl{color:#1b2230!important;background:transparent!important;caret-color:var(--k-pink)!important}
${r} #reqPanel .editor .hl .j-k{color:#1d4ed8!important}
${r} #reqPanel .editor .hl .j-s{color:#d9307a!important}
${r} #reqPanel .editor .hl .j-n{color:#15803d!important}
${r} #reqPanel .editor .hl .j-b,${r} #reqPanel .editor .hl .j-null{color:#7c3aed!important}
${r} #reqPanel .editor .hl .j-p{color:#334155!important}
${r} #reqPanel .editor .hl .s-comment,${r} #reqPanel .editor .hl .j-c,${r} #reqPanel .editor .hl .cm{color:#8a93a3!important}
${r} #reqPanel .editor .hl .s-keyword{color:#7c3aed!important}
${r} #reqPanel .editor .hl .s-string{color:#d9307a!important}
${r} #reqPanel .editor .hl .s-number{color:#15803d!important}
/* V93 \u2014 script editor "text shadow" (ghost text) fix.
   Studio's global "*:not(.logo b){-webkit-text-fill-color:currentColor}" (specificity 2,2,2)
   outranked the Chibi rule that keeps the overlay textarea's fill transparent (2,1,1), and the rule
   above then painted that textarea #1b2230. The real textarea text was drawn ON TOP of the coloured
   highlight mirror, 1px off (textarea border:0 vs .hl 1px border) \u2014 which read as a heavy dark shadow
   under every token in Pre-request / Post-response / AI Tests. Keep the textarea invisible (caret and
   selection only), strip any text-shadow from the mirror, and align both layers pixel-exactly. */
${r} #reqPanel .editor textarea.raw,${r} #reqPanel #preScript,${r} #reqPanel #testScript,${r} .editor textarea.raw,
${r} #aewTestDock #aewGeneratedTests,${r} #aewProModal #aewGeneratedTests{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:var(--k-pink)!important}
${r} #reqPanel .editor textarea.raw::placeholder,${r} #reqPanel #preScript::placeholder,${r} #reqPanel #testScript::placeholder,${r} .editor textarea.raw::placeholder{color:#a3abb9!important;-webkit-text-fill-color:#a3abb9!important;text-shadow:none!important}
${r} .editor .hl,${r} .editor .hl *,${r} #aewTestDock .aew-generated-highlight,${r} #aewTestDock .aew-generated-highlight *,${r} #aewProModal .aew-generated-highlight,${r} #aewProModal .aew-generated-highlight *{text-shadow:none!important;filter:none!important}
${r} #reqPanel .editor>.hl,${r} #reqPanel .editor>textarea.raw{border:0!important}

/* V93b \u2014 Studio is a LIGHT surface, but it inherited the Chibi-dark syntax palette.
   (a) Studio's root --j-* / --code-* were light pastels meant for the dark response code block, so
       every token that uses those vars on a white surface (body/mock editors, AI Tests, headers kv,
       JSON diff, timing, flow run logs, code panel) was near-invisible.
   (b) The dark layer hard-codes near-white token colours for script editors (.s-identifier #e6edf7,
       .s-property #79b8ff, .s-function #56d4dd, .s-operator #d5deeb) and for the AI Tests dock (tk-*),
       and Studio only overrode keyword/string/number/comment \u2014 plain code stayed white-on-white.
   Fix: dark-on-light palette at the root; the pastel palette is re-scoped to the containers that are
   actually dark (k-code), and every script / AI-test token gets an explicit readable colour. */
${r}{--j-key:#1d4ed8!important;--j-str:#c2185b!important;--j-num:#15803d!important;--j-bool:#7c3aed!important;--j-null:#be123c!important;--j-punct:#475569!important;
  --code-key:#1d4ed8!important;--code-string:#c2185b!important;--code-number:#15803d!important;--code-keyword:#7c3aed!important;--code-comment:#6b7385!important}
${r} #resPanel .code,${r} #resPanel pre,${r} .res-body,${r} #resPanel>.res-tree,${r} #resPanel .out{
  --j-key:#a5d6ff;--j-str:#ff7eb6;--j-num:#b9e28c;--j-bool:#c4b5fd;--j-null:#fda4af;--j-punct:#e6e8ee;
  --code-key:#a5d6ff;--code-string:#ff7eb6;--code-number:#b9e28c;--code-keyword:#c4b5fd;--code-comment:#8a93a3}

/* V95 \u2014 syntax token CONTRACT. The dark layer's token rules read var(--syn-<role>, <dark default>);
   a surface only declares the roles below instead of re-targeting every selector (V93b needed ~30
   selector overrides and still missed #aewProModal). Roles: ident prop fn pm kw str num lit comment op
   punc assert chain not title, plus --syn-tint (string/number wash) and --syn-not-bg.
   tests/check_v95_theme_contrast.py enforces >= 3:1 for every role on every theme. */
${r}{--syn-ident:#1b2230;--syn-prop:#0550ae;--syn-fn:#1d4ed8;--syn-pm:#0e7490;--syn-kw:#7c3aed;--syn-str:#c2185b;
  --syn-num:#15803d;--syn-lit:#b45309;--syn-comment:#6b7385;--syn-op:#475569;--syn-punc:#64748b;--syn-assert:#c026d3;
  --syn-chain:#6d28d9;--syn-not:#b45309;--syn-title:#c2410c;--syn-tint:transparent;--syn-not-bg:#fef3c7}
${r} .editor .hl,${r} #reqPanel.aew-rp-script .editor>.hl{color:var(--syn-ident)!important;opacity:1!important}
${r} .editor .hl .s-function,${r} .editor .hl .s-keyword,${r} #aewTestDock .tk-kw,${r} #aewTestDock .tk-pm{font-weight:600!important}
${r} .editor .hl .s-comment{font-style:italic!important}
${r} .editor .hl .j-k{color:#1d4ed8!important}${r} .editor .hl .j-s{color:#c2185b!important}${r} .editor .hl .j-n{color:#15803d!important}
${r} .editor .hl .j-b,${r} .editor .hl .j-null{color:#7c3aed!important}${r} .editor .hl .j-p{color:#475569!important}

/* AI Tests dock + AI tests modal (white in Studio). The dock consumes the contract through the dark
   layer; the modal has no dark-layer rules, so it maps the same roles here. */
${r} #aewTestDock .aew-generated-highlight,${r} #aewProModal .aew-generated-highlight{color:var(--syn-ident)!important;background:transparent!important}
${r} #aewTestDock .aew-dock-gutter,${r} #aewTestDock .aew-dock-gutter div{color:#8a93a3!important}
${r} #aewProModal .tk-kw{color:var(--syn-kw)!important}${r} #aewProModal .tk-pm{color:var(--syn-pm)!important}${r} #aewProModal .tk-fn{color:var(--syn-fn)!important}
${r} #aewProModal .tk-var{color:var(--syn-ident)!important}${r} #aewProModal .tk-field{color:var(--syn-prop)!important}${r} #aewProModal .tk-assert{color:var(--syn-assert)!important}
${r} #aewProModal .tk-chain{color:var(--syn-chain)!important}${r} #aewProModal .tk-not{color:var(--syn-not)!important;background:var(--syn-not-bg)!important}
${r} #aewProModal .tk-title{color:var(--syn-title)!important}${r} #aewProModal .tk-str{color:var(--syn-str)!important}${r} #aewProModal .tk-num{color:var(--syn-num)!important}
${r} #aewProModal .tk-lit{color:var(--syn-lit)!important}${r} #aewProModal .tk-op{color:var(--syn-op)!important}${r} #aewProModal .tk-punc{color:var(--syn-punc)!important}
${r} #aewProModal .tk-comment{color:var(--syn-comment)!important;font-style:italic!important}
${r} :is(#aewTestDock,#aewProModal) :is(.tk-kw,.tk-pm,.tk-fn,.tk-var,.tk-field,.tk-assert,.tk-chain,.tk-title,.tk-op,.tk-punc,.tk-comment){background:transparent!important}


/* V95 \u2014 any highlight-overlay editor (.editor > .hl + textarea: script editors, Mock body \u2026) keeps the
   textarea see-through: no own text, no own background. The generic field rule :is(\u2026 #specialPane
   input:not(..) \u2026) is (1,3,2) and painted an opaque background over the Mock body highlight; the
   :not(#_) pair lifts this contract above it. Only applies when a .hl sibling exists, so plain
   textareas are untouched. Enforced by tests/check_v95_theme_contrast.py. */
${t} .editor>.hl~textarea.raw:not(#_):not(#__){color:transparent!important;-webkit-text-fill-color:transparent!important;background:transparent!important;text-shadow:none!important}
${t} .editor>.hl~textarea.raw:not(#_):not(#__)::placeholder{-webkit-text-fill-color:var(--fg3,#8a93a3)!important}
${r} .editor>.hl~textarea.raw:not(#_):not(#__){color:transparent!important;-webkit-text-fill-color:transparent!important;background:transparent!important}
${r} .editor>.hl~textarea.raw:not(#_):not(#__)::placeholder{-webkit-text-fill-color:#a3abb9!important}
${r} .editor.mock-editor{background:#fff!important;border-radius:12px!important}

/* V93c \u2014 Code laboratory picker: ONE field, even border, same height as the icon buttons.
   Studio's generic ".cselect-btn" field rules (border 1.5px, radius 14, focus ring; :is(... #resSearch)
   gives them ID specificity) turned the inner button into a second box inside .code-language, and the
   dark layer's min-height:36px overflowed the 34px wrapper, so overflow:hidden clipped its right/bottom
   edge \u2014 the uneven pink border. The wrapper is the field; the button inside is borderless. */
${r} #codePane .code-toolbar{gap:6px!important;align-items:center!important}
${r} #codePane .code-language{height:36px!important;box-sizing:border-box!important;padding:0 0 0 11px!important;gap:6px!important;border:1.5px solid #ebe7f2!important;border-radius:12px!important;background:#fff!important;box-shadow:none!important;overflow:hidden!important}
${r} #codePane .code-language:focus-within,${r} #codePane .code-language.aew-has-open,${r} #codePane .code-language:has(.cselect.open){border-color:#f4a9c9!important;box-shadow:0 0 0 3px rgba(240,67,140,.10)!important}
${r} #codePane .code-language .cselect{height:100%!important;border:0!important;padding:0!important;background:transparent!important}
${r} #codePane .code-language .cselect-btn,${r} #codePane .code-language .cselect-btn:hover,${r} #codePane .code-language .cselect-btn:focus,${r} #codePane .code-language .cselect-btn:focus-visible,${r} #codePane .code-language .cselect.open>.cselect-btn{
  height:100%!important;min-height:0!important;margin:0!important;padding:0 11px 0 0!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;outline:none!important}
${r} #codePane .code-toolbar .iconbtn{width:36px!important;height:36px!important;min-width:36px!important;box-sizing:border-box!important;border:1.5px solid #ebe7f2!important;border-radius:12px!important;background:#fff!important;box-shadow:none!important}
${r} #codePane .code-toolbar .iconbtn:hover{border-color:#f4a9c9!important;background:#fff7fb!important}
/* Monaco on the white Studio surface: no dark current-line frame. */
${r} #codePane .monaco-editor .view-overlays .current-line,${r} #codePane .monaco-editor .margin-view-overlays .current-line-margin{border-color:transparent!important;background:#faf7fd!important}

/* ---------- generic controls ---------- */
${r} input,${r} textarea,${r} select{color:#1b2230!important}
${r} input::placeholder,${r} textarea::placeholder{color:#a3abb9!important}
${r} .btn,${r} button.mini{background:#fff!important;background-image:none!important;border:1px solid #e0e4ec!important;color:#1b2230!important;box-shadow:none!important;text-shadow:none!important;border-radius:10px!important}
${r} .btn:hover,${r} button.mini:hover{background:#f6f7fa!important;border-color:#d5dbe6!important;color:#1b2230!important;transform:none!important}
${r} .btn.primary{background:linear-gradient(180deg,#f65a9b,#ec3a86)!important;border-color:#e0357d!important;color:#fff!important}
${r} .iconbtn{color:#334155!important}
${r} .splitter{background:transparent!important}
${r} .splitter::before,${r} .splitter::after{background:#d5dbe6!important;box-shadow:none!important}

/* ---------- response head ---------- */
${r} .res-head{background:#fff!important;border-bottom:1px solid #eef0f4!important;color:#1b2230!important}
${r} #resStat{color:#8a93a3!important}
${r} #resStat b{color:#1b2230!important;font-weight:600!important}
${r} #resStat .pill{box-shadow:none!important;text-shadow:none!important;font-weight:700!important;border-radius:10px!important;animation:none!important}
${r} #resStat .pill::before{background:currentColor!important;box-shadow:none!important}
${r} .response-pro-actions .pro-action,${r} #aewDiffBtn,${r} #aewAiDebug,${r} #aewAiTests{background:var(--k-navy)!important;background-image:none!important;border:1px solid var(--k-navy)!important;color:#fff!important;box-shadow:none!important;text-shadow:none!important;font-weight:600!important;animation:none!important;border-radius:8px!important}
${r} .response-pro-actions .pro-action:hover{background:var(--k-navy-2)!important;color:#fff!important}
${r} .response-pro-actions .pro-action::before,${r} .response-pro-actions .pro-action::after{content:none!important}
${r} #resMenu{background:transparent!important;border-color:transparent!important;color:#334155!important}

/* ---------- response toolbar ---------- */
${r} #resPanel{background:#fff!important;color:#1b2230!important}
${r} .res-toolbar{background:#fff!important;border:0!important;box-shadow:none!important}
${r} .viewsel{background:#fff!important;border:1px solid #e0e4ec!important;box-shadow:none!important;border-radius:10px!important;padding:3px!important}
${r} .viewsel button{background:transparent!important;color:#1b2230!important;box-shadow:none!important;border:0!important;text-shadow:none!important;font-weight:500!important;border-radius:8px!important}
${r} .viewsel button:hover{background:#f6f7fa!important}
${r} .viewsel button.active{background:var(--k-pink-soft)!important;color:var(--k-pink)!important;font-weight:700!important;box-shadow:none!important}
${r} .viewsel button+button{border-left:0!important}
${r} .cselect-btn,${r} .res-toolbar .sel{background:#fff!important;border:1px solid #e0e4ec!important;color:#1b2230!important;box-shadow:none!important;border-radius:10px!important}
${r} .cselect-label{color:#1b2230!important;font-weight:600!important}
${r} .cselect-btn .method-arrow{border-color:#5b6474!important}
${r} #resSearch,${r} .res-toolbar .srch{background:#fff!important;border:1px solid #e0e4ec!important;color:#1b2230!important;box-shadow:none!important;border-radius:10px!important}
${r} .res-toolbar button.mini{border-radius:999px!important;padding:0 14px!important}
${r} #wrapBtn.on,${r} .res-toolbar button.mini.on{background:linear-gradient(180deg,#f65a9b,#ec3a86)!important;border-color:#e0357d!important;color:#fff!important;box-shadow:0 3px 8px rgba(240,67,140,.28)!important}
${r} .aew-more>button.mini{border-radius:10px!important;padding:0!important}

/* ---------- dark code surface (response) ---------- */
${r} #resPanel .code,${r} #resPanel pre,${r} .res-body,${r} #resPanel>.res-tree,${r} #resPanel .out{background:var(--k-code)!important;border:1px solid var(--k-code)!important;border-radius:10px!important;color:#e6e8ee!important;box-shadow:none!important}
${r} #resPanel .code::before,${r} #resPanel .code::after{content:none!important}
${r} #resPanel .code .cl:hover{background:rgba(255,255,255,.03)!important}
${r} #resPanel .code .no,${r} .code .ln,${r} .code .gutter,${r} .line-no{color:var(--k-code-no)!important;background:transparent!important}
${r} #resPanel .code .fold{color:#6b7385!important}
${r} #resPanel .code .j-k,${r} #resPanel .out .j-k{color:var(--j-key)!important;font-weight:500!important}
${r} #resPanel .code .j-s,${r} #resPanel .out .j-s{color:var(--j-str)!important}
${r} #resPanel .code .j-p,${r} #resPanel .out .j-p{color:var(--j-punct)!important}
${r} #resPanel .code mark,${r} #resPanel mark{background:rgba(240,67,140,.35)!important;color:#fff!important}
${r} .json-tree,${r} .res-tree{color:#e6e8ee}
${r} #resPanel table{background:#fff!important;color:#1b2230!important}
${r} #resPanel th{background:#f8f9fb!important;color:#5b6474!important}
${r} #resPanel td{background:#fff!important;color:#1b2230!important;border-color:#eef0f4!important}
${r} .res-empty,${r} .res-placeholder,${r} #resPanel .empty{color:#8a93a3!important}
${r} .res-loading{color:#5b6474!important}
${r} .res-loading::before{background:linear-gradient(90deg,transparent,#f0438c,transparent) no-repeat!important}

/* ---------- stored responses ---------- */
${r} .saved-res{background:#fff!important;border-top:1px solid #eef0f4!important;color:#1b2230!important}
${r} .saved-res .sr-head{color:#8a93a3!important;text-transform:uppercase;letter-spacing:.04em;font-size:11px!important;font-weight:600!important}
${r} .saved-res .sr-row{background:#fff!important;border:1px solid #e6e9f0!important;border-radius:10px!important;padding:0 10px!important;color:#1b2230!important}
${r} .saved-res .sr-row .name{color:#1b2230!important;font-weight:500}
${r} .saved-res .sr-row .name span{color:#8a93a3!important}
${r} .saved-res .pill{border-radius:6px!important;font-weight:700!important;padding:0 6px!important}

/* ---------- right rail + footer ---------- */
${r} .right-rail button{background:transparent!important;color:#5b6474!important;box-shadow:none!important}
${r} .right-rail button:hover{background:#f6f7fa!important;color:#1b2230!important}
${r} .right-rail button.active{background:var(--k-pink-soft)!important;color:var(--k-pink)!important}
${r} .right-rail button svg{filter:none!important}
${r} .rail-orbit{background:#fde8f1!important;border:2px solid var(--k-pink-line)!important;box-shadow:none!important}
${r} .rail-orbit i{background:var(--k-pink)!important;box-shadow:none!important}
${r} .footbar,${r} .foot-tabs{color:#1b2230!important}
${r} .foot-tabs button{color:#5b6474!important;background:transparent!important;text-shadow:none!important}
${r} .foot-tabs button.active{color:#1b2230!important;font-weight:700!important;box-shadow:inset 0 -2px 0 var(--k-pink)!important}
${r} .foot-tabs button.active::after,${r} .foot-tabs button.active::before{background:var(--k-pink)!important;box-shadow:none!important}
${r} .foot-body,${r} #footBody{background:#fff!important;color:#1b2230!important}
${r} .foot-filter{color:#5b6474!important}

/* ---------- menus, modals, toasts, tooltips ---------- */
${r} .overlay{background:rgba(27,34,48,.28)!important;-webkit-backdrop-filter:blur(2px)!important;backdrop-filter:blur(2px)!important}
${r} .modal{background:#fff!important;background-image:none!important;border:1px solid #e6e9f0!important;color:#1b2230!important;box-shadow:0 24px 60px rgba(16,24,40,.18)!important}
${r} .modal *{text-shadow:none!important}
${r} .modal h2,${r} .modal h3,${r} .modal-head,${r} .modal-title{color:#1b2230!important}
${r} .menu,${r} .dropdown,${r} .popover,${r} #themeMenu,${r} .method-menu,${r} .cselect-menu,${r} .ctx-menu,${r} .cmdk,${r} [role="menu"],${r} [role="listbox"]{background:#fff!important;background-image:none!important;border:1px solid #e6e9f0!important;color:#1b2230!important;box-shadow:0 16px 40px rgba(16,24,40,.14)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
${r} .menu button,${r} .dropdown button,${r} #themeMenu button,${r} .method-menu button,${r} .cselect-menu button,${r} [role="menu"] button,${r} [role="option"]{color:#1b2230!important;background:transparent!important}
${r} .menu button:hover,${r} .dropdown button:hover,${r} #themeMenu button:hover,${r} .method-menu button:hover,${r} .cselect-menu button:hover,${r} [role="option"]:hover,${r} [role="option"][aria-selected="true"],${r} .theme-opt.active{background:var(--k-pink-soft)!important;color:var(--k-pink-2)!important}
${r} .aew-toast{background:#fff!important;background-image:none!important;border:1px solid #e6e9f0!important;color:#1b2230!important;box-shadow:0 16px 40px rgba(16,24,40,.14)!important}
${r} .aew-toast .aew-t-msg,${r} .aew-toast *{color:#1b2230;text-shadow:none!important}
${r} .aew-toast .aew-t-x{color:#8a93a3!important}
${r} [role="tooltip"],${r} .tooltip,${r} .aew-tip{background:#1b2230!important;color:#fff!important;border-color:#1b2230!important}
${r} ::-webkit-scrollbar-thumb{background:#d5dbe6!important;border-radius:999px!important;border:2px solid transparent!important;background-clip:padding-box!important;box-shadow:none!important}
${r} ::-webkit-scrollbar-thumb:hover{background:#b9c1cf!important;background-clip:padding-box!important}
${r} ::-webkit-scrollbar-track{background:transparent!important}
${r} #resPanel .code::-webkit-scrollbar-thumb,${r} #resPanel pre::-webkit-scrollbar-thumb{background:#4a5163!important;background-clip:padding-box!important}
/* Chromium ignores "-webkit-box-reflect:none" here, so the base reflections are cancelled with a
   fully transparent mask instead. */
/* ---------- V81.1 \u2014 remnant clean-up (found by an orange/dark computed-style scan) ---------- */
${r} #send,${r} .send-button,${r} .left-rail .rail-cap,${r} .brand-mark{-webkit-box-reflect:below 0 linear-gradient(transparent,transparent)!important}
${r} .urlwrap .url,${r} .urlwrap input.url{color:transparent!important;-webkit-text-fill-color:transparent!important;background:transparent!important;caret-color:var(--k-pink)!important}
${r} .urlwrap .url::placeholder{color:#a3abb9!important;-webkit-text-fill-color:#a3abb9!important}
${r} .pane-req>#reqPanel,${r} .pane-res>#resPanel{background:transparent!important;background-image:none!important;box-shadow:none!important}
${r} .splitter::after{background:transparent!important;box-shadow:none!important}
${r} .splitter::before{background:#d5dbe6!important;border-radius:999px!important}
${r} .splitter:hover::before{background:var(--k-pink)!important}
${r} .c-ink::before,${r} .c-ink::after{content:none!important;background:none!important;box-shadow:none!important}
${r} .c-ripple{box-shadow:none!important}
${r} .body::before,${r} .body::after,${r} .main::before,${r} .main::after{background:none!important;background-image:none!important;box-shadow:none!important}
${r} :is(.side-search,#envButton,.cselect-btn,.srch,#resSearch,input.field,input.inp,.inp,select.sel,select.field,textarea.raw,textarea.field,.engineering-overlay input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea){background-image:none!important;box-shadow:none!important}
${r} :is(input.field,input.inp,.inp,select.sel,select.field,textarea.raw,textarea.field,.engineering-overlay input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea){background-color:#fff!important;border-color:#e0e4ec!important}
${r} :is(.side-search,.cselect-btn,.srch,#resSearch,input.field,input.inp,.inp,select.sel,textarea.raw,.engineering-overlay input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea):focus-within,
${r} :is(.cselect-btn,.srch,#resSearch,input.field,input.inp,.inp,select.sel,textarea.raw,.engineering-overlay input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea):focus{border-color:#f4a9c9!important;box-shadow:0 0 0 3px rgba(240,67,140,.10)!important}
${r} .modal input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),${r} .modal select:not(:where([data-aew-plain])),${r} .modal textarea:not(:where([data-aew-plain])),
${r} #specialPane input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),${r} #specialPane select,${r} #specialPane textarea{background:#fff!important;background-image:none!important;border:1px solid #e0e4ec!important;box-shadow:none!important;color:#1b2230!important}
${r} .side-head .linkbtn{background:#fff!important;border:1px solid #e3e7ee!important;color:#334155!important}
/* ---------- V81.2 \u2014 one divider under the sub-tabs + full-size toolbar pills ---------- */
/* The head (.req-tabs-head / .res-head) draws the single full-width divider; the tab strip inside
   it must not draw its own, otherwise two lines appear a few pixels apart. */
${r} .req-tabs-head>.subtabs,${r} .res-head>.subtabs,${r} .req-tabs-head .subtabs,${r} .res-head .subtabs{border-bottom:0!important;box-shadow:none!important}
${r} .req-tabs-head,${r} .res-head{border-bottom:1px solid #eef0f4!important;box-shadow:none!important}
${r} .req-tabs-head::before,${r} .req-tabs-head::after,${r} .res-head::before,${r} .res-head::after{content:none!important}
${r} .res-toolbar{align-items:center!important}
${r} .res-toolbar #wrapBtn,${r} .res-toolbar #copyRes{display:inline-flex!important;align-items:center!important;justify-content:center!important;height:32px!important;min-height:32px!important;padding:0 16px!important;font-size:13px!important;line-height:1!important;font-weight:600!important;border-radius:999px!important;white-space:nowrap}
${r} .res-toolbar #copyRes{font-weight:500!important}
${r} .res-toolbar .aew-more{display:inline-flex!important;align-items:center!important;height:32px!important;width:auto!important}
${r} .res-toolbar .aew-more>button{display:inline-flex!important;align-items:center!important;justify-content:center!important;width:32px!important;min-width:32px!important;height:32px!important;min-height:32px!important;padding:0!important;border-radius:10px!important;font-size:14px!important;line-height:1!important;color:#334155!important}
/* "API" dark, "Studio" pink \u2014 the split point is measured in JS (--k-api-w) */
${r} .logo b{background:linear-gradient(90deg,#1b2230 0,#1b2230 var(--k-api-w,2.15em),#f0438c var(--k-api-w,2.15em),#f0438c 100%)!important;-webkit-background-clip:text!important;background-clip:text!important;color:transparent!important;-webkit-text-fill-color:transparent!important}
/* ===================== V82 \u2014 Chibi 3D "puffy" pass =====================
   Same layout as V81; this pass is what makes it read as chibi rather than just "light":
   rounder cards, puffy 3D buttons with a coloured bottom edge that presses down on click,
   candy method chips, bubble rail icons, a sparkle-dotted pastel page, a blinking/bobbing
   mascot and small bouncy hovers. All motion is off under prefers-reduced-motion. */
${r}{
  --c-radius:22px;--c-radius-sm:14px;--r:12px;--r-lg:18px;
  --k-card-shadow:0 2px 0 #ece4f3,0 12px 28px rgba(186,120,170,.10);
  --k-edge-pink:#c9286d;--k-edge-navy:#0d1528;--k-edge-white:#e4e0ee;--k-edge-mint:#9fdcb7;
}
${r} body{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'%3E %3Cpath d='M24 14l2 6 6 2-6 2-2 6-2-6-6-2 6-2z' fill='%23f9a8d4' opacity='.22'/%3E %3Cpath d='M86 70l1.4 4.2 4.2 1.4-4.2 1.4L86 81.2l-1.4-4.2-4.2-1.4 4.2-1.4z' fill='%23c4b5fd' opacity='.4'/%3E %3Ccircle cx='72' cy='22' r='2' fill='%2393c5fd' opacity='.22'/%3E%3Ccircle cx='30' cy='88' r='2.4' fill='%23f9a8d4' opacity='.3'/%3E %3Ccircle cx='104' cy='104' r='1.6' fill='%23fcd34d' opacity='.4'/%3E%3Ccircle cx='8' cy='52' r='1.4' fill='%23c4b5fd' opacity='.4'/%3E%3C/svg%3E") 0 0/120px 120px repeat,radial-gradient(1200px 600px at 12% -10%,#ffe4f1 0%,transparent 60%),radial-gradient(900px 600px at 100% 0%,#e6ecff 0%,transparent 55%),radial-gradient(900px 700px at 60% 110%,#f1e8ff 0%,transparent 60%),#f6f4fb!important}

/* puffy cards */
${r} .topbar,${r} .side-body,${r} .right-rail,${r} .footbar,${r} .request-workspace>.pane-req,${r} .request-workspace>.pane-res{
  border:2px solid #fff!important;box-shadow:var(--k-card-shadow)!important}
${r} .topbar,${r} .side-body,${r} .right-rail,${r} .footbar{border-radius:22px!important}
${r} .request-workspace>.pane-res{border-radius:22px!important}
${r} .request-workspace>.pane-req{border-radius:0 22px 22px 22px!important}

/* ---- 3D buttons: coloured bottom edge + press-down ---- */
${r} #send{border-radius:14px!important;border:0!important;box-shadow:0 4px 0 var(--k-edge-pink),0 10px 18px rgba(240,67,140,.32),inset 0 2px 0 rgba(255,255,255,.35)!important;transition:transform .12s ease,box-shadow .12s ease,filter .15s!important}
${r} #send:hover{transform:translateY(-1px)!important;box-shadow:0 5px 0 var(--k-edge-pink),0 12px 22px rgba(240,67,140,.38),inset 0 2px 0 rgba(255,255,255,.35)!important}
${r} #send:active{transform:translateY(3px)!important;box-shadow:0 1px 0 var(--k-edge-pink),0 4px 8px rgba(240,67,140,.3),inset 0 2px 0 rgba(255,255,255,.3)!important}
${r} #save,${r} .response-pro-actions .pro-action,${r} #aewDiffBtn,${r} #aewAiDebug,${r} #aewAiTests{border:0!important;box-shadow:0 3px 0 var(--k-edge-navy),0 6px 12px rgba(30,42,68,.22),inset 0 1px 0 rgba(255,255,255,.14)!important;transition:transform .12s ease,box-shadow .12s ease!important}
${r} #save{border-radius:14px!important}
${r} .response-pro-actions .pro-action{border-radius:10px!important}
${r} #save:hover,${r} .response-pro-actions .pro-action:hover{transform:translateY(-1px)!important}
${r} #save:active,${r} .response-pro-actions .pro-action:active{transform:translateY(2px)!important;box-shadow:0 1px 0 var(--k-edge-navy),0 2px 4px rgba(30,42,68,.2)!important}
${r} .btn:not(#send):not(#save):not(.primary),${r} button.mini:not(.on),${r} .urlbar .btn:not(#send):not(#save):not(.primary),${r} .res-toolbar #copyRes,${r} .res-toolbar .aew-more>button,${r} .side-head .linkbtn,${r} .saved-res .sr-row button{
  border:1.5px solid #ebe7f2!important;box-shadow:0 3px 0 var(--k-edge-white)!important;transition:transform .12s ease,box-shadow .12s ease,background .15s!important}
${r} .urlbar .btn:not(#send):not(#save):not(.primary){border-radius:14px!important}
${r} .btn:not(#send):not(#save):not(.primary):hover,${r} button.mini:not(.on):hover,${r} .side-head .linkbtn:hover{transform:translateY(-1px)!important;background:#fff7fb!important;border-color:var(--k-pink-line)!important}
${r} .btn:not(#send):not(#save):not(.primary):active,${r} button.mini:active,${r} .side-head .linkbtn:active{transform:translateY(2px)!important;box-shadow:0 1px 0 var(--k-edge-white)!important}
${r} #wrapBtn.on,${r} .res-toolbar button.mini.on,${r} .btn.primary{border:0!important;box-shadow:0 3px 0 var(--k-edge-pink),0 6px 12px rgba(240,67,140,.28),inset 0 1px 0 rgba(255,255,255,.3)!important}
${r} #wrapBtn.on:active{transform:translateY(2px)!important;box-shadow:0 1px 0 var(--k-edge-pink)!important}
${r} .acct-avatar{box-shadow:0 3px 0 var(--k-edge-pink),0 6px 12px rgba(240,67,140,.3)!important;border:2px solid #fff!important}

/* ---- inputs: rounder, softer ---- */
${r} .urlwrap{border-radius:14px!important;border:1.5px solid #ebe7f2!important;box-shadow:inset 0 2px 0 #f6f3fa!important}
${r} .urlwrap:focus-within{border-color:#f7a8cb!important;box-shadow:0 0 0 4px rgba(240,67,140,.12)!important}
${r} #methodButton,${r} .urlwrap .method-button{background:#f7f5fb!important;border-radius:12px 0 0 12px!important}
${r} .command-hint,${r} .side-search,${r} #envButton,${r} .cselect-btn,${r} #resSearch,${r} .res-toolbar .srch{border-radius:14px!important;border:1.5px solid #ebe7f2!important}
${r} .envbar,${r} .offline-toggle,${r} #offlineWrap{border:1.5px solid #ebe7f2!important;box-shadow:0 2px 0 #f0ecf5!important}
${r} .envbar{border-radius:16px!important}
${r} #modeBadge{box-shadow:0 2px 0 #cfe0fa!important}

/* ---- candy method chips (tree, tabs, method button) ---- */
${r} .side-body .meth,${r} .tabstrip .rtab .meth,${r} #methodLabel{display:inline-flex!important;align-items:center;justify-content:center;border-radius:999px!important;background:color-mix(in srgb,currentColor 13%,#fff)!important;box-shadow:inset 0 -1.5px 0 color-mix(in srgb,currentColor 22%,transparent)!important;font-size:10px!important;font-weight:800!important;letter-spacing:.02em;padding:2px 7px!important;line-height:1.3!important}
${r} #methodLabel{font-size:12px!important;padding:3px 10px!important}
${r} .side-body .node{border-radius:12px!important;transition:background .15s,transform .15s!important}
${r} .side-body .node:hover{background:#fff4f9!important;transform:translateX(2px)}
${r} .side-body .node>span:last-child:not(:empty):not(.name){background:#f4f1f8;border-radius:999px;padding:0 7px;font-size:11px;font-weight:600}
/* V94: every method chip in the tree has the same width (like Postman's method column), so the chips' edges
   line up as well as the names; the long methods are abbreviated there (DEL, OPT) */
${r} .side-body .node>.meth{width:46px!important;min-width:46px!important;box-sizing:border-box!important;padding:2px 0!important;flex:none!important}

/* ---- request tabs: rounded bubble tops ---- */
${r} .tabstrip>.rtab{border-radius:16px 16px 0 0!important}
${r} .tabstrip>.rtab.active{border:2px solid #fff!important;border-bottom:0!important;background:linear-gradient(180deg,#fff0f6 0%,#fff 70%)!important;box-shadow:inset 0 3px 0 var(--k-pink),0 -4px 12px rgba(240,67,140,.08)!important}
${r} .rtab .dirty{width:8px!important;height:8px!important;box-shadow:0 0 0 3px rgba(240,67,140,.15)!important}
${r} .newtab,${r} .tab-overflow-btn{border-radius:12px!important}

/* ---- sub-tabs: chunky rounded ink with a tiny heart ---- */
${r} .c-ink{height:3px!important;border-radius:999px!important;background:linear-gradient(90deg,#ff7eb6,#f0438c)!important;overflow:visible!important}
${r} .c-ink::after{content:""!important;position:absolute!important;left:50%!important;top:-14px!important;width:12px!important;height:11px!important;margin-left:-6px!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 11'%3E%3Cpath d='M6 10.2S.6 6.9.6 3.5A2.8 2.8 0 0 1 6 2.3a2.8 2.8 0 0 1 5.4 1.2C11.4 6.9 6 10.2 6 10.2z' fill='%23f0438c'/%3E%3C/svg%3E") center/contain no-repeat!important;opacity:.9!important;border-radius:0!important}
${r} .cnt:not(:empty){box-shadow:inset 0 -1.5px 0 var(--k-green-line)!important}
${r} .cnt.is-dot:not(:empty){background:transparent!important;border-color:transparent!important;box-shadow:none!important}

/* ---- navigation rail: bubble icons ---- */
${r} .left-rail>button svg{background:#fff!important;padding:7px!important;margin:-7px 0 -3px!important;border-radius:14px!important;box-shadow:0 3px 0 var(--k-edge-white),0 4px 10px rgba(186,120,170,.10)!important;transition:transform .18s cubic-bezier(.34,1.56,.64,1),background .15s,box-shadow .15s!important}
${r} .left-rail>button:hover svg{transform:translateY(-2px) scale(1.06)!important;background:#fff7fb!important}
${r} .left-rail>button.active svg{background:linear-gradient(180deg,#ff6aa8,#ec3a86)!important;color:#fff!important;box-shadow:0 3px 0 var(--k-edge-pink),0 6px 14px rgba(240,67,140,.30)!important}
${r} .left-rail>button.active::after{font-weight:700!important}
${r} .left-rail .rail-cap{border-radius:16px!important;box-shadow:0 4px 0 var(--k-edge-pink),0 8px 16px rgba(240,67,140,.28)!important}
${r} .right-rail button{border-radius:12px!important}
${r} .right-rail button.active{box-shadow:0 2px 0 var(--k-pink-line)!important}

/* ---- status + stored responses ---- */
${r} #resStat .pill{border-radius:999px!important;padding:0 12px!important}
${r} .saved-res .pill{border-radius:999px!important}
${r} .viewsel{border-radius:14px!important;border:1.5px solid #ebe7f2!important}
${r} .viewsel button{border-radius:10px!important}
${r} .viewsel button.active{box-shadow:inset 0 -2px 0 var(--k-pink-line)!important}

/* ---- code surface: rounded with a dark 3D edge ---- */
${r} #resPanel .code,${r} #resPanel pre,${r} .res-body,${r} #resPanel .out{border-radius:16px!important;box-shadow:0 4px 0 #141722,0 10px 22px rgba(20,23,34,.18)!important}
${r} #reqPanel .editor,${r} .pane-req .editor{border-radius:16px!important;border:1.5px solid #ebe7f2!important}

/* ---- menus, toasts ---- */
${r} .menu,${r} .dropdown,${r} .popover,${r} #themeMenu,${r} .method-menu,${r} .cselect-menu,${r} .ctx-menu,${r} .cmdk,${r} [role="menu"],${r} [role="listbox"],${r} .aew-toast,${r} .modal{border-radius:18px!important;border:2px solid #fff!important;box-shadow:0 3px 0 #ece4f3,0 20px 44px rgba(120,80,140,.18)!important}
${r} .menu button,${r} #themeMenu button,${r} .method-menu button,${r} .cselect-menu button,${r} [role="option"]{border-radius:10px!important}

/* V109 \u2014 idle cost of the mascots. Their SVGs animated with continuous SMIL <animate> (eye blink, breathing,
   floating "z"s), which makes Chrome repaint every element showing the image on every frame (~60/s each), and
   the corner mascot's k-bob ran on the main thread. The SMIL is now a stepped <set> sequence on the same timing
   (tools/stepsmil.py: blink in 42 ms steps, "z" fades in 200 ms steps, breathing in 300 ms steps): the image
   only repaints when a step changes. k-bob gets its own compositor layer (will-change). */
/* ---- mascot + logo life ---- */
${r} .chibi-tagline::before{margin-bottom:6px!important;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 60'%3E %3Cdefs%3E%3CradialGradient id='g' cx='38%25' cy='30%25' r='75%25'%3E%3Cstop offset='0' stop-color='%23fff1f7'/%3E%3Cstop offset='.55' stop-color='%23ffc3dc'/%3E%3Cstop offset='1' stop-color='%23f58bb8'/%3E%3C/radialGradient%3E%3C/defs%3E %3Cpath d='M14 14c-3-6-1-10 3-10 3 0 6 4 7 7M50 14c3-6 1-10-3-10-3 0-6 4-7 7' fill='%23ffc3dc'/%3E %3Cellipse cx='32' cy='33' rx='27' ry='24' fill='url%28%23g%29'/%3E %3Cellipse cx='22' cy='20' rx='7' ry='3.5' fill='%23fff' opacity='.55'/%3E %3Cellipse cx='23' cy='31' rx='4.2' ry='5' fill='%232b2233'%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+3.78s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+3.822s' dur='.042s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.864s' dur='.042s'/%3E%3Cset attributeName='ry' to='1.06' begin='k0.begin+3.906s' dur='.084s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.99s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+4.032s' dur='.042s'/%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+4.074s' dur='.042s'/%3E%3C/ellipse%3E %3Cellipse cx='41' cy='31' rx='4.2' ry='5' fill='%232b2233'%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+3.78s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+3.822s' dur='.042s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.864s' dur='.042s'/%3E%3Cset attributeName='ry' to='1.06' begin='k0.begin+3.906s' dur='.084s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.99s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+4.032s' dur='.042s'/%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+4.074s' dur='.042s'/%3E%3C/ellipse%3E %3Cg opacity='1'%3E%3Cset attributeName='opacity' to='.87' begin='k0.begin+3.78s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.63' begin='k0.begin+3.822s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.37' begin='k0.begin+3.864s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.12' begin='k0.begin+3.906s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.13' begin='k0.begin+3.948s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.38' begin='k0.begin+3.99s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.62' begin='k0.begin+4.032s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.88' begin='k0.begin+4.074s' dur='.042s'/%3E%3Ccircle cx='24.4' cy='29.2' r='1.6' fill='%23fff'/%3E%3Ccircle cx='42.4' cy='29.2' r='1.6' fill='%23fff'/%3E%3C/g%3E %3Cellipse cx='16' cy='39' rx='4' ry='2.4' fill='%23ff7fae' opacity='.7'/%3E%3Cellipse cx='48' cy='39' rx='4' ry='2.4' fill='%23ff7fae' opacity='.7'/%3E %3Cpath d='M29 39q3 3 6 0' stroke='%232b2233' stroke-width='1.8' fill='none' stroke-linecap='round'/%3E%3Crect width='0' height='0'%3E%3Cset id='k0' attributeName='x' to='0' begin='0s;k0.end' dur='4.2s'/%3E%3C/rect%3E%3C/svg%3E")!important;width:46px!important;height:43px!important}
${r} .left-rail>button.active::before{display:none!important}
@media (prefers-reduced-motion:no-preference){
  @keyframes k-bob{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-5px) rotate(2deg)}}
  @keyframes k-wiggle{0%,100%{transform:rotate(0)}25%{transform:rotate(-8deg)}75%{transform:rotate(8deg)}}
  @keyframes k-pop{0%{transform:scale(.6);opacity:0}70%{transform:scale(1.08);opacity:1}100%{transform:scale(1)}}
  ${r} .chibi-tagline::before{animation:k-bob 3.2s ease-in-out infinite!important;transform-origin:50% 100%;will-change:transform}
  ${r} .logo:hover .brand-mark{animation:k-wiggle .5s ease-in-out!important}
  ${r} #resStat .pill{animation:k-pop .35s cubic-bezier(.34,1.56,.64,1)!important}
  ${r} .c-ink::after{animation:k-pop .3s cubic-bezier(.34,1.56,.64,1)}
}
/* ===================== V83 \u2014 mascot-only corner + extra chibi touches =====================
   The "Build / Test / Ship / with joy." text is gone: the corner now holds only the mascot,
   centred under the rail, which hops when hovered. Added: cat ears on the rail badge and the
   avatar, paw prints in the page pattern, a sleeping mascot in the empty response panel, a
   bouncing mascot instead of the spinner while a request is in flight, a flying paper plane on
   Send hover, candy scrollbars and rounded checkboxes. */
${r} body{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'%3E %3Cpath d='M24 14l2 6 6 2-6 2-2 6-2-6-6-2 6-2z' fill='%23f9a8d4' opacity='.22'/%3E %3Cpath d='M116 94l1.4 4.2 4.2 1.4-4.2 1.4-1.4 4.2-1.4-4.2-4.2-1.4 4.2-1.4z' fill='%23c4b5fd' opacity='.3'/%3E %3Cg fill='%23f9a8d4' opacity='.16' transform='translate%2896 22%29 rotate%2818%29'%3E%3Cellipse cx='0' cy='6' rx='5' ry='4.2'/%3E%3Ccircle cx='-5' cy='-1' r='2'/%3E%3Ccircle cx='-1.6' cy='-3.6' r='2'/%3E%3Ccircle cx='2.2' cy='-3.6' r='2'/%3E%3Ccircle cx='5.4' cy='-1' r='2'/%3E%3C/g%3E %3Cg fill='%23c4b5fd' opacity='.16' transform='translate%2840 118%29 rotate%28-20%29'%3E%3Cellipse cx='0' cy='6' rx='5' ry='4.2'/%3E%3Ccircle cx='-5' cy='-1' r='2'/%3E%3Ccircle cx='-1.6' cy='-3.6' r='2'/%3E%3Ccircle cx='2.2' cy='-3.6' r='2'/%3E%3Ccircle cx='5.4' cy='-1' r='2'/%3E%3C/g%3E %3Ccircle cx='72' cy='64' r='2' fill='%2393c5fd' opacity='.3'/%3E%3Ccircle cx='140' cy='146' r='1.6' fill='%23fcd34d' opacity='.4'/%3E%3Ccircle cx='8' cy='70' r='1.4' fill='%23c4b5fd' opacity='.4'/%3E%3C/svg%3E"),radial-gradient(1200px 600px at 12% -10%,#ffe4f1 0%,transparent 60%),radial-gradient(900px 600px at 100% 0%,#e6ecff 0%,transparent 55%),radial-gradient(900px 700px at 60% 110%,#f1e8ff 0%,transparent 60%)!important;background-size:160px 160px,auto,auto,auto!important}

/* mascot-only corner */
${r} .chibi-tagline{font-size:0!important;line-height:0!important;left:0!important;width:76px!important;bottom:6px!important;pointer-events:auto!important;cursor:default}
${r} .chibi-tagline b{display:none!important}
${r} .chibi-tagline::before{margin:0 auto!important;width:50px!important;height:47px!important}
${r} .chibi-tagline:hover::before{animation:k-hop .6s cubic-bezier(.34,1.56,.64,1)!important}

/* cat ears */
${r} .left-rail .rail-cap{position:relative!important;overflow:visible!important}
${r} .left-rail .rail-cap::before{content:""!important;position:absolute!important;left:-3px!important;right:-3px!important;top:-9px!important;height:13px!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 14'%3E %3Cpath d='M4 14L7 2q1-2 3 0l7 9z' fill='%23f65a9b'/%3E%3Cpath d='M36 14L33 2q-1-2-3 0l-7 9z' fill='%23f65a9b'/%3E %3Cpath d='M7.6 11L8.8 5l4.2 5z' fill='%23ffc3dc'/%3E%3Cpath d='M32.4 11L31.2 5 27 10z' fill='%23ffc3dc'/%3E%3C/svg%3E") center/100% 100% no-repeat!important;opacity:1!important;box-shadow:none!important;border:0!important;pointer-events:none;z-index:-1}
${r} .acct-avatar{position:relative!important;overflow:visible!important}
${r} .acct-avatar::before{content:""!important;position:absolute!important;left:-2px!important;right:-2px!important;top:-8px!important;height:11px!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 14'%3E %3Cpath d='M4 14L7 2q1-2 3 0l7 9z' fill='%23f65a9b'/%3E%3Cpath d='M36 14L33 2q-1-2-3 0l-7 9z' fill='%23f65a9b'/%3E %3Cpath d='M7.6 11L8.8 5l4.2 5z' fill='%23ffc3dc'/%3E%3Cpath d='M32.4 11L31.2 5 27 10z' fill='%23ffc3dc'/%3E%3C/svg%3E") center/100% 100% no-repeat!important;pointer-events:none;z-index:-1;display:block!important;opacity:1!important;border:0!important;box-shadow:none!important;transform:none!important}

/* empty response: sleeping mascot */
${r} #resPanel .waiting{color:#8a93a3!important}
${r} #resPanel .waiting::before{content:""!important;display:block!important;width:120px;height:96px;margin:0 auto 10px;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 96'%3E %3Cdefs%3E%3CradialGradient id='g' cx='38%25' cy='30%25' r='75%25'%3E%3Cstop offset='0' stop-color='%23fff1f7'/%3E%3Cstop offset='.55' stop-color='%23ffc3dc'/%3E%3Cstop offset='1' stop-color='%23f58bb8'/%3E%3C/radialGradient%3E%3C/defs%3E %3Cellipse cx='52' cy='88' rx='34' ry='5' fill='%23f3d6e6' opacity='.7'/%3E %3Cpath d='M32 38c-3-7-1-12 4-12 3 0 7 5 8 8M72 38c3-7 1-12-4-12-3 0-7 5-8 8' fill='%23ffc3dc'/%3E %3Cellipse cx='52' cy='60' rx='32' ry='27.12' fill='url%28%23g%29'%3E%3Cset attributeName='ry' to='27.36' begin='k0.begin+.3s' dur='.3s'/%3E%3Cset attributeName='ry' to='27.6' begin='k0.begin+.6s' dur='.3s'/%3E%3Cset attributeName='ry' to='27.84' begin='k0.begin+.9s' dur='.3s'/%3E%3Cset attributeName='ry' to='28.08' begin='k0.begin+1.2s' dur='.6s'/%3E%3Cset attributeName='ry' to='27.84' begin='k0.begin+1.8s' dur='.3s'/%3E%3Cset attributeName='ry' to='27.6' begin='k0.begin+2.1s' dur='.3s'/%3E%3Cset attributeName='ry' to='27.36' begin='k0.begin+2.4s' dur='.3s'/%3E%3C/ellipse%3E %3Cellipse cx='40' cy='45' rx='8' ry='4' fill='%23fff' opacity='.55'/%3E %3Cpath d='M36 60q5 4 10 0M58 60q5 4 10 0' stroke='%232b2233' stroke-width='2.4' fill='none' stroke-linecap='round'/%3E %3Cellipse cx='32' cy='68' rx='5' ry='3' fill='%23ff7fae' opacity='.6'/%3E%3Cellipse cx='72' cy='68' rx='5' ry='3' fill='%23ff7fae' opacity='.6'/%3E %3Cellipse cx='52' cy='72' rx='3' ry='2.2' fill='%232b2233' opacity='.75'/%3E %3Cg fill='%23c4b5fd' font-family='Arial,sans-serif' font-weight='800'%3E %3Ctext x='88' y='36' font-size='14' opacity='.08'%3Ez%3Cset attributeName='opacity' to='.25' begin='k1.begin+.2s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.42' begin='k1.begin+.4s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.58' begin='k1.begin+.6s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.75' begin='k1.begin+.8s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.92' begin='k1.begin+1s' dur='.4s'/%3E%3Cset attributeName='opacity' to='.75' begin='k1.begin+1.4s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.58' begin='k1.begin+1.6s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.42' begin='k1.begin+1.8s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.25' begin='k1.begin+2s' dur='.2s'/%3E%3C/text%3E %3Ctext x='98' y='22' font-size='18' fill='%23f9a8d4' opacity='0'%3Ez%3Cset attributeName='opacity' to='.21' begin='k1.begin+.8s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.45' begin='k1.begin+1s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.69' begin='k1.begin+1.2s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.93' begin='k1.begin+1.4s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.83' begin='k1.begin+1.6s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.6' begin='k1.begin+1.8s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.36' begin='k1.begin+2s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.12' begin='k1.begin+2.2s' dur='.2s'/%3E%3C/text%3E %3Ctext x='108' y='10' font-size='11' opacity='0'%3Ez%3Cset attributeName='opacity' to='.25' begin='k1.begin+1.4s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.53' begin='k1.begin+1.6s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.81' begin='k1.begin+1.8s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.83' begin='k1.begin+2s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.28' begin='k1.begin+2.2s' dur='.2s'/%3E%3C/text%3E%3C/g%3E%3Crect width='0' height='0'%3E%3Cset id='k0' attributeName='x' to='0' begin='0s;k0.end' dur='3s'/%3E%3C/rect%3E%3Crect width='0' height='0'%3E%3Cset id='k1' attributeName='x' to='0' begin='0s;k1.end' dur='2.4s'/%3E%3C/rect%3E%3C/svg%3E") center/contain no-repeat}
${r} #resPanel .waiting>div:first-child{font-weight:600;color:#5b6474!important}
${r} #resPanel .waiting kbd{border-radius:8px!important;box-shadow:0 2px 0 #e4e0ee!important}

/* in-flight: bouncing mascot instead of the spinner */
${r} .res-loading .spinner{-webkit-mask:none!important;mask:none!important;filter:drop-shadow(0 6px 6px rgba(240,67,140,.25))!important;min-height:52px!important;transform-origin:50% 100%;border:0!important;border-radius:0!important;width:56px!important;height:52px!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 60'%3E %3Cdefs%3E%3CradialGradient id='g' cx='38%25' cy='30%25' r='75%25'%3E%3Cstop offset='0' stop-color='%23fff1f7'/%3E%3Cstop offset='.55' stop-color='%23ffc3dc'/%3E%3Cstop offset='1' stop-color='%23f58bb8'/%3E%3C/radialGradient%3E%3C/defs%3E %3Cpath d='M14 14c-3-6-1-10 3-10 3 0 6 4 7 7M50 14c3-6 1-10-3-10-3 0-6 4-7 7' fill='%23ffc3dc'/%3E %3Cellipse cx='32' cy='33' rx='27' ry='24' fill='url%28%23g%29'/%3E %3Cellipse cx='22' cy='20' rx='7' ry='3.5' fill='%23fff' opacity='.55'/%3E %3Cellipse cx='23' cy='31' rx='4.2' ry='5' fill='%232b2233'%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+3.78s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+3.822s' dur='.042s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.864s' dur='.042s'/%3E%3Cset attributeName='ry' to='1.06' begin='k0.begin+3.906s' dur='.084s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.99s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+4.032s' dur='.042s'/%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+4.074s' dur='.042s'/%3E%3C/ellipse%3E %3Cellipse cx='41' cy='31' rx='4.2' ry='5' fill='%232b2233'%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+3.78s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+3.822s' dur='.042s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.864s' dur='.042s'/%3E%3Cset attributeName='ry' to='1.06' begin='k0.begin+3.906s' dur='.084s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.99s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+4.032s' dur='.042s'/%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+4.074s' dur='.042s'/%3E%3C/ellipse%3E %3Cg opacity='1'%3E%3Cset attributeName='opacity' to='.87' begin='k0.begin+3.78s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.63' begin='k0.begin+3.822s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.37' begin='k0.begin+3.864s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.12' begin='k0.begin+3.906s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.13' begin='k0.begin+3.948s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.38' begin='k0.begin+3.99s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.62' begin='k0.begin+4.032s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.88' begin='k0.begin+4.074s' dur='.042s'/%3E%3Ccircle cx='24.4' cy='29.2' r='1.6' fill='%23fff'/%3E%3Ccircle cx='42.4' cy='29.2' r='1.6' fill='%23fff'/%3E%3C/g%3E %3Cellipse cx='16' cy='39' rx='4' ry='2.4' fill='%23ff7fae' opacity='.7'/%3E%3Cellipse cx='48' cy='39' rx='4' ry='2.4' fill='%23ff7fae' opacity='.7'/%3E %3Cpath d='M29 39q3 3 6 0' stroke='%232b2233' stroke-width='1.8' fill='none' stroke-linecap='round'/%3E%3Crect width='0' height='0'%3E%3Cset id='k0' attributeName='x' to='0' begin='0s;k0.end' dur='4.2s'/%3E%3C/rect%3E%3C/svg%3E") center/contain no-repeat!important;animation:k-hop .7s cubic-bezier(.34,1.56,.64,1) infinite!important}
${r} .res-loading .msg{color:#5b6474!important;font-weight:600}

/* candy scrollbars + rounded checks */
${r} ::-webkit-scrollbar-thumb{background:#f5c2da!important;background-clip:padding-box!important}
${r} ::-webkit-scrollbar-thumb:hover{background:#f0438c!important;background-clip:padding-box!important}
${r} input[type=checkbox]{border-radius:6px!important}
${r} .side-body .node .caret{color:var(--k-pink)!important}

@media (prefers-reduced-motion:no-preference){
  @keyframes k-hop{0%{transform:translateY(0) scale(1,1)}20%{transform:translateY(0) scale(1.12,.86)}50%{transform:translateY(-12px) scale(.94,1.08)}80%{transform:translateY(0) scale(1.06,.94)}100%{transform:translateY(0) scale(1,1)}}
  @keyframes k-fly{0%,100%{transform:translate(0,0) rotate(0)}40%{transform:translate(3px,-3px) rotate(-10deg)}70%{transform:translate(-1px,1px) rotate(4deg)}}
  ${r} #send:hover svg{animation:k-fly .7s ease-in-out infinite}
  ${r} .acct-avatar:hover::before{animation:k-wiggle .5s ease-in-out}
}
@media (prefers-reduced-motion:reduce){${r} .res-loading .spinner{animation:none!important}}
/* ---------- V84 \u2014 Settings sits right above the mascot ----------
   The base rail stops 104px short of the bottom to leave room for the old 4-line tagline.
   With the mascot only (~47px) that left a big gap, so the rail now stops just above it and
   the Settings button (pushed down by .rail-spacer) lands a few pixels over the mascot.
   Only where the mascot is shown \u2014 the small-screen queries hide it and use the full height. */
/* ---------- V85 \u2014 per-method colours in the method menu, status-coloured pills, even stored-response row ---------- */
/* Method menu: the runtime colours each option inline (mcolor); the generic menu rule above forced
   them all dark, so each method gets its own colour back plus a candy chip like the tree badges. */
${r} #methodMenu{padding:6px!important;min-width:150px}
${r} #methodMenu .method-option{display:flex!important;align-items:center!important;width:100%!important;background:transparent!important;border-radius:12px!important;padding:6px 8px!important;font-weight:800!important;font-size:12px!important;letter-spacing:.02em}
${r} #methodMenu .method-option[data-method="GET"]{color:var(--get)!important}
${r} #methodMenu .method-option[data-method="POST"]{color:var(--post)!important}
${r} #methodMenu .method-option[data-method="PUT"]{color:var(--put)!important}
${r} #methodMenu .method-option[data-method="PATCH"]{color:var(--patch)!important}
${r} #methodMenu .method-option[data-method="DELETE"]{color:var(--delete)!important}
${r} #methodMenu .method-option[data-method="HEAD"]{color:var(--head)!important}
${r} #methodMenu .method-option[data-method="OPTIONS"]{color:var(--options)!important}
${r} #methodMenu .method-option::before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor;margin-right:10px;flex:none;box-shadow:0 0 0 3px color-mix(in srgb,currentColor 18%,transparent)}
${r} #methodMenu .method-option:hover{background:color-mix(in srgb,currentColor 10%,#fff)!important}
${r} #methodMenu .method-option.selected{background:color-mix(in srgb,currentColor 14%,#fff)!important;box-shadow:inset 0 -2px 0 color-mix(in srgb,currentColor 25%,transparent)!important}
${r} #methodMenu .method-option.selected::after{content:"\u2713";margin-left:auto;font-size:12px}

/* Status pills (response head + stored responses) take their colour from the status the runtime
   sets inline \u2014 green 2xx, amber 3xx, red 4xx/5xx \u2014 and derive tint, rim and 3D edge from it. */
${r} #resStat .pill,${r} .saved-res .pill{background:color-mix(in srgb,currentColor 11%,#fff)!important;border:1px solid color-mix(in srgb,currentColor 32%,#fff)!important;box-shadow:0 2px 0 color-mix(in srgb,currentColor 30%,#fff)!important}

/* Stored-response row: a symmetric pill \u2014 status chip on the left, View on the right, both ends
   equally round and nothing touching the rim. */
${r} .saved-res{padding:8px 14px 12px!important}
${r} .saved-res .sr-row{display:flex!important;align-items:center!important;gap:10px!important;min-height:44px!important;padding:6px 6px 6px 8px!important;border:1.5px solid #ebe7f2!important;border-radius:999px!important;box-shadow:0 2px 0 #f0ecf5!important;box-sizing:border-box!important;margin:0 0 6px!important}
${r} .saved-res .sr-row+.sr-row{border-top:1.5px solid #ebe7f2!important}
${r} .saved-res .sr-row .pill{display:inline-flex!important;align-items:center;height:26px;padding:0 10px!important;flex:none}
${r} .saved-res .sr-row .when{color:#8a93a3!important;margin-left:auto}
${r} .saved-res .sr-row button.mini{height:30px!important;min-height:30px!important;padding:0 16px!important;border-radius:999px!important;box-shadow:0 2px 0 var(--k-edge-white)!important;display:inline-flex!important;align-items:center!important;flex:none}
/* ---------- V86 \u2014 light account/bell/overflow menus + no jump when leaving a flow ---------- */
/* The base still painted these popups navy (only the generic menus were covered in V81). */
${r} .acct-menu,${r} .bell-panel,${r} .theme-menu,${r} .tab-overflow-menu,${r} .aew-more-menu,${r} .dropdown-menu,
${r} .engineering-overlay>div:first-child,${r} #aewProModal>div,${r} .aew-help>div,${r} #aewTip{
  background:#fff!important;background-image:none!important;border:2px solid #fff!important;border-radius:18px!important;color:#1b2230!important;
  box-shadow:0 3px 0 #ece4f3,0 20px 44px rgba(120,80,140,.18)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
${r} .acct-menu{padding:6px!important}
${r} .acct-menu .who{border-bottom:1px solid #f0ecf5!important;padding:10px 10px 10px!important;margin-bottom:4px}
${r} .acct-menu .who b{color:#1b2230!important;font-weight:700!important}
${r} .acct-menu .who span{color:#8a93a3!important}
${r} .acct-sep{background:#f0ecf5!important;border-color:#f0ecf5!important;height:1px!important;margin:4px 6px!important}
${r} .acct-item,${r} .tab-overflow-menu button,${r} .aew-more-menu button,${r} .dropdown-menu button,${r} .bell-panel button:not(.btn){color:#334155!important;background:transparent!important;border-radius:12px!important}
${r} .acct-item:hover,${r} .tab-overflow-menu button:hover,${r} .aew-more-menu button:hover,${r} .dropdown-menu button:hover{background:var(--k-pink-soft)!important;color:var(--k-pink-2)!important}
${r} .acct-item.danger{color:#e11d48!important}
${r} .acct-item.danger:hover{background:#fdecef!important;color:#e11d48!important}
${r} .bell-panel *,${r} .acct-menu *{text-shadow:none!important}
${r} .bell-panel,${r} .bell-panel .muted,${r} .bell-panel small{color:#5b6474}
${r} #aewTestDock{background:#fff!important;background-image:none!important;border-color:#ebe7f2!important;color:#1b2230!important}
${r} #aewTestDock .aew-dock-gutter{background:#f7f5fb!important}
${r} :is(#envSidebarAdd,#flowSidebarAdd,#flowSidebarImport,#knowledgeSidebarAdd){background:#fff!important;background-image:none!important;border:1.5px solid #ebe7f2!important;color:#334155!important;box-shadow:0 3px 0 var(--k-edge-white)!important;border-radius:10px!important}
${r} .res-loading .btn.danger{background:#fff!important;color:#e11d48!important}

/* Request tabs keep the same 2px border whether active or not, so activating one (e.g. coming
   back from a flow) no longer shifts its label by a pixel. */
${r} .tabstrip>.rtab:not(.active){border:2px solid #efebf5!important;border-bottom-color:transparent!important}
${r} .tabstrip>.rtab.active{border-bottom:2px solid transparent!important;background-clip:border-box!important}
/* The avatar button keeps a clear background on hover/open so the cat ears stay visible. */
${r} .topbar :is(button,.iconbtn):has(>.acct-avatar),${r} .topbar :is(button,.iconbtn):has(>.acct-avatar):hover{background:transparent!important;border-color:transparent!important;box-shadow:none!important}
${r} .topbar :is(button,.iconbtn):has(>.acct-avatar):hover .acct-avatar{transform:translateY(-1px)}
/* Crumbs hide in the same style recalc as the URL bar (see renderCrumbs). */
${r} .request-workspace>.chibi-crumbs:has(+ .urlbar.special-hidden){display:none!important}
/* ---------- V88 \u2014 readable request body editor + key/value table ---------- */
/* The raw body editor (#bodyEditor, .code-editor) is not an .editor, so it picked up the
   dark-surface JSON palette (light blue keys, pale pink strings) on a white page. It now has
   its own light palette with proper contrast, a soft lilac surface and a real line gutter. */
${r} #reqPanel .body-view.code-editor,${r} #bodyEditor{background:#fcfbff!important;background-image:none!important;border:1.5px solid #e7e2f0!important;border-radius:16px!important;box-shadow:inset 0 2px 0 #f5f2fa!important;color:#1b2230!important;caret-color:var(--k-pink)!important;outline:none!important}
${r} #reqPanel .body-view.code-editor:focus,${r} #reqPanel .body-view.code-editor:focus-within,${r} #bodyEditor:focus{border-color:#f7a8cb!important;box-shadow:0 0 0 4px rgba(240,67,140,.10)!important;outline:none!important}
${r} #bodyEditor .no,${r} #bodyEditor .ln{color:#9aa1b2!important;background:transparent!important}
${r} #bodyEditor .fold{color:#b3a9c9!important}
${r} #bodyEditor .fold:hover{color:var(--k-pink)!important}
${r} #bodyEditor .j-k{color:#3b4fd8!important;font-weight:600!important}
${r} #bodyEditor .j-s{color:#c2185b!important}
${r} #bodyEditor .j-n{color:#0f7a43!important}
${r} #bodyEditor .j-b,${r} #bodyEditor .j-null,${r} #bodyEditor .j-l{color:#7c3aed!important;font-weight:600}
${r} #bodyEditor .j-p{color:#6b7385!important}
${r} #bodyEditor .j-var,${r} #bodyEditor .v-ok{color:#0e7490!important;background:#e6f7fb!important;border-radius:4px}
${r} #bodyEditor .j-var-bad,${r} #bodyEditor .v-bad{color:#e11d48!important;background:#fdecef!important;border-radius:4px}
${r} #bodyEditor .cl:hover{background:#f6f2fd!important}
${r} #bodyEditor .cl.folded,${r} #bodyEditor .fold-ph{color:#8a93a3!important}
${r} #reqPanel .body-bar .hint{color:#8a93a3!important}

/* Key / value table (request body Table view and the response Table view): keys sit in a
   tinted, bold column so they read as labels; values are plain white cells. */
${r} .data-table-head,${r} .data-table th{background:#f7f5fb!important;color:#5b6474!important;border-color:#ebe7f2!important;font-weight:700!important;text-transform:none}
${r} .data-table td{border-bottom:1px solid #f0ecf5!important;background:#fff!important}
${r} .data-table tr:hover>td{background:#fffafd!important}
${r} .data-table tr>td:first-child:not(.t-actcol):not(:only-child){background:#f6f2fc!important;border-right:1.5px solid #e9e1f4!important}
${r} .data-table tr:hover>td:first-child:not(.t-actcol):not(:only-child){background:#fcebf4!important}
${r} .data-table th.t-keycol{background:#efe9f8!important;color:#5b3fd6!important}
${r} .data-table .t-key,${r} .data-table .t-input.t-key-input{color:#5b3fd6!important;font-weight:700!important}
${r} .data-table .t-input{background:transparent!important;border:1.5px solid transparent!important;border-radius:10px!important;color:#1b2230!important;box-shadow:none!important}
${r} .data-table .t-input:not(.t-key-input){font-weight:500}
${r} .data-table .t-input:hover{background:#fff!important;border-color:#ece6f4!important}
${r} .data-table .t-input.t-key-input:hover{background:#fff!important}
${r} .data-table .t-input:focus{background:#fff!important;border-color:#f7a8cb!important;box-shadow:0 0 0 3px rgba(240,67,140,.10)!important}
${r} .data-table .t-null{color:#a3abb9!important}
${r} .data-table textarea.t-input{resize:none!important}
${r} .data-table-footer{background:#fff!important;border-top:1px solid #f0ecf5!important;box-shadow:0 -4px 12px rgba(120,80,140,.06)!important}
${r} .data-table-add{background:#fff!important;border:1.5px solid #ebe7f2!important;border-radius:999px!important;color:var(--k-pink)!important;font-weight:700!important;box-shadow:0 2px 0 var(--k-edge-white)!important}
${r} .data-table-add:hover{background:#fff7fb!important;border-color:var(--k-pink-line)!important}
${r} .data-table .t-rowdel{color:#a3abb9!important;border-radius:10px!important}
${r} .data-table .t-rowdel:hover{color:#e11d48!important;background:#fdecef!important}
@media (min-width:1201px) and (min-height:761px){
  ${r} .left-rail{height:calc(100% - 60px)!important;padding-bottom:4px!important}
  ${r} .chibi-tagline{bottom:4px!important}
}


`;function J(){if(p("#aew-theme-chibi"))return;const e=document.createElement("style");e.id="aew-theme-chibi",e.textContent=xt,document.head.appendChild(e)}let y=!1,j=0,q=null;function N(e){y!==e&&(y=e,document.documentElement.classList.toggle("c-busy",e),v())}function L(e){N(!0),clearTimeout(j),j=setTimeout(()=>N(!1),e)}function $t(e){e.button===0&&(q={x:e.clientX,y:e.clientY})}function wt(e){!q||!(e.buttons&1)||!y&&Math.abs(e.clientX-q.x)+Math.abs(e.clientY-q.y)>3&&(clearTimeout(j),N(!0))}function Q(){q=null,y?L(140):P()}function kt(){const e=document.getElementById("overlay"),a=!!(e?e.classList.contains("show"):document.querySelector(".overlay.show"));document.documentElement.classList.contains("c-modal")!==a&&(document.documentElement.classList.toggle("c-modal",a),v())}const Z=()=>y||document.documentElement.classList.contains("c-modal");function Ot(){let e=p("#chibiSky");e&&p(".cs-net",e)||(e&&e.remove(),e=document.createElement("div"),e.id="chibiSky",e.setAttribute("aria-hidden","true"),e.innerHTML='<div class="cs-par cs-par-1"><div class="cs-galaxy"></div></div><div class="cs-par cs-par-2"><div class="cs-stars"></div><div class="cs-stars cs-b"></div></div><div class="cs-fintech"><i class="cs-fin-grid"></i><i class="cs-fin-radar"></i><i class="cs-data-ring dr1"><i class="cs-data-node n1"></i><i class="cs-data-node n2"></i><i class="cs-data-node n3"></i></i><i class="cs-data-ring dr2"><i class="cs-data-node n4"></i><i class="cs-data-node n5"></i><i class="cs-data-node n6"></i></i></div><div class="cs-planets"><i class="cs-planet p1"></i><i class="cs-planet p2"></i><i class="cs-planet p3"></i><i class="cs-planet p4"></i><i class="cs-planet p5"></i><i class="cs-planet p6"></i><i class="cs-planet p7"></i><i class="cs-finance-chibi"></i><div class="cs-solar"><i class="cs-sun"></i><i class="cs-solar-ring r1"><i class="cs-chibier"></i></i><i class="cs-solar-ring r2"><i class="cs-chibier"></i></i><i class="cs-solar-ring r3"><i class="cs-chibier"></i></i><i class="cs-solar-ring r4"><i class="cs-chibier"></i></i><i class="cs-solar-ring r5"><i class="cs-chibier"></i></i><i class="cs-solar-ring r6"><i class="cs-chibier"></i></i></div></div><canvas class="cs-net"></canvas>',document.body.prepend(e),Ct(p(".cs-net",e)),Pt(e))}function yt(){const e=p("#chibiSky");if(e&&e.remove(),M(),c){try{c.worker&&c.worker.terminate()}catch{}c.running=!1,c.paused=!0,c=null}window.__AEW_CHIBI_SKY__={disabled:!0,mode:"static-clean"}}const D=()=>window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;let c=null;const vt="/theme-chibi-sky-worker.js?v=v79";function Et(){return!!c&&h()&&!document.hidden&&!c.paused&&!Z()}function v(){if(!c)return;const e=Et();e!==c.running&&(c.running=e,c.worker?c.worker.postMessage({type:"run",on:e}):e?c.kick():Object.assign(c.stats,{fps:0,mode:"paused"}),P())}function Ct(e){if(!e||D())return;const a=()=>({w:innerWidth,h:innerHeight});c={canvas:e,running:!1,paused:!1,mx:-9999,my:-9999,stats:{fps:0,w:0,h:0,mode:"init"},worker:null,mouseQueued:!1},window.__AEW_CHIBI_SKY__=c.stats,addEventListener("resize",()=>{L(400);const{w:g,h:C}=a();c.worker?c.worker.postMessage({type:"resize",w:g,h:C}):c.resize&&c.resize()}),document.addEventListener("visibilitychange",v);try{if(typeof e.transferControlToOffscreen=="function"&&typeof Worker=="function"){const{w:g,h:C}=a();e.width=g,e.height=C;const b=e.transferControlToOffscreen(),u=new Worker(vt);u.onmessage=S=>{S.data&&S.data.type==="stat"&&Object.assign(c.stats,S.data,{renderer:"worker"})},u.onerror=()=>{c.stats.renderer="worker-error"},u.postMessage({type:"init",canvas:b,w:g,h:C},[b]),c.worker=u,c.stats.renderer="worker",v();return}}catch(g){console.warn("[AEW chibi] sky worker unavailable, drawing on the main thread",g)}const o=e.getContext("2d");if(!o)return;c.stats.renderer="main";const n=[];let i=0,s=0,d=0,l=0,f=0,x=0;const E=28/1e3,R=22500;c.resize=()=>{i=innerWidth,s=innerHeight,e.width=i,e.height=s;const g=Math.min(70,Math.round(i*s/26e3));for(;n.length<g;)n.push({x:Math.random()*i,y:Math.random()*s,vx:(Math.random()-.5)*.18*E,vy:(Math.random()-.5)*.18*E,r:Math.random()*1.2+.5,warm:Math.random()<.3});n.length=g},c.resize();const mt=g=>{if(!c.running){x=0;return}if(x=requestAnimationFrame(mt),g-d<32)return;const C=Math.min(64,g-d);d=g,o.clearRect(0,0,i,s),o.lineWidth=.7;for(const b of n)b.x+=b.vx*C,b.y+=b.vy*C,b.x<-20?b.x=i+20:b.x>i+20&&(b.x=-20),b.y<-20?b.y=s+20:b.y>s+20&&(b.y=-20);for(let b=0;b<n.length;b++){const u=n[b];for(let S=b+1;S<n.length;S++){const A=n[S],ft=u.x-A.x,gt=u.y-A.y,ht=ft*ft+gt*gt;if(ht<R){const ut=(1-ht/R)*.22;o.strokeStyle=u.warm||A.warm?"rgba(255,170,110,"+ut+")":"rgba(150,200,255,"+ut+")",o.beginPath(),o.moveTo(u.x,u.y),o.lineTo(A.x,A.y),o.stroke()}}o.fillStyle=u.warm?"rgba(255,200,150,.88)":"rgba(200,225,255,.84)",o.beginPath(),o.arc(u.x,u.y,u.r,0,Math.PI*2),o.fill()}l++,g-f>1e3&&(Object.assign(c.stats,{fps:Math.round(l*1e3/(g-f)),w:i,h:s,mode:30}),l=0,f=g)};c.kick=()=>{x||(d=performance.now(),f=d,l=0,x=requestAnimationFrame(mt))},v()}let m=null;function O(){return h()&&!document.hidden&&!Z()&&!D()}function M(){m&&(m.running=!1,m.last=0,m.raf&&(cancelAnimationFrame(m.raf),m.raf=0))}function tt(e){if(!m||!m.running)return;if(!O()){M();return}const a=m,o=a.refs,n=Math.min(.05,Math.max(.001,(e-(a.last||e))/1e3));a.last=e,a.t+=n,a.s1x+=n*22,a.s1y+=n*13,a.s2x+=n*14,a.s2y+=n*8.2,a.chibiA+=n*11.5,a.gridA+=n*6.5,a.radarA+=n*22,a.dataA1+=n*17,a.dataA2-=n*24,a.solarA[0]+=n*68,a.solarA[1]-=n*44,a.solarA[2]+=n*31,a.solarA[3]-=n*22,a.solarA[4]+=n*16,a.solarA[5]-=n*12;const i=a.t;if(o.galaxy){const s=Math.sin(i*.19)*34+Math.sin(i*.047)*18+Math.cos(i*.013)*10,d=Math.cos(i*.17)*26+Math.sin(i*.061)*14+Math.cos(i*.017)*8,l=Math.sin(i*.08)*2+Math.sin(i*.021)*.9,f=1.13+Math.sin(i*.11)*.02+Math.sin(i*.029)*.012;o.galaxy.style.transform=`translate3d(${s}px,${d}px,0) rotate(${l}deg) scale(${f})`}if(o.par1&&(o.par1.style.transform=`translate3d(${Math.sin(i*.13)*14}px,${Math.cos(i*.09)*10}px,0)`),o.par2&&(o.par2.style.transform=`translate3d(${Math.cos(i*.11)*16}px,${Math.sin(i*.07)*12}px,0)`),o.starsA&&(o.starsA.style.backgroundPosition=`${-a.s1x}px ${-a.s1y}px`,o.starsA.style.opacity=(.72+(Math.sin(i*1.7)+1)*.14).toFixed(3)),o.starsB&&(o.starsB.style.backgroundPosition=`${333-a.s2x}px ${211-a.s2y}px`,o.starsB.style.opacity=(.74+(Math.cos(i*2.3)+1)*.1).toFixed(3)),o.grid&&(o.grid.style.transform=`perspective(1200px) rotateX(73deg) translateY(12%) rotate(${a.gridA}deg)`),o.radar&&(o.radar.style.transform=`translate3d(${Math.sin(i*.33)*8}px,${Math.cos(i*.27)*7}px,0) rotate(${a.radarA}deg)`),o.rings[0]&&(o.rings[0].style.transform=`rotate(${a.dataA1}deg)`),o.rings[1]&&(o.rings[1].style.transform=`rotate(${a.dataA2}deg)`),o.financeChibi&&(o.financeChibi.style.transform=`translate(-50%,-50%) rotate(${a.chibiA}deg)`),o.planetField){const s=Math.sin(i*.05)*22+Math.sin(i*.017)*12,d=Math.cos(i*.06)*16+Math.cos(i*.023)*9;o.planetField.style.transform=`translate3d(${s}px,${d}px,0) rotate(${Math.sin(i*.09)*1.8+Math.sin(i*.019)*.7}deg)`}o.solar&&(o.solar.style.transform=`translate3d(${Math.sin(i*.21)*8}px,${Math.cos(i*.17)*7}px,0) scale(${1+Math.sin(i*.24)*.014})`),o.sun&&(o.sun.style.transform=`translate(-50%,-50%) scale(${1.03+Math.sin(i*2.6)*.08})`);for(let s=0;s<o.solarRings.length;s++){const d=o.solarRings[s];d&&(d.style.transform=`translate(-50%,-50%) rotate(${a.solarA[s]||0}deg)`)}for(let s=0;s<o.planets.length;s++){const d=o.planets[s];if(!d)continue;const l=a.phases[s]||0,f=Math.sin(i*(.8+s*.17)+l)*(6+s*1.6),x=Math.cos(i*(.95+s*.13)+l*1.7)*(7+s*1.25),E=1+Math.sin(i*(1.15+s*.09)+l)*.018;d.style.transform=`translate3d(${f}px,${x}px,0) scale(${E})`}for(let s=0;s<o.nodes.length;s++){const d=o.nodes[s];if(!d)continue;const l=a.nodePhases[s]||0,f=.92+(Math.sin(i*(1.8+s*.21)+l)+1)*.18;d.style.transform=`scale(${f})`,d.style.opacity=(.66+(Math.cos(i*(1.4+s*.17)+l)+1)*.15).toFixed(3)}a.raf=requestAnimationFrame(tt)}function St(){!m||m.running||!O()||(m.running=!0,m.last=0,m.raf=requestAnimationFrame(tt))}function P(){m&&(O()?St():M())}function Pt(e){if(e){if(m&&m.sky===e){P();return}M(),m={sky:e,running:!1,raf:0,last:0,t:Math.random()*40,gx:0,gy:0,s1x:0,s1y:0,s2x:0,s2y:0,chibiA:-8,gridA:0,radarA:0,dataA1:0,dataA2:0,solarA:[0,70,120,190,250,310],phases:Array.from({length:12},()=>Math.random()*Math.PI*2),nodePhases:Array.from({length:12},()=>Math.random()*Math.PI*2),refs:{galaxy:p(".cs-galaxy",e),par1:p(".cs-par-1",e),par2:p(".cs-par-2",e),starsA:p(".cs-stars:not(.cs-b)",e),starsB:p(".cs-stars.cs-b",e),grid:p(".cs-fin-grid",e),radar:p(".cs-fin-radar",e),rings:k(".cs-data-ring",e),nodes:k(".cs-data-node",e),planetField:p(".cs-planets",e),planets:k(".cs-planet",e),financeChibi:p(".cs-finance-chibi",e),solar:p(".cs-solar",e),sun:p(".cs-sun",e),solarRings:k(".cs-solar-ring",e)}},P()}}const qt=".btn,button.mini,.rtab,.subtab,.left-rail>button,.right-rail button,#send,.iconbtn,.viewsel button,.newtab";function Mt(e){if(!h()||e.button!==0||D())return;const a=e.target.closest&&e.target.closest(qt);if(!a)return;const o=document.createElement("span");o.className="c-ripple";const n=Math.max(60,Math.min(160,Math.max(a.offsetWidth,a.offsetHeight)*1.4));o.style.width=o.style.height=n+"px",o.style.left=e.clientX+"px",o.style.top=e.clientY+"px",document.body.appendChild(o),setTimeout(()=>o.remove(),600)}let Y=0;function Tt(){try{return localStorage.getItem("aew:chibi-fx")||"auto"}catch{return"auto"}}function W(e){const a=e==="lite";document.documentElement.classList.toggle("c-lite",a),c&&(c.paused=a,v())}function rt(){const e=++Y,a=Tt();if(a!=="auto"){W(a);return}W("full");let o=0;const n=performance.now(),i=()=>{if(e!==Y||!h())return;o++;const s=performance.now()-n;if(s<2500){requestAnimationFrame(i);return}const d=o*1e3/s;document.documentElement.dataset.chibiFps=String(Math.round(d)),W(d<30?"lite":"full")};setTimeout(()=>requestAnimationFrame(i),1400)}window.AEWChibiFX=e=>{try{e==="auto"?localStorage.removeItem("aew:chibi-fx"):localStorage.setItem("aew:chibi-fx",e)}catch{}return rt(),document.documentElement.classList.contains("c-lite")?"lite":"full"};let T=!1;function zt(){const e=h();if(e&&!T&&!D()){const a=document.documentElement;a.classList.add("c-boot"),setTimeout(()=>a.classList.remove("c-boot"),1300)}e&&!T&&rt(),!e&&T&&(Y++,document.documentElement.classList.remove("c-lite")),e!==T&&setTimeout(v,0),T=e}function At(){for(const e of k(".left-rail > button")){const o=(e.getAttribute("title")||e.dataset.aewTip||e.getAttribute("aria-label")||"").replace(/^Workspace settings$/,"Settings");o&&e.dataset.chibiLabel!==o&&(e.dataset.chibiLabel=o)}}function jt(){const e=p("#leftSidebar");if(!e)return;const a=p(".chibi-tagline",e);if(a){a.textContent&&(a.textContent="");return}const o=document.createElement("div");o.className="chibi-tagline",o.setAttribute("aria-hidden","true"),e.appendChild(o)}let G=null;function et(){const e=p(".topbar .logo b");if(!e)return;const a=e.textContent||"",o=a.indexOf(" ");let n="";if(h()&&o>0){const i=getComputedStyle(e);G=G||document.createElement("canvas");const s=G.getContext("2d");s.font=i.fontWeight+" "+i.fontSize+" "+i.fontFamily;const d=parseFloat(i.letterSpacing)||0;n=Math.round((s.measureText(a.slice(0,o+1)).width+d*(o+1))*10)/10+"px"}e.style.getPropertyValue("--k-api-w")!==n&&(n?e.style.setProperty("--k-api-w",n):e.style.removeProperty("--k-api-w"))}function at(e,a,o){for(const n of e||[]){if(n.id===a)return o.concat([n]);if(n.items){const i=at(n.items,a,o.concat([n]));if(i)return i}}return null}const Nt='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 16l8-8"/><path d="M8 8h3M13 16h3"/></svg>';let B="";function ot(){const e=p(".request-workspace"),a=e&&p(":scope > .urlbar",e);let o=e&&p(":scope > .chibi-crumbs",e);const n=window.__AEW;let i=null;try{i=n&&n.T()}catch{}if(!h()||!a||!i){o&&o.remove(),B="";return}if(i.kind||a.classList.contains("special-hidden"))return;let s=[];if(i.savedId&&n.state)for(const x of n.state.collections||[]){const E=at(x.items,i.savedId,[x]);if(E){s=E.map(R=>R.name||"Untitled");break}}s.length||(s=["Unsaved",i.req&&i.req.name||"Untitled request"]);const d=String(i.req&&(i.req.description||i.req.desc||i.req.docs)||"").split(`
`)[0].trim()||(i.savedId?"":"Save this request to add it to a collection."),l=s.join("")+"|"+d;if(o||(o=document.createElement("div"),o.className="chibi-crumbs",a.before(o),B=""),l===B)return;B=l;const f=s.slice(0,-1).map(F).join("<i>/</i>");o.innerHTML='<span class="oc-ico" aria-hidden="true">'+Nt+'</span><div style="min-width:0"><div class="oc-path">'+(f?f+"<i>/</i>":"")+"<b>"+F(s[s.length-1])+"</b></div>"+(d?'<div class="oc-desc">'+F(d)+"</div>":"")+"</div>"}function Lt(){const e=p("#footbar");if(!e)return;const a=e.getBoundingClientRect().height>140;e.classList.contains("aew-chibi-tall")!==a&&e.classList.toggle("aew-chibi-tall",a)}const it=".topbar,.left-rail,.side-body,.right-rail,.footbar";let w=null,H=0,nt=0,st=0;function pt(){for(const e of k(it)){if(e.querySelector(":scope > .c-spot"))continue;const a=document.createElement("span");a.className="c-spot",a.setAttribute("aria-hidden","true"),a.innerHTML='<i class="c-spot-glow"></i>';const o=document.createElement("span");o.className="c-spot-rim",o.setAttribute("aria-hidden","true"),o.innerHTML='<i class="c-spot-glow"></i>',e.append(a,o)}}function Dt(){if(H=0,!w)return;const e=w.getBoundingClientRect(),a="translate3d("+Math.round(nt-e.left)+"px,"+Math.round(st-e.top)+"px,0)";for(const o of w.querySelectorAll(":scope > .c-spot > .c-spot-glow, :scope > .c-spot-rim > .c-spot-glow"))o.style.transform!==a&&(o.style.transform=a)}function dt(){w&&(w.classList.remove("c-spot-on"),w=null)}function Bt(e){if(!h()||e.pointerType==="touch"||y)return;const a=e.target.closest&&e.target.closest(it);a!==w&&(dt(),w=a,a&&(a.querySelector(":scope > .c-spot")||pt(),a.classList.add("c-spot-on"))),nt=e.clientX,st=e.clientY,w&&!H&&(H=requestAnimationFrame(Dt))}function _t(){dt()}let X=null;function It(){const e=p("#leftSidebar > .left-rail");return e?Math.round(e.getBoundingClientRect().width)+10:86}function U(){const e=p("#leftSidebar");if(!e)return;if(!h()){e.style.getPropertyValue("--c-sbw-vis")&&e.style.removeProperty("--c-sbw-vis");return}X||(X=new MutationObserver(U),X.observe(e,{attributes:!0,attributeFilter:["style","class"]}));let a=parseFloat(e.style.width);if(!(a>0)&&!e.classList.contains("collapsed"))try{a=Number(window.__AEW.state.ui.sidebarWidth)||270}catch{a=270}let o="";if(isFinite(a)&&a>0){const n=It(),i=Math.max(0,n-50),s=58,d=58+2*i;let l;a<=s?l=n:a>=d?l=a+i:l=n+(a-s)*((d+i-n)/(d-s)),o=Math.round(l)+"px"}e.style.getPropertyValue("--c-sbw-vis")!==o&&(o?e.style.setProperty("--c-sbw-vis",o):e.style.removeProperty("--c-sbw-vis"))}function _(){const e=p(".request-workspace");if(!e)return;const a=p(".tabstrip > .rtab.active");let o=p(":scope > .chibi-crumbs",e);if(!o){const d=p(":scope > #specialPane",e);d&&getComputedStyle(d).display!=="none"&&(o=d)}let n="0px",i="0px";if(a&&o){const d=a.getBoundingClientRect(),l=o.getBoundingClientRect(),f=Math.max(0,d.left-l.left+1),x=Math.min(l.width,d.right-l.left-1);x>f&&Math.abs(d.bottom-l.top)<4&&(n=Math.round(f)+"px",i=Math.round(x-f)+"px")}e.style.getPropertyValue("--c-tab-l")!==n&&e.style.setProperty("--c-tab-l",n),e.style.getPropertyValue("--c-tab-w")!==i&&e.style.setProperty("--c-tab-w",i);const s=p(".tabstrip");s&&!s.dataset.oGap&&(s.dataset.oGap="1",s.addEventListener("scroll",()=>requestAnimationFrame(_),{passive:!0}),addEventListener("resize",()=>requestAnimationFrame(_))),window.ResizeObserver&&($||($=new ResizeObserver(()=>requestAnimationFrame(_))),a&&$.__t!==a&&($.__t&&$.unobserve($.__t),$.observe(a),$.__t=a),s&&$.__s!==s&&($.observe(s),$.__s=s))}let $=null;function z(e,a,o){e&&e.classList.contains(a)!==o&&e.classList.toggle(a,o)}function Vt(){const e=p(".request-workspace"),a=p(".pane-res"),o=!!(e&&e.getElementsByClassName("res-loading").length);z(e,"c-loading",o),z(a,"c-loading",o);let n=!1;if(e){for(const i of e.children)if(i.classList.contains("chibi-crumbs")){n=!0;break}}z(e,"c-has-crumbs",n),z(e,"c-first-active",!!p(".tabstrip > .rtab.active:first-child"));for(const i of document.getElementsByClassName("res-loading"))z(i,"c-nospin",!i.getElementsByClassName("spinner").length)}function ct(e){if(!e)return;let a=e.querySelector(":scope > .c-ink");const o=e.querySelector(":scope > .subtab.active");if(!h()||!o||!o.offsetWidth){a&&a.style.opacity!=="0"&&(a.style.opacity="0"),e.classList.contains("c-inked")&&e.classList.remove("c-inked");return}a||(a=document.createElement("span"),a.className="c-ink",a.setAttribute("aria-hidden","true"),e.appendChild(a));const n=o.offsetLeft+6,i=Math.max(12,o.offsetWidth-12);a.style.left!==n+"px"&&(a.style.left=n+"px"),a.style.width!==i+"px"&&(a.style.width=i+"px"),a.style.opacity!=="1"&&(a.style.opacity="1"),e.classList.contains("c-inked")||e.classList.add("c-inked")}function Rt(e){if(!h())return;const a=e.target.closest&&e.target.closest("#reqTabs .subtab,#resTabs .subtab,.foot-tabs [data-foot]");if(!a)return;const o=a.closest("#reqTabs")?p("#reqPanel"):a.closest("#resTabs")?p("#resPanel"):p("#footBody");o&&requestAnimationFrame(()=>{o.classList.remove("c-enter"),o.offsetWidth,o.classList.add("c-enter"),setTimeout(()=>o.classList.remove("c-enter"),320)})}let I="";function Ft(){const e=p("#resStat .pill");if(!e){I="";return}const a=e.textContent+"|"+((p("#resStat b")||{}).textContent||"");if(a===I)return;const o=!I;if(I=a,o&&!h())return;e.classList.remove("c-pulse"),e.offsetWidth,e.classList.add("c-pulse");const n=p("#resPanel");n&&!document.documentElement.classList.contains("c-lite")&&(n.classList.remove("c-arrive"),n.offsetWidth,n.classList.add("c-arrive"),setTimeout(()=>n.classList.remove("c-arrive"),800))}let K=!1;function lt(){K=!1;try{if(J(),zt(),!h()){M(),U(),et(),ot(),k(".c-ink").forEach(e=>e.remove()),k(".c-inked").forEach(e=>e.classList.remove("c-inked"));return}yt(),kt(),At(),jt(),et(),ot(),Lt(),ct(p("#reqTabs")),ct(p("#resTabs")),_(),U(),pt(),Vt(),Ft(),P()}catch(e){console.warn("[AEW chibi theme]",e)}}function V(){K||(K=!0,requestAnimationFrame(lt))}function bt(){J(),lt(),window.AEWDom?window.AEWDom.observe(V,{scope:"body",attributeFilter:["class"]}):new MutationObserver(V).observe(document.body,{childList:!0,subtree:!0,attributes:!0,attributeFilter:["class"]}),new MutationObserver(V).observe(document.documentElement,{attributes:!0,attributeFilter:["data-theme"]}),addEventListener("resize",V),document.addEventListener("pointerdown",$t,{capture:!0,passive:!0}),document.addEventListener("pointermove",wt,{capture:!0,passive:!0}),document.addEventListener("pointerup",Q,{capture:!0,passive:!0}),document.addEventListener("pointercancel",Q,{capture:!0,passive:!0}),document.addEventListener("dragstart",()=>{h()&&(clearTimeout(j),N(!0))},!0),document.addEventListener("dragend",()=>L(300),!0),document.addEventListener("drop",()=>L(300),!0),document.addEventListener("pointermove",Bt,{passive:!0}),document.addEventListener("pointerdown",Mt,!0),document.documentElement.addEventListener("pointerleave",_t),document.addEventListener("click",Rt,!0),document.addEventListener("click",()=>{h()&&!y&&P()},!0)}document.readyState==="loading"?document.addEventListener("DOMContentLoaded",bt):bt()})();
