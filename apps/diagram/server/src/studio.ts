/**
 * Iso Studio: this engine keeps the studio's accounts (one account for the Draw and the API modules).
 *
 *  - Sign-in names: studio accounts made from a user name (the API engine had no email) are stored as
 *    `<name>@studio.local`; the sign-in form takes the bare name (studioEmail).
 *  - .env admin: STUDIO_ADMIN_USERNAME / STUDIO_ADMIN_PASSWORD / STUDIO_ADMIN_NAME are applied at every start
 *    (bootstrapStudioAdmin) — the account exists, is an enabled admin, and has that password.
 *  - Accounts moved from the API engine (importApiAccounts): called by the gateway with the shared secret,
 *    once per account; the password keeps working (pbkdf2 → scrypt on the first sign-in).
 *  - Who may use the API module (isStudioMember): staff, accounts an administrator made or moved from the API
 *    engine, and company-directory accounts (OIDC, SAML, LDAP, SCIM). Not guests, not self sign-ups and not
 *    social sign-ins (those are for people a diagram is shared with).
 */
import { apiEngineHash, EMAIL_RE, hashPassword, newId, newToken, verifyPassword } from './auth.js';
import type { Store, User, UserRole } from './store/types.js';

export const STUDIO_DOMAIN = 'studio.local';
/** identity provider marking an account as a member of the studio (subject: aew|<API engine id> or iso|<own id>) */
export const STUDIO_PROVIDER = 'studio';
const MEMBER_PROVIDERS = new Set([STUDIO_PROVIDER, 'oidc', 'saml', 'ldap', 'scim']);

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'user';
/** what the sign-in form typed (an email, or a studio user name) as the account's email */
export const studioEmail = (typed: string) => {
  const t = typed.trim().toLowerCase();
  return t.includes('@') ? t : `${slug(t)}@${STUDIO_DOMAIN}`;
};

export async function markStudioMember(store: Store, userId: string, now: number) {
  await store.linkIdentity(STUDIO_PROVIDER, 'iso|' + userId, userId, now);
}

/** an administrator turned the API module off for this account (overrides every other way in, but staff) */
const OFF_PROVIDER = 'studio-off';
export async function isStudioMember(store: Store, u: User, staff: boolean) {
  if (u.disabled) return false;
  if (staff) return true;
  const ids = await store.identitiesForUser(u.id);
  return !ids.some((x) => x.provider === OFF_PROVIDER) && ids.some((x) => MEMBER_PROVIDERS.has(x.provider));
}
/** Admin → Users → Manage: the API module on or off for one account. */
export async function setStudioMember(store: Store, userId: string, on: boolean, now: number) {
  if (on) { await store.unlinkIdentity(OFF_PROVIDER, userId); await markStudioMember(store, userId, now); }
  else await store.linkIdentity(OFF_PROVIDER, userId, userId, now);
}

export interface StudioAdminEnv { username?: string; password?: string; name?: string }

/** .env is the source of truth for the studio admin account at every start (when a password is set there). */
export async function bootstrapStudioAdmin(store: Store, env: StudioAdminEnv, now: number, log = console.log): Promise<string | null> {
  const password = env.password ?? '';
  if (!password) return null;
  if (password.length < 8) { log('[studio] STUDIO_ADMIN_PASSWORD is shorter than 8 characters: ignored.'); return null; }
  const username = (env.username || 'admin').trim();
  const email = studioEmail(username);
  if (!EMAIL_RE.test(email)) { log(`[studio] STUDIO_ADMIN_USERNAME "${username}" cannot be used as a sign-in name: ignored.`); return null; }
  const name = (env.name || '').trim().slice(0, 60);
  const found = await store.getUserByEmail(email);
  if (!found) {
    const u: User = { id: newId('u_'), email, name: name || username.replace(/^./, (c) => c.toUpperCase()), passwordHash: await hashPassword(password), createdAt: now };
    await store.createUser(u);
    await store.setUserFlags(u.id, { verifiedAt: now });
    await store.setUserRole(u.id, 'admin');
    await markStudioMember(store, u.id, now);
    log(`[studio] Admin account '${username}' created from .env.`);
    return u.id;
  }
  const changes: string[] = [];
  if (!(await verifyPassword(password, found.passwordHash))) {
    await store.updateUser(found.id, { email: found.email, name: name || found.name, passwordHash: await hashPassword(password) });
    await store.setMustChangePassword(found.id, false);
    changes.push('password');
  } else if (name && name !== found.name) {
    await store.updateUser(found.id, { email: found.email, name, passwordHash: found.passwordHash });
    changes.push('name');
  }
  if (found.role !== 'admin') { await store.setUserRole(found.id, 'admin'); changes.push('admin role'); }
  if (found.disabled) { await store.setUserFlags(found.id, { disabled: false }); changes.push('enabled'); }
  await markStudioMember(store, found.id, now);
  if (changes.length) log(`[studio] Admin account '${username}' updated from .env: ${changes.join(', ')}.`);
  return found.id;
}

export interface ApiAccount { id: string; username: string; displayName?: string; role?: string; enabled?: boolean; passwordHash?: string; email?: string }

/** Accounts of the API engine, made here (or matched to an account here by email / studio name).
 *  Returns API engine id → this engine's user id. Idempotent: an account already linked is only reported. */
export async function importApiAccounts(store: Store, list: ApiAccount[], now: number): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const a of list.slice(0, 5000)) {
    const apiId = String(a?.id ?? '').trim(), username = String(a?.username ?? '').trim();
    if (!apiId || !username) continue;
    const subject = 'aew|' + apiId;
    let userId = await store.getIdentityUser(STUDIO_PROVIDER, subject);
    if (!userId) {
      const email = EMAIL_RE.test(String(a.email ?? '')) ? String(a.email).toLowerCase() : studioEmail(username);
      const existing = await store.getUserByEmail(email);
      if (existing) userId = existing.id;
      else {
        const hash = (a.passwordHash && apiEngineHash(a.passwordHash)) || await hashPassword(newToken());
        const u: User = { id: newId('u_'), email, name: String(a.displayName || username).trim().slice(0, 60) || username, passwordHash: hash, createdAt: now };
        await store.createUser(u);
        await store.setUserFlags(u.id, { verifiedAt: now, ...(a.enabled === false ? { disabled: true } : {}) });
        if (a.role === 'admin') await store.setUserRole(u.id, 'admin' as UserRole);
        userId = u.id;
      }
      await store.linkIdentity(STUDIO_PROVIDER, subject, userId, now);
    }
    out[apiId] = userId;
  }
  return out;
}
