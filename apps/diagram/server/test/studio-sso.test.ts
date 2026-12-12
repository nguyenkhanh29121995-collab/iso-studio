/** Iso Studio accounts live in this engine: API engine accounts move here (gateway only, with the shared secret),
 *  keep their password (pbkdf2 → scrypt on the first sign-in), sign in by user name, and /api/auth/me says who
 *  may use the API module. The .env admin is applied at start. */
import assert from 'node:assert/strict';
import { pbkdf2Sync } from 'node:crypto';
import { createServer, type AddressInfo, type Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createStudioApp as createApp, defaultConfig } from '../src/compose.js';
import { MemoryCache } from '../src/cache/memory.js';
import { MemoryStore } from '../src/store/memory.js';
import { bootstrapStudioAdmin } from '../src/studio.js';

const SECRET = 'test-secret-0123456789';
let app: Server, base = '';
const store = new MemoryStore(), cache = new MemoryCache();
const H = { 'Content-Type': 'application/json', 'X-Requested-With': 'isodraw' };

before(async () => {
  app = createServer(createApp(store, cache, defaultConfig({ studioSsoSecret: SECRET })));
  await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
after(async () => { await new Promise<void>((r) => app.close(() => r())); });

/** the API engine's password format: <hex salt>$<hex pbkdf2-sha256(200 000, salt as text)> */
const apiHash = (pw: string, salt = 'a1b2c3d4e5f60718293a4b5c6d7e8f90') => `${salt}$${pbkdf2Sync(pw, salt, 200_000, 32, 'sha256').toString('hex')}`;
const post = async (path: string, body: unknown, headers: Record<string, string> = {}) => {
  const res = await fetch(base + path, { method: 'POST', body: JSON.stringify(body), headers: { ...H, ...headers } });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  return { status: res.status, body: await res.json().catch(() => null) as Record<string, any> | null, cookie };
};
const importAccounts = (accounts: unknown[], secret = SECRET) => post('/api/auth/studio/import', { accounts }, { 'X-Studio-Secret': secret });
const login = (email: string, password: string) => post('/api/auth/login', { email, password });
const me = async (cookie: string) => (await (await fetch(base + '/api/auth/me', { headers: { Cookie: cookie } })).json()) as { user?: { id: string; email: string; admin: boolean; studio?: boolean } };

describe('studio accounts', () => {
  it('only the gateway may move accounts', async () => {
    assert.equal((await importAccounts([{ id: 'a1', username: 'lan' }], 'wrong')).status, 403);
    assert.equal((await importAccounts([{ id: 'a1', username: 'lan' }], '')).status, 403);
  });

  it('moves an API engine account once; its password and admin role come along', async () => {
    const acct = { id: 'a1', username: 'lan', displayName: 'Lan Nguyen', role: 'admin', enabled: true, passwordHash: apiHash('old-pass-123') };
    const first = await importAccounts([acct]);
    assert.equal(first.status, 200);
    const uid = first.body!.links.a1;
    assert.ok(uid);
    // again (next start of the studio): the same account, nothing new
    assert.equal((await importAccounts([acct])).body!.links.a1, uid);
    // the user name signs in with the old password, which is then stored as scrypt
    const s = await login('lan', 'old-pass-123');
    assert.equal(s.status, 200);
    assert.equal((await store.getUserById(uid))!.passwordHash.split('$')[0], 'scrypt');
    assert.equal((await login('LAN', 'old-pass-123')).status, 200);
    assert.equal((await login('lan', 'wrong-pass-123')).status, 401);
    const who = await me(s.cookie);
    assert.equal(who.user!.email, 'lan@studio.local');
    assert.equal(who.user!.admin, true);
    assert.equal(who.user!.studio, true);
  });

  it('a disabled API account stays disabled', async () => {
    await importAccounts([{ id: 'a2', username: 'off', enabled: false, passwordHash: apiHash('pass-word-9') }]);
    assert.equal((await login('off', 'pass-word-9')).status, 403);
  });

  it('a moved account is a studio member; a self sign-up is not', async () => {
    await importAccounts([{ id: 'a3', username: 'minh', passwordHash: apiHash('minh-pass-1') }]);
    const m = await login('minh', 'minh-pass-1');
    assert.equal((await me(m.cookie)).user!.studio, true);
    const reg = await post('/api/auth/register', { email: 'someone@example.com', password: 'some-pass-123', name: 'Someone' });
    assert.ok(reg.status < 300, JSON.stringify(reg.body));
    assert.equal((await me(reg.cookie)).user!.studio, false);
  });

  it('the .env admin is applied at every start', async () => {
    const id = await bootstrapStudioAdmin(store, { username: 'boss', password: 'env-pass-123', name: 'Boss' }, Date.now(), () => {});
    assert.ok(id);
    const s = await login('boss', 'env-pass-123');
    assert.equal(s.status, 200);
    assert.equal((await me(s.cookie)).user!.admin, true);
    // a new password in .env replaces the old one
    assert.equal(await bootstrapStudioAdmin(store, { username: 'boss', password: 'env-pass-456' }, Date.now(), () => {}), id);
    assert.equal((await login('boss', 'env-pass-123')).status, 401);
    assert.equal((await login('boss', 'env-pass-456')).status, 200);
    // the same person moved from the API engine is matched, not made twice
    assert.equal((await importAccounts([{ id: 'a9', username: 'boss' }])).body!.links.a9, id);
  });

  it('an admin turns the API module on or off for one account', async () => {
    const boss = (await login('boss', 'env-pass-456')).cookie;
    const someone = await login('someone@example.com', 'some-pass-123');
    const uid = (await me(someone.cookie)).user!.id;
    const put = (member: boolean, cookie = boss) => fetch(`${base}/api/admin/users/${uid}/studio`, { method: 'PUT', body: JSON.stringify({ member }), headers: { ...H, Cookie: cookie } });
    assert.equal((await put(true, someone.cookie)).status, 403, 'not for non-admins');
    assert.equal((await put(true)).status, 200);
    assert.equal((await me(someone.cookie)).user!.studio, true);
    assert.equal((await put(false)).status, 200);
    assert.equal((await me(someone.cookie)).user!.studio, false);
    // a moved account turned off stays off at the next start (the move does not undo it)
    const minh = await login('minh', 'minh-pass-1'), mid = (await me(minh.cookie)).user!.id;
    await fetch(`${base}/api/admin/users/${mid}/studio`, { method: 'PUT', body: JSON.stringify({ member: false }), headers: { ...H, Cookie: boss } });
    await importAccounts([{ id: 'a3', username: 'minh' }]);
    assert.equal((await me(minh.cookie)).user!.studio, false);
  });
});
