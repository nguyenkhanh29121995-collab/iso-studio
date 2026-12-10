import test from 'node:test';
import assert from 'node:assert/strict';
import { contractReport, validateContract } from '../../frontend/src/runtime/lib/contract.js';

const schema = { type: 'object', required: ['code', 'total'], properties: {
  code: { type: 'string' }, total: { type: 'integer' }, status: { type: 'string', enum: ['ACTIVE', 'DRAFT'] },
  plans: { type: 'array', items: { type: 'object', required: ['planCode'], properties: { planCode: { type: 'string' }, premium: { type: 'number' } } } } } };

test('conforming body: ok, nulls allowed for optional fields', () => {
  const r = contractReport(schema, JSON.stringify({ code: '00', total: 1, status: null, plans: [{ planCode: 'P', premium: null }] }));
  assert.equal(r.ok, true); assert.equal(r.errors, 0);
});
test('violations carry precise paths; undeclared fields are extras, not errors', () => {
  const r = contractReport(schema, JSON.stringify({ code: null, total: '1', status: 'GONE', plans: [{ premium: 1 }], newField: 1 }));
  assert.equal(r.ok, false);
  assert.deepEqual(r.issues.filter(i => i.kind !== 'extra').map(i => i.path).sort(), ['$.code', '$.plans[0].planCode', '$.status', '$.total']);
  assert.equal(r.extras, 1);
});
test('non-JSON body, opaque schema, integer vs number', () => {
  assert.equal(contractReport(schema, '<html>').issues[0].kind, 'json');
  assert.equal(contractReport({ type: 'object' }, '{}'), null);
  assert.equal(validateContract({ type: 'integer' }, 1.5)[0].kind, 'type');
  assert.equal(validateContract({ type: 'number' }, 2).length, 0);
});
