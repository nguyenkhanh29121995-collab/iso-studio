/** The Draw engine's entities and access roles: plain data, no storage, no I/O.
 *  The persistence port (store/types.ts) stores them; access.ts decides with them. */
/** v1.24: 'manage' = may add / remove people and groups, links and page locks (not delete the project) */
export type Role = 'owner' | 'manage' | 'edit' | 'view';
/** what can be given to a person or a group */
export type Grant = 'view' | 'edit' | 'manage';
export const ROLE_RANK: Record<Role, number> = { view: 1, edit: 2, manage: 3, owner: 4 };
/** v1.24: what decides one person's access to a project; app.ts combines it with the admin's switches */
export interface AccessFacts {
  /** added personally */
  memberRole: Grant | null;
  /** through groups added to the project (the person is in them) */
  groupRoles: Grant[];
  /** the person is in the group the project belongs to (team project): manager or member; else null */
  ownerGroup: { manager: boolean } | null;
}
export interface ProjectGroupRow { projectId: string; groupId: string; role: Grant; addedBy: string | null; addedAt: number; name?: string; members?: number }
export interface PageLockRow { projectId: string; pageId: string; userIds: string[]; groupIds: string[]; updatedBy: string | null; updatedAt: number }
export interface MemberRow { userId: string; name: string; email: string; role: Grant; addedBy?: string | null }

export interface User {
  id: string; email: string; name: string; passwordHash: string; createdAt: number; disabled?: boolean; verifiedAt?: number | null;
  /** 'admin' grants the Admin panel (ADMIN_EMAILS stay admins regardless); 'auditor' sees it read-only;
   *  'support' helps people (lock, sign out, passwords, two-factor) without touching settings. */
  role?: UserRole;
  /** v1.22: an admin set the password — the person must choose their own before doing anything else */
  mustChangePassword?: boolean;
  /** TOTP two-factor: base32 secret (pending until enabled). */
  totpSecret?: string | null; totpEnabled?: boolean;
}
export type UserRole = 'user' | 'admin' | 'auditor' | 'support';
export const USER_ROLES: readonly UserRole[] = ['user', 'admin', 'auditor', 'support'];
export interface AuditEntry { id?: number; at: number; actorId: string | null; actorEmail: string | null; action: string; target: string | null; detail?: unknown; ip?: string | null }
export interface GroupRow { id: string; name: string; data: unknown; createdAt: number; members?: number; locked?: boolean }
export interface GroupMember { groupId: string; userId: string; isManager: boolean; name?: string; email?: string }
/** An organisation template (data = { page, assets }) or shape library (data = { items, assets }). */
export interface OrgAssetRow {
  id: string; kind: 'template' | 'library'; name: string; description: string; data: unknown;
  /** user groups that see it; empty = every signed-in account */
  groupIds: string[]; createdBy: string | null; createdAt: number; updatedAt: number;
}
export type OrgAssetMeta = Omit<OrgAssetRow, 'data'> & { bytes: number; items: number };
export interface NotificationRow { id: string; userId: string; kind: string; data: unknown; createdAt: number; readAt: number | null }
/** Everything a full application-level backup carries. */
export interface BackupDump {
  format: 'isodraw-backup'; version: 1; createdAt: number;
  users: User[]; projects: ProjectRow[]; versions: VersionRow[]; shares: ShareRow[];
  members: { projectId: string; userId: string; role: Grant }[];
  /** v1.24: groups added to projects, and per-page edit locks */
  projectGroups?: ProjectGroupRow[];
  pageLocks?: PageLockRow[];
  settings: unknown | null; userSettings: { userId: string; data: unknown }[]; prefs: { userId: string; data: unknown }[];
  groups: GroupRow[]; groupMembers: GroupMember[];
  /** v1.12 (absent in older backups) */
  orgAssets?: OrgAssetRow[];
  /** v1.15: images referenced from documents by key */
  blobs?: BlobRow[];
  /** v1.22: API tokens (hashes only) and outgoing webhooks (secrets sealed with SECRETS_KEY when set) */
  apiTokens?: ApiTokenRow[];
  webhooks?: WebhookRow[];
}
/** v1.23: a backup is read and written one section at a time (see backup.ts) — never the whole database in memory */
export type BackupSection = 'users' | 'groups' | 'groupMembers' | 'projects' | 'versions' | 'shares' | 'members' | 'projectGroups' | 'pageLocks' | 'userSettings' | 'prefs' | 'orgAssets' | 'blobs' | 'apiTokens' | 'webhooks';
export type BackupCounts = Partial<Record<BackupSection, number>>;
export interface AdminUserRow extends User { projects: number; bytes: number; lastSeenAt?: number | null }
/** bytes = everything stored (projects + pictures + version snapshots); the parts are broken down too */
export interface AdminStats { users: number; guests: number; projects: number; trashed: number; bytes: number; sessions: number;
  projectBytes?: number; blobBytes?: number; versionBytes?: number }
/* ---------------------------------------------- v1.22 */
/** v1.28: 'accounts' = everyone except guest accounts (the Admin panel's default list) */
export type UserStatusFilter = 'all' | 'accounts' | 'active' | 'locked' | 'guests' | 'no2fa' | 'inactive' | 'never' | 'staff' | 'mustChange';
export type UserSort = 'created' | 'name' | 'lastSeen' | 'storage' | 'projects';
export interface AdminUserQuery {
  q?: string; status?: UserStatusFilter; groupId?: string; sort?: UserSort; desc?: boolean;
  limit: number; offset: number; now: number;
  /** "inactive" = no activity for this many days (and the account is at least that old) */
  inactiveDays: number;
  /** group managers: only these accounts */
  ids?: string[];
  /** ADMIN_EMAILS: counted as staff although their role column says 'user' */
  staffEmails?: string[];
}
/** counts per status for the filter chips (same search / group, every status) */
export type UserCounts = Record<Exclude<UserStatusFilter, 'all'> | 'all', number>;
/** everyone, light (pickers, broadcasts) */
export interface UserDirRow { id: string; email: string; name: string; role: UserRole; disabled: boolean; createdAt: number; lastSeenAt: number | null; totpEnabled: boolean }
export interface Membership { userId: string; groupId: string; groupName: string; isManager: boolean }
export type TokenScope = 'read' | 'admin' | 'scim';
export interface ApiTokenRow { id: string; name: string; tokenHash: string; prefix: string; scope: TokenScope; createdBy: string | null; createdAt: number;
  expiresAt: number | null; lastUsedAt: number | null; lastIp: string | null; revokedAt: number | null }
/** v1.38 — Claude Desktop (MCP): a personal token, a connection (session) and each tool call it made */
export interface McpTokenRow { id: string; userId: string; name: string; tokenHash: string; prefix: string; createdAt: number; lastUsedAt: number | null; revokedAt: number | null }
export interface McpSessionRow { id: string; userId: string; tokenId: string | null; client: string; startedAt: number; lastSeenAt: number; endedAt: number | null;
  stopRequested: boolean; /** project id → id of the version saved before the session first changed it */ snapshots: Record<string, string> }
export type McpActionStatus = 'running' | 'awaiting' | 'ok' | 'warning' | 'error' | 'cancelled' | 'declined';
export interface McpActionRow { seq: number; id: string; sessionId: string; userId: string; projectId: string | null; pageId: string | null; tool: string;
  kind: 'read' | 'write' | 'control' | 'note'; status: McpActionStatus; input: unknown; output: unknown; error: string | null; targets: string[];
  undo: unknown; undone: boolean; retryOf: string | null; startedAt: number; finishedAt: number | null }
export interface McpActionQuery { userId?: string; projectId?: string; sessionId?: string; afterSeq?: number; beforeSeq?: number; limit: number }
export interface WebhookRow { id: string; name: string; url: string; secret: string; events: string[]; enabled: boolean; createdBy: string | null; createdAt: number;
  lastAt: number | null; lastStatus: number | null; lastError: string | null; failures: number }
export interface TableSize { name: string; bytes: number; rows: number }
/** audit entries of one action grouped by target or address (failed sign-ins) */
export interface AuditGroupRow { key: string; n: number; last: number }
export interface Session { tokenHash: string; userId: string; expiresAt: number; createdAt?: number; ip?: string | null; userAgent?: string | null }
/** One signed-in device of a user (Admin → Users → Sessions). */
export interface SessionInfo { tokenHash: string; createdAt: number; lastSeenAt: number | null; expiresAt: number; ip: string | null; userAgent: string | null }
export interface AdminProjectRow { id: string; name: string; ownerId: string; ownerName: string; ownerEmail: string; pages: number; version: number; createdAt: number; updatedAt: number; deletedAt: number | null; bytes: number; members: number; shares: number;
  /** v1.24: team project group, and groups added */
  groupId?: string | null; groupName?: string | null; groups?: number }
export interface AdminShareRow extends ShareRow { projectName: string; ownerId: string; ownerName: string; creatorName: string | null; creatorEmail: string | null; projectDeleted: boolean }
export interface AiUsageRow { id?: number; userId: string | null; at: number; kind: string; model: string; inputTokens: number; outputTokens: number; ok: boolean }
export interface AiUsageSummary { userId: string | null; email: string | null; name: string | null; requests: number; inputTokens: number; outputTokens: number }
export interface SettingsHistoryRow { id: number; at: number; byId: string | null; byEmail: string | null; data?: unknown }
export interface DayCount { day: string; n: number }
export interface ActivityStats { activeUsers: { d1: number; d7: number; d30: number }; signups: DayCount[]; projectsCreated: DayCount[]; topStorage: { userId: string; email: string; name: string; bytes: number; projects: number }[] }
export interface ProjectRow {
  id: string; ownerId: string; name: string; data: unknown; pages: number; version: number;
  createdAt: number; updatedAt: number; updatedBy: string | null; deletedAt: number | null;
  /** v1.24 team project: the group it belongs to, and the role its members get */
  groupId?: string | null; groupRole?: 'view' | 'edit'; roomLocked?: boolean;
}
export interface ProjectMeta {
  id: string; name: string; pages: number; version: number; updatedAt: number; ownerId: string; ownerName: string; role: Role; deletedAt: number | null;
  /** v1.24: team project (group) and where it shows: my own, my group's, shared with me */
  groupId?: string | null; groupName?: string | null; scope?: 'mine' | 'team' | 'shared';
}
/** a project someone can reach, with the facts app.ts turns into a role (admin switches applied) */
export interface ProjectListRow extends Omit<ProjectMeta, 'role' | 'scope'> { groupRole: 'view' | 'edit'; roomLocked?: boolean; facts: AccessFacts }
export interface VersionRow { id: string; projectId: string; version: number; label: string | null; data: unknown; authorId: string | null; authorName: string | null; createdAt: number }
export interface ShareRow { id: string; projectId: string; token: string; role: 'view' | 'edit'; createdBy: string; expiresAt: number | null; createdAt: number }

export interface BlobRow { key: string; mime: string; size: number; data: string; createdBy: string | null; createdAt: number }
export interface YStateRow { id: string; name: string; data: unknown; version: number; ydoc: Uint8Array | null; updatedBy: string | null; deletedAt: number | null }

export type UpdateResult = { ok: true; version: number; updatedAt: number } | { ok: false; currentVersion: number };
