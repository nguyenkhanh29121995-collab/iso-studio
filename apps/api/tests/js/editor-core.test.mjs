// V65 unit tests for frontend/public/aew-editor-core.js (node --test tests/js/editor-core.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['aew-shared.js', 'aew-editor-core.js']) vm.runInContext(readFileSync(join(HERE, '../../frontend/public', f), 'utf8'), ctx);
const E = ctx.AEWEditor;

test('commentStyle by language', () => {
  assert.equal(E.commentStyle('json').open, '// ');
  assert.equal(E.commentStyle('xml').open, '<!-- ');
  assert.equal(E.commentStyle('yaml').open, '# ');
});
test('commentLines: comment / uncomment, keeps indentation and blank lines', () => {
  const lines = ['  "a": 1,', '', '    "b": 2'];
  const on = Array.from(E.commentLines(lines, 'json'));
  assert.deepEqual(on, ['  // "a": 1,', '', '  //   "b": 2']);
  assert.deepEqual(Array.from(E.commentLines(on, 'json')), lines);
  const x = Array.from(E.commentLines(['  <a>1</a>'], 'xml'));
  assert.deepEqual(x, ['  <!-- <a>1</a> -->']);
  assert.deepEqual(Array.from(E.commentLines(x, 'xml')), ['  <a>1</a>']);
});
test('jsonError: exact line / column / message; comments and {{vars}} are fine', () => {
  assert.equal(E.jsonError('{\n  "a": 1,\n  // "b": 2\n}'), null);
  assert.equal(E.jsonError('{"n": {{count}}, "s": "{{x}}"}'), null);
  const e = E.jsonError('{\n  "a": "x"\n  "b": 2\n}');
  assert.equal(e.line, 2); assert.equal(e.col, 2); assert.match(e.message, /Expected ','/);
  assert.match(E.jsonError('{"a": tru}').message, /true, false or null/);
});
test('scanJson / blankComments', () => {
  assert.equal(E.scanJson('[1, 2, {"a": [true, null]}]'), null);
  assert.equal(E.blankComments('{ // x\n "a": 1 }').length, '{ // x\n "a": 1 }'.length);
  assert.match(E.scanJson('{"a": 1,}').message, /Trailing comma/);
});
test('formatJsonc keeps comments, rejects invalid JSON', () => {
  const out = E.formatJsonc('{"a":1, // one\n"b":[1,2] /* two */}');
  assert.ok(out.includes('// one') && out.includes('/* two */') && out.includes('\n  "b": ['), out);
  assert.equal(E.formatJsonc('{"a": }'), null);
});
test('commentRanges finds // and block comments outside strings', () => {
  const st = { inBlock: false };
  const r = Array.from(E.commentRanges('"u": "http://x", // note', st), x => Array.from(x));
  assert.deepEqual(r, [[17, 24]]);
});
