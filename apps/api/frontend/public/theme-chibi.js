/* V79/V81 — "Chibi 3D" theme.
 *
 * Layout and behaviour come from the Orbit theme (floating cards, labelled navigation rail,
 * breadcrumb above the URL bar, request-tab gap, sliding sub-tab ink). V81 replaces the old
 * V79 pastel and V80 clean layers with one light "Studio" layer: #f3f5f9 page, white cards,
 * pink primary, navy secondary buttons and dark code surfaces, plus a chibi fox logo and mascot.
 * Everything is scoped to html[data-theme="chibi"], so the other themes are untouched; existing
 * features keep their own DOM and handlers — this file only restyles them and adds decorative,
 * read-only elements (rail labels, breadcrumb, tagline).
 */
(function () {
  'use strict';
  if (window.__AEW_THEME_CHIBI__) return;
  window.__AEW_THEME_CHIBI__ = true;

  const T = 'html[data-theme="chibi"]';
  const S = 'html[data-theme="chibi"]:not(#aew-chibi-k):not(#aew-chibi-k2)';   /* V81: studio layer — two :not(#id) add two ids of specificity, so it outranks every base ${T} rule */
  const $q = (s, r) => (r || document).querySelector(s);
  const $all = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const on = () => document.documentElement.getAttribute('data-theme') === 'chibi';

  /* Shared surfaces. --c-glass: floating panel · --c-card: card inside a panel ·
     --c-rim: 1px border drawn as a gradient (cool top-left → amber bottom-right). */
  const css = `
.chibi-tagline,.chibi-crumbs,#chibiSky{display:none}
${T}{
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
  --c-grain:url("/theme-chibi-grain.webp?v=69");   /* V68: pre-rendered noise tile — an SVG feTurbulence filter re-rasterised on repaints */
  --c-card-body:rgba(15,23,39,.90);
  --c-field:rgba(7,12,23,.78);
  --c-field-edge:rgba(148,163,184,.18);
}
/* ---------- backdrop ---------- */
${T} body{background:transparent!important}
${T} .studic-ambient{display:none!important}
${T} #chibiSky{display:block;position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;background:radial-gradient(120% 90% at 50% 40%,#120d0a 0%,#090d17 36%,#050812 70%,#02040a 100%)}
${T} #chibiSky .cs-galaxy{position:absolute;inset:-18%;background:url("/theme-chibi-galaxy.webp") center/cover no-repeat;opacity:.98;filter:saturate(1.16) hue-rotate(-8deg);will-change:transform,opacity;
  animation:chibiDrift 30s ease-in-out infinite alternate,chibiGalaxyPulse 7s ease-in-out infinite alternate}
${T} #chibiSky .cs-stars{position:absolute;inset:-14%;background:url("/theme-chibi-stars.webp") 0 0/1024px 1024px repeat;filter:brightness(1.4) contrast(1.16) sepia(.08);will-change:transform,opacity;
  animation:chibiTwinkle 1.7s ease-in-out infinite alternate,chibiParallax 42s linear infinite}
${T} #chibiSky .cs-stars.cs-b{background-size:720px 720px;background-position:333px 211px;opacity:.94;animation-duration:1.35s,58s;animation-delay:-.9s,-20s}
${T} #chibiSky .cs-fintech{position:absolute;inset:0;overflow:hidden;opacity:.9}
${T} #chibiSky .cs-fin-grid{position:absolute;inset:-8% -6% auto -6%;height:78%;border-radius:50%;border:1px solid rgba(92,156,255,.08);transform:perspective(1200px) rotateX(73deg) translateY(12%);box-shadow:0 0 80px rgba(68,138,255,.05);animation:chibiGridSweep 18s linear infinite}
${T} #chibiSky .cs-fin-grid::before,${T} #chibiSky .cs-fin-grid::after{content:"";position:absolute;inset:0;border-radius:inherit}
${T} #chibiSky .cs-fin-grid::before{background:repeating-radial-gradient(circle at 50% 50%,rgba(255,181,93,.14) 0 1px,transparent 1px 42px)}
${T} #chibiSky .cs-fin-grid::after{background:repeating-linear-gradient(90deg,rgba(255,187,104,.1) 0 1px,transparent 1px 72px),repeating-linear-gradient(0deg,rgba(96,160,255,.08) 0 1px,transparent 1px 48px);opacity:.48}
${T} #chibiSky .cs-fin-radar{position:absolute;left:8%;top:10%;width:min(28vw,360px);height:min(28vw,360px);min-width:180px;min-height:180px;border-radius:50%;border:1px solid rgba(255,190,118,.14);box-shadow:0 0 40px rgba(255,156,74,.12),0 0 18px rgba(74,155,255,.08);animation:chibiRadarFloat 8s ease-in-out infinite alternate}
${T} #chibiSky .cs-fin-radar::before{content:"";position:absolute;inset:12%;border-radius:50%;border:1px dashed rgba(255,196,126,.18)}
${T} #chibiSky .cs-fin-radar::after{content:"";position:absolute;left:50%;top:50%;width:50%;height:2px;transform-origin:left center;background:linear-gradient(90deg,rgba(255,191,110,.98),rgba(104,185,255,.32),rgba(104,185,255,0));box-shadow:0 0 16px rgba(255,176,92,.42);animation:chibiRadarSweep 4.2s linear infinite}
${T} #chibiSky .cs-data-ring{position:absolute;border-radius:50%;border:1px dashed rgba(255,183,100,.18);box-shadow:0 0 32px rgba(255,154,84,.08),0 0 18px rgba(49,121,236,.06)}
${T} #chibiSky .cs-data-ring.dr1{left:11%;bottom:16%;width:min(20vw,260px);height:min(20vw,260px);min-width:140px;min-height:140px;animation:chibiDataSpin 10s linear infinite}
${T} #chibiSky .cs-data-ring.dr2{left:28%;top:12%;width:min(13vw,170px);height:min(13vw,170px);min-width:110px;min-height:110px;animation:chibiDataSpin 7s linear infinite reverse}
${T} #chibiSky .cs-data-node{position:absolute;width:10px;height:10px;border-radius:50%;background:radial-gradient(circle,#fff6e9 0,#ffc979 38%,#ff8b34 66%,#2f6ac5 100%);box-shadow:0 0 16px rgba(255,183,97,.72),0 0 10px rgba(115,191,255,.32);animation:chibiNodePulse 2.2s ease-in-out infinite alternate}
${T} #chibiSky .cs-data-node.n1{left:8%;top:46%}
${T} #chibiSky .cs-data-node.n2{right:12%;top:24%;animation-delay:-.7s}
${T} #chibiSky .cs-data-node.n3{left:54%;bottom:-5px;animation-delay:-1.1s}
${T} #chibiSky .cs-data-node.n4{left:-2px;top:46%;animation-delay:-.4s}
${T} #chibiSky .cs-data-node.n5{right:20%;bottom:6%;animation-delay:-1.2s}
${T} #chibiSky .cs-data-node.n6{left:40%;top:-3px;animation-delay:-.9s}
${T} #chibiSky .cs-planets{position:absolute;inset:0;overflow:hidden;will-change:transform;animation:chibiPlanetField 22s linear infinite}
${T} #chibiSky .cs-planet{position:absolute;border-radius:50%;box-shadow:inset -18px -20px 32px rgba(0,0,0,.52),inset 10px 9px 22px rgba(255,255,255,.12),0 0 34px rgba(64,154,255,.13);opacity:.94}
${T} #chibiSky .cs-planet::after{display:none;content:"";position:absolute;left:-24%;right:-24%;top:46%;height:13%;border:1px solid rgba(181,211,255,.32);border-radius:50%;transform:rotate(-17deg);box-shadow:0 0 14px rgba(93,173,255,.16)}
${T} #chibiSky .cs-planet.p1{width:94px;height:94px;left:4.5%;top:11%;background:radial-gradient(circle at 35% 33%,#eaf7ff 0 7%,#7ab4ff 20%,#2d6cad 36%,#245445 56%,#16324e 74%,#0d172a 100%);animation:chibiPlanetBob 4.8s ease-in-out infinite alternate}
${T} #chibiSky .cs-planet.p2{width:60px;height:60px;right:7%;top:19%;background:radial-gradient(circle at 35% 30%,#fff0c7 0 10%,#dda66a 28%,#93573d 57%,#24140e 100%);animation:chibiPlanetBob 3.9s ease-in-out -2s infinite alternate}
${T} #chibiSky .cs-planet.p3{width:44px;height:44px;right:20%;bottom:13%;background:radial-gradient(circle at 33% 30%,#e8fbff 0 12%,#7bd6f4 31%,#3484c6 56%,#122845 100%);animation:chibiPlanetBob 3.3s ease-in-out -3s infinite alternate}
${T} #chibiSky .cs-planet.p4{width:70px;height:70px;left:16%;bottom:9%;background:radial-gradient(circle at 34% 28%,#ffd8c8 0 8%,#eb8b5f 28%,#a24a31 58%,#341712 100%);animation:chibiPlanetBob 4.1s ease-in-out -1.2s infinite alternate}
${T} #chibiSky .cs-planet.p5{width:92px;height:92px;right:34%;top:7%;background:radial-gradient(circle at 34% 30%,#fff3d8 0 8%,#e1c295 22%,#ad8758 40%,#73563a 58%,#34261b 82%,#17110d 100%);animation:chibiPlanetBob 4.8s ease-in-out -2.8s infinite alternate}
${T} #chibiSky .cs-planet.p5::after{display:block;left:-38%;right:-38%;top:41%;height:19%;border:2px solid rgba(238,219,174,.52);transform:rotate(-14deg);box-shadow:0 0 18px rgba(250,216,168,.18)}
${T} #chibiSky .cs-planet.p6{width:56px;height:56px;left:36%;top:7%;background:radial-gradient(circle at 33% 30%,#d4ecff 0 8%,#78b7ff 24%,#396bcc 52%,#132349 100%);animation:chibiPlanetBob 3.5s ease-in-out -1.6s infinite alternate}
${T} #chibiSky .cs-planet.p7{width:28px;height:28px;left:48%;bottom:8%;background:radial-gradient(circle at 35% 35%,#f1f4f9 0 10%,#cbd4df 38%,#687a91 70%,#18202c 100%);animation:chibiPlanetBob 2.9s ease-in-out -2.1s infinite alternate}
${T} #chibiSky .cs-finance-chibi{position:absolute;left:50%;top:50%;width:min(78vw,1080px);height:min(52vw,720px);transform:translate(-50%,-50%) rotate(-8deg);border:1px solid rgba(255,196,123,.16);border-radius:50%;box-shadow:0 0 86px rgba(255,160,88,.08),0 0 40px rgba(55,120,220,.05);animation:chibiFinanceSpin 32s linear infinite}
${T} #chibiSky .cs-finance-chibi::before,${T} #chibiSky .cs-finance-chibi::after{content:"";position:absolute;border-radius:50%;background:#ffd39f;box-shadow:0 0 14px rgba(255,181,98,.85)}
${T} #chibiSky .cs-finance-chibi::before{width:7px;height:7px;left:13%;top:17%}
${T} #chibiSky .cs-finance-chibi::after{width:6px;height:6px;right:17%;bottom:19%;background:#9fc7ff;box-shadow:0 0 14px rgba(105,171,255,.78)}
${T} #chibiSky .cs-solar{position:absolute;right:3.5%;top:4.5%;width:min(42vw,560px);height:min(42vw,560px);min-width:300px;min-height:300px;opacity:.98;will-change:transform;animation:chibiSolarDrift 10s ease-in-out infinite alternate}
${T} #chibiSky .cs-sun{position:absolute;left:50%;top:50%;width:98px;height:98px;border-radius:50%;transform:translate(-50%,-50%);background:radial-gradient(circle at 35% 35%,#fffdf2 0 10%,#ffe7a5 22%,#ffc35f 44%,#ff8d2d 68%,#b03a0b 100%);box-shadow:0 0 42px rgba(255,202,105,.76),0 0 116px rgba(255,133,39,.48),0 0 176px rgba(255,200,114,.36);animation:chibiSunPulse 1.9s ease-in-out infinite alternate}
${T} #chibiSky .cs-sun::before{content:"";position:absolute;inset:-26px;border-radius:50%;background:radial-gradient(circle,rgba(255,193,85,.3),rgba(255,165,67,.1) 48%,transparent 72%)}
${T} #chibiSky .cs-solar-ring{position:absolute;left:50%;top:50%;border:1px solid rgba(255,210,145,.22);border-radius:50%;transform:translate(-50%,-50%)}
${T} #chibiSky .cs-solar-ring.r1{width:144px;height:144px;animation:chibiSolarSpin 5.3s linear infinite}
${T} #chibiSky .cs-solar-ring.r2{width:214px;height:214px;animation:chibiSolarSpin 8.2s linear infinite reverse}
${T} #chibiSky .cs-solar-ring.r3{width:292px;height:292px;animation:chibiSolarSpin 12s linear infinite}
${T} #chibiSky .cs-solar-ring.r4{width:382px;height:382px;animation:chibiSolarSpin 16s linear infinite reverse}
${T} #chibiSky .cs-solar-ring.r5{width:470px;height:470px;animation:chibiSolarSpin 21s linear infinite}
${T} #chibiSky .cs-solar-ring.r6{width:540px;height:540px;animation:chibiSolarSpin 26s linear infinite reverse}
${T} #chibiSky .cs-chibier{position:absolute;left:50%;top:50%;border-radius:50%;transform:translate(-50%,-50%);box-shadow:inset -10px -12px 16px rgba(0,0,0,.45),inset 7px 7px 12px rgba(255,255,255,.12),0 0 18px rgba(255,255,255,.16)}
${T} #chibiSky .cs-solar-ring.r1 .cs-chibier{width:14px;height:14px;top:-1px;background:radial-gradient(circle at 35% 35%,#ffefd2 0 22%,#d8a86c 50%,#7f5231 78%,#261509 100%)}
${T} #chibiSky .cs-solar-ring.r2 .cs-chibier{width:20px;height:20px;top:-2px;background:radial-gradient(circle at 35% 35%,#ffe5b4 0 20%,#d89b4a 42%,#7a4526 74%,#23150d 100%)}
${T} #chibiSky .cs-solar-ring.r3 .cs-chibier{width:24px;height:24px;top:-4px;background:radial-gradient(circle at 35% 35%,#dff4ff 0 18%,#6ab2ff 38%,#2960a0 66%,#0d2144 100%)}
${T} #chibiSky .cs-solar-ring.r3 .cs-chibier::after{content:"";position:absolute;width:8px;height:8px;border-radius:50%;right:-10px;top:7px;background:radial-gradient(circle,#f1f6ff 0,#95bfff 48%,#24466c 100%);box-shadow:0 0 8px rgba(188,214,255,.35)}
${T} #chibiSky .cs-solar-ring.r4 .cs-chibier{width:18px;height:18px;top:-3px;background:radial-gradient(circle at 35% 35%,#ffd1bd 0 20%,#e07b56 42%,#863624 70%,#28110d 100%)}
${T} #chibiSky .cs-solar-ring.r5 .cs-chibier{width:36px;height:36px;top:-6px;background:radial-gradient(circle at 35% 35%,#ffefca 0 14%,#d0ad7b 26%,#8f6a43 52%,#403122 76%,#15110d 100%)}
${T} #chibiSky .cs-solar-ring.r5 .cs-chibier::after{content:"";position:absolute;left:-10px;right:-10px;top:14px;height:8px;border-radius:50%;border:1.5px solid rgba(232,214,173,.45);transform:rotate(-18deg);box-shadow:0 0 12px rgba(232,214,173,.18)}
${T} #chibiSky .cs-solar-ring.r6 .cs-chibier{width:26px;height:26px;top:-4px;background:radial-gradient(circle at 35% 35%,#dff8ff 0 15%,#76b9ff 34%,#3d67c7 60%,#132246 100%)}
${T} #chibiSky .cs-solar-ring.r6 .cs-chibier::before{content:"";position:absolute;inset:4px;border-radius:50%;border:1px dashed rgba(210,228,255,.22)}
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
${T} #chibiSky :is(.cs-galaxy,.cs-stars,.cs-par,.cs-par-1,.cs-par-2,.cs-fin-grid,.cs-fin-radar,.cs-data-ring,.cs-planets,.cs-finance-chibi,.cs-solar,.cs-solar-ring,.cs-data-node,.cs-sun,.cs-planet){animation:none!important;transition:none!important}
@media (prefers-reduced-motion:reduce){${T} #chibiSky .cs-galaxy,${T} #chibiSky .cs-stars,${T} #chibiSky .cs-fintech,${T} #chibiSky .cs-fin-grid,${T} #chibiSky .cs-fin-radar,${T} #chibiSky .cs-data-ring,${T} #chibiSky .cs-planets,${T} #chibiSky .cs-solar,${T} #chibiSky .cs-solar-ring{animation:none!important}}
${T} #root{background:transparent!important;padding:12px 14px 12px 12px;gap:10px;position:relative;z-index:1}
${T} .body{background:transparent!important;gap:0;overflow:visible!important}
${T} .main{background:transparent!important}
${T} .request-workspace{background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0) 90px),rgba(9,14,26,.52) padding-box,var(--c-rim) border-box!important;
  border:1px solid transparent!important;border-radius:26px!important;padding:10px 12px 12px!important;box-shadow:var(--c-bevel),var(--c-lift)!important;
  -webkit-backdrop-filter:blur(14px) saturate(130%);backdrop-filter:blur(14px) saturate(130%)}
${T} .pane-res{box-shadow:var(--c-bevel),0 14px 36px rgba(0,0,0,.4)!important}

/* ---------- floating glass panels (with rim light) ---------- */
${T} .topbar,${T} .left-rail,${T} .side-body,${T} .right-rail,${T} .footbar,
${T} .chibi-card,${T} .pane-res{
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
  background:rgba(8,13,25,.72)!important;border:1px solid var(--c-edge)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.04),inset 0 -8px 18px rgba(0,0,0,.25)!important;color:var(--fg3)!important}
${T} .command-hint:hover{border-color:rgba(255,138,48,.45)!important}
${T} .command-hint>span{font-size:0!important;flex:1;text-align:left}
${T} .command-hint>span::after{content:"Search requests, collections, or APIs\\2026";font-size:14px;color:var(--fg3);display:block!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${T} .command-hint>span{min-width:0;overflow:hidden}
${T} .studic-identity small,${T} .studic-identity b{white-space:nowrap}
${T} .command-hint kbd{margin-left:auto;background:rgba(255,255,255,.06)!important;border:1px solid var(--c-edge)!important;border-radius:6px!important;color:var(--fg2)!important;padding:2px 7px!important}
${T} .studic-identity,${T} .envbar{border-radius:12px!important;background:rgba(19,28,46,.8)!important;border:1px solid var(--c-edge)!important;box-shadow:var(--c-bevel)!important}
${T} .studic-identity{padding:4px 12px 4px 8px!important}
${T} .identity-chibi{background:rgba(43,212,107,.12)!important;border-color:rgba(43,212,107,.4)!important}
${T} .identity-chibi i{background:var(--ok)!important;box-shadow:0 0 10px var(--ok)!important}
${T} .studic-identity small,${T} .env-caption{color:var(--fg3)!important;letter-spacing:.06em}
${T} .offline-toggle{border-radius:12px!important;background:rgba(19,28,46,.6)!important;border:1px solid var(--c-edge)!important}
${T} .topbar .iconbtn{width:38px!important;height:38px!important;border-radius:12px!important;color:#c9d4e5!important}
${T} .topbar .iconbtn:hover{background:rgba(255,255,255,.06)!important;color:#fff!important}
${T} .bell-badge{background:var(--accent)!important;box-shadow:0 0 0 2px #0f1727,0 0 10px rgba(255,122,26,.7)!important}
${T} .acct-avatar{box-shadow:0 0 0 2px rgba(255,255,255,.15),0 0 0 4px rgba(255,122,26,.25)!important}

/* ---------- navigation rail (labelled, like a dock) ---------- */
${T} #leftSidebar{background:transparent!important;gap:10px;overflow:visible!important;min-width:86px!important;position:relative}
${T} .left-rail{width:76px!important;min-width:76px!important;padding:10px 6px 12px!important;gap:6px!important;height:calc(100% - 104px);align-self:flex-start}
${T} .left-rail .rail-cap{width:42px!important;height:42px!important;border-radius:12px!important;margin:2px 0 8px;background:var(--c-orange-grad)!important;color:#fff!important;font-weight:800;box-shadow:0 6px 18px rgba(255,122,26,.35),inset 0 1px 0 rgba(255,255,255,.35)!important}
${T} .left-rail>button{width:64px!important;height:60px!important;border-radius:14px!important;display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:5px;color:#aab6c9!important;transition:background .15s,color .15s}
${T} .left-rail>button svg{width:21px;height:21px}
${T} .left-rail>button::after{content:attr(data-chibi-label);font:500 11px/1.1 var(--sans);letter-spacing:.01em;max-width:62px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${T} .left-rail>button:hover{background:rgba(255,255,255,.05)!important;color:#fff!important}
${T} .left-rail>button.active{color:#e45aa1!important;background:linear-gradient(180deg,rgba(255,122,26,.30),rgba(255,122,26,.10))!important;box-shadow:inset 0 1px 0 rgba(255,190,130,.35),inset 0 0 0 1px rgba(255,138,48,.45),0 8px 22px rgba(255,122,26,.22)!important}
${T} .left-rail>button.active::before{display:none!important}
${T} .chibi-tagline{display:block;position:absolute;left:4px;bottom:0;width:84px;pointer-events:none;font:600 15px/1.2 var(--sans);color:#e9eff9;letter-spacing:-.01em;text-shadow:0 2px 12px rgba(0,0,0,.6)}
${T} .chibi-tagline b{display:block;color:var(--accent);font-weight:800}
${T} .side-body{margin-left:0;padding:10px 8px!important;overflow:auto}
${T} .side-head{flex-wrap:nowrap!important;white-space:nowrap;gap:8px;padding:6px 6px 10px!important;font-size:14px!important;font-weight:600!important;color:#f2f6fc!important;text-transform:none!important;letter-spacing:0!important;border-bottom:1px solid var(--c-edge);margin-bottom:8px}
${T} .side-head>span:first-child::before{content:"";display:inline-block;width:16px;height:14px;margin-right:9px;vertical-align:-2px;background:var(--accent);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'/%3E%3C/svg%3E") center/contain no-repeat}
${T} .side-search{margin:0 4px 10px!important;border-radius:10px!important;background:rgba(8,13,25,.7)!important;border:1px solid var(--c-edge)!important;height:36px}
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
  background:radial-gradient(160px 46px at 0 0,rgba(255,122,26,.22),transparent 70%),linear-gradient(180deg,rgba(255,255,255,.09),rgba(255,255,255,.02) 24px,rgba(255,255,255,0) 25px),var(--c-card-top)!important;
  color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 1px 1px 0 rgba(255,150,70,.35),-8px -8px 22px -12px rgba(255,122,26,.75)!important}
${T} .rtab.active .tname{font-weight:600}
${T} .rtab .dirty{width:9px!important;height:9px!important}
${T} .rtab.active:first-child::before{display:none!important}
${T} .request-workspace.c-first-active>.chibi-crumbs,${T} .request-workspace.c-first-active>#specialPane,${T} .request-workspace.c-first-active #specialPane{border-top-left-radius:0!important}
${T} .rtab.active::before,${T} .rtab.active::after{content:""!important;display:block!important;position:absolute!important;bottom:0!important;top:auto!important;width:14px!important;height:14px!important;border:0!important;opacity:1!important;box-shadow:none!important;pointer-events:none;
  background:radial-gradient(circle at 0 0,transparent 13.5px,var(--c-card-top) 14px)!important;left:-14px!important;right:auto!important;transform:none!important}
${T} .rtab.active::after{left:auto!important;right:-14px!important;background:radial-gradient(circle at 100% 0,transparent 13.5px,var(--c-card-top) 14px)!important}
${T} .rtab .meth{font-weight:700!important;font-size:11px!important}
${T} .rtab .dirty{background:var(--accent)!important;box-shadow:0 0 8px rgba(255,122,26,.8)!important}
${T} .newtab,${T} .tab-overflow-btn{width:38px!important;height:38px!important;margin-bottom:6px!important;border-radius:12px!important;background:var(--c-gloss-btn),rgba(15,23,39,.72)!important;border:1px solid var(--c-edge)!important;color:#c9d4e5!important;align-self:flex-end!important}
${T} .tab-overflow{align-self:flex-end;position:relative!important;z-index:80!important}
${T} .tab-overflow.open{z-index:120!important}
${T} .tab-overflow-menu{z-index:140!important;min-width:320px!important}
${T} .request-workspace,${T} .tabstrip{overflow:visible!important}

/* ---------- request card: breadcrumb + URL bar + tabs + editor ---------- */
${T} .chibi-crumbs,${T} .urlbar,${T} .resolved,${T} .pane-req{background:var(--c-card-body)!important;border-left:1px solid var(--c-edge)!important;border-right:1px solid var(--c-edge)!important;-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}
${T} .chibi-crumbs{display:flex;align-items:center;gap:16px;padding:18px 20px 8px;border-top:1px solid rgba(148,163,184,.2)!important;border-radius:var(--c-radius) var(--c-radius) 0 0;background:linear-gradient(180deg,var(--c-card-top),var(--c-card-body))!important;position:relative;z-index:1}
${T} .chibi-crumbs::before{content:"";position:absolute;inset:0;border-radius:var(--c-radius) var(--c-radius) 0 0;background:var(--c-streak);pointer-events:none}
${T} .chibi-crumbs .oc-ico{flex:none;width:34px;height:34px;border-radius:8px;display:grid;place-items:center;border:1px solid var(--c-edge);background:rgba(255,255,255,.03);color:#9fb0c8}
${T} .chibi-crumbs .oc-path{font-size:14.5px;color:#9fb0c8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${T} .chibi-crumbs .oc-path b{color:#f3f7fd;font-weight:700;font-size:16px}
${T} .chibi-crumbs .oc-path i{font-style:normal;margin:0 7px;color:#56657d}
${T} .chibi-crumbs .oc-desc{font-size:13px;color:#8b99af;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${T} .urlbar{padding:12px 16px 10px!important;gap:10px!important}
${T} .request-workspace:not(.c-has-crumbs) .urlbar{border-top:1px solid rgba(255,255,255,.12)!important;border-radius:var(--c-radius) var(--c-radius) 0 0}
${T} .urlwrap{height:50px!important;border-radius:12px!important;background:rgba(8,13,25,.72)!important;border:1px solid var(--c-edge)!important;box-shadow:inset 0 2px 10px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.03)!important}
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
  background:var(--c-gloss-btn),var(--c-orange-grad)!important;box-shadow:inset 0 1px 0 rgba(255,230,200,.55),inset 0 -2px 0 rgba(150,50,0,.35),0 10px 28px rgba(255,110,20,.45),0 0 0 1px rgba(255,122,26,.25)!important;text-shadow:0 1px 1px rgba(120,40,0,.4);
  -webkit-box-reflect:below 4px linear-gradient(transparent 58%,rgba(255,255,255,.18))}
${T} #send:hover{filter:brightness(1.07)}
${T} #send:active{transform:translateY(1px)}
${T} .urlbar .btn:not(#send):not(.primary),${T} .urlbar .iconbtn{height:40px!important;border-radius:11px!important;background:var(--c-gloss-btn),rgba(22,32,52,.85)!important;border:1px solid var(--c-edge)!important;box-shadow:var(--c-bevel)!important;color:#dbe4f2!important}
${T} .resolved{padding:0 18px 6px!important;height:auto!important;min-height:0}
${T} .resolved input.env-inline{background:rgba(45,212,191,.08)!important;border:1px solid rgba(45,212,191,.35)!important;border-radius:8px!important;box-shadow:none!important;height:24px}
${T} .pane-req{border-bottom:1px solid var(--c-edge)!important;border-radius:0 0 var(--c-radius) var(--c-radius)!important;box-shadow:0 22px 50px rgba(0,0,0,.45)!important;margin:0!important;padding:0 6px 8px}
${T} .splitter{height:12px!important;background:transparent!important;border:0!important}
${T} .splitter::after{background:transparent!important}
${T} .splitter::before{content:"";width:54px;height:4px;border-radius:4px;background:rgba(148,163,184,.28);box-shadow:inset 0 1px 0 rgba(255,255,255,.1)}
${T} .splitter:hover::before{background:var(--accent);box-shadow:0 0 12px rgba(255,122,26,.6)}

/* sub tabs: underline style (request + response) */
${T} #reqTabs,${T} #resTabs{gap:14px!important;border-bottom:1px solid var(--c-edge)!important;padding:0 14px!important}
${T} #reqTabs{overflow-x:auto!important;overflow-y:hidden!important;scrollbar-width:none!important;-ms-overflow-style:none!important;scrollbar-gutter:auto!important}
${T} #reqTabs::-webkit-scrollbar{width:0!important;height:0!important;display:none!important}
${T} #reqTabs .subtab{font-size:15px!important}
${T} #reqTabs .subtab .cnt{text-shadow:0 0 10px rgba(43,212,107,.6)}
${T} #reqTabs .subtab,${T} #resTabs .subtab{height:48px!important;padding:0 16px!important;border-radius:0!important;background:transparent!important;border:0!important;box-shadow:none!important;color:#a9b6c9!important;font-size:14px!important;position:relative}
${T} #reqTabs .subtab:hover,${T} #resTabs .subtab:hover{color:#fff!important}
${T} #reqTabs .subtab.active,${T} #resTabs .subtab.active{color:#fff!important;font-weight:600}
${T} #reqTabs .subtab.active::after,${T} #resTabs .subtab.active::after{content:"";position:absolute;left:6px;right:6px;bottom:-1px;height:3px;border-radius:3px;background:linear-gradient(90deg,#a98cff,#ff6a0f);box-shadow:0 0 14px rgba(255,122,26,.85),0 0 4px rgba(255,160,90,.9)}
${T} .subtab .cnt{color:var(--ok)!important;background:transparent!important;font-weight:600}
${T} .subtabs .subtab{border-radius:9px!important}
${T} .subtabs .subtab.active{background:rgba(255,255,255,.07)!important;box-shadow:inset 0 0 0 1px var(--c-edge)!important}

/* tables */
${T} .pane-req>#reqPanel{margin:12px 14px 14px!important;padding:14px 14px 16px!important;border:1px solid rgba(148,163,184,.12)!important;border-radius:18px!important;
  background:linear-gradient(180deg,rgba(255,255,255,.03),rgba(255,255,255,0) 44px),rgba(6,10,20,.38)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.04),inset 0 10px 30px rgba(0,0,0,.18)!important}
${T} #reqPanel>.side-head{background:transparent!important;border:0!important;margin:0 0 10px!important;padding:0 2px!important;font-size:16px!important;font-weight:600!important;text-transform:capitalize!important;color:#e3eaf5!important;letter-spacing:0!important}
${T} #reqPanel>.side-head::before{display:none!important}
${T} table.kv,${T} .kv-table,${T} .t-inline-table{border-collapse:separate!important;border-spacing:0!important;border:1px solid var(--c-edge)!important;border-radius:12px!important;overflow:hidden;background:rgba(8,13,25,.35)!important}
${T} table.kv th{background:rgba(255,255,255,.035)!important;color:#aab7ca!important;font-weight:500!important;font-size:13px!important;height:38px;border-color:var(--c-edge)!important}
${T} table.kv td{border-color:var(--c-edge)!important;height:34px}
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
${T} .res-head{min-height:56px;padding:0 10px!important;border-bottom:1px solid var(--c-edge)!important;background:transparent!important}
${T} #resTabs{border-bottom:0!important}
${T} #resStat .pill{background:rgba(43,212,107,.12)!important;border:1px solid rgba(43,212,107,.35)!important;padding:5px 12px 5px 10px!important}
${T} #resStat .pill::before{content:"";display:inline-block;width:9px;height:9px;border-radius:50%;background:currentColor;margin-right:7px;box-shadow:0 0 10px currentColor;vertical-align:0}
${T} #resStat{color:#c5d0e0!important;font-size:13px!important}
${T} #resStat b{color:#fff!important}
${T} .res-toolbar{border-bottom:0!important;padding:10px 14px!important;background:transparent!important}
${T} .viewsel{background:rgba(8,13,25,.7)!important;border:1px solid var(--c-edge)!important;border-radius:11px!important;padding:3px!important}
${T} .viewsel button{border-radius:8px!important;height:32px;padding:0 16px!important;color:#a9b6c9!important;font-size:13px!important}
${T} .viewsel button.active{background:var(--c-gloss-btn),linear-gradient(180deg,rgba(55,70,100,.9),rgba(35,48,74,.9))!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 2px 6px rgba(0,0,0,.35)!important}
${T} #resPanel .code,${T} #resPanel pre,${T} .res-body,${T} #resPanel > .res-tree{background:rgba(6,10,20,.55)!important;border:1px solid var(--c-edge)!important;border-radius:12px!important}
${T} .code .ln,${T} .code .gutter,${T} .line-no{color:#4f5e76!important}
${T} .aew-dock,${T} #aewTestDock{background:rgba(12,19,33,.9)!important;border-left:1px solid var(--c-edge)!important}

/* ---------- buttons, inputs, menus ---------- */
${T} .btn,${T} button.mini{border-radius:10px!important;background:var(--c-gloss-btn),rgba(24,35,57,.85)!important;border:1px solid var(--c-edge)!important;color:#dbe4f2!important;box-shadow:var(--c-bevel)!important}
${T} .btn:hover,${T} button.mini:hover{background:rgba(34,48,76,.95)!important;color:#fff!important}
${T} .btn.primary,${T} button.primary,${T} .mini.on{background:var(--c-gloss-btn),var(--c-orange-grad)!important;border-color:rgba(255,190,130,.55)!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,230,200,.5),0 6px 18px rgba(255,110,20,.35)!important}
${T} .linkbtn{color:var(--accent)!important}
${T} .side-head :is(.linkbtn[data-aew-ico],#importCol,#flowSidebarImport,#newCol,#envSidebarAdd,#flowSidebarAdd,#knowledgeSidebarAdd){color:#c9d4e5!important;background:var(--c-gloss-btn),rgba(22,32,52,.85)!important;border:1px solid var(--c-edge)!important;box-shadow:var(--c-bevel)!important}
${T} .side-head :is(.linkbtn[data-aew-ico],#importCol,#flowSidebarImport,#newCol,#envSidebarAdd,#flowSidebarAdd,#knowledgeSidebarAdd):hover{color:#ffb070!important;border-color:rgba(255,138,48,.55)!important;box-shadow:0 0 14px rgba(255,122,26,.3),var(--c-bevel)!important}
${T} #resMenu:hover{color:#ffb070!important}
${T} :is(input.field,input.inp,.inp,select.sel,select.field,.cselect-btn,#envButton,.srch,textarea.raw,textarea.field,.side-search,.modal input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.modal select:not(:where([data-aew-plain])),.modal textarea:not(:where([data-aew-plain])),.engineering-overlay input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea,#specialPane input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),#specialPane select,#aewTestDock input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),#aewTestDock textarea){
  background:linear-gradient(180deg,rgba(0,0,0,.18),rgba(255,255,255,.012)),var(--c-field)!important;border:1px solid var(--c-field-edge)!important;border-radius:10px!important;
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
  background:linear-gradient(180deg,rgba(24,34,55,.97),rgba(14,21,36,.97)) padding-box,var(--c-rim) border-box!important;border:1px solid transparent!important;border-radius:14px!important;box-shadow:0 24px 60px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.06)!important;-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px)}
${T} .method-option,${T} .cselect-opt,${T} .theme-opt{border-radius:9px!important}
${T} .method-option:hover,${T} .cselect-opt:hover,${T} .theme-opt:hover{background:rgba(255,255,255,.06)!important}
${T} .theme-opt.active{background:rgba(255,122,26,.14)!important}
${T} input[type="checkbox"]:checked{background:#3b82f6!important;border-color:#3b82f6!important}

/* ---------- modal / overlays ---------- */
${T} .overlay{background:rgba(3,6,14,.62)!important;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
${T} .modal,${T} .cmdk,${T} .engineering-overlay>div:first-child,${T} #aewProModal>div,${T} .aew-help>div{
  background:linear-gradient(180deg,rgba(22,31,50,.97),rgba(11,17,30,.97)) padding-box,var(--c-rim) border-box!important;border:1px solid transparent!important;border-radius:20px!important;
  box-shadow:0 40px 110px rgba(0,0,0,.7),inset 0 1px 0 rgba(255,255,255,.07)!important}
${T} .modal .mhead,${T} .modal-head,${T} .modal header{border-bottom:1px solid var(--c-edge)!important}
${T} .modal .mfoot,${T} .modal-foot,${T} .modal footer{border-top:1px solid var(--c-edge)!important;background:rgba(255,255,255,.02)!important}

/* ---------- right rail ---------- */
${T} .right-sidebar{background:transparent!important;border:0!important;margin-left:10px;overflow:visible!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;min-width:56px!important}
${T} .right-rail{width:56px!important;min-width:56px!important;padding:10px 0!important;gap:6px!important}
${T} .right-rail button{width:40px!important;height:40px!important;border-radius:12px!important;color:#aab6c9!important}
${T} .right-rail button:hover{background:rgba(255,255,255,.06)!important;color:#fff!important}
${T} .right-rail button.active{color:#e45aa1!important;background:rgba(255,122,26,.16)!important;box-shadow:inset 0 0 0 1px rgba(255,138,48,.4)!important}
${T} .rail-chibi{background:var(--c-orange-grad)!important;border-radius:12px!important;color:#fff!important}
${T} .right-sidebar.open{background:var(--c-glass)!important;border-radius:var(--c-radius)!important}
${T} .side-splitter,${T} .right-splitter{width:10px!important;background:transparent!important;border:0!important}

/* ---------- console footer ---------- */
${T} .footbar{margin-top:0;overflow:hidden;position:relative}
${T} .foot-drag{background:transparent!important}
${T} .foot-tabs{height:44px!important;padding:0 14px!important;gap:6px!important;border-bottom:1px solid var(--c-edge)}
${T} .foot-tabs>button[data-foot]{height:44px;padding:0 12px!important;color:#a9b6c9!important;font-size:13.5px;position:relative;background:transparent!important;border:0!important}
${T} .foot-tabs>button[data-foot].active{color:#fff!important;font-weight:600}
${T} .foot-tabs>button[data-foot].active::after{content:"";position:absolute;left:10px;right:10px;bottom:-1px;height:2px;border-radius:2px;background:var(--accent);box-shadow:0 0 12px rgba(255,122,26,.8)}
${T} .foot-body{background:transparent!important;font-family:var(--mono);font-size:12.5px}
${T} .foot-body .clog,${T} .foot-body .log-row,${T} .foot-body>div{border-color:rgba(148,163,184,.08)!important}
${T} .footbar::after{content:"\\201C Better APIs\\A build a brighter tomorrow.\\201D";white-space:pre;position:absolute;right:26px;bottom:14px;font:italic 500 12.5px/1.45 var(--sans);color:#aebbd0;opacity:.85;pointer-events:none;border-bottom:2px solid var(--accent);padding-bottom:4px}
${T} .footbar:not(.aew-chibi-tall)::after{display:none}

/* ---------- AI dock, flows, engineering, toasts, tooltips ---------- */
${T} .flow-toolbar-inner{background:var(--c-glass) padding-box,var(--c-rim) border-box!important;border:1px solid transparent!important;border-radius:16px!important;box-shadow:var(--c-lift)!important}
${T} #specialPane{background:var(--c-streak),linear-gradient(180deg,var(--c-card-top),rgba(10,16,29,.9) 140px)!important;border:1px solid rgba(148,163,184,.2)!important;border-radius:var(--c-radius)!important;overflow:hidden;box-shadow:var(--c-lift)!important}
${T} .flow-head{background:transparent!important;border-bottom:1px solid var(--c-edge)!important}
${T} .flow-settings{border-bottom:1px solid var(--c-edge)!important;background:transparent!important}
${T} .flow-canvas,${T} .fc-canvas{background-color:transparent!important;background-image:radial-gradient(rgba(148,163,184,.16) 1px,transparent 1px)!important;background-size:22px 22px!important}
${T} .aew-toast{background:linear-gradient(180deg,rgba(24,34,55,.97),rgba(14,21,36,.97))!important;border-color:var(--c-edge)!important;border-radius:14px!important}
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
  ${T} .chibi-tagline{display:none}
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
  ${T} .chibi-crumbs .oc-desc{display:none}
  ${T} .rtab{min-width:0}
}

/* ===================== V52.3 — "advanced" interaction layer ===================== */
@property --c-angle{syntax:'<angle>';inherits:false;initial-value:0deg}
@keyframes oAngle{to{--c-angle:360deg}}
@keyframes oSpin{to{transform:rotate(360deg)}}
@keyframes oScan{from{background-position:-40% 0}to{background-position:140% 0}}
@keyframes oSheen{from{transform:translateX(-120%) skewX(-18deg)}to{transform:translateX(220%) skewX(-18deg)}}
@keyframes oEnter{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes oPulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,currentColor 55%,transparent)}100%{box-shadow:0 0 0 14px transparent}}
@keyframes oLive{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.8)}}
@keyframes oShimmerText{from{background-position:200% 0}to{background-position:-200% 0}}

${T} .request-workspace{background:
    radial-gradient(640px circle at var(--mx,-999px) var(--my,-999px),rgba(255,170,100,.05),transparent 45%),
    linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0) 90px),var(--c-grain),var(--c-frame-tint,rgba(9,14,26,.52)) padding-box,
    radial-gradient(300px circle at var(--mx,-999px) var(--my,-999px),rgba(255,160,80,.75),transparent 60%) border-box,
    var(--c-rim) border-box!important;
  background-clip:padding-box,padding-box,padding-box,padding-box,border-box,border-box!important;
  background-size:auto,auto,160px 160px,auto,auto,auto!important}

/* crisp numerals everywhere numbers move */
${T} #resStat,${T} #resStat b,${T} .foot-body,${T} .rtab .meth,${T} .cnt,${T} .aew-last-run{font-variant-numeric:tabular-nums}

/* URL field + command palette: rotating light along the border while focused */
${T} .urlwrap:focus-within,${T} .cmdk-input:focus,${T} .cmdk input:focus{
  border-color:transparent!important;
  background:linear-gradient(rgba(7,12,23,.92),rgba(7,12,23,.92)) padding-box,
    conic-gradient(from var(--c-angle),rgba(255,122,26,.08),#ff78b6 12%,#ffe1ef 16%,#ff78b6 20%,rgba(148,163,184,.25) 38%,rgba(34,211,238,.35) 62%,rgba(148,163,184,.25) 80%,rgba(255,122,26,.08)) border-box!important;
  animation:oAngle 4.5s linear infinite;box-shadow:0 0 0 4px rgba(255,122,26,.10),0 0 28px rgba(255,122,26,.18),inset 0 2px 10px rgba(0,0,0,.35)!important}

/* Send: light sweep on hover, press depth */
${T} #send{position:relative;overflow:hidden;transition:transform .12s,filter .15s,box-shadow .2s}
${T} #send::after{content:"";position:absolute;top:-20%;bottom:-20%;left:0;width:38%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);transform:translateX(-120%) skewX(-18deg);pointer-events:none}
${T} #send:hover::after{animation:oSheen .9s cubic-bezier(.3,.6,.2,1)}
${T} #send:hover{box-shadow:inset 0 1px 0 rgba(255,230,200,.6),inset 0 -2px 0 rgba(150,50,0,.35),0 14px 36px rgba(255,110,20,.6),0 0 0 1px rgba(255,160,80,.5)!important}
${T} #send:active{transform:translateY(1px) scale(.985)}
${T} #cancelSend{height:48px!important;border-radius:12px!important;background:var(--c-gloss-btn),linear-gradient(180deg,#ff5f57,#d8342b)!important;border:1px solid rgba(255,160,150,.5)!important;color:#fff!important;box-shadow:0 10px 26px rgba(240,72,62,.4)!important}

/* AI actions: living gradient border */
${T} #aewAiDebug,${T} #aewAiTests{border-color:transparent!important;
  background:var(--c-gloss-btn),linear-gradient(rgba(20,29,48,.96),rgba(20,29,48,.96)) padding-box,conic-gradient(from var(--c-angle),#ff78b6,#c084fc,#22d3ee,#ff78b6) border-box!important;
  animation:oAngle 6s linear infinite}
${T} #aewAiDebug:hover,${T} #aewAiTests:hover{box-shadow:0 0 18px rgba(192,132,252,.35),0 0 8px rgba(255,122,26,.35)!important}

/* buttons, tabs, rail: lift + glow micrc-interactions */
${T} .btn,${T} button.mini,${T} .rtab,${T} .left-rail>button,${T} .right-rail button,${T} .topbar .iconbtn{transition:transform .14s cubic-bezier(.2,.8,.2,1),box-shadow .2s,background-color .2s,color .15s,filter .2s}
${T} .btn:hover:not(:disabled),${T} button.mini:hover:not(:disabled){transform:translateY(-1px);box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 8px 18px rgba(0,0,0,.35),0 0 0 1px rgba(255,160,80,.25)!important}
${T} .btn:active,${T} button.mini:active{transform:translateY(0) scale(.98)}
${T} .left-rail>button svg,${T} .right-rail button svg{transition:transform .2s cubic-bezier(.2,.8,.2,1),filter .2s}
${T} .left-rail>button:hover svg,${T} .right-rail button:hover svg{transform:translateY(-1px) scale(1.08);filter:drop-shadow(0 0 6px rgba(255,160,80,.55))}
${T} .left-rail>button.active svg{filter:drop-shadow(0 0 8px rgba(255,122,26,.8))}
${T} .rtab:not(.active):hover{background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,0) 20px),rgba(16,24,40,.92)!important;color:#fff!important}

/* sliding ink bar under the active sub-tab (replaces the per-tab underline) */
${T} #reqTabs,${T} #resTabs{position:relative}
${T} .c-inked>.subtab.active::after{display:none!important}
${T} .c-ink{position:absolute;bottom:-1px;left:0;height:3px;width:0;border-radius:3px;pointer-events:none;z-index:2;
  background:linear-gradient(90deg,#a98cff,#ff6a0f);box-shadow:0 0 14px rgba(255,122,26,.85),0 0 4px rgba(255,160,90,.9);
  transition:left .32s cubic-bezier(.2,.8,.2,1),width .32s cubic-bezier(.2,.8,.2,1)}
${T} .c-ink::after{content:"";position:absolute;left:50%;top:-10px;width:70%;height:12px;transform:translateX(-50%);background:radial-gradient(closest-side,rgba(255,140,60,.35),transparent);filter:blur(2px)}

/* panel content glides in when switching tabs */
${T} .c-enter>*{animation:oEnter .26s cubic-bezier(.2,.8,.2,1) both}

/* status pill: live dot + pulse when a new response lands */
${T} #resStat .pill.c-pulse{animation:oPulse .9s ease-out 1}
${T} #modeBadge::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:6px;background:#60a5fa;box-shadow:0 0 8px #60a5fa;animation:oLive 2.4s ease-in-out infinite;vertical-align:1px}

/* waiting for a response: chibial spinner, scanning bar, shimmering label */
${T} .res-loading{position:relative;gap:14px!important;min-height:180px}
${T} .res-loading::before{content:"";position:absolute;top:0;left:0;right:0;height:2px;background:linear-gradient(90deg,transparent,#ff78b6,#ffe1ef,#ff78b6,transparent) no-repeat;background-size:40% 100%;animation:oScan 1.1s linear infinite}
${T} .res-loading .spinner{flex:none!important;min-height:46px;width:46px!important;height:46px!important;border:0!important;border-radius:50%!important;
  background:conic-gradient(from 0deg,transparent 0 55%,rgba(255,122,26,.35) 70%,#ff78b6 90%,#ffe2c4 100%)!important;
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));
  animation:oSpin .9s linear infinite!important;filter:drop-shadow(0 0 8px rgba(255,122,26,.6))}
${T} .res-loading>img{display:none!important}
${T} .res-loading.c-nospin::after{content:"";order:-1;flex:none;width:46px;height:46px;border-radius:50%;
  background:conic-gradient(from 0deg,transparent 0 55%,rgba(255,122,26,.35) 70%,#ff78b6 90%,#ffe2c4 100%);
  -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));
  animation:oSpin .9s linear infinite;filter:drop-shadow(0 0 8px rgba(255,122,26,.6))}
${T} .res-loading .btn.danger{background:var(--c-gloss-btn),rgba(60,20,24,.85)!important;border-color:rgba(255,90,82,.45)!important;color:#ffb4ae!important}
${T} .res-loading .msg{background:linear-gradient(90deg,#8b99af 0%,#ffffff 45%,#8b99af 60%);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent!important;animation:oShimmerText 2.2s linear infinite;font-weight:500}

/* code / response block: faint HUD corner brackets */
${T} #resPanel .code{position:relative}
${T} #resPanel .code::before{content:"";position:absolute;inset:6px;pointer-events:none;border-radius:8px;
  background:linear-gradient(#ff78b6,#ff78b6) top left/14px 1px,linear-gradient(#ff78b6,#ff78b6) top left/1px 14px,
    linear-gradient(#ff78b6,#ff78b6) bottom right/14px 1px,linear-gradient(#ff78b6,#ff78b6) bottom right/1px 14px;background-repeat:no-repeat;opacity:.55}

/* selection + focus polish */
${T} :focus-visible{outline:2px solid rgba(255,138,48,.8)!important;outline-offset:2px!important;border-radius:8px}
${T} :is(td,.urlwrap,.editor,.side-search,.cmdk) :focus-visible,${T} :is(input,textarea,select):focus-visible{outline:none!important}

@media (prefers-reduced-motion:reduce){
  ${T} *,${T} *::before,${T} *::after{animation:none!important;transition:none!important}
}

/* ===================== V52.4 — "Year 12026" layer ===================== */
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
${T} .request-workspace{background:
    radial-gradient(640px circle at var(--mx,-999px) var(--my,-999px),rgba(255,170,100,.05),transparent 45%),
    linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,0) 90px),var(--c-grain),var(--c-frame-tint,rgba(9,14,26,.52)) padding-box,
    conic-gradient(from var(--c-circuit),transparent 0 84%,rgba(255,122,26,.0) 86%,rgba(255,170,100,.95) 93%,#fff5e8 94.5%,rgba(34,211,238,.7) 96%,transparent 98%) border-box,
    radial-gradient(300px circle at var(--mx,-999px) var(--my,-999px),rgba(255,200,150,.8),rgba(192,132,252,.45) 30%,transparent 60%) border-box,
    var(--c-rim) border-box!important;
  background-clip:padding-box,padding-box,padding-box,padding-box,border-box,border-box,border-box!important;
  background-size:auto,auto,160px 160px,auto,auto,auto,auto!important;
  animation:oCircuit 7s steps(112) infinite}


/* status pill: holographic sheen */
${T} #resStat .pill{background:linear-gradient(110deg,rgba(43,212,107,.12) 35%,rgba(210,255,230,.32) 48%,rgba(43,212,107,.12) 60%) 0 0/260% 100%!important;animation:oPillSheen 5s linear infinite}
${T} #resStat .pill.c-pulse{animation:oPulse .9s ease-out 1,oPillSheen 5s linear infinite}

/* micro HUD labels */
${T} .studic-identity small,${T} .env-caption,${T} table.kv th,${T} .foot-tabs>button[data-foot]{letter-spacing:.08em}
${T} table.kv th{text-transform:uppercase;font-size:11.5px!important;color:#8fa0bb!important}
${T} #resStat{font-family:var(--mono)!important;font-size:12.5px!important;letter-spacing:.02em}
${T} #resStat .pill{font-family:var(--sans)}

/* parallax + constellation network in the sky */
${T} #chibiSky .cs-par{position:absolute;inset:0;will-change:transform}
${T} #chibiSky .cs-par-1{animation:chibiLayerOne 24s ease-in-out infinite alternate}
${T} #chibiSky .cs-par-2{animation:chibiLayerTwo 32s ease-in-out infinite alternate}
@keyframes chibiLayerOne{from{transform:translate3d(-1.2%,-.8%,0)}to{transform:translate3d(2.2%,1.6%,0)}}
@keyframes chibiLayerTwo{from{transform:translate3d(1.2%,.8%,0)}to{transform:translate3d(-2.4%,-1.7%,0)}}
${T} #chibiSky .cs-net{position:absolute;inset:0;width:100%;height:100%;opacity:.9;mix-blend-mode:screen}

/* materialize: panels assemble when the theme starts */
${T}.c-boot .topbar,${T}.c-boot .left-rail,${T}.c-boot .side-body,${T}.c-boot .request-workspace,${T}.c-boot .right-rail,${T}.c-boot .footbar{animation:oMaterialize .75s cubic-bezier(.2,.8,.2,1) both}
${T}.c-boot .left-rail,${T}.c-boot .right-rail{animation-delay:.08s}
${T}.c-boot .side-body{animation-delay:.14s}
${T}.c-boot .request-workspace{animation-delay:.2s}
${T}.c-boot .footbar{animation-delay:.28s}
${T}.c-boot body::after{content:"";position:fixed;left:0;right:0;top:0;height:120px;pointer-events:none;z-index:100005;
  background:linear-gradient(180deg,transparent,rgba(255,170,100,.08) 45%,rgba(255,220,190,.35) 50%,rgba(34,211,238,.10) 55%,transparent);animation:oBootScan .9s cubic-bezier(.4,0,.2,1) both}

/* energy ripple on press */
.c-ripple{position:fixed;z-index:100006;pointer-events:none;width:120px;height:120px;border-radius:50%;
  border:1.5px solid rgba(255,190,140,.9);box-shadow:0 0 18px rgba(255,122,26,.6),inset 0 0 14px rgba(34,211,238,.35);animation:oRipple .55s cubic-bezier(.2,.8,.2,1) forwards}

@media (prefers-reduced-motion:reduce){${T} #chibiSky .cs-net{display:none}.c-ripple{display:none}}

/* request in flight: an energy beam links the request window to the response card */
@keyframes oBeam{from{background-position:0 0}to{background-position:220px 0}}
@keyframes oBreath{0%,100%{box-shadow:var(--c-bevel),0 0 0 1px rgba(255,138,48,.25),0 0 22px rgba(255,122,26,.12)}50%{box-shadow:var(--c-bevel),0 0 0 1px rgba(255,170,100,.6),0 0 38px rgba(255,122,26,.35)}}
${T} .request-workspace.c-loading .splitter::before{width:calc(100% - 40px)!important;height:2px!important;border-radius:2px;
  background:repeating-linear-gradient(90deg,transparent 0 40px,rgba(255,170,100,.9) 70px,#fff3e6 80px,rgba(34,211,238,.8) 95px,transparent 125px 220px)!important;
  box-shadow:0 0 12px rgba(255,122,26,.7)!important;animation:oBeam .7s linear infinite}
${T} .pane-res.c-loading{animation:oBreath 1.6s ease-in-out infinite}
/* a new response materialises instead of popping in */
${T} #resPanel.c-arrive>*{animation:oMaterialize .6s cubic-bezier(.2,.8,.2,1) both}
${T} #resPanel.c-arrive>*:nth-child(2){animation-delay:.05s}
${T} #resPanel.c-arrive>*:nth-child(3){animation-delay:.1s}

/* adaptive quality: "lite" keeps every static visual but drops continuous motion */
${T}.c-lite #chibiSky .cs-galaxy,${T}.c-lite #chibiSky .cs-stars,${T}.c-lite .topbar,${T}.c-lite .left-rail,${T}.c-lite .side-body,${T}.c-lite .right-rail,${T}.c-lite .footbar,${T}.c-lite .pane-res,
${T}.c-lite .pane-res.c-loading,${T}.c-lite .request-workspace.c-loading .splitter::before,${T}.c-lite .request-workspace,${T}.c-lite #aewAiDebug,${T}.c-lite #aewAiTests,${T}.c-lite #resStat .pill,${T}.c-lite #modeBadge::before{animation:none!important}
${T}.c-lite #chibiSky .cs-net{display:none}
${T}.c-lite #chibiSky .cs-par{transition:none}

@media (max-height:760px){
  ${T} .chibi-tagline{display:none}
  ${T} .left-rail{height:100%}
  ${T} .chibi-crumbs{padding-top:10px}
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
${T} .chibi-crumbs{border-top-color:transparent!important}
${T} .request-workspace>.chibi-crumbs{box-shadow:inset 0 1px 0 rgba(148,163,184,.12)}
${T} .request-workspace.c-first-active>.chibi-crumbs{border-top-left-radius:0!important}

/* Send was visually over-weighted compared with the 50px URL field. Keep the orange 3D
   treatment but make it a compact primary action. */
${T} #send,${T} .send-button{height:42px!important;min-width:118px!important;padding:0 20px!important;border-radius:11px!important;font-size:14px!important;gap:8px!important;-webkit-box-reflect:none!important;box-shadow:inset 0 1px 0 rgba(255,230,200,.50),inset 0 -2px 0 rgba(150,50,0,.30),0 8px 20px rgba(255,110,20,.34),0 0 0 1px rgba(255,122,26,.22)!important}
${T} #send svg,${T} .send-button svg{width:16px!important;height:16px!important}
${T} #cancelSend{height:42px!important}

/* Script editors + AI-generated tests: higher minimum contrast on the dark Chibi palette.
   The textarea remains transparent by design; the highlighted mirror underneath is what the
   user sees, so all token classes need an explicit readable foreground. */
${T} .editor .hl,${T} #aewTestDock .aew-generated-highlight,${T} #aewProModal .aew-generated-highlight{color:#dce6f5!important;text-shadow:none!important;opacity:1!important}
${T} .editor .hl *,${T} #aewTestDock .aew-generated-highlight *,${T} #aewProModal .aew-generated-highlight *{text-shadow:none!important}
${T} .editor .hl .s-identifier,${T} .editor .hl .s-property{color:var(--syn-ident,#dce6f5)!important;opacity:1!important}
${T} .editor .hl .s-keyword,${T} #aewTestDock .tk-kw,${T} #aewTestDock .code-keyword{color:var(--syn-kw,#84b9ff)!important}
${T} .editor .hl .s-function,${T} .editor .hl .s-property,${T} #aewTestDock .tk-pm,${T} #aewTestDock .tk-fn{color:var(--syn-fn,#c7d9f2)!important}
${T} .editor .hl .s-string,${T} #aewTestDock .tk-str,${T} #aewTestDock .code-string{color:var(--syn-str,#ffad68)!important}
${T} .editor .hl .s-number,${T} #aewTestDock .tk-num,${T} #aewTestDock .tk-lit,${T} #aewTestDock .code-number{color:var(--syn-num,#ffc078)!important}
${T} .editor .hl .s-comment,${T} #aewTestDock .tk-comment,${T} #aewTestDock .code-comment{color:var(--syn-comment,#8595ad)!important}
${T} .editor .hl .s-operator{color:var(--syn-op,#9cc7ff)!important}
${T} #aewTestDock .aew-generated-highlight code{color:inherit!important}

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
   translucent surfaces. Interactive micrc-effects and the animated sky remain available. */
${T} .request-workspace,${T} .topbar,${T} .left-rail,${T} .side-body,${T} .right-rail,${T} .footbar,${T} .pane-res{animation:none!important}
${T} .request-workspace{-webkit-backdrop-filter:blur(8px) saturate(118%);backdrop-filter:blur(8px) saturate(118%)}
${T} .chibi-crumbs,${T} .urlbar,${T} .resolved,${T} .pane-req{-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
${T} .pane-res{contain:layout paint style}
${T} .c-ripple{will-change:transform,opacity}

/* ===================== V60 — sky performance =====================
   The galaxy stays exactly as it is. What made the app heavy was 13 live backdrop-filter surfaces
   (several nested: sidebar→rail/panel, window frame→tab row/crumbs/URL bar/request/response) sitting on
   top of an always-moving sky. Every sky frame (drift, twinkle, parallax, 15 fps canvas) and every drag
   frame forced the browser to re-blur all of them. */
${T} .topbar,${T} #leftSidebar,${T} .left-rail,${T} .side-body,${T} .right-rail,${T} .right-sidebar,${T} .footbar,
${T} .request-workspace,${T} .tabstrip-row,${T} .chibi-crumbs,${T} .urlbar,${T} .resolved,${T} .pane-req,${T} .pane-res,
${T} #specialPane,${T} .rtab,${T} .aew-dock,${T} #aewTestDock{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
/* the only translucent surface where the blur was visible: denser tint instead of live blur */
${T} .request-workspace{--c-frame-tint:rgba(9,14,26,.76)}
/* modal scrim blurs only while it is actually shown */
${T} .overlay:not(.show){-webkit-backdrop-filter:none!important;backdrop-filter:none!important}

/* sky: its own isolated, composited world — never part of page layout or paint invalidation */
${T} #chibiSky{contain:strict;isolation:isolate;transform:translateZ(0)}
${T} #chibiSky .cs-net{mix-blend-mode:normal!important}
${T} #chibiSky .cs-par{backface-visibility:hidden}

/* while the user drags / scrolls / resizes, or a dialog is open, the sky holds still
   (the last frame stays on screen — nothing disappears, it just stops moving for a moment) */
/* explicit layer classes: a universal subject (#chibiSky *) made every toggle of c-busy / c-modal on <html>
   re-style the whole document (~170 ms with a large response open) */
${T}.c-busy #chibiSky :is(.cs-galaxy,.cs-stars,.cs-par,.cs-par-1,.cs-par-2,.cs-net,.cs-fintech,.cs-fin-grid,.cs-fin-radar,.cs-data-ring,.cs-planets,.cs-solar,.cs-solar-ring),${T}.c-modal #chibiSky :is(.cs-galaxy,.cs-stars,.cs-par,.cs-par-1,.cs-par-2,.cs-net,.cs-fintech,.cs-fin-grid,.cs-fin-radar,.cs-data-ring,.cs-planets,.cs-solar,.cs-solar-ring){animation-play-state:paused!important;transition:none!important}
${T}.c-busy .request-workspace::after,${T}.c-busy .pane-res::before,${T}.c-busy .topbar::before{animation-play-state:paused!important}
/* always-on paint animations (not compositor-driven) are stepped: same look, 4–6× fewer repaints */
${T} .urlwrap:focus-within,${T} .cmdk-input:focus,${T} .cmdk input:focus{animation-timing-function:steps(54)!important}
${T} #aewAiDebug,${T} #aewAiTests{animation-timing-function:steps(60)!important}
${T} #resStat .pill,${T} #resStat .pill.c-pulse{animation-timing-function:ease-out,steps(40)!important}
${T} #resStat .pill:not(.c-pulse){animation-timing-function:steps(40)!important}
${T}.c-busy #aewAiDebug,${T}.c-busy #aewAiTests,${T}.c-busy #resStat .pill,${T}.c-busy .urlwrap{animation-play-state:paused!important}

/* ===================== V62 — request tabs + compact URL bar =====================
   Tabs: every tab has exactly the same shape (12px top corners, flat bottom) and one fill clipped
   to that shape. The extra 14px "concave feet" pseudc-elements are gone: with 4px between tabs they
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
  background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,0) 18px),var(--c-card-top)!important;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.14),inset 0 2px 0 -1px rgba(255,150,70,.35)!important}
${T} .tabstrip>.rtab::before,${T} .tabstrip>.rtab::after,${T} .tabstrip>.rtab.active::before,${T} .tabstrip>.rtab.active::after{content:none!important;display:none!important}
${T} .tabstrip>.rtab .dirty{width:8px!important;height:8px!important;flex:none}
${T} .tabstrip>.rtab .close{width:22px!important;height:22px!important;min-width:22px!important;min-height:22px!important}
${T} .newtab,${T} .tab-overflow-btn{width:34px!important;height:34px!important;margin-bottom:3px!important}
${T} .tabstrip-row{height:46px!important;min-height:46px!important}

/* card top edge with a gap under the active tab (JS measures --c-tab-l / --c-tab-w) */
${T} .request-workspace>.chibi-crumbs{box-shadow:none!important}
${T} .chibi-crumbs,${T} .request-workspace>#specialPane{border-top-color:transparent!important}
${T} .request-workspace>#specialPane{position:relative}
/* V64: tabs always start at the card's left edge, so the card's top-left corner is always square —
   a rounded corner under an *inactive* first tab left a curved notch of sky between the two */
${T} .request-workspace>.chibi-crumbs,${T} .request-workspace>#specialPane,
${T} .request-workspace>.chibi-crumbs::before,${T} .request-workspace>.chibi-crumbs::after,${T} .request-workspace>#specialPane::after{border-top-left-radius:0!important}
/* gradients start at the border edge: with the default padding-box origin the transparent top border
   showed the repeated *bottom* of the gradient — a dark 1px seam right under the active tab */
${T} .request-workspace>#specialPane,${T} .request-workspace>.chibi-crumbs{background-origin:border-box!important;background-repeat:no-repeat!important}
/* tabs: fill stops inside the (semi-transparent) border, so the rounded border and the fill are the same shape */
${T} .tabstrip>.rtab.rtab,${T} .tabstrip>.rtab.active{background-clip:padding-box!important;background-origin:padding-box!important}
${T} .request-workspace>.chibi-crumbs::after,${T} .request-workspace>#specialPane::after{content:"";position:absolute;left:0;right:0;top:0;height:1px;pointer-events:none;z-index:3;
  border-radius:var(--c-radius) var(--c-radius) 0 0;
  background:linear-gradient(90deg,rgba(148,163,184,.24) 0 var(--c-tab-l,0px),transparent var(--c-tab-l,0px) calc(var(--c-tab-l,0px) + var(--c-tab-w,0px)),rgba(148,163,184,.24) calc(var(--c-tab-l,0px) + var(--c-tab-w,0px)))}

/* compact URL bar: method box + URL field + Send share one 40px height */
${T} .urlbar{padding:10px 16px 8px!important;gap:8px!important}
${T} .urlwrap{height:40px!important;border-radius:10px!important}
${T} #methodPicker{margin:-1px 0 -1px -1px!important}
${T} #methodButton{min-height:40px!important;height:40px!important;min-width:118px!important;padding:0 12px 0 14px!important;font-size:14px!important;letter-spacing:.03em!important;border-radius:10px!important}
${T} .urlwrap .url,${T} .urlwrap .url-hl{font-size:14px!important;font-weight:500!important}
${T} .url-edit{margin-left:4px!important}
${T} #send,${T} .send-button{height:40px!important}
${T} .urlbar .btn:not(#send):not(.primary),${T} .urlbar .iconbtn{height:36px!important}
${T} .chibi-crumbs{padding:12px 18px 4px!important;gap:12px!important}
${T} .chibi-crumbs .oc-ico{width:30px!important;height:30px!important}
${T} .chibi-crumbs .oc-path{font-size:13.5px!important}
${T} .chibi-crumbs .oc-path b{font-size:15px!important}
${T} #reqTabs .subtab,${T} #resTabs .subtab{height:42px!important;font-size:14px!important}
@media (max-width:1200px){${T} #methodButton{min-width:96px!important}${T} .tabstrip>.rtab{min-width:104px!important}}

/* ===================== V63 — left sidebar drag tracks the cursor =====================
   A min-width of 330/280/240 px (to make room for the wider labelled rail) froze the sidebar while the
   runtime kept shrinking it underneath; on release below 58 px it collapsed — the "jump to 0".
   Now the visible width is a continuous function of the runtime width (JS: --c-sbw-vis), so the panel
   follows the cursor all the way down to the rail and collapsing is seamless. */
${T} #leftSidebar:not(.collapsed){width:var(--c-sbw-vis,auto)!important;max-width:none!important}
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
.c-spot,.c-spot-rim{display:none}
${T} .topbar,${T} .left-rail,${T} .side-body,${T} .right-rail,${T} .footbar{isolation:isolate}
${T} .topbar,${T} .left-rail,${T} .right-rail,${T} .footbar{position:relative}
${T} .c-spot,${T} .c-spot-rim{display:block;position:absolute;pointer-events:none;border-radius:inherit;overflow:hidden;z-index:-1;contain:strict}
${T} .c-spot{inset:0}
${T} .c-spot-rim{inset:-1px;padding:1px;
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
${T} .c-spot-glow{position:absolute;left:0;top:0;border-radius:50%;opacity:0;transition:opacity .25s;will-change:transform,opacity;pointer-events:none}
${T} .c-spot>.c-spot-glow{width:440px;height:440px;margin:-220px 0 0 -220px;background:radial-gradient(circle closest-side,rgba(255,170,100,.075),transparent)}
${T} .c-spot-rim>.c-spot-glow{width:290px;height:290px;margin:-145px 0 0 -145px;background:radial-gradient(circle closest-side,rgba(255,200,150,.95),rgba(192,132,252,.5) 50%,transparent)}
${T} .c-spot-on>.c-spot>.c-spot-glow,${T} .c-spot-on>.c-spot-rim>.c-spot-glow{opacity:1}
${T}.c-busy .c-spot-glow,${T}.c-lite .c-spot-glow{opacity:0!important}

/* ===================== V71 — default split =====================
   The response can again be dragged all the way down (no forced minimum). Instead, the *default* split —
   used until you drag the splitter yourself (no inline height yet) — accounts for the breadcrumb, URL row
   and tab strip this theme adds above the request pane, so a laptop-height window still shows the body. */
${T} .request-workspace > .pane-req:not([style*="height"]){height:34%!important}
@media (max-height:800px){${T} .request-workspace > .pane-req:not([style*="height"]){height:28%!important}}

/* ===================== V81 — Chibi 3D "Studio" light layer =====================
   Replaces the V79 pastel layer and the V80 clean pass. Orbit geometry (floating cards,
   labelled rail, breadcrumb, tab gap, sliding ink) is kept; the look is a crisp light studio:
   #f3f5f9 page, white cards, pink primary, navy secondary, dark code surfaces.
   S = html[data-theme="chibi"]:not(#aew-chibi-k):not(#aew-chibi-k2) — the two :not(#id) add two ids
   of specificity, so this layer outranks the Orbit-derived base rules, including their #id and
   :is(#id …) selectors, without touching the base. */
${S}{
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
${S} body{background:#f3f5f9!important;color:var(--fg)!important;font-family:var(--sans)!important}
${S} #chibiSky,${S} .studio-ambient,${S} .studic-ambient,${S} .c-spot,${S} .c-spot-rim{display:none!important}
${S} .c-ripple{background:radial-gradient(circle,rgba(240,67,140,.18) 0%,transparent 65%)!important}
${S} ::selection{background:rgba(240,67,140,.18)}
${S} *:not(.logo b){-webkit-text-fill-color:currentColor!important}

/* ---------- cards ---------- */
${S} .topbar,${S} .side-body,${S} .right-rail,${S} .footbar,
${S} .request-workspace>.pane-req,${S} .request-workspace>.pane-res,${S} .request-workspace>.chibi-crumbs,${S} .request-workspace>.urlbar,${S} #specialPane{
  background:#fff!important;background-image:none!important;border-color:#e6e9f0!important;color:var(--fg)!important;
  -webkit-backdrop-filter:none!important;backdrop-filter:none!important}
${S} .topbar,${S} .side-body,${S} .right-rail,${S} .footbar{border:1px solid #e6e9f0!important;box-shadow:var(--k-card-shadow)!important}
${S} .topbar::before,${S} .topbar::after,${S} .side-body::before,${S} .side-body::after,${S} .right-rail::before,${S} .right-rail::after,
${S} .footbar::before,${S} .footbar::after,${S} .pane-req::before,${S} .pane-req::after,${S} .pane-res::before,${S} .pane-res::after,
${S} .left-rail::before,${S} .left-rail::after{background:none!important;box-shadow:none!important;opacity:0!important}
${S} .request-workspace{background:transparent!important}
${S} .request-workspace>.pane-req,${S} .request-workspace>.pane-res{box-shadow:var(--k-card-shadow)!important}

/* ---------- top bar ---------- */
${S} .brand-mark{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48'%3E %3Cpath d='M7 6l12 9-9 8z' fill='%23f07a3a'/%3E%3Cpath d='M41 6L29 15l9 8z' fill='%23f07a3a'/%3E %3Cpath d='M10 10l6 5-5 4z' fill='%23ffd2b8'/%3E%3Cpath d='M38 10l-6 5 5 4z' fill='%23ffd2b8'/%3E %3Cellipse cx='24' cy='27' rx='18' ry='15' fill='%23f58a45'/%3E %3Cpath d='M6.5 29c4 9 11 12 17.5 12s13.5-3 17.5-12c-5 3-9 3-11 1.5-2 3-4 4.5-6.5 4.5S19.5 33.5 17.5 30.5C15.5 32 11.5 32 6.5 29z' fill='%23fff4ec'/%3E %3Ccircle cx='17' cy='26' r='2.6' fill='%232b2233'/%3E%3Ccircle cx='31' cy='26' r='2.6' fill='%232b2233'/%3E %3Ccircle cx='17.9' cy='25.1' r='.9' fill='%23fff'/%3E%3Ccircle cx='31.9' cy='25.1' r='.9' fill='%23fff'/%3E %3Cellipse cx='12.5' cy='31' rx='2.6' ry='1.6' fill='%23ff9fbf' opacity='.8'/%3E%3Cellipse cx='35.5' cy='31' rx='2.6' ry='1.6' fill='%23ff9fbf' opacity='.8'/%3E %3Cpath d='M22.3 30.2h3.4L24 32z' fill='%232b2233'/%3E%3C/svg%3E") center/contain no-repeat!important;filter:drop-shadow(0 3px 5px rgba(240,122,58,.25))!important}
${S} .logo:hover .brand-mark{filter:drop-shadow(0 4px 8px rgba(240,122,58,.35))!important}
${S} .logo b{font-size:19px!important;font-weight:800!important;letter-spacing:-.02em!important}
${S} #modeBadge{background:#e8f1fe!important;border:1px solid #d3e3fb!important;color:#1d4ed8!important;font-weight:600!important;box-shadow:none!important;border-radius:999px!important}
${S} #modeBadge::before{background:#3b82f6!important;box-shadow:none!important}
${S} .command-hint{background:#f6f7fa!important;border:1px solid #e3e7ee!important;color:#8a93a3!important;box-shadow:none!important;border-radius:10px!important}
${S} .command-hint:hover{background:#fff!important;border-color:#d5dbe6!important}
${S} .command-hint span{color:#8a93a3!important}
${S} .command-hint kbd,${S} kbd{background:#fff!important;border:1px solid #e3e7ee!important;color:#5b6474!important;box-shadow:none!important}
${S} .studio-identity{background:transparent!important;border:0!important;border-left:1px solid #e6e9f0!important;border-radius:0!important;box-shadow:none!important}
${S} .studio-identity small{color:#1b2230!important;font-weight:700!important;letter-spacing:.02em}
${S} .studio-identity b{color:#5b6474!important;font-weight:500!important}
${S} .identity-orbit{background:#e8f1fe!important;border:2px solid #bcd5fa!important;box-shadow:none!important}
${S} .identity-orbit i{background:#3b82f6!important;box-shadow:0 0 0 3px #fff!important}
${S} .offline-toggle,${S} #offlineWrap{background:#fff!important;border:1px solid #e3e7ee!important;border-radius:999px!important;color:#1b2230!important;box-shadow:none!important}
${S} .envbar{background:#fff!important;border:1px solid #e6e9f0!important;border-radius:12px!important;box-shadow:none!important}
${S} .env-caption{color:#1b2230!important;font-weight:600!important}
${S} #envButton,${S} .env-picker .method-button{background:#f6f7fa!important;border:1px solid #e3e7ee!important;color:#1b2230!important;box-shadow:none!important;border-radius:10px!important}
${S} #envLabel{color:#1b2230!important;font-weight:500!important}
${S} .env-live-dot{background:#16a34a!important;box-shadow:0 0 0 3px #dcf5e6!important}
${S} .topbar .iconbtn{background:transparent!important;border-color:transparent!important;color:#334155!important;box-shadow:none!important}
${S} .topbar .iconbtn:hover{background:#f3f5f9!important;color:#1b2230!important}
${S} .acct-avatar{background:linear-gradient(180deg,#f65a9b,#ec3a86)!important;color:#fff!important;box-shadow:0 2px 6px rgba(240,67,140,.35)!important}

/* ---------- navigation rail: sits on the page, no card ---------- */
${S} .left-rail{background:transparent!important;border:0!important;box-shadow:none!important}
${S} .left-rail .rail-cap{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23fff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3.5' y='4.5' width='17' height='15' rx='3'/%3E%3Cpath d='M7.5 15V9l4.5 4 4.5-4v6'/%3E%3C/svg%3E") center/22px no-repeat,linear-gradient(180deg,#f65a9b,#ec3a86)!important;color:transparent!important;font-size:0!important;border-radius:12px!important;box-shadow:0 6px 14px rgba(240,67,140,.28)!important;-webkit-box-reflect:below 0 linear-gradient(transparent,transparent)!important}
${S} .left-rail>button{background:transparent!important;color:#5b6474!important;box-shadow:none!important;border:0!important}
${S} .left-rail>button svg{filter:none!important;padding:0;border-radius:10px;box-sizing:content-box;transition:background .15s,color .15s}
${S} .left-rail>button::after{color:inherit;font-weight:500}
${S} .left-rail>button:hover{background:transparent!important;color:#1b2230!important;transform:none!important}
${S} .left-rail>button:hover svg{filter:none!important;transform:none!important}
${S} .left-rail>button.active{background:transparent!important;color:var(--k-pink)!important;box-shadow:none!important}
${S} .left-rail>button.active svg{background:var(--k-pink-soft);padding:6px;margin:-6px 0 -2px;filter:none!important}
${S} .chibi-tagline{color:#1b2230!important;text-shadow:none!important;font:700 15px/1.2 var(--sans)!important;left:8px!important}
${S} .chibi-tagline b{color:var(--k-pink)!important;font-weight:800!important}
${S} .chibi-tagline::before{content:""!important;display:block!important;width:48px!important;height:45px!important;margin:0 0 10px 8px!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 60'%3E %3Cdefs%3E%3CradialGradient id='g' cx='38%25' cy='30%25' r='75%25'%3E%3Cstop offset='0' stop-color='%23fff1f7'/%3E%3Cstop offset='.55' stop-color='%23ffc3dc'/%3E%3Cstop offset='1' stop-color='%23f58bb8'/%3E%3C/radialGradient%3E%3C/defs%3E %3Cpath d='M14 14c-3-6-1-10 3-10 3 0 6 4 7 7M50 14c3-6 1-10-3-10-3 0-6 4-7 7' fill='%23ffc3dc'/%3E %3Cellipse cx='32' cy='33' rx='27' ry='24' fill='url%28%23g%29'/%3E %3Cellipse cx='23' cy='31' rx='4.2' ry='5' fill='%232b2233'/%3E%3Cellipse cx='41' cy='31' rx='4.2' ry='5' fill='%232b2233'/%3E %3Ccircle cx='24.4' cy='29.2' r='1.6' fill='%23fff'/%3E%3Ccircle cx='42.4' cy='29.2' r='1.6' fill='%23fff'/%3E %3Cellipse cx='16' cy='39' rx='4' ry='2.4' fill='%23ff7fae' opacity='.7'/%3E%3Cellipse cx='48' cy='39' rx='4' ry='2.4' fill='%23ff7fae' opacity='.7'/%3E %3Cpath d='M29 39q3 3 6 0' stroke='%232b2233' stroke-width='1.8' fill='none' stroke-linecap='round'/%3E%3C/svg%3E") center/contain no-repeat!important;border:0!important;box-shadow:none!important;border-radius:0!important;filter:drop-shadow(0 4px 6px rgba(240,67,140,.22))}
${S} .chibi-tagline::after{content:none!important;display:none!important}

/* ---------- collections sidebar ---------- */
${S} .side-head{color:#1b2230!important;border-bottom:0!important;font-weight:700!important}
${S} .side-head>span:first-child{font-size:15px!important;font-weight:700!important;color:#1b2230!important;text-transform:none!important;letter-spacing:0!important}
${S} .side-head>span:first-child::before{background:var(--k-pink)!important;color:var(--k-pink)!important}
${S} .side-head .linkbtn{background:#fff!important;border:1px solid #e3e7ee!important;color:#334155!important;box-shadow:none!important;border-radius:8px!important}
${S} .side-head .linkbtn:hover{background:#f6f7fa!important;color:var(--k-pink)!important}
${S} .side-search{background:#fff!important;border:1px solid #e3e7ee!important;box-shadow:none!important;border-radius:10px!important;color:#8a93a3!important}
${S} .side-search input:not(:where([data-aew-plain])){background:transparent!important;color:#1b2230!important}
${S} .side-body .node{color:#1b2230!important;background:transparent!important;border-radius:8px!important}
${S} .side-body .node .name{color:#1b2230!important}
${S} .side-body .node>span:last-child{color:#8a93a3!important}
${S} .side-body .node .caret{color:#5b6474!important}
${S} .side-body .node:hover{background:#f6f7fa!important}
${S} .side-body .node.active,${S} .side-body .node.sel,${S} .side-body .node.selected{background:var(--k-pink-soft)!important;box-shadow:none!important}
${S} .side-body .children{border-color:transparent!important}
${S} .side-body .meth,${S} .rtab .meth,${S} .meth{text-shadow:none!important;filter:none!important;font-weight:700!important}
${S} .kill{color:#8a93a3!important;background:transparent!important}
${S} .kill:hover{color:var(--k-pink)!important;background:#f6f7fa!important}

/* ---------- request tabs ---------- */
${S} .tabstrip-row{background:transparent!important}
${S} .tabstrip>.rtab:not(.active){background:#fff!important;background-image:none!important;border:1px solid #e6e9f0!important;border-bottom-color:transparent!important;color:#1b2230!important;box-shadow:none!important}
${S} .tabstrip>.rtab:not(.active):hover{background:#fafbfc!important;color:#1b2230!important}
${S} .tabstrip>.rtab.active{background:#fff!important;background-image:none!important;color:#1b2230!important;border:1px solid #f4a9c9!important;border-bottom:0!important;box-shadow:inset 0 2px 0 var(--k-pink)!important}
${S} .rtab .tname{color:inherit!important}
${S} .rtab.active .tname{font-weight:700!important}
${S} .rtab .dirty{background:var(--k-pink)!important;box-shadow:none!important}
${S} .rtab .close{color:#8a93a3!important;background:transparent!important}
${S} .rtab .close:hover{background:#f3f5f9!important;color:#1b2230!important}
${S} .newtab,${S} .tab-overflow-btn{background:transparent!important;border-color:transparent!important;color:#334155!important;box-shadow:none!important}
${S} .newtab:hover,${S} .tab-overflow-btn:hover{background:#fff!important;border-color:#e6e9f0!important}
${S} .tab-overflow-btn .method-arrow{border-color:#5b6474!important}

/* ---------- breadcrumb + URL bar ---------- */
${S} .chibi-crumbs .oc-ico{background:#fff!important;border:1px solid var(--k-pink-line)!important;color:var(--k-pink)!important;box-shadow:none!important}
${S} .chibi-crumbs .oc-path{color:#8a93a3!important}
${S} .chibi-crumbs .oc-path b{color:#1b2230!important;font-weight:700!important}
${S} .chibi-crumbs .oc-path i{color:#b5bcc8!important}
${S} .chibi-crumbs .oc-desc{color:#8a93a3!important}
${S} .urlwrap{background:#fff!important;border:1px solid #e0e4ec!important;box-shadow:none!important}
${S} .urlwrap:focus-within{border-color:#f4a9c9!important;box-shadow:0 0 0 3px rgba(240,67,140,.10)!important;animation:none!important}
${S} #methodButton,${S} .urlwrap .method-button{background:#f6f7fa!important;background-image:none!important;border:0!important;border-right:1px solid #e0e4ec!important;box-shadow:none!important;color:var(--get)!important}
${S} #methodLabel{font-weight:800!important;text-shadow:none!important}
${S} .urlwrap .method-arrow{border-color:#5b6474!important}
${S} .urlwrap .url-hl{color:#1b2230!important;font-family:var(--sans)!important}
${S} .urlwrap .url{caret-color:var(--k-pink)!important}
${S} .url-hl .var,${S} .url-hl .v,${S} .url-hl [class*="var"]{color:#1b2230!important;background:transparent!important;text-shadow:none!important}
${S} #send,${S} .send-button{background:linear-gradient(180deg,#f65a9b,#ec3a86)!important;background-image:linear-gradient(180deg,#f65a9b,#ec3a86)!important;color:#fff!important;border:1px solid #e0357d!important;box-shadow:0 4px 12px rgba(240,67,140,.30),inset 0 1px 0 rgba(255,255,255,.25)!important;-webkit-box-reflect:below 0 linear-gradient(transparent,transparent)!important;text-shadow:none!important}
${S} #send:hover{filter:brightness(1.04)!important;box-shadow:0 6px 16px rgba(240,67,140,.36),inset 0 1px 0 rgba(255,255,255,.25)!important}
${S} #send::after{background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent)!important}
${S} #save{background:var(--k-navy)!important;background-image:none!important;border:1px solid var(--k-navy)!important;color:#fff!important;box-shadow:0 2px 6px rgba(30,42,68,.25)!important}
${S} #save:hover{background:var(--k-navy-2)!important}
${S} #save svg,${S} #save span{color:#fff!important}
${S} .urlbar .btn:not(#send):not(#save):not(.primary){background:#fff!important;background-image:none!important;border:1px solid #e0e4ec!important;color:#1b2230!important;box-shadow:none!important}
${S} .urlbar .btn:not(#send):not(#save):not(.primary):hover{background:#f6f7fa!important;border-color:#d5dbe6!important}
${S} .urlbar .iconbtn{background:#fff!important;border:1px solid #e0e4ec!important;color:#334155!important;box-shadow:none!important}
${S} .resolved,${S} .resolved *{color:#5b6474!important;text-shadow:none!important}
${S} .resolved code,${S} .resolved .base,${S} .resolved>span:first-of-type,${S} .resolved b{background:#f6f7fa!important;border:1px solid #e6e9f0!important;color:#1b2230!important;box-shadow:none!important}

/* ---------- sub-tabs (request + response) ---------- */
${S} .subtabs{background:transparent!important;border-bottom:1px solid #eef0f4!important}
${S} .subtab{color:#5b6474!important;background:transparent!important;box-shadow:none!important;border:0!important;text-shadow:none!important;font-weight:500!important}
${S} .subtab:hover{color:#1b2230!important;background:transparent!important}
${S} .subtab.active{color:#1b2230!important;font-weight:700!important;background:transparent!important}
${S} .subtab.active::before,${S} .subtab.active::after{background:none!important;box-shadow:none!important}
${S} .c-ink{background:var(--k-pink)!important;box-shadow:none!important;height:2px!important;border-radius:2px!important}
${S} .cnt{color:var(--k-green)!important;text-shadow:none!important}
${S} .cnt:not(:empty){background:var(--k-green-soft)!important;border:1px solid var(--k-green-line)!important;border-radius:999px!important;padding:1px 6px!important;font-size:11px!important;font-weight:700!important;margin-left:6px!important;min-width:0!important;height:auto!important;line-height:14px!important}

/* ---------- request panel: forms, tables, light editor ---------- */
${S} #reqPanel,${S} .pane-req .panel{background:transparent!important;color:#1b2230!important}
${S} #reqPanel>*:not(.editor):not(.radios):not(.aew-body-quick):not(.hint){--fg:#1b2230}
${S} #reqPanel .hint,${S} .hint{color:#8a93a3!important}
${S} #reqPanel .radios label{color:#334155!important}
${S} #reqPanel .radios label.aew-checked{color:#1b2230!important}   /* no bold: a wider label pushed the next radios sideways */
${S} input[type=radio],${S} input[type=checkbox]{accent-color:var(--k-pink)!important}
${S} .pane-req table,${S} .panel table,${S} .kv{background:#fff!important;border-color:#e6e9f0!important;box-shadow:none!important}
${S} .pane-req th,${S} .panel th{background:#f8f9fb!important;color:#5b6474!important;border-color:#e6e9f0!important;text-shadow:none!important}
${S} .pane-req td,${S} .panel td{background:#fff!important;color:#1b2230!important;border-color:#eef0f4!important}
${S} .pane-req .section-title,${S} .panel h3,${S} .panel h4,${S} .panel .ttl{color:#1b2230!important;background:transparent!important}
${S} #reqPanel>div,${S} #reqPanel>section{background-image:none!important}
${S} #reqPanel [class*="card"],${S} #reqPanel .box,${S} #reqPanel .group{background:#fff!important;border-color:#e6e9f0!important;box-shadow:none!important}
${S} #reqPanel .editor,${S} .pane-req .editor{background:#fafbfd!important;border:1px solid #e6e9f0!important;box-shadow:none!important;border-radius:12px!important}
${S} #reqPanel .editor .gutter,${S} #reqPanel .editor .ln,${S} #reqPanel .editor .line-no,${S} #reqPanel .editor [class*="gutter"]{background:#fff!important;color:#5b6474!important;border-color:#eef0f4!important}
${S} #reqPanel .editor textarea,${S} #reqPanel .editor .hl{color:#1b2230!important;background:transparent!important;caret-color:var(--k-pink)!important}
${S} #reqPanel .editor .hl .j-k{color:#1d4ed8!important}
${S} #reqPanel .editor .hl .j-s{color:#d9307a!important}
${S} #reqPanel .editor .hl .j-n{color:#15803d!important}
${S} #reqPanel .editor .hl .j-b,${S} #reqPanel .editor .hl .j-null{color:#7c3aed!important}
${S} #reqPanel .editor .hl .j-p{color:#334155!important}
${S} #reqPanel .editor .hl .s-comment,${S} #reqPanel .editor .hl .j-c,${S} #reqPanel .editor .hl .cm{color:#8a93a3!important}
${S} #reqPanel .editor .hl .s-keyword{color:#7c3aed!important}
${S} #reqPanel .editor .hl .s-string{color:#d9307a!important}
${S} #reqPanel .editor .hl .s-number{color:#15803d!important}
/* V93 — script editor "text shadow" (ghost text) fix.
   Studio's global "*:not(.logo b){-webkit-text-fill-color:currentColor}" (specificity 2,2,2)
   outranked the Chibi rule that keeps the overlay textarea's fill transparent (2,1,1), and the rule
   above then painted that textarea #1b2230. The real textarea text was drawn ON TOP of the coloured
   highlight mirror, 1px off (textarea border:0 vs .hl 1px border) — which read as a heavy dark shadow
   under every token in Pre-request / Post-response / AI Tests. Keep the textarea invisible (caret and
   selection only), strip any text-shadow from the mirror, and align both layers pixel-exactly. */
${S} #reqPanel .editor textarea.raw,${S} #reqPanel #preScript,${S} #reqPanel #testScript,${S} .editor textarea.raw,
${S} #aewTestDock #aewGeneratedTests,${S} #aewProModal #aewGeneratedTests{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:var(--k-pink)!important}
${S} #reqPanel .editor textarea.raw::placeholder,${S} #reqPanel #preScript::placeholder,${S} #reqPanel #testScript::placeholder,${S} .editor textarea.raw::placeholder{color:#a3abb9!important;-webkit-text-fill-color:#a3abb9!important;text-shadow:none!important}
${S} .editor .hl,${S} .editor .hl *,${S} #aewTestDock .aew-generated-highlight,${S} #aewTestDock .aew-generated-highlight *,${S} #aewProModal .aew-generated-highlight,${S} #aewProModal .aew-generated-highlight *{text-shadow:none!important;filter:none!important}
${S} #reqPanel .editor>.hl,${S} #reqPanel .editor>textarea.raw{border:0!important}

/* V93b — Studio is a LIGHT surface, but it inherited the Chibi-dark syntax palette.
   (a) Studio's root --j-* / --code-* were light pastels meant for the dark response code block, so
       every token that uses those vars on a white surface (body/mock editors, AI Tests, headers kv,
       JSON diff, timing, flow run logs, code panel) was near-invisible.
   (b) The dark layer hard-codes near-white token colours for script editors (.s-identifier #e6edf7,
       .s-property #79b8ff, .s-function #56d4dd, .s-operator #d5deeb) and for the AI Tests dock (tk-*),
       and Studio only overrode keyword/string/number/comment — plain code stayed white-on-white.
   Fix: dark-on-light palette at the root; the pastel palette is re-scoped to the containers that are
   actually dark (k-code), and every script / AI-test token gets an explicit readable colour. */
${S}{--j-key:#1d4ed8!important;--j-str:#c2185b!important;--j-num:#15803d!important;--j-bool:#7c3aed!important;--j-null:#be123c!important;--j-punct:#475569!important;
  --code-key:#1d4ed8!important;--code-string:#c2185b!important;--code-number:#15803d!important;--code-keyword:#7c3aed!important;--code-comment:#6b7385!important}
${S} #resPanel .code,${S} #resPanel pre,${S} .res-body,${S} #resPanel>.res-tree,${S} #resPanel .out{
  --j-key:#a5d6ff;--j-str:#ff7eb6;--j-num:#b9e28c;--j-bool:#c4b5fd;--j-null:#fda4af;--j-punct:#e6e8ee;
  --code-key:#a5d6ff;--code-string:#ff7eb6;--code-number:#b9e28c;--code-keyword:#c4b5fd;--code-comment:#8a93a3}

/* V95 — syntax token CONTRACT. The dark layer's token rules read var(--syn-<role>, <dark default>);
   a surface only declares the roles below instead of re-targeting every selector (V93b needed ~30
   selector overrides and still missed #aewProModal). Roles: ident prop fn pm kw str num lit comment op
   punc assert chain not title, plus --syn-tint (string/number wash) and --syn-not-bg.
   tests/check_v95_theme_contrast.py enforces >= 3:1 for every role on every theme. */
${S}{--syn-ident:#1b2230;--syn-prop:#0550ae;--syn-fn:#1d4ed8;--syn-pm:#0e7490;--syn-kw:#7c3aed;--syn-str:#c2185b;
  --syn-num:#15803d;--syn-lit:#b45309;--syn-comment:#6b7385;--syn-op:#475569;--syn-punc:#64748b;--syn-assert:#c026d3;
  --syn-chain:#6d28d9;--syn-not:#b45309;--syn-title:#c2410c;--syn-tint:transparent;--syn-not-bg:#fef3c7}
${S} .editor .hl,${S} #reqPanel.aew-rp-script .editor>.hl{color:var(--syn-ident)!important;opacity:1!important}
${S} .editor .hl .s-function,${S} .editor .hl .s-keyword,${S} #aewTestDock .tk-kw,${S} #aewTestDock .tk-pm{font-weight:600!important}
${S} .editor .hl .s-comment{font-style:italic!important}
${S} .editor .hl .j-k{color:#1d4ed8!important}${S} .editor .hl .j-s{color:#c2185b!important}${S} .editor .hl .j-n{color:#15803d!important}
${S} .editor .hl .j-b,${S} .editor .hl .j-null{color:#7c3aed!important}${S} .editor .hl .j-p{color:#475569!important}

/* AI Tests dock + AI tests modal (white in Studio). The dock consumes the contract through the dark
   layer; the modal has no dark-layer rules, so it maps the same roles here. */
${S} #aewTestDock .aew-generated-highlight,${S} #aewProModal .aew-generated-highlight{color:var(--syn-ident)!important;background:transparent!important}
${S} #aewTestDock .aew-dock-gutter,${S} #aewTestDock .aew-dock-gutter div{color:#8a93a3!important}
${S} #aewProModal .tk-kw{color:var(--syn-kw)!important}${S} #aewProModal .tk-pm{color:var(--syn-pm)!important}${S} #aewProModal .tk-fn{color:var(--syn-fn)!important}
${S} #aewProModal .tk-var{color:var(--syn-ident)!important}${S} #aewProModal .tk-field{color:var(--syn-prop)!important}${S} #aewProModal .tk-assert{color:var(--syn-assert)!important}
${S} #aewProModal .tk-chain{color:var(--syn-chain)!important}${S} #aewProModal .tk-not{color:var(--syn-not)!important;background:var(--syn-not-bg)!important}
${S} #aewProModal .tk-title{color:var(--syn-title)!important}${S} #aewProModal .tk-str{color:var(--syn-str)!important}${S} #aewProModal .tk-num{color:var(--syn-num)!important}
${S} #aewProModal .tk-lit{color:var(--syn-lit)!important}${S} #aewProModal .tk-op{color:var(--syn-op)!important}${S} #aewProModal .tk-punc{color:var(--syn-punc)!important}
${S} #aewProModal .tk-comment{color:var(--syn-comment)!important;font-style:italic!important}
${S} :is(#aewTestDock,#aewProModal) :is(.tk-kw,.tk-pm,.tk-fn,.tk-var,.tk-field,.tk-assert,.tk-chain,.tk-title,.tk-op,.tk-punc,.tk-comment){background:transparent!important}


/* V95 — any highlight-overlay editor (.editor > .hl + textarea: script editors, Mock body …) keeps the
   textarea see-through: no own text, no own background. The generic field rule :is(… #specialPane
   input:not(..) …) is (1,3,2) and painted an opaque background over the Mock body highlight; the
   :not(#_) pair lifts this contract above it. Only applies when a .hl sibling exists, so plain
   textareas are untouched. Enforced by tests/check_v95_theme_contrast.py. */
${T} .editor>.hl~textarea.raw:not(#_):not(#__){color:transparent!important;-webkit-text-fill-color:transparent!important;background:transparent!important;text-shadow:none!important}
${T} .editor>.hl~textarea.raw:not(#_):not(#__)::placeholder{-webkit-text-fill-color:var(--fg3,#8a93a3)!important}
${S} .editor>.hl~textarea.raw:not(#_):not(#__){color:transparent!important;-webkit-text-fill-color:transparent!important;background:transparent!important}
${S} .editor>.hl~textarea.raw:not(#_):not(#__)::placeholder{-webkit-text-fill-color:#a3abb9!important}
${S} .editor.mock-editor{background:#fff!important;border-radius:12px!important}

/* V93c — Code laboratory picker: ONE field, even border, same height as the icon buttons.
   Studio's generic ".cselect-btn" field rules (border 1.5px, radius 14, focus ring; :is(... #resSearch)
   gives them ID specificity) turned the inner button into a second box inside .code-language, and the
   dark layer's min-height:36px overflowed the 34px wrapper, so overflow:hidden clipped its right/bottom
   edge — the uneven pink border. The wrapper is the field; the button inside is borderless. */
${S} #codePane .code-toolbar{gap:6px!important;align-items:center!important}
${S} #codePane .code-language{height:36px!important;box-sizing:border-box!important;padding:0 0 0 11px!important;gap:6px!important;border:1.5px solid #ebe7f2!important;border-radius:12px!important;background:#fff!important;box-shadow:none!important;overflow:hidden!important}
${S} #codePane .code-language:focus-within,${S} #codePane .code-language.aew-has-open,${S} #codePane .code-language:has(.cselect.open){border-color:#f4a9c9!important;box-shadow:0 0 0 3px rgba(240,67,140,.10)!important}
${S} #codePane .code-language .cselect{height:100%!important;border:0!important;padding:0!important;background:transparent!important}
${S} #codePane .code-language .cselect-btn,${S} #codePane .code-language .cselect-btn:hover,${S} #codePane .code-language .cselect-btn:focus,${S} #codePane .code-language .cselect-btn:focus-visible,${S} #codePane .code-language .cselect.open>.cselect-btn{
  height:100%!important;min-height:0!important;margin:0!important;padding:0 11px 0 0!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;outline:none!important}
${S} #codePane .code-toolbar .iconbtn{width:36px!important;height:36px!important;min-width:36px!important;box-sizing:border-box!important;border:1.5px solid #ebe7f2!important;border-radius:12px!important;background:#fff!important;box-shadow:none!important}
${S} #codePane .code-toolbar .iconbtn:hover{border-color:#f4a9c9!important;background:#fff7fb!important}
/* Monaco on the white Studio surface: no dark current-line frame. */
${S} #codePane .monaco-editor .view-overlays .current-line,${S} #codePane .monaco-editor .margin-view-overlays .current-line-margin{border-color:transparent!important;background:#faf7fd!important}

/* ---------- generic controls ---------- */
${S} input,${S} textarea,${S} select{color:#1b2230!important}
${S} input::placeholder,${S} textarea::placeholder{color:#a3abb9!important}
${S} .btn,${S} button.mini{background:#fff!important;background-image:none!important;border:1px solid #e0e4ec!important;color:#1b2230!important;box-shadow:none!important;text-shadow:none!important;border-radius:10px!important}
${S} .btn:hover,${S} button.mini:hover{background:#f6f7fa!important;border-color:#d5dbe6!important;color:#1b2230!important;transform:none!important}
${S} .btn.primary{background:linear-gradient(180deg,#f65a9b,#ec3a86)!important;border-color:#e0357d!important;color:#fff!important}
${S} .iconbtn{color:#334155!important}
${S} .splitter{background:transparent!important}
${S} .splitter::before,${S} .splitter::after{background:#d5dbe6!important;box-shadow:none!important}

/* ---------- response head ---------- */
${S} .res-head{background:#fff!important;border-bottom:1px solid #eef0f4!important;color:#1b2230!important}
${S} #resStat{color:#8a93a3!important}
${S} #resStat b{color:#1b2230!important;font-weight:600!important}
${S} #resStat .pill{box-shadow:none!important;text-shadow:none!important;font-weight:700!important;border-radius:10px!important;animation:none!important}
${S} #resStat .pill::before{background:currentColor!important;box-shadow:none!important}
${S} .response-pro-actions .pro-action,${S} #aewDiffBtn,${S} #aewAiDebug,${S} #aewAiTests{background:var(--k-navy)!important;background-image:none!important;border:1px solid var(--k-navy)!important;color:#fff!important;box-shadow:none!important;text-shadow:none!important;font-weight:600!important;animation:none!important;border-radius:8px!important}
${S} .response-pro-actions .pro-action:hover{background:var(--k-navy-2)!important;color:#fff!important}
${S} .response-pro-actions .pro-action::before,${S} .response-pro-actions .pro-action::after{content:none!important}
${S} #resMenu{background:transparent!important;border-color:transparent!important;color:#334155!important}

/* ---------- response toolbar ---------- */
${S} #resPanel{background:#fff!important;color:#1b2230!important}
${S} .res-toolbar{background:#fff!important;border:0!important;box-shadow:none!important}
${S} .viewsel{background:#fff!important;border:1px solid #e0e4ec!important;box-shadow:none!important;border-radius:10px!important;padding:3px!important}
${S} .viewsel button{background:transparent!important;color:#1b2230!important;box-shadow:none!important;border:0!important;text-shadow:none!important;font-weight:500!important;border-radius:8px!important}
${S} .viewsel button:hover{background:#f6f7fa!important}
${S} .viewsel button.active{background:var(--k-pink-soft)!important;color:var(--k-pink)!important;font-weight:700!important;box-shadow:none!important}
${S} .viewsel button+button{border-left:0!important}
${S} .cselect-btn,${S} .res-toolbar .sel{background:#fff!important;border:1px solid #e0e4ec!important;color:#1b2230!important;box-shadow:none!important;border-radius:10px!important}
${S} .cselect-label{color:#1b2230!important;font-weight:600!important}
${S} .cselect-btn .method-arrow{border-color:#5b6474!important}
${S} #resSearch,${S} .res-toolbar .srch{background:#fff!important;border:1px solid #e0e4ec!important;color:#1b2230!important;box-shadow:none!important;border-radius:10px!important}
${S} .res-toolbar button.mini{border-radius:999px!important;padding:0 14px!important}
${S} #wrapBtn.on,${S} .res-toolbar button.mini.on{background:linear-gradient(180deg,#f65a9b,#ec3a86)!important;border-color:#e0357d!important;color:#fff!important;box-shadow:0 3px 8px rgba(240,67,140,.28)!important}
${S} .aew-more>button.mini{border-radius:10px!important;padding:0!important}

/* ---------- dark code surface (response) ---------- */
${S} #resPanel .code,${S} #resPanel pre,${S} .res-body,${S} #resPanel>.res-tree,${S} #resPanel .out{background:var(--k-code)!important;border:1px solid var(--k-code)!important;border-radius:10px!important;color:#e6e8ee!important;box-shadow:none!important}
${S} #resPanel .code::before,${S} #resPanel .code::after{content:none!important}
${S} #resPanel .code .cl:hover{background:rgba(255,255,255,.03)!important}
${S} #resPanel .code .no,${S} .code .ln,${S} .code .gutter,${S} .line-no{color:var(--k-code-no)!important;background:transparent!important}
${S} #resPanel .code .fold{color:#6b7385!important}
${S} #resPanel .code .j-k,${S} #resPanel .out .j-k{color:var(--j-key)!important;font-weight:500!important}
${S} #resPanel .code .j-s,${S} #resPanel .out .j-s{color:var(--j-str)!important}
${S} #resPanel .code .j-p,${S} #resPanel .out .j-p{color:var(--j-punct)!important}
${S} #resPanel .code mark,${S} #resPanel mark{background:rgba(240,67,140,.35)!important;color:#fff!important}
${S} .json-tree,${S} .res-tree{color:#e6e8ee}
${S} #resPanel table{background:#fff!important;color:#1b2230!important}
${S} #resPanel th{background:#f8f9fb!important;color:#5b6474!important}
${S} #resPanel td{background:#fff!important;color:#1b2230!important;border-color:#eef0f4!important}
${S} .res-empty,${S} .res-placeholder,${S} #resPanel .empty{color:#8a93a3!important}
${S} .res-loading{color:#5b6474!important}
${S} .res-loading::before{background:linear-gradient(90deg,transparent,#f0438c,transparent) no-repeat!important}

/* ---------- stored responses ---------- */
${S} .saved-res{background:#fff!important;border-top:1px solid #eef0f4!important;color:#1b2230!important}
${S} .saved-res .sr-head{color:#8a93a3!important;text-transform:uppercase;letter-spacing:.04em;font-size:11px!important;font-weight:600!important}
${S} .saved-res .sr-row{background:#fff!important;border:1px solid #e6e9f0!important;border-radius:10px!important;padding:0 10px!important;color:#1b2230!important}
${S} .saved-res .sr-row .name{color:#1b2230!important;font-weight:500}
${S} .saved-res .sr-row .name span{color:#8a93a3!important}
${S} .saved-res .pill{border-radius:6px!important;font-weight:700!important;padding:0 6px!important}

/* ---------- right rail + footer ---------- */
${S} .right-rail button{background:transparent!important;color:#5b6474!important;box-shadow:none!important}
${S} .right-rail button:hover{background:#f6f7fa!important;color:#1b2230!important}
${S} .right-rail button.active{background:var(--k-pink-soft)!important;color:var(--k-pink)!important}
${S} .right-rail button svg{filter:none!important}
${S} .rail-orbit{background:#fde8f1!important;border:2px solid var(--k-pink-line)!important;box-shadow:none!important}
${S} .rail-orbit i{background:var(--k-pink)!important;box-shadow:none!important}
${S} .footbar,${S} .foot-tabs{color:#1b2230!important}
${S} .foot-tabs button{color:#5b6474!important;background:transparent!important;text-shadow:none!important}
${S} .foot-tabs button.active{color:#1b2230!important;font-weight:700!important;box-shadow:inset 0 -2px 0 var(--k-pink)!important}
${S} .foot-tabs button.active::after,${S} .foot-tabs button.active::before{background:var(--k-pink)!important;box-shadow:none!important}
${S} .foot-body,${S} #footBody{background:#fff!important;color:#1b2230!important}
${S} .foot-filter{color:#5b6474!important}

/* ---------- menus, modals, toasts, tooltips ---------- */
${S} .overlay{background:rgba(27,34,48,.28)!important;-webkit-backdrop-filter:blur(2px)!important;backdrop-filter:blur(2px)!important}
${S} .modal{background:#fff!important;background-image:none!important;border:1px solid #e6e9f0!important;color:#1b2230!important;box-shadow:0 24px 60px rgba(16,24,40,.18)!important}
${S} .modal *{text-shadow:none!important}
${S} .modal h2,${S} .modal h3,${S} .modal-head,${S} .modal-title{color:#1b2230!important}
${S} .menu,${S} .dropdown,${S} .popover,${S} #themeMenu,${S} .method-menu,${S} .cselect-menu,${S} .ctx-menu,${S} .cmdk,${S} [role="menu"],${S} [role="listbox"]{background:#fff!important;background-image:none!important;border:1px solid #e6e9f0!important;color:#1b2230!important;box-shadow:0 16px 40px rgba(16,24,40,.14)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
${S} .menu button,${S} .dropdown button,${S} #themeMenu button,${S} .method-menu button,${S} .cselect-menu button,${S} [role="menu"] button,${S} [role="option"]{color:#1b2230!important;background:transparent!important}
${S} .menu button:hover,${S} .dropdown button:hover,${S} #themeMenu button:hover,${S} .method-menu button:hover,${S} .cselect-menu button:hover,${S} [role="option"]:hover,${S} [role="option"][aria-selected="true"],${S} .theme-opt.active{background:var(--k-pink-soft)!important;color:var(--k-pink-2)!important}
${S} .aew-toast{background:#fff!important;background-image:none!important;border:1px solid #e6e9f0!important;color:#1b2230!important;box-shadow:0 16px 40px rgba(16,24,40,.14)!important}
${S} .aew-toast .aew-t-msg,${S} .aew-toast *{color:#1b2230;text-shadow:none!important}
${S} .aew-toast .aew-t-x{color:#8a93a3!important}
${S} [role="tooltip"],${S} .tooltip,${S} .aew-tip{background:#1b2230!important;color:#fff!important;border-color:#1b2230!important}
${S} ::-webkit-scrollbar-thumb{background:#d5dbe6!important;border-radius:999px!important;border:2px solid transparent!important;background-clip:padding-box!important;box-shadow:none!important}
${S} ::-webkit-scrollbar-thumb:hover{background:#b9c1cf!important;background-clip:padding-box!important}
${S} ::-webkit-scrollbar-track{background:transparent!important}
${S} #resPanel .code::-webkit-scrollbar-thumb,${S} #resPanel pre::-webkit-scrollbar-thumb{background:#4a5163!important;background-clip:padding-box!important}
/* Chromium ignores "-webkit-box-reflect:none" here, so the base reflections are cancelled with a
   fully transparent mask instead. */
/* ---------- V81.1 — remnant clean-up (found by an orange/dark computed-style scan) ---------- */
${S} #send,${S} .send-button,${S} .left-rail .rail-cap,${S} .brand-mark{-webkit-box-reflect:below 0 linear-gradient(transparent,transparent)!important}
${S} .urlwrap .url,${S} .urlwrap input.url{color:transparent!important;-webkit-text-fill-color:transparent!important;background:transparent!important;caret-color:var(--k-pink)!important}
${S} .urlwrap .url::placeholder{color:#a3abb9!important;-webkit-text-fill-color:#a3abb9!important}
${S} .pane-req>#reqPanel,${S} .pane-res>#resPanel{background:transparent!important;background-image:none!important;box-shadow:none!important}
${S} .splitter::after{background:transparent!important;box-shadow:none!important}
${S} .splitter::before{background:#d5dbe6!important;border-radius:999px!important}
${S} .splitter:hover::before{background:var(--k-pink)!important}
${S} .c-ink::before,${S} .c-ink::after{content:none!important;background:none!important;box-shadow:none!important}
${S} .c-ripple{box-shadow:none!important}
${S} .body::before,${S} .body::after,${S} .main::before,${S} .main::after{background:none!important;background-image:none!important;box-shadow:none!important}
${S} :is(.side-search,#envButton,.cselect-btn,.srch,#resSearch,input.field,input.inp,.inp,select.sel,select.field,textarea.raw,textarea.field,.engineering-overlay input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea){background-image:none!important;box-shadow:none!important}
${S} :is(input.field,input.inp,.inp,select.sel,select.field,textarea.raw,textarea.field,.engineering-overlay input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea){background-color:#fff!important;border-color:#e0e4ec!important}
${S} :is(.side-search,.cselect-btn,.srch,#resSearch,input.field,input.inp,.inp,select.sel,textarea.raw,.engineering-overlay input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea):focus-within,
${S} :is(.cselect-btn,.srch,#resSearch,input.field,input.inp,.inp,select.sel,textarea.raw,.engineering-overlay input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea):focus{border-color:#f4a9c9!important;box-shadow:0 0 0 3px rgba(240,67,140,.10)!important}
${S} .modal input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),${S} .modal select:not(:where([data-aew-plain])),${S} .modal textarea:not(:where([data-aew-plain])),
${S} #specialPane input:not([type=checkbox]):not([type=radio]):not(:where([data-aew-plain])),${S} #specialPane select,${S} #specialPane textarea{background:#fff!important;background-image:none!important;border:1px solid #e0e4ec!important;box-shadow:none!important;color:#1b2230!important}
${S} .side-head .linkbtn{background:#fff!important;border:1px solid #e3e7ee!important;color:#334155!important}
/* ---------- V81.2 — one divider under the sub-tabs + full-size toolbar pills ---------- */
/* The head (.req-tabs-head / .res-head) draws the single full-width divider; the tab strip inside
   it must not draw its own, otherwise two lines appear a few pixels apart. */
${S} .req-tabs-head>.subtabs,${S} .res-head>.subtabs,${S} .req-tabs-head .subtabs,${S} .res-head .subtabs{border-bottom:0!important;box-shadow:none!important}
${S} .req-tabs-head,${S} .res-head{border-bottom:1px solid #eef0f4!important;box-shadow:none!important}
${S} .req-tabs-head::before,${S} .req-tabs-head::after,${S} .res-head::before,${S} .res-head::after{content:none!important}
${S} .res-toolbar{align-items:center!important}
${S} .res-toolbar #wrapBtn,${S} .res-toolbar #copyRes{display:inline-flex!important;align-items:center!important;justify-content:center!important;height:32px!important;min-height:32px!important;padding:0 16px!important;font-size:13px!important;line-height:1!important;font-weight:600!important;border-radius:999px!important;white-space:nowrap}
${S} .res-toolbar #copyRes{font-weight:500!important}
${S} .res-toolbar .aew-more{display:inline-flex!important;align-items:center!important;height:32px!important;width:auto!important}
${S} .res-toolbar .aew-more>button{display:inline-flex!important;align-items:center!important;justify-content:center!important;width:32px!important;min-width:32px!important;height:32px!important;min-height:32px!important;padding:0!important;border-radius:10px!important;font-size:14px!important;line-height:1!important;color:#334155!important}
/* "API" dark, "Studio" pink — the split point is measured in JS (--k-api-w) */
${S} .logo b{background:linear-gradient(90deg,#1b2230 0,#1b2230 var(--k-api-w,2.15em),#f0438c var(--k-api-w,2.15em),#f0438c 100%)!important;-webkit-background-clip:text!important;background-clip:text!important;color:transparent!important;-webkit-text-fill-color:transparent!important}
/* ===================== V82 — Chibi 3D "puffy" pass =====================
   Same layout as V81; this pass is what makes it read as chibi rather than just "light":
   rounder cards, puffy 3D buttons with a coloured bottom edge that presses down on click,
   candy method chips, bubble rail icons, a sparkle-dotted pastel page, a blinking/bobbing
   mascot and small bouncy hovers. All motion is off under prefers-reduced-motion. */
${S}{
  --c-radius:22px;--c-radius-sm:14px;--r:12px;--r-lg:18px;
  --k-card-shadow:0 2px 0 #ece4f3,0 12px 28px rgba(186,120,170,.10);
  --k-edge-pink:#c9286d;--k-edge-navy:#0d1528;--k-edge-white:#e4e0ee;--k-edge-mint:#9fdcb7;
}
${S} body{background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'%3E %3Cpath d='M24 14l2 6 6 2-6 2-2 6-2-6-6-2 6-2z' fill='%23f9a8d4' opacity='.22'/%3E %3Cpath d='M86 70l1.4 4.2 4.2 1.4-4.2 1.4L86 81.2l-1.4-4.2-4.2-1.4 4.2-1.4z' fill='%23c4b5fd' opacity='.4'/%3E %3Ccircle cx='72' cy='22' r='2' fill='%2393c5fd' opacity='.22'/%3E%3Ccircle cx='30' cy='88' r='2.4' fill='%23f9a8d4' opacity='.3'/%3E %3Ccircle cx='104' cy='104' r='1.6' fill='%23fcd34d' opacity='.4'/%3E%3Ccircle cx='8' cy='52' r='1.4' fill='%23c4b5fd' opacity='.4'/%3E%3C/svg%3E") 0 0/120px 120px repeat,radial-gradient(1200px 600px at 12% -10%,#ffe4f1 0%,transparent 60%),radial-gradient(900px 600px at 100% 0%,#e6ecff 0%,transparent 55%),radial-gradient(900px 700px at 60% 110%,#f1e8ff 0%,transparent 60%),#f6f4fb!important}

/* puffy cards */
${S} .topbar,${S} .side-body,${S} .right-rail,${S} .footbar,${S} .request-workspace>.pane-req,${S} .request-workspace>.pane-res{
  border:2px solid #fff!important;box-shadow:var(--k-card-shadow)!important}
${S} .topbar,${S} .side-body,${S} .right-rail,${S} .footbar{border-radius:22px!important}
${S} .request-workspace>.pane-res{border-radius:22px!important}
${S} .request-workspace>.pane-req{border-radius:0 22px 22px 22px!important}

/* ---- 3D buttons: coloured bottom edge + press-down ---- */
${S} #send{border-radius:14px!important;border:0!important;box-shadow:0 4px 0 var(--k-edge-pink),0 10px 18px rgba(240,67,140,.32),inset 0 2px 0 rgba(255,255,255,.35)!important;transition:transform .12s ease,box-shadow .12s ease,filter .15s!important}
${S} #send:hover{transform:translateY(-1px)!important;box-shadow:0 5px 0 var(--k-edge-pink),0 12px 22px rgba(240,67,140,.38),inset 0 2px 0 rgba(255,255,255,.35)!important}
${S} #send:active{transform:translateY(3px)!important;box-shadow:0 1px 0 var(--k-edge-pink),0 4px 8px rgba(240,67,140,.3),inset 0 2px 0 rgba(255,255,255,.3)!important}
${S} #save,${S} .response-pro-actions .pro-action,${S} #aewDiffBtn,${S} #aewAiDebug,${S} #aewAiTests{border:0!important;box-shadow:0 3px 0 var(--k-edge-navy),0 6px 12px rgba(30,42,68,.22),inset 0 1px 0 rgba(255,255,255,.14)!important;transition:transform .12s ease,box-shadow .12s ease!important}
${S} #save{border-radius:14px!important}
${S} .response-pro-actions .pro-action{border-radius:10px!important}
${S} #save:hover,${S} .response-pro-actions .pro-action:hover{transform:translateY(-1px)!important}
${S} #save:active,${S} .response-pro-actions .pro-action:active{transform:translateY(2px)!important;box-shadow:0 1px 0 var(--k-edge-navy),0 2px 4px rgba(30,42,68,.2)!important}
${S} .btn:not(#send):not(#save):not(.primary),${S} button.mini:not(.on),${S} .urlbar .btn:not(#send):not(#save):not(.primary),${S} .res-toolbar #copyRes,${S} .res-toolbar .aew-more>button,${S} .side-head .linkbtn,${S} .saved-res .sr-row button{
  border:1.5px solid #ebe7f2!important;box-shadow:0 3px 0 var(--k-edge-white)!important;transition:transform .12s ease,box-shadow .12s ease,background .15s!important}
${S} .urlbar .btn:not(#send):not(#save):not(.primary){border-radius:14px!important}
${S} .btn:not(#send):not(#save):not(.primary):hover,${S} button.mini:not(.on):hover,${S} .side-head .linkbtn:hover{transform:translateY(-1px)!important;background:#fff7fb!important;border-color:var(--k-pink-line)!important}
${S} .btn:not(#send):not(#save):not(.primary):active,${S} button.mini:active,${S} .side-head .linkbtn:active{transform:translateY(2px)!important;box-shadow:0 1px 0 var(--k-edge-white)!important}
${S} #wrapBtn.on,${S} .res-toolbar button.mini.on,${S} .btn.primary{border:0!important;box-shadow:0 3px 0 var(--k-edge-pink),0 6px 12px rgba(240,67,140,.28),inset 0 1px 0 rgba(255,255,255,.3)!important}
${S} #wrapBtn.on:active{transform:translateY(2px)!important;box-shadow:0 1px 0 var(--k-edge-pink)!important}
${S} .acct-avatar{box-shadow:0 3px 0 var(--k-edge-pink),0 6px 12px rgba(240,67,140,.3)!important;border:2px solid #fff!important}

/* ---- inputs: rounder, softer ---- */
${S} .urlwrap{border-radius:14px!important;border:1.5px solid #ebe7f2!important;box-shadow:inset 0 2px 0 #f6f3fa!important}
${S} .urlwrap:focus-within{border-color:#f7a8cb!important;box-shadow:0 0 0 4px rgba(240,67,140,.12)!important}
${S} #methodButton,${S} .urlwrap .method-button{background:#f7f5fb!important;border-radius:12px 0 0 12px!important}
${S} .command-hint,${S} .side-search,${S} #envButton,${S} .cselect-btn,${S} #resSearch,${S} .res-toolbar .srch{border-radius:14px!important;border:1.5px solid #ebe7f2!important}
${S} .envbar,${S} .offline-toggle,${S} #offlineWrap{border:1.5px solid #ebe7f2!important;box-shadow:0 2px 0 #f0ecf5!important}
${S} .envbar{border-radius:16px!important}
${S} #modeBadge{box-shadow:0 2px 0 #cfe0fa!important}

/* ---- candy method chips (tree, tabs, method button) ---- */
${S} .side-body .meth,${S} .tabstrip .rtab .meth,${S} #methodLabel{display:inline-flex!important;align-items:center;justify-content:center;border-radius:999px!important;background:color-mix(in srgb,currentColor 13%,#fff)!important;box-shadow:inset 0 -1.5px 0 color-mix(in srgb,currentColor 22%,transparent)!important;font-size:10px!important;font-weight:800!important;letter-spacing:.02em;padding:2px 7px!important;line-height:1.3!important}
${S} #methodLabel{font-size:12px!important;padding:3px 10px!important}
${S} .side-body .node{border-radius:12px!important;transition:background .15s,transform .15s!important}
${S} .side-body .node:hover{background:#fff4f9!important;transform:translateX(2px)}
${S} .side-body .node>span:last-child:not(:empty):not(.name){background:#f4f1f8;border-radius:999px;padding:0 7px;font-size:11px;font-weight:600}
/* V94: every method chip in the tree has the same width (like Postman's method column), so the chips' edges
   line up as well as the names; the long methods are abbreviated there (DEL, OPT) */
${S} .side-body .node>.meth{width:46px!important;min-width:46px!important;box-sizing:border-box!important;padding:2px 0!important;flex:none!important}

/* ---- request tabs: rounded bubble tops ---- */
${S} .tabstrip>.rtab{border-radius:16px 16px 0 0!important}
${S} .tabstrip>.rtab.active{border:2px solid #fff!important;border-bottom:0!important;background:linear-gradient(180deg,#fff0f6 0%,#fff 70%)!important;box-shadow:inset 0 3px 0 var(--k-pink),0 -4px 12px rgba(240,67,140,.08)!important}
${S} .rtab .dirty{width:8px!important;height:8px!important;box-shadow:0 0 0 3px rgba(240,67,140,.15)!important}
${S} .newtab,${S} .tab-overflow-btn{border-radius:12px!important}

/* ---- sub-tabs: chunky rounded ink with a tiny heart ---- */
${S} .c-ink{height:3px!important;border-radius:999px!important;background:linear-gradient(90deg,#ff7eb6,#f0438c)!important;overflow:visible!important}
${S} .c-ink::after{content:""!important;position:absolute!important;left:50%!important;top:-14px!important;width:12px!important;height:11px!important;margin-left:-6px!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 11'%3E%3Cpath d='M6 10.2S.6 6.9.6 3.5A2.8 2.8 0 0 1 6 2.3a2.8 2.8 0 0 1 5.4 1.2C11.4 6.9 6 10.2 6 10.2z' fill='%23f0438c'/%3E%3C/svg%3E") center/contain no-repeat!important;opacity:.9!important;border-radius:0!important}
${S} .cnt:not(:empty){box-shadow:inset 0 -1.5px 0 var(--k-green-line)!important}
${S} .cnt.is-dot:not(:empty){background:transparent!important;border-color:transparent!important;box-shadow:none!important}

/* ---- navigation rail: bubble icons ---- */
${S} .left-rail>button svg{background:#fff!important;padding:7px!important;margin:-7px 0 -3px!important;border-radius:14px!important;box-shadow:0 3px 0 var(--k-edge-white),0 4px 10px rgba(186,120,170,.10)!important;transition:transform .18s cubic-bezier(.34,1.56,.64,1),background .15s,box-shadow .15s!important}
${S} .left-rail>button:hover svg{transform:translateY(-2px) scale(1.06)!important;background:#fff7fb!important}
${S} .left-rail>button.active svg{background:linear-gradient(180deg,#ff6aa8,#ec3a86)!important;color:#fff!important;box-shadow:0 3px 0 var(--k-edge-pink),0 6px 14px rgba(240,67,140,.30)!important}
${S} .left-rail>button.active::after{font-weight:700!important}
${S} .left-rail .rail-cap{border-radius:16px!important;box-shadow:0 4px 0 var(--k-edge-pink),0 8px 16px rgba(240,67,140,.28)!important}
${S} .right-rail button{border-radius:12px!important}
${S} .right-rail button.active{box-shadow:0 2px 0 var(--k-pink-line)!important}

/* ---- status + stored responses ---- */
${S} #resStat .pill{border-radius:999px!important;padding:0 12px!important}
${S} .saved-res .pill{border-radius:999px!important}
${S} .viewsel{border-radius:14px!important;border:1.5px solid #ebe7f2!important}
${S} .viewsel button{border-radius:10px!important}
${S} .viewsel button.active{box-shadow:inset 0 -2px 0 var(--k-pink-line)!important}

/* ---- code surface: rounded with a dark 3D edge ---- */
${S} #resPanel .code,${S} #resPanel pre,${S} .res-body,${S} #resPanel .out{border-radius:16px!important;box-shadow:0 4px 0 #141722,0 10px 22px rgba(20,23,34,.18)!important}
${S} #reqPanel .editor,${S} .pane-req .editor{border-radius:16px!important;border:1.5px solid #ebe7f2!important}

/* ---- menus, toasts ---- */
${S} .menu,${S} .dropdown,${S} .popover,${S} #themeMenu,${S} .method-menu,${S} .cselect-menu,${S} .ctx-menu,${S} .cmdk,${S} [role="menu"],${S} [role="listbox"],${S} .aew-toast,${S} .modal{border-radius:18px!important;border:2px solid #fff!important;box-shadow:0 3px 0 #ece4f3,0 20px 44px rgba(120,80,140,.18)!important}
${S} .menu button,${S} #themeMenu button,${S} .method-menu button,${S} .cselect-menu button,${S} [role="option"]{border-radius:10px!important}

/* V109 — idle cost of the mascots. Their SVGs animated with continuous SMIL <animate> (eye blink, breathing,
   floating "z"s), which makes Chrome repaint every element showing the image on every frame (~60/s each), and
   the corner mascot's k-bob ran on the main thread. The SMIL is now a stepped <set> sequence on the same timing
   (tools/stepsmil.py: blink in 42 ms steps, "z" fades in 200 ms steps, breathing in 300 ms steps): the image
   only repaints when a step changes. k-bob gets its own compositor layer (will-change). */
/* ---- mascot + logo life ---- */
${S} .chibi-tagline::before{margin-bottom:6px!important;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 60'%3E %3Cdefs%3E%3CradialGradient id='g' cx='38%25' cy='30%25' r='75%25'%3E%3Cstop offset='0' stop-color='%23fff1f7'/%3E%3Cstop offset='.55' stop-color='%23ffc3dc'/%3E%3Cstop offset='1' stop-color='%23f58bb8'/%3E%3C/radialGradient%3E%3C/defs%3E %3Cpath d='M14 14c-3-6-1-10 3-10 3 0 6 4 7 7M50 14c3-6 1-10-3-10-3 0-6 4-7 7' fill='%23ffc3dc'/%3E %3Cellipse cx='32' cy='33' rx='27' ry='24' fill='url%28%23g%29'/%3E %3Cellipse cx='22' cy='20' rx='7' ry='3.5' fill='%23fff' opacity='.55'/%3E %3Cellipse cx='23' cy='31' rx='4.2' ry='5' fill='%232b2233'%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+3.78s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+3.822s' dur='.042s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.864s' dur='.042s'/%3E%3Cset attributeName='ry' to='1.06' begin='k0.begin+3.906s' dur='.084s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.99s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+4.032s' dur='.042s'/%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+4.074s' dur='.042s'/%3E%3C/ellipse%3E %3Cellipse cx='41' cy='31' rx='4.2' ry='5' fill='%232b2233'%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+3.78s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+3.822s' dur='.042s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.864s' dur='.042s'/%3E%3Cset attributeName='ry' to='1.06' begin='k0.begin+3.906s' dur='.084s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.99s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+4.032s' dur='.042s'/%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+4.074s' dur='.042s'/%3E%3C/ellipse%3E %3Cg opacity='1'%3E%3Cset attributeName='opacity' to='.87' begin='k0.begin+3.78s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.63' begin='k0.begin+3.822s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.37' begin='k0.begin+3.864s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.12' begin='k0.begin+3.906s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.13' begin='k0.begin+3.948s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.38' begin='k0.begin+3.99s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.62' begin='k0.begin+4.032s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.88' begin='k0.begin+4.074s' dur='.042s'/%3E%3Ccircle cx='24.4' cy='29.2' r='1.6' fill='%23fff'/%3E%3Ccircle cx='42.4' cy='29.2' r='1.6' fill='%23fff'/%3E%3C/g%3E %3Cellipse cx='16' cy='39' rx='4' ry='2.4' fill='%23ff7fae' opacity='.7'/%3E%3Cellipse cx='48' cy='39' rx='4' ry='2.4' fill='%23ff7fae' opacity='.7'/%3E %3Cpath d='M29 39q3 3 6 0' stroke='%232b2233' stroke-width='1.8' fill='none' stroke-linecap='round'/%3E%3Crect width='0' height='0'%3E%3Cset id='k0' attributeName='x' to='0' begin='0s;k0.end' dur='4.2s'/%3E%3C/rect%3E%3C/svg%3E")!important;width:46px!important;height:43px!important}
${S} .left-rail>button.active::before{display:none!important}
@media (prefers-reduced-motion:no-preference){
  @keyframes k-bob{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-5px) rotate(2deg)}}
  @keyframes k-wiggle{0%,100%{transform:rotate(0)}25%{transform:rotate(-8deg)}75%{transform:rotate(8deg)}}
  @keyframes k-pop{0%{transform:scale(.6);opacity:0}70%{transform:scale(1.08);opacity:1}100%{transform:scale(1)}}
  ${S} .chibi-tagline::before{animation:k-bob 3.2s ease-in-out infinite!important;transform-origin:50% 100%;will-change:transform}
  ${S} .logo:hover .brand-mark{animation:k-wiggle .5s ease-in-out!important}
  ${S} #resStat .pill{animation:k-pop .35s cubic-bezier(.34,1.56,.64,1)!important}
  ${S} .c-ink::after{animation:k-pop .3s cubic-bezier(.34,1.56,.64,1)}
}
/* ===================== V83 — mascot-only corner + extra chibi touches =====================
   The "Build / Test / Ship / with joy." text is gone: the corner now holds only the mascot,
   centred under the rail, which hops when hovered. Added: cat ears on the rail badge and the
   avatar, paw prints in the page pattern, a sleeping mascot in the empty response panel, a
   bouncing mascot instead of the spinner while a request is in flight, a flying paper plane on
   Send hover, candy scrollbars and rounded checkboxes. */
${S} body{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160' viewBox='0 0 160 160'%3E %3Cpath d='M24 14l2 6 6 2-6 2-2 6-2-6-6-2 6-2z' fill='%23f9a8d4' opacity='.22'/%3E %3Cpath d='M116 94l1.4 4.2 4.2 1.4-4.2 1.4-1.4 4.2-1.4-4.2-4.2-1.4 4.2-1.4z' fill='%23c4b5fd' opacity='.3'/%3E %3Cg fill='%23f9a8d4' opacity='.16' transform='translate%2896 22%29 rotate%2818%29'%3E%3Cellipse cx='0' cy='6' rx='5' ry='4.2'/%3E%3Ccircle cx='-5' cy='-1' r='2'/%3E%3Ccircle cx='-1.6' cy='-3.6' r='2'/%3E%3Ccircle cx='2.2' cy='-3.6' r='2'/%3E%3Ccircle cx='5.4' cy='-1' r='2'/%3E%3C/g%3E %3Cg fill='%23c4b5fd' opacity='.16' transform='translate%2840 118%29 rotate%28-20%29'%3E%3Cellipse cx='0' cy='6' rx='5' ry='4.2'/%3E%3Ccircle cx='-5' cy='-1' r='2'/%3E%3Ccircle cx='-1.6' cy='-3.6' r='2'/%3E%3Ccircle cx='2.2' cy='-3.6' r='2'/%3E%3Ccircle cx='5.4' cy='-1' r='2'/%3E%3C/g%3E %3Ccircle cx='72' cy='64' r='2' fill='%2393c5fd' opacity='.3'/%3E%3Ccircle cx='140' cy='146' r='1.6' fill='%23fcd34d' opacity='.4'/%3E%3Ccircle cx='8' cy='70' r='1.4' fill='%23c4b5fd' opacity='.4'/%3E%3C/svg%3E"),radial-gradient(1200px 600px at 12% -10%,#ffe4f1 0%,transparent 60%),radial-gradient(900px 600px at 100% 0%,#e6ecff 0%,transparent 55%),radial-gradient(900px 700px at 60% 110%,#f1e8ff 0%,transparent 60%)!important;background-size:160px 160px,auto,auto,auto!important}

/* mascot-only corner */
${S} .chibi-tagline{font-size:0!important;line-height:0!important;left:0!important;width:76px!important;bottom:6px!important;pointer-events:auto!important;cursor:default}
${S} .chibi-tagline b{display:none!important}
${S} .chibi-tagline::before{margin:0 auto!important;width:50px!important;height:47px!important}
${S} .chibi-tagline:hover::before{animation:k-hop .6s cubic-bezier(.34,1.56,.64,1)!important}

/* cat ears */
${S} .left-rail .rail-cap{position:relative!important;overflow:visible!important}
${S} .left-rail .rail-cap::before{content:""!important;position:absolute!important;left:-3px!important;right:-3px!important;top:-9px!important;height:13px!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 14'%3E %3Cpath d='M4 14L7 2q1-2 3 0l7 9z' fill='%23f65a9b'/%3E%3Cpath d='M36 14L33 2q-1-2-3 0l-7 9z' fill='%23f65a9b'/%3E %3Cpath d='M7.6 11L8.8 5l4.2 5z' fill='%23ffc3dc'/%3E%3Cpath d='M32.4 11L31.2 5 27 10z' fill='%23ffc3dc'/%3E%3C/svg%3E") center/100% 100% no-repeat!important;opacity:1!important;box-shadow:none!important;border:0!important;pointer-events:none;z-index:-1}
${S} .acct-avatar{position:relative!important;overflow:visible!important}
${S} .acct-avatar::before{content:""!important;position:absolute!important;left:-2px!important;right:-2px!important;top:-8px!important;height:11px!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 14'%3E %3Cpath d='M4 14L7 2q1-2 3 0l7 9z' fill='%23f65a9b'/%3E%3Cpath d='M36 14L33 2q-1-2-3 0l-7 9z' fill='%23f65a9b'/%3E %3Cpath d='M7.6 11L8.8 5l4.2 5z' fill='%23ffc3dc'/%3E%3Cpath d='M32.4 11L31.2 5 27 10z' fill='%23ffc3dc'/%3E%3C/svg%3E") center/100% 100% no-repeat!important;pointer-events:none;z-index:-1;display:block!important;opacity:1!important;border:0!important;box-shadow:none!important;transform:none!important}

/* empty response: sleeping mascot */
${S} #resPanel .waiting{color:#8a93a3!important}
${S} #resPanel .waiting::before{content:""!important;display:block!important;width:120px;height:96px;margin:0 auto 10px;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 96'%3E %3Cdefs%3E%3CradialGradient id='g' cx='38%25' cy='30%25' r='75%25'%3E%3Cstop offset='0' stop-color='%23fff1f7'/%3E%3Cstop offset='.55' stop-color='%23ffc3dc'/%3E%3Cstop offset='1' stop-color='%23f58bb8'/%3E%3C/radialGradient%3E%3C/defs%3E %3Cellipse cx='52' cy='88' rx='34' ry='5' fill='%23f3d6e6' opacity='.7'/%3E %3Cpath d='M32 38c-3-7-1-12 4-12 3 0 7 5 8 8M72 38c3-7 1-12-4-12-3 0-7 5-8 8' fill='%23ffc3dc'/%3E %3Cellipse cx='52' cy='60' rx='32' ry='27.12' fill='url%28%23g%29'%3E%3Cset attributeName='ry' to='27.36' begin='k0.begin+.3s' dur='.3s'/%3E%3Cset attributeName='ry' to='27.6' begin='k0.begin+.6s' dur='.3s'/%3E%3Cset attributeName='ry' to='27.84' begin='k0.begin+.9s' dur='.3s'/%3E%3Cset attributeName='ry' to='28.08' begin='k0.begin+1.2s' dur='.6s'/%3E%3Cset attributeName='ry' to='27.84' begin='k0.begin+1.8s' dur='.3s'/%3E%3Cset attributeName='ry' to='27.6' begin='k0.begin+2.1s' dur='.3s'/%3E%3Cset attributeName='ry' to='27.36' begin='k0.begin+2.4s' dur='.3s'/%3E%3C/ellipse%3E %3Cellipse cx='40' cy='45' rx='8' ry='4' fill='%23fff' opacity='.55'/%3E %3Cpath d='M36 60q5 4 10 0M58 60q5 4 10 0' stroke='%232b2233' stroke-width='2.4' fill='none' stroke-linecap='round'/%3E %3Cellipse cx='32' cy='68' rx='5' ry='3' fill='%23ff7fae' opacity='.6'/%3E%3Cellipse cx='72' cy='68' rx='5' ry='3' fill='%23ff7fae' opacity='.6'/%3E %3Cellipse cx='52' cy='72' rx='3' ry='2.2' fill='%232b2233' opacity='.75'/%3E %3Cg fill='%23c4b5fd' font-family='Arial,sans-serif' font-weight='800'%3E %3Ctext x='88' y='36' font-size='14' opacity='.08'%3Ez%3Cset attributeName='opacity' to='.25' begin='k1.begin+.2s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.42' begin='k1.begin+.4s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.58' begin='k1.begin+.6s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.75' begin='k1.begin+.8s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.92' begin='k1.begin+1s' dur='.4s'/%3E%3Cset attributeName='opacity' to='.75' begin='k1.begin+1.4s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.58' begin='k1.begin+1.6s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.42' begin='k1.begin+1.8s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.25' begin='k1.begin+2s' dur='.2s'/%3E%3C/text%3E %3Ctext x='98' y='22' font-size='18' fill='%23f9a8d4' opacity='0'%3Ez%3Cset attributeName='opacity' to='.21' begin='k1.begin+.8s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.45' begin='k1.begin+1s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.69' begin='k1.begin+1.2s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.93' begin='k1.begin+1.4s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.83' begin='k1.begin+1.6s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.6' begin='k1.begin+1.8s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.36' begin='k1.begin+2s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.12' begin='k1.begin+2.2s' dur='.2s'/%3E%3C/text%3E %3Ctext x='108' y='10' font-size='11' opacity='0'%3Ez%3Cset attributeName='opacity' to='.25' begin='k1.begin+1.4s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.53' begin='k1.begin+1.6s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.81' begin='k1.begin+1.8s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.83' begin='k1.begin+2s' dur='.2s'/%3E%3Cset attributeName='opacity' to='.28' begin='k1.begin+2.2s' dur='.2s'/%3E%3C/text%3E%3C/g%3E%3Crect width='0' height='0'%3E%3Cset id='k0' attributeName='x' to='0' begin='0s;k0.end' dur='3s'/%3E%3C/rect%3E%3Crect width='0' height='0'%3E%3Cset id='k1' attributeName='x' to='0' begin='0s;k1.end' dur='2.4s'/%3E%3C/rect%3E%3C/svg%3E") center/contain no-repeat}
${S} #resPanel .waiting>div:first-child{font-weight:600;color:#5b6474!important}
${S} #resPanel .waiting kbd{border-radius:8px!important;box-shadow:0 2px 0 #e4e0ee!important}

/* in-flight: bouncing mascot instead of the spinner */
${S} .res-loading .spinner{-webkit-mask:none!important;mask:none!important;filter:drop-shadow(0 6px 6px rgba(240,67,140,.25))!important;min-height:52px!important;transform-origin:50% 100%;border:0!important;border-radius:0!important;width:56px!important;height:52px!important;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 60'%3E %3Cdefs%3E%3CradialGradient id='g' cx='38%25' cy='30%25' r='75%25'%3E%3Cstop offset='0' stop-color='%23fff1f7'/%3E%3Cstop offset='.55' stop-color='%23ffc3dc'/%3E%3Cstop offset='1' stop-color='%23f58bb8'/%3E%3C/radialGradient%3E%3C/defs%3E %3Cpath d='M14 14c-3-6-1-10 3-10 3 0 6 4 7 7M50 14c3-6 1-10-3-10-3 0-6 4-7 7' fill='%23ffc3dc'/%3E %3Cellipse cx='32' cy='33' rx='27' ry='24' fill='url%28%23g%29'/%3E %3Cellipse cx='22' cy='20' rx='7' ry='3.5' fill='%23fff' opacity='.55'/%3E %3Cellipse cx='23' cy='31' rx='4.2' ry='5' fill='%232b2233'%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+3.78s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+3.822s' dur='.042s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.864s' dur='.042s'/%3E%3Cset attributeName='ry' to='1.06' begin='k0.begin+3.906s' dur='.084s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.99s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+4.032s' dur='.042s'/%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+4.074s' dur='.042s'/%3E%3C/ellipse%3E %3Cellipse cx='41' cy='31' rx='4.2' ry='5' fill='%232b2233'%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+3.78s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+3.822s' dur='.042s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.864s' dur='.042s'/%3E%3Cset attributeName='ry' to='1.06' begin='k0.begin+3.906s' dur='.084s'/%3E%3Cset attributeName='ry' to='2.19' begin='k0.begin+3.99s' dur='.042s'/%3E%3Cset attributeName='ry' to='3.31' begin='k0.begin+4.032s' dur='.042s'/%3E%3Cset attributeName='ry' to='4.44' begin='k0.begin+4.074s' dur='.042s'/%3E%3C/ellipse%3E %3Cg opacity='1'%3E%3Cset attributeName='opacity' to='.87' begin='k0.begin+3.78s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.63' begin='k0.begin+3.822s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.37' begin='k0.begin+3.864s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.12' begin='k0.begin+3.906s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.13' begin='k0.begin+3.948s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.38' begin='k0.begin+3.99s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.62' begin='k0.begin+4.032s' dur='.042s'/%3E%3Cset attributeName='opacity' to='.88' begin='k0.begin+4.074s' dur='.042s'/%3E%3Ccircle cx='24.4' cy='29.2' r='1.6' fill='%23fff'/%3E%3Ccircle cx='42.4' cy='29.2' r='1.6' fill='%23fff'/%3E%3C/g%3E %3Cellipse cx='16' cy='39' rx='4' ry='2.4' fill='%23ff7fae' opacity='.7'/%3E%3Cellipse cx='48' cy='39' rx='4' ry='2.4' fill='%23ff7fae' opacity='.7'/%3E %3Cpath d='M29 39q3 3 6 0' stroke='%232b2233' stroke-width='1.8' fill='none' stroke-linecap='round'/%3E%3Crect width='0' height='0'%3E%3Cset id='k0' attributeName='x' to='0' begin='0s;k0.end' dur='4.2s'/%3E%3C/rect%3E%3C/svg%3E") center/contain no-repeat!important;animation:k-hop .7s cubic-bezier(.34,1.56,.64,1) infinite!important}
${S} .res-loading .msg{color:#5b6474!important;font-weight:600}

/* candy scrollbars + rounded checks */
${S} ::-webkit-scrollbar-thumb{background:#f5c2da!important;background-clip:padding-box!important}
${S} ::-webkit-scrollbar-thumb:hover{background:#f0438c!important;background-clip:padding-box!important}
${S} input[type=checkbox]{border-radius:6px!important}
${S} .side-body .node .caret{color:var(--k-pink)!important}

@media (prefers-reduced-motion:no-preference){
  @keyframes k-hop{0%{transform:translateY(0) scale(1,1)}20%{transform:translateY(0) scale(1.12,.86)}50%{transform:translateY(-12px) scale(.94,1.08)}80%{transform:translateY(0) scale(1.06,.94)}100%{transform:translateY(0) scale(1,1)}}
  @keyframes k-fly{0%,100%{transform:translate(0,0) rotate(0)}40%{transform:translate(3px,-3px) rotate(-10deg)}70%{transform:translate(-1px,1px) rotate(4deg)}}
  ${S} #send:hover svg{animation:k-fly .7s ease-in-out infinite}
  ${S} .acct-avatar:hover::before{animation:k-wiggle .5s ease-in-out}
}
@media (prefers-reduced-motion:reduce){${S} .res-loading .spinner{animation:none!important}}
/* ---------- V84 — Settings sits right above the mascot ----------
   The base rail stops 104px short of the bottom to leave room for the old 4-line tagline.
   With the mascot only (~47px) that left a big gap, so the rail now stops just above it and
   the Settings button (pushed down by .rail-spacer) lands a few pixels over the mascot.
   Only where the mascot is shown — the small-screen queries hide it and use the full height. */
/* ---------- V85 — per-method colours in the method menu, status-coloured pills, even stored-response row ---------- */
/* Method menu: the runtime colours each option inline (mcolor); the generic menu rule above forced
   them all dark, so each method gets its own colour back plus a candy chip like the tree badges. */
${S} #methodMenu{padding:6px!important;min-width:150px}
${S} #methodMenu .method-option{display:flex!important;align-items:center!important;width:100%!important;background:transparent!important;border-radius:12px!important;padding:6px 8px!important;font-weight:800!important;font-size:12px!important;letter-spacing:.02em}
${S} #methodMenu .method-option[data-method="GET"]{color:var(--get)!important}
${S} #methodMenu .method-option[data-method="POST"]{color:var(--post)!important}
${S} #methodMenu .method-option[data-method="PUT"]{color:var(--put)!important}
${S} #methodMenu .method-option[data-method="PATCH"]{color:var(--patch)!important}
${S} #methodMenu .method-option[data-method="DELETE"]{color:var(--delete)!important}
${S} #methodMenu .method-option[data-method="HEAD"]{color:var(--head)!important}
${S} #methodMenu .method-option[data-method="OPTIONS"]{color:var(--options)!important}
${S} #methodMenu .method-option::before{content:"";width:8px;height:8px;border-radius:50%;background:currentColor;margin-right:10px;flex:none;box-shadow:0 0 0 3px color-mix(in srgb,currentColor 18%,transparent)}
${S} #methodMenu .method-option:hover{background:color-mix(in srgb,currentColor 10%,#fff)!important}
${S} #methodMenu .method-option.selected{background:color-mix(in srgb,currentColor 14%,#fff)!important;box-shadow:inset 0 -2px 0 color-mix(in srgb,currentColor 25%,transparent)!important}
${S} #methodMenu .method-option.selected::after{content:"✓";margin-left:auto;font-size:12px}

/* Status pills (response head + stored responses) take their colour from the status the runtime
   sets inline — green 2xx, amber 3xx, red 4xx/5xx — and derive tint, rim and 3D edge from it. */
${S} #resStat .pill,${S} .saved-res .pill{background:color-mix(in srgb,currentColor 11%,#fff)!important;border:1px solid color-mix(in srgb,currentColor 32%,#fff)!important;box-shadow:0 2px 0 color-mix(in srgb,currentColor 30%,#fff)!important}

/* Stored-response row: a symmetric pill — status chip on the left, View on the right, both ends
   equally round and nothing touching the rim. */
${S} .saved-res{padding:8px 14px 12px!important}
${S} .saved-res .sr-row{display:flex!important;align-items:center!important;gap:10px!important;min-height:44px!important;padding:6px 6px 6px 8px!important;border:1.5px solid #ebe7f2!important;border-radius:999px!important;box-shadow:0 2px 0 #f0ecf5!important;box-sizing:border-box!important;margin:0 0 6px!important}
${S} .saved-res .sr-row+.sr-row{border-top:1.5px solid #ebe7f2!important}
${S} .saved-res .sr-row .pill{display:inline-flex!important;align-items:center;height:26px;padding:0 10px!important;flex:none}
${S} .saved-res .sr-row .when{color:#8a93a3!important;margin-left:auto}
${S} .saved-res .sr-row button.mini{height:30px!important;min-height:30px!important;padding:0 16px!important;border-radius:999px!important;box-shadow:0 2px 0 var(--k-edge-white)!important;display:inline-flex!important;align-items:center!important;flex:none}
/* ---------- V86 — light account/bell/overflow menus + no jump when leaving a flow ---------- */
/* The base still painted these popups navy (only the generic menus were covered in V81). */
${S} .acct-menu,${S} .bell-panel,${S} .theme-menu,${S} .tab-overflow-menu,${S} .aew-more-menu,${S} .dropdown-menu,
${S} .engineering-overlay>div:first-child,${S} #aewProModal>div,${S} .aew-help>div,${S} #aewTip{
  background:#fff!important;background-image:none!important;border:2px solid #fff!important;border-radius:18px!important;color:#1b2230!important;
  box-shadow:0 3px 0 #ece4f3,0 20px 44px rgba(120,80,140,.18)!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
${S} .acct-menu{padding:6px!important}
${S} .acct-menu .who{border-bottom:1px solid #f0ecf5!important;padding:10px 10px 10px!important;margin-bottom:4px}
${S} .acct-menu .who b{color:#1b2230!important;font-weight:700!important}
${S} .acct-menu .who span{color:#8a93a3!important}
${S} .acct-sep{background:#f0ecf5!important;border-color:#f0ecf5!important;height:1px!important;margin:4px 6px!important}
${S} .acct-item,${S} .tab-overflow-menu button,${S} .aew-more-menu button,${S} .dropdown-menu button,${S} .bell-panel button:not(.btn){color:#334155!important;background:transparent!important;border-radius:12px!important}
${S} .acct-item:hover,${S} .tab-overflow-menu button:hover,${S} .aew-more-menu button:hover,${S} .dropdown-menu button:hover{background:var(--k-pink-soft)!important;color:var(--k-pink-2)!important}
${S} .acct-item.danger{color:#e11d48!important}
${S} .acct-item.danger:hover{background:#fdecef!important;color:#e11d48!important}
${S} .bell-panel *,${S} .acct-menu *{text-shadow:none!important}
${S} .bell-panel,${S} .bell-panel .muted,${S} .bell-panel small{color:#5b6474}
${S} #aewTestDock{background:#fff!important;background-image:none!important;border-color:#ebe7f2!important;color:#1b2230!important}
${S} #aewTestDock .aew-dock-gutter{background:#f7f5fb!important}
${S} :is(#envSidebarAdd,#flowSidebarAdd,#flowSidebarImport,#knowledgeSidebarAdd){background:#fff!important;background-image:none!important;border:1.5px solid #ebe7f2!important;color:#334155!important;box-shadow:0 3px 0 var(--k-edge-white)!important;border-radius:10px!important}
${S} .res-loading .btn.danger{background:#fff!important;color:#e11d48!important}

/* Request tabs keep the same 2px border whether active or not, so activating one (e.g. coming
   back from a flow) no longer shifts its label by a pixel. */
${S} .tabstrip>.rtab:not(.active){border:2px solid #efebf5!important;border-bottom-color:transparent!important}
${S} .tabstrip>.rtab.active{border-bottom:2px solid transparent!important;background-clip:border-box!important}
/* The avatar button keeps a clear background on hover/open so the cat ears stay visible. */
${S} .topbar :is(button,.iconbtn):has(>.acct-avatar),${S} .topbar :is(button,.iconbtn):has(>.acct-avatar):hover{background:transparent!important;border-color:transparent!important;box-shadow:none!important}
${S} .topbar :is(button,.iconbtn):has(>.acct-avatar):hover .acct-avatar{transform:translateY(-1px)}
/* Crumbs hide in the same style recalc as the URL bar (see renderCrumbs). */
${S} .request-workspace>.chibi-crumbs:has(+ .urlbar.special-hidden){display:none!important}
/* ---------- V88 — readable request body editor + key/value table ---------- */
/* The raw body editor (#bodyEditor, .code-editor) is not an .editor, so it picked up the
   dark-surface JSON palette (light blue keys, pale pink strings) on a white page. It now has
   its own light palette with proper contrast, a soft lilac surface and a real line gutter. */
${S} #reqPanel .body-view.code-editor,${S} #bodyEditor{background:#fcfbff!important;background-image:none!important;border:1.5px solid #e7e2f0!important;border-radius:16px!important;box-shadow:inset 0 2px 0 #f5f2fa!important;color:#1b2230!important;caret-color:var(--k-pink)!important;outline:none!important}
${S} #reqPanel .body-view.code-editor:focus,${S} #reqPanel .body-view.code-editor:focus-within,${S} #bodyEditor:focus{border-color:#f7a8cb!important;box-shadow:0 0 0 4px rgba(240,67,140,.10)!important;outline:none!important}
${S} #bodyEditor .no,${S} #bodyEditor .ln{color:#9aa1b2!important;background:transparent!important}
${S} #bodyEditor .fold{color:#b3a9c9!important}
${S} #bodyEditor .fold:hover{color:var(--k-pink)!important}
${S} #bodyEditor .j-k{color:#3b4fd8!important;font-weight:600!important}
${S} #bodyEditor .j-s{color:#c2185b!important}
${S} #bodyEditor .j-n{color:#0f7a43!important}
${S} #bodyEditor .j-b,${S} #bodyEditor .j-null,${S} #bodyEditor .j-l{color:#7c3aed!important;font-weight:600}
${S} #bodyEditor .j-p{color:#6b7385!important}
${S} #bodyEditor .j-var,${S} #bodyEditor .v-ok{color:#0e7490!important;background:#e6f7fb!important;border-radius:4px}
${S} #bodyEditor .j-var-bad,${S} #bodyEditor .v-bad{color:#e11d48!important;background:#fdecef!important;border-radius:4px}
${S} #bodyEditor .cl:hover{background:#f6f2fd!important}
${S} #bodyEditor .cl.folded,${S} #bodyEditor .fold-ph{color:#8a93a3!important}
${S} #reqPanel .body-bar .hint{color:#8a93a3!important}

/* Key / value table (request body Table view and the response Table view): keys sit in a
   tinted, bold column so they read as labels; values are plain white cells. */
${S} .data-table-head,${S} .data-table th{background:#f7f5fb!important;color:#5b6474!important;border-color:#ebe7f2!important;font-weight:700!important;text-transform:none}
${S} .data-table td{border-bottom:1px solid #f0ecf5!important;background:#fff!important}
${S} .data-table tr:hover>td{background:#fffafd!important}
${S} .data-table tr>td:first-child:not(.t-actcol):not(:only-child){background:#f6f2fc!important;border-right:1.5px solid #e9e1f4!important}
${S} .data-table tr:hover>td:first-child:not(.t-actcol):not(:only-child){background:#fcebf4!important}
${S} .data-table th.t-keycol{background:#efe9f8!important;color:#5b3fd6!important}
${S} .data-table .t-key,${S} .data-table .t-input.t-key-input{color:#5b3fd6!important;font-weight:700!important}
${S} .data-table .t-input{background:transparent!important;border:1.5px solid transparent!important;border-radius:10px!important;color:#1b2230!important;box-shadow:none!important}
${S} .data-table .t-input:not(.t-key-input){font-weight:500}
${S} .data-table .t-input:hover{background:#fff!important;border-color:#ece6f4!important}
${S} .data-table .t-input.t-key-input:hover{background:#fff!important}
${S} .data-table .t-input:focus{background:#fff!important;border-color:#f7a8cb!important;box-shadow:0 0 0 3px rgba(240,67,140,.10)!important}
${S} .data-table .t-null{color:#a3abb9!important}
${S} .data-table textarea.t-input{resize:none!important}
${S} .data-table-footer{background:#fff!important;border-top:1px solid #f0ecf5!important;box-shadow:0 -4px 12px rgba(120,80,140,.06)!important}
${S} .data-table-add{background:#fff!important;border:1.5px solid #ebe7f2!important;border-radius:999px!important;color:var(--k-pink)!important;font-weight:700!important;box-shadow:0 2px 0 var(--k-edge-white)!important}
${S} .data-table-add:hover{background:#fff7fb!important;border-color:var(--k-pink-line)!important}
${S} .data-table .t-rowdel{color:#a3abb9!important;border-radius:10px!important}
${S} .data-table .t-rowdel:hover{color:#e11d48!important;background:#fdecef!important}
@media (min-width:1201px) and (min-height:761px){
  ${S} .left-rail{height:calc(100% - 60px)!important;padding-bottom:4px!important}
  ${S} .chibi-tagline{bottom:4px!important}
}


`;

  function ensureStyle() {
    if ($q('#aew-theme-chibi')) return;
    const st = document.createElement('style'); st.id = 'aew-theme-chibi'; st.textContent = css;
    document.head.appendChild(st);
  }


  /* ---- V60/V78: interaction-aware sky. Only heavy interactions such as dragging, native DnD,
     modal display and window resizing should pause the expensive animated layers. Normal clicking and
     wheel/middle-mouse scrolling must keep the background alive. ---- */
  let busy = false, busyTimer = 0, downAt = null;
  function setBusy(v) {
    if (busy === v) return; busy = v;
    document.documentElement.classList.toggle('c-busy', v);
    updateNetRun();
  }
  function busyFor(ms) { setBusy(true); clearTimeout(busyTimer); busyTimer = setTimeout(() => setBusy(false), ms); }
  function onBusyDown(e) { if (e.button === 0) downAt = { x: e.clientX, y: e.clientY }; }
  function onBusyMove(e) {
    if (!downAt || !(e.buttons & 1)) return;
    if (!busy && Math.abs(e.clientX - downAt.x) + Math.abs(e.clientY - downAt.y) > 3) { clearTimeout(busyTimer); setBusy(true); }
  }
  function onBusyUp() { downAt = null; if (busy) busyFor(140); else syncSkyMotion(); }
  function syncModal() {
    const ov = document.getElementById('overlay'), open = !!(ov ? ov.classList.contains('show') : document.querySelector('.overlay.show'));
    if (document.documentElement.classList.contains('c-modal') !== open) { document.documentElement.classList.toggle('c-modal', open); updateNetRun(); }
  }
  const isBusy = () => busy || document.documentElement.classList.contains('c-modal');

  /* ---- animated galaxy sky (behind everything; only rendered in this theme) ---- */
  function ensureSky() {
    let sky = $q('#chibiSky');
    if (sky && $q('.cs-net', sky)) return;
    if (sky) sky.remove();
    sky = document.createElement('div'); sky.id = 'chibiSky'; sky.setAttribute('aria-hidden', 'true');
    sky.innerHTML = '<div class="cs-par cs-par-1"><div class="cs-galaxy"></div></div>'
      + '<div class="cs-par cs-par-2"><div class="cs-stars"></div><div class="cs-stars cs-b"></div></div>'
      + '<div class="cs-fintech"><i class="cs-fin-grid"></i><i class="cs-fin-radar"></i><i class="cs-data-ring dr1"><i class="cs-data-node n1"></i><i class="cs-data-node n2"></i><i class="cs-data-node n3"></i></i><i class="cs-data-ring dr2"><i class="cs-data-node n4"></i><i class="cs-data-node n5"></i><i class="cs-data-node n6"></i></i></div>'
      + '<div class="cs-planets"><i class="cs-planet p1"></i><i class="cs-planet p2"></i><i class="cs-planet p3"></i><i class="cs-planet p4"></i><i class="cs-planet p5"></i><i class="cs-planet p6"></i><i class="cs-planet p7"></i><i class="cs-finance-chibi"></i>'
      + '<div class="cs-solar"><i class="cs-sun"></i><i class="cs-solar-ring r1"><i class="cs-chibier"></i></i><i class="cs-solar-ring r2"><i class="cs-chibier"></i></i><i class="cs-solar-ring r3"><i class="cs-chibier"></i></i><i class="cs-solar-ring r4"><i class="cs-chibier"></i></i><i class="cs-solar-ring r5"><i class="cs-chibier"></i></i><i class="cs-solar-ring r6"><i class="cs-chibier"></i></i></div></div>'
      + '<canvas class="cs-net"></canvas>';
    document.body.prepend(sky);
    startNet($q('.cs-net', sky));
    ensureSkyMotion(sky);
  }


  function disableChibiSky() {
    const sky = $q('#chibiSky');
    if (sky) sky.remove();
    stopSkyMotion();
    if (net) {
      try { if (net.worker) net.worker.terminate(); } catch (_) {}
      net.running = false;
      net.paused = true;
      net = null;
    }
    window.__AEW_CHIBI_SKY__ = { disabled: true, mode: 'static-clean' };
  }

  /* ---- constellation network (V61) ----
     Preferred: rendered in a Web Worker on an OffscreenCanvas at the display refresh rate, so it never
     competes with clicks, typing or drags on the main thread. Fallback (no OffscreenCanvas / worker
     blocked): same drawing on the main thread at ~30 fps. Motion is time-based in both paths. */
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let net = null;
  const SKY_WORKER = '/theme-chibi-sky-worker.js?v=v79';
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
    window.__AEW_CHIBI_SKY__ = net.stats;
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
    } catch (err) { console.warn('[AEW chibi] sky worker unavailable, drawing on the main thread', err); }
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
    const dt = Math.min(.05, Math.max(.001, (ts - (fx.last || ts)) / 1000));
    fx.last = ts; fx.t += dt;
    fx.s1x += dt * 22; fx.s1y += dt * 13; fx.s2x += dt * 14; fx.s2y += dt * 8.2;
    fx.chibiA += dt * 11.5; fx.gridA += dt * 6.5; fx.radarA += dt * 22; fx.dataA1 += dt * 17; fx.dataA2 -= dt * 24;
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
    if (r.starsA) { r.starsA.style.backgroundPosition = `${-fx.s1x}px ${-fx.s1y}px`; r.starsA.style.opacity = (0.72 + (Math.sin(t*1.7)+1)*0.14).toFixed(3); }
    if (r.starsB) { r.starsB.style.backgroundPosition = `${333 - fx.s2x}px ${211 - fx.s2y}px`; r.starsB.style.opacity = (0.74 + (Math.cos(t*2.3)+1)*0.1).toFixed(3); }
    if (r.grid) r.grid.style.transform = `perspective(1200px) rotateX(73deg) translateY(12%) rotate(${fx.gridA}deg)`;
    if (r.radar) r.radar.style.transform = `translate3d(${Math.sin(t*.33)*8}px,${Math.cos(t*.27)*7}px,0) rotate(${fx.radarA}deg)`;
    if (r.rings[0]) r.rings[0].style.transform = `rotate(${fx.dataA1}deg)`;
    if (r.rings[1]) r.rings[1].style.transform = `rotate(${fx.dataA2}deg)`;
    if (r.financeChibi) r.financeChibi.style.transform = `translate(-50%,-50%) rotate(${fx.chibiA}deg)`;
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
      sky, running: false, raf: 0, last: 0, t: Math.random() * 40, gx: 0, gy: 0, s1x: 0, s1y: 0, s2x: 0, s2y: 0, chibiA: -8, gridA: 0, radarA: 0, dataA1: 0, dataA2: 0,
      solarA: [0, 70, 120, 190, 250, 310], phases: Array.from({ length: 12 }, () => Math.random() * Math.PI * 2), nodePhases: Array.from({ length: 12 }, () => Math.random() * Math.PI * 2),
      refs: {
        galaxy: $q('.cs-galaxy', sky), par1: $q('.cs-par-1', sky), par2: $q('.cs-par-2', sky), starsA: $q('.cs-stars:not(.cs-b)', sky), starsB: $q('.cs-stars.cs-b', sky),
        grid: $q('.cs-fin-grid', sky), radar: $q('.cs-fin-radar', sky), rings: $all('.cs-data-ring', sky), nodes: $all('.cs-data-node', sky),
        planetField: $q('.cs-planets', sky), planets: $all('.cs-planet', sky), financeChibi: $q('.cs-finance-chibi', sky),
        solar: $q('.cs-solar', sky), sun: $q('.cs-sun', sky), solarRings: $all('.cs-solar-ring', sky)
      }
    };
    syncSkyMotion();
  }

  /* ---- energy ripple where a control is pressed ---- */
  const RIPPLE = '.btn,button.mini,.rtab,.subtab,.left-rail>button,.right-rail button,#send,.iconbtn,.viewsel button,.newtab';
  function ripple(e) {
    if (!on() || e.button !== 0 || reduceMotion()) return;
    const el = e.target.closest && e.target.closest(RIPPLE); if (!el) return;
    const r = document.createElement('span'); r.className = 'c-ripple';
    const size = Math.max(60, Math.min(160, Math.max(el.offsetWidth, el.offsetHeight) * 1.4));
    r.style.width = r.style.height = size + 'px'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
    document.body.appendChild(r); setTimeout(() => r.remove(), 600);
  }

  /* ---- adaptive effects: full motion when the machine keeps up, "lite" when it does not ----
     Override with localStorage 'aew:chibi-fx' = 'full' | 'lite' (or window.AEWChibiFX(mode)). */
  let fxProbe = 0;
  function fxPref() { try { return localStorage.getItem('aew:chibi-fx') || 'auto'; } catch (_) { return 'auto'; } }
  function applyFx(mode) {
    const lite = mode === 'lite';
    document.documentElement.classList.toggle('c-lite', lite);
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
      document.documentElement.dataset.chibiFps = String(Math.round(fps));
      applyFx(fps < 30 ? 'lite' : 'full');
    };
    setTimeout(() => requestAnimationFrame(step), 1400);   // measure after the boot animation
  }
  window.AEWChibiFX = mode => {
    try { if (mode === 'auto') localStorage.removeItem('aew:chibi-fx'); else localStorage.setItem('aew:chibi-fx', mode); } catch (_) { }
    probeFx();
    return document.documentElement.classList.contains('c-lite') ? 'lite' : 'full';
  };

  /* ---- materialize once when the theme becomes active ---- */
  let wasOn = false;
  function bootCheck() {
    const now = on();
    if (now && !wasOn && !reduceMotion()) {
      const h = document.documentElement; h.classList.add('c-boot');
      setTimeout(() => h.classList.remove('c-boot'), 1300);
    }
    if (now && !wasOn) probeFx();
    if (!now && wasOn) { fxProbe++; document.documentElement.classList.remove('c-lite'); }
    if (now !== wasOn) setTimeout(updateNetRun, 0);
    wasOn = now;
  }

  /* ---- rail labels (text under each icon) ---- */
  function labelRail() {
    for (const b of $all('.left-rail > button')) {
      const label = b.getAttribute('title') || b.dataset.aewTip || b.getAttribute('aria-label') || '';
      const short = label.replace(/^Workspace settings$/, 'Settings');
      if (short && b.dataset.chibiLabel !== short) b.dataset.chibiLabel = short;
    }
  }
  function ensureTagline() {
    const side = $q('#leftSidebar'); if (!side) return;
    const old = $q('.chibi-tagline', side);
    if (old) { if (old.textContent) old.textContent = ''; return; }   /* V83: mascot only, no text */
    const d = document.createElement('div'); d.className = 'chibi-tagline'; d.setAttribute('aria-hidden', 'true');
    side.appendChild(d);
  }

  /* ---- V81: logo split colour. Only a CSS variable is written — the React-owned text is never touched. ---- */
  let logoCanvas = null;
  function tintLogo() {
    const b = $q('.topbar .logo b'); if (!b) return;
    const txt = b.textContent || '', i = txt.indexOf(' ');
    let v = '';
    if (on() && i > 0) {
      const cs = getComputedStyle(b);
      logoCanvas = logoCanvas || document.createElement('canvas');
      const ctx = logoCanvas.getContext('2d');
      ctx.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      const ls = parseFloat(cs.letterSpacing) || 0;
      v = Math.round((ctx.measureText(txt.slice(0, i + 1)).width + ls * (i + 1)) * 10) / 10 + 'px';
    }
    if (b.style.getPropertyValue('--k-api-w') !== v) { if (v) b.style.setProperty('--k-api-w', v); else b.style.removeProperty('--k-api-w'); }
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
    let el = ws && $q(':scope > .chibi-crumbs', ws);
    const A = window.__AEW; let t = null; try { t = A && A.T(); } catch (_) { }
    if (!on() || !urlbar || !t) { if (el) el.remove(); lastCrumb = ''; return; }
    /* V86: while a special tab (flow, docs…) is open the crumbs stay in the DOM and CSS hides them
       together with the URL bar (:has(+ .urlbar.special-hidden)). Removing and re-inserting them
       here happened one animation frame late, so the whole request card jumped 46px on the way back. */
    if (t.kind || urlbar.classList.contains('special-hidden')) return;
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
    if (!el) { el = document.createElement('div'); el.className = 'chibi-crumbs'; urlbar.before(el); lastCrumb = ''; }
    if (sig === lastCrumb) return;
    lastCrumb = sig;
    const head = parts.slice(0, -1).map(esc).join('<i>/</i>');
    el.innerHTML = '<span class="oc-ico" aria-hidden="true">' + ICON + '</span><div style="min-width:0"><div class="oc-path">' + (head ? head + '<i>/</i>' : '') + '<b>' + esc(parts[parts.length - 1]) + '</b></div>' + (desc ? '<div class="oc-desc">' + esc(desc) + '</div>' : '') + '</div>';
  }

  /* ---- footer: show the quote only when the console is open and tall ---- */
  function footState() {
    const f = $q('#footbar'); if (!f) return;
    const tall = f.getBoundingClientRect().height > 140;
    if (f.classList.contains('aew-chibi-tall') !== tall) f.classList.toggle('aew-chibi-tall', tall);
  }

  /* ---- cursor spotlight: the glass panel under the pointer lights up around it ---- */
  const SPOT = '.topbar,.left-rail,.side-body,.right-rail,.footbar';
  /* V68: the cursor spotlight no longer repaints the panel. Each panel gets two tiny absolutely
     positioned layers — a soft fill glow and a rim glow masked to the 1px border — and only their
     `transform` changes while the pointer moves, which the compositor handles without painting. */
  let spotEl = null, spotRaf = 0, spotX = 0, spotY = 0;
  function ensureSpots() {
    for (const p of $all(SPOT)) {
      if (p.querySelector(':scope > .c-spot')) continue;
      const a = document.createElement('span'); a.className = 'c-spot'; a.setAttribute('aria-hidden', 'true'); a.innerHTML = '<i class="c-spot-glow"></i>';
      const b = document.createElement('span'); b.className = 'c-spot-rim'; b.setAttribute('aria-hidden', 'true'); b.innerHTML = '<i class="c-spot-glow"></i>';
      p.append(a, b);
    }
  }
  function spotFrame() {
    spotRaf = 0; if (!spotEl) return;
    const r = spotEl.getBoundingClientRect();
    const t = 'translate3d(' + Math.round(spotX - r.left) + 'px,' + Math.round(spotY - r.top) + 'px,0)';
    for (const g of spotEl.querySelectorAll(':scope > .c-spot > .c-spot-glow, :scope > .c-spot-rim > .c-spot-glow')) if (g.style.transform !== t) g.style.transform = t;
  }
  function spotOff() { if (spotEl) { spotEl.classList.remove('c-spot-on'); spotEl = null; } }
  function onPointerMove(e) {
    if (!on() || e.pointerType === 'touch' || busy) return;
    const el = e.target.closest && e.target.closest(SPOT);
    if (el !== spotEl) { spotOff(); spotEl = el; if (el) { if (!el.querySelector(':scope > .c-spot')) ensureSpots(); el.classList.add('c-spot-on'); } }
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
    if (!on()) { if (sb.style.getPropertyValue('--c-sbw-vis')) sb.style.removeProperty('--c-sbw-vis'); return; }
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
    if (sb.style.getPropertyValue('--c-sbw-vis') !== v) { if (v) sb.style.setProperty('--c-sbw-vis', v); else sb.style.removeProperty('--c-sbw-vis'); }
  }

  /* ---- V62: the card's top edge opens exactly under the active tab ---- */
  function setTabGap() {
    const ws = $q('.request-workspace'); if (!ws) return;
    const tab = $q('.tabstrip > .rtab.active');
    let card = $q(':scope > .chibi-crumbs', ws);
    if (!card) { const sp = $q(':scope > #specialPane', ws); if (sp && getComputedStyle(sp).display !== 'none') card = sp; }
    let l = '0px', w = '0px';
    if (tab && card) {
      const tr = tab.getBoundingClientRect(), cr = card.getBoundingClientRect();
      const left = Math.max(0, tr.left - cr.left + 1), right = Math.min(cr.width, tr.right - cr.left - 1);
      if (right > left && Math.abs(tr.bottom - cr.top) < 4) { l = Math.round(left) + 'px'; w = Math.round(right - left) + 'px'; }
    }
    if (ws.style.getPropertyValue('--c-tab-l') !== l) ws.style.setProperty('--c-tab-l', l);
    if (ws.style.getPropertyValue('--c-tab-w') !== w) ws.style.setProperty('--c-tab-w', w);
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
  function syncChibiFlags() {
    const ws = $q('.request-workspace'), pr = $q('.pane-res');
    const loading = !!(ws && ws.getElementsByClassName('res-loading').length);
    oflag(ws, 'c-loading', loading); oflag(pr, 'c-loading', loading);
    let crumbs = false; if (ws) for (const c of ws.children) if (c.classList.contains('chibi-crumbs')) { crumbs = true; break; }
    oflag(ws, 'c-has-crumbs', crumbs);
    oflag(ws, 'c-first-active', !!$q('.tabstrip > .rtab.active:first-child'));
    for (const l of document.getElementsByClassName('res-loading')) oflag(l, 'c-nospin', !l.getElementsByClassName('spinner').length);
  }
  /* ---- sliding ink bar under the active sub-tab ---- */
  function placeInk(bar) {
    if (!bar) return;
    let ink = bar.querySelector(':scope > .c-ink');
    const act = bar.querySelector(':scope > .subtab.active');
    if (!on() || !act || !act.offsetWidth) { if (ink && ink.style.opacity !== '0') ink.style.opacity = '0'; if (bar.classList.contains('c-inked')) bar.classList.remove('c-inked'); return; }
    if (!ink) { ink = document.createElement('span'); ink.className = 'c-ink'; ink.setAttribute('aria-hidden', 'true'); bar.appendChild(ink); }
    const left = act.offsetLeft + 6, width = Math.max(12, act.offsetWidth - 12);
    if (ink.style.left !== left + 'px') ink.style.left = left + 'px';
    if (ink.style.width !== width + 'px') ink.style.width = width + 'px';
    if (ink.style.opacity !== '1') ink.style.opacity = '1';
    if (!bar.classList.contains('c-inked')) bar.classList.add('c-inked');
  }
  /* ---- panel content glides in after a tab switch ---- */
  function onSubtabClick(e) {
    if (!on()) return;
    const b = e.target.closest && e.target.closest('#reqTabs .subtab,#resTabs .subtab,.foot-tabs [data-foot]');
    if (!b) return;
    const panel = b.closest('#reqTabs') ? $q('#reqPanel') : b.closest('#resTabs') ? $q('#resPanel') : $q('#footBody');
    if (!panel) return;
    requestAnimationFrame(() => { panel.classList.remove('c-enter'); void panel.offsetWidth; panel.classList.add('c-enter'); setTimeout(() => panel.classList.remove('c-enter'), 320); });
  }
  /* ---- status pill pulses once per new response ---- */
  let lastStat = '';
  function pulseStatus() {
    const pill = $q('#resStat .pill'); if (!pill) { lastStat = ''; return; }
    const sig = pill.textContent + '|' + (($q('#resStat b') || {}).textContent || '');
    if (sig === lastStat) return;
    const first = !lastStat; lastStat = sig;
    if (first && !on()) return;
    pill.classList.remove('c-pulse'); void pill.offsetWidth; pill.classList.add('c-pulse');
    const rp = $q('#resPanel');
    if (rp && !document.documentElement.classList.contains('c-lite')) { rp.classList.remove('c-arrive'); void rp.offsetWidth; rp.classList.add('c-arrive'); setTimeout(() => rp.classList.remove('c-arrive'), 800); }
  }

  let queued = false;
  function refresh() {
    queued = false;
    try { ensureStyle(); bootCheck(); if (!on()) { stopSkyMotion(); syncSidebarWidth(); tintLogo(); renderCrumbs(); $all('.c-ink').forEach(x => x.remove()); $all('.c-inked').forEach(x => x.classList.remove('c-inked')); return; } disableChibiSky(); syncModal(); labelRail(); ensureTagline(); tintLogo(); renderCrumbs(); footState(); placeInk($q('#reqTabs')); placeInk($q('#resTabs')); setTabGap(); syncSidebarWidth(); ensureSpots(); syncChibiFlags(); pulseStatus(); syncSkyMotion(); }
    catch (err) { console.warn('[AEW chibi theme]', err); }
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
