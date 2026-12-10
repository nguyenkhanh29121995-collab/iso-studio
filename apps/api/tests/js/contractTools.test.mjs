// Engineering — contract regeneration / checks / append-to-tests, extracted from workspaceRuntime.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { contractReport } from '../../frontend/src/runtime/lib/contract.js';

const src = fs.readFileSync(new URL('../../frontend/src/runtime/workspaceRuntime.js', import.meta.url), 'utf8');
const i = src.indexOf("const CONTRACT_MARKER='// @generated contract-tests';");
const j = src.indexOf('/* Engineering 3: live contract drift.', i);
const block = src.slice(i, j);

function load(collections, tabs = [], scripts = {}) {
  const toasts = [];
  const state = { collections, tabs };
  const isFolder = x => !!(x && x.folder);
  const walk = (items, fn) => (items || []).forEach(it => { fn(it); if (isFolder(it)) walk(it.items, fn); });
  const env = {
    state, toasts, contractReport, isFolder,
    requestItems: items => { const out = []; walk(items, x => { if (!isFolder(x)) out.push(x); }); return out; },
    findItem: id => { let f = null; collections.forEach(c => walk(c.items, x => { if (x.id === id) f = x; })); return f; },
    toast: m => toasts.push(m), queueWorkspaceSave() {}, renderAll() {}, markTabDirty: t => { t.dirty = true; },
    T: () => tabs[0] || null,
    $: { ajax: () => ({ done(fn) { fn({ scripts }); return { fail() {} }; } }) },
  };
  const f = new Function(...Object.keys(env), block + ';return {generateContractTests,contractTargets,checkContractFor,appendToActiveTests};');
  return { ...f(...Object.values(env)), toasts };
}
const schema = { type: 'object', required: ['code'], properties: { code: { type: 'string' } } };
const item = (id, tests, prev) => ({ id, name: id, req: { method: 'GET', url: '{{baseUrl}}/x', tests },
  metadata: { discoverySourceKey: 'k' + id, discoveryResponseSchema: schema, discoveryGeneratedTests: prev } });

test('regeneration writes empty/pristine scripts, keeps edited ones, updates clean open tabs', () => {
  const col = { id: 'c', name: 'C', items: [{ folder: true, items: [item('a', ''), item('b', 'OLD', 'OLD'), item('c', 'mine', 'OLD'), item('d', 'NEW-d')] }] };
  const cleanTab = { savedId: 'a', dirty: false, req: { tests: '' } };
  const dirtyTab = { savedId: 'b', dirty: true, req: { tests: 'OLD' } };
  const r = load([col], [cleanTab, dirtyTab], { a: 'NEW-a', b: 'NEW-b', c: 'NEW-c', d: 'NEW-d' });
  r.generateContractTests('c');
  const [a, b, c, d] = col.items[0].items;
  assert.equal(a.req.tests, 'NEW-a'); assert.equal(b.req.tests, 'NEW-b');
  assert.equal(c.req.tests, 'mine', 'edited script is kept');
  assert.equal(d.metadata.discoveryGeneratedTests, 'NEW-d', 'identical script is adopted as the new baseline');
  assert.equal(cleanTab.req.tests, 'NEW-a'); assert.equal(dirtyTab.req.tests, 'OLD', 'a tab with unsaved edits is not touched');
  assert.match(r.toasts[0], /2 written, 1 already up to date, 1 kept/);
});

test('contract check uses the latest response of an open tab, or a pasted body', () => {
  const col = { id: 'c', name: 'C', items: [item('a', '')] };
  const r = load([col], [{ savedId: 'a', res: { status: 200, text: '{"code":null}' } }]);
  assert.equal(r.contractTargets()[0].hasResponse, true);
  assert.equal(r.checkContractFor('a').errors, 1);
  assert.equal(r.checkContractFor('a', '{"code":"00"}').ok, true);
  assert.match(load([col]).checkContractFor('a').error, /press Send/);
});

test('append to the active request Post-response', () => {
  const tab = { req: { name: 'Get', tests: 'pm.test("x", ()=>{});' } };
  const r = load([], [tab]);
  assert.equal(r.appendToActiveTests('pm.test("y", ()=>{});').ok, true);
  assert.match(tab.req.tests, /"x"[\s\S]*\n\npm\.test\("y"/); assert.equal(tab.dirty, true);
  assert.match(load([], [{ kind: 'flow' }]).appendToActiveTests('x').error, /Open a request tab/);
});
