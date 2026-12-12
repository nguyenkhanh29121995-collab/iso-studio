/** application/projectAccess.ts with stand-ins: who gets which answer, and what the cache holds. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AccessDenied, createProjectAccess } from '../src/application/projectAccess.js';
import type { AccessFacts, ProjectRow } from '../src/domain/model.js';

const project = (over: Partial<ProjectRow> = {}) => ({ id: 'p1', ownerId: 'owner', name: 'P', deletedAt: null, groupId: null, ...over }) as unknown as ProjectRow;

function world(p: ProjectRow | null, facts: Record<string, Partial<AccessFacts>> = {}, opts: { roomLocked?: boolean } = {}) {
  const cache = new Map<string, string>();
  const reads = { project: 0 };
  const access = createProjectAccess({
    store: {
      getProject: async (id: string) => { reads.project++; return p && p.id === id ? p : null; },
      isRoomLocked: async () => !!opts.roomLocked,
      accessFacts: async (_id: string, uid: string) => ({ memberRole: null, groupRoles: [], ownerGroup: null, ...facts[uid] }),
      listPageLocks: async () => [], groupsForUser: async () => [],
      listMembers: async () => [{ userId: 'member' }], listProjectGroups: async () => [], groupMembers: async () => [],
    } as never,
    cache: {
      get: async (k: string) => cache.get(k) ?? null,
      set: async (k: string, v: string) => { cache.set(k, v); },
      del: async (...ks: string[]) => { for (const k of ks) cache.delete(k); },
    } as never,
    flagsFor: async () => ({ projectManagers: true, pageLocks: true }),
    projectTtl: 60,
  });
  return { access, cache, reads };
}
const denied = async (pr: Promise<unknown>, status: number, code?: string) => {
  await assert.rejects(pr, (e: unknown) => e instanceof AccessDenied && e.status === status && e.code === code);
};

test('owner, members and strangers', async () => {
  const { access } = world(project(), { editor: { memberRole: 'edit' }, viewer: { memberRole: 'view' } });
  assert.equal((await access.require('p1', 'owner', 'owner')).role, 'owner');
  assert.equal((await access.require('p1', 'editor', 'edit')).role, 'edit');
  await denied(access.require('p1', 'viewer', 'edit'), 403);
  await denied(access.require('p1', 'stranger', 'view'), 404);   // 404, so ids do not leak
  await denied(access.require('p1', undefined, 'view'), 401);
  await denied(access.require('nope', 'owner', 'view'), 404);
});

test('a locked room makes everyone a viewer and says so; the trash is for the owner only', async () => {
  const locked = world(project(), { editor: { memberRole: 'edit' } }, { roomLocked: true }).access;
  await denied(locked.require('p1', 'editor', 'edit'), 403, 'room_locked');
  assert.equal((await locked.require('p1', 'owner', 'view')).role, 'view');
  const trashed = world(project({ deletedAt: 1 } as Partial<ProjectRow>), { editor: { memberRole: 'edit' } }).access;
  await denied(trashed.require('p1', 'editor', 'view'), 410);
  assert.equal((await trashed.require('p1', 'owner', 'owner')).role, 'owner');
});

test('the project row is read once, then served from the cache until invalidated', async () => {
  const { access, cache, reads } = world(project());
  await access.load('p1'); await access.load('p1');
  assert.equal(reads.project, 1);
  cache.set('list:owner', '[]'); cache.set('list:member', '[]'); cache.set('list:other', '[]');
  await access.invalidate({ id: 'p1', ownerId: 'owner' });
  assert.equal(cache.has('proj:p1'), false);
  assert.deepEqual([...cache.keys()], ['list:other'], 'the owner\'s and members\' lists go, nobody else\'s');
  await access.load('p1');
  assert.equal(reads.project, 2);
});
