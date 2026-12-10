// V63 JSONPath used by the response filter (node --test tests/js/response-filter.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const el = () => ({ style: {}, dataset: {}, classList: { add() {}, toggle() {}, contains() { return false; } }, appendChild() {}, setAttribute() {} });
const ctx = { console, document: { addEventListener() {}, createElement: el, head: el(), documentElement: el(), getElementById: () => null }, MutationObserver: class { observe() {} }, requestAnimationFrame: f => f() };
ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(readFileSync(join(HERE, '../../frontend/public/response-filter.js'), 'utf8'), ctx);
const q = (d, p) => JSON.parse(JSON.stringify(ctx.AEWResponseFilter.query(d, p)));
const DOC = { returnCode: '200', result: { items: [
  { id: 1, name: 'Return policy', price: 5, tags: ['a'], meta: { code: 'X1' } },
  { id: 2, name: 'Refund', price: 15, tags: [], meta: { code: 'X2' } },
  { id: 3, name: 'Gift', price: 25, meta: { code: 'X3' } }], total: 3, 'weird key': true } };

test('names, brackets, indexes, slices, wildcards', () => {
  assert.deepEqual(q(DOC, '$.returnCode'), ['200']);
  assert.deepEqual(q(DOC, "$['result']['weird key']"), [true]);
  assert.deepEqual(q(DOC, '$.result.items[0].name'), ['Return policy']);
  assert.deepEqual(q(DOC, '$.result.items[-1].id'), [3]);
  assert.deepEqual(q(DOC, '$.result.items[0,2].id'), [1, 3]);
  assert.deepEqual(q(DOC, '$.result.items[0:2].id'), [1, 2]);
  assert.deepEqual(q(DOC, '$.result.items[*].name'), ['Return policy', 'Refund', 'Gift']);
  assert.deepEqual(q(DOC, '$.result.items[1].*').length, 5);
  assert.deepEqual(q(DOC, '$.result.items[*]["id","price"]'), [1, 5, 2, 15, 3, 25]);
});
test('recursive descent', () => {
  assert.deepEqual(q(DOC, '$..code'), ['X1', 'X2', 'X3']);
  assert.deepEqual(q(DOC, '$..items[1].id'), [2]);
});
test('filters', () => {
  assert.deepEqual(q(DOC, '$.result.items[?(@.price > 10)].id'), [2, 3]);
  assert.deepEqual(q(DOC, "$.result.items[?(@.name == 'Refund')].id"), [2]);
  assert.deepEqual(q(DOC, '$.result.items[?(@.tags)].id'), [1, 2]);
  assert.deepEqual(q(DOC, '$.result.items[?(@.price >= 5 && @.price < 25)].id'), [1, 2]);
  assert.deepEqual(q(DOC, '$.result.items[?(@.id == 1 || @.id == 3)].id'), [1, 3]);
  assert.deepEqual(q(DOC, '$.result.items[?(@.name =~ /^re/i)].id'), [1, 2]);
  assert.deepEqual(q(DOC, '$.result.items[?(@.meta.code == "X3")].name'), ['Gift']);
  assert.deepEqual(q(DOC, '$.result.items[?(@.tags.length > 0)].id'), [1]);
});
test('errors and no match', () => {
  assert.throws(() => q(DOC, 'result.items'), /starts with \$/);
  assert.throws(() => q(DOC, '$.result.items[0'), /Missing \]/);
  assert.deepEqual(q(DOC, '$.nothing.here'), []);
});
