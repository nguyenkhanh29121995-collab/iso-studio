/** Iso Studio single sign-on: POST /api/auth/studio signs in the person the gateway vouches for — only with
 *  the shared secret, linked once per API engine account, admin rights following the API engine. */
import assert from 'node:assert/strict';
import { createServer, type AddressInfo, type Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createApp, defaultConfig } from '../src/app.js';
import { MemoryCache } from '../src/cache/memory.js';
import { MemoryStore } from '../src/store/memory.js';

const SECRET = 'test-secret-0123456789';
let app: Server, base = '';
const store = new MemoryStore(), cache = new MemoryCache();

before(async () => {
  app = createServer(createApp(store, cache, defaultConfig({ studioSsoSecret: SECRET })));
  await new Promise<void>((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
after(async () => { await new Promise<void>((r) => app.close(() => r())); });

const who = (u: Record<string, unknown>) => Buffer.from(JSON.stringify(u)).toString('base64url');
async function studio(user: Record<string, unknown>, secret = SECRET, cookie = '') {
  const res = await fetch(base + '/api/auth/studio', {
    method: 'POST', body: '{}',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'isodraw', 'X-Studio-Secret': secret, 'X-Studio-User': who(user), Cookie: cookie },
  });
  const set = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  return { status: res.status, body: await res.json().catch(() => null) as { user?: { id: string; email: string; admin?: boolean } } | null, cookie: set };
}
const me = async (cookie: string) => (await (await fetch(base + '/api/auth/me', { headers: { Cookie: cookie } })).json()) as { user?: { id: string; name: string } | null };

describe('studio single sign-on', () => {
  it('refuses a call without the gateway secret', async () => {
    assert.equal((await studio({ id: 'a1', username: 'lan' }, 'wrong')).status, 403);
    assert.equal((await studio({ id: 'a1', username: 'lan' }, '')).status, 403);
  });

  it('signs in, links the account once and keeps admin rights in step', async () => {
    const first = await studio({ id: 'a1', username: 'lan', displayName: 'Lan Nguyen', role: 'admin' });
    assert.equal(first.status, 200);
    assert.equal(first.body?.user?.email, 'lan@studio.local');
    assert.equal(first.body?.user?.admin, true);
    assert.match(first.cookie, /isodraw_sid=/);
    assert.equal((await me(first.cookie)).user?.name, 'Lan Nguyen');

    const again = await studio({ id: 'a1', username: 'lan', role: 'user' });
    assert.equal(again.body?.user?.id, first.body?.user?.id, 'the same API engine account maps to the same person');
    assert.equal(again.body?.user?.admin, false, 'no longer an admin in the API engine → no longer here');
  });

  it('needs an id and a username', async () => {
    assert.equal((await studio({ username: 'x' })).status, 400);
    assert.equal((await studio({ id: 'x' })).status, 400);
  });

  it('is off without a configured secret', async () => {
    const plain = createServer(createApp(new MemoryStore(), new MemoryCache(), defaultConfig()));
    await new Promise<void>((r) => plain.listen(0, '127.0.0.1', r));
    const res = await fetch(`http://127.0.0.1:${(plain.address() as AddressInfo).port}/api/auth/studio`, {
      method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'isodraw', 'X-Studio-Secret': SECRET, 'X-Studio-User': who({ id: 'a', username: 'b' }) },
    });
    assert.equal(res.status, 404);
    await new Promise<void>((r) => plain.close(() => r()));
  });
});
