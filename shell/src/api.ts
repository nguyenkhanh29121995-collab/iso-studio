/** Calls to the two engines through the gateway (same origin, session cookies). */
import type { ApiCollection, ApiEnvironment, ApiRequest, DiagramMeta, Health, HistoryItem, User } from './store';

async function json<T>(url: string, init?: RequestInit): Promise<{ status: number; body: T | null }> {
  try {
    const r = await fetch(url, { credentials: 'same-origin', ...init, headers: { Accept: 'application/json', ...(init?.headers || {}) } });
    let body: T | null = null;
    try { body = (await r.json()) as T; } catch { body = null; }
    return { status: r.status, body };
  } catch {
    return { status: 0, body: null };
  }
}
const postJson = <T>(url: string, data: unknown, headers: Record<string, string> = {}) =>
  json<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data) });

/* ------------------------------------------------------------------ account
   The studio's accounts live in the Diagram engine: sign-in, two-factor and passwords go there. The API engine
   learns who the person is from the gateway, and answers /api/me with its own view of the account. */
const DIAGRAM = { 'X-Requested-With': 'isodraw' };
export interface SignInResult { user?: User; twoFactor?: string; mustChangePassword?: boolean; drawOnly?: boolean; error?: string; locked?: boolean }
type DiagramAnswer = { user?: { mustChangePassword?: boolean }; twoFactor?: boolean; ticket?: string; error?: string };

/** The person signed in, as the API engine sees them; drawOnly: signed in, but this account has no API module. */
export async function currentUser(): Promise<{ user?: User; drawOnly?: boolean } | null> {
  const r = await json<{ ok: boolean; user?: User; drawOnly?: boolean }>('/api/me');
  if (r.status === 200 && r.body?.ok && r.body.user) return { user: r.body.user };
  if (r.status === 403 && r.body?.drawOnly) return { drawOnly: true };
  return null;
}
async function signedIn(answer: DiagramAnswer | null): Promise<SignInResult> {
  if (answer?.user?.mustChangePassword) return { mustChangePassword: true };
  const me = await currentUser();
  if (me?.user) return { user: me.user };
  if (me?.drawOnly) return { drawOnly: true };
  return { error: 'Signed in, but the API engine did not answer. Check that the studio is running.' };
}
function failed(r: { status: number; body: DiagramAnswer | null }): SignInResult {
  if (r.status === 0) return { error: 'The studio is not reachable. Check that it is running.' };
  return { error: r.body?.error || 'Sign-in failed.', locked: r.status === 429 };
}
/** User name (or email) and password; may answer a two-factor step or a required new password. */
export async function signIn(username: string, password: string): Promise<SignInResult> {
  const r = await postJson<DiagramAnswer>('/diagram/api/auth/login', { email: username, password }, DIAGRAM);
  if (r.status !== 200 || !r.body) return failed(r);
  if (r.body.twoFactor && r.body.ticket) return { twoFactor: r.body.ticket };
  return signedIn(r.body);
}
export async function signIn2fa(ticket: string, code: string): Promise<SignInResult> {
  const r = await postJson<DiagramAnswer>('/diagram/api/auth/login/2fa', { ticket, code }, DIAGRAM);
  return r.status === 200 && r.body ? signedIn(r.body) : failed(r);
}
/** A temporary password set by an administrator: the person chooses their own before going on. */
export async function changePassword(current: string, next: string): Promise<SignInResult> {
  const r = await postJson<DiagramAnswer>('/diagram/api/auth/password', { current, next }, DIAGRAM);
  return r.status === 200 ? signedIn(null) : failed(r);
}
export async function signOut() {
  await Promise.allSettled([
    postJson('/diagram/api/auth/logout', {}, DIAGRAM),
    fetch('/api/logout', { method: 'POST', credentials: 'same-origin' }),
  ]);
}
export async function loginHelp(): Promise<{ newDatabase: boolean; passwordFile?: string | null } | null> {
  const r = await json<{ ok: boolean; newDatabase: boolean; passwordFile?: string | null }>('/api/login-help');
  return r.body?.ok ? { newDatabase: !!r.body.newDatabase, passwordFile: r.body.passwordFile } : null;
}

/* ------------------------------------------------------------------ API workspace data */
interface RawItem { id: string; name?: string; folder?: boolean; items?: RawItem[]; req?: { method?: string; url?: string } }
interface RawCollection { id: string; name?: string; items?: RawItem[]; vars?: { k?: string; v?: string; on?: boolean }[] }
type RawEnvs = Record<string, { k?: string; v?: string; on?: boolean }[]>;

const isFolder = (it: RawItem) => !!it.folder || (!!it.req && !it.req.method && !it.req.url) || (Array.isArray(it.items) && !it.req);

export function flattenCollection(c: RawCollection): ApiCollection {
  const requests: ApiRequest[] = [];
  let folders = 0;
  const walk = (items: RawItem[] | undefined, path: string[]) => {
    for (const it of items || []) {
      if (isFolder(it)) { folders++; walk(it.items, [...path, it.name || '']); continue; }
      requests.push({ id: String(it.id), name: it.name || it.req?.url || 'Request', method: (it.req?.method || 'GET').toUpperCase(), url: it.req?.url || '', folder: path.join(' / ') || undefined });
    }
  };
  walk(c.items, []);
  const variables: Record<string, string> = {};
  for (const v of c.vars || []) if (v && v.on !== false && v.k) variables[String(v.k).trim()] = String(v.v ?? '');
  return { id: String(c.id), name: c.name || 'Collection', requests, folders, variables };
}

export async function loadWorkspace(): Promise<{ collections: ApiCollection[]; environments: ApiEnvironment[]; active: string | null } | null> {
  const r = await json<{ ok: boolean; data?: { collections?: RawCollection[]; envs?: RawEnvs | null; env?: string | null } }>('/api/workspace');
  if (!r.body?.ok || !r.body.data) return null;
  const d = r.body.data;
  const environments: ApiEnvironment[] = Object.entries(d.envs || {}).map(([name, vars]) => {
    const variables: Record<string, string> = {};
    for (const v of vars || []) if (v && v.on !== false && v.k) variables[String(v.k).trim()] = String(v.v ?? '');
    return { id: name, name, variables };
  });
  return { collections: (d.collections || []).map(flattenCollection), environments, active: d.env ?? environments[0]?.id ?? null };
}

export async function loadHistory(limit = 8): Promise<HistoryItem[]> {
  const r = await json<{ ok: boolean; items?: { id: string; method?: string; url?: string; status?: number | null; time_ms?: number | null; created_at?: string }[] }>(`/api/history?limit=${limit}`);
  return (r.body?.items || []).map((h) => ({ id: String(h.id), method: (h.method || 'GET').toUpperCase(), url: h.url || '', status: h.status ?? null, ms: h.time_ms ?? null, at: h.created_at || '' }));
}

/** {{name}} placeholders filled from the environment, then the collection (Postman precedence). */
export function resolveVars(text: string, ...scopes: Record<string, string>[]): string {
  return text.replace(/\{\{\s*([^{}\s]+)\s*\}\}/g, (all, name: string) => {
    for (const s of scopes) if (Object.prototype.hasOwnProperty.call(s, name)) return s[name];
    return all;
  });
}

/* ------------------------------------------------------------------ diagrams kept by the Diagram engine */
export async function loadCloudDiagrams(): Promise<DiagramMeta[]> {
  const r = await json<{ projects?: { id: string; name: string; pages?: number; updatedAt?: number; deletedAt?: number | null }[] }>('/diagram/api/projects');
  return (r.body?.projects || []).filter((p) => !p.deletedAt).map((p) => ({ id: p.id, name: p.name, pages: p.pages ?? 1, updatedAt: p.updatedAt ?? 0, where: 'cloud' as const }));
}

export async function health(): Promise<Health | null> {
  const r = await json<Health>('/healthz');
  return r.body;
}
