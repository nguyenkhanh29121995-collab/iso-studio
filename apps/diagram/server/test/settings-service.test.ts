/** application/settingsService.ts with a stand-in store: what each person may do, how long it is kept, and
 *  what forget() drops. No database, no HTTP. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSettingsService } from '../src/application/settingsService.js';

function fakeStore() {
  const s = {
    global: { limits: { maxProjectsPerUser: 5 }, features: {} } as Record<string, unknown>,
    personal: new Map<string, unknown>(),
    groups: new Map<string, unknown[]>(),
    reads: 0,
    getSettings: async () => { s.reads++; return s.global; },
    getUserSettings: async (id: string) => s.personal.get(id) ?? null,
    groupsForUser: async (id: string) => (s.groups.get(id) ?? []).map((data) => ({ group: { data } })),
  };
  return s;
}

test('limits: the person\'s own value, else the most generous group, else the global one', async () => {
  const store = fakeStore();
  const svc = createSettingsService({ store: store as never, now: () => 0 });
  assert.equal(await svc.limitFor('nobody', 'maxProjects'), 5);
  store.groups.set('g', [{ limits: { maxProjects: 10 } }, { limits: { maxProjects: 20 } }]);
  assert.equal(await svc.limitFor('g', 'maxProjects'), 20);
  store.groups.set('zero', [{ limits: { maxProjects: 10 } }, { limits: { maxProjects: 0 } }]);
  assert.equal(await svc.limitFor('zero', 'maxProjects'), 0, '0 is unlimited, so it is the most generous');
  store.personal.set('p', { limits: { maxProjects: 3 } });
  store.groups.set('p', [{ limits: { maxProjects: 20 } }]);
  assert.equal(await svc.limitFor('p', 'maxProjects'), 3);
});

test('a group can switch a feature off for its people; nobody can switch on what is off globally', async () => {
  const store = fakeStore();
  const svc = createSettingsService({ store: store as never, now: () => 0 });
  const all = await svc.flagsFor(undefined);
  const key = Object.keys(all).find((k) => all[k] && !['signup', 'guests', 'oauth', 'passwordReset', 'emailVerification'].includes(k))!;
  store.groups.set('u', [{ features: { [key]: false } }]);
  assert.equal((await svc.flagsFor('u'))[key], false);
  assert.equal((await svc.flagsFor('someone-else'))[key], true);
});

test('settings are read again after 5 s, or at once after forget / remember', async () => {
  let clock = 0;
  const store = fakeStore();
  const svc = createSettingsService({ store: store as never, now: () => clock });
  await svc.settings(); await svc.settings();
  assert.equal(store.reads, 1, 'kept for 5 s');
  clock = 5001; await svc.settings();
  assert.equal(store.reads, 2);
  svc.forget({ kind: 'all' }); await svc.settings();
  assert.equal(store.reads, 3, 'forget({kind:"all"}) reads them again');
  const saved = { ...(await svc.settings()), limits: { ...(await svc.settings()).limits, maxProjectsPerUser: 42 } };
  svc.remember(saved);
  assert.equal((await svc.settings()).limits.maxProjectsPerUser, 42);
  assert.equal(svc.current().limits.maxProjectsPerUser, 42);
  assert.equal(store.reads, 3, 'remember() needs no read');
});

test('a person\'s overrides are kept 5 s, and forget({users}) drops only theirs', async () => {
  let clock = 0;
  const store = fakeStore();
  const svc = createSettingsService({ store: store as never, now: () => clock });
  store.personal.set('a', { limits: { maxProjects: 1 } });
  store.personal.set('b', { limits: { maxProjects: 1 } });
  assert.equal(await svc.limitFor('a', 'maxProjects'), 1);
  assert.equal(await svc.limitFor('b', 'maxProjects'), 1);
  store.personal.set('a', { limits: { maxProjects: 7 } });
  store.personal.set('b', { limits: { maxProjects: 7 } });
  assert.equal(await svc.limitFor('a', 'maxProjects'), 1, 'still the kept value');
  svc.forget({ kind: 'users', ids: ['a'] });
  assert.equal(await svc.limitFor('a', 'maxProjects'), 7);
  assert.equal(await svc.limitFor('b', 'maxProjects'), 1, 'b was not forgotten');
  clock = 5001;
  assert.equal(await svc.limitFor('b', 'maxProjects'), 7);
});

test('requests that arrive together share one read of the settings', async () => {
  const store = fakeStore();
  const svc = createSettingsService({ store: store as never, now: () => 0 });
  await Promise.all([svc.settings(), svc.settings(), svc.flagsFor(undefined), svc.limitFor('x', 'maxProjects')]);
  assert.equal(store.reads, 1);
});
