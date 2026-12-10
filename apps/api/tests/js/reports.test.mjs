import test from 'node:test';
import assert from 'node:assert/strict';
import { runToJUnit, runToHtml, runSummary } from '../../frontend/src/runtime/lib/reports.js';

const items = [
  { iteration: 1, name: 'Get order', method: 'GET', url: 'https://h/o/1', status: 200, time: 120,
    results: [{ name: 'Status is 2xx', ok: true }, { name: 'Body matches the Order contract', ok: false, msg: '$.total: expected integer, got string' }] },
  { iteration: 1, name: 'Ping', method: 'GET', url: 'https://h/ping', status: 204, time: 5, results: [] },
  { iteration: 2, name: 'Get order', method: 'GET', url: 'https://h/o/2', status: 0, time: 0, error: 'ECONNREFUSED <x>', results: [] },
];

test('JUnit: every pm.test is a testcase; failures and HTTP errors counted separately', () => {
  const x = runToJUnit('Orders & co', items, { timestamp: '2026-09-30T10:00:00' });
  assert.match(x, /^<\?xml/);
  assert.match(x, /<testsuites name="Orders &amp; co" tests="4" failures="1" errors="1"/);
  assert.match(x, /<failure message="\$\.total: expected integer, got string">/);
  assert.match(x, /<error message="ECONNREFUSED &lt;x&gt;">/);
  assert.match(x, /name="Orders &amp; co · iteration 2"/);
  assert.equal((x.match(/<testcase /g) || []).length, 4);
});

test('XML-illegal control characters are stripped', () => {
  const x = runToJUnit('n', [{ name: 'a\u0001b', status: 200, results: [{ name: 't\u0007', ok: true }] }]);
  assert.ok(!/[\u0001\u0007]/.test(x));
});

test('summary and HTML', () => {
  assert.deepEqual(runSummary(items), { requests: 3, httpFail: 1, tests: 2, testFail: 1, passed: false });
  const h = runToHtml('Orders', items);
  assert.match(h, /✗ failed/); assert.match(h, /1\/2 tests passed/); assert.ok(!h.includes('<x>'));
});
