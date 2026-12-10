import test from 'node:test';
import assert from 'node:assert/strict';
import { applyWorkspaceDelta } from '../../frontend/src/runtime/lib/workspaceDelta.js';

const base = { collections: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], envs: { Dev: [], Old: [] }, env: 'Dev' };

test('a full answer is used as it is', () => {
  assert.deepEqual(applyWorkspaceDelta(JSON.stringify(base), { data: { collections: [] } }), { collections: [] });
});
test('changed collections replace the old ones, order and environments follow', () => {
  const out = applyWorkspaceDelta(JSON.stringify(base), { delta: { order: ['b', 'a'], collections: [{ id: 'b', name: 'B2' }], envs: { Prod: [] }, removedEnvs: ['Old'], env: 'Prod' } });
  assert.deepEqual(out.collections.map(c => c.name), ['B2', 'A']);
  assert.deepEqual(Object.keys(out.envs).sort(), ['Dev', 'Prod']);
  assert.equal(out.env, 'Prod');
});
test('a collection this page never had (and was not sent) means "ask for everything"', () => {
  assert.equal(applyWorkspaceDelta(JSON.stringify(base), { delta: { order: ['a', 'zzz'], collections: [] } }), null);
});
test('no base or no answer → null; the base is not changed', () => {
  assert.equal(applyWorkspaceDelta(null, { delta: { order: [] } }), null);
  assert.equal(applyWorkspaceDelta(JSON.stringify(base), null), null);
  const obj = JSON.parse(JSON.stringify(base));
  applyWorkspaceDelta(obj, { delta: { order: ['a'], collections: [{ id: 'a', name: 'X' }] } });
  assert.equal(obj.collections[0].name, 'A');
});
