(function(){"use strict";if(window.__AEW_THEME_ORBIT__)return;window.__AEW_THEME_ORBIT__=!0;const t='html[data-theme="orbit"]',s=(r,a)=>(a||document).querySelector(r),$=(r,a)=>Array.from((a||document).querySelectorAll(r)),I=r=>String(r??"").replace(/[&<>"']/g,a=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[a]),f=()=>document.documentElement.getAttribute("data-theme")==="orbit",ut=`
.orbit-tagline,.orbit-crumbs,#orbitSky{display:none}
${t}{
  color-scheme:dark;background:#03050c!important;
  --accent:#ff7a1a; --accent-2:#ff9a3c; --accent-deep:#e85a0c;
  --choice:#3b82f6; --choice-soft:rgba(59,130,246,.3);
  --bg:#070c18; --bg2:#0f1727; --bg3:#152034; --hover:#1a2740;
  --line:#1c2940; --line2:#26354f;
  --fg:#e9eff9; --fg2:#a4b2c7; --fg3:#6c7b93;
  --input:#0a1221; --shadow:0 18px 48px rgba(0,0,0,.55);
  --ok:#2bd46b; --warn:#f6a723; --err:#ff5a52;
  --get:#3ddc84; --post:#ff8a3d; --put:#5b9cff; --patch:#c084fc; --delete:#ff5b5b; --head:#3ddc84; --options:#e879f9;
  --mono:'JetBrains Mono','SF Mono',Menlo,Consolas,monospace;
  --sans:'Inter','Segoe UI',-apple-system,BlinkMacSystemFont,Roboto,sans-serif;
  --j-key:#79b8ff; --j-str:#f5a970; --j-num:#b5cea8; --j-bool:#c792ea; --j-null:#ff79c6; --j-punct:#8fa3bf;
  --code-key:#79b8ff; --code-string:#f5a970; --code-number:#b5cea8; --code-keyword:#c792ea; --code-comment:#6f829e;
  --studio-violet:#ff7a1a; --studio-cyan:#ffb15c; --studio-border:rgba(148,163,184,.14);
  --studio-glass:rgba(14,21,36,.78); --studio-glow:0 16px 50px rgba(255,122,26,.10);
  --r:8px; --r-lg:14px;
  --o-radius:18px; --o-radius-sm:12px;
  --o-glass:linear-gradient(180deg,rgba(21,30,49,.86),rgba(11,17,30,.88));
  --o-card:linear-gradient(180deg,rgba(24,34,55,.72),rgba(15,23,39,.72));
  --o-rim:linear-gradient(140deg,rgba(255,255,255,.16),rgba(148,163,184,.08) 38%,rgba(148,163,184,.06) 62%,rgba(255,138,48,.42));
  --o-edge:rgba(148,163,184,.13);
  --o-bevel:inset 0 1px 0 rgba(255,255,255,.07),inset 0 -1px 0 rgba(0,0,0,.35);
  --o-lift:0 22px 60px rgba(0,0,0,.55),0 2px 6px rgba(0,0,0,.35);
  --o-orange-grad:linear-gradient(180deg,#ff9a3c 0%,#ff7a1a 45%,#ea5a0b 100%);
  /* mirror glass: a crisp horizontal reflection line + two soft diagonal streaks */
  --o-gloss:linear-gradient(180deg,rgba(255,255,255,.075) 0,rgba(255,255,255,.022) 44px,rgba(255,255,255,0) 45px),linear-gradient(115deg,transparent 0 20%,rgba(255,255,255,.04) 28%,transparent 36%,transparent 60%,rgba(255,255,255,.025) 66%,transparent 72%);
  --o-streak:linear-gradient(115deg,transparent 0 20%,rgba(255,255,255,.035) 28%,transparent 36%,transparent 60%,rgba(255,255,255,.022) 66%,transparent 72%);
  --o-gloss-btn:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,.05) 50%,rgba(0,0,0,.07) 50.5%,rgba(0,0,0,0));
  --o-card-top:rgba(19,28,47,.96);
  --o-grain:url("/theme-orbit-grain.webp?v=69");   /* V68: pre-rendered noise tile \u2014 an SVG feTurbulence filter re-rasterised on repaints */
  --o-card-body:rgba(15,23,39,.90);
  --o-field:rgba(7,12,23,.78);
  --o-field-edge:rgba(148,163,184,.18);
}
/* ---------- backdrop ---------- */
${t} body{background:transparent!important}
${t} .studio-ambient{display:none!important}
${t} #orbitSky{display:block;position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;background:radial-gradient(120% 90% at 50% 40%,#120d0a 0%,#090d17 36%,#050812 70%,#02040a 100%)}
${t} #orbitSky .os-galaxy{position:absolute;inset:-18%;background:url("/theme-orbit-galaxy.webp") center/cover no-repeat;opacity:.98;filter:saturate(1.16) hue-rotate(-8deg);will-change:transform,opacity;
  animation:orbitDrift 30s ease-in-out infinite alternate,orbitGalaxyPulse 7s ease-in-out infinite alternate}
${t} #orbitSky .os-stars{position:absolute;inset:-14%;background:url("/theme-orbit-stars.webp") 0 0/1024px 1024px repeat;filter:brightness(1.4) contrast(1.16) sepia(.08);will-change:transform,opacity;
  animation:orbitTwinkle 1.7s ease-in-out infinite alternate,orbitParallax 42s linear infinite}
${t} #orbitSky .os-stars.os-b{background-size:720px 720px;background-position:333px 211px;opacity:.94;animation-duration:1.35s,58s;animation-delay:-.9s,-20s}
${t} #orbitSky .os-fintech{position:absolute;inset:0;overflow:hidden;opacity:.9}
${t} #orbitSky .os-fin-grid{position:absolute;inset:-8% -6% auto -6%;height:78%;border-radius:50%;border:1px solid rgba(92,156,255,.08);transform:perspective(1200px) rotateX(73deg) translateY(12%);box-shadow:0 0 80px rgba(68,138,255,.05);animation:orbitGridSweep 18s linear infinite}
${t} #orbitSky .os-fin-grid::before,${t} #orbitSky .os-fin-grid::after{content:"";position:absolute;inset:0;border-radius:inherit}
${t} #orbitSky .os-fin-grid::before{background:repeating-radial-gradient(circle at 50% 50%,rgba(255,181,93,.14) 0 1px,transparent 1px 42px)}
${t} #orbitSky .os-fin-grid::after{background:repeating-linear-gradient(90deg,rgba(255,187,104,.1) 0 1px,transparent 1px 72px),repeating-linear-gradient(0deg,rgba(96,160,255,.08) 0 1px,transparent 1px 48px);opacity:.48}
${t} #orbitSky .os-fin-radar{position:absolute;left:8%;top:10%;width:min(28vw,360px);height:min(28vw,360px);min-width:180px;min-height:180px;border-radius:50%;border:1px solid rgba(255,190,118,.14);box-shadow:0 0 40px rgba(255,156,74,.12),0 0 18px rgba(74,155,255,.08);animation:orbitRadarFloat 8s ease-in-out infinite alternate}
${t} #orbitSky .os-fin-radar::before{content:"";position:absolute;inset:12%;border-radius:50%;border:1px dashed rgba(255,196,126,.18)}
${t} #orbitSky .os-fin-radar::after{content:"";position:absolute;left:50%;top:50%;width:50%;height:2px;transform-origin:left center;background:linear-gradient(90deg,rgba(255,191,110,.98),rgba(104,185,255,.32),rgba(104,185,255,0));box-shadow:0 0 16px rgba(255,176,92,.42);animation:orbitRadarSweep 4.2s linear infinite}
${t} #orbitSky .os-data-ring{position:absolute;border-radius:50%;border:1px dashed rgba(255,183,100,.18);box-shadow:0 0 32px rgba(255,154,84,.08),0 0 18px rgba(49,121,236,.06)}
${t} #orbitSky .os-data-ring.dr1{left:11%;bottom:16%;width:min(20vw,260px);height:min(20vw,260px);min-width:140px;min-height:140px;animation:orbitDataSpin 10s linear infinite}
${t} #orbitSky .os-data-ring.dr2{left:28%;top:12%;width:min(13vw,170px);height:min(13vw,170px);min-width:110px;min-height:110px;animation:orbitDataSpin 7s linear infinite reverse}
${t} #orbitSky .os-data-node{position:absolute;width:10px;height:10px;border-radius:50%;background:radial-gradient(circle,#fff6e9 0,#ffc979 38%,#ff8b34 66%,#2f6ac5 100%);box-shadow:0 0 16px rgba(255,183,97,.72),0 0 10px rgba(115,191,255,.32);animation:orbitNodePulse 2.2s ease-in-out infinite alternate}
${t} #orbitSky .os-data-node.n1{left:8%;top:46%}
${t} #orbitSky .os-data-node.n2{right:12%;top:24%;animation-delay:-.7s}
${t} #orbitSky .os-data-node.n3{left:54%;bottom:-5px;animation-delay:-1.1s}
${t} #orbitSky .os-data-node.n4{left:-2px;top:46%;animation-delay:-.4s}
${t} #orbitSky .os-data-node.n5{right:20%;bottom:6%;animation-delay:-1.2s}
${t} #orbitSky .os-data-node.n6{left:40%;top:-3px;animation-delay:-.9s}
${t} #orbitSky .os-planets{position:absolute;inset:0;overflow:hidden;will-change:transform;animation:orbitPlanetField 22s linear infinite}
${t} #orbitSky .os-planet{position:absolute;border-radius:50%;box-shadow:inset -18px -20px 32px rgba(0,0,0,.52),inset 10px 9px 22px rgba(255,255,255,.12),0 0 34px rgba(64,154,255,.13);opacity:.94}
${t} #orbitSky .os-planet::after{display:none;content:"";position:absolute;left:-24%;right:-24%;top:46%;height:13%;border:1px solid rgba(181,211,255,.32);border-radius:50%;transform:rotate(-17deg);box-shadow:0 0 14px rgba(93,173,255,.16)}
${t} #orbitSky .os-planet.p1{width:94px;height:94px;left:4.5%;top:11%;background:radial-gradient(circle at 35% 33%,#eaf7ff 0 7%,#7ab4ff 20%,#2d6cad 36%,#245445 56%,#16324e 74%,#0d172a 100%);animation:orbitPlanetBob 4.8s ease-in-out infinite alternate}
${t} #orbitSky .os-planet.p2{width:60px;height:60px;right:7%;top:19%;background:radial-gradient(circle at 35% 30%,#fff0c7 0 10%,#dda66a 28%,#93573d 57%,#24140e 100%);animation:orbitPlanetBob 3.9s ease-in-out -2s infinite alternate}
${t} #orbitSky .os-planet.p3{width:44px;height:44px;right:20%;bottom:13%;background:radial-gradient(circle at 33% 30%,#e8fbff 0 12%,#7bd6f4 31%,#3484c6 56%,#122845 100%);animation:orbitPlanetBob 3.3s ease-in-out -3s infinite alternate}
${t} #orbitSky .os-planet.p4{width:70px;height:70px;left:16%;bottom:9%;background:radial-gradient(circle at 34% 28%,#ffd8c8 0 8%,#eb8b5f 28%,#a24a31 58%,#341712 100%);animation:orbitPlanetBob 4.1s ease-in-out -1.2s infinite alternate}
${t} #orbitSky .os-planet.p5{width:92px;height:92px;right:34%;top:7%;background:radial-gradient(circle at 34% 30%,#fff3d8 0 8%,#e1c295 22%,#ad8758 40%,#73563a 58%,#34261b 82%,#17110d 100%);animation:orbitPlanetBob 4.8s ease-in-out -2.8s infinite alternate}
${t} #orbitSky .os-planet.p5::after{display:block;left:-38%;right:-38%;top:41%;height:19%;border:2px solid rgba(238,219,174,.52);transform:rotate(-14deg);box-shadow:0 0 18px rgba(250,216,168,.18)}
${t} #orbitSky .os-planet.p6{width:56px;height:56px;left:36%;top:7%;background:radial-gradient(circle at 33% 30%,#d4ecff 0 8%,#78b7ff 24%,#396bcc 52%,#132349 100%);animation:orbitPlanetBob 3.5s ease-in-out -1.6s infinite alternate}
${t} #orbitSky .os-planet.p7{width:28px;height:28px;left:48%;bottom:8%;background:radial-gradient(circle at 35% 35%,#f1f4f9 0 10%,#cbd4df 38%,#687a91 70%,#18202c 100%);animation:orbitPlanetBob 2.9s ease-in-out -2.1s infinite alternate}
${t} #orbitSky .os-finance-orbit{position:absolute;left:50%;top:50%;width:min(78vw,1080px);height:min(52vw,720px);transform:translate(-50%,-50%) rotate(-8deg);border:1px solid rgba(255,196,123,.16);border-radius:50%;box-shadow:0 0 86px rgba(255,160,88,.08),0 0 40px rgba(55,120,220,.05);animation:orbitFinanceSpin 32s linear infinite}
${t} #orbitSky .os-finance-orbit::before,${t} #orbitSky .os-finance-orbit::after{content:"";position:absolute;border-radius:50%;background:#ffd39f;box-shadow:0 0 14px rgba(255,181,98,.85)}
${t} #orbitSky .os-finance-orbit::before{width:7px;height:7px;left:13%;top:17%}
${t} #orbitSky .os-finance-orbit::after{width:6px;height:6px;right:17%;bottom:19%;background:#9fc7ff;box-shadow:0 0 14px rgba(105,171,255,.78)}
${t} #orbitSky .os-solar{position:absolute;right:3.5%;top:4.5%;width:min(42vw,560px);height:min(42vw,560px);min-width:300px;min-height:300px;opacity:.98;will-change:transform;animation:orbitSolarDrift 10s ease-in-out infinite alternate}
${t} #orbitSky .os-sun{position:absolute;left:50%;top:50%;width:98px;height:98px;border-radius:50%;transform:translate(-50%,-50%);background:radial-gradient(circle at 35% 35%,#fffdf2 0 10%,#ffe7a5 22%,#ffc35f 44%,#ff8d2d 68%,#b03a0b 100%);box-shadow:0 0 42px rgba(255,202,105,.76),0 0 116px rgba(255,133,39,.48),0 0 176px rgba(255,200,114,.36);animation:orbitSunPulse 1.9s ease-in-out infinite alternate}
${t} #orbitSky .os-sun::before{content:"";position:absolute;inset:-26px;border-radius:50%;background:radial-gradient(circle,rgba(255,193,85,.3),rgba(255,165,67,.1) 48%,transparent 72%)}
${t} #orbitSky .os-solar-ring{position:absolute;left:50%;top:50%;border:1px solid rgba(255,210,145,.22);border-radius:50%;transform:translate(-50%,-50%)}
${t} #orbitSky .os-solar-ring.r1{width:144px;height:144px;animation:orbitSolarSpin 5.3s linear infinite}
${t} #orbitSky .os-solar-ring.r2{width:214px;height:214px;animation:orbitSolarSpin 8.2s linear infinite reverse}
${t} #orbitSky .os-solar-ring.r3{width:292px;height:292px;animation:orbitSolarSpin 12s linear infinite}
${t} #orbitSky .os-solar-ring.r4{width:382px;height:382px;animation:orbitSolarSpin 16s linear infinite reverse}
${t} #orbitSky .os-solar-ring.r5{width:470px;height:470px;animation:orbitSolarSpin 21s linear infinite}
${t} #orbitSky .os-solar-ring.r6{width:540px;height:540px;animation:orbitSolarSpin 26s linear infinite reverse}
${t} #orbitSky .os-orbiter{position:absolute;left:50%;top:50%;border-radius:50%;transform:translate(-50%,-50%);box-shadow:inset -10px -12px 16px rgba(0,0,0,.45),inset 7px 7px 12px rgba(255,255,255,.12),0 0 18px rgba(255,255,255,.16)}
${t} #orbitSky .os-solar-ring.r1 .os-orbiter{width:14px;height:14px;top:-1px;background:radial-gradient(circle at 35% 35%,#ffefd2 0 22%,#d8a86c 50%,#7f5231 78%,#261509 100%)}
${t} #orbitSky .os-solar-ring.r2 .os-orbiter{width:20px;height:20px;top:-2px;background:radial-gradient(circle at 35% 35%,#ffe5b4 0 20%,#d89b4a 42%,#7a4526 74%,#23150d 100%)}
${t} #orbitSky .os-solar-ring.r3 .os-orbiter{width:24px;height:24px;top:-4px;background:radial-gradient(circle at 35% 35%,#dff4ff 0 18%,#6ab2ff 38%,#2960a0 66%,#0d2144 100%)}
${t} #orbitSky .os-solar-ring.r3 .os-orbiter::after{content:"";position:absolute;width:8px;height:8px;border-radius:50%;right:-10px;top:7px;background:radial-gradient(circle,#f1f6ff 0,#95bfff 48%,#24466c 100%);box-shadow:0 0 8px rgba(188,214,255,.35)}
${t} #orbitSky .os-solar-ring.r4 .os-orbiter{width:18px;height:18px;top:-3px;background:radial-gradient(circle at 35% 35%,#ffd1bd 0 20%,#e07b56 42%,#863624 70%,#28110d 100%)}
${t} #orbitSky .os-solar-ring.r5 .os-orbiter{width:36px;height:36px;top:-6px;background:radial-gradient(circle at 35% 35%,#ffefca 0 14%,#d0ad7b 26%,#8f6a43 52%,#403122 76%,#15110d 100%)}
${t} #orbitSky .os-solar-ring.r5 .os-orbiter::after{content:"";position:absolute;left:-10px;right:-10px;top:14px;height:8px;border-radius:50%;border:1.5px solid rgba(232,214,173,.45);transform:rotate(-18deg);box-shadow:0 0 12px rgba(232,214,173,.18)}
${t} #orbitSky .os-solar-ring.r6 .os-orbiter{width:26px;height:26px;top:-4px;background:radial-gradient(circle at 35% 35%,#dff8ff 0 15%,#76b9ff 34%,#3d67c7 60%,#132246 100%)}
${t} #orbitSky .os-solar-ring.r6 .os-orbiter::before{content:"";position:absolute;inset:4px;border-radius:50%;border:1px dashed rgba(210,228,255,.22)}
@keyframes orbitDrift{from{transform:rotate(-2.6deg) scale(1.05) translate3d(0,0,0)}to{transform:rotate(3.2deg) scale(1.16) translate3d(-4.6%,3.4%,0)}}
@keyframes orbitGalaxyPulse{from{opacity:.84}to{opacity:1}}
@keyframes orbitTwinkle{from{opacity:.48}to{opacity:1}}
@keyframes orbitParallax{from{transform:translate3d(0,0,0)}to{transform:translate3d(-1180px,-720px,0)}}
@keyframes orbitGridSweep{from{transform:perspective(1200px) rotateX(73deg) translateY(12%) rotate(0deg)}to{transform:perspective(1200px) rotateX(73deg) translateY(12%) rotate(360deg)}}
@keyframes orbitRadarSweep{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
@keyframes orbitRadarFloat{from{transform:translate3d(0,-6px,0)}to{transform:translate3d(10px,7px,0)}}
@keyframes orbitDataSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
@keyframes orbitNodePulse{from{transform:scale(.9);opacity:.65}to{transform:scale(1.18);opacity:1}}
@keyframes orbitPlanetField{from{transform:translate3d(0,0,0) rotate(0deg)}to{transform:translate3d(-4.2%,3%,0) rotate(1.7deg)}}
@keyframes orbitPlanetBob{from{transform:translate3d(-5px,-12px,0)}to{transform:translate3d(12px,12px,0)}}
@keyframes orbitFinanceSpin{from{transform:translate(-50%,-50%) rotate(-8deg)}to{transform:translate(-50%,-50%) rotate(352deg)}}
@keyframes orbitSolarSpin{from{transform:translate(-50%,-50%) rotate(0deg)}to{transform:translate(-50%,-50%) rotate(360deg)}}
@keyframes orbitSunPulse{from{transform:translate(-50%,-50%) scale(.94)}to{transform:translate(-50%,-50%) scale(1.12)}}
@keyframes orbitSolarDrift{from{transform:translate3d(0,0,0) scale(.99)}to{transform:translate3d(-14px,12px,0) scale(1.04)}}
${t} #orbitSky :is(.os-galaxy,.os-stars,.os-par,.os-par-1,.os-par-2,.os-fin-grid,.os-fin-radar,.os-data-ring,.os-planets,.os-finance-orbit,.os-solar,.os-solar-ring,.os-data-node,.os-sun,.os-planet){animation:none!important;transition:none!important}
${t} #orbitSky .os-stars{right:calc(-14% - 1024px);bottom:calc(-14% - 1024px)}
${t} #orbitSky .os-stars.os-b{right:calc(-14% - 720px);bottom:calc(-14% - 720px)}
${t} #orbitSky :is(.os-fin-grid,.os-fin-radar,.os-data-ring,.os-planets,.os-finance-orbit,.os-solar,.os-solar-ring,.os-sun,.os-planet){will-change:transform}
${t} #orbitSky .os-data-node{will-change:transform,opacity}
@media (prefers-reduced-motion:reduce){${t} #orbitSky .os-galaxy,${t} #orbitSky .os-stars,${t} #orbitSky .os-fintech,${t} #orbitSky .os-fin-grid,${t} #orbitSky .os-fin-radar,${t} #orbitSky .os-data-ring,${t} #orbitSky .os-planets,${t} #orbitSky .os-solar,${t} #orbitSky .os-solar-ring{animation:none!important}}
${t} #root{background:transparent!important;padding:12px 14px 12px 12px;gap:10px;position:relative;z-index:1}
${t} .body{background:transparent!important;gap:0;overflow:visible!important}
${t} .main{background:transparent!important}
${t} .request-workspace{background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0) 90px),rgba(9,14,26,.52) padding-box,var(--o-rim) border-box!important;
  border:1px solid transparent!important;border-radius:26px!important;padding:10px 12px 12px!important;box-shadow:var(--o-bevel),var(--o-lift)!important;
  -webkit-backdrop-filter:blur(14px) saturate(130%);backdrop-filter:blur(14px) saturate(130%)}
${t} .pane-res{box-shadow:var(--o-bevel),0 14px 36px rgba(0,0,0,.4)!important}

/* ---------- floating glass panels (with rim light) ---------- */
${t} .topbar,${t} .left-rail,${t} .side-body,${t} .right-rail,${t} .footbar,
${t} .orbit-card,${t} .pane-res{
  background:
    radial-gradient(520px circle at var(--mx,-999px) var(--my,-999px),rgba(255,170,100,.075),transparent 42%),
    var(--o-gloss),var(--o-grain),var(--o-glass) padding-box,
    radial-gradient(240px circle at var(--mx,-999px) var(--my,-999px),rgba(255,200,150,.95),rgba(192,132,252,.5) 30%,transparent 60%) border-box,
    conic-gradient(from var(--o-hue),rgba(255,122,26,.05),rgba(255,122,26,.45) 12%,rgba(192,132,252,.38) 28%,rgba(34,211,238,.38) 44%,rgba(255,122,26,.05) 60%,rgba(255,122,26,.05)) border-box,
    var(--o-rim) border-box!important;
  background-clip:padding-box,padding-box,padding-box,padding-box,padding-box,border-box,border-box,border-box!important;
  background-size:auto,auto,auto,160px 160px,auto,auto,auto,auto!important;
  animation:oHue 16s steps(64) infinite;
  border:1px solid transparent!important;border-radius:var(--o-radius)!important;
  box-shadow:var(--o-bevel),var(--o-lift)!important;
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
  background:rgba(8,13,25,.72)!important;border:1px solid var(--o-edge)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.04),inset 0 -8px 18px rgba(0,0,0,.25)!important;color:var(--fg3)!important}
${t} .command-hint:hover{border-color:rgba(255,138,48,.45)!important}
${t} .command-hint>span{font-size:0!important;flex:1;text-align:left}
${t} .command-hint>span::after{content:"Search requests, collections, or APIs\\2026";font-size:14px;color:var(--fg3);display:block!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${t} .command-hint>span{min-width:0;overflow:hidden}
${t} .studio-identity small,${t} .studio-identity b{white-space:nowrap}
${t} .command-hint kbd{margin-left:auto;background:rgba(255,255,255,.06)!important;border:1px solid var(--o-edge)!important;border-radius:6px!important;color:var(--fg2)!important;padding:2px 7px!important}
${t} .studio-identity,${t} .envbar{border-radius:12px!important;background:rgba(19,28,46,.8)!important;border:1px solid var(--o-edge)!important;box-shadow:var(--o-bevel)!important}
${t} .studio-identity{padding:4px 12px 4px 8px!important}
${t} .identity-orbit{background:rgba(43,212,107,.12)!important;border-color:rgba(43,212,107,.4)!important}
${t} .identity-orbit i{background:var(--ok)!important;box-shadow:0 0 10px var(--ok)!important}
${t} .studio-identity small,${t} .env-caption{color:var(--fg3)!important;letter-spacing:.06em}
${t} .offline-toggle{border-radius:12px!important;background:rgba(19,28,46,.6)!important;border:1px solid var(--o-edge)!important}
${t} .topbar .iconbtn{width:38px!important;height:38px!important;border-radius:12px!important;color:#c9d4e5!important}
${t} .topbar .iconbtn:hover{background:rgba(255,255,255,.06)!important;color:#fff!important}
${t} .bell-badge{background:var(--accent)!important;box-shadow:0 0 0 2px #0f1727,0 0 10px rgba(255,122,26,.7)!important}
${t} .acct-avatar{box-shadow:0 0 0 2px rgba(255,255,255,.15),0 0 0 4px rgba(255,122,26,.25)!important}

/* ---------- navigation rail (labelled, like a dock) ---------- */
${t} #leftSidebar{background:transparent!important;gap:10px;overflow:visible!important;min-width:86px!important;position:relative}
${t} .left-rail{width:76px!important;min-width:76px!important;padding:10px 6px 12px!important;gap:6px!important;height:calc(100% - 104px);align-self:flex-start}
${t} .left-rail .rail-cap{width:42px!important;height:42px!important;border-radius:12px!important;margin:2px 0 8px;background:var(--o-orange-grad)!important;color:#fff!important;font-weight:800;box-shadow:0 6px 18px rgba(255,122,26,.35),inset 0 1px 0 rgba(255,255,255,.35)!important}
${t} .left-rail>button{width:64px!important;height:60px!important;border-radius:14px!important;display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:5px;color:#aab6c9!important;transition:background .15s,color .15s}
${t} .left-rail>button svg{width:21px;height:21px}
${t} .left-rail>button::after{content:attr(data-orbit-label);font:500 11px/1.1 var(--sans);letter-spacing:.01em;max-width:62px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${t} .left-rail>button:hover{background:rgba(255,255,255,.05)!important;color:#fff!important}
${t} .left-rail>button.active{color:#ff8a30!important;background:linear-gradient(180deg,rgba(255,122,26,.30),rgba(255,122,26,.10))!important;box-shadow:inset 0 1px 0 rgba(255,190,130,.35),inset 0 0 0 1px rgba(255,138,48,.45),0 8px 22px rgba(255,122,26,.22)!important}
${t} .left-rail>button.active::before{display:none!important}
${t} .orbit-tagline{display:block;position:absolute;left:4px;bottom:0;width:84px;pointer-events:none;font:600 15px/1.2 var(--sans);color:#e9eff9;letter-spacing:-.01em;text-shadow:0 2px 12px rgba(0,0,0,.6)}
${t} .orbit-tagline b{display:block;color:var(--accent);font-weight:800}
${t} .side-body{margin-left:0;padding:10px 8px!important;overflow:auto}
${t} .side-head{flex-wrap:nowrap!important;white-space:nowrap;gap:8px;padding:6px 6px 10px!important;font-size:14px!important;font-weight:600!important;color:#f2f6fc!important;text-transform:none!important;letter-spacing:0!important;border-bottom:1px solid var(--o-edge);margin-bottom:8px}
${t} .side-head>span:first-child::before{content:"";display:inline-block;width:16px;height:14px;margin-right:9px;vertical-align:-2px;background:var(--accent);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'/%3E%3C/svg%3E") center/contain no-repeat}
${t} .side-search{margin:0 4px 10px!important;border-radius:10px!important;background:rgba(8,13,25,.7)!important;border:1px solid var(--o-edge)!important;height:36px}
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
  background:radial-gradient(160px 46px at 0 0,rgba(255,122,26,.22),transparent 70%),linear-gradient(180deg,rgba(255,255,255,.09),rgba(255,255,255,.02) 24px,rgba(255,255,255,0) 25px),var(--o-card-top)!important;
  color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 1px 1px 0 rgba(255,150,70,.35),-8px -8px 22px -12px rgba(255,122,26,.75)!important}
${t} .rtab.active .tname{font-weight:600}
${t} .rtab .dirty{width:9px!important;height:9px!important}
${t} .rtab.active:first-child::before{display:none!important}
${t} .request-workspace.o-first-active>.orbit-crumbs,${t} .request-workspace.o-first-active>#specialPane,${t} .request-workspace.o-first-active #specialPane{border-top-left-radius:0!important}
${t} .rtab.active::before,${t} .rtab.active::after{content:""!important;display:block!important;position:absolute!important;bottom:0!important;top:auto!important;width:14px!important;height:14px!important;border:0!important;opacity:1!important;box-shadow:none!important;pointer-events:none;
  background:radial-gradient(circle at 0 0,transparent 13.5px,var(--o-card-top) 14px)!important;left:-14px!important;right:auto!important;transform:none!important}
${t} .rtab.active::after{left:auto!important;right:-14px!important;background:radial-gradient(circle at 100% 0,transparent 13.5px,var(--o-card-top) 14px)!important}
${t} .rtab .meth{font-weight:700!important;font-size:11px!important}
${t} .rtab .dirty{background:var(--accent)!important;box-shadow:0 0 8px rgba(255,122,26,.8)!important}
${t} .newtab,${t} .tab-overflow-btn{width:38px!important;height:38px!important;margin-bottom:6px!important;border-radius:12px!important;background:var(--o-gloss-btn),rgba(15,23,39,.72)!important;border:1px solid var(--o-edge)!important;color:#c9d4e5!important;align-self:flex-end!important}
${t} .tab-overflow{align-self:flex-end;position:relative!important;z-index:80!important}
${t} .tab-overflow.open{z-index:120!important}
${t} .tab-overflow-menu{z-index:140!important;min-width:320px!important}
${t} .request-workspace,${t} .tabstrip{overflow:visible!important}

/* ---------- request card: breadcrumb + URL bar + tabs + editor ---------- */
${t} .orbit-crumbs,${t} .urlbar,${t} .resolved,${t} .pane-req{background:var(--o-card-body)!important;border-left:1px solid var(--o-edge)!important;border-right:1px solid var(--o-edge)!important;-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}
${t} .orbit-crumbs{display:flex;align-items:center;gap:16px;padding:18px 20px 8px;border-top:1px solid rgba(148,163,184,.2)!important;border-radius:var(--o-radius) var(--o-radius) 0 0;background:linear-gradient(180deg,var(--o-card-top),var(--o-card-body))!important;position:relative;z-index:1}
${t} .orbit-crumbs::before{content:"";position:absolute;inset:0;border-radius:var(--o-radius) var(--o-radius) 0 0;background:var(--o-streak);pointer-events:none}
${t} .orbit-crumbs .oc-ico{flex:none;width:34px;height:34px;border-radius:8px;display:grid;place-items:center;border:1px solid var(--o-edge);background:rgba(255,255,255,.03);color:#9fb0c8}
${t} .orbit-crumbs .oc-path{font-size:14.5px;color:#9fb0c8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${t} .orbit-crumbs .oc-path b{color:#f3f7fd;font-weight:700;font-size:16px}
${t} .orbit-crumbs .oc-path i{font-style:normal;margin:0 7px;color:#56657d}
${t} .orbit-crumbs .oc-desc{font-size:13px;color:#8b99af;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${t} .urlbar{padding:12px 16px 10px!important;gap:10px!important}
${t} .request-workspace:not(.o-has-crumbs) .urlbar{border-top:1px solid rgba(255,255,255,.12)!important;border-radius:var(--o-radius) var(--o-radius) 0 0}
${t} .urlwrap{height:50px!important;border-radius:12px!important;background:rgba(8,13,25,.72)!important;border:1px solid var(--o-edge)!important;box-shadow:inset 0 2px 10px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.03)!important}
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
  background:var(--o-gloss-btn),var(--o-orange-grad)!important;box-shadow:inset 0 1px 0 rgba(255,230,200,.55),inset 0 -2px 0 rgba(150,50,0,.35),0 10px 28px rgba(255,110,20,.45),0 0 0 1px rgba(255,122,26,.25)!important;text-shadow:0 1px 1px rgba(120,40,0,.4);
  -webkit-box-reflect:below 4px linear-gradient(transparent 58%,rgba(255,255,255,.18))}
${t} #send:hover{filter:brightness(1.07)}
${t} #send:active{transform:translateY(1px)}
${t} .urlbar .btn:not(#send):not(.primary),${t} .urlbar .iconbtn{height:40px!important;border-radius:11px!important;background:var(--o-gloss-btn),rgba(22,32,52,.85)!important;border:1px solid var(--o-edge)!important;box-shadow:var(--o-bevel)!important;color:#dbe4f2!important}
${t} .resolved{padding:0 18px 6px!important;height:auto!important;min-height:0}
${t} .resolved input.env-inline{background:rgba(45,212,191,.08)!important;border:1px solid rgba(45,212,191,.35)!important;border-radius:8px!important;box-shadow:none!important;height:24px}
${t} .pane-req{border-bottom:1px solid var(--o-edge)!important;border-radius:0 0 var(--o-radius) var(--o-radius)!important;box-shadow:0 22px 50px rgba(0,0,0,.45)!important;margin:0!important;padding:0 6px 8px}
${t} .splitter{height:12px!important;background:transparent!important;border:0!important}
${t} .splitter::after{background:transparent!important}
${t} .splitter::before{content:"";width:54px;height:4px;border-radius:4px;background:rgba(148,163,184,.28);box-shadow:inset 0 1px 0 rgba(255,255,255,.1)}
${t} .splitter:hover::before{background:var(--accent);box-shadow:0 0 12px rgba(255,122,26,.6)}

/* sub tabs: underline style (request + response) */
${t} #reqTabs,${t} #resTabs{gap:14px!important;border-bottom:1px solid var(--o-edge)!important;padding:0 14px!important}
${t} #reqTabs{overflow-x:auto!important;overflow-y:hidden!important;scrollbar-width:none!important;-ms-overflow-style:none!important;scrollbar-gutter:auto!important}
${t} #reqTabs::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}
${t} #reqTabs .subtab{font-size:15px!important}
${t} #reqTabs .subtab .cnt{text-shadow:0 0 10px rgba(43,212,107,.6)}
${t} #reqTabs .subtab,${t} #resTabs .subtab{height:48px!important;padding:0 16px!important;border-radius:0!important;background:transparent!important;border:0!important;box-shadow:none!important;color:#a9b6c9!important;font-size:14px!important;position:relative}
${t} #reqTabs .subtab:hover,${t} #resTabs .subtab:hover{color:#fff!important}
${t} #reqTabs .subtab.active,${t} #resTabs .subtab.active{color:#fff!important;font-weight:600}
${t} #reqTabs .subtab.active::after,${t} #resTabs .subtab.active::after{content:"";position:absolute;left:6px;right:6px;bottom:-1px;height:3px;border-radius:3px;background:linear-gradient(90deg,#ff9a3c,#ff6a0f);box-shadow:0 0 14px rgba(255,122,26,.85),0 0 4px rgba(255,160,90,.9)}
${t} .subtab .cnt{color:var(--ok)!important;background:transparent!important;font-weight:600}
${t} .subtabs .subtab{border-radius:9px!important}
${t} .subtabs .subtab.active{background:rgba(255,255,255,.07)!important;box-shadow:inset 0 0 0 1px var(--o-edge)!important}

/* tables */
${t} .pane-req>#reqPanel{margin:12px 14px 14px!important;padding:14px 14px 16px!important;border:1px solid rgba(148,163,184,.12)!important;border-radius:18px!important;
  background:linear-gradient(180deg,rgba(255,255,255,.03),rgba(255,255,255,0) 44px),rgba(6,10,20,.38)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.04),inset 0 10px 30px rgba(0,0,0,.18)!important}
${t} #reqPanel>.side-head{background:transparent!important;border:0!important;margin:0 0 10px!important;padding:0 2px!important;font-size:16px!important;font-weight:600!important;text-transform:capitalize!important;color:#e3eaf5!important;letter-spacing:0!important}
${t} #reqPanel>.side-head::before{display:none!important}
${t} table.kv,${t} .kv-table,${t} .t-inline-table{border-collapse:separate!important;border-spacing:0!important;border:1px solid var(--o-edge)!important;border-radius:12px!important;overflow:hidden;background:rgba(8,13,25,.35)!important}
${t} table.kv th{background:rgba(255,255,255,.035)!important;color:#aab7ca!important;font-weight:500!important;font-size:13px!important;height:38px;border-color:var(--o-edge)!important}
${t} table.kv td{border-color:var(--o-edge)!important;height:34px}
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
${t} .res-head{min-height:56px;padding:0 10px!important;border-bottom:1px solid var(--o-edge)!important;background:transparent!important}
${t} #resTabs{border-bottom:0!important}
${t} #resStat .pill{background:rgba(43,212,107,.12)!important;border:1px solid rgba(43,212,107,.35)!important;padding:5px 12px 5px 10px!important}
${t} #resStat .pill::before{content:"";display:inline-block;width:9px;height:9px;border-radius:50%;background:currentColor;margin-right:7px;box-shadow:0 0 10px currentColor;vertical-align:0}
${t} #resStat{color:#c5d0e0!important;font-size:13px!important}
${t} #resStat b{color:#fff!important}
${t} .res-toolbar{border-bottom:0!important;padding:10px 14px!important;background:transparent!important}
${t} .viewsel{background:rgba(8,13,25,.7)!important;border:1px solid var(--o-edge)!important;border-radius:11px!important;padding:3px!important}
${t} .viewsel button{border-radius:8px!important;height:32px;padding:0 16px!important;color:#a9b6c9!important;font-size:13px!important}
${t} .viewsel button.active{background:var(--o-gloss-btn),linear-gradient(180deg,rgba(55,70,100,.9),rgba(35,48,74,.9))!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 2px 6px rgba(0,0,0,.35)!important}
${t} #resPanel .code,${t} #resPanel pre,${t} .res-body,${t} #resPanel > .res-tree{background:rgba(6,10,20,.55)!important;border:1px solid var(--o-edge)!important;border-radius:12px!important}
${t} .code .ln,${t} .code .gutter,${t} .line-no{color:#4f5e76!important}
${t} .aew-dock,${t} #aewTestDock{background:rgba(12,19,33,.9)!important;border-left:1px solid var(--o-edge)!important}

/* ---------- buttons, inputs, menus ---------- */
${t} .btn,${t} button.mini{border-radius:10px!important;background:var(--o-gloss-btn),rgba(24,35,57,.85)!important;border:1px solid var(--o-edge)!important;color:#dbe4f2!important;box-shadow:var(--o-bevel)!important}
${t} .btn:hover,${t} button.mini:hover{background:rgba(34,48,76,.95)!important;color:#fff!important}
${t} .btn.primary,${t} button.primary,${t} .mini.on{background:var(--o-gloss-btn),var(--o-orange-grad)!important;border-color:rgba(255,190,130,.55)!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,230,200,.5),0 6px 18px rgba(255,110,20,.35)!important}
${t} .linkbtn{color:var(--accent)!important}
${t} .side-head :is(.linkbtn[data-aew-ico],#importCol,#flowSidebarImport,#newCol,#envSidebarAdd,#flowSidebarAdd,#knowledgeSidebarAdd){color:#c9d4e5!important;background:var(--o-gloss-btn),rgba(22,32,52,.85)!important;border:1px solid var(--o-edge)!important;box-shadow:var(--o-bevel)!important}
${t} .side-head :is(.linkbtn[data-aew-ico],#importCol,#flowSidebarImport,#newCol,#envSidebarAdd,#flowSidebarAdd,#knowledgeSidebarAdd):hover{color:#ffb070!important;border-color:rgba(255,138,48,.55)!important;box-shadow:0 0 14px rgba(255,122,26,.3),var(--o-bevel)!important}
${t} #resMenu:hover{color:#ffb070!important}
${t} :is(input.field,input.inp,.inp,select.sel,select.field,.cselect-btn,#envButton,.srch,textarea.raw,textarea.field,.side-search,.modal input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.modal select:not(:where([data-aew-plain])),.modal textarea:not(:where([data-aew-plain])),.engineering-overlay input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea,#specialPane input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),#specialPane select,#aewTestDock input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),#aewTestDock textarea){
  background:linear-gradient(180deg,rgba(0,0,0,.18),rgba(255,255,255,.012)),var(--o-field)!important;border:1px solid var(--o-field-edge)!important;border-radius:10px!important;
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
  background:linear-gradient(180deg,rgba(24,34,55,.97),rgba(14,21,36,.97)) padding-box,var(--o-rim) border-box!important;border:1px solid transparent!important;border-radius:14px!important;box-shadow:0 24px 60px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.06)!important;-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px)}
${t} .method-option,${t} .cselect-opt,${t} .theme-opt{border-radius:9px!important}
${t} .method-option:hover,${t} .cselect-opt:hover,${t} .theme-opt:hover{background:rgba(255,255,255,.06)!important}
${t} .theme-opt.active{background:rgba(255,122,26,.14)!important}
${t} input[type="checkbox"]:checked{background:#3b82f6!important;border-color:#3b82f6!important}

/* ---------- modal / overlays ---------- */
${t} .overlay{background:rgba(3,6,14,.62)!important;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
${t} .modal,${t} .cmdk,${t} .engineering-overlay>div:first-child,${t} #aewProModal>div,${t} .aew-help>div{
  background:linear-gradient(180deg,rgba(22,31,50,.97),rgba(11,17,30,.97)) padding-box,var(--o-rim) border-box!important;border:1px solid transparent!important;border-radius:20px!important;
  box-shadow:0 40px 110px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.07)!important}
${t} .modal .mhead,${t} .modal-head,${t} .modal header{border-bottom:1px solid var(--o-edge)!important}
${t} .modal .mfoot,${t} .modal-foot,${t} .modal footer{border-top:1px solid var(--o-edge)!important;background:rgba(255,255,255,.02)!important}

/* ---------- right rail ---------- */
${t} .right-sidebar{background:transparent!important;border:0!important;margin-left:10px;overflow:visible!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;min-width:56px!important}
${t} .right-rail{width:56px!important;min-width:56px!important;padding:10px 0!important;gap:6px!important}
${t} .right-rail button{width:40px!important;height:40px!important;border-radius:12px!important;color:#aab6c9!important}
${t} .right-rail button:hover{background:rgba(255,255,255,.06)!important;color:#fff!important}
${t} .right-rail button.active{color:#ff8a30!important;background:rgba(255,122,26,.16)!important;box-shadow:inset 0 0 0 1px rgba(255,138,48,.4)!important}
${t} .rail-orbit{background:var(--o-orange-grad)!important;border-radius:12px!important;color:#fff!important}
${t} .right-sidebar.open{background:var(--o-glass)!important;border-radius:var(--o-radius)!important}
${t} .side-splitter,${t} .right-splitter{width:10px!important;background:transparent!important;border:0!important}

/* ---------- console footer ---------- */
${t} .footbar{margin-top:0;overflow:hidden;position:relative}
${t} .foot-drag{background:transparent!important}
${t} .foot-tabs{height:44px!important;padding:0 14px!important;gap:6px!important;border-bottom:1px solid var(--o-edge)}
${t} .foot-tabs>button[data-foot]{height:44px;padding:0 12px!important;color:#a9b6c9!important;font-size:13.5px;position:relative;background:transparent!important;border:0!important}
${t} .foot-tabs>button[data-foot].active{color:#fff!important;font-weight:600}
${t} .foot-tabs>button[data-foot].active::after{content:"";position:absolute;left:10px;right:10px;bottom:-1px;height:2px;border-radius:2px;background:var(--accent);box-shadow:0 0 12px rgba(255,122,26,.8)}
${t} .foot-body{background:transparent!important;font-family:var(--mono);font-size:12.5px}
${t} .foot-body .clog,${t} .foot-body .log-row,${t} .foot-body>div{border-color:rgba(148,163,184,.08)!important}
${t} .footbar::after{content:"\\201C Better APIs\\A build a brighter tomorrow.\\201D";white-space:pre;position:absolute;right:26px;bottom:14px;font:italic 500 12.5px/1.45 var(--sans);color:#aebbd0;opacity:.85;pointer-events:none;border-bottom:2px solid var(--accent);padding-bottom:4px}
${t} .footbar:not(.aew-orbit-tall)::after{display:none}

/* ---------- AI dock, flows, engineering, toasts, tooltips ---------- */
${t} .flow-toolbar-inner{background:var(--o-glass) padding-box,var(--o-rim) border-box!important;border:1px solid transparent!important;border-radius:16px!important;box-shadow:var(--o-lift)!important}
${t} #specialPane{background:var(--o-streak),linear-gradient(180deg,var(--o-card-top),rgba(10,16,29,.9) 140px)!important;border:1px solid rgba(148,163,184,.2)!important;border-radius:var(--o-radius)!important;overflow:hidden;box-shadow:var(--o-lift)!important}
${t} .flow-head{background:transparent!important;border-bottom:1px solid var(--o-edge)!important}
${t} .flow-settings{border-bottom:1px solid var(--o-edge)!important;background:transparent!important}
${t} .flow-canvas,${t} .fc-canvas{background-color:transparent!important;background-image:radial-gradient(rgba(148,163,184,.16) 1px,transparent 1px)!important;background-size:22px 22px!important}
${t} .aew-toast{background:linear-gradient(180deg,rgba(24,34,55,.97),rgba(14,21,36,.97))!important;border-color:var(--o-edge)!important;border-radius:14px!important}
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
  ${t} .orbit-tagline{display:none}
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
  ${t} .orbit-crumbs .oc-desc{display:none}
  ${t} .rtab{min-width:0}
}

/* ===================== V52.3 \u2014 "advanced" interaction layer ===================== */
@property --o-angle{syntax:'<angle>';inherits:false;initial-value:0deg}
@keyframes oAngle{to{--o-angle:360deg}}
@keyframes oSpin{to{transform:rotate(360deg)}}
@keyframes oScan{from{background-position:-40% 0}to{background-position:140% 0}}
@keyframes oSheen{from{transform:translateX(-120%) skewX(-18deg)}to{transform:translateX(220%) skewX(-18deg)}}
@keyframes oEnter{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes oPulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,currentColor 55%,transparent)}100%{box-shadow:0 0 0 14px transparent}}
@keyframes oLive{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.8)}}
@keyframes oShimmerText{from{background-position:200% 0}to{background-position:-200% 0}}

${t} .request-workspace{background:
    radial-gradient(640px circle at var(--mx,-999px) var(--my,-999px),rgba(255,170,100,.05),transparent 45%),
    linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0) 90px),var(--o-grain),var(--o-frame-tint,rgba(9,14,26,.52)) padding-box,
    radial-gradient(300px circle at var(--mx,-999px) var(--my,-999px),rgba(255,160,80,.75),transparent 60%) border-box,
    var(--o-rim) border-box!important;
  background-clip:padding-box,padding-box,padding-box,padding-box,border-box,border-box!important;
  background-size:auto,auto,160px 160px,auto,auto,auto!important}

/* crisp numerals everywhere numbers move */
${t} #resStat,${t} #resStat b,${t} .foot-body,${t} .rtab .meth,${t} .cnt,${t} .aew-last-run{font-variant-numeric:tabular-nums}

/* URL field + command palette: rotating light along the border while focused */
${t} .urlwrap:focus-within,${t} .cmdk-input:focus,${t} .cmdk input:focus{
  border-color:transparent!important;
  background:linear-gradient(rgba(7,12,23,.92),rgba(7,12,23,.92)) padding-box,
    conic-gradient(from var(--o-angle),rgba(255,122,26,.08),#ff7a1a 12%,#ffd9b5 16%,#ff7a1a 20%,rgba(148,163,184,.25) 38%,rgba(34,211,238,.35) 62%,rgba(148,163,184,.25) 80%,rgba(255,122,26,.08)) border-box!important;
  animation:oAngle 4.5s linear infinite;box-shadow:0 0 0 4px rgba(255,122,26,.10),0 0 28px rgba(255,122,26,.18),inset 0 2px 10px rgba(0,0,0,.35)!important}

/* Send: light sweep on hover, press depth */
${t} #send{position:relative;overflow:hidden;transition:transform .12s,filter .15s,box-shadow .2s}
${t} #send::after{content:"";position:absolute;top:-20%;bottom:-20%;left:0;width:38%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);transform:translateX(-120%) skewX(-18deg);pointer-events:none}
${t} #send:hover::after{animation:oSheen .9s cubic-bezier(.3,.6,.2,1)}
${t} #send:hover{box-shadow:inset 0 1px 0 rgba(255,230,200,.6),inset 0 -2px 0 rgba(150,50,0,.35),0 14px 36px rgba(255,110,20,.6),0 0 0 1px rgba(255,160,80,.5)!important}
${t} #send:active{transform:translateY(1px) scale(.985)}
${t} #cancelSend{height:48px!important;border-radius:12px!important;background:var(--o-gloss-btn),linear-gradient(180deg,#ff5f57,#d8342b)!important;border:1px solid rgba(255,160,150,.5)!important;color:#fff!important;box-shadow:0 10px 26px rgba(240,72,62,.4)!important}

/* AI actions: living gradient border */
${t} #aewAiDebug,${t} #aewAiTests{border-color:transparent!important;
  background:var(--o-gloss-btn),linear-gradient(rgba(20,29,48,.96),rgba(20,29,48,.96)) padding-box,conic-gradient(from var(--o-angle),#ff7a1a,#c084fc,#22d3ee,#ff7a1a) border-box!important;
  animation:oAngle 6s linear infinite}
${t} #aewAiDebug:hover,${t} #aewAiTests:hover{box-shadow:0 0 18px rgba(192,132,252,.35),0 0 8px rgba(255,122,26,.35)!important}

/* buttons, tabs, rail: lift + glow micro-interactions */
${t} .btn,${t} button.mini,${t} .rtab,${t} .left-rail>button,${t} .right-rail button,${t} .topbar .iconbtn{transition:transform .14s cubic-bezier(.2,.8,.2,1),box-shadow .2s,background-color .2s,color .15s,filter .2s}
${t} .btn:hover:not(:disabled),${t} button.mini:hover:not(:disabled){transform:translateY(-1px);box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 8px 18px rgba(0,0,0,.35),0 0 0 1px rgba(255,160,80,.25)!important}
${t} .btn:active,${t} button.mini:active{transform:translateY(0) scale(.98)}
${t} .left-rail>button svg,${t} .right-rail button svg{transition:transform .2s cubic-bezier(.2,.8,.2,1),filter .2s}
${t} .left-rail>button:hover svg,${t} .right-rail button:hover svg{transform:translateY(-1px) scale(1.08);filter:drop-shadow(0 0 6px rgba(255,160,80,.55))}
${t} .left-rail>button.active svg{filter:drop-shadow(0 0 8px rgba(255,122,26,.8))}
${t} .rtab:not(.active):hover{background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,0) 20px),rgba(16,24,40,.92)!important;color:#fff!important}

/* sliding ink bar under the active sub-tab (replaces the per-tab underline) */
${t} #reqTabs,${t} #resTabs{position:relative}
${t} .o-inked>.subtab.active::after{display:none!important}
${t} .o-ink{position:absolute;bottom:-1px;left:0;height:3px;width:0;border-radius:3px;pointer-events:none;z-index:2;
  background:linear-gradient(90deg,#ff9a3c,#ff6a0f);box-shadow:0 0 14px rgba(255,122,26,.85),0 0 4px rgba(255,160,90,.9);
  transition:left .32s cubic-bezier(.2,.8,.2,1),width .32s cubic-bezier(.2,.8,.2,1)}
${t} .o-ink::after{content:"";position:absolute;left:50%;top:-10px;width:70%;height:12px;transform:translateX(-50%);background:radial-gradient(closest-side,rgba(255,140,60,.35),transparent);filter:blur(2px)}

/* panel content glides in when switching tabs */
${t} .o-enter>*{animation:oEnter .26s cubic-bezier(.2,.8,.2,1) both}

/* status pill: live dot + pulse when a new response lands */
${t} #resStat .pill.o-pulse{animation:oPulse .9s ease-out 1}
${t} #modeBadge::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;background:#60a5fa;box-shadow:0 0 8px #60a5fa;animation:oLive 2.4s ease-in-out infinite;vertical-align:1px}

/* waiting for a response: orbital spinner, scanning bar, shimmering label */
${t} .res-loading{position:relative;gap:14px!important;min-height:180px}
${t} .res-loading::before{content:"";position:absolute;top:0;left:0;right:0;height:2px;background:linear-gradient(90deg,transparent,#ff7a1a,#ffd9b5,#ff7a1a,transparent) no-repeat;background-size:40% 100%;animation:oScan 1.1s linear infinite}
${t} .res-loading .spinner{flex:none!important;min-height:46px;width:46px!important;height:46px!important;border:0!important;border-radius:50%!important;
  background:conic-gradient(from 0deg,transparent 0 55%,rgba(255,122,26,.35) 70%,#ff7a1a 90%,#ffe2c4 100%)!important;
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));
  animation:oSpin .9s linear infinite!important;filter:drop-shadow(0 0 8px rgba(255,122,26,.6))}
${t} .res-loading>img{display:none!important}
${t} .res-loading.o-nospin::after{content:"";order:-1;flex:none;width:46px;height:46px;border-radius:50%;
  background:conic-gradient(from 0deg,transparent 0 55%,rgba(255,122,26,.35) 70%,#ff7a1a 90%,#ffe2c4 100%);
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));
  animation:oSpin .9s linear infinite;filter:drop-shadow(0 0 8px rgba(255,122,26,.6))}
${t} .res-loading .btn.danger{background:var(--o-gloss-btn),rgba(60,20,24,.85)!important;border-color:rgba(255,90,82,.45)!important;color:#ffb4ae!important}
${t} .res-loading .msg{background:linear-gradient(90deg,#8b99af 0%,#ffffff 45%,#8b99af 60%);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent!important;animation:oShimmerText 2.2s linear infinite;font-weight:500}

/* code / response block: faint HUD corner brackets */
${t} #resPanel .code{position:relative}
${t} #resPanel .code::before{content:"";position:absolute;inset:6px;pointer-events:none;border-radius:8px;
  background:linear-gradient(#ff7a1a,#ff7a1a) top left/14px 1px,linear-gradient(#ff7a1a,#ff7a1a) top left/1px 14px,
    linear-gradient(#ff7a1a,#ff7a1a) bottom right/14px 1px,linear-gradient(#ff7a1a,#ff7a1a) bottom right/1px 14px;background-repeat:no-repeat;opacity:.55}

/* selection + focus polish */
${t} :focus-visible{outline:2px solid rgba(255,138,48,.8)!important;outline-offset:2px!important;border-radius:8px}
${t} :is(td,.urlwrap,.editor,.side-search,.cmdk) :focus-visible,${t} :is(input,textarea,select):focus-visible{outline:none!important}

@media (prefers-reduced-motion:reduce){
  ${t} *,${t} *::before,${t} *::after{animation:none!important;transition:none!important}
}

/* ===================== V52.4 \u2014 "Year 12026" layer ===================== */
@property --o-hue{syntax:'<angle>';inherits:false;initial-value:0deg}
@property --o-circuit{syntax:'<angle>';inherits:false;initial-value:0deg}
@keyframes oHue{to{--o-hue:360deg}}
@keyframes oCircuit{to{--o-circuit:360deg}}
@keyframes oOrbit{from{transform:translate(-50%,-50%) rotate(-24deg) rotateX(0)}to{transform:translate(-50%,-50%) rotate(336deg) rotateX(0)}}
@keyframes oMaterialize{0%{opacity:0;transform:translateY(10px) scale(.985);filter:blur(6px) brightness(1.6)}60%{opacity:1;filter:blur(0) brightness(1.25)}100%{opacity:1;transform:none;filter:none}}
@keyframes oBootScan{from{transform:translateY(-10vh);opacity:1}to{transform:translateY(110vh);opacity:0}}
@keyframes oRipple{from{transform:translate(-50%,-50%) scale(.2);opacity:.9}to{transform:translate(-50%,-50%) scale(1);opacity:0}}
@keyframes oPillSheen{from{background-position:180% 0}to{background-position:-80% 0}}

/* energy circuit: a light pulse travels around the request window frame */
${t} .request-workspace{background:
    radial-gradient(640px circle at var(--mx,-999px) var(--my,-999px),rgba(255,170,100,.05),transparent 45%),
    linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0) 90px),var(--o-grain),var(--o-frame-tint,rgba(9,14,26,.52)) padding-box,
    conic-gradient(from var(--o-circuit),transparent 0 84%,rgba(255,122,26,.0) 86%,rgba(255,170,100,.95) 93%,#fff5e8 94.5%,rgba(34,211,238,.7) 96%,transparent 98%) border-box,
    radial-gradient(300px circle at var(--mx,-999px) var(--my,-999px),rgba(255,200,150,.8),rgba(192,132,252,.45) 30%,transparent 60%) border-box,
    var(--o-rim) border-box!important;
  background-clip:padding-box,padding-box,padding-box,padding-box,border-box,border-box,border-box!important;
  background-size:auto,auto,160px 160px,auto,auto,auto,auto!important;
  animation:oCircuit 7s steps(112) infinite}


/* status pill: holographic sheen */
${t} #resStat .pill{background:linear-gradient(110deg,rgba(43,212,107,.12) 35%,rgba(210,255,230,.32) 48%,rgba(43,212,107,.12) 60%) 0 0/260% 100%!important;animation:oPillSheen 5s linear infinite}
${t} #resStat .pill.o-pulse{animation:oPulse .9s ease-out 1,oPillSheen 5s linear infinite}

/* micro HUD labels */
${t} .studio-identity small,${t} .env-caption,${t} table.kv th,${t} .foot-tabs>button[data-foot]{letter-spacing:.08em}
${t} table.kv th{text-transform:uppercase;font-size:11.5px!important;color:#8fa0bb!important}
${t} #resStat{font-family:var(--mono)!important;font-size:12.5px!important;letter-spacing:.02em}
${t} #resStat .pill{font-family:var(--sans)}

/* parallax + constellation network in the sky */
${t} #orbitSky .os-par{position:absolute;inset:0;will-change:transform}
${t} #orbitSky .os-par-1{animation:orbitLayerOne 24s ease-in-out infinite alternate}
${t} #orbitSky .os-par-2{animation:orbitLayerTwo 32s ease-in-out infinite alternate}
@keyframes orbitLayerOne{from{transform:translate3d(-1.2%,-.8%,0)}to{transform:translate3d(2.2%,1.6%,0)}}
@keyframes orbitLayerTwo{from{transform:translate3d(1.2%,.8%,0)}to{transform:translate3d(-2.4%,-1.7%,0)}}
${t} #orbitSky .os-net{position:absolute;inset:0;width:100%;height:100%;opacity:.9;mix-blend-mode:screen}

/* materialize: panels assemble when the theme starts */
${t}.o-boot .topbar,${t}.o-boot .left-rail,${t}.o-boot .side-body,${t}.o-boot .request-workspace,${t}.o-boot .right-rail,${t}.o-boot .footbar{animation:oMaterialize .75s cubic-bezier(.2,.8,.2,1) both}
${t}.o-boot .left-rail,${t}.o-boot .right-rail{animation-delay:.08s}
${t}.o-boot .side-body{animation-delay:.14s}
${t}.o-boot .request-workspace{animation-delay:.2s}
${t}.o-boot .footbar{animation-delay:.28s}
${t}.o-boot body::after{content:"";position:fixed;left:0;right:0;top:0;height:120px;pointer-events:none;z-index:100005;
  background:linear-gradient(180deg,transparent,rgba(255,170,100,.08) 45%,rgba(255,220,190,.35) 50%,rgba(34,211,238,.10) 55%,transparent);animation:oBootScan .9s cubic-bezier(.4,0,.2,1) both}

/* energy ripple on press */
.o-ripple{position:fixed;z-index:100006;pointer-events:none;width:120px;height:120px;border-radius:50%;
  border:1.5px solid rgba(255,190,140,.9);box-shadow:0 0 18px rgba(255,122,26,.6),inset 0 0 14px rgba(34,211,238,.35);animation:oRipple .55s cubic-bezier(.2,.8,.2,1) forwards}

@media (prefers-reduced-motion:reduce){${t} #orbitSky .os-net{display:none}.o-ripple{display:none}}

/* request in flight: an energy beam links the request window to the response card */
@keyframes oBeam{from{background-position:0 0}to{background-position:220px 0}}
@keyframes oBreath{0%,100%{box-shadow:var(--o-bevel),0 0 0 1px rgba(255,138,48,.25),0 0 22px rgba(255,122,26,.12)}50%{box-shadow:var(--o-bevel),0 0 0 1px rgba(255,170,100,.6),0 0 38px rgba(255,122,26,.35)}}
${t} .request-workspace.o-loading .splitter::before{width:calc(100% - 40px)!important;height:2px!important;border-radius:2px;
  background:repeating-linear-gradient(90deg,transparent 0 40px,rgba(255,170,100,.9) 70px,#fff3e6 80px,rgba(34,211,238,.8) 95px,transparent 125px 220px)!important;
  box-shadow:0 0 12px rgba(255,122,26,.7)!important;animation:oBeam .7s linear infinite}
${t} .pane-res.o-loading{animation:oBreath 1.6s ease-in-out infinite}
/* a new response materialises instead of popping in */
${t} #resPanel.o-arrive>*{animation:oMaterialize .6s cubic-bezier(.2,.8,.2,1) both}
${t} #resPanel.o-arrive>*:nth-child(2){animation-delay:.05s}
${t} #resPanel.o-arrive>*:nth-child(3){animation-delay:.1s}

/* adaptive quality: "lite" keeps every static visual but drops continuous motion */
${t}.o-lite #orbitSky .os-galaxy,${t}.o-lite #orbitSky .os-stars,${t}.o-lite .topbar,${t}.o-lite .left-rail,${t}.o-lite .side-body,${t}.o-lite .right-rail,${t}.o-lite .footbar,${t}.o-lite .pane-res,
${t}.o-lite .pane-res.o-loading,${t}.o-lite .request-workspace.o-loading .splitter::before,${t}.o-lite .request-workspace,${t}.o-lite #aewAiDebug,${t}.o-lite #aewAiTests,${t}.o-lite #resStat .pill,${t}.o-lite #modeBadge::before{animation:none!important}
${t}.o-lite #orbitSky .os-net{display:none}
${t}.o-lite #orbitSky .os-par{transition:none}

@media (max-height:760px){
  ${t} .orbit-tagline{display:none}
  ${t} .left-rail{height:100%}
  ${t} .orbit-crumbs{padding-top:10px}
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
${t} .orbit-crumbs{border-top-color:transparent!important}
${t} .request-workspace>.orbit-crumbs{box-shadow:inset 0 1px 0 rgba(148,163,184,.12)}
${t} .request-workspace.o-first-active>.orbit-crumbs{border-top-left-radius:0!important}

/* Send was visually over-weighted compared with the 50px URL field. Keep the orange 3D
   treatment but make it a compact primary action. */
${t} #send,${t} .send-button{height:42px!important;min-width:118px!important;padding:0 20px!important;border-radius:11px!important;font-size:14px!important;gap:8px!important;-webkit-box-reflect:none!important;box-shadow:inset 0 1px 0 rgba(255,230,200,.50),inset 0 -2px 0 rgba(150,50,0,.30),0 8px 20px rgba(255,110,20,.34),0 0 0 1px rgba(255,122,26,.22)!important}
${t} #send svg,${t} .send-button svg{width:16px!important;height:16px!important}
${t} #cancelSend{height:42px!important}

/* Script editors + AI-generated tests: higher minimum contrast on the dark Orbit palette.
   The textarea remains transparent by design; the highlighted mirror underneath is what the
   user sees, so all token classes need an explicit readable foreground. */
${t} .editor .hl,${t} #aewTestDock .aew-generated-highlight,${t} #aewProModal .aew-generated-highlight{color:#dce6f5!important;text-shadow:none!important;opacity:1!important}
${t} .editor .hl *,${t} #aewTestDock .aew-generated-highlight *,${t} #aewProModal .aew-generated-highlight *{text-shadow:none!important}

/* V95 \u2014 any highlight-overlay editor (.editor > .hl + textarea: script editors, Mock body \u2026) keeps the
   textarea see-through: no own text, no own background. The generic field rule :is(\u2026 #specialPane
   input:not(..) \u2026) is (1,3,2) and painted an opaque background over the Mock body highlight; the
   :not(#_) pair lifts this contract above it. Only applies when a .hl sibling exists, so plain
   textareas are untouched. Enforced by tests/check_v95_theme_contrast.py. */
${t} .editor>.hl~textarea.raw:not(#_):not(#__){color:transparent!important;-webkit-text-fill-color:transparent!important;background:transparent!important;text-shadow:none!important}
${t} .editor>.hl~textarea.raw:not(#_):not(#__)::placeholder{-webkit-text-fill-color:var(--fg3,#8a93a3)!important}

/* V93c \u2014 Code laboratory picker: the wrapper is the single field; the inner button must not draw a
   second border or overflow the wrapper (the generic field min-height:36px clipped its edge).
   V95: .code-toolbar added \u2014 the generic :is(... #specialPane input:not(..)) field rule is (1,3,2),
   which out-ranked the previous (1,3,1) selector; caught by tests/check_v95_theme_contrast.py. */
${t} #codePane .code-toolbar .code-language .cselect,${t} #codePane .code-toolbar .code-language .cselect-btn,${t} #codePane .code-toolbar .code-language .cselect-btn:hover,${t} #codePane .code-toolbar .code-language .cselect-btn:focus,${t} #codePane .code-toolbar .code-language .cselect.open>.cselect-btn{height:100%!important;min-height:0!important;margin:0!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;outline:none!important}
${t} .editor .hl .s-identifier,${t} .editor .hl .s-property{color:var(--syn-ident,#dce6f5)!important;opacity:1!important}
${t} .editor .hl .s-keyword,${t} #aewTestDock .tk-kw,${t} #aewTestDock .code-keyword{color:var(--syn-kw,#84b9ff)!important}
${t} .editor .hl .s-function,${t} .editor .hl .s-property,${t} #aewTestDock .tk-pm,${t} #aewTestDock .tk-fn{color:var(--syn-fn,#c7d9f2)!important}
${t} .editor .hl .s-string,${t} #aewTestDock .tk-str,${t} #aewTestDock .code-string{color:var(--syn-str,#ffad68)!important}
${t} .editor .hl .s-number,${t} #aewTestDock .tk-num,${t} #aewTestDock .tk-lit,${t} #aewTestDock .code-number{color:var(--syn-num,#ffc078)!important}
${t} .editor .hl .s-comment,${t} #aewTestDock .tk-comment,${t} #aewTestDock .code-comment{color:var(--syn-comment,#8595ad)!important}
${t} .editor .hl .s-operator{color:var(--syn-op,#9cc7ff)!important}
${t} #aewTestDock .aew-generated-highlight code{color:inherit!important}

/* V54 editor readability root-cause fix.
   The generic Orbit input selector above uses :is(...) with ID alternatives such as #envButton.
   Per CSS specificity rules, that gives the whole :is() selector ID-level specificity, so its
   semi-opaque field background could win over the transparent textarea rules used by the
   syntax-overlay editors. The textarea then sat *above* the highlighted mirror as a dark veil,
   making Pre-request, Post-response and AI Tests appear heavily dimmed even though token
   colours themselves were correct. Keep the native textarea transparent and sharp here with
   selectors that intentionally outrank that generic field rule; do not add filters/opacity. */
/* V55: the script editor markup does not carry .req-script-editor in the current runtime.
   Bind the fix to the real editor IDs so the transparent textarea can never cover the syntax
   mirror. ID-level selectors also safely outrank Orbit's generic :is(... #envButton ...) rule. */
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
   translucent surfaces. Interactive micro-effects and the animated sky remain available. */
${t}:not(.o-boot) .request-workspace,${t}:not(.o-boot) .topbar,${t}:not(.o-boot) .left-rail,${t}:not(.o-boot) .side-body,${t}:not(.o-boot) .right-rail,${t}:not(.o-boot) .footbar,${t}:not(.o-boot) .pane-res{animation:none!important}
/* V113: \u2026but the one-shot entrance (o-boot, 1.3 s) is not a continuous repaint \u2014 it was switched off with them */
${t}.o-boot .request-workspace,${t}.o-boot .topbar,${t}.o-boot .left-rail,${t}.o-boot .side-body,${t}.o-boot .right-rail,${t}.o-boot .footbar{animation-name:oMaterialize!important;animation-iteration-count:1!important}
/* V113: the top bar fits 1366 px and narrower \u2014 the account button was pushed past the right edge */
@media (max-width:1500px){${t} .topbar .command-hint{min-width:0;max-width:200px;overflow:hidden}${t} .topbar .studio-identity{min-width:0;flex:0 1 auto;overflow:hidden}${t} .topbar .envbar{min-width:0;flex:0 1 auto}${t} .topbar .logo{min-width:0;flex:0 1 auto}}
${t} .request-workspace{-webkit-backdrop-filter:blur(8px) saturate(118%);backdrop-filter:blur(8px) saturate(118%)}
${t} .orbit-crumbs,${t} .urlbar,${t} .resolved,${t} .pane-req{-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
${t} .pane-res{contain:layout paint style}
${t} .o-ripple{will-change:transform,opacity}

/* ===================== V60 \u2014 sky performance =====================
   The galaxy stays exactly as it is. What made the app heavy was 13 live backdrop-filter surfaces
   (several nested: sidebar\u2192rail/panel, window frame\u2192tab row/crumbs/URL bar/request/response) sitting on
   top of an always-moving sky. Every sky frame (drift, twinkle, parallax, 15 fps canvas) and every drag
   frame forced the browser to re-blur all of them. */
${t} .topbar,${t} #leftSidebar,${t} .left-rail,${t} .side-body,${t} .right-rail,${t} .right-sidebar,${t} .footbar,
${t} .request-workspace,${t} .tabstrip-row,${t} .orbit-crumbs,${t} .urlbar,${t} .resolved,${t} .pane-req,${t} .pane-res,
${t} #specialPane,${t} .rtab,${t} .aew-dock,${t} #aewTestDock{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
/* the only translucent surface where the blur was visible: denser tint instead of live blur */
${t} .request-workspace{--o-frame-tint:rgba(9,14,26,.76)}
/* modal scrim blurs only while it is actually shown */
${t} .overlay:not(.show){-webkit-backdrop-filter:none!important;backdrop-filter:none!important}

/* sky: its own isolated, composited world \u2014 never part of page layout or paint invalidation */
${t} #orbitSky{contain:strict;isolation:isolate;transform:translateZ(0)}
${t} #orbitSky .os-net{mix-blend-mode:normal!important}
${t} #orbitSky .os-par{backface-visibility:hidden}

/* while the user drags / scrolls / resizes, or a dialog is open, the sky holds still
   (the last frame stays on screen \u2014 nothing disappears, it just stops moving for a moment) */
/* explicit layer classes: a universal subject (#orbitSky *) made every toggle of o-busy / o-modal on <html>
   re-style the whole document (~170 ms with a large response open) */
${t}.o-busy #orbitSky :is(.os-galaxy,.os-stars,.os-par,.os-par-1,.os-par-2,.os-net,.os-fintech,.os-fin-grid,.os-fin-radar,.os-data-ring,.os-planets,.os-solar,.os-solar-ring),${t}.o-modal #orbitSky :is(.os-galaxy,.os-stars,.os-par,.os-par-1,.os-par-2,.os-net,.os-fintech,.os-fin-grid,.os-fin-radar,.os-data-ring,.os-planets,.os-solar,.os-solar-ring){animation-play-state:paused!important;transition:none!important}
${t}.o-busy .request-workspace::after,${t}.o-busy .pane-res::before,${t}.o-busy .topbar::before{animation-play-state:paused!important}
/* always-on paint animations (not compositor-driven) are stepped: same look, 4\u20136\xD7 fewer repaints */
${t} .urlwrap:focus-within,${t} .cmdk-input:focus,${t} .cmdk input:focus{animation-timing-function:steps(54)!important}
${t} #aewAiDebug,${t} #aewAiTests{animation-timing-function:steps(60)!important}
${t} #resStat .pill,${t} #resStat .pill.o-pulse{animation-timing-function:ease-out,steps(40)!important}
${t} #resStat .pill:not(.o-pulse){animation-timing-function:steps(40)!important}
${t}.o-busy #aewAiDebug,${t}.o-busy #aewAiTests,${t}.o-busy #resStat .pill,${t}.o-busy .urlwrap{animation-play-state:paused!important}

/* ===================== V62 \u2014 request tabs + compact URL bar =====================
   Tabs: every tab has exactly the same shape (12px top corners, flat bottom) and one fill clipped
   to that shape. The extra 14px "concave feet" pseudo-elements are gone: with 4px between tabs they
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
  background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,0) 18px),var(--o-card-top)!important;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 2px 0 -1px rgba(255,150,70,.35)!important}
${t} .tabstrip>.rtab::before,${t} .tabstrip>.rtab::after,${t} .tabstrip>.rtab.active::before,${t} .tabstrip>.rtab.active::after{content:none!important;display:none!important}
${t} .tabstrip>.rtab .dirty{width:8px!important;height:8px!important;flex:none}
${t} .tabstrip>.rtab .close{width:22px!important;height:22px!important;min-width:22px!important;min-height:22px!important}
${t} .newtab,${t} .tab-overflow-btn{width:34px!important;height:34px!important;margin-bottom:3px!important}
${t} .tabstrip-row{height:46px!important;min-height:46px!important}

/* card top edge with a gap under the active tab (JS measures --o-tab-l / --o-tab-w) */
${t} .request-workspace>.orbit-crumbs{box-shadow:none!important}
${t} .orbit-crumbs,${t} .request-workspace>#specialPane{border-top-color:transparent!important}
${t} .request-workspace>#specialPane{position:relative}
/* V64: tabs always start at the card's left edge, so the card's top-left corner is always square \u2014
   a rounded corner under an *inactive* first tab left a curved notch of sky between the two */
${t} .request-workspace>.orbit-crumbs,${t} .request-workspace>#specialPane,
${t} .request-workspace>.orbit-crumbs::before,${t} .request-workspace>.orbit-crumbs::after,${t} .request-workspace>#specialPane::after{border-top-left-radius:0!important}
/* gradients start at the border edge: with the default padding-box origin the transparent top border
   showed the repeated *bottom* of the gradient \u2014 a dark 1px seam right under the active tab */
${t} .request-workspace>#specialPane,${t} .request-workspace>.orbit-crumbs{background-origin:border-box!important;background-repeat:no-repeat!important}
/* tabs: fill stops inside the (semi-transparent) border, so the rounded border and the fill are the same shape */
${t} .tabstrip>.rtab.rtab,${t} .tabstrip>.rtab.active{background-clip:padding-box!important;background-origin:padding-box!important}
${t} .request-workspace>.orbit-crumbs::after,${t} .request-workspace>#specialPane::after{content:"";position:absolute;left:0;right:0;top:0;height:1px;pointer-events:none;z-index:3;
  border-radius:var(--o-radius) var(--o-radius) 0 0;
  background:linear-gradient(90deg,rgba(148,163,184,.24) 0 var(--o-tab-l,0px),transparent var(--o-tab-l,0px) calc(var(--o-tab-l,0px) + var(--o-tab-w,0px)),rgba(148,163,184,.24) calc(var(--o-tab-l,0px) + var(--o-tab-w,0px)))}

/* compact URL bar: method box + URL field + Send share one 40px height */
${t} .urlbar{padding:10px 16px 8px!important;gap:8px!important}
${t} .urlwrap{height:40px!important;border-radius:10px!important}
${t} #methodPicker{margin:-1px 0 -1px -1px!important}
${t} #methodButton{min-height:40px!important;height:40px!important;min-width:118px!important;padding:0 12px 0 14px!important;font-size:14px!important;letter-spacing:.03em!important;border-radius:10px!important}
${t} .urlwrap .url,${t} .urlwrap .url-hl{font-size:14px!important;font-weight:500!important}
${t} .url-edit{margin-left:4px!important}
${t} #send,${t} .send-button{height:40px!important}
${t} .urlbar .btn:not(#send):not(.primary),${t} .urlbar .iconbtn{height:36px!important}
${t} .orbit-crumbs{padding:12px 18px 4px!important;gap:12px!important}
${t} .orbit-crumbs .oc-ico{width:30px!important;height:30px!important}
${t} .orbit-crumbs .oc-path{font-size:13.5px!important}
${t} .orbit-crumbs .oc-path b{font-size:15px!important}
${t} #reqTabs .subtab,${t} #resTabs .subtab{height:42px!important;font-size:14px!important}
@media (max-width:1200px){${t} #methodButton{min-width:96px!important}${t} .tabstrip>.rtab{min-width:104px!important}}

/* ===================== V63 \u2014 left sidebar drag tracks the cursor =====================
   A min-width of 330/280/240 px (to make room for the wider labelled rail) froze the sidebar while the
   runtime kept shrinking it underneath; on release below 58 px it collapsed \u2014 the "jump to 0".
   Now the visible width is a continuous function of the runtime width (JS: --o-sbw-vis), so the panel
   follows the cursor all the way down to the rail and collapsing is seamless. */
${t} #leftSidebar:not(.collapsed){width:var(--o-sbw-vis,auto)!important;max-width:none!important}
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
.o-spot,.o-spot-rim{display:none}
${t} .topbar,${t} .left-rail,${t} .side-body,${t} .right-rail,${t} .footbar{isolation:isolate}
${t} .topbar,${t} .left-rail,${t} .right-rail,${t} .footbar{position:relative}
${t} .o-spot,${t} .o-spot-rim{display:block;position:absolute;pointer-events:none;border-radius:inherit;overflow:hidden;z-index:-1;contain:strict}
${t} .o-spot{inset:0}
${t} .o-spot-rim{inset:-1px;padding:1px;
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
${t} .o-spot-glow{position:absolute;left:0;top:0;border-radius:50%;opacity:0;transition:opacity .25s;will-change:transform,opacity;pointer-events:none}
${t} .o-spot>.o-spot-glow{width:440px;height:440px;margin:-220px 0 0 -220px;background:radial-gradient(circle closest-side,rgba(255,170,100,.075),transparent)}
${t} .o-spot-rim>.o-spot-glow{width:290px;height:290px;margin:-145px 0 0 -145px;background:radial-gradient(circle closest-side,rgba(255,200,150,.95),rgba(192,132,252,.5) 50%,transparent)}
${t} .o-spot-on>.o-spot>.o-spot-glow,${t} .o-spot-on>.o-spot-rim>.o-spot-glow{opacity:1}
${t}.o-busy .o-spot-glow,${t}.o-lite .o-spot-glow{opacity:0!important}

/* ===================== V71 \u2014 default split =====================
   The response can again be dragged all the way down (no forced minimum). Instead, the *default* split \u2014
   used until you drag the splitter yourself (no inline height yet) \u2014 accounts for the breadcrumb, URL row
   and tab strip this theme adds above the request pane, so a laptop-height window still shows the body. */
${t} .request-workspace > .pane-req:not([style*="height"]){height:34%!important}
@media (max-height:800px){${t} .request-workspace > .pane-req:not([style*="height"]){height:28%!important}}
`;function K(){if(s("#aew-theme-orbit"))return;const r=document.createElement("style");r.id="aew-theme-orbit",r.textContent=ut,document.head.appendChild(r)}let k=!1,A=0,T=null;function C(r){k!==r&&(k=r,document.documentElement.classList.toggle("o-busy",r),v())}function L(r){C(!0),clearTimeout(A),A=setTimeout(()=>C(!1),r)}function ht(r){r.button===0&&(T={x:r.clientX,y:r.clientY})}function xt(r){!T||!(r.buttons&1)||!k&&Math.abs(r.clientX-T.x)+Math.abs(r.clientY-T.y)>3&&(clearTimeout(A),C(!0))}function J(){T=null,k?L(140):q()}addEventListener("aew:ec-toggle",()=>Q());function Q(){const r=document.getElementById("overlay"),a=!!(r?r.classList.contains("show"):document.querySelector(".overlay.show"))||document.documentElement.classList.contains("aew-ec-open");document.documentElement.classList.contains("o-modal")!==a&&(document.documentElement.classList.toggle("o-modal",a),v())}const Z=()=>k||document.documentElement.classList.contains("o-modal");function wt(){let r=s("#orbitSky");r&&s(".os-net",r)||(r&&r.remove(),r=document.createElement("div"),r.id="orbitSky",r.setAttribute("aria-hidden","true"),r.innerHTML='<div class="os-par os-par-1"><div class="os-galaxy"></div></div><div class="os-par os-par-2"><div class="os-stars"></div><div class="os-stars os-b"></div></div><div class="os-fintech"><i class="os-fin-grid"></i><i class="os-fin-radar"></i><i class="os-data-ring dr1"><i class="os-data-node n1"></i><i class="os-data-node n2"></i><i class="os-data-node n3"></i></i><i class="os-data-ring dr2"><i class="os-data-node n4"></i><i class="os-data-node n5"></i><i class="os-data-node n6"></i></i></div><div class="os-planets"><i class="os-planet p1"></i><i class="os-planet p2"></i><i class="os-planet p3"></i><i class="os-planet p4"></i><i class="os-planet p5"></i><i class="os-planet p6"></i><i class="os-planet p7"></i><i class="os-finance-orbit"></i><div class="os-solar"><i class="os-sun"></i><i class="os-solar-ring r1"><i class="os-orbiter"></i></i><i class="os-solar-ring r2"><i class="os-orbiter"></i></i><i class="os-solar-ring r3"><i class="os-orbiter"></i></i><i class="os-solar-ring r4"><i class="os-orbiter"></i></i><i class="os-solar-ring r5"><i class="os-orbiter"></i></i><i class="os-solar-ring r6"><i class="os-orbiter"></i></i></div></div><canvas class="os-net"></canvas>',document.body.prepend(r),vt(s(".os-net",r)),St(r))}const D=()=>window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;let d=null;const $t="/theme-orbit-sky-worker.js?v=v78";function kt(){return!!d&&f()&&!document.hidden&&!d.paused&&!Z()}function v(){if(!d)return;const r=kt();r!==d.running&&(d.running=r,d.worker?d.worker.postMessage({type:"run",on:r}):r?d.kick():Object.assign(d.stats,{fps:0,mode:"paused"}),q())}function vt(r){if(!r||D())return;const a=()=>({w:innerWidth,h:innerHeight});d={canvas:r,running:!1,paused:!1,mx:-9999,my:-9999,stats:{fps:0,w:0,h:0,mode:"init"},worker:null,mouseQueued:!1},window.__AEW_ORBIT_SKY__=d.stats,addEventListener("resize",()=>{L(400);const{w:g,h:S}=a();d.worker?d.worker.postMessage({type:"resize",w:g,h:S}):d.resize&&d.resize()}),document.addEventListener("visibilitychange",v);try{if(typeof r.transferControlToOffscreen=="function"&&typeof Worker=="function"){const{w:g,h:S}=a();r.width=g,r.height=S;const b=r.transferControlToOffscreen(),u=new Worker($t);u.onmessage=P=>{P.data&&P.data.type==="stat"&&Object.assign(d.stats,P.data,{renderer:"worker"})},u.onerror=()=>{d.stats.renderer="worker-error"},u.postMessage({type:"init",canvas:b,w:g,h:S},[b]),d.worker=u,d.stats.renderer="worker",v();return}}catch(g){console.warn("[AEW orbit] sky worker unavailable, drawing on the main thread",g)}const o=r.getContext("2d");if(!o)return;d.stats.renderer="main";const i=[];let e=0,n=0,p=0,l=0,m=0,h=0;const y=28/1e3,O=22500;d.resize=()=>{e=innerWidth,n=innerHeight,r.width=e,r.height=n;const g=Math.min(70,Math.round(e*n/26e3));for(;i.length<g;)i.push({x:Math.random()*e,y:Math.random()*n,vx:(Math.random()-.5)*.18*y,vy:(Math.random()-.5)*.18*y,r:Math.random()*1.2+.5,warm:Math.random()<.3});i.length=g},d.resize();const bt=g=>{if(!d.running){h=0;return}if(h=requestAnimationFrame(bt),g-p<32)return;const S=Math.min(64,g-p);p=g,o.clearRect(0,0,e,n),o.lineWidth=.7;for(const b of i)b.x+=b.vx*S,b.y+=b.vy*S,b.x<-20?b.x=e+20:b.x>e+20&&(b.x=-20),b.y<-20?b.y=n+20:b.y>n+20&&(b.y=-20);for(let b=0;b<i.length;b++){const u=i[b];for(let P=b+1;P<i.length;P++){const z=i[P],ct=u.x-z.x,mt=u.y-z.y,gt=ct*ct+mt*mt;if(gt<O){const ft=(1-gt/O)*.22;o.strokeStyle=u.warm||z.warm?"rgba(255,170,110,"+ft+")":"rgba(150,200,255,"+ft+")",o.beginPath(),o.moveTo(u.x,u.y),o.lineTo(z.x,z.y),o.stroke()}}o.fillStyle=u.warm?"rgba(255,200,150,.88)":"rgba(200,225,255,.84)",o.beginPath(),o.arc(u.x,u.y,u.r,0,Math.PI*2),o.fill()}l++,g-m>1e3&&(Object.assign(d.stats,{fps:Math.round(l*1e3/(g-m)),w:e,h:n,mode:30}),l=0,m=g)};d.kick=()=>{h||(p=performance.now(),m=p,l=0,h=requestAnimationFrame(bt))},v()}let c=null;function V(){return f()&&!document.hidden&&!Z()&&!D()}function B(){c&&(c.running=!1,c.last=0,c.raf&&(cancelAnimationFrame(c.raf),c.raf=0))}function W(r){if(!c||!c.running)return;if(!V()){B();return}const a=c,o=a.refs;if(a.last&&r-a.last<13){a.raf=requestAnimationFrame(W);return}const i=Math.min(.05,Math.max(.001,(r-(a.last||r))/1e3));a.last=r,a.t+=i,a.s1x+=i*22,a.s1y+=i*13,a.s2x+=i*14,a.s2y+=i*8.2,a.orbitA+=i*11.5,a.gridA+=i*6.5,a.radarA+=i*22,a.dataA1+=i*17,a.dataA2-=i*24,a.solarA[0]+=i*68,a.solarA[1]-=i*44,a.solarA[2]+=i*31,a.solarA[3]-=i*22,a.solarA[4]+=i*16,a.solarA[5]-=i*12;const e=a.t;if(o.galaxy){const n=Math.sin(e*.19)*34+Math.sin(e*.047)*18+Math.cos(e*.013)*10,p=Math.cos(e*.17)*26+Math.sin(e*.061)*14+Math.cos(e*.017)*8,l=Math.sin(e*.08)*2+Math.sin(e*.021)*.9,m=1.13+Math.sin(e*.11)*.02+Math.sin(e*.029)*.012;o.galaxy.style.transform=`translate3d(${n}px,${p}px,0) rotate(${l}deg) scale(${m})`}if(o.par1&&(o.par1.style.transform=`translate3d(${Math.sin(e*.13)*14}px,${Math.cos(e*.09)*10}px,0)`),o.par2&&(o.par2.style.transform=`translate3d(${Math.cos(e*.11)*16}px,${Math.sin(e*.07)*12}px,0)`),o.starsA&&(o.starsA.style.transform=`translate3d(${-(a.s1x%1024)}px,${-(a.s1y%1024)}px,0)`,o.starsA.style.opacity=(.72+(Math.sin(e*1.7)+1)*.14).toFixed(3)),o.starsB&&(o.starsB.style.transform=`translate3d(${-(a.s2x%720)}px,${-(a.s2y%720)}px,0)`,o.starsB.style.opacity=(.74+(Math.cos(e*2.3)+1)*.1).toFixed(3)),o.grid&&(o.grid.style.transform=`perspective(1200px) rotateX(73deg) translateY(12%) rotate(${a.gridA}deg)`),o.radar&&(o.radar.style.transform=`translate3d(${Math.sin(e*.33)*8}px,${Math.cos(e*.27)*7}px,0) rotate(${a.radarA}deg)`),o.rings[0]&&(o.rings[0].style.transform=`rotate(${a.dataA1}deg)`),o.rings[1]&&(o.rings[1].style.transform=`rotate(${a.dataA2}deg)`),o.financeOrbit&&(o.financeOrbit.style.transform=`translate(-50%,-50%) rotate(${a.orbitA}deg)`),o.planetField){const n=Math.sin(e*.05)*22+Math.sin(e*.017)*12,p=Math.cos(e*.06)*16+Math.cos(e*.023)*9;o.planetField.style.transform=`translate3d(${n}px,${p}px,0) rotate(${Math.sin(e*.09)*1.8+Math.sin(e*.019)*.7}deg)`}o.solar&&(o.solar.style.transform=`translate3d(${Math.sin(e*.21)*8}px,${Math.cos(e*.17)*7}px,0) scale(${1+Math.sin(e*.24)*.014})`),o.sun&&(o.sun.style.transform=`translate(-50%,-50%) scale(${1.03+Math.sin(e*2.6)*.08})`);for(let n=0;n<o.solarRings.length;n++){const p=o.solarRings[n];p&&(p.style.transform=`translate(-50%,-50%) rotate(${a.solarA[n]||0}deg)`)}for(let n=0;n<o.planets.length;n++){const p=o.planets[n];if(!p)continue;const l=a.phases[n]||0,m=Math.sin(e*(.8+n*.17)+l)*(6+n*1.6),h=Math.cos(e*(.95+n*.13)+l*1.7)*(7+n*1.25),y=1+Math.sin(e*(1.15+n*.09)+l)*.018;p.style.transform=`translate3d(${m}px,${h}px,0) scale(${y})`}for(let n=0;n<o.nodes.length;n++){const p=o.nodes[n];if(!p)continue;const l=a.nodePhases[n]||0,m=.92+(Math.sin(e*(1.8+n*.21)+l)+1)*.18;p.style.transform=`scale(${m})`,p.style.opacity=(.66+(Math.cos(e*(1.4+n*.17)+l)+1)*.15).toFixed(3)}a.raf=requestAnimationFrame(W)}function yt(){!c||c.running||!V()||(c.running=!0,c.last=0,c.raf=requestAnimationFrame(W))}function q(){c&&(V()?yt():B())}function St(r){if(r){if(c&&c.sky===r){q();return}B(),c={sky:r,running:!1,raf:0,last:0,t:Math.random()*40,gx:0,gy:0,s1x:0,s1y:0,s2x:0,s2y:0,orbitA:-8,gridA:0,radarA:0,dataA1:0,dataA2:0,solarA:[0,70,120,190,250,310],phases:Array.from({length:12},()=>Math.random()*Math.PI*2),nodePhases:Array.from({length:12},()=>Math.random()*Math.PI*2),refs:{galaxy:s(".os-galaxy",r),par1:s(".os-par-1",r),par2:s(".os-par-2",r),starsA:s(".os-stars:not(.os-b)",r),starsB:s(".os-stars.os-b",r),grid:s(".os-fin-grid",r),radar:s(".os-fin-radar",r),rings:$(".os-data-ring",r),nodes:$(".os-data-node",r),planetField:s(".os-planets",r),planets:$(".os-planet",r),financeOrbit:s(".os-finance-orbit",r),solar:s(".os-solar",r),sun:s(".os-sun",r),solarRings:$(".os-solar-ring",r)}},q()}}const Pt=".btn,button.mini,.rtab,.subtab,.left-rail>button,.right-rail button,#send,.iconbtn,.viewsel button,.newtab";function qt(r){if(!f()||r.button!==0||D())return;const a=r.target.closest&&r.target.closest(Pt);if(!a)return;const o=document.createElement("span");o.className="o-ripple";const i=Math.max(60,Math.min(160,Math.max(a.offsetWidth,a.offsetHeight)*1.4));o.style.width=o.style.height=i+"px",o.style.left=r.clientX+"px",o.style.top=r.clientY+"px",document.body.appendChild(o),setTimeout(()=>o.remove(),600)}let Y=0;function Tt(){try{return localStorage.getItem("aew:orbit-fx")||"auto"}catch{return"auto"}}function N(r){const a=r==="lite";document.documentElement.classList.toggle("o-lite",a),d&&(d.paused=a,v())}function tt(){const r=++Y,a=Tt();if(a!=="auto"){N(a);return}N("full");let o=0;const i=performance.now(),e=()=>{if(r!==Y||!f())return;o++;const n=performance.now()-i;if(n<2500){requestAnimationFrame(e);return}const p=o*1e3/n;document.documentElement.dataset.orbitFps=String(Math.round(p)),N(p<30?"lite":"full")};setTimeout(()=>requestAnimationFrame(e),1400)}window.AEWOrbitFX=r=>{try{r==="auto"?localStorage.removeItem("aew:orbit-fx"):localStorage.setItem("aew:orbit-fx",r)}catch{}return tt(),document.documentElement.classList.contains("o-lite")?"lite":"full"};let M=!1;function Mt(){const r=f();if(r&&!M&&!D()){const a=document.documentElement;a.classList.add("o-boot"),setTimeout(()=>a.classList.remove("o-boot"),1300)}r&&!M&&tt(),!r&&M&&(Y++,document.documentElement.classList.remove("o-lite")),r!==M&&setTimeout(v,0),M=r}function Et(){for(const r of $(".left-rail > button")){const o=(r.getAttribute("title")||r.dataset.aewTip||r.getAttribute("aria-label")||"").replace(/^Workspace settings$/,"Settings");o&&r.dataset.orbitLabel!==o&&(r.dataset.orbitLabel=o)}}function zt(){const r=s("#leftSidebar");if(!r||s(".orbit-tagline",r))return;const a=document.createElement("div");a.className="orbit-tagline",a.setAttribute("aria-hidden","true"),a.innerHTML="Build<br>Test<br>Ship<b>Faster.</b>",r.appendChild(a)}function rt(r,a,o){for(const i of r||[]){if(i.id===a)return o.concat([i]);if(i.items){const e=rt(i.items,a,o.concat([i]));if(e)return e}}return null}const At='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 16l8-8"/><path d="M8 8h3M13 16h3"/></svg>';let j="";function at(){const r=s(".request-workspace"),a=r&&s(":scope > .urlbar",r);let o=r&&s(":scope > .orbit-crumbs",r);const i=window.__AEW;let e=null;try{e=i&&i.T()}catch{}if(!f()||!a||!e||e.kind||a.classList.contains("special-hidden")){o&&o.remove(),j="";return}let n=[];if(e.savedId&&i.state)for(const h of i.state.collections||[]){const y=rt(h.items,e.savedId,[h]);if(y){n=y.map(O=>O.name||"Untitled");break}}n.length||(n=["Unsaved",e.req&&e.req.name||"Untitled request"]);const p=String(e.req&&(e.req.description||e.req.desc||e.req.docs)||"").split(`
`)[0].trim()||(e.savedId?"":"Save this request to add it to a collection."),l=n.join("")+"|"+p;if(o||(o=document.createElement("div"),o.className="orbit-crumbs",a.before(o),j=""),l===j)return;j=l;const m=n.slice(0,-1).map(I).join("<i>/</i>");o.innerHTML='<span class="oc-ico" aria-hidden="true">'+At+'</span><div style="min-width:0"><div class="oc-path">'+(m?m+"<i>/</i>":"")+"<b>"+I(n[n.length-1])+"</b></div>"+(p?'<div class="oc-desc">'+I(p)+"</div>":"")+"</div>"}function Ct(){const r=s("#footbar");if(!r)return;const a=r.getBoundingClientRect().height>140;r.classList.contains("aew-orbit-tall")!==a&&r.classList.toggle("aew-orbit-tall",a)}const ot=".topbar,.left-rail,.side-body,.right-rail,.footbar";let w=null,X=0,et=0,it=0;function nt(){for(const r of $(ot)){if(r.querySelector(":scope > .o-spot"))continue;const a=document.createElement("span");a.className="o-spot",a.setAttribute("aria-hidden","true"),a.innerHTML='<i class="o-spot-glow"></i>';const o=document.createElement("span");o.className="o-spot-rim",o.setAttribute("aria-hidden","true"),o.innerHTML='<i class="o-spot-glow"></i>',r.append(a,o)}}function Lt(){if(X=0,!w)return;const r=w.getBoundingClientRect(),a="translate3d("+Math.round(et-r.left)+"px,"+Math.round(it-r.top)+"px,0)";for(const o of w.querySelectorAll(":scope > .o-spot > .o-spot-glow, :scope > .o-spot-rim > .o-spot-glow"))o.style.transform!==a&&(o.style.transform=a)}function st(){w&&(w.classList.remove("o-spot-on"),w=null)}function Dt(r){if(!f()||r.pointerType==="touch"||k)return;const a=r.target.closest&&r.target.closest(ot);a!==w&&(st(),w=a,a&&(a.querySelector(":scope > .o-spot")||nt(),a.classList.add("o-spot-on"))),et=r.clientX,it=r.clientY,w&&!X&&(X=requestAnimationFrame(Lt))}function Bt(){st()}let H=null;function jt(){const r=s("#leftSidebar > .left-rail");return r?Math.round(r.getBoundingClientRect().width)+10:86}function G(){const r=s("#leftSidebar");if(!r)return;if(!f()){r.style.getPropertyValue("--o-sbw-vis")&&r.style.removeProperty("--o-sbw-vis");return}H||(H=new MutationObserver(G),H.observe(r,{attributes:!0,attributeFilter:["style","class"]}));let a=parseFloat(r.style.width);if(!(a>0)&&!r.classList.contains("collapsed"))try{a=Number(window.__AEW.state.ui.sidebarWidth)||270}catch{a=270}let o="";if(isFinite(a)&&a>0){const i=jt(),e=Math.max(0,i-50),n=58,p=58+2*e;let l;a<=n?l=i:a>=p?l=a+e:l=i+(a-n)*((p+e-i)/(p-n)),o=Math.round(l)+"px"}r.style.getPropertyValue("--o-sbw-vis")!==o&&(o?r.style.setProperty("--o-sbw-vis",o):r.style.removeProperty("--o-sbw-vis"))}function _(){const r=s(".request-workspace");if(!r)return;const a=s(".tabstrip > .rtab.active");let o=s(":scope > .orbit-crumbs",r);if(!o){const p=s(":scope > #specialPane",r);p&&getComputedStyle(p).display!=="none"&&(o=p)}let i="0px",e="0px";if(a&&o){const p=a.getBoundingClientRect(),l=o.getBoundingClientRect(),m=Math.max(0,p.left-l.left+1),h=Math.min(l.width,p.right-l.left-1);h>m&&Math.abs(p.bottom-l.top)<4&&(i=Math.round(m)+"px",e=Math.round(h-m)+"px")}r.style.getPropertyValue("--o-tab-l")!==i&&r.style.setProperty("--o-tab-l",i),r.style.getPropertyValue("--o-tab-w")!==e&&r.style.setProperty("--o-tab-w",e);const n=s(".tabstrip");n&&!n.dataset.oGap&&(n.dataset.oGap="1",n.addEventListener("scroll",()=>requestAnimationFrame(_),{passive:!0}),addEventListener("resize",()=>requestAnimationFrame(_))),window.ResizeObserver&&(x||(x=new ResizeObserver(()=>requestAnimationFrame(_))),a&&x.__t!==a&&(x.__t&&x.unobserve(x.__t),x.observe(a),x.__t=a),n&&x.__s!==n&&(x.observe(n),x.__s=n))}let x=null;function E(r,a,o){r&&r.classList.contains(a)!==o&&r.classList.toggle(a,o)}function _t(){const r=s(".request-workspace"),a=s(".pane-res"),o=!!(r&&r.getElementsByClassName("res-loading").length);E(r,"o-loading",o),E(a,"o-loading",o);let i=!1;if(r){for(const e of r.children)if(e.classList.contains("orbit-crumbs")){i=!0;break}}E(r,"o-has-crumbs",i),E(r,"o-first-active",!!s(".tabstrip > .rtab.active:first-child"));for(const e of document.getElementsByClassName("res-loading"))E(e,"o-nospin",!e.getElementsByClassName("spinner").length)}function pt(r){if(!r)return;let a=r.querySelector(":scope > .o-ink");const o=r.querySelector(":scope > .subtab.active");if(!f()||!o||!o.offsetWidth){a&&a.style.opacity!=="0"&&(a.style.opacity="0"),r.classList.contains("o-inked")&&r.classList.remove("o-inked");return}a||(a=document.createElement("span"),a.className="o-ink",a.setAttribute("aria-hidden","true"),r.appendChild(a));const i=o.offsetLeft+6,e=Math.max(12,o.offsetWidth-12);a.style.left!==i+"px"&&(a.style.left=i+"px"),a.style.width!==e+"px"&&(a.style.width=e+"px"),a.style.opacity!=="1"&&(a.style.opacity="1"),r.classList.contains("o-inked")||r.classList.add("o-inked")}function Ft(r){if(!f())return;const a=r.target.closest&&r.target.closest("#reqTabs .subtab,#resTabs .subtab,.foot-tabs [data-foot]");if(!a)return;const o=a.closest("#reqTabs")?s("#reqPanel"):a.closest("#resTabs")?s("#resPanel"):s("#footBody");o&&requestAnimationFrame(()=>{o.classList.remove("o-enter"),o.offsetWidth,o.classList.add("o-enter"),setTimeout(()=>o.classList.remove("o-enter"),320)})}let F="";function Rt(){const r=s("#resStat .pill");if(!r){F="";return}const a=r.textContent+"|"+((s("#resStat b")||{}).textContent||"");if(a===F)return;const o=!F;if(F=a,o&&!f())return;r.classList.remove("o-pulse"),r.offsetWidth,r.classList.add("o-pulse");const i=s("#resPanel");i&&!document.documentElement.classList.contains("o-lite")&&(i.classList.remove("o-arrive"),i.offsetWidth,i.classList.add("o-arrive"),setTimeout(()=>i.classList.remove("o-arrive"),800))}let U=!1;function dt(){U=!1;try{if(K(),Mt(),!f()){B(),G(),at(),$(".o-ink").forEach(r=>r.remove()),$(".o-inked").forEach(r=>r.classList.remove("o-inked"));return}wt(),Q(),Et(),zt(),at(),Ct(),pt(s("#reqTabs")),pt(s("#resTabs")),_(),G(),nt(),_t(),Rt(),q()}catch(r){console.warn("[AEW orbit theme]",r)}}function R(){U||(U=!0,requestAnimationFrame(dt))}function lt(){K(),dt(),window.AEWDom?window.AEWDom.observe(R,{scope:"body",attributeFilter:["class"]}):new MutationObserver(R).observe(document.body,{childList:!0,subtree:!0,attributes:!0,attributeFilter:["class"]}),new MutationObserver(R).observe(document.documentElement,{attributes:!0,attributeFilter:["data-theme"]}),addEventListener("resize",R),document.addEventListener("pointerdown",ht,{capture:!0,passive:!0}),document.addEventListener("pointermove",xt,{capture:!0,passive:!0}),document.addEventListener("pointerup",J,{capture:!0,passive:!0}),document.addEventListener("pointercancel",J,{capture:!0,passive:!0}),document.addEventListener("dragstart",()=>{f()&&(clearTimeout(A),C(!0))},!0),document.addEventListener("dragend",()=>L(300),!0),document.addEventListener("drop",()=>L(300),!0),document.addEventListener("pointermove",Dt,{passive:!0}),document.addEventListener("pointerdown",qt,!0),document.documentElement.addEventListener("pointerleave",Bt),document.addEventListener("click",Ft,!0),document.addEventListener("click",()=>{f()&&!k&&q()},!0)}document.readyState==="loading"?document.addEventListener("DOMContentLoaded",lt):lt()})();
