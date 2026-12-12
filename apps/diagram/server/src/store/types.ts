/** Persistence port. PostgreSQL in production, in-memory for tests and quick local runs.
 *  The entities it stores are the domain's (domain/model.ts), re-exported here for the adapters. */
export * from '../domain/model.js';
import type { Grant, AccessFacts, ProjectGroupRow, PageLockRow, MemberRow, User, UserRole, AuditEntry, GroupRow, GroupMember, OrgAssetRow, OrgAssetMeta, NotificationRow, BackupSection, BackupCounts, AdminUserRow, AdminStats, AdminUserQuery, UserCounts, UserDirRow, Membership, ApiTokenRow, McpTokenRow, McpSessionRow, McpActionRow, McpActionQuery, WebhookRow, TableSize, AuditGroupRow, Session, SessionInfo, AdminProjectRow, AdminShareRow, AiUsageRow, AiUsageSummary, SettingsHistoryRow, DayCount, ActivityStats, ProjectRow, ProjectListRow, VersionRow, ShareRow, BlobRow, YStateRow, UpdateResult } from '../domain/model.js';
/** a row whose `data` is already JSON text (PostgreSQL hands it over as text: no parse + stringify) */
export const RAW_DATA: unique symbol = Symbol('rawData');
export interface BackupReader {
  /** settings as stored (secrets stay sealed) */
  readonly settings: unknown | null;
  /** how many rows each section holds — the same snapshot the rows come from */
  readonly counts: BackupCounts;
  rows(section: BackupSection): AsyncIterable<unknown[]>;
  close(): Promise<void>;
}
export interface RestoreWriter {
  settings(data: unknown): Promise<void>;
  /** rows arrive section by section, in the order of the file (accounts first) */
  rows(section: BackupSection, rows: unknown[]): Promise<void>;
  /** `renamed`: backup account id → the id of the account here with the same e-mail */
  commit(): Promise<{ renamed: Record<string, string> }>;
  rollback(): Promise<void>;
}
export interface Store {
  migrate(): Promise<void>;
  ping(): Promise<boolean>;
  close(): Promise<void>;

  createUser(u: User): Promise<void>;
  getUserByEmail(email: string): Promise<User | null>;
  getUserById(id: string): Promise<User | null>;
  /** used when a guest account is upgraded to a real one (projects and shares stay) */
  updateUser(id: string, patch: { email: string; name: string; passwordHash: string }): Promise<void>;
  /** OAuth: which user does this provider identity belong to? */
  getIdentityUser(provider: string, subject: string): Promise<string | null>;
  linkIdentity(provider: string, subject: string, userId: string, now: number): Promise<void>;
  unlinkIdentity(provider: string, subject: string): Promise<void>;
  /** every account signed in through this provider (LDAP clean-up) */
  listIdentities(provider: string): Promise<{ subject: string; userId: string }[]>;
  /** admin + verification */
  setUserFlags(id: string, flags: { disabled?: boolean; verifiedAt?: number | null }): Promise<void>;
  adminListUsers(limit: number): Promise<AdminUserRow[]>;
  adminStats(): Promise<AdminStats>;
  /** v1.22 — the Users list: one page, filtered and sorted in the database */
  adminUserPage(q: AdminUserQuery): Promise<{ rows: AdminUserRow[]; total: number; counts: UserCounts }>;
  /** every account, light (no usage sums) */
  adminDirectory(): Promise<UserDirRow[]>;
  /** every group membership in one read (instead of one query per group) */
  /** every membership, or (v1.37) only those of the given people */
  allMemberships(userIds?: string[]): Promise<Membership[]>;
  setMustChangePassword(id: string, value: boolean): Promise<void>;
  /** sign-in identities of one account (personal data export) */
  identitiesForUser(userId: string): Promise<{ provider: string; subject: string }[]>;
  listAiUsageForUser(userId: string, limit: number): Promise<AiUsageRow[]>;
  createApiToken(t: ApiTokenRow): Promise<void>;
  listApiTokens(): Promise<ApiTokenRow[]>;
  getApiTokenByHash(hash: string): Promise<ApiTokenRow | null>;
  revokeApiToken(id: string, at: number): Promise<boolean>;
  touchApiToken(id: string, at: number, ip: string | null): Promise<void>;
  createMcpToken(t: McpTokenRow): Promise<void>;
  listMcpTokens(userId: string): Promise<McpTokenRow[]>;
  getMcpTokenByHash(hash: string): Promise<McpTokenRow | null>;
  revokeMcpToken(id: string, userId: string, at: number): Promise<boolean>;
  touchMcpToken(id: string, at: number): Promise<void>;
  createMcpSession(s: McpSessionRow): Promise<void>;
  getMcpSession(id: string): Promise<McpSessionRow | null>;
  updateMcpSession(id: string, patch: Partial<Pick<McpSessionRow, 'lastSeenAt' | 'endedAt' | 'stopRequested' | 'snapshots'>>): Promise<void>;
  listMcpSessions(userId: string, limit: number): Promise<McpSessionRow[]>;
  /** stores the action and returns its sequence number (order of every action of every session) */
  addMcpAction(a: Omit<McpActionRow, 'seq'>): Promise<number>;
  updateMcpAction(id: string, patch: Partial<Pick<McpActionRow, 'status' | 'output' | 'error' | 'targets' | 'undo' | 'undone' | 'finishedAt' | 'projectId' | 'pageId'>>): Promise<void>;
  getMcpAction(id: string): Promise<McpActionRow | null>;
  listMcpActions(q: McpActionQuery): Promise<McpActionRow[]>;
  /** actions finished before `before` (retention) */
  pruneMcpActions(before: number): Promise<number>;
  listWebhooks(): Promise<WebhookRow[]>;
  saveWebhook(w: WebhookRow): Promise<void>;
  deleteWebhook(id: string): Promise<boolean>;
  recordWebhook(id: string, r: { at: number; status: number | null; error: string | null; ok: boolean }): Promise<void>;
  /** largest tables (System status); the memory store reports its collections */
  dbTableSizes(): Promise<TableSize[]>;
  auditGroup(o: { action: string; since: number; by: 'target' | 'ip'; limit: number }): Promise<AuditGroupRow[]>;

  createSession(s: Session): Promise<void>;
  getSession(tokenHash: string): Promise<Session | null>;
  getSessionIdentity(tokenHash: string): Promise<{ userId: string; expiresAt: number; email: string; disabled: boolean; groupLocked?: boolean; mustChangePassword: boolean } | null>;
  deleteSession(tokenHash: string): Promise<void>;
  /** sign the user out everywhere; returns the token hashes removed (their cache entries go too) */
  deleteSessionsForUser(userId: string): Promise<string[]>;
  purgeExpiredSessions(now: number): Promise<number>;

  /** projects the user owns, was added to (personally or through a group), or whose group they are in */
  listProjects(userId: string, trashed: boolean): Promise<ProjectListRow[]>;
  getProject(id: string): Promise<ProjectRow | null>;
  isRoomLocked(id: string): Promise<boolean>;
  setRoomLocked(id: string, locked: boolean): Promise<boolean>;
  listLockedRooms(): Promise<{ projectId: string; name: string }[]>;
  createProject(p: ProjectRow): Promise<void>;
  /** atomic compare-and-set on version. Without `ydoc` the stored Yjs state is cleared (it no longer
   *  matches `data`); live rooms pass the state that produced `data`. */
  updateProject(id: string, baseVersion: number, patch: { name: string; data: unknown; pages: number; updatedBy: string | null; ydoc?: Uint8Array; compactUpTo?: number }, now: number): Promise<UpdateResult>;
  /** v1.15 — append one (merged) Yjs update of a live room; returns its sequence number */
  appendYUpdate(projectId: string, data: Uint8Array): Promise<number>;
  /** appended updates after `afterSeq`, oldest first */
  listYUpdates(projectId: string, afterSeq: number): Promise<{ seq: number; data: Uint8Array }[]>;
  /** current version and last appended update (cheap; live rooms poll it), null when gone */
  projectHead(id: string): Promise<{ version: number; seq: number } | null>;
  /** v1.15 — images stored once per content; true when it was new */
  putBlob(b: BlobRow): Promise<boolean>;
  getBlob(key: string): Promise<BlobRow | null>;
  /** which of these keys are not stored */
  missingBlobs(keys: string[]): Promise<string[]>;
  /** v1.13 — Yjs state of a project (null = not built yet), with the JSON and version it belongs to. */
  getYState(id: string): Promise<YStateRow | null>;
  /** store a freshly built Yjs state without a new version; false when `version` moved on meanwhile */
  setYdoc(id: string, version: number, ydoc: Uint8Array): Promise<boolean>;
  setDeleted(id: string, deletedAt: number | null): Promise<void>;
  purgeProject(id: string): Promise<void>;
  purgeTrash(olderThan: number): Promise<number>;

  getMemberRole(projectId: string, userId: string): Promise<Grant | null>;
  /** keeps the stronger role if the user is already a member */
  addMember(projectId: string, userId: string, role: Grant): Promise<void>;
  /** v1.24: exactly this role (raise or lower) */
  setMemberRole(projectId: string, userId: string, role: Grant, addedBy: string | null): Promise<void>;
  removeMember(projectId: string, userId: string): Promise<void>;
  listMembers(projectId: string): Promise<MemberRow[]>;
  /** v1.24: everything that decides one person's access to one project (one query) */
  accessFacts(projectId: string, userId: string): Promise<AccessFacts>;
  /** v1.24: groups added to a project (with names and member counts) */
  listProjectGroups(projectId: string): Promise<ProjectGroupRow[]>;
  setProjectGroup(row: ProjectGroupRow): Promise<void>;
  removeProjectGroup(projectId: string, groupId: string): Promise<void>;
  /** v1.24: move a project into a group (or out: null); `ownerId` changes the owner at the same time */
  setProjectTeam(projectId: string, groupId: string | null, groupRole: 'view' | 'edit', ownerId?: string): Promise<void>;
  /** v1.24: team projects a person owns (rescued before the account is deleted), and a group's projects */
  teamProjectsOwnedBy(userId: string): Promise<{ id: string; groupId: string }[]>;
  projectsOfGroup(groupId: string): Promise<string[]>;
  /** v1.24: per-page edit locks */
  listPageLocks(projectId: string): Promise<PageLockRow[]>;
  setPageLock(row: PageLockRow): Promise<void>;
  deletePageLock(projectId: string, pageId: string): Promise<void>;

  createVersion(v: Omit<VersionRow, 'authorName'>): Promise<void>;
  listVersions(projectId: string, limit: number, offset?: number): Promise<Omit<VersionRow, 'data'>[]>;
  getVersion(projectId: string, id: string): Promise<VersionRow | null>;
  lastVersionAt(projectId: string): Promise<number | null>;
  /** keep the newest `keep` snapshots */
  pruneVersions(projectId: string, keep: number): Promise<void>;

  /** App settings edited from the Admin panel (single JSON document). */
  getSettings(): Promise<unknown | null>;
  saveSettings(data: unknown, updatedBy: string, now: number): Promise<void>;
  /** Per-user overrides (feature off-list + limits). */
  getUserSettings(userId: string): Promise<unknown | null>;
  saveUserSettings(userId: string, data: unknown, updatedBy: string, now: number): Promise<void>;
  /** Admin edits: rename / change email / set a new password hash. */
  adminUpdateUser(id: string, patch: { name?: string; email?: string; passwordHash?: string }): Promise<void>;
  /** Remove the account and everything it owns (projects, sessions, identities, overrides). */
  deleteUser(id: string): Promise<void>;
  /** Owned projects + stored bytes, for quotas. */
  userUsage(id: string): Promise<{ projects: number; bytes: number }>;
  /** v1.5 — roles, 2FA, prefs, audit, groups, backup. */
  setUserRole(id: string, role: UserRole): Promise<void>;
  setTotp(id: string, secret: string | null, enabled: boolean): Promise<void>;
  getUserPrefs(userId: string): Promise<unknown | null>;
  saveUserPrefs(userId: string, data: unknown, now: number): Promise<void>;
  addAudit(e: AuditEntry): Promise<void>;
  /** delete audit entries older than the cutoff; returns how many */
  purgeAudit(before: number): Promise<number>;
  /** v1.23: audit retention; PostgreSQL also creates the next months' partitions and drops whole expired months */
  maintainAudit(now: number, keepDays: number): Promise<{ deleted: number; droppedMonths: number }>;
  /** v1.23: thin out automatic versions older than a day — the newest per day for 30 days, then the newest
   *  per week; named versions (a label) are never thinned. One project, or all. Returns versions removed. */
  thinVersions(o: { now: number; projectId?: string }): Promise<number>;
  /** v1.23: store the size of rows written before sizes were stored, one batch per call (0 = all done) */
  backfillSizes(batch?: number): Promise<number>;
  listAudit(opts: { limit: number; before?: number; action?: string; q?: string; from?: number; to?: number }): Promise<AuditEntry[]>;
  listGroups(): Promise<GroupRow[]>;
  getGroup(id: string): Promise<GroupRow | null>;
  saveGroup(g: GroupRow): Promise<void>;
  setGroupLocked(id: string, locked: boolean): Promise<boolean>;
  isGroupLockedForUser(userId: string): Promise<boolean>;
  deleteGroup(id: string): Promise<void>;
  groupMembers(groupId: string): Promise<GroupMember[]>;
  setGroupMembers(groupId: string, members: { userId: string; isManager: boolean }[]): Promise<void>;
  groupsForUser(userId: string): Promise<{ group: GroupRow; isManager: boolean }[]>;
  /** v1.12 — organisation templates / libraries and notifications. */
  listOrgAssets(): Promise<OrgAssetMeta[]>;
  getOrgAsset(id: string): Promise<OrgAssetRow | null>;
  saveOrgAsset(a: OrgAssetRow): Promise<void>;
  deleteOrgAsset(id: string): Promise<void>;
  addNotifications(rows: NotificationRow[]): Promise<void>;
  listNotifications(userId: string, limit: number): Promise<NotificationRow[]>;
  unreadNotifications(userId: string): Promise<number>;
  /** ids = null marks every notification of the user read */
  markNotificationsRead(userId: string, ids: string[] | null, at: number): Promise<void>;
  /** v1.23: read everything for a backup, a batch of rows at a time (PostgreSQL: one REPEATABLE READ snapshot) */
  openBackup(): Promise<BackupReader>;
  /** v1.23: restore in one transaction; rows with an existing id overwrite it, other data is kept */
  beginRestore(): Promise<RestoreWriter>;
  /** Delete guest accounts created before the cutoff that have no sessions left. */
  purgeIdleGuests(cutoffMs: number): Promise<number>;

  createShare(s: ShareRow): Promise<void>;
  listShares(projectId: string): Promise<ShareRow[]>;
  getShareByToken(token: string): Promise<ShareRow | null>;
  deleteShare(projectId: string, id: string): Promise<boolean>;

  /* ---------------------------------------------- v1.20 admin operations */
  /** last activity of a session (and its user): written when the session is read from the database */
  touchSession(tokenHash: string, now: number): Promise<void>;
  listSessionsForUser(userId: string): Promise<SessionInfo[]>;
  adminListProjects(o: { q?: string; ownerId?: string; trashed?: boolean; sort?: 'updated' | 'size' | 'name'; limit: number; offset: number }): Promise<{ rows: AdminProjectRow[]; total: number }>;
  /** new owner; the old owner stays as a member with `keepOldAs` (null: not kept) */
  transferProject(id: string, toUserId: string, keepOldAs: Grant | null): Promise<void>;
  /** every project `fromUserId` owns (trash included) → `toUserId`; returns their ids */
  transferOwnedProjects(fromUserId: string, toUserId: string): Promise<string[]>;
  adminListShares(o: { q?: string; expired?: boolean; createdBy?: string; limit: number; offset: number; now: number }): Promise<{ rows: AdminShareRow[]; total: number }>;
  deleteSharesByIds(ids: string[]): Promise<number>;
  addAiUsage(r: AiUsageRow): Promise<void>;
  aiRequestsSince(userId: string, since: number): Promise<number>;
  aiUsageSummary(since: number, limit: number): Promise<AiUsageSummary[]>;
  listAiUsage(limit: number): Promise<(AiUsageRow & { email: string | null })[]>;
  addSettingsHistory(r: Omit<SettingsHistoryRow, 'id'>): Promise<void>;
  listSettingsHistory(limit: number): Promise<SettingsHistoryRow[]>;
  getSettingsHistory(id: number): Promise<SettingsHistoryRow | null>;
  activityStats(now: number): Promise<ActivityStats>;
  /** entries per day (UTC) of actions starting with `actionPrefix` since `since` */
  auditDaily(actionPrefix: string, since: number): Promise<DayCount[]>;
}
