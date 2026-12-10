import test from 'node:test';
import assert from 'node:assert/strict';
import { diffChars, renderDiffSide, pairLines } from '../../frontend/src/runtime/lib/textDiff.js';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const side = (segs, s) => segs.filter(x => x.t === '=' || x.t === s).map(x => x.t === '=' ? x.s : `[${x.s}]`).join('');

test('single character change is isolated', () => {
  const d = diffChars('REQ-004', 'REQ-005');
  assert.equal(side(d, '-'), 'REQ-00[4]'); assert.equal(side(d, '+'), 'REQ-00[5]');
});
test('insertion and deletion in the middle', () => {
  assert.equal(side(diffChars('PENDING', 'PENDING_PAYMENT'), '+'), 'PENDING[_PAYMENT]');
  assert.equal(side(diffChars('"get-specific-insurance"', '"get-insurance"'), '-'), '"get-[specific-]insurance"');
});
test('mostly different values are shown as replaced (no confetti)', () => {
  const d = diffChars('PAID', 'cancelled by user');
  assert.deepEqual(d.map(x => x.t), ['-', '+']);
});
test('tiny equal islands between edits are folded into the edit', () => {
  const d = diffChars('2026-09-30T10:15:00', '2026-10-01T11:15:00');
  assert.ok(!d.some((x, i) => x.t === '=' && x.s.length <= 2 && i > 0 && i < d.length - 1 && d[i - 1].t !== '=' && d[i + 1].t !== '='));
  assert.ok(side(d, '-').startsWith('2026-'));
});
test('long values: change found, unchanged middle collapsed around it', () => {
  const a = 'x'.repeat(500) + 'A' + 'y'.repeat(500), b = 'x'.repeat(500) + 'B' + 'y'.repeat(500);
  const html = renderDiffSide(diffChars(a, b), 'after', esc);
  assert.match(html, /<span class="cd-ins">B<\/span>/);
  assert.ok(html.length < 300, 'collapsed: ' + html.length);
  assert.match(html, /cd-gap/);
});
test('large inputs fall back to word tokens and stay fast', () => {
  const words = n => Array.from({ length: n }, (_, i) => 'w' + i).join(' ');
  const t0 = Date.now(); const d = diffChars(words(4000), words(4000).replace('w2000', 'CHANGED'));
  assert.ok(Date.now() - t0 < 1500); assert.equal(d.filter(x => x.t === '+').map(x => x.s).join(''), 'CHANGED');
});
test('escaping and line pairing', () => {
  assert.equal(renderDiffSide(diffChars('<a>', '<b>'), 'before', esc), '&lt;<span class="cd-del">a</span>>');
  const p = pairLines([{ type: ' ', text: 'x' }, { type: '-', text: 'a1' }, { type: '-', text: 'b1' }, { type: '+', text: 'a2' }]);
  assert.equal(p[1].partner, 'a2'); assert.equal(p[2].partner, null); assert.equal(p[3].partner, 'a1');
});
