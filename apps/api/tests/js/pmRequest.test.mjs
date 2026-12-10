import test from 'node:test';
import assert from 'node:assert/strict';
import { pmRequestSpec, commandToPmSendRequest } from '../../frontend/src/runtime/lib/pmRequest.js';

const R = v => String(v).replace(/\{\{(\w+)\}\}/g, (m, k) => ({ base: 'https://api.test', id: '7' })[k] ?? m);

test('Postman header array → object; disabled rows skipped; {{vars}} resolved', () => {
  const spec = pmRequestSpec({ url: '{{base}}/o/{{id}}', method: 'post',
    header: [{ key: 'A', value: '{{id}}' }, { key: 'B', value: 'x', disabled: true }] }, R);
  assert.deepEqual(spec, { method: 'POST', url: 'https://api.test/o/7', headers: { A: '7' }, raw: null, bodyMode: 'raw' });
});

test('"K: V" header string, raw + language → Content-Type', () => {
  const s = pmRequestSpec({ url: 'u', header: 'X-One: 1\nX-Two: 2', body: { mode: 'raw', raw: '{"a":"{{id}}"}', options: { raw: { language: 'json' } } } }, R);
  assert.deepEqual(s.headers, { 'X-One': '1', 'X-Two': '2', 'Content-Type': 'application/json' });
  assert.equal(s.raw, '{"a":"7"}');
});

test('urlencoded is encoded (not sent as JSON text); formdata becomes form rows without Content-Type', () => {
  const u = pmRequestSpec({ url: 'u', body: { mode: 'urlencoded', urlencoded: [{ key: 'k', value: 'v w' }, { key: 'z', value: '1', disabled: true }] } });
  assert.equal(u.raw, 'k=v%20w'); assert.equal(u.headers['Content-Type'], 'application/x-www-form-urlencoded');
  const f = pmRequestSpec({ url: 'u', header: [{ key: 'Content-Type', value: 'multipart/form-data' }], body: { mode: 'formdata', formdata: [{ key: 'a', value: '1' }, { key: 'f', src: '/x', type: 'file' }] } });
  assert.equal(f.bodyMode, 'form'); assert.deepEqual(f.form, [{ k: 'a', v: '1' }]); assert.deepEqual(f.headers, {});
});

test('graphql body; string url; plain object body → JSON', () => {
  const g = pmRequestSpec({ url: 'u', body: { mode: 'graphql', graphql: { query: '{ me { id } }', variables: '{"a":1}' } } });
  assert.deepEqual(JSON.parse(g.raw), { query: '{ me { id } }', variables: { a: 1 } });
  assert.equal(pmRequestSpec('https://h/x').url, 'https://h/x');
  assert.equal(pmRequestSpec({ url: 'u', body: { a: 1 } }).raw, '{"a":1}');
});

test('generated pm.sendRequest code runs and round-trips to the same request', () => {
  const code = commandToPmSendRequest(`curl -u user:pw -X PUT https://h/x -H 'X-A: 1' -d 'a=1&b=hello+world'`);
  let captured; new Function('pm', 'console', code)({ sendRequest: r => { captured = r; } }, console);
  const spec = pmRequestSpec(captured);
  assert.equal(spec.method, 'PUT');
  assert.equal(spec.headers.Authorization, 'Basic dXNlcjpwdw==');
  assert.equal(spec.raw, 'a=1&b=hello%20world');
  const js = commandToPmSendRequest(`fetch("https://h/j", {"headers":{"content-type":"application/json"},"body":"{\\"a\\":[1,2]}","method":"POST"})`);
  let c2; new Function('pm', 'console', js)({ sendRequest: r => { c2 = r; } }, console);
  assert.deepEqual(JSON.parse(pmRequestSpec(c2).raw), { a: [1, 2] });
  assert.match(js, /JSON\.stringify\(\{/);   // editable object literal, not an escaped string
});
