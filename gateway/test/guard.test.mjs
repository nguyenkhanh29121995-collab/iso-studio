import assert from 'node:assert/strict';
import test from 'node:test';
import { accessLine, baseHeaders, inlineScriptHashes, linkedSessions, parseCookies, rateLimiter, setCookieValue, shellCsp, withoutCookies } from '../guard.mjs';

test('cookies: read, drop one, read a Set-Cookie', () => {
  assert.deepEqual(parseCookies('a=1; session=xyz;  isodraw_sid=q=1'), { a: '1', session: 'xyz', isodraw_sid: 'q=1' });
  assert.equal(withoutCookies('a=1; isodraw_sid=abc; session=x', ['isodraw_sid']), 'a=1; session=x');
  assert.equal(setCookieValue(['x=1; Path=/', 'isodraw_sid=tok; HttpOnly'], 'isodraw_sid'), 'tok');
  assert.equal(setCookieValue(undefined, 'isodraw_sid'), '');
});

test('sign-in limit: max per window, per address, reset on success', () => {
  let t = 0;
  const rl = rateLimiter({ max: 3, windowMs: 1000, now: () => t });
  assert.ok(rl.hit('a').ok); assert.ok(rl.hit('a').ok); assert.ok(rl.hit('a').ok);
  const no = rl.hit('a');
  assert.equal(no.ok, false); assert.equal(no.retryAfter, 1);
  assert.ok(rl.hit('b').ok, 'another address is not limited');
  t = 1001; assert.ok(rl.hit('a').ok, 'the window slides');
  rl.hit('a'); rl.hit('a'); rl.reset('a'); assert.ok(rl.hit('a').ok);
});

test('shell CSP allows exactly its inline scripts', () => {
  const html = '<script>window.x=1</script><script src="/_shell/a.js"></script><script type="module">boot()</script>';
  assert.equal(inlineScriptHashes(html).length, 2);
  const csp = shellCsp(html);
  assert.match(csp, /script-src 'self' 'sha256-[^']+' 'sha256-[^']+'/);
  assert.match(csp, /frame-ancestors 'self'/);
  assert.doesNotMatch(csp, /unsafe-eval/);
  assert.equal(baseHeaders({ https: true })['Strict-Transport-Security'].startsWith('max-age='), true);
  assert.equal(baseHeaders()['Strict-Transport-Security'], undefined);
});

test('one account: a sign-on session ends with its API session', async () => {
  const api = { 'session=s1': { ok: true, user: { id: 'u1' } }, 'session=s2': { ok: true, user: { id: 'u2' } } };
  let asked = 0;
  const L = linkedSessions({ apiMe: async (cookie) => { asked++; return api[cookie.split('; ').find((p) => p.startsWith('session=')) || ''] ?? null; } });
  L.remember('d1', 'u1');
  assert.equal(await L.mustDrop('session=s1; isodraw_sid=d1'), false, 'same person');
  assert.equal(await L.mustDrop('session=s1; isodraw_sid=d1'), false);
  assert.equal(asked, 1, 'cached');
  assert.equal(await L.mustDrop('session=s2; isodraw_sid=d1'), true, 'someone else signed in to the API');
  L.remember('d2', 'u1');
  assert.equal(await L.mustDrop('isodraw_sid=d2'), true, 'signed out of the API');
  assert.equal(await L.mustDrop('isodraw_sid=guest'), false, 'not made by the studio: left alone');
  assert.equal(await L.mustDrop('session=s1'), false);
});

test('access log has no query string', () => {
  const line = accessLine({ method: 'GET', url: '/api/x?token=secret' }, { statusCode: 200 }, 12.4, '10.0.0.1');
  assert.match(line, /10\.0\.0\.1 GET \/api\/x 200 12ms$/);
  assert.doesNotMatch(line, /secret/);
});
