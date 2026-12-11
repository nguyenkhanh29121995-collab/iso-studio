#!/usr/bin/env node
/**
 * The app's own mouse cursors (replaces every browser/OS default cursor).
 *
 * Each cursor is a 24×24 SVG drawn in the house style: ink body, a 1.5 px white outline that keeps it
 * readable on the cream paper, the dark theme and over any shape colour, a soft drop shadow, and teal
 * accents. They are written as data URIs into src/styles/parts/00-cursors.css as CSS variables
 * (--cur-default, --cur-pointer, …); every rule and every `style.cursor` in the app uses those
 * variables, each with the matching native keyword as fallback.
 *
 *   node scripts/gen-cursors.mjs        regenerate src/styles/parts/00-cursors.css after editing below
 */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const INK = '#2b2a27', TEAL = '#0ea59a', DANGER = '#c8402b';

/** Shapes drawn three times: shadow, white outline (stroke under the fill, so overlaps merge), ink body. */
function body(shapes, extra = '') {
  return `<g transform='translate(0 .9)' fill='#000' stroke='#000' stroke-width='3' stroke-linejoin='round' opacity='.22'>${shapes}</g>`
    + `<g fill='#fff' stroke='#fff' stroke-width='3' stroke-linejoin='round'>${shapes}</g>`
    + `<g fill='${INK}'>${shapes}</g>${extra}`;
}
const svg = (inner) => `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'>${inner}</svg>`;
const rot = (deg, inner) => `<g transform='rotate(${deg} 12 12)'>${inner}</g>`;

const ARROW = `<path d='M3 2 L3 18.6 L7.3 14.7 L10.1 21.1 L12.9 19.9 L10.2 13.7 L16 13.7 Z'/>`;
const arrowTip = `<path d='M4.4 5.4 L4.4 9.2' stroke='${TEAL}' stroke-width='1.4' stroke-linecap='round'/>`;
const badge = (fill, glyph) => `<circle cx='17.5' cy='17.5' r='5.6' fill='#000' opacity='.2' transform='translate(0 .8)'/>`
  + `<circle cx='17.5' cy='17.5' r='5.2' fill='${fill}' stroke='#fff' stroke-width='1.5'/>${glyph}`;

const finger = (x, y, w, h) => `<rect x='${x}' y='${y}' width='${w}' height='${h}' rx='${w / 2}'/>`;
const POINT_HAND = finger(7.6, 1.8, 3.2, 12) + finger(10.8, 8.2, 3, 6.5) + finger(13.8, 9, 3, 6) + finger(16.8, 10, 2.8, 5.5)
  + `<path d='M7.6 12 H19.6 V16.6 Q19.6 21.6 14.8 21.6 H11.8 Q9.4 21.6 7.9 19.6 L4.5 15.1 Q3.8 13.9 4.9 13.3 Q6 12.8 6.9 13.8 L7.6 14.8 Z'/>`;
const OPEN_HAND = finger(7.4, 5.2, 2.8, 9) + finger(10.3, 3.4, 2.8, 10) + finger(13.2, 3.9, 2.8, 10) + finger(16.1, 6, 2.6, 8.5)
  + `<path d='M7.4 11 H18.7 V16.2 Q18.7 21.6 13.6 21.6 H12 Q9 21.6 7.5 19.1 L4.2 13.9 Q3.6 12.7 4.7 12.2 Q5.8 11.7 6.6 12.7 L7.4 13.8 Z'/>`;
const FIST = finger(7.4, 8.6, 2.8, 5.5) + finger(10.3, 8, 2.8, 6) + finger(13.2, 8, 2.8, 6) + finger(16.1, 8.8, 2.6, 5)
  + `<path d='M7.4 11 H18.7 V16.2 Q18.7 21 13.6 21 H12 Q9 21 7.5 18.6 L6.1 16.2 Q5.5 14.6 6.6 13.6 L7.4 13.1 Z'/>`;
const knuckles = (y1, y2) => `<path d='M10.25 ${y1} V${y2} M13.15 ${y1} V${y2} M16.05 ${y1} V${y2}' stroke='#fff' stroke-width='.7' stroke-linecap='round' opacity='.55'/>`;

const MOVE = `<path d='M12 1.4 L15.6 5.6 H13.3 V10.7 H18.4 V8.4 L22.6 12 L18.4 15.6 V13.3 H13.3 V18.4 H15.6 L12 22.6 L8.4 18.4 H10.7 V13.3 H5.6 V15.6 L1.4 12 L5.6 8.4 V10.7 H10.7 V5.6 H8.4 Z'/>`;
const DOUBLE = `<path d='M1.4 12 L6 7.4 V10.6 H18 V7.4 L22.6 12 L18 16.6 V13.4 H6 V16.6 Z'/>`;
const SPLIT = `<path d='M1.4 12 L5.6 7.8 V10.6 H9.4 V13.4 H5.6 V16.2 Z M22.6 12 L18.4 7.8 V10.6 H14.6 V13.4 H18.4 V16.2 Z'/><rect x='10.1' y='3.5' width='1.5' height='17' rx='.6'/><rect x='12.4' y='3.5' width='1.5' height='17' rx='.6'/>`;
const centreDot = `<circle cx='12' cy='12' r='1.5' fill='${TEAL}'/>`;
const halo = (d, w) => `<path d='${d}' fill='none' stroke='#000' stroke-width='${w + 2}' stroke-linecap='round' opacity='.2' transform='translate(0 .8)'/>`
  + `<path d='${d}' fill='none' stroke='#fff' stroke-width='${w + 2.6}' stroke-linecap='round'/>`
  + `<path d='${d}' fill='none' stroke='${INK}' stroke-width='${w}' stroke-linecap='round'/>`;
const CROSS = 'M12 2.5 V9 M12 15 V21.5 M2.5 12 H9 M15 12 H21.5';
const IBEAM = 'M8.8 3.4 H10.6 Q12 3.4 12 4.8 Q12 3.4 13.4 3.4 H15.2 M12 4.8 V19.2 M8.8 20.6 H10.6 Q12 20.6 12 19.2 Q12 20.6 13.4 20.6 H15.2 M10 12 H14';

/** name → [svg, hotspot x, hotspot y]; the name is also the native fallback keyword */
const CURSORS = {
  default: [svg(body(ARROW, arrowTip)), 3, 2],
  pointer: [svg(body(POINT_HAND, knuckles(12.3, 14.2) + `<path d='M9.2 3.6 V5.2' stroke='${TEAL}' stroke-width='1.3' stroke-linecap='round'/>`)), 9, 2],
  grab: [svg(body(OPEN_HAND, knuckles(11.4, 13.4))), 12, 11],
  grabbing: [svg(body(FIST, knuckles(9.4, 12.6))), 12, 12],
  move: [svg(body(MOVE, centreDot)), 12, 12],
  crosshair: [svg(halo(CROSS, 1.6) + `<circle cx='12' cy='12' r='2.2' fill='none' stroke='#fff' stroke-width='2.6'/><circle cx='12' cy='12' r='2.2' fill='none' stroke='${TEAL}' stroke-width='1.4'/>`), 12, 12],
  text: [svg(halo(IBEAM, 1.5)), 12, 12],
  'not-allowed': [svg(body(ARROW) + badge('#fff', `<circle cx='17.5' cy='17.5' r='3.3' fill='none' stroke='${DANGER}' stroke-width='1.6'/><path d='M15.2 19.8 L19.8 15.2' stroke='${DANGER}' stroke-width='1.6'/>`)), 3, 2],
  help: [svg(body(ARROW) + badge(TEAL, `<path d='M15.7 16 Q15.7 14.3 17.5 14.3 Q19.3 14.3 19.3 15.8 Q19.3 16.9 18.1 17.3 Q17.5 17.6 17.5 18.4' fill='none' stroke='#fff' stroke-width='1.4' stroke-linecap='round'/><circle cx='17.5' cy='20.2' r='.85' fill='#fff'/>`)), 3, 2],
  copy: [svg(body(ARROW) + badge(TEAL, `<path d='M17.5 15 V20 M15 17.5 H20' stroke='#fff' stroke-width='1.6' stroke-linecap='round'/>`)), 3, 2],
  'ew-resize': [svg(body(DOUBLE, centreDot)), 12, 12],
  'ns-resize': [svg(rot(90, body(DOUBLE, centreDot))), 12, 12],
  'nwse-resize': [svg(rot(45, body(DOUBLE, centreDot))), 12, 12],
  'nesw-resize': [svg(rot(-45, body(DOUBLE, centreDot))), 12, 12],
  'col-resize': [svg(body(SPLIT)), 12, 12],
  'row-resize': [svg(rot(90, body(SPLIT))), 12, 12],
};

const uri = (s) => `url("data:image/svg+xml,${s.replace(/"/g, "'").replace(/[#<>%{}\n]/g, (c) => encodeURIComponent(c))}")`;
const vars = Object.entries(CURSORS).map(([name, [s, x, y]]) => `  --cur-${name}: ${uri(s)} ${x} ${y}, ${name};`).join('\n');

const css = `/* GENERATED by scripts/gen-cursors.mjs — edit the cursors there, then run \`node scripts/gen-cursors.mjs\`.
 * The app's own cursors: use \`cursor: var(--cur-<name>)\` (or \`style.cursor = 'var(--cur-<name>)'\`),
 * never a bare keyword such as \`cursor: pointer\`. Each variable falls back to that native keyword. */
:root {
${vars}
}

/* what the browser would otherwise draw with its own cursors */
html { cursor: var(--cur-default); }
a[href], button:not(:disabled), summary, select, label[for],
input:is([type="checkbox"], [type="radio"], [type="color"], [type="file"], [type="range"], [type="button"], [type="submit"], [type="reset"]):not(:disabled) { cursor: var(--cur-pointer); }
textarea, [contenteditable]:not([contenteditable="false"]),
input:is(:not([type]), [type="text"], [type="search"], [type="email"], [type="url"], [type="number"], [type="password"], [type="tel"], [type="date"], [type="time"], [type="datetime-local"]) { cursor: var(--cur-text); }
`;

const out = resolve(dirname(fileURLToPath(import.meta.url)), '../src/styles/parts/00-cursors.css');
writeFileSync(out, css);
console.log('wrote', out);
