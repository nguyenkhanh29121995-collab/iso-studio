/* Iso Studio gateway — the protections it adds in front of both engines. No dependencies.
 *
 *   rate limits       sign-in attempts per address (both engines' login routes)
 *   headers           nosniff, referrer policy, frame policy, permissions; a strict CSP for the shell page;
 *                     HSTS when the gateway itself serves HTTPS
 *   one account       a Diagram session made by the studio's single sign-on ends with the API session
 *   access log        one line per request, path only (no query strings: they can carry tokens)
 */
import { createHash } from 'node:crypto';

/* ------------------------------------------------------------------ cookies */
export function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k) out[k] = part.slice(i + 1).trim();
  }
  return out;
}
/** The Cookie header without the named cookies. */
export function withoutCookies(header = '', names = []) {
  return String(header).split(';').map((p) => p.trim()).filter((p) => p && !names.includes(p.slice(0, p.indexOf('=')).trim())).join('; ');
}

/* ------------------------------------------------------------------ rate limit */
/** A sliding window per key: at most `max` hits in `windowMs`. hit() → {ok, retryAfter (s), left}. */
export function rateLimiter({ max = 10, windowMs = 5 * 60_000, now = () => Date.now() } = {}) {
  const hits = new Map();
  let sweep = 0;
  return {
    hit(key) {
      const t = now();
      if (t - sweep > windowMs) { sweep = t; for (const [k, list] of hits) if (!list.length || t - list[list.length - 1] > windowMs) hits.delete(k); }
      const list = (hits.get(key) || []).filter((x) => t - x < windowMs);
      if (list.length >= max) { hits.set(key, list); return { ok: false, retryAfter: Math.ceil((list[0] + windowMs - t) / 1000), left: 0 }; }
      list.push(t);
      hits.set(key, list);
      return { ok: true, retryAfter: 0, left: max - list.length };
    },
    /** a successful sign-in forgets the address's failures */
    reset(key) { hits.delete(key); },
  };
}

/** Sign-in routes of both engines (behind the gateway's paths). */
export const LOGIN_PATHS = new Set(['/api/login', '/diagram/api/auth/login', '/diagram/api/auth/register', '/diagram/api/auth/2fa', '/diagram/api/auth/forgot']);

/* ------------------------------------------------------------------ headers */
/** Hashes of the inline scripts of an HTML page, for a CSP that allows exactly those. */
export function inlineScriptHashes(html) {
  const out = [];
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) if (m[1].trim()) out.push(`'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  return out;
}
/** CSP for the studio shell: its own files, its inline boot script, frames of this origin only. */
export function shellCsp(html) {
  return [
    "default-src 'self'", `script-src 'self' ${inlineScriptHashes(html).join(' ')}`.trim(), "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", "font-src 'self' data:", "connect-src 'self'", "frame-src 'self'", "frame-ancestors 'self'",
    "object-src 'none'", "base-uri 'self'", "form-action 'self'",
  ].join('; ');
}
/** Headers every response of the gateway gets (the engines' own headers win when they set the same one). */
export function baseHeaders({ https = false } = {}) {
  const h = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    // the shell frames the two modules from this same origin; nobody else may frame any page of the studio
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  };
  if (https) h['Strict-Transport-Security'] = 'max-age=15552000; includeSubDomains';
  return h;
}

/* ------------------------------------------------------------------ one account */
/**
 * A Diagram session that the studio's single sign-on made is only good while the API session it came from is.
 * The gateway sees every sign-on, so it remembers which Diagram session belongs to which API user; on later
 * Diagram requests, mustDrop(cookieHeader) is true when that API session has ended or now belongs to someone
 * else, and the gateway then forwards the request without the Diagram session (and clears it in the browser).
 * Diagram sessions the gateway did not make (shared links, guests who signed in to the Diagram engine
 * directly) are left alone. API answers are cached briefly so the engine is not asked on every request.
 */
export function linkedSessions({ apiMe, ttlMs = 15_000, now = () => Date.now(), apiCookie = 'session', diagramCookie = 'isodraw_sid', maxLinks = 20_000 }) {
  const links = new Map();   // Diagram session token → API user id
  const cache = new Map();   // API session token → {at, id|null}
  async function apiUser(cookieHeader, token) {
    const hit = cache.get(token);
    if (hit && now() - hit.at < ttlMs) return hit.id;
    const a = token ? await apiMe(cookieHeader) : null;
    const id = a?.ok && a.user ? String(a.user.id) : null;
    if (cache.size > 5000) cache.clear();
    cache.set(token, { at: now(), id });
    return id;
  }
  return {
    remember(diagramToken, apiUserId) {
      if (!diagramToken || !apiUserId) return;
      if (links.size >= maxLinks) links.delete(links.keys().next().value);
      links.set(diagramToken, String(apiUserId));
    },
    async mustDrop(cookieHeader) {
      const c = parseCookies(cookieHeader);
      const owner = links.get(c[diagramCookie] || '');
      if (!owner) return false;
      const id = await apiUser(cookieHeader, c[apiCookie] || '');
      if (id === owner) return false;
      links.delete(c[diagramCookie]);
      return true;
    },
    forget(diagramToken) { links.delete(diagramToken); },
  };
}
/** The token of a Set-Cookie header (or list of them) for the named cookie, if any. */
export function setCookieValue(setCookie, name) {
  for (const line of [].concat(setCookie || [])) {
    const m = new RegExp('^\\s*' + name + '=([^;]*)').exec(String(line));
    if (m && m[1]) return m[1];
  }
  return '';
}

/* ------------------------------------------------------------------ access log */
export function accessLine(req, res, ms, ip) {
  const path = (req.url || '/').split('?')[0];
  return `${new Date().toISOString()} ${ip || '-'} ${req.method} ${path} ${res.statusCode} ${Math.round(ms)}ms`;
}
