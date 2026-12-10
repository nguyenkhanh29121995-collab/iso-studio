/* V52 — "Orbit 3D" theme.
 *
 * Deep-space backdrop (tools/generate_orbit_background.py), floating glass
 * panels with a bevelled top highlight and an amber rim light, orange accent,
 * labelled navigation rail, breadcrumb header above the URL bar and a
 * console-style footer. Everything is scoped to html[data-theme="orbit"], so
 * the other themes are untouched; every existing feature keeps its own DOM and
 * handlers — this file only restyles it and adds purely decorative/read-only
 * elements (rail labels, breadcrumb, tagline).
 */
(function () {
  'use strict';
  if (window.__AEW_THEME_ORBIT__) return;
  window.__AEW_THEME_ORBIT__ = true;

  const T = 'html[data-theme="orbit"]';
  const $q = (s, r) => (r || document).querySelector(s);
  const $all = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const on = () => document.documentElement.getAttribute('data-theme') === 'orbit';

  /* Shared surfaces. --o-glass: floating panel · --o-card: card inside a panel ·
     --o-rim: 1px border drawn as a gradient (cool top-left → amber bottom-right). */
  const css = `
.orbit-tagline,.orbit-crumbs,#orbitSky{display:none}
${T}{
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
  --o-grain:url("/theme-orbit-grain.webp?v=69");   /* V68: pre-rendered noise tile — an SVG feTurbulence filter re-rasterised on repaints */
  --o-card-body:rgba(15,23,39,.90);
  --o-field:rgba(7,12,23,.78);
  --o-field-edge:rgba(148,163,184,.18);
}
/* ---------- backdrop ---------- */
${T} body{background:transparent!important}
${T} .studio-ambient{display:none!important}
${T} #orbitSky{display:block;position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;background:radial-gradient(120% 90% at 50% 40%,#120d0a 0%,#090d17 36%,#050812 70%,#02040a 100%)}
${T} #orbitSky .os-galaxy{position:absolute;inset:-18%;background:url("/theme-orbit-galaxy.webp") center/cover no-repeat;opacity:.98;filter:saturate(1.16) hue-rotate(-8deg);will-change:transform,opacity;
  animation:orbitDrift 30s ease-in-out infinite alternate,orbitGalaxyPulse 7s ease-in-out infinite alternate}
${T} #orbitSky .os-stars{position:absolute;inset:-14%;background:url("/theme-orbit-stars.webp") 0 0/1024px 1024px repeat;filter:brightness(1.4) contrast(1.16) sepia(.08);will-change:transform,opacity;
  animation:orbitTwinkle 1.7s ease-in-out infinite alternate,orbitParallax 42s linear infinite}
${T} #orbitSky .os-stars.os-b{background-size:720px 720px;background-position:333px 211px;opacity:.94;animation-duration:1.35s,58s;animation-delay:-.9s,-20s}
${T} #orbitSky .os-fintech{position:absolute;inset:0;overflow:hidden;opacity:.9}
${T} #orbitSky .os-fin-grid{position:absolute;inset:-8% -6% auto -6%;height:78%;border-radius:50%;border:1px solid rgba(92,156,255,.08);transform:perspective(1200px) rotateX(73deg) translateY(12%);box-shadow:0 0 80px rgba(68,138,255,.05);animation:orbitGridSweep 18s linear infinite}
${T} #orbitSky .os-fin-grid::before,${T} #orbitSky .os-fin-grid::after{content:"";position:absolute;inset:0;border-radius:inherit}
${T} #orbitSky .os-fin-grid::before{background:repeating-radial-gradient(circle at 50% 50%,rgba(255,181,93,.14) 0 1px,transparent 1px 42px)}
${T} #orbitSky .os-fin-grid::after{background:repeating-linear-gradient(90deg,rgba(255,187,104,.1) 0 1px,transparent 1px 72px),repeating-linear-gradient(0deg,rgba(96,160,255,.08) 0 1px,transparent 1px 48px);opacity:.48}
${T} #orbitSky .os-fin-radar{position:absolute;left:8%;top:10%;width:min(28vw,360px);height:min(28vw,360px);min-width:180px;min-height:180px;border-radius:50%;border:1px solid rgba(255,190,118,.14);box-shadow:0 0 40px rgba(255,156,74,.12),0 0 18px rgba(74,155,255,.08);animation:orbitRadarFloat 8s ease-in-out infinite alternate}
${T} #orbitSky .os-fin-radar::before{content:"";position:absolute;inset:12%;border-radius:50%;border:1px dashed rgba(255,196,126,.18)}
${T} #orbitSky .os-fin-radar::after{content:"";position:absolute;left:50%;top:50%;width:50%;height:2px;transform-origin:left center;background:linear-gradient(90deg,rgba(255,191,110,.98),rgba(104,185,255,.32),rgba(104,185,255,0));box-shadow:0 0 16px rgba(255,176,92,.42);animation:orbitRadarSweep 4.2s linear infinite}
${T} #orbitSky .os-data-ring{position:absolute;border-radius:50%;border:1px dashed rgba(255,183,100,.18);box-shadow:0 0 32px rgba(255,154,84,.08),0 0 18px rgba(49,121,236,.06)}
${T} #orbitSky .os-data-ring.dr1{left:11%;bottom:16%;width:min(20vw,260px);height:min(20vw,260px);min-width:140px;min-height:140px;animation:orbitDataSpin 10s linear infinite}
${T} #orbitSky .os-data-ring.dr2{left:28%;top:12%;width:min(13vw,170px);height:min(13vw,170px);min-width:110px;min-height:110px;animation:orbitDataSpin 7s linear infinite reverse}
${T} #orbitSky .os-data-node{position:absolute;width:10px;height:10px;border-radius:50%;background:radial-gradient(circle,#fff6e9 0,#ffc979 38%,#ff8b34 66%,#2f6ac5 100%);box-shadow:0 0 16px rgba(255,183,97,.72),0 0 10px rgba(115,191,255,.32);animation:orbitNodePulse 2.2s ease-in-out infinite alternate}
${T} #orbitSky .os-data-node.n1{left:8%;top:46%}
${T} #orbitSky .os-data-node.n2{right:12%;top:24%;animation-delay:-.7s}
${T} #orbitSky .os-data-node.n3{left:54%;bottom:-5px;animation-delay:-1.1s}
${T} #orbitSky .os-data-node.n4{left:-2px;top:46%;animation-delay:-.4s}
${T} #orbitSky .os-data-node.n5{right:20%;bottom:6%;animation-delay:-1.2s}
${T} #orbitSky .os-data-node.n6{left:40%;top:-3px;animation-delay:-.9s}
${T} #orbitSky .os-planets{position:absolute;inset:0;overflow:hidden;will-change:transform;animation:orbitPlanetField 22s linear infinite}
${T} #orbitSky .os-planet{position:absolute;border-radius:50%;box-shadow:inset -18px -20px 32px rgba(0,0,0,.52),inset 10px 9px 22px rgba(255,255,255,.12),0 0 34px rgba(64,154,255,.13);opacity:.94}
${T} #orbitSky .os-planet::after{display:none;content:"";position:absolute;left:-24%;right:-24%;top:46%;height:13%;border:1px solid rgba(181,211,255,.32);border-radius:50%;transform:rotate(-17deg);box-shadow:0 0 14px rgba(93,173,255,.16)}
${T} #orbitSky .os-planet.p1{width:94px;height:94px;left:4.5%;top:11%;background:radial-gradient(circle at 35% 33%,#eaf7ff 0 7%,#7ab4ff 20%,#2d6cad 36%,#245445 56%,#16324e 74%,#0d172a 100%);animation:orbitPlanetBob 4.8s ease-in-out infinite alternate}
${T} #orbitSky .os-planet.p2{width:60px;height:60px;right:7%;top:19%;background:radial-gradient(circle at 35% 30%,#fff0c7 0 10%,#dda66a 28%,#93573d 57%,#24140e 100%);animation:orbitPlanetBob 3.9s ease-in-out -2s infinite alternate}
${T} #orbitSky .os-planet.p3{width:44px;height:44px;right:20%;bottom:13%;background:radial-gradient(circle at 33% 30%,#e8fbff 0 12%,#7bd6f4 31%,#3484c6 56%,#122845 100%);animation:orbitPlanetBob 3.3s ease-in-out -3s infinite alternate}
${T} #orbitSky .os-planet.p4{width:70px;height:70px;left:16%;bottom:9%;background:radial-gradient(circle at 34% 28%,#ffd8c8 0 8%,#eb8b5f 28%,#a24a31 58%,#341712 100%);animation:orbitPlanetBob 4.1s ease-in-out -1.2s infinite alternate}
${T} #orbitSky .os-planet.p5{width:92px;height:92px;right:34%;top:7%;background:radial-gradient(circle at 34% 30%,#fff3d8 0 8%,#e1c295 22%,#ad8758 40%,#73563a 58%,#34261b 82%,#17110d 100%);animation:orbitPlanetBob 4.8s ease-in-out -2.8s infinite alternate}
${T} #orbitSky .os-planet.p5::after{display:block;left:-38%;right:-38%;top:41%;height:19%;border:2px solid rgba(238,219,174,.52);transform:rotate(-14deg);box-shadow:0 0 18px rgba(250,216,168,.18)}
${T} #orbitSky .os-planet.p6{width:56px;height:56px;left:36%;top:7%;background:radial-gradient(circle at 33% 30%,#d4ecff 0 8%,#78b7ff 24%,#396bcc 52%,#132349 100%);animation:orbitPlanetBob 3.5s ease-in-out -1.6s infinite alternate}
${T} #orbitSky .os-planet.p7{width:28px;height:28px;left:48%;bottom:8%;background:radial-gradient(circle at 35% 35%,#f1f4f9 0 10%,#cbd4df 38%,#687a91 70%,#18202c 100%);animation:orbitPlanetBob 2.9s ease-in-out -2.1s infinite alternate}
${T} #orbitSky .os-finance-orbit{position:absolute;left:50%;top:50%;width:min(78vw,1080px);height:min(52vw,720px);transform:translate(-50%,-50%) rotate(-8deg);border:1px solid rgba(255,196,123,.16);border-radius:50%;box-shadow:0 0 86px rgba(255,160,88,.08),0 0 40px rgba(55,120,220,.05);animation:orbitFinanceSpin 32s linear infinite}
${T} #orbitSky .os-finance-orbit::before,${T} #orbitSky .os-finance-orbit::after{content:"";position:absolute;border-radius:50%;background:#ffd39f;box-shadow:0 0 14px rgba(255,181,98,.85)}
${T} #orbitSky .os-finance-orbit::before{width:7px;height:7px;left:13%;top:17%}
${T} #orbitSky .os-finance-orbit::after{width:6px;height:6px;right:17%;bottom:19%;background:#9fc7ff;box-shadow:0 0 14px rgba(105,171,255,.78)}
${T} #orbitSky .os-solar{position:absolute;right:3.5%;top:4.5%;width:min(42vw,560px);height:min(42vw,560px);min-width:300px;min-height:300px;opacity:.98;will-change:transform;animation:orbitSolarDrift 10s ease-in-out infinite alternate}
${T} #orbitSky .os-sun{position:absolute;left:50%;top:50%;width:98px;height:98px;border-radius:50%;transform:translate(-50%,-50%);background:radial-gradient(circle at 35% 35%,#fffdf2 0 10%,#ffe7a5 22%,#ffc35f 44%,#ff8d2d 68%,#b03a0b 100%);box-shadow:0 0 42px rgba(255,202,105,.76),0 0 116px rgba(255,133,39,.48),0 0 176px rgba(255,200,114,.36);animation:orbitSunPulse 1.9s ease-in-out infinite alternate}
${T} #orbitSky .os-sun::before{content:"";position:absolute;inset:-26px;border-radius:50%;background:radial-gradient(circle,rgba(255,193,85,.3),rgba(255,165,67,.1) 48%,transparent 72%)}
${T} #orbitSky .os-solar-ring{position:absolute;left:50%;top:50%;border:1px solid rgba(255,210,145,.22);border-radius:50%;transform:translate(-50%,-50%)}
${T} #orbitSky .os-solar-ring.r1{width:144px;height:144px;animation:orbitSolarSpin 5.3s linear infinite}
${T} #orbitSky .os-solar-ring.r2{width:214px;height:214px;animation:orbitSolarSpin 8.2s linear infinite reverse}
${T} #orbitSky .os-solar-ring.r3{width:292px;height:292px;animation:orbitSolarSpin 12s linear infinite}
${T} #orbitSky .os-solar-ring.r4{width:382px;height:382px;animation:orbitSolarSpin 16s linear infinite reverse}
${T} #orbitSky .os-solar-ring.r5{width:470px;height:470px;animation:orbitSolarSpin 21s linear infinite}
${T} #orbitSky .os-solar-ring.r6{width:540px;height:540px;animation:orbitSolarSpin 26s linear infinite reverse}
${T} #orbitSky .os-orbiter{position:absolute;left:50%;top:50%;border-radius:50%;transform:translate(-50%,-50%);box-shadow:inset -10px -12px 16px rgba(0,0,0,.45),inset 7px 7px 12px rgba(255,255,255,.12),0 0 18px rgba(255,255,255,.16)}
${T} #orbitSky .os-solar-ring.r1 .os-orbiter{width:14px;height:14px;top:-1px;background:radial-gradient(circle at 35% 35%,#ffefd2 0 22%,#d8a86c 50%,#7f5231 78%,#261509 100%)}
${T} #orbitSky .os-solar-ring.r2 .os-orbiter{width:20px;height:20px;top:-2px;background:radial-gradient(circle at 35% 35%,#ffe5b4 0 20%,#d89b4a 42%,#7a4526 74%,#23150d 100%)}
${T} #orbitSky .os-solar-ring.r3 .os-orbiter{width:24px;height:24px;top:-4px;background:radial-gradient(circle at 35% 35%,#dff4ff 0 18%,#6ab2ff 38%,#2960a0 66%,#0d2144 100%)}
${T} #orbitSky .os-solar-ring.r3 .os-orbiter::after{content:"";position:absolute;width:8px;height:8px;border-radius:50%;right:-10px;top:7px;background:radial-gradient(circle,#f1f6ff 0,#95bfff 48%,#24466c 100%);box-shadow:0 0 8px rgba(188,214,255,.35)}
${T} #orbitSky .os-solar-ring.r4 .os-orbiter{width:18px;height:18px;top:-3px;background:radial-gradient(circle at 35% 35%,#ffd1bd 0 20%,#e07b56 42%,#863624 70%,#28110d 100%)}
${T} #orbitSky .os-solar-ring.r5 .os-orbiter{width:36px;height:36px;top:-6px;background:radial-gradient(circle at 35% 35%,#ffefca 0 14%,#d0ad7b 26%,#8f6a43 52%,#403122 76%,#15110d 100%)}
${T} #orbitSky .os-solar-ring.r5 .os-orbiter::after{content:"";position:absolute;left:-10px;right:-10px;top:14px;height:8px;border-radius:50%;border:1.5px solid rgba(232,214,173,.45);transform:rotate(-18deg);box-shadow:0 0 12px rgba(232,214,173,.18)}
${T} #orbitSky .os-solar-ring.r6 .os-orbiter{width:26px;height:26px;top:-4px;background:radial-gradient(circle at 35% 35%,#dff8ff 0 15%,#76b9ff 34%,#3d67c7 60%,#132246 100%)}
${T} #orbitSky .os-solar-ring.r6 .os-orbiter::before{content:"";position:absolute;inset:4px;border-radius:50%;border:1px dashed rgba(210,228,255,.22)}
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
${T} #orbitSky :is(.os-galaxy,.os-stars,.os-par,.os-par-1,.os-par-2,.os-fin-grid,.os-fin-radar,.os-data-ring,.os-planets,.os-finance-orbit,.os-solar,.os-solar-ring,.os-data-node,.os-sun,.os-planet){animation:none!important;transition:none!important}
${T} #orbitSky .os-stars{right:calc(-14% - 1024px);bottom:calc(-14% - 1024px)}
${T} #orbitSky .os-stars.os-b{right:calc(-14% - 720px);bottom:calc(-14% - 720px)}
${T} #orbitSky :is(.os-fin-grid,.os-fin-radar,.os-data-ring,.os-planets,.os-finance-orbit,.os-solar,.os-solar-ring,.os-sun,.os-planet){will-change:transform}
${T} #orbitSky .os-data-node{will-change:transform,opacity}
@media (prefers-reduced-motion:reduce){${T} #orbitSky .os-galaxy,${T} #orbitSky .os-stars,${T} #orbitSky .os-fintech,${T} #orbitSky .os-fin-grid,${T} #orbitSky .os-fin-radar,${T} #orbitSky .os-data-ring,${T} #orbitSky .os-planets,${T} #orbitSky .os-solar,${T} #orbitSky .os-solar-ring{animation:none!important}}
${T} #root{background:transparent!important;padding:12px 14px 12px 12px;gap:10px;position:relative;z-index:1}
${T} .body{background:transparent!important;gap:0;overflow:visible!important}
${T} .main{background:transparent!important}
${T} .request-workspace{background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0) 90px),rgba(9,14,26,.52) padding-box,var(--o-rim) border-box!important;
  border:1px solid transparent!important;border-radius:26px!important;padding:10px 12px 12px!important;box-shadow:var(--o-bevel),var(--o-lift)!important;
  -webkit-backdrop-filter:blur(14px) saturate(130%);backdrop-filter:blur(14px) saturate(130%)}
${T} .pane-res{box-shadow:var(--o-bevel),0 14px 36px rgba(0,0,0,.4)!important}

/* ---------- floating glass panels (with rim light) ---------- */
${T} .topbar,${T} .left-rail,${T} .side-body,${T} .right-rail,${T} .footbar,
${T} .orbit-card,${T} .pane-res{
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
${T} .topbar{height:62px!important;padding:0 14px 0 16px!important;gap:12px!important;z-index:60}
${T} .logo{gap:12px}
${T} .brand-mark{width:40px!important;height:40px!important;border-radius:0!important;clip-path:none!important;box-shadow:none!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23ffc27a'/%3E%3Cstop offset='.45' stop-color='%23ff7a1a'/%3E%3Cstop offset='1' stop-color='%23b93c0a'/%3E%3C/linearGradient%3E%3ClinearGradient id='s' x1='0' y1='0' x2='0' y2='1'%3E%3Cstop offset='0' stop-color='%23fff' stop-opacity='.5'/%3E%3Cstop offset='.5' stop-color='%23fff' stop-opacity='.06'/%3E%3Cstop offset='.51' stop-color='%23fff' stop-opacity='0'/%3E%3C/linearGradient%3E%3CradialGradient id='p' cx='.35' cy='.3' r='.8'%3E%3Cstop offset='0' stop-color='%23fff'/%3E%3Cstop offset='.55' stop-color='%23ffe6cf'/%3E%3Cstop offset='1' stop-color='%23ffb27a'/%3E%3C/radialGradient%3E%3CclipPath id='h'%3E%3Cpath d='M24 3.5 41.8 13.8v20.4L24 44.5 6.2 34.2V13.8z'/%3E%3C/clipPath%3E%3CclipPath id='f'%3E%3Crect x='0' y='24.5' width='48' height='24'/%3E%3C/clipPath%3E%3C/defs%3E%3Cpath d='M24 3.5 41.8 13.8v20.4L24 44.5 6.2 34.2V13.8z' fill='url(%23g)' stroke='%23ffd9b5' stroke-opacity='.6' stroke-width='1.2' stroke-linejoin='round'/%3E%3Crect x='0' y='0' width='48' height='24' fill='url(%23s)' clip-path='url(%23h)'/%3E%3Cg transform='rotate(-22 24 24.5)'%3E%3Cellipse cx='24' cy='24.5' rx='15.5' ry='4.6' fill='none' stroke='%23fff' stroke-opacity='.45' stroke-width='1.6'/%3E%3C/g%3E%3Ccircle cx='24' cy='24.5' r='7' fill='url(%23p)'/%3E%3Cpath d='M19.2 22.6c1.8-.7 4.6-.9 7.4-.3' stroke='%23ff9a4d' stroke-opacity='.55' stroke-width='1.1' fill='none' stroke-linecap='round'/%3E%3Cg transform='rotate(-22 24 24.5)' clip-path='url(%23f)'%3E%3Cellipse cx='24' cy='24.5' rx='15.5' ry='4.6' fill='none' stroke='%23fff' stroke-width='1.9'/%3E%3C/g%3E%3Cpath d='M35.5 11.5l.9 2 2 .9-2 .9-.9 2-.9-2-2-.9 2-.9z' fill='%23fff'/%3E%3C/svg%3E") center/contain no-repeat!important;filter:drop-shadow(0 6px 14px rgba(255,122,26,.45)) drop-shadow(0 0 1px rgba(255,210,170,.6));transition:transform .3s cubic-bezier(.2,.8,.2,1),filter .3s}
${T} .brand-mark>svg{display:none!important}
${T} .logo:hover .brand-mark{transform:rotate(-8deg) scale(1.05);filter:drop-shadow(0 8px 20px rgba(255,122,26,.65)) drop-shadow(0 0 1px rgba(255,210,170,.8))}
${T} .left-rail .rail-cap{-webkit-box-reflect:below 3px linear-gradient(transparent 55%,rgba(255,255,255,.22))}

${T} .logo b{font-size:19px!important;font-weight:700!important;letter-spacing:-.015em;background:linear-gradient(180deg,#ffffff 30%,#ffd6b0);-webkit-background-clip:text;background-clip:text;color:transparent!important;text-shadow:none}
${T} .logo small{display:none!important}
${T} #modeBadge{border-radius:8px!important;padding:3px 9px!important;background:rgba(59,130,246,.12)!important;border:1px solid rgba(96,165,250,.55)!important;color:#8cc2ff!important;font-weight:600!important}
${T} .command-hint{flex:1 1 520px!important;max-width:560px;min-width:220px;height:40px!important;margin:0 auto!important;padding:0 10px 0 14px!important;border-radius:12px!important;justify-content:flex-start!important;gap:10px!important;
  background:rgba(8,13,25,.72)!important;border:1px solid var(--o-edge)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.04),inset 0 -8px 18px rgba(0,0,0,.25)!important;color:var(--fg3)!important}
${T} .command-hint:hover{border-color:rgba(255,138,48,.45)!important}
${T} .command-hint>span{font-size:0!important;flex:1;text-align:left}
${T} .command-hint>span::after{content:"Search requests, collections, or APIs\\2026";font-size:14px;color:var(--fg3);display:block!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${T} .command-hint>span{min-width:0;overflow:hidden}
${T} .studio-identity small,${T} .studio-identity b{white-space:nowrap}
${T} .command-hint kbd{margin-left:auto;background:rgba(255,255,255,.06)!important;border:1px solid var(--o-edge)!important;border-radius:6px!important;color:var(--fg2)!important;padding:2px 7px!important}
${T} .studio-identity,${T} .envbar{border-radius:12px!important;background:rgba(19,28,46,.8)!important;border:1px solid var(--o-edge)!important;box-shadow:var(--o-bevel)!important}
${T} .studio-identity{padding:4px 12px 4px 8px!important}
${T} .identity-orbit{background:rgba(43,212,107,.12)!important;border-color:rgba(43,212,107,.4)!important}
${T} .identity-orbit i{background:var(--ok)!important;box-shadow:0 0 10px var(--ok)!important}
${T} .studio-identity small,${T} .env-caption{color:var(--fg3)!important;letter-spacing:.06em}
${T} .offline-toggle{border-radius:12px!important;background:rgba(19,28,46,.6)!important;border:1px solid var(--o-edge)!important}
${T} .topbar .iconbtn{width:38px!important;height:38px!important;border-radius:12px!important;color:#c9d4e5!important}
${T} .topbar .iconbtn:hover{background:rgba(255,255,255,.06)!important;color:#fff!important}
${T} .bell-badge{background:var(--accent)!important;box-shadow:0 0 0 2px #0f1727,0 0 10px rgba(255,122,26,.7)!important}
${T} .acct-avatar{box-shadow:0 0 0 2px rgba(255,255,255,.15),0 0 0 4px rgba(255,122,26,.25)!important}

/* ---------- navigation rail (labelled, like a dock) ---------- */
${T} #leftSidebar{background:transparent!important;gap:10px;overflow:visible!important;min-width:86px!important;position:relative}
${T} .left-rail{width:76px!important;min-width:76px!important;padding:10px 6px 12px!important;gap:6px!important;height:calc(100% - 104px);align-self:flex-start}
${T} .left-rail .rail-cap{width:42px!important;height:42px!important;border-radius:12px!important;margin:2px 0 8px;background:var(--o-orange-grad)!important;color:#fff!important;font-weight:800;box-shadow:0 6px 18px rgba(255,122,26,.35),inset 0 1px 0 rgba(255,255,255,.35)!important}
${T} .left-rail>button{width:64px!important;height:60px!important;border-radius:14px!important;display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:5px;color:#aab6c9!important;transition:background .15s,color .15s}
${T} .left-rail>button svg{width:21px;height:21px}
${T} .left-rail>button::after{content:attr(data-orbit-label);font:500 11px/1.1 var(--sans);letter-spacing:.01em;max-width:62px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${T} .left-rail>button:hover{background:rgba(255,255,255,.05)!important;color:#fff!important}
${T} .left-rail>button.active{color:#ff8a30!important;background:linear-gradient(180deg,rgba(255,122,26,.30),rgba(255,122,26,.10))!important;box-shadow:inset 0 1px 0 rgba(255,190,130,.35),inset 0 0 0 1px rgba(255,138,48,.45),0 8px 22px rgba(255,122,26,.22)!important}
${T} .left-rail>button.active::before{display:none!important}
${T} .orbit-tagline{display:block;position:absolute;left:4px;bottom:0;width:84px;pointer-events:none;font:600 15px/1.2 var(--sans);color:#e9eff9;letter-spacing:-.01em;text-shadow:0 2px 12px rgba(0,0,0,.6)}
${T} .orbit-tagline b{display:block;color:var(--accent);font-weight:800}
${T} .side-body{margin-left:0;padding:10px 8px!important;overflow:auto}
${T} .side-head{flex-wrap:nowrap!important;white-space:nowrap;gap:8px;padding:6px 6px 10px!important;font-size:14px!important;font-weight:600!important;color:#f2f6fc!important;text-transform:none!important;letter-spacing:0!important;border-bottom:1px solid var(--o-edge);margin-bottom:8px}
${T} .side-head>span:first-child::before{content:"";display:inline-block;width:16px;height:14px;margin-right:9px;vertical-align:-2px;background:var(--accent);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'/%3E%3C/svg%3E") center/contain no-repeat}
${T} .side-search{margin:0 4px 10px!important;border-radius:10px!important;background:rgba(8,13,25,.7)!important;border:1px solid var(--o-edge)!important;height:36px}
${T} .side-body .node{border-radius:9px!important;min-height:30px;color:#d5deeb}
${T} .side-body .node:hover{background:rgba(255,255,255,.045)!important}
${T} .side-body .node.active,${T} .side-body .node.sel,${T} .side-body .node.selected{background:linear-gradient(90deg,rgba(59,130,246,.16),rgba(59,130,246,.06))!important;box-shadow:inset 2px 0 0 #60a5fa}
${T} .side-body .children{border-left:1px solid rgba(148,163,184,.14)!important;margin-left:13px!important;padding-left:4px!important}
${T} .side-body .children>.node{padding-left:calc(10px + var(--d,0) * 16px)!important}
${T} .side-body .node>.caret{width:14px;flex:none}
${T} .side-body .meth{font-weight:700!important;letter-spacing:.02em}
${T} .env-node.active{background:linear-gradient(90deg,rgba(43,212,107,.14),rgba(43,212,107,.04))!important}

/* ---------- request tabs ---------- */
${T} .tabstrip-row{background:transparent!important;border:0!important;height:52px!important;min-height:52px!important;padding:0!important;align-items:flex-end!important;overflow:visible!important;z-index:60!important}
${T} .tabstrip{gap:4px!important;padding:0 16px 0 0!important;align-items:flex-end!important;height:100%;overflow-y:visible!important}
${T} .rtab{height:44px!important;margin-bottom:0!important;border-radius:16px 16px 0 0!important;padding:0 16px!important;gap:10px!important;min-width:190px;position:relative;
  background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,0) 20px),rgba(10,16,28,.88)!important;border:1px solid rgba(148,163,184,.12)!important;border-bottom:0!important;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.05)!important;color:#b8c4d6!important;font-size:14px!important}
${T} .rtab .tname{font-weight:500}
${T} .rtab:hover{background:rgba(24,35,58,.85)!important}
${T} .rtab.active{height:50px!important;margin-bottom:-1px!important;border-radius:16px 16px 0 0!important;border-color:rgba(160,178,205,.26)!important;border-bottom:0!important;z-index:4;
  background:radial-gradient(160px 46px at 0 0,rgba(255,122,26,.22),transparent 70%),linear-gradient(180deg,rgba(255,255,255,.09),rgba(255,255,255,.02) 24px,rgba(255,255,255,0) 25px),var(--o-card-top)!important;
  color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 1px 1px 0 rgba(255,150,70,.35),-8px -8px 22px -12px rgba(255,122,26,.75)!important}
${T} .rtab.active .tname{font-weight:600}
${T} .rtab .dirty{width:9px!important;height:9px!important}
${T} .rtab.active:first-child::before{display:none!important}
${T} .request-workspace.o-first-active>.orbit-crumbs,${T} .request-workspace.o-first-active>#specialPane,${T} .request-workspace.o-first-active #specialPane{border-top-left-radius:0!important}
${T} .rtab.active::before,${T} .rtab.active::after{content:""!important;display:block!important;position:absolute!important;bottom:0!important;top:auto!important;width:14px!important;height:14px!important;border:0!important;opacity:1!important;box-shadow:none!important;pointer-events:none;
  background:radial-gradient(circle at 0 0,transparent 13.5px,var(--o-card-top) 14px)!important;left:-14px!important;right:auto!important;transform:none!important}
${T} .rtab.active::after{left:auto!important;right:-14px!important;background:radial-gradient(circle at 100% 0,transparent 13.5px,var(--o-card-top) 14px)!important}
${T} .rtab .meth{font-weight:700!important;font-size:11px!important}
${T} .rtab .dirty{background:var(--accent)!important;box-shadow:0 0 8px rgba(255,122,26,.8)!important}
${T} .newtab,${T} .tab-overflow-btn{width:38px!important;height:38px!important;margin-bottom:6px!important;border-radius:12px!important;background:var(--o-gloss-btn),rgba(15,23,39,.72)!important;border:1px solid var(--o-edge)!important;color:#c9d4e5!important;align-self:flex-end!important}
${T} .tab-overflow{align-self:flex-end;position:relative!important;z-index:80!important}
${T} .tab-overflow.open{z-index:120!important}
${T} .tab-overflow-menu{z-index:140!important;min-width:320px!important}
${T} .request-workspace,${T} .tabstrip{overflow:visible!important}

/* ---------- request card: breadcrumb + URL bar + tabs + editor ---------- */
${T} .orbit-crumbs,${T} .urlbar,${T} .resolved,${T} .pane-req{background:var(--o-card-body)!important;border-left:1px solid var(--o-edge)!important;border-right:1px solid var(--o-edge)!important;-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}
${T} .orbit-crumbs{display:flex;align-items:center;gap:16px;padding:18px 20px 8px;border-top:1px solid rgba(148,163,184,.2)!important;border-radius:var(--o-radius) var(--o-radius) 0 0;background:linear-gradient(180deg,var(--o-card-top),var(--o-card-body))!important;position:relative;z-index:1}
${T} .orbit-crumbs::before{content:"";position:absolute;inset:0;border-radius:var(--o-radius) var(--o-radius) 0 0;background:var(--o-streak);pointer-events:none}
${T} .orbit-crumbs .oc-ico{flex:none;width:34px;height:34px;border-radius:8px;display:grid;place-items:center;border:1px solid var(--o-edge);background:rgba(255,255,255,.03);color:#9fb0c8}
${T} .orbit-crumbs .oc-path{font-size:14.5px;color:#9fb0c8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${T} .orbit-crumbs .oc-path b{color:#f3f7fd;font-weight:700;font-size:16px}
${T} .orbit-crumbs .oc-path i{font-style:normal;margin:0 7px;color:#56657d}
${T} .orbit-crumbs .oc-desc{font-size:13px;color:#8b99af;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${T} .urlbar{padding:12px 16px 10px!important;gap:10px!important}
${T} .request-workspace:not(.o-has-crumbs) .urlbar{border-top:1px solid rgba(255,255,255,.12)!important;border-radius:var(--o-radius) var(--o-radius) 0 0}
${T} .urlwrap{height:50px!important;border-radius:12px!important;background:rgba(8,13,25,.72)!important;border:1px solid var(--o-edge)!important;box-shadow:inset 0 2px 10px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.03)!important}
${T} .urlwrap:focus-within{border-color:rgba(255,138,48,.55)!important;box-shadow:0 0 0 3px rgba(255,122,26,.14),inset 0 2px 10px rgba(0,0,0,.35)!important}
${T} #methodPicker{margin:-1px 0 -1px -1px;align-self:stretch;display:flex;width:auto!important;min-width:0!important;flex:none!important}
${T} .urlwrap .method-arrow{border-color:#c8d3e3!important;opacity:.9}
${T} .url-edit{margin-left:6px}
${T} #methodButton{height:auto!important;min-height:50px;min-width:170px!important;padding:0 18px!important;font-size:17px!important;font-weight:700!important;letter-spacing:.02em;
  border:1px solid rgba(160,178,205,.22)!important;border-radius:12px!important;background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.015) 50%,rgba(0,0,0,.05) 51%),rgba(24,34,54,.95)!important;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 6px 16px rgba(0,0,0,.4)!important;justify-content:space-between!important}
${T} .envbar{padding:4px 4px 4px 12px!important;gap:8px!important;height:46px}
${T} #envButton{height:36px!important;min-width:150px!important;padding:0 12px!important;border-radius:10px!important;font-weight:600!important}
${T} .urlwrap .url,${T} .urlwrap .url-hl{font-family:var(--sans)!important;font-size:16.5px!important;font-weight:500!important;letter-spacing:.005em;line-height:1.35!important}
${T} .urlwrap .url-hl{color:#eef3fb!important}
${T} #send,${T} .send-button{height:48px!important;min-width:150px!important;padding:0 26px!important;border-radius:12px!important;font-size:16px!important;font-weight:700!important;color:#fff!important;border:1px solid rgba(255,190,130,.55)!important;
  background:var(--o-gloss-btn),var(--o-orange-grad)!important;box-shadow:inset 0 1px 0 rgba(255,230,200,.55),inset 0 -2px 0 rgba(150,50,0,.35),0 10px 28px rgba(255,110,20,.45),0 0 0 1px rgba(255,122,26,.25)!important;text-shadow:0 1px 1px rgba(120,40,0,.4);
  -webkit-box-reflect:below 4px linear-gradient(transparent 58%,rgba(255,255,255,.18))}
${T} #send:hover{filter:brightness(1.07)}
${T} #send:active{transform:translateY(1px)}
${T} .urlbar .btn:not(#send):not(.primary),${T} .urlbar .iconbtn{height:40px!important;border-radius:11px!important;background:var(--o-gloss-btn),rgba(22,32,52,.85)!important;border:1px solid var(--o-edge)!important;box-shadow:var(--o-bevel)!important;color:#dbe4f2!important}
${T} .resolved{padding:0 18px 6px!important;height:auto!important;min-height:0}
${T} .resolved input.env-inline{background:rgba(45,212,191,.08)!important;border:1px solid rgba(45,212,191,.35)!important;border-radius:8px!important;box-shadow:none!important;height:24px}
${T} .pane-req{border-bottom:1px solid var(--o-edge)!important;border-radius:0 0 var(--o-radius) var(--o-radius)!important;box-shadow:0 22px 50px rgba(0,0,0,.45)!important;margin:0!important;padding:0 6px 8px}
${T} .splitter{height:12px!important;background:transparent!important;border:0!important}
${T} .splitter::after{background:transparent!important}
${T} .splitter::before{content:"";width:54px;height:4px;border-radius:4px;background:rgba(148,163,184,.28);box-shadow:inset 0 1px 0 rgba(255,255,255,.1)}
${T} .splitter:hover::before{background:var(--accent);box-shadow:0 0 12px rgba(255,122,26,.6)}

/* sub tabs: underline style (request + response) */
${T} #reqTabs,${T} #resTabs{gap:14px!important;border-bottom:1px solid var(--o-edge)!important;padding:0 14px!important}
${T} #reqTabs{overflow-x:auto!important;overflow-y:hidden!important;scrollbar-width:none!important;-ms-overflow-style:none!important;scrollbar-gutter:auto!important}
${T} #reqTabs::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}
${T} #reqTabs .subtab{font-size:15px!important}
${T} #reqTabs .subtab .cnt{text-shadow:0 0 10px rgba(43,212,107,.6)}
${T} #reqTabs .subtab,${T} #resTabs .subtab{height:48px!important;padding:0 16px!important;border-radius:0!important;background:transparent!important;border:0!important;box-shadow:none!important;color:#a9b6c9!important;font-size:14px!important;position:relative}
${T} #reqTabs .subtab:hover,${T} #resTabs .subtab:hover{color:#fff!important}
${T} #reqTabs .subtab.active,${T} #resTabs .subtab.active{color:#fff!important;font-weight:600}
${T} #reqTabs .subtab.active::after,${T} #resTabs .subtab.active::after{content:"";position:absolute;left:6px;right:6px;bottom:-1px;height:3px;border-radius:3px;background:linear-gradient(90deg,#ff9a3c,#ff6a0f);box-shadow:0 0 14px rgba(255,122,26,.85),0 0 4px rgba(255,160,90,.9)}
${T} .subtab .cnt{color:var(--ok)!important;background:transparent!important;font-weight:600}
${T} .subtabs .subtab{border-radius:9px!important}
${T} .subtabs .subtab.active{background:rgba(255,255,255,.07)!important;box-shadow:inset 0 0 0 1px var(--o-edge)!important}

/* tables */
${T} .pane-req>#reqPanel{margin:12px 14px 14px!important;padding:14px 14px 16px!important;border:1px solid rgba(148,163,184,.12)!important;border-radius:18px!important;
  background:linear-gradient(180deg,rgba(255,255,255,.03),rgba(255,255,255,0) 44px),rgba(6,10,20,.38)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.04),inset 0 10px 30px rgba(0,0,0,.18)!important}
${T} #reqPanel>.side-head{background:transparent!important;border:0!important;margin:0 0 10px!important;padding:0 2px!important;font-size:16px!important;font-weight:600!important;text-transform:capitalize!important;color:#e3eaf5!important;letter-spacing:0!important}
${T} #reqPanel>.side-head::before{display:none!important}
${T} table.kv,${T} .kv-table,${T} .t-inline-table{border-collapse:separate!important;border-spacing:0!important;border:1px solid var(--o-edge)!important;border-radius:12px!important;overflow:hidden;background:rgba(8,13,25,.35)!important}
${T} table.kv th{background:rgba(255,255,255,.035)!important;color:#aab7ca!important;font-weight:500!important;font-size:13px!important;height:38px;border-color:var(--o-edge)!important}
${T} table.kv td{border-color:var(--o-edge)!important;height:34px}
${T} .cookie-table-wrap{overflow:auto!important;max-width:100%!important}
${T} table.kv.cookietbl{table-layout:fixed!important;min-width:1180px!important}
${T} table.kv.cookietbl th{position:relative!important}
${T} table.kv.cookietbl td{padding:8px!important;white-space:normal!important;overflow-wrap:anywhere!important;word-break:break-word!important;vertical-align:top!important}
${T} table.kv.cookietbl td.cookie-flag{white-space:nowrap!important;text-align:center!important}
${T} .cookie-table-resize-handle{position:absolute!important;top:0!important;right:-4px!important;width:8px!important;height:100%!important;cursor:col-resize!important;z-index:5!important}
${T} .cookie-table-resize-handle:hover,${T} .cookie-table-resize-handle.dragging{background:var(--accent)!important;opacity:.7!important}
${T} table.kv input{color:#e7eef9!important}
${T} .section-title,${T} .panel-title,${T} #reqPanel .hint.upper{color:#dfe7f3!important}

/* ---------- response card ---------- */
${T} .pane-res{margin:0!important;border-top:1px solid transparent!important}
${T} .res-head{min-height:56px;padding:0 10px!important;border-bottom:1px solid var(--o-edge)!important;background:transparent!important}
${T} #resTabs{border-bottom:0!important}
${T} #resStat .pill{background:rgba(43,212,107,.12)!important;border:1px solid rgba(43,212,107,.35)!important;padding:5px 12px 5px 10px!important}
${T} #resStat .pill::before{content:"";display:inline-block;width:9px;height:9px;border-radius:50%;background:currentColor;margin-right:7px;box-shadow:0 0 10px currentColor;vertical-align:0}
${T} #resStat{color:#c5d0e0!important;font-size:13px!important}
${T} #resStat b{color:#fff!important}
${T} .res-toolbar{border-bottom:0!important;padding:10px 14px!important;background:transparent!important}
${T} .viewsel{background:rgba(8,13,25,.7)!important;border:1px solid var(--o-edge)!important;border-radius:11px!important;padding:3px!important}
${T} .viewsel button{border-radius:8px!important;height:32px;padding:0 16px!important;color:#a9b6c9!important;font-size:13px!important}
${T} .viewsel button.active{background:var(--o-gloss-btn),linear-gradient(180deg,rgba(55,70,100,.9),rgba(35,48,74,.9))!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 2px 6px rgba(0,0,0,.35)!important}
${T} #resPanel .code,${T} #resPanel pre,${T} .res-body,${T} #resPanel > .res-tree{background:rgba(6,10,20,.55)!important;border:1px solid var(--o-edge)!important;border-radius:12px!important}
${T} .code .ln,${T} .code .gutter,${T} .line-no{color:#4f5e76!important}
${T} .aew-dock,${T} #aewTestDock{background:rgba(12,19,33,.9)!important;border-left:1px solid var(--o-edge)!important}

/* ---------- buttons, inputs, menus ---------- */
${T} .btn,${T} button.mini{border-radius:10px!important;background:var(--o-gloss-btn),rgba(24,35,57,.85)!important;border:1px solid var(--o-edge)!important;color:#dbe4f2!important;box-shadow:var(--o-bevel)!important}
${T} .btn:hover,${T} button.mini:hover{background:rgba(34,48,76,.95)!important;color:#fff!important}
${T} .btn.primary,${T} button.primary,${T} .mini.on{background:var(--o-gloss-btn),var(--o-orange-grad)!important;border-color:rgba(255,190,130,.55)!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,230,200,.5),0 6px 18px rgba(255,110,20,.35)!important}
${T} .linkbtn{color:var(--accent)!important}
${T} .side-head :is(.linkbtn[data-aew-ico],#importCol,#flowSidebarImport,#newCol,#envSidebarAdd,#flowSidebarAdd,#knowledgeSidebarAdd){color:#c9d4e5!important;background:var(--o-gloss-btn),rgba(22,32,52,.85)!important;border:1px solid var(--o-edge)!important;box-shadow:var(--o-bevel)!important}
${T} .side-head :is(.linkbtn[data-aew-ico],#importCol,#flowSidebarImport,#newCol,#envSidebarAdd,#flowSidebarAdd,#knowledgeSidebarAdd):hover{color:#ffb070!important;border-color:rgba(255,138,48,.55)!important;box-shadow:0 0 14px rgba(255,122,26,.3),var(--o-bevel)!important}
${T} #resMenu:hover{color:#ffb070!important}
${T} :is(input.field,input.inp,.inp,select.sel,select.field,.cselect-btn,#envButton,.srch,textarea.raw,textarea.field,.side-search,.modal input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.modal select:not(:where([data-aew-plain])),.modal textarea:not(:where([data-aew-plain])),.engineering-overlay input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea,#specialPane input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),#specialPane select,#aewTestDock input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),#aewTestDock textarea){
  background:linear-gradient(180deg,rgba(0,0,0,.18),rgba(255,255,255,.012)),var(--o-field)!important;border:1px solid var(--o-field-edge)!important;border-radius:10px!important;
  box-shadow:inset 0 2px 6px rgba(0,0,0,.4),inset 0 1px 0 rgba(0,0,0,.2),0 1px 0 rgba(255,255,255,.04)!important;color:#e9eff9!important;outline:none!important;transition:border-color .15s,box-shadow .15s}
${T} :is(input.field,input.inp,.inp,select.sel,select.field,.cselect-btn,#envButton,.srch,.modal input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.modal select:not(:where([data-aew-plain])),.engineering-overlay input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.engineering-overlay select){min-height:36px}
${T} :is(input.field,input.inp,.inp,select.sel,.cselect-btn,#envButton,.srch,textarea.raw,.side-search,.modal input:not(:where([data-aew-plain])),.modal select:not(:where([data-aew-plain])),.modal textarea:not(:where([data-aew-plain]))):hover{border-color:rgba(148,163,184,.3)!important}
${T} :is(input.field,input.inp,.inp,select.sel,.cselect-btn,#envButton,.srch,textarea.raw,.modal input:not(:where([data-aew-plain])),.modal select:not(:where([data-aew-plain])),.modal textarea:not(:where([data-aew-plain]))):focus,${T} .side-search:focus-within,${T} .cselect.open>.cselect-btn,${T} .cselect-btn[aria-expanded="true"],${T} #envButton[aria-expanded="true"]{
  border-color:rgba(255,138,48,.65)!important;box-shadow:0 0 0 3px rgba(255,122,26,.16),inset 0 2px 6px rgba(0,0,0,.4)!important}
${T} .cselect{background:transparent!important;border:0!important;padding:0!important}
${T} .res-toolbar .cselect,${T} .res-toolbar .srch{background:transparent!important;border:0!important;box-shadow:none!important}
${T} .res-toolbar .cselect>.cselect-btn,${T} .res-toolbar .srch{height:36px!important;min-height:36px}
${T} .side-search input:not(:where([data-aew-plain])){background:transparent!important;border:0!important;box-shadow:none!important}
${T} .editor textarea.raw,${T} td input,${T} td textarea,${T} td select,${T} .urlwrap input,${T} .code textarea{background:transparent!important;border:0!important;box-shadow:none!important;border-radius:0!important}
${T} td:focus-within{box-shadow:inset 0 0 0 1px rgba(255,138,48,.55)}
${T} .method-menu,${T} .cselect-menu,${T} .theme-menu,${T} #themeMenu,${T} .acct-menu,${T} .bell-panel,${T} .tab-overflow-menu,${T} .ctx-menu,${T} .aew-more-menu,${T} .dropdown-menu{
  background:linear-gradient(180deg,rgba(24,34,55,.97),rgba(14,21,36,.97)) padding-box,var(--o-rim) border-box!important;border:1px solid transparent!important;border-radius:14px!important;box-shadow:0 24px 60px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.06)!important;-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px)}
${T} .method-option,${T} .cselect-opt,${T} .theme-opt{border-radius:9px!important}
${T} .method-option:hover,${T} .cselect-opt:hover,${T} .theme-opt:hover{background:rgba(255,255,255,.06)!important}
${T} .theme-opt.active{background:rgba(255,122,26,.14)!important}
${T} input[type="checkbox"]:checked{background:#3b82f6!important;border-color:#3b82f6!important}

/* ---------- modal / overlays ---------- */
${T} .overlay{background:rgba(3,6,14,.62)!important;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
${T} .modal,${T} .cmdk,${T} .engineering-overlay>div:first-child,${T} #aewProModal>div,${T} .aew-help>div{
  background:linear-gradient(180deg,rgba(22,31,50,.97),rgba(11,17,30,.97)) padding-box,var(--o-rim) border-box!important;border:1px solid transparent!important;border-radius:20px!important;
  box-shadow:0 40px 110px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.07)!important}
${T} .modal .mhead,${T} .modal-head,${T} .modal header{border-bottom:1px solid var(--o-edge)!important}
${T} .modal .mfoot,${T} .modal-foot,${T} .modal footer{border-top:1px solid var(--o-edge)!important;background:rgba(255,255,255,.02)!important}

/* ---------- right rail ---------- */
${T} .right-sidebar{background:transparent!important;border:0!important;margin-left:10px;overflow:visible!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;min-width:56px!important}
${T} .right-rail{width:56px!important;min-width:56px!important;padding:10px 0!important;gap:6px!important}
${T} .right-rail button{width:40px!important;height:40px!important;border-radius:12px!important;color:#aab6c9!important}
${T} .right-rail button:hover{background:rgba(255,255,255,.06)!important;color:#fff!important}
${T} .right-rail button.active{color:#ff8a30!important;background:rgba(255,122,26,.16)!important;box-shadow:inset 0 0 0 1px rgba(255,138,48,.4)!important}
${T} .rail-orbit{background:var(--o-orange-grad)!important;border-radius:12px!important;color:#fff!important}
${T} .right-sidebar.open{background:var(--o-glass)!important;border-radius:var(--o-radius)!important}
${T} .side-splitter,${T} .right-splitter{width:10px!important;background:transparent!important;border:0!important}

/* ---------- console footer ---------- */
${T} .footbar{margin-top:0;overflow:hidden;position:relative}
${T} .foot-drag{background:transparent!important}
${T} .foot-tabs{height:44px!important;padding:0 14px!important;gap:6px!important;border-bottom:1px solid var(--o-edge)}
${T} .foot-tabs>button[data-foot]{height:44px;padding:0 12px!important;color:#a9b6c9!important;font-size:13.5px;position:relative;background:transparent!important;border:0!important}
${T} .foot-tabs>button[data-foot].active{color:#fff!important;font-weight:600}
${T} .foot-tabs>button[data-foot].active::after{content:"";position:absolute;left:10px;right:10px;bottom:-1px;height:2px;border-radius:2px;background:var(--accent);box-shadow:0 0 12px rgba(255,122,26,.8)}
${T} .foot-body{background:transparent!important;font-family:var(--mono);font-size:12.5px}
${T} .foot-body .clog,${T} .foot-body .log-row,${T} .foot-body>div{border-color:rgba(148,163,184,.08)!important}
${T} .footbar::after{content:"\\201C Better APIs\\A build a brighter tomorrow.\\201D";white-space:pre;position:absolute;right:26px;bottom:14px;font:italic 500 12.5px/1.45 var(--sans);color:#aebbd0;opacity:.85;pointer-events:none;border-bottom:2px solid var(--accent);padding-bottom:4px}
${T} .footbar:not(.aew-orbit-tall)::after{display:none}

/* ---------- AI dock, flows, engineering, toasts, tooltips ---------- */
${T} .flow-toolbar-inner{background:var(--o-glass) padding-box,var(--o-rim) border-box!important;border:1px solid transparent!important;border-radius:16px!important;box-shadow:var(--o-lift)!important}
${T} #specialPane{background:var(--o-streak),linear-gradient(180deg,var(--o-card-top),rgba(10,16,29,.9) 140px)!important;border:1px solid rgba(148,163,184,.2)!important;border-radius:var(--o-radius)!important;overflow:hidden;box-shadow:var(--o-lift)!important}
${T} .flow-head{background:transparent!important;border-bottom:1px solid var(--o-edge)!important}
${T} .flow-settings{border-bottom:1px solid var(--o-edge)!important;background:transparent!important}
${T} .flow-canvas,${T} .fc-canvas{background-color:transparent!important;background-image:radial-gradient(rgba(148,163,184,.16) 1px,transparent 1px)!important;background-size:22px 22px!important}
${T} .aew-toast{background:linear-gradient(180deg,rgba(24,34,55,.97),rgba(14,21,36,.97))!important;border-color:var(--o-edge)!important;border-radius:14px!important}
${T} #aewTip{background:#18233a!important;border-color:rgba(148,163,184,.22)!important;border-radius:8px!important}
${T} .engineering-overlay{background:rgba(3,6,14,.6)!important}
${T} ::-webkit-scrollbar-thumb{background:rgba(148,163,184,.28);background-clip:content-box}
${T} ::selection{background:rgba(255,122,26,.35)}

/* ---------- responsive: large → small ---------- */
@media (max-width:1400px){
  ${T} .command-hint{flex-basis:360px!important}
  ${T} .rtab{min-width:120px}
}
@media (max-width:1200px){
  ${T} #root{padding:8px;gap:8px}
  ${T} .left-rail{width:64px!important;min-width:64px!important;height:100%}
  ${T} #leftSidebar{min-width:70px!important}
  ${T} .left-rail>button{width:54px!important;height:54px!important}
  ${T} .left-rail>button::after{font-size:10px}
  ${T} .orbit-tagline{display:none}
  ${T} .command-hint>span::after{content:"Search\\2026"}
  ${T} .side-head{font-size:13px!important}
  ${T} .rtab{min-width:140px;padding:0 12px!important}
  ${T} #reqTabs{gap:4px!important}
  ${T} #send{min-width:110px!important}
  ${T} #methodButton{min-width:112px!important;font-size:15px!important}
}
@media (max-width:900px){
  ${T} .left-rail>button::after{display:none}
  ${T} .left-rail{width:52px!important;min-width:52px!important}
  ${T} #leftSidebar{min-width:58px!important}
  ${T} .left-rail>button{width:40px!important;height:40px!important}
  ${T} .orbit-crumbs .oc-desc{display:none}
  ${T} .rtab{min-width:0}
}

/* ===================== V52.3 — "advanced" interaction layer ===================== */
@property --o-angle{syntax:'<angle>';inherits:false;initial-value:0deg}
@keyframes oAngle{to{--o-angle:360deg}}
@keyframes oSpin{to{transform:rotate(360deg)}}
@keyframes oScan{from{background-position:-40% 0}to{background-position:140% 0}}
@keyframes oSheen{from{transform:translateX(-120%) skewX(-18deg)}to{transform:translateX(220%) skewX(-18deg)}}
@keyframes oEnter{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes oPulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,currentColor 55%,transparent)}100%{box-shadow:0 0 0 14px transparent}}
@keyframes oLive{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.8)}}
@keyframes oShimmerText{from{background-position:200% 0}to{background-position:-200% 0}}

${T} .request-workspace{background:
    radial-gradient(640px circle at var(--mx,-999px) var(--my,-999px),rgba(255,170,100,.05),transparent 45%),
    linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0) 90px),var(--o-grain),var(--o-frame-tint,rgba(9,14,26,.52)) padding-box,
    radial-gradient(300px circle at var(--mx,-999px) var(--my,-999px),rgba(255,160,80,.75),transparent 60%) border-box,
    var(--o-rim) border-box!important;
  background-clip:padding-box,padding-box,padding-box,padding-box,border-box,border-box!important;
  background-size:auto,auto,160px 160px,auto,auto,auto!important}

/* crisp numerals everywhere numbers move */
${T} #resStat,${T} #resStat b,${T} .foot-body,${T} .rtab .meth,${T} .cnt,${T} .aew-last-run{font-variant-numeric:tabular-nums}

/* URL field + command palette: rotating light along the border while focused */
${T} .urlwrap:focus-within,${T} .cmdk-input:focus,${T} .cmdk input:focus{
  border-color:transparent!important;
  background:linear-gradient(rgba(7,12,23,.92),rgba(7,12,23,.92)) padding-box,
    conic-gradient(from var(--o-angle),rgba(255,122,26,.08),#ff7a1a 12%,#ffd9b5 16%,#ff7a1a 20%,rgba(148,163,184,.25) 38%,rgba(34,211,238,.35) 62%,rgba(148,163,184,.25) 80%,rgba(255,122,26,.08)) border-box!important;
  animation:oAngle 4.5s linear infinite;box-shadow:0 0 0 4px rgba(255,122,26,.10),0 0 28px rgba(255,122,26,.18),inset 0 2px 10px rgba(0,0,0,.35)!important}

/* Send: light sweep on hover, press depth */
${T} #send{position:relative;overflow:hidden;transition:transform .12s,filter .15s,box-shadow .2s}
${T} #send::after{content:"";position:absolute;top:-20%;bottom:-20%;left:0;width:38%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);transform:translateX(-120%) skewX(-18deg);pointer-events:none}
${T} #send:hover::after{animation:oSheen .9s cubic-bezier(.3,.6,.2,1)}
${T} #send:hover{box-shadow:inset 0 1px 0 rgba(255,230,200,.6),inset 0 -2px 0 rgba(150,50,0,.35),0 14px 36px rgba(255,110,20,.6),0 0 0 1px rgba(255,160,80,.5)!important}
${T} #send:active{transform:translateY(1px) scale(.985)}
${T} #cancelSend{height:48px!important;border-radius:12px!important;background:var(--o-gloss-btn),linear-gradient(180deg,#ff5f57,#d8342b)!important;border:1px solid rgba(255,160,150,.5)!important;color:#fff!important;box-shadow:0 10px 26px rgba(240,72,62,.4)!important}

/* AI actions: living gradient border */
${T} #aewAiDebug,${T} #aewAiTests{border-color:transparent!important;
  background:var(--o-gloss-btn),linear-gradient(rgba(20,29,48,.96),rgba(20,29,48,.96)) padding-box,conic-gradient(from var(--o-angle),#ff7a1a,#c084fc,#22d3ee,#ff7a1a) border-box!important;
  animation:oAngle 6s linear infinite}
${T} #aewAiDebug:hover,${T} #aewAiTests:hover{box-shadow:0 0 18px rgba(192,132,252,.35),0 0 8px rgba(255,122,26,.35)!important}

/* buttons, tabs, rail: lift + glow micro-interactions */
${T} .btn,${T} button.mini,${T} .rtab,${T} .left-rail>button,${T} .right-rail button,${T} .topbar .iconbtn{transition:transform .14s cubic-bezier(.2,.8,.2,1),box-shadow .2s,background-color .2s,color .15s,filter .2s}
${T} .btn:hover:not(:disabled),${T} button.mini:hover:not(:disabled){transform:translateY(-1px);box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 8px 18px rgba(0,0,0,.35),0 0 0 1px rgba(255,160,80,.25)!important}
${T} .btn:active,${T} button.mini:active{transform:translateY(0) scale(.98)}
${T} .left-rail>button svg,${T} .right-rail button svg{transition:transform .2s cubic-bezier(.2,.8,.2,1),filter .2s}
${T} .left-rail>button:hover svg,${T} .right-rail button:hover svg{transform:translateY(-1px) scale(1.08);filter:drop-shadow(0 0 6px rgba(255,160,80,.55))}
${T} .left-rail>button.active svg{filter:drop-shadow(0 0 8px rgba(255,122,26,.8))}
${T} .rtab:not(.active):hover{background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,0) 20px),rgba(16,24,40,.92)!important;color:#fff!important}

/* sliding ink bar under the active sub-tab (replaces the per-tab underline) */
${T} #reqTabs,${T} #resTabs{position:relative}
${T} .o-inked>.subtab.active::after{display:none!important}
${T} .o-ink{position:absolute;bottom:-1px;left:0;height:3px;width:0;border-radius:3px;pointer-events:none;z-index:2;
  background:linear-gradient(90deg,#ff9a3c,#ff6a0f);box-shadow:0 0 14px rgba(255,122,26,.85),0 0 4px rgba(255,160,90,.9);
  transition:left .32s cubic-bezier(.2,.8,.2,1),width .32s cubic-bezier(.2,.8,.2,1)}
${T} .o-ink::after{content:"";position:absolute;left:50%;top:-10px;width:70%;height:12px;transform:translateX(-50%);background:radial-gradient(closest-side,rgba(255,140,60,.35),transparent);filter:blur(2px)}

/* panel content glides in when switching tabs */
${T} .o-enter>*{animation:oEnter .26s cubic-bezier(.2,.8,.2,1) both}

/* status pill: live dot + pulse when a new response lands */
${T} #resStat .pill.o-pulse{animation:oPulse .9s ease-out 1}
${T} #modeBadge::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;background:#60a5fa;box-shadow:0 0 8px #60a5fa;animation:oLive 2.4s ease-in-out infinite;vertical-align:1px}

/* waiting for a response: orbital spinner, scanning bar, shimmering label */
${T} .res-loading{position:relative;gap:14px!important;min-height:180px}
${T} .res-loading::before{content:"";position:absolute;top:0;left:0;right:0;height:2px;background:linear-gradient(90deg,transparent,#ff7a1a,#ffd9b5,#ff7a1a,transparent) no-repeat;background-size:40% 100%;animation:oScan 1.1s linear infinite}
${T} .res-loading .spinner{flex:none!important;min-height:46px;width:46px!important;height:46px!important;border:0!important;border-radius:50%!important;
  background:conic-gradient(from 0deg,transparent 0 55%,rgba(255,122,26,.35) 70%,#ff7a1a 90%,#ffe2c4 100%)!important;
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));
  animation:oSpin .9s linear infinite!important;filter:drop-shadow(0 0 8px rgba(255,122,26,.6))}
${T} .res-loading>img{display:none!important}
${T} .res-loading.o-nospin::after{content:"";order:-1;flex:none;width:46px;height:46px;border-radius:50%;
  background:conic-gradient(from 0deg,transparent 0 55%,rgba(255,122,26,.35) 70%,#ff7a1a 90%,#ffe2c4 100%);
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));
  animation:oSpin .9s linear infinite;filter:drop-shadow(0 0 8px rgba(255,122,26,.6))}
${T} .res-loading .btn.danger{background:var(--o-gloss-btn),rgba(60,20,24,.85)!important;border-color:rgba(255,90,82,.45)!important;color:#ffb4ae!important}
${T} .res-loading .msg{background:linear-gradient(90deg,#8b99af 0%,#ffffff 45%,#8b99af 60%);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent!important;animation:oShimmerText 2.2s linear infinite;font-weight:500}

/* code / response block: faint HUD corner brackets */
${T} #resPanel .code{position:relative}
${T} #resPanel .code::before{content:"";position:absolute;inset:6px;pointer-events:none;border-radius:8px;
  background:linear-gradient(#ff7a1a,#ff7a1a) top left/14px 1px,linear-gradient(#ff7a1a,#ff7a1a) top left/1px 14px,
    linear-gradient(#ff7a1a,#ff7a1a) bottom right/14px 1px,linear-gradient(#ff7a1a,#ff7a1a) bottom right/1px 14px;background-repeat:no-repeat;opacity:.55}

/* selection + focus polish */
${T} :focus-visible{outline:2px solid rgba(255,138,48,.8)!important;outline-offset:2px!important;border-radius:8px}
${T} :is(td,.urlwrap,.editor,.side-search,.cmdk) :focus-visible,${T} :is(input,textarea,select):focus-visible{outline:none!important}

@media (prefers-reduced-motion:reduce){
  ${T} *,${T} *::before,${T} *::after{animation:none!important;transition:none!important}
}

/* ===================== V52.4 — "Year 12026" layer ===================== */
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
${T} .request-workspace{background:
    radial-gradient(640px circle at var(--mx,-999px) var(--my,-999px),rgba(255,170,100,.05),transparent 45%),
    linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0) 90px),var(--o-grain),var(--o-frame-tint,rgba(9,14,26,.52)) padding-box,
    conic-gradient(from var(--o-circuit),transparent 0 84%,rgba(255,122,26,.0) 86%,rgba(255,170,100,.95) 93%,#fff5e8 94.5%,rgba(34,211,238,.7) 96%,transparent 98%) border-box,
    radial-gradient(300px circle at var(--mx,-999px) var(--my,-999px),rgba(255,200,150,.8),rgba(192,132,252,.45) 30%,transparent 60%) border-box,
    var(--o-rim) border-box!important;
  background-clip:padding-box,padding-box,padding-box,padding-box,border-box,border-box,border-box!important;
  background-size:auto,auto,160px 160px,auto,auto,auto,auto!important;
  animation:oCircuit 7s steps(112) infinite}


/* status pill: holographic sheen */
${T} #resStat .pill{background:linear-gradient(110deg,rgba(43,212,107,.12) 35%,rgba(210,255,230,.32) 48%,rgba(43,212,107,.12) 60%) 0 0/260% 100%!important;animation:oPillSheen 5s linear infinite}
${T} #resStat .pill.o-pulse{animation:oPulse .9s ease-out 1,oPillSheen 5s linear infinite}

/* micro HUD labels */
${T} .studio-identity small,${T} .env-caption,${T} table.kv th,${T} .foot-tabs>button[data-foot]{letter-spacing:.08em}
${T} table.kv th{text-transform:uppercase;font-size:11.5px!important;color:#8fa0bb!important}
${T} #resStat{font-family:var(--mono)!important;font-size:12.5px!important;letter-spacing:.02em}
${T} #resStat .pill{font-family:var(--sans)}

/* parallax + constellation network in the sky */
${T} #orbitSky .os-par{position:absolute;inset:0;will-change:transform}
${T} #orbitSky .os-par-1{animation:orbitLayerOne 24s ease-in-out infinite alternate}
${T} #orbitSky .os-par-2{animation:orbitLayerTwo 32s ease-in-out infinite alternate}
@keyframes orbitLayerOne{from{transform:translate3d(-1.2%,-.8%,0)}to{transform:translate3d(2.2%,1.6%,0)}}
@keyframes orbitLayerTwo{from{transform:translate3d(1.2%,.8%,0)}to{transform:translate3d(-2.4%,-1.7%,0)}}
${T} #orbitSky .os-net{position:absolute;inset:0;width:100%;height:100%;opacity:.9;mix-blend-mode:screen}

/* materialize: panels assemble when the theme starts */
${T}.o-boot .topbar,${T}.o-boot .left-rail,${T}.o-boot .side-body,${T}.o-boot .request-workspace,${T}.o-boot .right-rail,${T}.o-boot .footbar{animation:oMaterialize .75s cubic-bezier(.2,.8,.2,1) both}
${T}.o-boot .left-rail,${T}.o-boot .right-rail{animation-delay:.08s}
${T}.o-boot .side-body{animation-delay:.14s}
${T}.o-boot .request-workspace{animation-delay:.2s}
${T}.o-boot .footbar{animation-delay:.28s}
${T}.o-boot body::after{content:"";position:fixed;left:0;right:0;top:0;height:120px;pointer-events:none;z-index:100005;
  background:linear-gradient(180deg,transparent,rgba(255,170,100,.08) 45%,rgba(255,220,190,.35) 50%,rgba(34,211,238,.10) 55%,transparent);animation:oBootScan .9s cubic-bezier(.4,0,.2,1) both}

/* energy ripple on press */
.o-ripple{position:fixed;z-index:100006;pointer-events:none;width:120px;height:120px;border-radius:50%;
  border:1.5px solid rgba(255,190,140,.9);box-shadow:0 0 18px rgba(255,122,26,.6),inset 0 0 14px rgba(34,211,238,.35);animation:oRipple .55s cubic-bezier(.2,.8,.2,1) forwards}

@media (prefers-reduced-motion:reduce){${T} #orbitSky .os-net{display:none}.o-ripple{display:none}}

/* request in flight: an energy beam links the request window to the response card */
@keyframes oBeam{from{background-position:0 0}to{background-position:220px 0}}
@keyframes oBreath{0%,100%{box-shadow:var(--o-bevel),0 0 0 1px rgba(255,138,48,.25),0 0 22px rgba(255,122,26,.12)}50%{box-shadow:var(--o-bevel),0 0 0 1px rgba(255,170,100,.6),0 0 38px rgba(255,122,26,.35)}}
${T} .request-workspace.o-loading .splitter::before{width:calc(100% - 40px)!important;height:2px!important;border-radius:2px;
  background:repeating-linear-gradient(90deg,transparent 0 40px,rgba(255,170,100,.9) 70px,#fff3e6 80px,rgba(34,211,238,.8) 95px,transparent 125px 220px)!important;
  box-shadow:0 0 12px rgba(255,122,26,.7)!important;animation:oBeam .7s linear infinite}
${T} .pane-res.o-loading{animation:oBreath 1.6s ease-in-out infinite}
/* a new response materialises instead of popping in */
${T} #resPanel.o-arrive>*{animation:oMaterialize .6s cubic-bezier(.2,.8,.2,1) both}
${T} #resPanel.o-arrive>*:nth-child(2){animation-delay:.05s}
${T} #resPanel.o-arrive>*:nth-child(3){animation-delay:.1s}

/* adaptive quality: "lite" keeps every static visual but drops continuous motion */
${T}.o-lite #orbitSky .os-galaxy,${T}.o-lite #orbitSky .os-stars,${T}.o-lite .topbar,${T}.o-lite .left-rail,${T}.o-lite .side-body,${T}.o-lite .right-rail,${T}.o-lite .footbar,${T}.o-lite .pane-res,
${T}.o-lite .pane-res.o-loading,${T}.o-lite .request-workspace.o-loading .splitter::before,${T}.o-lite .request-workspace,${T}.o-lite #aewAiDebug,${T}.o-lite #aewAiTests,${T}.o-lite #resStat .pill,${T}.o-lite #modeBadge::before{animation:none!important}
${T}.o-lite #orbitSky .os-net{display:none}
${T}.o-lite #orbitSky .os-par{transition:none}

@media (max-height:760px){
  ${T} .orbit-tagline{display:none}
  ${T} .left-rail{height:100%}
  ${T} .orbit-crumbs{padding-top:10px}
}


/* ===================== V53 — smoothness + visual integration hotfix ===================== */
/* Keep scroll ownership inside the actual editors/panels. The workspace shell itself must
   never become an accidental scroller (this was the thin floating scrollbar at far right). */
${T} body,${T} #root,${T} .body,${T} .main{overflow:hidden!important}
${T} .request-workspace{overflow:hidden!important;contain:layout paint style}
${T} .tabstrip-row{overflow:visible!important}
${T} .tabstrip{overflow-x:auto!important;overflow-y:visible!important;scrollbar-width:none!important;scrollbar-gutter:auto!important}
${T} .tabstrip::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}

/* Request tabs visually merge into the request surface. Rounded tabs now clip their own
   glass/background correctly instead of looking like a rectangular layer with rounded ink. */
${T} .rtab{background-clip:padding-box!important;isolation:isolate;overflow:visible!important}
${T} .rtab.active{margin-bottom:-2px!important;border-bottom-color:transparent!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 1px 1px 0 rgba(255,150,70,.32),-8px -8px 22px -12px rgba(255,122,26,.65)!important}
${T} .orbit-crumbs{border-top-color:transparent!important}
${T} .request-workspace>.orbit-crumbs{box-shadow:inset 0 1px 0 rgba(148,163,184,.12)}
${T} .request-workspace.o-first-active>.orbit-crumbs{border-top-left-radius:0!important}

/* Send was visually over-weighted compared with the 50px URL field. Keep the orange 3D
   treatment but make it a compact primary action. */
${T} #send,${T} .send-button{height:42px!important;min-width:118px!important;padding:0 20px!important;border-radius:11px!important;font-size:14px!important;gap:8px!important;-webkit-box-reflect:none!important;box-shadow:inset 0 1px 0 rgba(255,230,200,.50),inset 0 -2px 0 rgba(150,50,0,.30),0 8px 20px rgba(255,110,20,.34),0 0 0 1px rgba(255,122,26,.22)!important}
${T} #send svg,${T} .send-button svg{width:16px!important;height:16px!important}
${T} #cancelSend{height:42px!important}

/* Script editors + AI-generated tests: higher minimum contrast on the dark Orbit palette.
   The textarea remains transparent by design; the highlighted mirror underneath is what the
   user sees, so all token classes need an explicit readable foreground. */
${T} .editor .hl,${T} #aewTestDock .aew-generated-highlight,${T} #aewProModal .aew-generated-highlight{color:#dce6f5!important;text-shadow:none!important;opacity:1!important}
${T} .editor .hl *,${T} #aewTestDock .aew-generated-highlight *,${T} #aewProModal .aew-generated-highlight *{text-shadow:none!important}

/* V95 — any highlight-overlay editor (.editor > .hl + textarea: script editors, Mock body …) keeps the
   textarea see-through: no own text, no own background. The generic field rule :is(… #specialPane
   input:not(..) …) is (1,3,2) and painted an opaque background over the Mock body highlight; the
   :not(#_) pair lifts this contract above it. Only applies when a .hl sibling exists, so plain
   textareas are untouched. Enforced by tests/check_v95_theme_contrast.py. */
${T} .editor>.hl~textarea.raw:not(#_):not(#__){color:transparent!important;-webkit-text-fill-color:transparent!important;background:transparent!important;text-shadow:none!important}
${T} .editor>.hl~textarea.raw:not(#_):not(#__)::placeholder{-webkit-text-fill-color:var(--fg3,#8a93a3)!important}

/* V93c — Code laboratory picker: the wrapper is the single field; the inner button must not draw a
   second border or overflow the wrapper (the generic field min-height:36px clipped its edge).
   V95: .code-toolbar added — the generic :is(... #specialPane input:not(..)) field rule is (1,3,2),
   which out-ranked the previous (1,3,1) selector; caught by tests/check_v95_theme_contrast.py. */
${T} #codePane .code-toolbar .code-language .cselect,${T} #codePane .code-toolbar .code-language .cselect-btn,${T} #codePane .code-toolbar .code-language .cselect-btn:hover,${T} #codePane .code-toolbar .code-language .cselect-btn:focus,${T} #codePane .code-toolbar .code-language .cselect.open>.cselect-btn{height:100%!important;min-height:0!important;margin:0!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;outline:none!important}
${T} .editor .hl .s-identifier,${T} .editor .hl .s-property{color:var(--syn-ident,#dce6f5)!important;opacity:1!important}
${T} .editor .hl .s-keyword,${T} #aewTestDock .tk-kw,${T} #aewTestDock .code-keyword{color:var(--syn-kw,#84b9ff)!important}
${T} .editor .hl .s-function,${T} .editor .hl .s-property,${T} #aewTestDock .tk-pm,${T} #aewTestDock .tk-fn{color:var(--syn-fn,#c7d9f2)!important}
${T} .editor .hl .s-string,${T} #aewTestDock .tk-str,${T} #aewTestDock .code-string{color:var(--syn-str,#ffad68)!important}
${T} .editor .hl .s-number,${T} #aewTestDock .tk-num,${T} #aewTestDock .tk-lit,${T} #aewTestDock .code-number{color:var(--syn-num,#ffc078)!important}
${T} .editor .hl .s-comment,${T} #aewTestDock .tk-comment,${T} #aewTestDock .code-comment{color:var(--syn-comment,#8595ad)!important}
${T} .editor .hl .s-operator{color:var(--syn-op,#9cc7ff)!important}
${T} #aewTestDock .aew-generated-highlight code{color:inherit!important}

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
${T} #reqPanel.aew-rp-script .editor,${T} #reqPanel.aew-rp-script .editor{background:#07101f!important}
${T} #reqPanel #preScript,${T} #reqPanel #testScript{background:transparent!important;background-image:none!important;border:0!important;box-shadow:none!important;border-radius:0!important;color:transparent!important;-webkit-text-fill-color:transparent!important;opacity:1!important;filter:none!important;mix-blend-mode:normal!important;z-index:2!important}
${T} #reqPanel.aew-rp-script .editor>.hl,${T} #reqPanel.aew-rp-script .editor>.hl{position:absolute!important;inset:0!important;z-index:1!important;border:0!important;background:#07101f!important;color:#e6edf7!important;opacity:1!important;filter:none!important;mix-blend-mode:normal!important;text-shadow:none!important}
${T} #reqPanel #preScript::placeholder,${T} #reqPanel #testScript::placeholder{color:#9aabc3!important;-webkit-text-fill-color:#9aabc3!important;opacity:.82!important}

/* V55 semantic JS palette: intentionally high separation between identifiers, member
   properties, functions, keywords, strings and numeric literals. Keep font metrics unchanged
   so the transparent textarea and highlight mirror remain pixel-aligned. */
${T} #reqPanel.aew-rp-script .editor .s-identifier,${T} #reqPanel.aew-rp-script .editor .s-identifier{color:var(--syn-ident,#e6edf7)!important}
${T} #reqPanel.aew-rp-script .editor .s-property,${T} #reqPanel.aew-rp-script .editor .s-property{color:var(--syn-prop,#79b8ff)!important;opacity:1!important}
${T} #reqPanel.aew-rp-script .editor .s-function,${T} #reqPanel.aew-rp-script .editor .s-function{color:var(--syn-fn,#56d4dd)!important}
${T} #reqPanel.aew-rp-script .editor .s-keyword,${T} #reqPanel.aew-rp-script .editor .s-keyword{color:var(--syn-kw,#c792ea)!important}
${T} #reqPanel.aew-rp-script .editor .s-string,${T} #reqPanel.aew-rp-script .editor .s-string{color:var(--syn-str,#f5a970)!important}
${T} #reqPanel.aew-rp-script .editor .s-number,${T} #reqPanel.aew-rp-script .editor .s-number{color:var(--syn-num,#b5cea8)!important}
${T} #reqPanel.aew-rp-script .editor .s-comment,${T} #reqPanel.aew-rp-script .editor .s-comment{color:var(--syn-comment,#7f8fa6)!important}
${T} #reqPanel.aew-rp-script .editor .s-operator,${T} #reqPanel.aew-rp-script .editor .s-operator{color:var(--syn-op,#d5deeb)!important}
${T} #aewTestDock #aewGeneratedTests{background:transparent!important;background-image:none!important;border:0!important;box-shadow:none!important;border-radius:0!important;color:transparent!important;-webkit-text-fill-color:transparent!important;opacity:1!important;filter:none!important;mix-blend-mode:normal!important}
${T} #aewTestDock .aew-generated-highlight{color:#dce6f5!important;opacity:1!important;filter:none!important;mix-blend-mode:normal!important}
${T} #aewTestDock .aew-dock-gutter{background:#081426!important;color:#7f93b8!important;opacity:1!important}
${T} #aewTestDock .aew-dock-gutter div{color:#7f93b8!important;opacity:1!important}
${T} #aewTestDock .tk-var,${T} #aewTestDock .tk-field{color:var(--syn-ident,#dce6f5)!important}
${T} #aewTestDock .tk-chain,${T} #aewTestDock .tk-punc{color:var(--syn-chain,#94a8c6)!important}
${T} #aewTestDock .tk-op{color:var(--syn-op,#a8bad4)!important}

/* V57 AI Tests semantic palette: make syntax categories and literal values visually distinct.
   The tokenizer already emits semantic tk-* classes; V56 used several near-white colours, so
   variables, fields, pm APIs and test titles visually collapsed together. This is a palette-only
   change: no DOM, editor, scroll, selection or performance logic is touched. */
${T} #aewTestDock .tk-kw{color:var(--syn-kw,#c792ea)!important;background:transparent!important;text-decoration:none!important}
${T} #aewTestDock .tk-pm{color:var(--syn-pm,#56d4dd)!important;background:transparent!important}
${T} #aewTestDock .tk-fn{color:var(--syn-fn,#82d2ff)!important;background:transparent!important}
${T} #aewTestDock .tk-var{color:var(--syn-ident,#e6edf7)!important;background:transparent!important}
${T} #aewTestDock .tk-field{color:var(--syn-prop,#79b8ff)!important;background:transparent!important;text-decoration:none!important}
${T} #aewTestDock .tk-assert{color:var(--syn-assert,#ff79c6)!important;background:transparent!important;text-decoration:none!important}
${T} #aewTestDock .tk-chain{color:var(--syn-chain,#b5a7ff)!important;background:transparent!important}
${T} #aewTestDock .tk-not{color:var(--syn-not,#ffcf70)!important;background:var(--syn-not-bg,rgba(255,207,112,.10))!important;text-decoration:none!important}
${T} #aewTestDock .tk-title{color:var(--syn-title,#f5a970)!important;background:transparent!important;font-style:normal!important}
${T} #aewTestDock .tk-str{color:var(--syn-str,#f5a970)!important;background:var(--syn-tint,rgba(245,169,112,.07))!important}
${T} #aewTestDock .tk-num{color:var(--syn-num,#b5cea8)!important;background:var(--syn-tint,rgba(181,206,168,.07))!important}
${T} #aewTestDock .tk-lit{color:var(--syn-lit,#ffd580)!important;background:var(--syn-tint,rgba(255,213,128,.07))!important}
${T} #aewTestDock .tk-op{color:var(--syn-op,#89ddff)!important;background:transparent!important}
${T} #aewTestDock .tk-punc{color:var(--syn-punc,#8fa3bf)!important;background:transparent!important}
${T} #aewTestDock .tk-comment{color:var(--syn-comment,#6f829e)!important;background:transparent!important;font-style:italic!important}
${T} #aewTestDock .aew-dock-legend .tk-str{color:var(--syn-str,#f5a970)!important}
${T} #aewTestDock .aew-dock-legend .tk-field{color:var(--syn-prop,#79b8ff)!important}
${T} #aewTestDock .aew-dock-legend .tk-assert{color:var(--syn-assert,#ff79c6)!important}
${T} #aewTestDock .aew-dock-legend .tk-pm{color:var(--syn-pm,#56d4dd)!important}
${T} #aewTestDock .aew-dock-legend .tk-kw{color:var(--syn-kw,#c792ea)!important}

/* V58 JSON semantics: Request Body JSON, Response Pretty JSON and Response Tree must
   distinguish keys from values at a glance. Keep the tokenizer/DOM unchanged and only
   strengthen semantic foregrounds, so there is no typing/scroll/render cost. */
${T} #reqPanel .editor .hl .j-k,${T} #resPanel .code .j-k,${T} #resPanel .out .j-k{color:var(--j-key)!important;font-weight:500!important}
${T} #reqPanel .editor .hl .j-s,${T} #resPanel .code .j-s,${T} #resPanel .out .j-s{color:var(--j-str)!important}
${T} #reqPanel .editor .hl .j-n,${T} #resPanel .code .j-n,${T} #resPanel .out .j-n{color:var(--j-num)!important}
${T} #reqPanel .editor .hl .j-b,${T} #resPanel .code .j-b,${T} #resPanel .out .j-b{color:var(--j-bool)!important}
${T} #reqPanel .editor .hl .j-null,${T} #resPanel .code .j-null,${T} #resPanel .out .j-null{color:var(--j-null)!important}
${T} #reqPanel .editor .hl .j-p,${T} #resPanel .code .j-p,${T} #resPanel .out .j-p{color:var(--j-punct)!important}
${T} #resPanel .res-tree .tkey{color:var(--j-key)!important;font-weight:600!important}
${T} #resPanel .res-tree .j-s{color:var(--j-str)!important}
${T} #resPanel .res-tree .j-n{color:var(--j-num)!important}
${T} #resPanel .res-tree .j-b{color:var(--j-bool)!important}
${T} #resPanel .res-tree .j-null{color:var(--j-null)!important}
${T} #resPanel .res-tree .thint{color:#8fa3bf!important}
${T} #resPanel .res-tree .tval-wrap{cursor:default!important}
/* Performance: preserve the 3D/glass appearance but stop continuously repainting large
   translucent surfaces. Interactive micro-effects and the animated sky remain available. */
${T}:not(.o-boot) .request-workspace,${T}:not(.o-boot) .topbar,${T}:not(.o-boot) .left-rail,${T}:not(.o-boot) .side-body,${T}:not(.o-boot) .right-rail,${T}:not(.o-boot) .footbar,${T}:not(.o-boot) .pane-res{animation:none!important}
/* V113: …but the one-shot entrance (o-boot, 1.3 s) is not a continuous repaint — it was switched off with them */
${T}.o-boot .request-workspace,${T}.o-boot .topbar,${T}.o-boot .left-rail,${T}.o-boot .side-body,${T}.o-boot .right-rail,${T}.o-boot .footbar{animation-name:oMaterialize!important;animation-iteration-count:1!important}
/* V113: the top bar fits 1366 px and narrower — the account button was pushed past the right edge */
@media (max-width:1500px){${T} .topbar .command-hint{min-width:0;max-width:200px;overflow:hidden}${T} .topbar .studio-identity{min-width:0;flex:0 1 auto;overflow:hidden}${T} .topbar .envbar{min-width:0;flex:0 1 auto}${T} .topbar .logo{min-width:0;flex:0 1 auto}}
${T} .request-workspace{-webkit-backdrop-filter:blur(8px) saturate(118%);backdrop-filter:blur(8px) saturate(118%)}
${T} .orbit-crumbs,${T} .urlbar,${T} .resolved,${T} .pane-req{-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
${T} .pane-res{contain:layout paint style}
${T} .o-ripple{will-change:transform,opacity}

/* ===================== V60 — sky performance =====================
   The galaxy stays exactly as it is. What made the app heavy was 13 live backdrop-filter surfaces
   (several nested: sidebar→rail/panel, window frame→tab row/crumbs/URL bar/request/response) sitting on
   top of an always-moving sky. Every sky frame (drift, twinkle, parallax, 15 fps canvas) and every drag
   frame forced the browser to re-blur all of them. */
${T} .topbar,${T} #leftSidebar,${T} .left-rail,${T} .side-body,${T} .right-rail,${T} .right-sidebar,${T} .footbar,
${T} .request-workspace,${T} .tabstrip-row,${T} .orbit-crumbs,${T} .urlbar,${T} .resolved,${T} .pane-req,${T} .pane-res,
${T} #specialPane,${T} .rtab,${T} .aew-dock,${T} #aewTestDock{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
/* the only translucent surface where the blur was visible: denser tint instead of live blur */
${T} .request-workspace{--o-frame-tint:rgba(9,14,26,.76)}
/* modal scrim blurs only while it is actually shown */
${T} .overlay:not(.show){-webkit-backdrop-filter:none!important;backdrop-filter:none!important}

/* sky: its own isolated, composited world — never part of page layout or paint invalidation */
${T} #orbitSky{contain:strict;isolation:isolate;transform:translateZ(0)}
${T} #orbitSky .os-net{mix-blend-mode:normal!important}
${T} #orbitSky .os-par{backface-visibility:hidden}

/* while the user drags / scrolls / resizes, or a dialog is open, the sky holds still
   (the last frame stays on screen — nothing disappears, it just stops moving for a moment) */
/* explicit layer classes: a universal subject (#orbitSky *) made every toggle of o-busy / o-modal on <html>
   re-style the whole document (~170 ms with a large response open) */
${T}.o-busy #orbitSky :is(.os-galaxy,.os-stars,.os-par,.os-par-1,.os-par-2,.os-net,.os-fintech,.os-fin-grid,.os-fin-radar,.os-data-ring,.os-planets,.os-solar,.os-solar-ring),${T}.o-modal #orbitSky :is(.os-galaxy,.os-stars,.os-par,.os-par-1,.os-par-2,.os-net,.os-fintech,.os-fin-grid,.os-fin-radar,.os-data-ring,.os-planets,.os-solar,.os-solar-ring){animation-play-state:paused!important;transition:none!important}
${T}.o-busy .request-workspace::after,${T}.o-busy .pane-res::before,${T}.o-busy .topbar::before{animation-play-state:paused!important}
/* always-on paint animations (not compositor-driven) are stepped: same look, 4–6× fewer repaints */
${T} .urlwrap:focus-within,${T} .cmdk-input:focus,${T} .cmdk input:focus{animation-timing-function:steps(54)!important}
${T} #aewAiDebug,${T} #aewAiTests{animation-timing-function:steps(60)!important}
${T} #resStat .pill,${T} #resStat .pill.o-pulse{animation-timing-function:ease-out,steps(40)!important}
${T} #resStat .pill:not(.o-pulse){animation-timing-function:steps(40)!important}
${T}.o-busy #aewAiDebug,${T}.o-busy #aewAiTests,${T}.o-busy #resStat .pill,${T}.o-busy .urlwrap{animation-play-state:paused!important}

/* ===================== V62 — request tabs + compact URL bar =====================
   Tabs: every tab has exactly the same shape (12px top corners, flat bottom) and one fill clipped
   to that shape. The extra 14px "concave feet" pseudo-elements are gone: with 4px between tabs they
   painted square patches over the neighbouring tab and made corners look uneven / rectangular.
   The active tab joins the card because the card's top edge is drawn with a gap exactly under it
   (the old 1–2px overlap was clipped by the horizontally scrolling tab strip, so a line remained). */
${T} .tabstrip{gap:6px!important;padding:0 12px 0 0!important}
${T} .tabstrip>.rtab,${T} .tabstrip>.rtab.active{
  height:40px!important;flex:0 1 196px!important;min-width:118px!important;max-width:240px;padding:0 14px!important;gap:9px!important;margin:0!important;font-size:13.5px!important;
  border-radius:12px 12px 0 0!important;border:1px solid rgba(148,163,184,.16)!important;border-bottom:0!important;
  background-clip:padding-box!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.06)!important;overflow:hidden!important;isolation:auto!important}
${T} .tabstrip>.rtab:not(.active){background-image:none!important;background-color:rgba(10,16,28,.9)!important;color:#b8c4d6!important}
${T} .tabstrip>.rtab:not(.active):hover{background-color:rgba(18,27,45,.95)!important;color:#fff!important}
${T} .tabstrip>.rtab.active{min-width:150px!important;z-index:4;color:#fff!important;border-color:rgba(160,178,205,.28)!important;
  background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,0) 18px),var(--o-card-top)!important;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 2px 0 -1px rgba(255,150,70,.35)!important}
${T} .tabstrip>.rtab::before,${T} .tabstrip>.rtab::after,${T} .tabstrip>.rtab.active::before,${T} .tabstrip>.rtab.active::after{content:none!important;display:none!important}
${T} .tabstrip>.rtab .dirty{width:8px!important;height:8px!important;flex:none}
${T} .tabstrip>.rtab .close{width:22px!important;height:22px!important;min-width:22px!important;min-height:22px!important}
${T} .newtab,${T} .tab-overflow-btn{width:34px!important;height:34px!important;margin-bottom:3px!important}
${T} .tabstrip-row{height:46px!important;min-height:46px!important}

/* card top edge with a gap under the active tab (JS measures --o-tab-l / --o-tab-w) */
${T} .request-workspace>.orbit-crumbs{box-shadow:none!important}
${T} .orbit-crumbs,${T} .request-workspace>#specialPane{border-top-color:transparent!important}
${T} .request-workspace>#specialPane{position:relative}
/* V64: tabs always start at the card's left edge, so the card's top-left corner is always square —
   a rounded corner under an *inactive* first tab left a curved notch of sky between the two */
${T} .request-workspace>.orbit-crumbs,${T} .request-workspace>#specialPane,
${T} .request-workspace>.orbit-crumbs::before,${T} .request-workspace>.orbit-crumbs::after,${T} .request-workspace>#specialPane::after{border-top-left-radius:0!important}
/* gradients start at the border edge: with the default padding-box origin the transparent top border
   showed the repeated *bottom* of the gradient — a dark 1px seam right under the active tab */
${T} .request-workspace>#specialPane,${T} .request-workspace>.orbit-crumbs{background-origin:border-box!important;background-repeat:no-repeat!important}
/* tabs: fill stops inside the (semi-transparent) border, so the rounded border and the fill are the same shape */
${T} .tabstrip>.rtab.rtab,${T} .tabstrip>.rtab.active{background-clip:padding-box!important;background-origin:padding-box!important}
${T} .request-workspace>.orbit-crumbs::after,${T} .request-workspace>#specialPane::after{content:"";position:absolute;left:0;right:0;top:0;height:1px;pointer-events:none;z-index:3;
  border-radius:var(--o-radius) var(--o-radius) 0 0;
  background:linear-gradient(90deg,rgba(148,163,184,.24) 0 var(--o-tab-l,0px),transparent var(--o-tab-l,0px) calc(var(--o-tab-l,0px) + var(--o-tab-w,0px)),rgba(148,163,184,.24) calc(var(--o-tab-l,0px) + var(--o-tab-w,0px)))}

/* compact URL bar: method box + URL field + Send share one 40px height */
${T} .urlbar{padding:10px 16px 8px!important;gap:8px!important}
${T} .urlwrap{height:40px!important;border-radius:10px!important}
${T} #methodPicker{margin:-1px 0 -1px -1px!important}
${T} #methodButton{min-height:40px!important;height:40px!important;min-width:118px!important;padding:0 12px 0 14px!important;font-size:14px!important;letter-spacing:.03em!important;border-radius:10px!important}
${T} .urlwrap .url,${T} .urlwrap .url-hl{font-size:14px!important;font-weight:500!important}
${T} .url-edit{margin-left:4px!important}
${T} #send,${T} .send-button{height:40px!important}
${T} .urlbar .btn:not(#send):not(.primary),${T} .urlbar .iconbtn{height:36px!important}
${T} .orbit-crumbs{padding:12px 18px 4px!important;gap:12px!important}
${T} .orbit-crumbs .oc-ico{width:30px!important;height:30px!important}
${T} .orbit-crumbs .oc-path{font-size:13.5px!important}
${T} .orbit-crumbs .oc-path b{font-size:15px!important}
${T} #reqTabs .subtab,${T} #resTabs .subtab{height:42px!important;font-size:14px!important}
@media (max-width:1200px){${T} #methodButton{min-width:96px!important}${T} .tabstrip>.rtab{min-width:104px!important}}

/* ===================== V63 — left sidebar drag tracks the cursor =====================
   A min-width of 330/280/240 px (to make room for the wider labelled rail) froze the sidebar while the
   runtime kept shrinking it underneath; on release below 58 px it collapsed — the "jump to 0".
   Now the visible width is a continuous function of the runtime width (JS: --o-sbw-vis), so the panel
   follows the cursor all the way down to the rail and collapsing is seamless. */
${T} #leftSidebar:not(.collapsed){width:var(--o-sbw-vis,auto)!important;max-width:none!important}
${T} #leftSidebar .side-body{min-width:0!important;overflow:hidden auto}
${T} #leftSidebar.dragging .side-body{transition:none!important}

/* ===================== V65 — rounded shadows are never cut =====================
   .main and .body were overflow:hidden. .request-workspace fills .main exactly and the rails sit at the
   edges of .body, so their soft, rounded drop shadows were clipped by those rectangles — the shadow
   stopped in a straight line at the corners, which reads as broken CSS. The panels clip their own
   content, so the wrappers can let shadows through; #root still clips at the window edge. */
${T} .body,${T} .main,${T} #leftSidebar,${T} #rightSidebar,${T} .right-sidebar{overflow:visible!important}
${T} .main{contain:none!important}

/* ===================== V68 — performance: compositor-only spotlight, cheaper paints =====================*/
.o-spot,.o-spot-rim{display:none}
${T} .topbar,${T} .left-rail,${T} .side-body,${T} .right-rail,${T} .footbar{isolation:isolate}
${T} .topbar,${T} .left-rail,${T} .right-rail,${T} .footbar{position:relative}
${T} .o-spot,${T} .o-spot-rim{display:block;position:absolute;pointer-events:none;border-radius:inherit;overflow:hidden;z-index:-1;contain:strict}
${T} .o-spot{inset:0}
${T} .o-spot-rim{inset:-1px;padding:1px;
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
${T} .o-spot-glow{position:absolute;left:0;top:0;border-radius:50%;opacity:0;transition:opacity .25s;will-change:transform,opacity;pointer-events:none}
${T} .o-spot>.o-spot-glow{width:440px;height:440px;margin:-220px 0 0 -220px;background:radial-gradient(circle closest-side,rgba(255,170,100,.075),transparent)}
${T} .o-spot-rim>.o-spot-glow{width:290px;height:290px;margin:-145px 0 0 -145px;background:radial-gradient(circle closest-side,rgba(255,200,150,.95),rgba(192,132,252,.5) 50%,transparent)}
${T} .o-spot-on>.o-spot>.o-spot-glow,${T} .o-spot-on>.o-spot-rim>.o-spot-glow{opacity:1}
${T}.o-busy .o-spot-glow,${T}.o-lite .o-spot-glow{opacity:0!important}

/* ===================== V71 — default split =====================
   The response can again be dragged all the way down (no forced minimum). Instead, the *default* split —
   used until you drag the splitter yourself (no inline height yet) — accounts for the breadcrumb, URL row
   and tab strip this theme adds above the request pane, so a laptop-height window still shows the body. */
${T} .request-workspace > .pane-req:not([style*="height"]){height:34%!important}
@media (max-height:800px){${T} .request-workspace > .pane-req:not([style*="height"]){height:28%!important}}
`;

  function ensureStyle() {
    if ($q('#aew-theme-orbit')) return;
    const st = document.createElement('style'); st.id = 'aew-theme-orbit'; st.textContent = css;
    document.head.appendChild(st);
  }


  /* ---- V60/V78: interaction-aware sky. Only heavy interactions such as dragging, native DnD,
     modal display and window resizing should pause the expensive animated layers. Normal clicking and
     wheel/middle-mouse scrolling must keep the background alive. ---- */
  let busy = false, busyTimer = 0, downAt = null;
  function setBusy(v) {
    if (busy === v) return; busy = v;
    document.documentElement.classList.toggle('o-busy', v);
    updateNetRun();
  }
  function busyFor(ms) { setBusy(true); clearTimeout(busyTimer); busyTimer = setTimeout(() => setBusy(false), ms); }
  function onBusyDown(e) { if (e.button === 0) downAt = { x: e.clientX, y: e.clientY }; }
  function onBusyMove(e) {
    if (!downAt || !(e.buttons & 1)) return;
    if (!busy && Math.abs(e.clientX - downAt.x) + Math.abs(e.clientY - downAt.y) > 3) { clearTimeout(busyTimer); setBusy(true); }
  }
  function onBusyUp() { downAt = null; if (busy) busyFor(140); else syncSkyMotion(); }
  addEventListener('aew:ec-toggle', () => syncModal());
  function syncModal() {
    const ov = document.getElementById('overlay'), open = !!(ov ? ov.classList.contains('show') : document.querySelector('.overlay.show'))
      || document.documentElement.classList.contains('aew-ec-open');   // V93: the full-screen Engineering Center too
    if (document.documentElement.classList.contains('o-modal') !== open) { document.documentElement.classList.toggle('o-modal', open); updateNetRun(); }
  }
  const isBusy = () => busy || document.documentElement.classList.contains('o-modal');

  /* ---- animated galaxy sky (behind everything; only rendered in this theme) ---- */
  function ensureSky() {
    let sky = $q('#orbitSky');
    if (sky && $q('.os-net', sky)) return;
    if (sky) sky.remove();
    sky = document.createElement('div'); sky.id = 'orbitSky'; sky.setAttribute('aria-hidden', 'true');
    sky.innerHTML = '<div class="os-par os-par-1"><div class="os-galaxy"></div></div>'
      + '<div class="os-par os-par-2"><div class="os-stars"></div><div class="os-stars os-b"></div></div>'
      + '<div class="os-fintech"><i class="os-fin-grid"></i><i class="os-fin-radar"></i><i class="os-data-ring dr1"><i class="os-data-node n1"></i><i class="os-data-node n2"></i><i class="os-data-node n3"></i></i><i class="os-data-ring dr2"><i class="os-data-node n4"></i><i class="os-data-node n5"></i><i class="os-data-node n6"></i></i></div>'
      + '<div class="os-planets"><i class="os-planet p1"></i><i class="os-planet p2"></i><i class="os-planet p3"></i><i class="os-planet p4"></i><i class="os-planet p5"></i><i class="os-planet p6"></i><i class="os-planet p7"></i><i class="os-finance-orbit"></i>'
      + '<div class="os-solar"><i class="os-sun"></i><i class="os-solar-ring r1"><i class="os-orbiter"></i></i><i class="os-solar-ring r2"><i class="os-orbiter"></i></i><i class="os-solar-ring r3"><i class="os-orbiter"></i></i><i class="os-solar-ring r4"><i class="os-orbiter"></i></i><i class="os-solar-ring r5"><i class="os-orbiter"></i></i><i class="os-solar-ring r6"><i class="os-orbiter"></i></i></div></div>'
      + '<canvas class="os-net"></canvas>';
    document.body.prepend(sky);
    startNet($q('.os-net', sky));
    ensureSkyMotion(sky);
  }

  /* ---- constellation network (V61) ----
     Preferred: rendered in a Web Worker on an OffscreenCanvas at the display refresh rate, so it never
     competes with clicks, typing or drags on the main thread. Fallback (no OffscreenCanvas / worker
     blocked): same drawing on the main thread at ~30 fps. Motion is time-based in both paths. */
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let net = null;
  const SKY_WORKER = '/theme-orbit-sky-worker.js?v=v78';
  function netShouldRun() { return !!net && on() && !document.hidden && !net.paused && !isBusy(); }
  function updateNetRun() {
    if (!net) return;
    const run = netShouldRun();
    if (run === net.running) return;
    net.running = run;
    if (net.worker) net.worker.postMessage({ type: 'run', on: run });
    else if (run) net.kick();
    else Object.assign(net.stats, { fps: 0, mode: 'paused' });
    syncSkyMotion();
  }
  function startNet(canvas) {
    if (!canvas || reduceMotion()) return;
    const size = () => ({ w: innerWidth, h: innerHeight });
    net = { canvas, running: false, paused: false, mx: -9999, my: -9999, stats: { fps: 0, w: 0, h: 0, mode: 'init' }, worker: null, mouseQueued: false };
    window.__AEW_ORBIT_SKY__ = net.stats;
    addEventListener('resize', () => {
      busyFor(400);
      const { w, h } = size();
      if (net.worker) net.worker.postMessage({ type: 'resize', w, h }); else if (net.resize) net.resize();
    });
    document.addEventListener('visibilitychange', updateNetRun);
    // --- off-main-thread path ---
    try {
      if (typeof canvas.transferControlToOffscreen === 'function' && typeof Worker === 'function') {
        const { w, h } = size();
        canvas.width = w; canvas.height = h;
        const off = canvas.transferControlToOffscreen();
        const worker = new Worker(SKY_WORKER);
        worker.onmessage = e => { if (e.data && e.data.type === 'stat') Object.assign(net.stats, e.data, { renderer: 'worker' }); };
        worker.onerror = () => { net.stats.renderer = 'worker-error'; };
        worker.postMessage({ type: 'init', canvas: off, w, h }, [off]);
        net.worker = worker; net.stats.renderer = 'worker';
        updateNetRun();
        return;
      }
    } catch (err) { console.warn('[AEW orbit] sky worker unavailable, drawing on the main thread', err); }
    // --- main-thread fallback (~30 fps, time-based) ---
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    net.stats.renderer = 'main';
    const nodes = []; let W = 0, H = 0, last = 0, frames = 0, statT = 0, raf = 0;
    const SPEED = 28 / 1000, LINK2 = 150 * 150;
    net.resize = () => {
      W = innerWidth; H = innerHeight; canvas.width = W; canvas.height = H;
      const want = Math.min(70, Math.round(W * H / 26000));
      while (nodes.length < want) nodes.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .18 * SPEED, vy: (Math.random() - .5) * .18 * SPEED, r: Math.random() * 1.2 + .5, warm: Math.random() < .3 });
      nodes.length = want;
    };
    net.resize();
    const tick = t => {
      if (!net.running) { raf = 0; return; }
      raf = requestAnimationFrame(tick);
      if (t - last < 32) return;                         // ~30 fps on the main thread
      const dt = Math.min(64, t - last); last = t;
      ctx.clearRect(0, 0, W, H); ctx.lineWidth = .7;
      for (const n of nodes) {
        n.x += n.vx * dt; n.y += n.vy * dt;
        if (n.x < -20) n.x = W + 20; else if (n.x > W + 20) n.x = -20;
        if (n.y < -20) n.y = H + 20; else if (n.y > H + 20) n.y = -20;
      }
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
          if (d2 < LINK2) {
            const al = (1 - d2 / LINK2) * .22;
            ctx.strokeStyle = a.warm || b.warm ? 'rgba(255,170,110,' + al + ')' : 'rgba(150,200,255,' + al + ')';
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
        ctx.fillStyle = a.warm ? 'rgba(255,200,150,.88)' : 'rgba(200,225,255,.84)';
        ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
      }
      frames++;
      if (t - statT > 1000) { Object.assign(net.stats, { fps: Math.round(frames * 1000 / (t - statT)), w: W, h: H, mode: 30 }); frames = 0; statT = t; }
    };
    net.kick = () => { if (!raf) { last = performance.now(); statT = last; frames = 0; raf = requestAnimationFrame(tick); } };
    updateNetRun();
  }
  /* The galaxy is deliberately time-driven only. Pointer movement must not mutate
     sky layers or send redraw messages to the canvas renderer; this keeps hover
     over editors/tables cheap and prevents visual lag on high-frequency mice. */

  /* ---- continuous sky motion (V76) ----
     Replace looping CSS keyframes with a perpetual JS-driven integrator so the
     background never visibly resets. Motion remains time-driven and independent
     from pointer hover. */
  let skyFx = null;
  function skyShouldRun() { return on() && !document.hidden && !isBusy() && !reduceMotion(); }
  function stopSkyMotion() {
    if (!skyFx) return;
    skyFx.running = false; skyFx.last = 0;
    if (skyFx.raf) { cancelAnimationFrame(skyFx.raf); skyFx.raf = 0; }
  }
  function stepSky(ts) {
    if (!skyFx || !skyFx.running) return;
    if (!skyShouldRun()) { stopSkyMotion(); return; }
    const fx = skyFx, r = fx.refs;
    // V109: at most ~60-75 updates a second — a 120/144 Hz screen doubled the style work for no visible gain
    if (fx.last && ts - fx.last < 13) { fx.raf = requestAnimationFrame(stepSky); return; }
    const dt = Math.min(.05, Math.max(.001, (ts - (fx.last || ts)) / 1000));
    fx.last = ts; fx.t += dt;
    fx.s1x += dt * 22; fx.s1y += dt * 13; fx.s2x += dt * 14; fx.s2y += dt * 8.2;
    fx.orbitA += dt * 11.5; fx.gridA += dt * 6.5; fx.radarA += dt * 22; fx.dataA1 += dt * 17; fx.dataA2 -= dt * 24;
    fx.solarA[0] += dt * 68; fx.solarA[1] -= dt * 44; fx.solarA[2] += dt * 31; fx.solarA[3] -= dt * 22; fx.solarA[4] += dt * 16; fx.solarA[5] -= dt * 12;
    const t = fx.t;
    if (r.galaxy) {
      // V77: bounded quasi-periodic drift. The old cumulative gx/gy values moved the finite
      // galaxy bitmap farther forever, eventually exposing its transformed edge as a diagonal wedge.
      const gdx = Math.sin(t*.19)*34 + Math.sin(t*.047)*18 + Math.cos(t*.013)*10;
      const gdy = Math.cos(t*.17)*26 + Math.sin(t*.061)*14 + Math.cos(t*.017)*8;
      const grot = Math.sin(t*.08)*2.0 + Math.sin(t*.021)*.9;
      const gscale = 1.13 + Math.sin(t*.11)*.02 + Math.sin(t*.029)*.012;
      r.galaxy.style.transform = `translate3d(${gdx}px,${gdy}px,0) rotate(${grot}deg) scale(${gscale})`;
    }
    if (r.par1) r.par1.style.transform = `translate3d(${Math.sin(t*.13)*14}px,${Math.cos(t*.09)*10}px,0)`;
    if (r.par2) r.par2.style.transform = `translate3d(${Math.cos(t*.11)*16}px,${Math.sin(t*.07)*12}px,0)`;
    // V109: the star drift moves the (promoted) layer instead of its background-position. The tile repeats every
    // 1024 px (A) / 720 px (B), so shifting the layer by the drift modulo one tile shows exactly the same picture;
    // the layer reaches one tile further right/bottom (CSS above). background-position changed the layer's
    // pixels and re-rasterised a screen-and-a-half of stars on every frame.
    if (r.starsA) { r.starsA.style.transform = `translate3d(${-(fx.s1x % 1024)}px,${-(fx.s1y % 1024)}px,0)`; r.starsA.style.opacity = (0.72 + (Math.sin(t*1.7)+1)*0.14).toFixed(3); }
    if (r.starsB) { r.starsB.style.transform = `translate3d(${-(fx.s2x % 720)}px,${-(fx.s2y % 720)}px,0)`; r.starsB.style.opacity = (0.74 + (Math.cos(t*2.3)+1)*0.1).toFixed(3); }
    if (r.grid) r.grid.style.transform = `perspective(1200px) rotateX(73deg) translateY(12%) rotate(${fx.gridA}deg)`;
    if (r.radar) r.radar.style.transform = `translate3d(${Math.sin(t*.33)*8}px,${Math.cos(t*.27)*7}px,0) rotate(${fx.radarA}deg)`;
    if (r.rings[0]) r.rings[0].style.transform = `rotate(${fx.dataA1}deg)`;
    if (r.rings[1]) r.rings[1].style.transform = `rotate(${fx.dataA2}deg)`;
    if (r.financeOrbit) r.financeOrbit.style.transform = `translate(-50%,-50%) rotate(${fx.orbitA}deg)`;
    if (r.planetField) {
      const pdx = Math.sin(t*.05)*22 + Math.sin(t*.017)*12;
      const pdy = Math.cos(t*.06)*16 + Math.cos(t*.023)*9;
      r.planetField.style.transform = `translate3d(${pdx}px,${pdy}px,0) rotate(${Math.sin(t*.09)*1.8 + Math.sin(t*.019)*.7}deg)`;
    }
    if (r.solar) r.solar.style.transform = `translate3d(${Math.sin(t*.21)*8}px,${Math.cos(t*.17)*7}px,0) scale(${1 + Math.sin(t*.24)*.014})`;
    if (r.sun) r.sun.style.transform = `translate(-50%,-50%) scale(${1.03 + Math.sin(t*2.6)*.08})`;
    for (let i = 0; i < r.solarRings.length; i++) { const ring = r.solarRings[i]; if (ring) ring.style.transform = `translate(-50%,-50%) rotate(${fx.solarA[i] || 0}deg)`; }
    for (let i = 0; i < r.planets.length; i++) {
      const pl = r.planets[i]; if (!pl) continue; const ph = fx.phases[i] || 0;
      const dx = Math.sin(t * (0.8 + i * 0.17) + ph) * (6 + i * 1.6);
      const dy = Math.cos(t * (0.95 + i * 0.13) + ph * 1.7) * (7 + i * 1.25);
      const sc = 1 + Math.sin(t * (1.15 + i * 0.09) + ph) * 0.018;
      pl.style.transform = `translate3d(${dx}px,${dy}px,0) scale(${sc})`;
    }
    for (let i = 0; i < r.nodes.length; i++) {
      const nd = r.nodes[i]; if (!nd) continue; const ph = fx.nodePhases[i] || 0;
      const sc = 0.92 + (Math.sin(t * (1.8 + i * .21) + ph) + 1) * .18;
      nd.style.transform = `scale(${sc})`;
      nd.style.opacity = (0.66 + (Math.cos(t * (1.4 + i * .17) + ph) + 1) * .15).toFixed(3);
    }
    fx.raf = requestAnimationFrame(stepSky);
  }
  function startSkyMotion() {
    if (!skyFx || skyFx.running || !skyShouldRun()) return;
    skyFx.running = true; skyFx.last = 0;
    skyFx.raf = requestAnimationFrame(stepSky);
  }
  function syncSkyMotion() {
    if (!skyFx) return;
    if (skyShouldRun()) startSkyMotion(); else stopSkyMotion();
  }
  function ensureSkyMotion(sky) {
    if (!sky) return;
    if (skyFx && skyFx.sky === sky) { syncSkyMotion(); return; }
    stopSkyMotion();
    skyFx = {
      sky, running: false, raf: 0, last: 0, t: Math.random() * 40, gx: 0, gy: 0, s1x: 0, s1y: 0, s2x: 0, s2y: 0, orbitA: -8, gridA: 0, radarA: 0, dataA1: 0, dataA2: 0,
      solarA: [0, 70, 120, 190, 250, 310], phases: Array.from({ length: 12 }, () => Math.random() * Math.PI * 2), nodePhases: Array.from({ length: 12 }, () => Math.random() * Math.PI * 2),
      refs: {
        galaxy: $q('.os-galaxy', sky), par1: $q('.os-par-1', sky), par2: $q('.os-par-2', sky), starsA: $q('.os-stars:not(.os-b)', sky), starsB: $q('.os-stars.os-b', sky),
        grid: $q('.os-fin-grid', sky), radar: $q('.os-fin-radar', sky), rings: $all('.os-data-ring', sky), nodes: $all('.os-data-node', sky),
        planetField: $q('.os-planets', sky), planets: $all('.os-planet', sky), financeOrbit: $q('.os-finance-orbit', sky),
        solar: $q('.os-solar', sky), sun: $q('.os-sun', sky), solarRings: $all('.os-solar-ring', sky)
      }
    };
    syncSkyMotion();
  }

  /* ---- energy ripple where a control is pressed ---- */
  const RIPPLE = '.btn,button.mini,.rtab,.subtab,.left-rail>button,.right-rail button,#send,.iconbtn,.viewsel button,.newtab';
  function ripple(e) {
    if (!on() || e.button !== 0 || reduceMotion()) return;
    const el = e.target.closest && e.target.closest(RIPPLE); if (!el) return;
    const r = document.createElement('span'); r.className = 'o-ripple';
    const size = Math.max(60, Math.min(160, Math.max(el.offsetWidth, el.offsetHeight) * 1.4));
    r.style.width = r.style.height = size + 'px'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
    document.body.appendChild(r); setTimeout(() => r.remove(), 600);
  }

  /* ---- adaptive effects: full motion when the machine keeps up, "lite" when it does not ----
     Override with localStorage 'aew:orbit-fx' = 'full' | 'lite' (or window.AEWOrbitFX(mode)). */
  let fxProbe = 0;
  function fxPref() { try { return localStorage.getItem('aew:orbit-fx') || 'auto'; } catch (_) { return 'auto'; } }
  function applyFx(mode) {
    const lite = mode === 'lite';
    document.documentElement.classList.toggle('o-lite', lite);
    if (net) { net.paused = lite; updateNetRun(); }
  }
  function probeFx() {
    const id = ++fxProbe;               // any newer call cancels a probe in flight
    const pref = fxPref();
    if (pref !== 'auto') { applyFx(pref); return; }
    applyFx('full');
    let frames = 0; const t0 = performance.now();
    const step = () => {
      if (id !== fxProbe || !on()) return;
      frames++;
      const dt = performance.now() - t0;
      if (dt < 2500) { requestAnimationFrame(step); return; }
      const fps = frames * 1000 / dt;
      document.documentElement.dataset.orbitFps = String(Math.round(fps));
      applyFx(fps < 30 ? 'lite' : 'full');
    };
    setTimeout(() => requestAnimationFrame(step), 1400);   // measure after the boot animation
  }
  window.AEWOrbitFX = mode => {
    try { if (mode === 'auto') localStorage.removeItem('aew:orbit-fx'); else localStorage.setItem('aew:orbit-fx', mode); } catch (_) { }
    probeFx();
    return document.documentElement.classList.contains('o-lite') ? 'lite' : 'full';
  };

  /* ---- materialize once when the theme becomes active ---- */
  let wasOn = false;
  function bootCheck() {
    const now = on();
    if (now && !wasOn && !reduceMotion()) {
      const h = document.documentElement; h.classList.add('o-boot');
      setTimeout(() => h.classList.remove('o-boot'), 1300);
    }
    if (now && !wasOn) probeFx();
    if (!now && wasOn) { fxProbe++; document.documentElement.classList.remove('o-lite'); }
    if (now !== wasOn) setTimeout(updateNetRun, 0);
    wasOn = now;
  }

  /* ---- rail labels (text under each icon) ---- */
  function labelRail() {
    for (const b of $all('.left-rail > button')) {
      const label = b.getAttribute('title') || b.dataset.aewTip || b.getAttribute('aria-label') || '';
      const short = label.replace(/^Workspace settings$/, 'Settings');
      if (short && b.dataset.orbitLabel !== short) b.dataset.orbitLabel = short;
    }
  }
  function ensureTagline() {
    const side = $q('#leftSidebar'); if (!side || $q('.orbit-tagline', side)) return;
    const d = document.createElement('div'); d.className = 'orbit-tagline'; d.setAttribute('aria-hidden', 'true');
    d.innerHTML = 'Build<br>Test<br>Ship<b>Faster.</b>';
    side.appendChild(d);
  }

  /* ---- breadcrumb: Collection / folder / Request + description ---- */
  function findPath(items, id, trail) {
    for (const it of items || []) {
      if (it.id === id) return trail.concat([it]);
      if (it.items) { const r = findPath(it.items, id, trail.concat([it])); if (r) return r; }
    }
    return null;
  }
  const ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 16l8-8"/><path d="M8 8h3M13 16h3"/></svg>';
  let lastCrumb = '';
  function renderCrumbs() {
    const ws = $q('.request-workspace'), urlbar = ws && $q(':scope > .urlbar', ws);
    let el = ws && $q(':scope > .orbit-crumbs', ws);
    const A = window.__AEW; let t = null; try { t = A && A.T(); } catch (_) { }
    if (!on() || !urlbar || !t || t.kind || urlbar.classList.contains('special-hidden')) { if (el) el.remove(); lastCrumb = ''; return; }
    let parts = [];
    if (t.savedId && A.state) {
      for (const c of A.state.collections || []) {
        const p = findPath(c.items, t.savedId, [c]);
        if (p) { parts = p.map(x => x.name || 'Untitled'); break; }
      }
    }
    if (!parts.length) parts = ['Unsaved', (t.req && t.req.name) || 'Untitled request'];
    const desc = String((t.req && (t.req.description || t.req.desc || t.req.docs)) || '').split('\n')[0].trim()
      || (t.savedId ? '' : 'Save this request to add it to a collection.');
    const sig = parts.join('\u0001') + '|' + desc;
    if (!el) { el = document.createElement('div'); el.className = 'orbit-crumbs'; urlbar.before(el); lastCrumb = ''; }
    if (sig === lastCrumb) return;
    lastCrumb = sig;
    const head = parts.slice(0, -1).map(esc).join('<i>/</i>');
    el.innerHTML = '<span class="oc-ico" aria-hidden="true">' + ICON + '</span><div style="min-width:0"><div class="oc-path">' + (head ? head + '<i>/</i>' : '') + '<b>' + esc(parts[parts.length - 1]) + '</b></div>' + (desc ? '<div class="oc-desc">' + esc(desc) + '</div>' : '') + '</div>';
  }

  /* ---- footer: show the quote only when the console is open and tall ---- */
  function footState() {
    const f = $q('#footbar'); if (!f) return;
    const tall = f.getBoundingClientRect().height > 140;
    if (f.classList.contains('aew-orbit-tall') !== tall) f.classList.toggle('aew-orbit-tall', tall);
  }

  /* ---- cursor spotlight: the glass panel under the pointer lights up around it ---- */
  const SPOT = '.topbar,.left-rail,.side-body,.right-rail,.footbar';
  /* V68: the cursor spotlight no longer repaints the panel. Each panel gets two tiny absolutely
     positioned layers — a soft fill glow and a rim glow masked to the 1px border — and only their
     `transform` changes while the pointer moves, which the compositor handles without painting. */
  let spotEl = null, spotRaf = 0, spotX = 0, spotY = 0;
  function ensureSpots() {
    for (const p of $all(SPOT)) {
      if (p.querySelector(':scope > .o-spot')) continue;
      const a = document.createElement('span'); a.className = 'o-spot'; a.setAttribute('aria-hidden', 'true'); a.innerHTML = '<i class="o-spot-glow"></i>';
      const b = document.createElement('span'); b.className = 'o-spot-rim'; b.setAttribute('aria-hidden', 'true'); b.innerHTML = '<i class="o-spot-glow"></i>';
      p.append(a, b);
    }
  }
  function spotFrame() {
    spotRaf = 0; if (!spotEl) return;
    const r = spotEl.getBoundingClientRect();
    const t = 'translate3d(' + Math.round(spotX - r.left) + 'px,' + Math.round(spotY - r.top) + 'px,0)';
    for (const g of spotEl.querySelectorAll(':scope > .o-spot > .o-spot-glow, :scope > .o-spot-rim > .o-spot-glow')) if (g.style.transform !== t) g.style.transform = t;
  }
  function spotOff() { if (spotEl) { spotEl.classList.remove('o-spot-on'); spotEl = null; } }
  function onPointerMove(e) {
    if (!on() || e.pointerType === 'touch' || busy) return;
    const el = e.target.closest && e.target.closest(SPOT);
    if (el !== spotEl) { spotOff(); spotEl = el; if (el) { if (!el.querySelector(':scope > .o-spot')) ensureSpots(); el.classList.add('o-spot-on'); } }
    spotX = e.clientX; spotY = e.clientY;
    if (spotEl && !spotRaf) spotRaf = requestAnimationFrame(spotFrame);
  }
  function onPointerLeave() { spotOff(); }



  /* ---- V63: left sidebar width mapping ----
     The runtime sizes #leftSidebar for a 50 px rail; this theme's labelled rail (+gap) is wider (F px).
     Map the runtime width W to a visible width V so the panel keeps the same content width
     (V = W + E, E = F − 50) and, near the collapse threshold (W ≤ 58), eases continuously down to the
     rail (V = F) — no freeze while dragging, no jump when it collapses. */
  let sbObs = null;
  function railFloor() {
    const rail = $q('#leftSidebar > .left-rail');
    return rail ? Math.round(rail.getBoundingClientRect().width) + 10 : 86;
  }
  function syncSidebarWidth() {
    const sb = $q('#leftSidebar'); if (!sb) return;
    if (!on()) { if (sb.style.getPropertyValue('--o-sbw-vis')) sb.style.removeProperty('--o-sbw-vis'); return; }
    if (!sbObs) { sbObs = new MutationObserver(syncSidebarWidth); sbObs.observe(sb, { attributes: true, attributeFilter: ['style', 'class'] }); }
    // before the first resize the runtime leaves no inline width but still measures drags from its
    // stored sidebarWidth — use the same number so the first drag doesn't jump
    let W = parseFloat(sb.style.width);
    if (!(W > 0) && !sb.classList.contains('collapsed')) { try { W = Number(window.__AEW.state.ui.sidebarWidth) || 270; } catch (_) { W = 270; } }
    let v = '';
    if (isFinite(W) && W > 0) {
      const F = railFloor(), E = Math.max(0, F - 50), W1 = 58, W2 = 58 + 2 * E;
      let V;
      if (W <= W1) V = F;
      else if (W >= W2) V = W + E;
      else V = F + (W - W1) * ((W2 + E - F) / (W2 - W1));
      v = Math.round(V) + 'px';
    }
    if (sb.style.getPropertyValue('--o-sbw-vis') !== v) { if (v) sb.style.setProperty('--o-sbw-vis', v); else sb.style.removeProperty('--o-sbw-vis'); }
  }

  /* ---- V62: the card's top edge opens exactly under the active tab ---- */
  function setTabGap() {
    const ws = $q('.request-workspace'); if (!ws) return;
    const tab = $q('.tabstrip > .rtab.active');
    let card = $q(':scope > .orbit-crumbs', ws);
    if (!card) { const sp = $q(':scope > #specialPane', ws); if (sp && getComputedStyle(sp).display !== 'none') card = sp; }
    let l = '0px', w = '0px';
    if (tab && card) {
      const tr = tab.getBoundingClientRect(), cr = card.getBoundingClientRect();
      const left = Math.max(0, tr.left - cr.left + 1), right = Math.min(cr.width, tr.right - cr.left - 1);
      if (right > left && Math.abs(tr.bottom - cr.top) < 4) { l = Math.round(left) + 'px'; w = Math.round(right - left) + 'px'; }
    }
    if (ws.style.getPropertyValue('--o-tab-l') !== l) ws.style.setProperty('--o-tab-l', l);
    if (ws.style.getPropertyValue('--o-tab-w') !== w) ws.style.setProperty('--o-tab-w', w);
    const strip = $q('.tabstrip');
    if (strip && !strip.dataset.oGap) { strip.dataset.oGap = '1'; strip.addEventListener('scroll', () => requestAnimationFrame(setTabGap), { passive: true }); addEventListener('resize', () => requestAnimationFrame(setTabGap)); }
    // tab widths also change without any class change (title edited, dirty dot, fonts loading)
    if (window.ResizeObserver) {
      if (!tabRO) tabRO = new ResizeObserver(() => requestAnimationFrame(setTabGap));
      if (tab && tabRO.__t !== tab) { if (tabRO.__t) tabRO.unobserve(tabRO.__t); tabRO.observe(tab); tabRO.__t = tab; }
      if (strip && tabRO.__s !== strip) { tabRO.observe(strip); tabRO.__s = strip; }
    }
  }
  let tabRO = null;


  /* ---- V68: state classes (replace has-selectors, which re-styled whole subtrees on every keystroke) ---- */
  function oflag(el, cls, v) { if (el && el.classList.contains(cls) !== v) el.classList.toggle(cls, v); }
  function syncOrbitFlags() {
    const ws = $q('.request-workspace'), pr = $q('.pane-res');
    const loading = !!(ws && ws.getElementsByClassName('res-loading').length);
    oflag(ws, 'o-loading', loading); oflag(pr, 'o-loading', loading);
    let crumbs = false; if (ws) for (const c of ws.children) if (c.classList.contains('orbit-crumbs')) { crumbs = true; break; }
    oflag(ws, 'o-has-crumbs', crumbs);
    oflag(ws, 'o-first-active', !!$q('.tabstrip > .rtab.active:first-child'));
    for (const l of document.getElementsByClassName('res-loading')) oflag(l, 'o-nospin', !l.getElementsByClassName('spinner').length);
  }
  /* ---- sliding ink bar under the active sub-tab ---- */
  function placeInk(bar) {
    if (!bar) return;
    let ink = bar.querySelector(':scope > .o-ink');
    const act = bar.querySelector(':scope > .subtab.active');
    if (!on() || !act || !act.offsetWidth) { if (ink && ink.style.opacity !== '0') ink.style.opacity = '0'; if (bar.classList.contains('o-inked')) bar.classList.remove('o-inked'); return; }
    if (!ink) { ink = document.createElement('span'); ink.className = 'o-ink'; ink.setAttribute('aria-hidden', 'true'); bar.appendChild(ink); }
    const left = act.offsetLeft + 6, width = Math.max(12, act.offsetWidth - 12);
    if (ink.style.left !== left + 'px') ink.style.left = left + 'px';
    if (ink.style.width !== width + 'px') ink.style.width = width + 'px';
    if (ink.style.opacity !== '1') ink.style.opacity = '1';
    if (!bar.classList.contains('o-inked')) bar.classList.add('o-inked');
  }
  /* ---- panel content glides in after a tab switch ---- */
  function onSubtabClick(e) {
    if (!on()) return;
    const b = e.target.closest && e.target.closest('#reqTabs .subtab,#resTabs .subtab,.foot-tabs [data-foot]');
    if (!b) return;
    const panel = b.closest('#reqTabs') ? $q('#reqPanel') : b.closest('#resTabs') ? $q('#resPanel') : $q('#footBody');
    if (!panel) return;
    requestAnimationFrame(() => { panel.classList.remove('o-enter'); void panel.offsetWidth; panel.classList.add('o-enter'); setTimeout(() => panel.classList.remove('o-enter'), 320); });
  }
  /* ---- status pill pulses once per new response ---- */
  let lastStat = '';
  function pulseStatus() {
    const pill = $q('#resStat .pill'); if (!pill) { lastStat = ''; return; }
    const sig = pill.textContent + '|' + (($q('#resStat b') || {}).textContent || '');
    if (sig === lastStat) return;
    const first = !lastStat; lastStat = sig;
    if (first && !on()) return;
    pill.classList.remove('o-pulse'); void pill.offsetWidth; pill.classList.add('o-pulse');
    const rp = $q('#resPanel');
    if (rp && !document.documentElement.classList.contains('o-lite')) { rp.classList.remove('o-arrive'); void rp.offsetWidth; rp.classList.add('o-arrive'); setTimeout(() => rp.classList.remove('o-arrive'), 800); }
  }

  let queued = false;
  function refresh() {
    queued = false;
    try { ensureStyle(); bootCheck(); if (!on()) { stopSkyMotion(); syncSidebarWidth(); renderCrumbs(); $all('.o-ink').forEach(x => x.remove()); $all('.o-inked').forEach(x => x.classList.remove('o-inked')); return; } ensureSky(); syncModal(); labelRail(); ensureTagline(); renderCrumbs(); footState(); placeInk($q('#reqTabs')); placeInk($q('#resTabs')); setTabGap(); syncSidebarWidth(); ensureSpots(); syncOrbitFlags(); pulseStatus(); syncSkyMotion(); }
    catch (err) { console.warn('[AEW orbit theme]', err); }
  }
  function schedule() { if (!queued) { queued = true; requestAnimationFrame(refresh); } }
  function boot() {
    ensureStyle(); refresh();
    (window.AEWDom?window.AEWDom.observe(schedule,{scope:'body',attributeFilter:['class']}):new MutationObserver(schedule).observe(document.body,{ childList: true, subtree: true, attributes: true, attributeFilter: ['class'] }));   // V102: via AEWDom
    new MutationObserver(schedule).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    addEventListener('resize', schedule);
    document.addEventListener('pointerdown', onBusyDown, { capture: true, passive: true });
    document.addEventListener('pointermove', onBusyMove, { capture: true, passive: true });
    document.addEventListener('pointerup', onBusyUp, { capture: true, passive: true });
    document.addEventListener('pointercancel', onBusyUp, { capture: true, passive: true });
    document.addEventListener('dragstart', () => { if (on()) { clearTimeout(busyTimer); setBusy(true); } }, true);   // native drag & drop (tree items) fires no pointermove
    document.addEventListener('dragend', () => busyFor(300), true);
    document.addEventListener('drop', () => busyFor(300), true);
    document.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerdown', ripple, true);
    document.documentElement.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('click', onSubtabClick, true);
    document.addEventListener('click', () => { if (on() && !busy) syncSkyMotion(); }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
