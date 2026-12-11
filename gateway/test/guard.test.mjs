import assert from 'node:assert/strict';
import test from 'node:test';
import { accessLine, baseHeaders, identityHeader, inlineScriptHashes, parseCookies, rateLimiter, setCookieValue, shellCsp, studioIdentities, withoutCookies } from '../guard.mjs';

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

test('one account: the Diagram session says who the person is, for the API engine', async () => {
  const people = { 'isodraw_sid=d1': { user: { id: 'u1', email: 'lan@studio.local', name: 'Lan', admin: true, studio: true } }, 'isodraw_sid=g1': { user: { id: 'u9', guest: true } } };
  let asked = 0, t = 0;
  const I = studioIdentities({ diagramMe: async (cookie) => { asked++; return people[cookie] ?? null; }, now: () => t });
  assert.deepEqual(await I.get('session=old; isodraw_sid=d1'), { id: 'u1', email: 'lan@studio.local', name: 'Lan', admin: true, studio: true });
  assert.equal((await I.get('isodraw_sid=d1')).id, 'u1');
  assert.equal(asked, 1, 'cached');
  assert.equal(await I.get('isodraw_sid=g1'), null, 'guests have no API account');
  assert.equal(await I.get('session=s1'), null, 'no Diagram session');
  assert.equal(asked, 2);
  I.forget('isodraw_sid=d1');
  delete people['isodraw_sid=d1'];
  assert.equal(await I.get('isodraw_sid=d1'), null, 'signed out');
  t += 1_000; await I.get('isodraw_sid=d1'); assert.equal(asked, 3, '"nobody" is cached briefly');
  t += 5_000; await I.get('isodraw_sid=d1'); assert.equal(asked, 4);
  assert.equal(JSON.parse(Buffer.from(identityHeader({ id: 'u1' }), 'base64url').toString()).id, 'u1');
});

test('access log has no query string', () => {
  const line = accessLine({ method: 'GET', url: '/api/x?token=secret' }, { statusCode: 200 }, 12.4, '10.0.0.1');
  assert.match(line, /10\.0\.0\.1 GET \/api\/x 200 12ms$/);
  assert.doesNotMatch(line, /secret/);
});
