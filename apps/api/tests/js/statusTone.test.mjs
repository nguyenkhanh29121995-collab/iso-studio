import test from 'node:test';
import assert from 'node:assert/strict';
import { statusTone } from '../../frontend/src/studio/engineering/status.ts';

test('completed vs error are always different tones', () => {
  for (const s of ['completed', 'Completed', 'ok', 'success', 'passed', 'healthy', 'done', 'after', 'resolved', 'active', 200, '204', 302]) assert.equal(statusTone(s), 'ok', String(s));
  for (const s of ['error', 'ERROR', 'failed', 'failure', 'fatal', 'stopped', 'interrupted', 'timeout', 'timed-out', 'severity-error', 0, 404, '500']) assert.equal(statusTone(s), 'error', String(s));
});
test('attention, in progress and neutral', () => {
  for (const s of ['warning', 'severity-warning', 'paused', 'before', 'pending', 'queued', 'reconnecting', 'invited', 'ignored']) assert.equal(statusTone(s), 'warn', s);
  for (const s of ['running', 'connecting', 'in-progress', 'waiting']) assert.equal(statusTone(s), 'running', s);
  for (const s of ['', null, undefined, 'request', 'something']) assert.equal(statusTone(s), 'neutral', String(s));
});
