/** Who may do what with a project: the project row (kept in the cache), a person's role in it, the pages they
 *  may not change, and dropping the cached lists of everyone who reaches it after a change. The rules
 *  themselves are the domain's (access.ts); this decides with the facts from the store. */
import { atLeast, effectiveRole, lockedPagesFor } from '../access.js';
import type { Cache } from '../cache/types.js';
import { ROLE_RANK, type ProjectRow, type Role } from '../domain/model.js';
import type { Store } from '../store/types.js';

/** why a request may not touch a project: `status` follows HTTP, so the routes can answer with it as is */
export class AccessDenied extends Error {
  constructor(readonly status: 401 | 403 | 404 | 410, message: string, readonly code?: 'room_locked') { super(message); }
}

export interface ProjectAccessDeps {
  store: Pick<Store, 'getProject' | 'isRoomLocked' | 'accessFacts' | 'listPageLocks' | 'groupsForUser' | 'listMembers' | 'listProjectGroups' | 'groupMembers'>;
  cache: Pick<Cache, 'get' | 'set' | 'del'>;
  /** this person's feature switches (the Manage role and page locks follow them) */
  flagsFor: (userId: string | undefined) => Promise<Record<string, boolean>>;
  /** seconds a project row stays in the cache */
  projectTtl: number;
}

export function createProjectAccess({ store, cache, flagsFor, projectTtl }: ProjectAccessDeps) {
  /** project row via cache-aside (keyed by id; invalidated on every write) */
  const load = async (id: string): Promise<ProjectRow | null> => {
    const hit = await cache.get('proj:' + id);
    if (hit) return JSON.parse(hit) as ProjectRow;
    const p = await store.getProject(id);
    if (p) await cache.set('proj:' + id, JSON.stringify(p), projectTtl);
    return p;
  };
  /** v1.24: owner, team project (group), people and groups added; "manage" counts as edit while
   *  the admin has the Manage role switched off */
  const roleOf = async (p: ProjectRow, userId?: string, ignoreRoomLock = false): Promise<Role | null> => {
    if (!userId) return null;
    const locked = !ignoreRoomLock && await store.isRoomLocked(p.id);
    if (p.ownerId === userId) return locked ? 'view' : 'owner';
    // the Manage role follows this person's switches (global, their groups, their own)
    const role = effectiveRole(p, userId, await store.accessFacts(p.id, userId), (await flagsFor(userId)).projectManagers !== false);
    return role && locked ? 'view' : role;
  };
  /** the project and this person's role in it, when that role is at least `min`; else AccessDenied */
  const require = async (projectId: string, userId: string | undefined, min: Role) => {
    const p = await load(projectId);
    if (!p) throw new AccessDenied(404, 'Project not found');
    const role = await roleOf(p, userId);
    // 404 rather than 403 so ids do not leak to strangers
    if (!role) throw userId ? new AccessDenied(404, 'Project not found') : new AccessDenied(401, 'Sign in required');
    if (ROLE_RANK[role] < ROLE_RANK[min] && await store.isRoomLocked(p.id)) throw new AccessDenied(403, 'This room is locked by an administrator', 'room_locked');
    if (ROLE_RANK[role] < ROLE_RANK[min]) throw new AccessDenied(403, min === 'owner' ? 'Only the owner can do this' : min === 'manage' ? 'Only the owner and the managers of this project can do this' : 'You have view-only access');
    if (p.deletedAt !== null && min !== 'owner') throw new AccessDenied(410, 'Project is in the trash');
    return { p, role };
  };
  /** v1.24: the pages of this project this person may not change (page locks; none for owners, managers, viewers) */
  const lockedFor = async (p: { id: string }, userId: string, role: Role | null): Promise<string[]> => {
    if (!atLeast(role, 'edit') || atLeast(role, 'manage') || (await flagsFor(undefined)).pageLocks === false) return [];
    const locks = await store.listPageLocks(p.id);
    if (!locks.length) return [];
    const groups = new Set((await store.groupsForUser(userId)).map((g) => g.group.id));
    return lockedPagesFor(locks, userId, groups, role);
  };
  /** list caches of everyone who reaches the project: owner, people, groups added, its team */
  const invalidate = async (p: { id: string; ownerId: string; groupId?: string | null }) => {
    const people = new Set<string>([p.ownerId, ...(await store.listMembers(p.id)).map((m) => m.userId)]);
    const groups = new Set((await store.listProjectGroups(p.id)).map((g) => g.groupId));
    if (p.groupId) groups.add(p.groupId);
    for (const g of groups) for (const m of await store.groupMembers(g)) people.add(m.userId);
    await cache.del('proj:' + p.id, ...[...people].map((u) => 'list:' + u));
  };

  return { load, roleOf, require, lockedFor, invalidate };
}
export type ProjectAccess = ReturnType<typeof createProjectAccess>;
