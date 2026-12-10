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

/* ------------------------------------------------------------------ account (the API engine owns accounts) */
export async function currentUser(): Promise<User | null> {
  const r = await json<{ ok: boolean; user?: User }>('/api/me');
  return r.status === 200 && r.body?.ok && r.body.user ? r.body.user : null;
}
export async function signIn(username: string, password: string): Promise<{ user?: User; error?: string; locked?: boolean }> {
  const r = await postJson<{ ok: boolean; user?: User; error?: string; locked?: boolean }>('/api/login', { username, password });
  if (r.status === 200 && r.body?.ok && r.body.user) return { user: r.body.user };
  if (r.status === 0) return { error: 'The API engine is not reachable. Check that the studio is running.' };
  return { error: r.body?.error || 'Sign-in failed.', locked: r.body?.locked };
}
/** The Diagram engine signs in the same person (the gateway vouches for the API engine session). */
export async function connectDiagramAccount(): Promise<boolean> {
  const r = await postJson<{ user?: unknown }>('/diagram/api/auth/studio', {}, { 'X-Requested-With': 'isodraw' });
  return r.status === 200 && !!r.body?.user;
}
export async function signOut() {
  await Promise.allSettled([
    postJson('/diagram/api/auth/logout', {}, { 'X-Requested-With': 'isodraw' }),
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
