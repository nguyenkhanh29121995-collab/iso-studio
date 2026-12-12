/* Isometric theme (V111) — and, since Iso Studio, the two Studio themes built on it.
 *
 * Studio (paper) and Studio Ink (dark) are the API workspace in the design language of Iso Draw Studio, so
 * the two modules of Iso Studio look like one product: Iso Draw's paper, ink and extrusion colours, its teal
 * selection and its lime primary action. They reuse every rule below; only the tokens differ (and a short
 * list of studio overrides at the end). All colours of the rules are tokens now — the Isometric values are
 * unchanged, so that theme looks exactly as before.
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

  const T = 'html:is([data-theme="isometric"],[data-theme="studio"],[data-theme="studio-ink"])';
  const S = 'html:is([data-theme="studio"],[data-theme="studio-ink"])';
  const SP = 'html[data-theme="studio"]';
  const SI = 'html[data-theme="studio-ink"]';
  const TILE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 52 30'%3E%3Cpath d='M0 0L52 30M0 30L52 0' stroke='%2326232e' stroke-opacity='.05' stroke-width='1'/%3E%3Ccircle cx='26' cy='15' r='1' fill='%2326232e' fill-opacity='.13'/%3E%3Ccircle cx='0' cy='0' r='1' fill='%2326232e' fill-opacity='.13'/%3E%3Ccircle cx='52' cy='0' r='1' fill='%2326232e' fill-opacity='.13'/%3E%3Ccircle cx='0' cy='30' r='1' fill='%2326232e' fill-opacity='.13'/%3E%3Ccircle cx='52' cy='30' r='1' fill='%2326232e' fill-opacity='.13'/%3E%3C/svg%3E";
  const TILE_DARK = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 52 30'%3E%3Cpath d='M0 0L52 30M0 30L52 0' stroke='%23ece7db' stroke-opacity='.045' stroke-width='1'/%3E%3Ccircle cx='26' cy='15' r='1' fill='%23ece7db' fill-opacity='.10'/%3E%3Ccircle cx='0' cy='0' r='1' fill='%23ece7db' fill-opacity='.10'/%3E%3Ccircle cx='52' cy='0' r='1' fill='%23ece7db' fill-opacity='.10'/%3E%3Ccircle cx='0' cy='30' r='1' fill='%23ece7db' fill-opacity='.10'/%3E%3Ccircle cx='52' cy='30' r='1' fill='%23ece7db' fill-opacity='.10'/%3E%3C/svg%3E";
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
  --input:#fffdf8; --shadow:var(--iso-o-6x6) rgba(38,35,46,.10),0 18px 40px rgba(60,48,20,.14);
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
  /* V-studio: every colour the rules use is a token */
  --iso-paper:var(--bg); --iso-tile:url("${TILE}"); --iso-frame:var(--iso-ink); --iso-rule:var(--iso-ink);
  --iso-block-hover:#fff; --iso-on-accent:#fff; --iso-accent-hover:#5565e4;
  --iso-danger-bg:#ffe1e5; --iso-danger-ink:#a4253a; --iso-danger-line:rgba(199,54,74,.5); --iso-danger-edge:rgba(199,54,74,.35); --iso-danger-side:#8f2536;
  --iso-overlay:rgba(38,35,46,.28); --iso-scroll:rgba(38,35,46,.3); --iso-pane:rgba(251,247,239,.86);
  --iso-ok-ink:#145a3b; --iso-warn-ink:#7a4a08; --iso-sky-hover:#c6defc;
  /* geometry as tokens: the extrusion offsets (--iso-o-AxB = "Apx Bpx 0"), the radii and the frame width.
     These are the Isometric values; the Studio themes take Iso Draw's (below). */
  --iso-o-1x1:1px 1px 0; --iso-o-1x2:1px 2px 0; --iso-o-2x2:2px 2px 0; --iso-o-2x3:2px 3px 0; --iso-o-3x3:3px 3px 0;
  --iso-o-3x4:3px 4px 0; --iso-o-4x4:4px 4px 0; --iso-o-5x5:5px 5px 0; --iso-o-5x6:5px 6px 0; --iso-o-6x6:6px 6px 0;
  --iso-o-8x8:8px 8px 0;
  --iso-r4:4px; --iso-r5:5px; --iso-r6:6px; --iso-r7:7px; --iso-r10:10px; --iso-r14:14px; --iso-bw:1.5px;
}

/* ---------------------------------------------------------------- Studio (paper): Iso Draw Studio's palette */
${SP}{
  color-scheme:light;
  --accent:#0f8f86; --choice:#0f8f86; --choice-soft:rgba(15,143,134,.2);
  --bg:#fbf9f4; --bg2:#fbf9f4; --bg3:#f1ede3; --hover:rgba(43,42,39,.055);
  --line:#e9e3d6; --line2:#ddd6c7;
  --fg:#2b2a27; --fg2:#5d594f; --fg3:#8a8475;
  --input:#fffdf8; --shadow:3px 4px 0 #cbc0ad,6px 10px 22px rgba(43,42,39,.11);
  --ok:#2f8a4c; --warn:#b07d20; --err:#c8402b; --var-ok:#0f8f86; --var-bad:#c8402b;
  --j-key:#0b6f68; --j-str:#4f7d1f; --j-num:#a5541a; --j-bool:#7a4ccf; --j-null:#8a8475; --j-punct:#5d594f;
  --code-key:#0b6f68; --code-string:#4f7d1f; --code-number:#a5541a; --code-keyword:#a2347a; --code-comment:#8a8475;
  --syn-ident:#2b2a27; --syn-prop:#0b6f68; --syn-fn:#3d5fc0; --syn-pm:#7a4ccf; --syn-kw:#a2347a; --syn-str:#4f7d1f;
  --syn-num:#a5541a; --syn-lit:#7a4ccf; --syn-comment:#8a8475; --syn-op:#5d594f; --syn-punc:#8a8475; --syn-assert:#0b6f68;
  --syn-chain:#7a4ccf; --syn-not:#c8402b; --syn-title:#8a4a12; --syn-tint:transparent; --syn-not-bg:rgba(200,64,43,.08);
  --aew-accent-text:#0b6f68; --aew-ok-text:#2a7a43;
  --get:#2f8a4c; --post:#a9740f; --put:#3d6fd6; --patch:#7a4ccf; --delete:#c8402b; --head:#6f6a5f; --options:#a23f9a;
  --iso-ink:#2b2a27; --iso-ink-soft:#cbc0ad; --iso-edge:#ddd4c4; --iso-edge-strong:#cbc0ad;
  --iso-block:#fffdf8; --iso-side:#ddd4c4;
  /* selected and hovered rows, tabs and pills use Iso Draw's teal (--accent-soft / --accent-line), not the Isometric lilac */
  --iso-lilac:#dff0ea; --iso-lilac-side:#9fcfc6; --iso-mint:#dff0ea; --iso-mint-side:#9fcfc6;
  --iso-peach:#fbe3d3; --iso-peach-side:#e8b99a; --iso-sky:#dfeaf8; --iso-sky-side:#a9c4e6;
  --iso-butter:#f8ecc2; --iso-butter-side:#dcc47a; --iso-accent-side:#0b4f4b;
  --iso-paper:#f4f1e9; --iso-frame:#cbc0ad; --iso-rule:#ddd6c7;
  --iso-block-hover:#ffffff; --iso-on-accent:#ffffff; --iso-accent-hover:#0c7d75;
  --iso-overlay:rgba(43,42,39,.26); --iso-scroll:rgba(43,42,39,.24); --iso-pane:rgba(251,249,244,.92);
  --iso-brand:#b9e08d; --iso-brand-2:#a6d672; --iso-brand-ink:#24321a; --iso-cta-edge:#2b2a27;
  /* selection: Iso Draw's --accent-ink / --accent-soft / --accent-line (design/tokens.css) */
  --iso-on-ink:#0b4f4b; --iso-sel-bg:#0b4f4b; --iso-sel-fg:#ffffff; --iso-asoft:#dff0ea; --iso-aline:#9fcfc6;
}
/* ---------------------------------------------------------------- Studio Ink (dark): Iso Draw's dark theme */
${SI}{
  color-scheme:dark;
  --accent:#3cc2b4; --choice:#3cc2b4; --choice-soft:rgba(60,194,180,.22);
  --bg:#24231f; --bg2:#24231f; --bg3:#2c2a25; --hover:rgba(236,231,219,.06);
  --line:#322f29; --line2:#3a372f;
  --fg:#ece7db; --fg2:#c3bdaf; --fg3:#9a9384;
  --input:#1f1e1a; --shadow:3px 4px 0 #0a0908,6px 10px 24px rgba(0,0,0,.45);
  --ok:#7fcf8f; --warn:#e0b45c; --err:#ff8a74; --var-ok:#3cc2b4; --var-bad:#ff8a74;
  --j-key:#8fd6cc; --j-str:#b9e08d; --j-num:#f0b28f; --j-bool:#c7b2ff; --j-null:#9a9384; --j-punct:#9a9384;
  --code-key:#8fd6cc; --code-string:#b9e08d; --code-number:#f0b28f; --code-keyword:#f29ac8; --code-comment:#8f897c;
  --syn-ident:#ece7db; --syn-prop:#8fd6cc; --syn-fn:#9fb8ff; --syn-pm:#c7b2ff; --syn-kw:#f29ac8; --syn-str:#b9e08d;
  --syn-num:#f0b28f; --syn-lit:#c7b2ff; --syn-comment:#8f897c; --syn-op:#c3bdaf; --syn-punc:#9a9384; --syn-assert:#8fd6cc;
  --syn-chain:#c7b2ff; --syn-not:#ff8a74; --syn-title:#f0c58f; --syn-tint:transparent; --syn-not-bg:rgba(255,138,116,.1);
  --aew-accent-text:#7fdccf; --aew-ok-text:#9fdca9;
  --get:#7fcf8f; --post:#e9c46a; --put:#8fb3ff; --patch:#c3a6ff; --delete:#ff8f80; --head:#b3ad9f; --options:#e59ad8;
  --iso-ink:#ece7db; --iso-ink-soft:#4a463c; --iso-edge:#11100d; --iso-edge-strong:#0a0908;
  --iso-block:#2c2a25; --iso-side:#11100d;
  --iso-lilac:#1d3330; --iso-lilac-side:#2f6159; --iso-mint:#1d3330; --iso-mint-side:#0f1f1d;
  --iso-peach:#47352a; --iso-peach-side:#2a1f18; --iso-sky:#24344a; --iso-sky-side:#162131;
  --iso-butter:#453d22; --iso-butter-side:#2a2512; --iso-accent-side:#0b3b37;
  --iso-paper:#1c1b18; --iso-tile:url("${TILE_DARK}"); --iso-frame:#4a463c; --iso-rule:#3a372f;
  --iso-block-hover:#34322c; --iso-on-accent:#10201e; --iso-accent-hover:#52d0c3;
  --iso-danger-bg:#4a2620; --iso-danger-ink:#ffb4a6; --iso-danger-line:rgba(255,138,116,.45); --iso-danger-edge:rgba(0,0,0,.5); --iso-danger-side:#2a120e;
  --iso-overlay:rgba(0,0,0,.45); --iso-scroll:rgba(236,231,219,.2); --iso-pane:rgba(36,35,31,.94);
  --iso-ok-ink:#a8e6b4; --iso-warn-ink:#f3d391; --iso-sky-hover:#2d4260;
  --iso-brand:#a6d672; --iso-brand-2:#b9e08d; --iso-brand-ink:#1b2612; --iso-cta-edge:#0a0908;
  /* selection in Iso Draw's dark theme: the bright teal is the chosen block, its text the teal itself */
  --iso-on-ink:#3cc2b4; --iso-sel-bg:#3cc2b4; --iso-sel-fg:#0b1716; --iso-asoft:#1d3330; --iso-aline:#2f6159;
}
/* ---------------------------------------------------------------- Studio geometry: Iso Draw's (design/tokens.css)
   Surfaces stand on the paper with a thin extrusion down-right: controls 1px 2px (--sh-1), cards 2px 3px (--sh-2),
   menus and panels 3px 4px (--sh-3), dialogs 5px 6px (--sh-4); radii 8 (controls) / 12 (cards) / 16 (dialogs);
   1px outlines. Every rule of this file and of workspace.css that uses these tokens follows. */
${S}{
  --iso-o-1x1:1px 1px 0; --iso-o-1x2:1px 2px 0; --iso-o-2x2:1px 2px 0; --iso-o-2x3:2px 3px 0; --iso-o-3x3:2px 3px 0;
  --iso-o-3x4:3px 4px 0; --iso-o-4x4:3px 4px 0; --iso-o-5x5:5px 6px 0; --iso-o-5x6:5px 6px 0; --iso-o-6x6:5px 6px 0;
  --iso-o-8x8:5px 6px 0;
  --iso-r4:6px; --iso-r5:6px; --iso-r6:8px; --iso-r7:8px; --iso-r10:12px; --iso-r14:16px; --iso-bw:1px;
  --r:8px; --r-lg:12px;
}
${T} body{font-family:var(--sans);background-color:var(--iso-paper);background-image:var(--iso-tile);background-size:52px 30px;
  -webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}
${T} ::selection{background:var(--iso-lilac);color:var(--iso-ink)}
${T} .studio-ambient{display:none!important}
${T} :is(.identity-orbit,.rail-orbit):before,${T} :is(.identity-orbit,.rail-orbit):after{animation:none!important}

/* ---------------------------------------------------------------- chrome: paper surfaces, ink rules */
${T} :is(.topbar,.left-rail,.right-rail,.footbar,.tabstrip-row){background:var(--bg2)!important;background-image:none!important;box-shadow:none!important;backdrop-filter:none!important}
${T} .topbar{border-bottom:var(--iso-bw) solid var(--iso-rule)!important}
${T} .footbar{border-top:var(--iso-bw) solid var(--iso-rule)!important}
${T} :is(aside.sidebar,.side-body){background:var(--bg)!important;background-image:none!important}
${T} aside.sidebar{border-right:var(--iso-bw) solid var(--iso-rule)!important}
${T} .right-sidebar{background:var(--bg)!important;border-left:var(--iso-bw) solid var(--iso-rule)!important}
${T} .left-rail{border-right:1px solid var(--line2)!important}
${T} .right-rail{border-left:1px solid var(--line2)!important}
${T} :is(.main,.request-workspace){background:transparent!important}
${T} :is(.pane-req,.pane-res,#reqPanel,#resPanel,#specialPane){background:var(--iso-pane)!important;background-image:none!important}
${T} .tabstrip-row{border-bottom:var(--iso-bw) solid var(--iso-rule)!important}
${T} .side-splitter,${T} .right-splitter{background:transparent!important}

/* logo: an isometric cube instead of the sparkles */
${T} .brand-mark{background:url("${CUBE}") center/82% no-repeat,var(--iso-block)!important;border:var(--iso-bw) solid var(--iso-frame)!important;
  box-shadow:var(--iso-o-3x3) var(--iso-edge-strong)!important;color:transparent!important}
${T} .brand-mark svg{opacity:0}
${T} .logo b{color:var(--iso-ink)!important;letter-spacing:-.01em}
${T} .logo small{color:var(--fg3)!important;letter-spacing:.14em}
${T} :is(.identity-orbit,.rail-orbit){border:var(--iso-bw) solid var(--iso-frame)!important;border-radius:var(--iso-r6)!important;background:url("${CUBE}") center/78% no-repeat,var(--iso-lilac)!important;box-shadow:var(--iso-o-2x2) var(--iso-edge)!important}
${T} :is(.identity-orbit,.rail-orbit)>*,${T} :is(.identity-orbit,.rail-orbit):before,${T} :is(.identity-orbit,.rail-orbit):after{display:none!important}
${T} .studio-identity{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:var(--iso-o-2x2) var(--iso-edge)!important}
${T} #modeBadge.lockpill{background:var(--iso-mint)!important;color:var(--iso-ink)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:var(--iso-o-2x2) var(--iso-mint-side)!important}

/* ---------------------------------------------------------------- blocks: buttons lift and press */
${T} :is(.btn,.mini,.pro-action,.command-hint,.cselect-btn,.method-button,#envButton){
  background:var(--iso-block)!important;background-image:none!important;color:var(--iso-ink)!important;
  border:1px solid var(--iso-ink-soft)!important;box-shadow:var(--iso-o-2x2) var(--iso-edge)!important;
  transition:transform .12s ease,box-shadow .12s ease,background-color .12s ease}
${T} :is(.btn,.mini,.pro-action,.command-hint):hover{transform:translate(-1px,-1px);box-shadow:var(--iso-o-3x3) var(--iso-edge-strong)!important;background:var(--iso-block-hover)!important}
${T} :is(.btn,.mini,.pro-action,.command-hint):active{transform:translate(2px,2px);box-shadow:0 0 0 var(--iso-edge)!important}
${T} :is(.btn.primary,.send-button,#send){background:var(--accent)!important;color:var(--iso-on-accent)!important;border-color:var(--iso-accent-side)!important;
  box-shadow:var(--iso-o-3x3) var(--iso-accent-side)!important;font-weight:650}
${T} :is(.btn.primary,.send-button,#send):hover{background:var(--iso-accent-hover)!important;box-shadow:var(--iso-o-4x4) var(--iso-accent-side)!important}
${T} :is(.btn.primary,.send-button,#send):active{box-shadow:0 0 0 var(--iso-accent-side)!important}
${T} .btn.danger{background:var(--iso-danger-bg)!important;color:var(--iso-danger-ink)!important;border-color:var(--iso-danger-line)!important;box-shadow:var(--iso-o-2x2) var(--iso-danger-edge)!important}
${T} .iconbtn{background:transparent!important;border:1px solid transparent!important;box-shadow:none!important;color:var(--fg2)!important;border-radius:var(--iso-r6)!important}
${T} .iconbtn:hover{background:var(--iso-block)!important;border-color:var(--iso-ink-soft)!important;box-shadow:var(--iso-o-2x2) var(--iso-edge)!important;color:var(--iso-ink)!important}
${T} .linkbtn{color:var(--aew-accent-text)!important}
${T} :is(.btn,.iconbtn,.mini,.cselect-btn,.subtab,.rtab,.command-hint):focus-visible{outline:2px solid var(--accent)!important;outline-offset:2px!important}
${T} kbd,${T} .waiting b{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;border-radius:var(--iso-r5)!important;
  box-shadow:0 2px 0 var(--iso-edge-strong)!important;color:var(--iso-ink)!important;font-family:var(--mono)!important}
${T} .command-hint kbd{box-shadow:0 1px 0 var(--iso-edge-strong)!important}

/* rails: icons sit on little tiles; the active one is a mint block */
${T} :is(.left-rail,.right-rail) button{border:1px solid transparent!important;border-radius:var(--iso-r7)!important;background:transparent!important;box-shadow:none!important;color:var(--fg2)!important}
${T} :is(.left-rail,.right-rail) button:hover{background:var(--iso-block)!important;border-color:var(--iso-ink-soft)!important;box-shadow:var(--iso-o-2x2) var(--iso-edge)!important;color:var(--iso-ink)!important}
${T} :is(.left-rail,.right-rail) button.active{background:var(--iso-mint)!important;border-color:var(--iso-frame)!important;box-shadow:var(--iso-o-2x2) var(--iso-mint-side)!important;color:var(--iso-ink)!important}
${T} :is(.left-rail,.right-rail) button.active::before{display:none!important}
${T} .rail-cap{background:var(--iso-butter)!important;color:var(--iso-ink)!important;border:var(--iso-bw) solid var(--iso-frame)!important;box-shadow:var(--iso-o-2x2) var(--iso-butter-side)!important}

/* request tabs: tiles on the paper; the open one gets an ink frame and an indigo top edge */
${T} .rtab{background:transparent!important;border:1px solid transparent!important;box-shadow:none!important;color:var(--fg2)!important}
${T} .rtab:hover{background:var(--hover)!important}
${T} .rtab.active{background:var(--iso-block)!important;border-color:var(--iso-ink-soft)!important;color:var(--iso-ink)!important;
  box-shadow:inset 0 3px 0 var(--accent),var(--iso-o-2x2) var(--iso-edge)!important}
${T} .newtab,${T} .tab-overflow-btn{color:var(--fg2)!important;background:transparent!important;border:1px solid transparent!important;box-shadow:none!important}
${T} .newtab:hover,${T} .tab-overflow-btn:hover{background:var(--iso-block)!important;border-color:var(--iso-ink-soft)!important;box-shadow:var(--iso-o-2x2) var(--iso-edge)!important}

/* section tabs: the active one is a lilac block */
${T} .subtabs{border-bottom-color:var(--line2)!important}
${T} .subtab{color:var(--fg2)!important;border:1px solid transparent!important;border-radius:var(--iso-r6)!important;background:transparent!important;box-shadow:none!important}
${T} .subtab:hover{background:var(--hover)!important;color:var(--iso-ink)!important}
${T} .subtab.active{background:var(--iso-lilac)!important;color:var(--iso-ink)!important;border-color:var(--iso-frame)!important;box-shadow:var(--iso-o-2x2) var(--iso-lilac-side)!important}
${T} .subtab.active::after{display:none!important}
${T} .subtab .cnt:not(:empty){background:var(--iso-butter)!important;color:var(--iso-ink)!important;border:1px solid var(--iso-ink-soft)!important;border-radius:var(--iso-r4)}
${T} .subtab .cnt:not(:empty):not(.is-dot){display:inline-block;min-width:18px;padding:0 5px;line-height:16px;text-align:center;font-size:10.5px;font-weight:700}
${T} .subtab .cnt.is-dot:not(:empty){background:transparent!important;border:0!important;box-shadow:none!important;padding:0;min-width:0;color:var(--aew-accent-text)!important;font-size:8px;vertical-align:2px;margin-left:5px}
${T} .subtab .cnt:empty{border:0!important;background:transparent!important;box-shadow:none!important}
${T} :is(.eng-segment,.viewsel){background:var(--bg2)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:none!important}
${T} :is(.eng-segment,.viewsel)>button{background:transparent!important;border:0!important;color:var(--fg2)!important;box-shadow:none!important}
${T} :is(.eng-segment,.viewsel)>button.active{background:var(--iso-sky)!important;color:var(--iso-ink)!important;box-shadow:inset 0 0 0 1px var(--iso-ink-soft),var(--iso-o-2x2) var(--iso-sky-side)!important}

/* URL bar: one ink-framed block; method + URL inside, Send next to it */
${T} .urlwrap{background:var(--iso-block)!important;border:var(--iso-bw) solid var(--iso-frame)!important;box-shadow:var(--iso-o-3x3) var(--iso-edge-strong)!important}
${T} .urlwrap:focus-within{box-shadow:var(--iso-o-3x3) var(--accent)!important}
${T} #methodButton{background:var(--iso-butter)!important;border:0!important;border-right:var(--iso-bw) solid var(--iso-frame)!important;box-shadow:none!important}
${T} .resolved{color:var(--fg3)!important}

/* fields: white cards with an ink hairline */
${T} :is(${FIELDS}){background:var(--input)!important;background-image:none!important;border:1px solid var(--iso-ink-soft)!important;color:var(--fg)!important;box-shadow:none!important}
${T} :is(${FIELDS}):focus{border-color:var(--accent)!important;box-shadow:0 0 0 3px var(--choice-soft)!important;outline:none!important}
${T} .cselect.open>.cselect-btn,${T} .cselect-btn:focus{border-color:var(--accent)!important}
${T} #codePane .code-toolbar .code-language{background:var(--input)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:var(--iso-o-2x2) var(--iso-edge)!important}
${T} #codePane .code-toolbar .code-language .cselect-btn{border:0!important;box-shadow:none!important;background:transparent!important}
${T} input[type=checkbox],${T} input[type=radio]{accent-color:var(--accent)}
${T} .switch.on{background:var(--accent)!important}

/* tables: ink-framed sheets */
${T} table.kv{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:var(--iso-o-3x3) var(--iso-edge)!important}
${T} table.kv thead :is(td,th){background:var(--bg2)!important;color:var(--fg2)!important}
${T} table.kv :is(td,th){border-color:var(--line)!important}

/* sidebar tree */
${T} .side-head{color:var(--fg2)!important;background:transparent!important}
${T} #sideBody>.side-head,${T} #sideBody .hist-day{background:var(--bg)!important}
${T} .node{color:var(--fg)!important;border-radius:var(--iso-r6)!important}
${T} .node:hover{background:var(--hover)!important}
${T} :is(.node.sel,.node.active){background:var(--iso-lilac)!important;box-shadow:inset 3px 0 0 var(--accent)!important;color:var(--iso-ink)!important}
${T} .meth{font-weight:700!important}

/* menus, popovers, dialogs: paper cards lifted off the page */
${T} :is(.cselect-menu,.menu,.sugg,.theme-menu,.acct-menu,.bell-menu,.method-menu){background:var(--iso-block)!important;background-image:none!important;
  border:var(--iso-bw) solid var(--iso-frame)!important;border-radius:var(--iso-r10)!important;box-shadow:var(--iso-o-5x5) var(--iso-edge-strong)!important;backdrop-filter:none!important}
${T} :is(.cselect-opt,.menu>button,.method-option,.acct-item,.theme-opt):is(:hover,:focus-visible){background:var(--iso-lilac)!important;color:var(--iso-ink)!important}
${T} :is(.modal,.modal-card,.dialog){background:var(--bg)!important;border:var(--iso-bw) solid var(--iso-frame)!important;border-radius:var(--iso-r14)!important;box-shadow:var(--iso-o-8x8) var(--iso-edge-strong)!important}
${T} .overlay{background:var(--iso-overlay)!important;backdrop-filter:none!important}
${T} .engineering-overlay>section{background:var(--bg)!important;border:var(--iso-bw) solid var(--iso-frame)!important;border-radius:var(--iso-r14)!important;box-shadow:var(--iso-o-8x8) var(--iso-edge-strong)!important}
${T} .engineering-overlay>section>header{background:var(--bg2)!important;background-image:none!important;border-bottom:var(--iso-bw) solid var(--iso-rule)!important}
${T} .engineering-overlay :is(.eng-grid>button,.eng-list article){background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:var(--iso-o-3x3) var(--iso-edge)!important;border-radius:var(--iso-r10)!important}
${T} .engineering-overlay .eng-grid>button:hover{transform:translate(-1px,-1px);box-shadow:var(--iso-o-4x4) var(--iso-edge-strong)!important}
${T} .engineering-overlay :is(.eng-nav-child.active,.eng-nav-parent.active){background:var(--iso-lilac)!important;color:var(--iso-ink)!important;box-shadow:inset 3px 0 0 var(--accent)!important}
${T} .toast{background:var(--iso-block)!important;color:var(--iso-ink)!important;border:var(--iso-bw) solid var(--iso-frame)!important;box-shadow:var(--iso-o-4x4) var(--iso-edge-strong)!important}

/* status pills: pastel chips */
${T} .pill{border:1px solid var(--iso-ink-soft)!important;box-shadow:var(--iso-o-1x1) var(--iso-edge)!important}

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
${T} *{scrollbar-width:thin;scrollbar-color:var(--iso-scroll) transparent}
${T} ::-webkit-scrollbar{width:10px;height:10px}
${T} ::-webkit-scrollbar-thumb{background:var(--iso-scroll);border-radius:var(--iso-r10);border:3px solid transparent;background-clip:content-box}
${T} ::-webkit-scrollbar-track{background:transparent}

/* ---------------------------------------------------------------- V115.4: Admin panel (Features, System, Users),
   Manage users and the Engineering Center drawn like the rest of the isometric workspace: paper sheets with ink
   frames, pastel blocks with a solid offset "extrusion", lifting buttons. Colours, borders and shadows only —
   sizes and positions stay as they are. */
${T} #aewAdmin{background:var(--iso-overlay)!important;backdrop-filter:none!important}
${T} #aewAdmin .aa-shell{background-color:var(--bg)!important;background-image:var(--iso-tile)!important;background-size:52px 30px!important;
  border:var(--iso-bw) solid var(--iso-frame)!important;border-radius:var(--iso-r14)!important;box-shadow:var(--iso-o-8x8) var(--iso-edge-strong)!important}
${T} #aewAdmin .aa-head{background:var(--bg2)!important;border-bottom:var(--iso-bw) solid var(--iso-rule)!important}
${T} #aewAdmin .aa-title h2{color:var(--iso-ink)!important}
${T} #aewAdmin .aa-tabs{background:var(--bg)!important;border:1px solid var(--iso-ink-soft)!important}
${T} #aewAdmin .aa-tabs button{color:var(--fg2)!important;border-radius:var(--iso-r6)!important}
${T} #aewAdmin .aa-tabs button:not(.on):hover{background:var(--hover)!important;color:var(--iso-ink)!important}
${T} #aewAdmin .aa-tabs button.on{background:var(--iso-lilac)!important;color:var(--iso-ink)!important;font-weight:600;
  box-shadow:inset 0 0 0 1px var(--iso-frame),var(--iso-o-2x2) var(--iso-lilac-side)!important}
${T} #aewAdmin .aa-live{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;color:var(--fg2)!important}
${T} #aewAdmin .aa-live.on{background:var(--iso-mint)!important;color:var(--iso-ink)!important;box-shadow:var(--iso-o-2x2) var(--iso-mint-side)!important}
${T} #aewAdmin .aa-live.on i{background:var(--ok)!important;box-shadow:0 0 0 2px var(--iso-block)!important}
${T} #aewAdmin .aa-btn{background:var(--iso-block)!important;color:var(--iso-ink)!important;border:1px solid var(--iso-ink-soft)!important;
  border-radius:var(--r)!important;box-shadow:var(--iso-o-2x2) var(--iso-edge)!important;transition:transform .12s ease,box-shadow .12s ease,background-color .12s ease}
${T} #aewAdmin .aa-btn:hover{background:var(--iso-block-hover)!important;transform:translate(-1px,-1px);box-shadow:var(--iso-o-3x3) var(--iso-edge-strong)!important}
${T} #aewAdmin .aa-btn:active{transform:translate(2px,2px);box-shadow:0 0 0 var(--iso-edge)!important}
${T} #aewAdmin .aa-btn.primary{background:var(--accent)!important;color:var(--iso-on-accent)!important;border-color:var(--iso-accent-side)!important;font-weight:650;
  box-shadow:var(--iso-o-3x3) var(--iso-accent-side)!important}
${T} #aewAdmin .aa-btn.primary:hover{background:var(--iso-accent-hover)!important;box-shadow:var(--iso-o-4x4) var(--iso-accent-side)!important}
${T} #aewAdmin .aa-btn.primary:active{box-shadow:0 0 0 var(--iso-accent-side)!important}
${T} #aewAdmin .aa-btn.danger{background:var(--iso-danger-bg)!important;color:var(--iso-danger-ink)!important;border-color:var(--iso-danger-line)!important;box-shadow:var(--iso-o-2x2) var(--iso-danger-edge)!important}
${T} #aewAdmin .aa-btn.danger.confirm{background:var(--err)!important;color:var(--iso-on-accent)!important;border-color:var(--iso-danger-side)!important;box-shadow:var(--iso-o-2x2) var(--iso-danger-side)!important}
${T} #aewAdmin :is(.aa-btn,.aa-link,.aa-tabs button,.aa-pills button,.aa-nav button):focus-visible{outline:2px solid var(--accent)!important;outline-offset:2px!important}
/* left column: a paper strip; the nav rows become lilac tiles on hover */
${T} #aewAdmin .aa-side{background:var(--bg2)!important;border-right:var(--iso-bw) solid var(--iso-rule)!important}
${T} #aewAdmin .aa-nav button{color:var(--fg2)!important;border-radius:var(--iso-r6)!important}
${T} #aewAdmin .aa-nav button:hover{background:var(--iso-lilac)!important;color:var(--iso-ink)!important;box-shadow:inset 3px 0 0 var(--accent)!important}
${T} #aewAdmin .aa-nav em{background:var(--iso-danger-bg)!important;color:var(--iso-danger-ink)!important;border:1px solid var(--iso-danger-line)!important;border-radius:var(--iso-r4)!important}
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
  border-radius:var(--iso-r10)!important;box-shadow:var(--iso-o-3x3) var(--iso-edge)!important}
${T} #aewAdmin .aa-uform{border-color:var(--iso-frame)!important;box-shadow:var(--iso-o-4x4) var(--iso-lilac-side)!important}
${T} #aewAdmin .aa-ghead{background:var(--bg2)!important}
${T} #aewAdmin .aa-ghead h3,${T} #aewAdmin .aa-card h3,${T} #aewAdmin .aa-uform h3{color:var(--iso-ink)!important}
${T} #aewAdmin .aa-rows{background:var(--iso-block)!important;border-top-color:var(--line2)!important}
${T} #aewAdmin .aa-row{border-bottom-color:var(--line)!important}
${T} #aewAdmin :is(.aa-row,.aa-utable tbody tr):hover :is(td),${T} #aewAdmin .aa-row:hover{background:var(--hover)!important}
${T} #aewAdmin .aa-utable th{background:var(--bg2)!important;color:var(--fg2)!important;border-bottom:var(--iso-bw) solid var(--iso-ink-soft)!important}
${T} #aewAdmin .aa-utable td{border-bottom-color:var(--line)!important}
${T} #aewAdmin .aa-utable tr.editing td{background:var(--iso-lilac)!important}
${T} #aewAdmin .aa-who b{color:var(--iso-ink)!important}
${T} #aewAdmin .aa-av{box-shadow:0 0 0 1.5px var(--iso-frame),2px 2px 0 1.5px var(--iso-edge)!important}
${T} #aewAdmin .aa-av i{border-color:var(--iso-block)!important;box-shadow:0 0 0 1px var(--iso-frame)!important}
/* chips, badges, filter pills: pastel tiles */
${T} #aewAdmin :is(.aa-chip,.aa-badge,.aa-lock,.aa-api){background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;color:var(--fg2)!important;border-radius:var(--iso-r5)!important}
${T} #aewAdmin .aa-chip{box-shadow:var(--iso-o-2x2) var(--iso-edge)!important}
${T} #aewAdmin .aa-chip b{color:var(--iso-ink)!important}
${T} #aewAdmin .aa-chip.hot{background:var(--iso-danger-bg)!important;color:var(--iso-danger-ink)!important;border-color:var(--iso-danger-line)!important}
${T} #aewAdmin .aa-chip.warm{background:var(--iso-butter)!important;color:var(--iso-ink)!important;box-shadow:var(--iso-o-2x2) var(--iso-butter-side)!important}
${T} #aewAdmin .aa-badge.admin{background:var(--iso-lilac)!important;color:var(--iso-ink)!important}
${T} #aewAdmin .aa-badge.ok{background:var(--iso-mint)!important;color:var(--iso-ok-ink)!important}
${T} #aewAdmin .aa-badge.warn{background:var(--iso-butter)!important;color:var(--iso-warn-ink)!important}
${T} #aewAdmin .aa-badge.bad{background:var(--iso-danger-bg)!important;color:var(--iso-danger-ink)!important}
${T} #aewAdmin .aa-pills button{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;color:var(--fg2)!important;border-radius:var(--iso-r6)!important;box-shadow:var(--iso-o-2x2) var(--iso-edge)!important}
${T} #aewAdmin .aa-pills button:hover{color:var(--iso-ink)!important;background:var(--iso-block-hover)!important}
${T} #aewAdmin .aa-pills button.on{background:var(--iso-lilac)!important;color:var(--iso-ink)!important;border-color:var(--iso-frame)!important;box-shadow:var(--iso-o-2x2) var(--iso-lilac-side)!important}
${T} #aewAdmin .aa-link{color:var(--aew-accent-text)!important;font-weight:550}
${T} #aewAdmin .aa-link:hover{background:var(--iso-lilac)!important}
${T} #aewAdmin .aa-link.danger{color:var(--iso-danger-ink)!important}${T} #aewAdmin .aa-link.danger:hover{background:var(--iso-danger-bg)!important}
/* notices */
${T} #aewAdmin .aa-ok{background:var(--iso-mint)!important;color:var(--iso-ink)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:var(--iso-o-2x2) var(--iso-mint-side)!important}
${T} #aewAdmin .aa-err{background:var(--iso-danger-bg)!important;color:var(--iso-danger-ink)!important;border:1px solid var(--iso-danger-line)!important}
${T} #aewAdmin .aa-bulk{background:var(--iso-butter)!important;border:1px solid var(--iso-frame)!important;box-shadow:var(--iso-o-3x3) var(--iso-butter-side)!important;color:var(--iso-ink)!important}
${T} #aewAdmin .aa-invites{background:var(--iso-block)!important;border:1px dashed var(--iso-ink-soft)!important}
${T} #aewAdmin :is(.aa-danger,.aa-signins){border-top-color:var(--line2)!important}

/* Engineering Center: the workspace behind it is hidden while it is open, so the backdrop is the grid paper */
${T} .engineering-overlay{background-color:var(--bg3)!important;background-image:var(--iso-tile)!important;background-size:52px 30px!important;backdrop-filter:none!important}
${T} .engineering-overlay>section>header>div>span{color:var(--aew-accent-text)!important}
${T} .engineering-overlay>section>header h2{color:var(--iso-ink)!important}
${T} .engineering-overlay>section>header>button{background:var(--iso-block)!important;color:var(--iso-ink)!important;border:1px solid var(--iso-ink-soft)!important;
  box-shadow:var(--iso-o-2x2) var(--iso-edge)!important;transition:transform .12s ease,box-shadow .12s ease}
${T} .engineering-overlay>section>header>button:hover{background:var(--iso-danger-bg)!important;transform:translate(-1px,-1px);box-shadow:var(--iso-o-3x3) var(--iso-edge-strong)!important}
${T} .engineering-layout>nav{background:var(--bg2)!important;border-right:var(--iso-bw) solid var(--iso-rule)!important}
${T} .engineering-overlay .eng-nav-collapse{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;color:var(--fg2)!important;box-shadow:var(--iso-o-2x2) var(--iso-edge)!important}
${T} .engineering-overlay .eng-nav-collapse:hover{color:var(--iso-ink)!important;background:var(--iso-block-hover)!important}
${T} .engineering-overlay :is(.eng-nav-child,.eng-nav-parent):not(.active):hover{background:var(--hover)!important;color:var(--iso-ink)!important}
${T} .engineering-overlay :is(.eng-nav-child.active,.eng-nav-parent.active){box-shadow:inset 3px 0 0 var(--accent),inset 0 0 0 1px var(--iso-ink-soft)!important}
${T} .engineering-overlay .eng-grid>button{color:var(--iso-ink)!important}
${T} .engineering-overlay :is(.eng-project-registry,.eng-member-invite,.eng-health-summary,.eng-ai-card,.eng-dbg-list,.proto-log,details.proto-options,.trace-detail){
  background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;box-shadow:var(--iso-o-3x3) var(--iso-edge)!important}
${T} .engineering-overlay .eng-dropzone{background:var(--iso-sky)!important;border:1.5px dashed var(--iso-frame)!important;box-shadow:var(--iso-o-3x3) var(--iso-sky-side)!important}
${T} .engineering-overlay .eng-dropzone:hover,${T} .engineering-overlay .eng-dropzone.dragging{background:var(--iso-sky-hover)!important}
${T} .engineering-overlay .eng-warning{background:var(--iso-butter)!important;border:1px solid var(--iso-ink-soft)!important;color:var(--iso-ink)!important;box-shadow:var(--iso-o-2x2) var(--iso-butter-side)!important}
${T} .engineering-overlay :is(.eng-error,.engineering-error,.proto-error){background:var(--iso-danger-bg)!important;border-color:var(--iso-danger-line)!important;color:var(--iso-danger-ink)!important}
${T} .engineering-overlay .eng-chip{background:var(--iso-block)!important;border:1px solid var(--iso-ink-soft)!important;color:var(--fg2)!important;border-radius:var(--iso-r6)!important;box-shadow:var(--iso-o-2x2) var(--iso-edge)!important}
${T} .engineering-overlay .eng-chip.active{background:var(--iso-lilac)!important;border-color:var(--iso-frame)!important;color:var(--iso-ink)!important;box-shadow:var(--iso-o-2x2) var(--iso-lilac-side)!important}
${T} .engineering-overlay .eng-chip.tone-ok.active{background:var(--iso-mint)!important;box-shadow:var(--iso-o-2x2) var(--iso-mint-side)!important}
${T} .engineering-overlay .eng-chip.tone-error.active{background:var(--iso-danger-bg)!important;box-shadow:var(--iso-o-2x2) var(--iso-danger-line)!important}
${T} .engineering-overlay .eng-list article[data-tone]{border-left:3px solid var(--row)!important}
${T} .engineering-overlay :is(.eng-section-title h3,.eng-list article strong){color:var(--iso-ink)!important}

@media (prefers-reduced-motion:reduce){
  ${T} :is(.btn,.mini,.pro-action,.command-hint,.engineering-overlay .eng-grid>button){transition:none!important}
  ${T} #aewAdmin .aa-btn,${T} .engineering-overlay>section>header>button{transition:none!important}
}

/* ---------------------------------------------------------------- Studio overrides: Iso Draw's component language
   (ink rail selection, teal tabs, one lime primary action, calm chrome with extrusion shadows) */
${S} .topbar{box-shadow:0 1px 0 var(--iso-rule),0 3px 0 color-mix(in srgb,var(--iso-edge) 60%,transparent)!important}
${S} .rail-cap{background:var(--iso-brand)!important;color:var(--iso-brand-ink)!important;border:1px solid var(--iso-cta-edge)!important;box-shadow:var(--iso-o-2x2) var(--iso-cta-edge)!important}
${S} .subtab .cnt:not(:empty){background:var(--bg3)!important;border-color:var(--iso-frame)!important}
${S} :is(.btn.primary,.send-button,#send){background:var(--iso-brand)!important;color:var(--iso-brand-ink)!important;border:1px solid var(--iso-cta-edge)!important;box-shadow:var(--iso-o-2x2) var(--iso-cta-edge)!important;font-weight:700}
${S} :is(.btn.primary,.send-button,#send):hover{background:var(--iso-brand-2)!important;box-shadow:var(--iso-o-3x3) var(--iso-cta-edge)!important}
${S} :is(.btn.primary,.send-button,#send):active{transform:translate(1px,1px);box-shadow:var(--iso-o-1x1) var(--iso-cta-edge)!important}
${S} #aewAdmin .aa-btn.primary{background:var(--iso-brand)!important;color:var(--iso-brand-ink)!important;border-color:var(--iso-cta-edge)!important;box-shadow:var(--iso-o-2x2) var(--iso-cta-edge)!important}
${S} #aewAdmin .aa-btn.primary:hover{background:var(--iso-brand-2)!important}
${S} .urlwrap{border:1px solid var(--iso-frame)!important;box-shadow:var(--iso-o-2x3) var(--iso-edge)!important}
${S} .urlwrap:focus-within{border-color:var(--accent)!important;box-shadow:var(--iso-o-2x3) color-mix(in srgb,var(--accent) 45%,var(--iso-edge))!important}
${S} #methodButton{border-right:1px solid var(--iso-frame)!important}
${S} :is(.cselect-menu,.menu,.sugg,.theme-menu,.acct-menu,.bell-menu,.method-menu){border:1px solid var(--iso-frame)!important;box-shadow:var(--iso-o-3x4) var(--iso-edge-strong),6px 10px 22px rgba(0,0,0,.12)!important}
${S} :is(.modal,.modal-card,.dialog),${S} .engineering-overlay>section,${S} #aewAdmin .aa-shell{border:1px solid var(--iso-frame)!important;box-shadow:var(--iso-o-5x6) var(--iso-edge-strong),14px 22px 44px rgba(0,0,0,.17)!important}
${S} .toast{border:1px solid var(--iso-frame)!important;box-shadow:var(--iso-o-3x4) var(--iso-edge-strong)!important}
${S} :is(.left-rail,.right-rail){border-color:var(--iso-rule)!important}
/* the workspace chip in the top bar is a raised card like Iso Draw's, not a square tile */
${S} .studio-identity{border-radius:var(--iso-r10)!important;border-left-width:1px!important}
/* the tabs of a dialog read like Iso Draw's panel tabs (Shapes · Layers · Comments): text with a teal underline, not a
   row of separate buttons */
${S} .ws-settings-tabs{gap:2px;padding-bottom:0;border-bottom:1px solid var(--line)!important}
${S} .ws-settings-tabs :is(.ws-settings-tab,#_){background:transparent!important;border:0!important;border-bottom:2px solid transparent!important;border-radius:var(--iso-r6) var(--iso-r6) 0 0!important;
  box-shadow:none!important;transform:none;margin-bottom:-1px;padding:6px 10px;font-size:12px;font-weight:600!important;color:var(--fg3)!important}
${S} .ws-settings-tabs :is(.ws-settings-tab,#_):hover{color:var(--fg)!important;background:color-mix(in srgb,var(--iso-asoft) 55%,transparent)!important}
${S} .ws-settings-tabs :is(.ws-settings-tab,#_).active{color:var(--iso-on-ink)!important;border-bottom-color:var(--accent)!important;background:transparent!important}
${S} .brand-mark{box-shadow:var(--iso-o-1x2) var(--iso-edge-strong)!important;border-color:var(--iso-frame)!important}
/* Iso Studio: buttons, tabs and lists move like Iso Draw's — hover lifts the block and edges it with the accent,
   pressing pushes it in; the selected item is teal with an ink-less offset edge */
${S} :is(.btn,.mini,.pro-action,.command-hint,#aewAdmin .aa-btn):not(.primary):not(.danger):not(:disabled):hover{border-color:color-mix(in srgb,var(--accent) 45%,var(--line2))!important;box-shadow:var(--iso-o-2x3) var(--iso-edge-strong)!important}
${S} :is(.btn,.mini,.pro-action,.command-hint,#aewAdmin .aa-btn):not(:disabled):active{transform:translate(0,1px);box-shadow:0 0 0 var(--iso-edge)!important}
${S} #aewAdmin .aa-nav button:hover{background:var(--iso-asoft)!important;color:var(--iso-on-ink)!important;box-shadow:inset 3px 0 0 var(--accent)!important}
${S} :is(.iconbtn,:is(.left-rail,.right-rail) button):not(.active):hover{background:var(--iso-asoft)!important;color:var(--iso-on-ink)!important;border-color:transparent!important}

/* ---------------------------------------------------------------- Selected, pressed and focused: Iso Draw's colours
   (apps/diagram/src/styles/parts/06-theme.css). Four kinds of "chosen", each as Iso Draw draws it:
     rail tool   .rb.on          deep teal block, white icon, a teal-tinted edge
     text tab    .tabs .on       teal-ink text over a 2px teal underline
     pill / seg  .seg .on, page  the raised block, teal-ink text, teal outline
     list row    layer / option  pale teal, teal-ink text (tree rows: a 3px teal bar on the left)
   Pressing anything tints it teal and pushes it 1px down; a field in focus has a teal border and a soft teal ring. */
${S} :is(.left-rail button.active,.right-rail button.active,#_){background:var(--iso-sel-bg)!important;color:var(--iso-sel-fg)!important;
  border-color:var(--iso-sel-bg)!important;box-shadow:var(--iso-o-2x3) color-mix(in srgb,var(--accent) 35%,var(--iso-edge))!important}
${S} :is(.foot-tabs button.active,.rr-tab.active,.fp-io-tab.active,.flow-runlogs-detail-tabs button.active,.fdbg-tabs button.active,
  #aewAdmin .aa-tabs button.on,#_){color:var(--iso-on-ink)!important;background:transparent!important;box-shadow:inset 0 -2px 0 var(--accent)!important}
${S} :is(.subtab.active,.rtab.active,.viewsel button.active,.fseg button.active,.eng-segment button.active,.flow-runlogs-viewtoggle button.active,
  .mini.on,.sumbtn.on,.ai-ctx-chip.on,.engineering-overlay .eng-chip.active,#aewAdmin .aa-pills button.on,.fp-bp-toggle.on,#_){
  background:var(--iso-block)!important;color:var(--iso-on-ink)!important;border-color:var(--iso-aline)!important;box-shadow:var(--iso-o-1x2) var(--iso-edge)!important;font-weight:600}
${S} :is(.cselect-opt.selected,.method-option.selected,.rd-opt.selected,.theme-opt.active,.sugg .srow.sel,.cmdk-item.active,.condition-suggest-item.active,
  .coll-contract-item.active,.ai-convo-item.active,.diff-item.sel,.tab-overflow-item.active,.oapi-step.active,[role=option][aria-selected=true],#_){
  background:var(--iso-asoft)!important;color:var(--iso-on-ink)!important}
${S} :is(.node.sel,.node.active,.env-node.active,.eng-nav-child.active,.eng-nav-parent.active,.flow-runlogs-row.selected,.flow-node.active,.fnode.selected,#_){
  background:var(--iso-asoft)!important;color:var(--iso-on-ink)!important;box-shadow:inset 3px 0 0 var(--accent)!important}
${S} :is(.cselect-opt,.menu>button,.method-option,.acct-item,.theme-opt,.cmdk-item,.tab-overflow-item):is(:hover,:focus-visible):not(.selected):not(.active){
  background:color-mix(in srgb,var(--iso-asoft) 70%,transparent)!important;color:var(--iso-on-ink)!important}
${S} :is(.foot-tabs button,.subtab,.rtab,.rr-tab,.fp-io-tab):not(.active):hover{color:var(--fg)!important;background:color-mix(in srgb,var(--iso-asoft) 55%,transparent)!important}
${S} :is(.iconbtn,.left-rail button,.right-rail button,.subtab,.rtab,.foot-tabs button,.rr-tab,.ws-settings-tab,.cselect-opt,.method-option,.mini,.node,.env-node):not(:disabled):active{
  background:color-mix(in srgb,var(--accent) 22%,var(--iso-asoft))!important;color:var(--iso-on-ink)!important;transform:translateY(1px)}
${S} :is(.switch.on,.toggle.on) :is(.knob,.track,i){border-color:var(--accent)}
${S} :is(${FIELDS.split(',').map(f => f + ':focus').join(',')}){border-color:var(--accent)!important;outline:3px solid color-mix(in srgb,var(--accent) 16%,transparent)!important;outline-offset:0}
${S} #aewAdmin .aa-uform{box-shadow:var(--iso-o-3x4) var(--iso-edge-strong)!important}
${SI} .waiting::before,${SI} .res-loading .spinner{filter:brightness(.82) saturate(.85)}
${SI} img,${SI} .uiImage{opacity:.95}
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
