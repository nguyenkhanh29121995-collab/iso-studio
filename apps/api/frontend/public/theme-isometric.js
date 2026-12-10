/* Isometric theme (V111).
 *
 * The look of an isometric system-design sketch: cream paper with a faint isometric grid, ink outlines,
 * pastel blocks (lilac, mint, peach, sky, butter) and controls drawn as small extruded blocks — their
 * "thickness" is a solid offset shadow, so nothing changes size or position (themes change colours, not the
 * build of the screen: tests/check_theme_geometry.py). Hover lifts a block, pressing pushes it in.
 *
 * Static art only (inline SVG data URIs: the grid tile, the cube logo, the empty-response scene) — no canvas,
 * no animation loop, nothing running while the page is idle. Syntax colours go through the --code-* / --j-* /
 * --syn-* contracts (tests/check_v95_theme_contrast.py). Scoped to html[data-theme="isometric"]; loaded on
 * demand by theme-loader.js.
 */
(function () {
  'use strict';
  if (window.__AEW_THEME_ISOMETRIC__) return;
  window.__AEW_THEME_ISOMETRIC__ = true;

  const T = 'html[data-theme="isometric"]';
  const TILE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 52 30'%3E%3Cpath d='M0 0L52 30M0 30L52 0' stroke='%2326232e' stroke-opacity='.05' stroke-width='1'/%3E%3Ccircle cx='26' cy='15' r='1' fill='%2326232e' fill-opacity='.13'/%3E%3Ccircle cx='0' cy='0' r='1' fill='%2326232e' fill-opacity='.13'/%3E%3Ccircle cx='52' cy='0' r='1' fill='%2326232e' fill-opacity='.13'/%3E%3Ccircle cx='0' cy='30' r='1' fill='%2326232e' fill-opacity='.13'/%3E%3Ccircle cx='52' cy='30' r='1' fill='%2326232e' fill-opacity='.13'/%3E%3C/svg%3E";
  const CUBE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M4.2 15.5 L12.0 20.0 L12.0 11.0 L4.2 6.5Z' fill='%234757d6' stroke='%2326232e' stroke-width='1.2' stroke-linejoin='round'/%3E%3Cpath d='M19.8 15.5 L12.0 20.0 L12.0 11.0 L19.8 6.5Z' fill='%23bfe8d4' stroke='%2326232e' stroke-width='1.2' stroke-linejoin='round'/%3E%3Cpath d='M12.0 2.0 L19.8 6.5 L12.0 11.0 L4.2 6.5Z' fill='%23dcd5ff' stroke='%2326232e' stroke-width='1.2' stroke-linejoin='round'/%3E%3C/svg%3E";
  const SCENE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 150'%3E%3Cpath d='M120.0 2.4 L234.3 68.4 L120.0 134.4 L5.7 68.4Z' fill='%23f1e9d8' stroke='%23dccfb4' stroke-width='1' stroke-linejoin='round'/%3E%3Cpath d='M142.9 15.6 L28.5 81.6' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M165.7 28.8 L51.4 94.8' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M188.6 42.0 L74.3 108.0' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M211.5 55.2 L97.1 121.2' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M97.1 15.6 L211.5 81.6' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M74.3 28.8 L188.6 94.8' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M51.4 42.0 L165.7 108.0' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M28.5 55.2 L142.9 121.2' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M89.5 68.4 L112.4 61.8' stroke='%2326232e' stroke-width='1.4' stroke-dasharray='3 3' fill='none' opacity='.7'/%3E%3Cpath d='M146.7 66.2 L173.3 60.5' stroke='%2326232e' stroke-width='1.4' stroke-dasharray='3 3' fill='none' opacity='.7'/%3E%3Cpath d='M49.5 60.7 L78.1 77.2 L78.1 73.2 L49.5 56.7Z' fill='%239fc6f2' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M99.0 65.1 L78.1 77.2 L78.1 73.2 L99.0 61.1Z' fill='%23b6d6f8' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M70.5 44.6 L99.0 61.1 L78.1 73.2 L49.5 56.7Z' fill='%23cfe5ff' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M52.2 57.8 L76.2 71.7 L76.2 50.6 L52.2 36.7Z' fill='%239fc6f2' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M78.8 70.2 L76.2 71.7 L76.2 50.6 L78.8 49.0Z' fill='%237fb0e6' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M54.8 35.2 L78.8 49.0 L76.2 50.6 L52.2 36.7Z' fill='%23e8f2ff' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M100.9 75.0 L123.8 88.2 L123.8 75.0 L100.9 61.8Z' fill='%23b3a8f0' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M146.7 75.0 L123.8 88.2 L123.8 75.0 L146.7 61.8Z' fill='%23c8bff8' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M123.8 48.6 L146.7 61.8 L123.8 75.0 L100.9 61.8Z' fill='%23dcd5ff' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M100.9 60.9 L123.8 74.1 L123.8 60.9 L100.9 47.7Z' fill='%23f0b28f' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M146.7 60.9 L123.8 74.1 L123.8 60.9 L146.7 47.7Z' fill='%23f6c4a8' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M123.8 34.5 L146.7 47.7 L123.8 60.9 L100.9 47.7Z' fill='%23ffd8c2' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M100.9 46.8 L123.8 60.0 L123.8 46.8 L100.9 33.6Z' fill='%23b3a8f0' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M146.7 46.8 L123.8 60.0 L123.8 46.8 L146.7 33.6Z' fill='%23c8bff8' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M123.8 20.4 L146.7 33.6 L123.8 46.8 L100.9 33.6Z' fill='%23dcd5ff' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Ccircle cx='141.0' cy='71.7' r='1.2' fill='%231e8a5a'/%3E%3Ccircle cx='141.0' cy='57.6' r='1.2' fill='%234757d6'/%3E%3Ccircle cx='141.0' cy='43.5' r='1.2' fill='%231e8a5a'/%3E%3Cpath d='M174.6 46.4 L174.6 68.4 A14.0 8.1 0 0 0 202.6 68.4 L202.6 46.4 Z' fill='%238fcfb2' stroke='%2326232e' stroke-width='1.1'/%3E%3Cpath d='M174.6 56.3 A14.0 8.1 0 0 0 202.6 56.3' fill='none' stroke='%2326232e' stroke-width='1' opacity='.55'/%3E%3Cellipse cx='188.6' cy='46.4' rx='14.0' ry='8.1' fill='%23bfe8d4' stroke='%2326232e' stroke-width='1.1'/%3E%3C/svg%3E";
  /* V115.4: the same scene, alive while a request is in flight — packets run laptop → server → database and
     back, the links flow, the server lights blink. Animated inside the SVG (CSS keyframes, no script), so it
     costs nothing once the response arrives and the image is gone; still under prefers-reduced-motion. */
  const LOADING = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 150'%3E%3Cstyle%3E.lk%7Banimation:f .6s linear infinite%7D@keyframes f%7Bto%7Bstroke-dashoffset:-6%7D%7D.top%7Banimation:b 1.6s ease-in-out infinite%7D@keyframes b%7B0%25,100%25%7Btransform:translateY(0)%7D50%25%7Btransform:translateY(-2.5px)%7D%7D.led%7Banimation:k .8s steps(1) infinite%7D.l2%7Banimation-delay:-.27s%7D.l3%7Banimation-delay:-.53s%7D@keyframes k%7B50%25%7Bopacity:.15%7D%7D.db%7Banimation:g 1.6s ease-in-out infinite%7D@keyframes g%7B40%25,60%25%7Bfill:%23e4f7ee%7D%7D.pk%7Bopacity:0;animation:1.6s linear infinite%7D.p1%7Banimation-name:a1%7D@keyframes a1%7B0%25%7Bopacity:0;transform:translate(0,0)%7D5%25%7Bopacity:1%7D30%25%7Bopacity:1;transform:translate(22.9px,-6.6px)%7D34%25,100%25%7Bopacity:0;transform:translate(22.9px,-6.6px)%7D%7D.p2%7Banimation-name:a2%7D@keyframes a2%7B0%25,24%25%7Bopacity:0;transform:translate(0,0)%7D28%25%7Bopacity:1%7D52%25%7Bopacity:1;transform:translate(26.6px,-5.7px)%7D56%25,100%25%7Bopacity:0;transform:translate(26.6px,-5.7px)%7D%7D.p3%7Banimation-name:a3%7D@keyframes a3%7B0%25,50%25%7Bopacity:0;transform:translate(0,0)%7D54%25%7Bopacity:1%7D74%25%7Bopacity:1;transform:translate(-26.6px,5.7px)%7D78%25,100%25%7Bopacity:0;transform:translate(-26.6px,5.7px)%7D%7D.p4%7Banimation-name:a4%7D@keyframes a4%7B0%25,72%25%7Bopacity:0;transform:translate(0,0)%7D76%25%7Bopacity:1%7D96%25%7Bopacity:1;transform:translate(-22.9px,6.6px)%7D100%25%7Bopacity:0;transform:translate(-22.9px,6.6px)%7D%7D@media (prefers-reduced-motion:reduce)%7B*%7Banimation:none!important%7D.pk%7Bopacity:0%7D%7D%3C/style%3E%3Cpath d='M120.0 2.4 L234.3 68.4 L120.0 134.4 L5.7 68.4Z' fill='%23f1e9d8' stroke='%23dccfb4' stroke-width='1' stroke-linejoin='round'/%3E%3Cpath d='M142.9 15.6 L28.5 81.6' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M165.7 28.8 L51.4 94.8' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M188.6 42.0 L74.3 108.0' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M211.5 55.2 L97.1 121.2' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M97.1 15.6 L211.5 81.6' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M74.3 28.8 L188.6 94.8' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M51.4 42.0 L165.7 108.0' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M28.5 55.2 L142.9 121.2' stroke='%23d8cbb0' stroke-width='.8'/%3E%3Cpath d='M89.5 68.4 L112.4 61.8' stroke='%2326232e' stroke-width='1.4' stroke-dasharray='3 3' fill='none' opacity='.7' class='lk'/%3E%3Cpath d='M146.7 66.2 L173.3 60.5' stroke='%2326232e' stroke-width='1.4' stroke-dasharray='3 3' fill='none' opacity='.7' class='lk'/%3E%3Cpath d='M49.5 60.7 L78.1 77.2 L78.1 73.2 L49.5 56.7Z' fill='%239fc6f2' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M99.0 65.1 L78.1 77.2 L78.1 73.2 L99.0 61.1Z' fill='%23b6d6f8' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M70.5 44.6 L99.0 61.1 L78.1 73.2 L49.5 56.7Z' fill='%23cfe5ff' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M52.2 57.8 L76.2 71.7 L76.2 50.6 L52.2 36.7Z' fill='%239fc6f2' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M78.8 70.2 L76.2 71.7 L76.2 50.6 L78.8 49.0Z' fill='%237fb0e6' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M54.8 35.2 L78.8 49.0 L76.2 50.6 L52.2 36.7Z' fill='%23e8f2ff' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Ccircle class='pk p1' cx='89.5' cy='68.4' r='2.8' fill='%234757d6' stroke='%2326232e' stroke-width='1'/%3E%3Ccircle class='pk p2' cx='146.7' cy='66.2' r='2.8' fill='%234757d6' stroke='%2326232e' stroke-width='1'/%3E%3Ccircle class='pk p3' cx='173.3' cy='60.5' r='2.8' fill='%231e8a5a' stroke='%2326232e' stroke-width='1'/%3E%3Ccircle class='pk p4' cx='112.4' cy='61.8' r='2.8' fill='%231e8a5a' stroke='%2326232e' stroke-width='1'/%3E%3Cpath d='M100.9 75.0 L123.8 88.2 L123.8 75.0 L100.9 61.8Z' fill='%23b3a8f0' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M146.7 75.0 L123.8 88.2 L123.8 75.0 L146.7 61.8Z' fill='%23c8bff8' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M123.8 48.6 L146.7 61.8 L123.8 75.0 L100.9 61.8Z' fill='%23dcd5ff' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M100.9 60.9 L123.8 74.1 L123.8 60.9 L100.9 47.7Z' fill='%23f0b28f' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M146.7 60.9 L123.8 74.1 L123.8 60.9 L146.7 47.7Z' fill='%23f6c4a8' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M123.8 34.5 L146.7 47.7 L123.8 60.9 L100.9 47.7Z' fill='%23ffd8c2' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cg class='top'%3E%3Cpath d='M100.9 46.8 L123.8 60.0 L123.8 46.8 L100.9 33.6Z' fill='%23b3a8f0' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M146.7 46.8 L123.8 60.0 L123.8 46.8 L146.7 33.6Z' fill='%23c8bff8' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Cpath d='M123.8 20.4 L146.7 33.6 L123.8 46.8 L100.9 33.6Z' fill='%23dcd5ff' stroke='%2326232e' stroke-width='1.1' stroke-linejoin='round'/%3E%3Ccircle cx='141.0' cy='43.5' r='1.2' fill='%231e8a5a' class='led l3'/%3E%3C/g%3E%3Ccircle cx='141.0' cy='71.7' r='1.2' fill='%231e8a5a' class='led l1'/%3E%3Ccircle cx='141.0' cy='57.6' r='1.2' fill='%234757d6' class='led l2'/%3E%3Cpath d='M174.6 46.4 L174.6 68.4 A14.0 8.1 0 0 0 202.6 68.4 L202.6 46.4 Z' fill='%238fcfb2' stroke='%2326232e' stroke-width='1.1'/%3E%3Cpath d='M174.6 56.3 A14.0 8.1 0 0 0 202.6 56.3' fill='none' stroke='%2326232e' stroke-width='1' opacity='.55'/%3E%3Cellipse cx='188.6' cy='46.4' rx='14.0' ry='8.1' fill='%23bfe8d4' stroke='%2326232e' stroke-width='1.1' class='db'/%3E%3C/svg%3E";
  const FIELDS = 'input.field,input.inp,.inp,select.sel,select.field,textarea.field,.srch,.side-search,' +
    '.modal input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.modal select:not(:where([data-aew-plain])),.modal textarea:not(:where([data-aew-plain])),' +
    '.engineering-overlay input:not([type=checkbox]):not([type=radio]):not([type=range]):not(:where([data-aew-plain])),.engineering-overlay select,.engineering-overlay textarea';

  const css = `
/* ---------------------------------------------------------------- tokens */
${T}{
  color-scheme:light;
  --accent:#4757d6; --choice:#4757d6; --choice-soft:rgba(71,87,214,.22);
  --bg:#fbf7ef; --bg2:#f4eddf; --bg3:#ece3d1; --hover:rgba(76,63,40,.07);
  --line:#e3d8c3; --line2:#cdbf9f;
  --fg:#26232e; --fg2:#55506a; --fg3:#716b84;
  --input:#fffdf8; --shadow:6px 6px 0 rgba(38,35,46,.10),0 18px 40px rgba(60,48,20,.14);
  --ok:#1e8a5a; --warn:#b5650a; --err:#c7364a; --var-ok:#4757d6; --var-bad:#c7364a;
  --j-key:#3a4fc0; --j-str:#1d7a4e; --j-num:#a0500c; --j-bool:#8a3fbf; --j-null:#6a6580; --j-punct:#55506a;
  --code-key:#3a4fc0; --code-string:#1d7a4e; --code-number:#a0500c; --code-keyword:#a2347a; --code-comment:#7d7562;
  --syn-ident:#26232e; --syn-prop:#2b6788; --syn-fn:#3a4fc0; --syn-pm:#7a4ccf; --syn-kw:#a2347a; --syn-str:#1d7a4e;
  --syn-num:#a0500c; --syn-lit:#8a3fbf; --syn-comment:#7d7562; --syn-op:#55506a; --syn-punc:#6a6580; --syn-assert:#2b6788;
  --syn-chain:#7a4ccf; --syn-not:#c7364a; --syn-title:#8a4a12; --syn-tint:transparent; --syn-not-bg:rgba(199,54,74,.08);
  --aew-accent-text:#3a4bc0; --aew-ok-text:#1a774e;
  --get:#1e8a5a; --post:#b5650a; --put:#3567d0; --patch:#7a4ccf; --delete:#c7364a; --head:#6a6580; --options:#a23f9a;
  --sans:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
  --mono:'JetBrains Mono','SF Mono',Menlo,Consolas,monospace;
  --r:6px; --r-lg:12px;
  /* isometric blocks: top face / sides, the ink outline and the extrusion */
  --iso-ink:#26232e; --iso-ink-soft:rgba(38,35,46,.38); --iso-edge:rgba(38,35,46,.20); --iso-edge-strong:rgba(38,35,46,.32);
  --iso-block:#fffdf8; --iso-side:#e2d6bd;
  --iso-lilac:#dcd5ff; --iso-lilac-side:#b3a8f0; --iso-mint:#c6ecd9; --iso-mint-side:#8fcfb2;
  --iso-peach:#ffdcc8; --iso-peach-side:#f0b28f; --iso-sky:#d4e8ff; --iso-sky-side:#9fc6f2;
  --iso-butter:#fff1bf; --iso-butter-side:#e8cf76; --iso-accent-side:#2c379c;
  --studio-violet:var(--accent); --studio-cyan:#3fa88a; --studio-pink:#d9708f;
  --studio-glass:var(--bg2); --studio-border:var(--line2); --studio-glow:none;
}
${T} body{font-family:var(--sans);background-color:var(--bg);background-image:url("${TILE}");background-size:52px 30px;
  -webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}
${T} ::selection{background:var(--iso-lilac);color:var(--iso-ink)}
${T} .studio-ambient{display:none!important}
${T} :is(.identity-orbit,.rail-orbit):before,${T} :is(.identity-orbit,.rail-orbit):after{animation:none!important}

/* ---------------------------------------------------------------- chrome: paper surfaces, ink rules */
${T} :is(.topbar,.left-rail,.right-rail,.footbar,.tabstrip-row){background:var(--bg2)!important;background-image:none!important;box-shadow:none!important;backdrop-filter:none!important}
${T} .topbar{border-bottom:1.5px solid var(--iso-ink)!important}
${T} .footbar{border-top:1.5px solid var(--iso-ink)!important}
${T} :is(aside.sidebar,.side-body){background:var(--bg)!important;background-image:none!important}
${T} aside.sidebar{border-right:1.5px solid var(--iso-ink)!important}
${T} .right-sidebar{background:var(--bg)!important;border-left:1.5px solid var(--iso-ink)!important}
${T} .left-rail{border-right:1px solid var(--line2)!important}
${T} .right-rail{border-left:1px solid var(--line2)!important}
${T} :is(.main,.request-workspace){background:transparent!important}
${T} :is(.pane-req,.pane-res,#reqPanel,#resPanel,#specialPane){background:rgba(251,247,239,.86)!important;background-image:none!important}
${T} .tabstrip-row{border-bottom:1.5px solid var(--iso-ink)!important}
${T} .side-splitter,${T} .right-splitter{background:transparent!important}

/* logo: an isometric cube instead of the sparkles */
${T} .brand-mark{background:url("${CUBE}") center/82% no-repeat,var(--iso-block)!important;border:1.5px solid var(--iso-ink)!important;
  box-shadow:3px 3px 0 var(--iso-edge-strong)!important;color:transparent!important}
${T} .brand-mark svg{opacity:0}
${T} .logo b{color:var(--iso-ink)!important;letter-spacing:-.01em}
${T} .logo small{color:var(--fg3)!important;letter-spacing:.14em}
${T} :is(.identity-orbit,.rail-orbit){border:1.5px solid var(--iso-ink)!important;border-radius:6px!important;background:url("${CUBE}") center/78% no-repeat,var(--iso-lilac)!important;box-shadow:2px 2px 0 var(--iso-edge)!important}
${T} :is(.identity-orbit,.rail-orbit)>*,${T} :is(.identity-orbit,.rail-orbit):before,${T} :is(.identity-orbit,.rail-orbit):after{display:none!important}
${T} .studio-identity{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:2px 2px 0 var(--iso-edge)!important}
${T} #modeBadge.lockpill{background:var(--iso-mint)!important;color:var(--iso-ink)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:2px 2px 0 var(--iso-mint-side)!important}

/* ---------------------------------------------------------------- blocks: buttons lift and press */
${T} :is(.btn,.mini,.pro-action,.command-hint,.cselect-btn,.method-button,#envButton){
  background:var(--iso-block)!important;background-image:none!important;color:var(--iso-ink)!important;
  border:1px solid var(--iso-ink-soft)!important;box-shadow:2px 2px 0 var(--iso-edge)!important;
  transition:transform .12s ease,box-shadow .12s ease,background-color .12s ease}
${T} :is(.btn,.mini,.pro-action,.command-hint):hover{transform:translate(-1px,-1px);box-shadow:3px 3px 0 var(--iso-edge-strong)!important;background:#fff!important}
${T} :is(.btn,.mini,.pro-action,.command-hint):active{transform:translate(2px,2px);box-shadow:0 0 0 var(--iso-edge)!important}
${T} :is(.btn.primary,.send-button,#send){background:var(--accent)!important;color:#fff!important;border-color:var(--iso-accent-side)!important;
  box-shadow:3px 3px 0 var(--iso-accent-side)!important;font-weight:650}
${T} :is(.btn.primary,.send-button,#send):hover{background:#5565e4!important;box-shadow:4px 4px 0 var(--iso-accent-side)!important}
${T} :is(.btn.primary,.send-button,#send):active{box-shadow:0 0 0 var(--iso-accent-side)!important}
${T} .btn.danger{background:#ffe1e5!important;color:#a4253a!important;border-color:rgba(199,54,74,.5)!important;box-shadow:2px 2px 0 rgba(199,54,74,.35)!important}
${T} .iconbtn{background:transparent!important;border:1px solid transparent!important;box-shadow:none!important;color:var(--fg2)!important;border-radius:6px!important}
${T} .iconbtn:hover{background:var(--iso-block)!important;border-color:var(--iso-ink-soft)!important;box-shadow:2px 2px 0 var(--iso-edge)!important;color:var(--iso-ink)!important}
${T} .linkbtn{color:var(--aew-accent-text)!important}
${T} :is(.btn,.iconbtn,.mini,.cselect-btn,.subtab,.rtab,.command-hint):focus-visible{outline:2px solid var(--accent)!important;outline-offset:2px!important}
${T} kbd,${T} .waiting b{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;border-radius:5px!important;
  box-shadow:0 2px 0 var(--iso-edge-strong)!important;color:var(--iso-ink)!important;font-family:var(--mono)!important}
${T} .command-hint kbd{box-shadow:0 1px 0 var(--iso-edge-strong)!important}

/* rails: icons sit on little tiles; the active one is a mint block */
${T} :is(.left-rail,.right-rail) button{border:1px solid transparent!important;border-radius:7px!important;background:transparent!important;box-shadow:none!important;color:var(--fg2)!important}
${T} :is(.left-rail,.right-rail) button:hover{background:var(--iso-block)!important;border-color:var(--iso-ink-soft)!important;box-shadow:2px 2px 0 var(--iso-edge)!important;color:var(--iso-ink)!important}
${T} :is(.left-rail,.right-rail) button.active{background:var(--iso-mint)!important;border-color:var(--iso-ink)!important;box-shadow:2px 2px 0 var(--iso-mint-side)!important;color:var(--iso-ink)!important}
${T} :is(.left-rail,.right-rail) button.active::before{display:none!important}
${T} .rail-cap{background:var(--iso-butter)!important;color:var(--iso-ink)!important;border:1.5px solid var(--iso-ink)!important;box-shadow:2px 2px 0 var(--iso-butter-side)!important}

/* request tabs: tiles on the paper; the open one gets an ink frame and an indigo top edge */
${T} .rtab{background:transparent!important;border:1px solid transparent!important;box-shadow:none!important;color:var(--fg2)!important}
${T} .rtab:hover{background:var(--hover)!important}
${T} .rtab.active{background:var(--iso-block)!important;border-color:var(--iso-ink-soft)!important;color:var(--iso-ink)!important;
  box-shadow:inset 0 3px 0 var(--accent),2px 2px 0 var(--iso-edge)!important}
${T} .newtab,${T} .tab-overflow-btn{color:var(--fg2)!important;background:transparent!important;border:1px solid transparent!important;box-shadow:none!important}
${T} .newtab:hover,${T} .tab-overflow-btn:hover{background:var(--iso-block)!important;border-color:var(--iso-ink-soft)!important;box-shadow:2px 2px 0 var(--iso-edge)!important}

/* section tabs: the active one is a lilac block */
${T} .subtabs{border-bottom-color:var(--line2)!important}
${T} .subtab{color:var(--fg2)!important;border:1px solid transparent!important;border-radius:6px!important;background:transparent!important;box-shadow:none!important}
${T} .subtab:hover{background:var(--hover)!important;color:var(--iso-ink)!important}
${T} .subtab.active{background:var(--iso-lilac)!important;color:var(--iso-ink)!important;border-color:var(--iso-ink)!important;box-shadow:2px 2px 0 var(--iso-lilac-side)!important}
${T} .subtab.active::after{display:none!important}
${T} .subtab .cnt:not(:empty){background:var(--iso-butter)!important;color:var(--iso-ink)!important;border:1px solid var(--iso-ink-soft)!important;border-radius:4px}
${T} .subtab .cnt:not(:empty):not(.is-dot){display:inline-block;min-width:18px;padding:0 5px;line-height:16px;text-align:center;font-size:10.5px;font-weight:700}
${T} .subtab .cnt.is-dot:not(:empty){background:transparent!important;border:0!important;box-shadow:none!important;padding:0;min-width:0;color:#4a55c8!important;font-size:8px;vertical-align:2px;margin-left:5px}
${T} .subtab .cnt:empty{border:0!important;background:transparent!important;box-shadow:none!important}
${T} :is(.eng-segment,.viewsel){background:var(--bg2)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:none!important}
${T} :is(.eng-segment,.viewsel)>button{background:transparent!important;border:0!important;color:var(--fg2)!important;box-shadow:none!important}
${T} :is(.eng-segment,.viewsel)>button.active{background:var(--iso-sky)!important;color:var(--iso-ink)!important;box-shadow:inset 0 0 0 1px var(--iso-ink-soft),2px 2px 0 var(--iso-sky-side)!important}

/* URL bar: one ink-framed block; method + URL inside, Send next to it */
${T} .urlwrap{background:var(--iso-block)!important;border:1.5px solid var(--iso-ink)!important;box-shadow:3px 3px 0 var(--iso-edge-strong)!important}
${T} .urlwrap:focus-within{box-shadow:3px 3px 0 var(--accent)!important}
${T} #methodButton{background:var(--iso-butter)!important;border:0!important;border-right:1.5px solid var(--iso-ink)!important;box-shadow:none!important}
${T} .resolved{color:var(--fg3)!important}

/* fields: white cards with an ink hairline */
${T} :is(${FIELDS}){background:var(--input)!important;background-image:none!important;border:1px solid var(--iso-ink-soft)!important;color:var(--fg)!important;box-shadow:none!important}
${T} :is(${FIELDS}):focus{border-color:var(--accent)!important;box-shadow:0 0 0 3px var(--choice-soft)!important;outline:none!important}
${T} .cselect.open>.cselect-btn,${T} .cselect-btn:focus{border-color:var(--accent)!important}
${T} #codePane .code-toolbar .code-language{background:var(--input)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:2px 2px 0 var(--iso-edge)!important}
${T} #codePane .code-toolbar .code-language .cselect-btn{border:0!important;box-shadow:none!important;background:transparent!important}
${T} input[type=checkbox],${T} input[type=radio]{accent-color:var(--accent)}
${T} .switch.on{background:var(--accent)!important}

/* tables: ink-framed sheets */
${T} table.kv{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:3px 3px 0 var(--iso-edge)!important}
${T} table.kv thead :is(td,th){background:var(--bg2)!important;color:var(--fg2)!important}
${T} table.kv :is(td,th){border-color:var(--line)!important}

/* sidebar tree */
${T} .side-head{color:var(--fg2)!important;background:transparent!important}
${T} #sideBody>.side-head,${T} #sideBody .hist-day{background:var(--bg)!important}
${T} .node{color:var(--fg)!important;border-radius:6px!important}
${T} .node:hover{background:var(--hover)!important}
${T} :is(.node.sel,.node.active){background:var(--iso-lilac)!important;box-shadow:inset 3px 0 0 var(--accent)!important;color:var(--iso-ink)!important}
${T} .meth{font-weight:700!important}

/* menus, popovers, dialogs: paper cards lifted off the page */
${T} :is(.cselect-menu,.menu,.sugg,.theme-menu,.acct-menu,.bell-menu,.method-menu){background:var(--iso-block)!important;background-image:none!important;
  border:1.5px solid var(--iso-ink)!important;border-radius:10px!important;box-shadow:5px 5px 0 var(--iso-edge-strong)!important;backdrop-filter:none!important}
${T} :is(.cselect-opt,.menu>button,.method-option,.acct-item,.theme-opt):is(:hover,:focus-visible){background:var(--iso-lilac)!important;color:var(--iso-ink)!important}
${T} :is(.modal,.modal-card,.dialog){background:var(--bg)!important;border:1.5px solid var(--iso-ink)!important;border-radius:14px!important;box-shadow:8px 8px 0 var(--iso-edge-strong)!important}
${T} .overlay{background:rgba(38,35,46,.28)!important;backdrop-filter:none!important}
${T} .engineering-overlay>section{background:var(--bg)!important;border:1.5px solid var(--iso-ink)!important;border-radius:14px!important;box-shadow:8px 8px 0 var(--iso-edge-strong)!important}
${T} .engineering-overlay>section>header{background:var(--bg2)!important;background-image:none!important;border-bottom:1.5px solid var(--iso-ink)!important}
${T} .engineering-overlay :is(.eng-grid>button,.eng-list article){background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:3px 3px 0 var(--iso-edge)!important;border-radius:10px!important}
${T} .engineering-overlay .eng-grid>button:hover{transform:translate(-1px,-1px);box-shadow:4px 4px 0 var(--iso-edge-strong)!important}
${T} .engineering-overlay :is(.eng-nav-child.active,.eng-nav-parent.active){background:var(--iso-lilac)!important;color:var(--iso-ink)!important;box-shadow:inset 3px 0 0 var(--accent)!important}
${T} .toast{background:var(--iso-block)!important;color:var(--iso-ink)!important;border:1.5px solid var(--iso-ink)!important;box-shadow:4px 4px 0 var(--iso-edge-strong)!important}

/* status pills: pastel chips */
${T} .pill{border:1px solid var(--iso-ink-soft)!important;box-shadow:1px 1px 0 var(--iso-edge)!important}

/* response: an isometric sketch while there is nothing to show yet */
${T} .waiting{color:var(--fg2)!important}
/* the scene fits the response pane both ways: never wider than ~62% of it, never taller than the room left
   next to the text below it (it disappears in a pane too short for it rather than pushing the text out) */
${T} .waiting{container-type:size}
${T} .waiting::before{content:"";width:min(192px,62cqw,calc((100cqh - 120px) * 1.6));height:auto;aspect-ratio:240/150;background:url("${SCENE}") center/contain no-repeat;opacity:.95}
@media (max-height:760px){${T} .waiting::before{width:min(144px,62cqw,calc((100cqh - 120px) * 1.6))}}
/* V115.4: while a request is in flight the scene comes alive; it scales with the response pane (width and
   window height), never wider than the pane, so it shrinks instead of being cut */
${T} .res-loading{container-type:size;padding:12px 20px;overflow:hidden}
${T} .res-loading .spinner{flex:none;width:min(220px,70cqw,calc((100cqh - 90px) * 1.6));height:auto;aspect-ratio:240/150;
  border:0!important;border-radius:0!important;background:url("${LOADING}") center/contain no-repeat!important;animation:none!important}
${T} .res-loading .msg{color:var(--fg2)!important}
/* a short response pane: the Cancel next to Send is enough, so the scene gets the room of the inline one;
   in a pane too short for a readable scene it steps aside and leaves the message */
@container (max-height:230px){
  ${T} .res-loading #cancelInline{display:none}
  ${T} .res-loading .spinner{width:min(220px,70cqw,calc((100cqh - 34px) * 1.6))}
}
@container (max-height:72px){${T} .res-loading .spinner{display:none}}

/* code + response surfaces stay calm: plain paper, mono ink */
${T} :is(.code,.out,.res-body,pre.hl,.proto-result){font-family:var(--mono)}

/* thin ink scrollbars */
${T} *{scrollbar-width:thin;scrollbar-color:rgba(38,35,46,.32) transparent}
${T} ::-webkit-scrollbar{width:10px;height:10px}
${T} ::-webkit-scrollbar-thumb{background:rgba(38,35,46,.28);border-radius:10px;border:3px solid transparent;background-clip:content-box}
${T} ::-webkit-scrollbar-track{background:transparent}

/* ---------------------------------------------------------------- V115.4: Admin panel (Features, System, Users),
   Manage users and the Engineering Center drawn like the rest of the isometric workspace: paper sheets with ink
   frames, pastel blocks with a solid offset "extrusion", lifting buttons. Colours, borders and shadows only —
   sizes and positions stay as they are. */
${T} #aewAdmin{background:rgba(38,35,46,.28)!important;backdrop-filter:none!important}
${T} #aewAdmin .aa-shell{background-color:var(--bg)!important;background-image:url("${TILE}")!important;background-size:52px 30px!important;
  border:1.5px solid var(--iso-ink)!important;border-radius:14px!important;box-shadow:8px 8px 0 var(--iso-edge-strong)!important}
${T} #aewAdmin .aa-head{background:var(--bg2)!important;border-bottom:1.5px solid var(--iso-ink)!important}
${T} #aewAdmin .aa-title h2{color:var(--iso-ink)!important}
${T} #aewAdmin .aa-tabs{background:var(--bg)!important;border:1px solid var(--iso-ink-soft)!important}
${T} #aewAdmin .aa-tabs button{color:var(--fg2)!important;border-radius:6px!important}
${T} #aewAdmin .aa-tabs button:not(.on):hover{background:var(--hover)!important;color:var(--iso-ink)!important}
${T} #aewAdmin .aa-tabs button.on{background:var(--iso-lilac)!important;color:var(--iso-ink)!important;font-weight:600;
  box-shadow:inset 0 0 0 1px var(--iso-ink),2px 2px 0 var(--iso-lilac-side)!important}
${T} #aewAdmin .aa-live{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;color:var(--fg2)!important}
${T} #aewAdmin .aa-live.on{background:var(--iso-mint)!important;color:var(--iso-ink)!important;box-shadow:2px 2px 0 var(--iso-mint-side)!important}
${T} #aewAdmin .aa-live.on i{background:var(--ok)!important;box-shadow:0 0 0 2px var(--iso-block)!important}
${T} #aewAdmin .aa-btn{background:var(--iso-block)!important;color:var(--iso-ink)!important;border:1px solid var(--iso-ink-soft)!important;
  border-radius:var(--r)!important;box-shadow:2px 2px 0 var(--iso-edge)!important;transition:transform .12s ease,box-shadow .12s ease,background-color .12s ease}
${T} #aewAdmin .aa-btn:hover{background:#fff!important;transform:translate(-1px,-1px);box-shadow:3px 3px 0 var(--iso-edge-strong)!important}
${T} #aewAdmin .aa-btn:active{transform:translate(2px,2px);box-shadow:0 0 0 var(--iso-edge)!important}
${T} #aewAdmin .aa-btn.primary{background:var(--accent)!important;color:#fff!important;border-color:var(--iso-accent-side)!important;font-weight:650;
  box-shadow:3px 3px 0 var(--iso-accent-side)!important}
${T} #aewAdmin .aa-btn.primary:hover{background:#5565e4!important;box-shadow:4px 4px 0 var(--iso-accent-side)!important}
${T} #aewAdmin .aa-btn.primary:active{box-shadow:0 0 0 var(--iso-accent-side)!important}
${T} #aewAdmin .aa-btn.danger{background:#ffe1e5!important;color:#a4253a!important;border-color:rgba(199,54,74,.5)!important;box-shadow:2px 2px 0 rgba(199,54,74,.35)!important}
${T} #aewAdmin .aa-btn.danger.confirm{background:var(--err)!important;color:#fff!important;border-color:#8f2536!important;box-shadow:2px 2px 0 #8f2536!important}
${T} #aewAdmin :is(.aa-btn,.aa-link,.aa-tabs button,.aa-pills button,.aa-nav button):focus-visible{outline:2px solid var(--accent)!important;outline-offset:2px!important}
/* left column: a paper strip; the nav rows become lilac tiles on hover */
${T} #aewAdmin .aa-side{background:var(--bg2)!important;border-right:1.5px solid var(--iso-ink)!important}
${T} #aewAdmin .aa-nav button{color:var(--fg2)!important;border-radius:6px!important}
${T} #aewAdmin .aa-nav button:hover{background:var(--iso-lilac)!important;color:var(--iso-ink)!important;box-shadow:inset 3px 0 0 var(--accent)!important}
${T} #aewAdmin .aa-nav em{background:#ffe1e5!important;color:#a4253a!important;border:1px solid rgba(199,54,74,.4)!important;border-radius:4px!important}
${T} #aewAdmin .aa-nav button.allon em{background:var(--iso-block)!important;color:var(--fg3)!important;border:1px solid var(--line2)!important}
${T} #aewAdmin :is(.aa-opts,.aa-hist){border-top-color:var(--line2)!important}
${T} #aewAdmin .aa-hist div{border-bottom-color:var(--line2)!important}
${T} #aewAdmin .aa-hist .off{color:var(--err)!important}${T} #aewAdmin .aa-hist .on{color:var(--ok)!important}
/* fields */
${T} #aewAdmin :is(.aa-search,.aa-usearch,.aa-f input,.aa-f textarea,.aa-f select,.aa-danger input,.aa-link-out input){background:var(--input)!important;
  border:1px solid var(--iso-ink-soft)!important;color:var(--fg)!important;box-shadow:none!important}
${T} #aewAdmin :is(.aa-search,.aa-usearch,.aa-f input,.aa-f textarea,.aa-f select,.aa-danger input,.aa-link-out input):focus{border-color:var(--accent)!important;
  box-shadow:0 0 0 3px var(--choice-soft)!important}
${T} #aewAdmin .aa-f.bad :is(input,select){border-color:var(--err)!important}
${T} #aewAdmin input[type=checkbox]{accent-color:var(--accent)}
/* sheets: feature groups, system cards, the new/edit user form, the users table */
${T} #aewAdmin :is(.aa-group,.aa-card,.aa-uform,.aa-utable){background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;
  border-radius:10px!important;box-shadow:3px 3px 0 var(--iso-edge)!important}
${T} #aewAdmin .aa-uform{border-color:var(--iso-ink)!important;box-shadow:4px 4px 0 var(--iso-lilac-side)!important}
${T} #aewAdmin .aa-ghead{background:var(--bg2)!important}
${T} #aewAdmin .aa-ghead h3,${T} #aewAdmin .aa-card h3,${T} #aewAdmin .aa-uform h3{color:var(--iso-ink)!important}
${T} #aewAdmin .aa-rows{background:var(--iso-block)!important;border-top-color:var(--line2)!important}
${T} #aewAdmin .aa-row{border-bottom-color:var(--line)!important}
${T} #aewAdmin :is(.aa-row,.aa-utable tbody tr):hover :is(td),${T} #aewAdmin .aa-row:hover{background:var(--hover)!important}
${T} #aewAdmin .aa-utable th{background:var(--bg2)!important;color:var(--fg2)!important;border-bottom:1.5px solid var(--iso-ink-soft)!important}
${T} #aewAdmin .aa-utable td{border-bottom-color:var(--line)!important}
${T} #aewAdmin .aa-utable tr.editing td{background:var(--iso-lilac)!important}
${T} #aewAdmin .aa-who b{color:var(--iso-ink)!important}
${T} #aewAdmin .aa-av{box-shadow:0 0 0 1.5px var(--iso-ink),2px 2px 0 1.5px var(--iso-edge)!important}
${T} #aewAdmin .aa-av i{border-color:var(--iso-block)!important;box-shadow:0 0 0 1px var(--iso-ink)!important}
/* chips, badges, filter pills: pastel tiles */
${T} #aewAdmin :is(.aa-chip,.aa-badge,.aa-lock,.aa-api){background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;color:var(--fg2)!important;border-radius:5px!important}
${T} #aewAdmin .aa-chip{box-shadow:2px 2px 0 var(--iso-edge)!important}
${T} #aewAdmin .aa-chip b{color:var(--iso-ink)!important}
${T} #aewAdmin .aa-chip.hot{background:#ffe1e5!important;color:#a4253a!important;border-color:rgba(199,54,74,.5)!important}
${T} #aewAdmin .aa-chip.warm{background:var(--iso-butter)!important;color:var(--iso-ink)!important;box-shadow:2px 2px 0 var(--iso-butter-side)!important}
${T} #aewAdmin .aa-badge.admin{background:var(--iso-lilac)!important;color:var(--iso-ink)!important}
${T} #aewAdmin .aa-badge.ok{background:var(--iso-mint)!important;color:#145a3b!important}
${T} #aewAdmin .aa-badge.warn{background:var(--iso-butter)!important;color:#7a4a08!important}
${T} #aewAdmin .aa-badge.bad{background:#ffe1e5!important;color:#a4253a!important}
${T} #aewAdmin .aa-pills button{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;color:var(--fg2)!important;border-radius:6px!important;box-shadow:2px 2px 0 var(--iso-edge)!important}
${T} #aewAdmin .aa-pills button:hover{color:var(--iso-ink)!important;background:#fff!important}
${T} #aewAdmin .aa-pills button.on{background:var(--iso-lilac)!important;color:var(--iso-ink)!important;border-color:var(--iso-ink)!important;box-shadow:2px 2px 0 var(--iso-lilac-side)!important}
${T} #aewAdmin .aa-link{color:var(--aew-accent-text)!important;font-weight:550}
${T} #aewAdmin .aa-link:hover{background:var(--iso-lilac)!important}
${T} #aewAdmin .aa-link.danger{color:#a4253a!important}${T} #aewAdmin .aa-link.danger:hover{background:#ffe1e5!important}
/* notices */
${T} #aewAdmin .aa-ok{background:var(--iso-mint)!important;color:var(--iso-ink)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:2px 2px 0 var(--iso-mint-side)!important}
${T} #aewAdmin .aa-err{background:#ffe1e5!important;color:#a4253a!important;border:1px solid rgba(199,54,74,.5)!important}
${T} #aewAdmin .aa-bulk{background:var(--iso-butter)!important;border:1px solid var(--iso-ink)!important;box-shadow:3px 3px 0 var(--iso-butter-side)!important;color:var(--iso-ink)!important}
${T} #aewAdmin .aa-invites{background:var(--iso-block)!important;border:1px dashed var(--iso-ink-soft)!important}
${T} #aewAdmin :is(.aa-danger,.aa-signins){border-top-color:var(--line2)!important}

/* Engineering Center: the workspace behind it is hidden while it is open, so the backdrop is the grid paper */
${T} .engineering-overlay{background-color:var(--bg3)!important;background-image:url("${TILE}")!important;background-size:52px 30px!important;backdrop-filter:none!important}
${T} .engineering-overlay>section>header>div>span{color:var(--aew-accent-text)!important}
${T} .engineering-overlay>section>header h2{color:var(--iso-ink)!important}
${T} .engineering-overlay>section>header>button{background:var(--iso-block)!important;color:var(--iso-ink)!important;border:1px solid var(--iso-ink-soft)!important;
  box-shadow:2px 2px 0 var(--iso-edge)!important;transition:transform .12s ease,box-shadow .12s ease}
${T} .engineering-overlay>section>header>button:hover{background:#ffe1e5!important;transform:translate(-1px,-1px);box-shadow:3px 3px 0 var(--iso-edge-strong)!important}
${T} .engineering-layout>nav{background:var(--bg2)!important;border-right:1.5px solid var(--iso-ink)!important}
${T} .engineering-overlay .eng-nav-collapse{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;color:var(--fg2)!important;box-shadow:2px 2px 0 var(--iso-edge)!important}
${T} .engineering-overlay .eng-nav-collapse:hover{color:var(--iso-ink)!important;background:#fff!important}
${T} .engineering-overlay :is(.eng-nav-child,.eng-nav-parent):not(.active):hover{background:var(--hover)!important;color:var(--iso-ink)!important}
${T} .engineering-overlay :is(.eng-nav-child.active,.eng-nav-parent.active){box-shadow:inset 3px 0 0 var(--accent),inset 0 0 0 1px var(--iso-ink-soft)!important}
${T} .engineering-overlay .eng-grid>button{color:var(--iso-ink)!important}
${T} .engineering-overlay :is(.eng-project-registry,.eng-member-invite,.eng-health-summary,.eng-ai-card,.eng-dbg-list,.proto-log,details.proto-options,.trace-detail){
  background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:3px 3px 0 var(--iso-edge)!important}
${T} .engineering-overlay .eng-dropzone{background:var(--iso-sky)!important;border:1.5px dashed var(--iso-ink)!important;box-shadow:3px 3px 0 var(--iso-sky-side)!important}
${T} .engineering-overlay .eng-dropzone:hover,${T} .engineering-overlay .eng-dropzone.dragging{background:#c6defc!important}
${T} .engineering-overlay .eng-warning{background:var(--iso-butter)!important;border:1px solid var(--iso-ink-soft)!important;color:var(--iso-ink)!important;box-shadow:2px 2px 0 var(--iso-butter-side)!important}
${T} .engineering-overlay :is(.eng-error,.engineering-error,.proto-error){background:#ffe1e5!important;border-color:rgba(199,54,74,.5)!important;color:#a4253a!important}
${T} .engineering-overlay .eng-chip{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;color:var(--fg2)!important;border-radius:6px!important;box-shadow:2px 2px 0 var(--iso-edge)!important}
${T} .engineering-overlay .eng-chip.active{background:var(--iso-lilac)!important;border-color:var(--iso-ink)!important;color:var(--iso-ink)!important;box-shadow:2px 2px 0 var(--iso-lilac-side)!important}
${T} .engineering-overlay .eng-chip.tone-ok.active{background:var(--iso-mint)!important;box-shadow:2px 2px 0 var(--iso-mint-side)!important}
${T} .engineering-overlay .eng-chip.tone-error.active{background:#ffe1e5!important;box-shadow:2px 2px 0 rgba(199,54,74,.45)!important}
${T} .engineering-overlay .eng-list article[data-tone]{border-left:3px solid var(--row)!important}
${T} .engineering-overlay :is(.eng-section-title h3,.eng-list article strong){color:var(--iso-ink)!important}

@media (prefers-reduced-motion:reduce){
  ${T} :is(.btn,.mini,.pro-action,.command-hint,.engineering-overlay .eng-grid>button){transition:none!important}
  ${T} #aewAdmin .aa-btn,${T} .engineering-overlay>section>header>button{transition:none!important}
}
`;

  function install() {
    if (document.getElementById('aew-theme-isometric')) return;
    const style = document.createElement('style');
    style.id = 'aew-theme-isometric';
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }
  if (document.head) install(); else document.addEventListener('DOMContentLoaded', install, { once: true });
})();
