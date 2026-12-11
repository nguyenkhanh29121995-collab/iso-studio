#!/usr/bin/env node
/* Iso Studio gateway — one address for the whole studio.
 *
 *   /                      the studio shell (sign-in, Home, module frames, search, settings)
 *   /_shell/*              shell assets
 *   /app/                  the API workspace page (API engine "/")
 *   /diagram/api/*         Diagram engine API, HTTP and WebSocket (the /diagram prefix is removed)
 *   /diagram/api/auth/studio   single sign-on: the API engine session is checked here, then the
 *                          Diagram engine gets the person in X-Studio-User with the shared secret
 *   /diagram/*             Diagram app (static build, SPA fallback)
 *   /healthz               gateway + both engines
 *   everything else        API engine, unchanged (/api/*, /assets/*, helper scripts, /mock/*, /monaco/*)
 *
 * The API engine keeps the root because its page and ~60 helper scripts use absolute paths; the Diagram app
 * is built with base /diagram/ and VITE_API_URL=/diagram instead. No dependencies: node:http + node:net.
 */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { appendFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { accessLine, baseHeaders, LOGIN_PATHS, linkedSessions, parseCookies, rateLimiter, setCookieValue, shellCsp, withoutCookies } from './guard.mjs';
import net from 'node:net';
import zlib from 'node:zlib';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const env = process.env;
const cfg = {
  port: Number(env.PORT || 8080),
  host: env.HOST || '0.0.0.0',
  api: new URL(env.API_ENGINE_URL || 'http://127.0.0.1:8000'),
  diagram: new URL(env.DIAGRAM_ENGINE_URL || 'http://127.0.0.1:8787'),
  shellDir: resolve(ROOT, env.SHELL_DIR || 'shell/dist'),
  diagramDir: resolve(ROOT, env.DIAGRAM_DIR || 'apps/diagram/dist-studio'),
  diagramDev: env.DIAGRAM_DEV_URL ? new URL(env.DIAGRAM_DEV_URL) : null,
  ssoSecret: env.STUDIO_SSO_SECRET || '',
  quiet: env.GATEWAY_QUIET === '1',
  // HTTPS served by the gateway itself (PEM files); otherwise put it behind your own TLS proxy
  tlsCert: env.TLS_CERT || '', tlsKey: env.TLS_KEY || '',
  // only behind a proxy you run: take the client address from X-Forwarded-For (rate limits, logs)
  trustProxy: env.TRUST_PROXY === '1',
  accessLog: env.GATEWAY_ACCESS_LOG || '',            // a file; '-' = standard output; empty = off
  loginMax: Number(env.LOGIN_RATE_MAX || 10),          // sign-in attempts per address …
  loginWindowMs: Number(env.LOGIN_RATE_WINDOW_S || 300) * 1000,   // … in this many seconds
};
const HTTPS = !!(cfg.tlsCert && cfg.tlsKey);
const BASE = baseHeaders({ https: HTTPS });
const logins = rateLimiter({ max: cfg.loginMax, windowMs: cfg.loginWindowMs });
const sessions = linkedSessions({ apiMe: (cookie) => fetchJson(cfg.api, '/api/me', cookie).then((r) => (r.status === 200 ? r.body : null)) });
/** The browser's address: the socket, or the first X-Forwarded-For entry when the gateway sits behind a proxy you trust. */
const clientIp = (req) => (cfg.trustProxy && req.headers['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',')[0].trim() : req.socket.remoteAddress || '');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.map': 'application/json', '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm',
};
const HOP = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade']);
/* ------------------------------------------------------------------ compression
   The Diagram app's main bundle is ~800 KB and the API page loads dozens of scripts: compressed they are a
   quarter of that. Static files are compressed once and kept; engine answers with a known length are
   compressed on the way through; streams (server-sent events, long answers without a length) pass as they are. */
const COMPRESSIBLE = /^(text\/(?!event-stream)|application\/(javascript|json|xml|manifest\+json|wasm)|image\/svg)/i;
function pickEncoding(req) {
  const a = String(req.headers['accept-encoding'] || '');
  return /\bbr\b/.test(a) ? 'br' : /\bgzip\b/.test(a) ? 'gzip' : '';
}
const packed = new Map();   // file|mtime|encoding → Buffer
let packedBytes = 0;
function packedFile(file, st, enc) {
  const key = `${file}|${st.mtimeMs}|${enc}`;
  let buf = packed.get(key);
  if (!buf) {
    const raw = readFileSync(file);
    buf = enc === 'br'
      ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } })
      : zlib.gzipSync(raw, { level: 9 });
    if (packedBytes > 200 * 1024 * 1024) { packed.clear(); packedBytes = 0; }
    packed.set(key, buf); packedBytes += buf.length;
  }
  return buf;
}
const log = (...a) => { if (!cfg.quiet) console.log(new Date().toISOString().slice(11, 19), ...a); };

/* ------------------------------------------------------------------ static files */
function sendFile(req, res, file, { immutable = false, html = false, csp = '' } = {}) {
  const st = statSync(file);
  const type = MIME[extname(file).toLowerCase()] || 'application/octet-stream';
  const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const headers = {
    ...BASE, 'Content-Type': type, 'Content-Length': st.size, ETag: etag,
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : html ? 'no-cache' : 'public, max-age=300',
  };
  if (csp) headers['Content-Security-Policy'] = csp;
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
  const enc = st.size > 1024 && COMPRESSIBLE.test(type) ? pickEncoding(req) : '';
  if (enc) {
    const buf = packedFile(file, st, enc);
    res.writeHead(200, { ...headers, 'Content-Encoding': enc, 'Content-Length': buf.length, Vary: 'Accept-Encoding' });
    return res.end(req.method === 'HEAD' ? undefined : buf);
  }
  if (COMPRESSIBLE.test(type)) headers.Vary = 'Accept-Encoding';
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
}

/** A file under root for this URL path, or null (never leaves root). */
function fileUnder(root, urlPath) {
  let rel;
  try { rel = decodeURIComponent(urlPath); } catch { return null; }
  const full = normalize(join(root, rel));
  if (full !== root && !full.startsWith(root + sep)) return null;
  try { return statSync(full).isFile() ? full : null; } catch { return null; }
}

function serveShell(req, res, path) {
  if (!existsSync(join(cfg.shellDir, 'index.html'))) return plain(res, 503, 'The studio shell is not built yet. Run: npm run build');
  if (path.startsWith('/_shell/')) {
    const f = fileUnder(cfg.shellDir, path);
    return f ? sendFile(req, res, f, { immutable: /-[\w-]{8,}\.\w+$/.test(f) }) : plain(res, 404, 'Not found');
  }
  const index = join(cfg.shellDir, 'index.html');
  return sendFile(req, res, index, { html: true, csp: shellCspFor(index) });
}
/** The shell page's CSP, worked out again only when the built page changes. */
let cspCache = { mtime: 0, csp: '' };
function shellCspFor(file) {
  const m = statSync(file).mtimeMs;
  if (m !== cspCache.mtime) cspCache = { mtime: m, csp: shellCsp(readFileSync(file, 'utf8')) };
  return cspCache.csp;
}

function serveDiagram(req, res, path) {
  if (cfg.diagramDev) return proxy(req, res, cfg.diagramDev, req.url);
  const index = join(cfg.diagramDir, 'index.html');
  if (!existsSync(index)) return plain(res, 503, 'The diagram app is not built yet. Run: npm run build');
  const f = fileUnder(cfg.diagramDir, path.slice('/diagram'.length) || '/');
  if (f) return sendFile(req, res, f, { immutable: f.includes(`${sep}assets${sep}`), html: f.endsWith('.html') });
  // a missing hashed asset is a 404, anything else is a page of the single-page app
  if (/\.\w{2,5}$/.test(path)) return plain(res, 404, 'Not found');
  return sendFile(req, res, index, { html: true });
}

function plain(res, status, text) {
  res.writeHead(status, { ...BASE, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(text);
}
function json(res, status, body, extra = {}) {
  const b = JSON.stringify(body);
  res.writeHead(status, { ...BASE, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(b), ...extra });
  res.end(b);
}

/* ------------------------------------------------------------------ proxy */
function forwardHeaders(req, target, extra = {}) {
  const h = {};
  for (const [k, v] of Object.entries(req.headers)) {
    const key = k.toLowerCase();
    if (HOP.has(key) || key.startsWith('x-studio-')) continue;   // only the gateway may vouch for a person
    // a browser could claim any address: X-Forwarded-* is only passed on from a proxy you run (TRUST_PROXY=1)
    if (!cfg.trustProxy && key.startsWith('x-forwarded-')) continue;
    h[key] = v;
  }
  const ip = req.socket.remoteAddress || '';
  // a browser on this same computer stays "local" for the engines (the API engine's first-run help shows the
  // password file only to the computer it runs on); anyone else is named in X-Forwarded-For
  const loopback = /^(127\.|::1$|::ffff:127\.)/.test(ip);
  if (h['x-forwarded-for'] || !loopback) h['x-forwarded-for'] = h['x-forwarded-for'] ? `${h['x-forwarded-for']}, ${ip}` : ip;
  h['x-forwarded-proto'] = h['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http');
  h['x-forwarded-host'] = h['x-forwarded-host'] || req.headers.host || '';
  // the engines see the address the browser used, so their Origin / CSRF checks still match
  if (!h.host) h.host = target.host;
  return { ...h, ...extra };
}

function proxy(req, res, target, path, extra = {}, { onResponse, addHeaders } = {}) {
  const up = http.request({
    protocol: target.protocol, hostname: target.hostname, port: target.port, method: req.method, path,
    headers: forwardHeaders(req, target, extra),
  }, (r) => {
    const headers = {};
    const own = new Set(Object.keys(r.headers).map((k) => k.toLowerCase()));
    for (const [k, v] of Object.entries(BASE)) if (!own.has(k.toLowerCase())) headers[k] = v;
    for (const [k, v] of Object.entries(r.headers)) if (!HOP.has(k.toLowerCase())) headers[k] = v;
    if (addHeaders) for (const [k, v] of Object.entries(addHeaders)) headers[k] = headers[k] ? [].concat(headers[k], v) : v;
    onResponse?.(r);
    const length = Number(r.headers['content-length'] || 0);
    const enc = r.statusCode === 200 && req.method !== 'HEAD' && !r.headers['content-encoding'] && length > 1024 && COMPRESSIBLE.test(String(r.headers['content-type'] || '')) ? pickEncoding(req) : '';
    if (enc) {
      delete headers['content-length']; delete headers['Content-Length'];
      headers['content-encoding'] = enc;
      headers.vary = headers.vary ? `${headers.vary}, Accept-Encoding` : 'Accept-Encoding';
      res.writeHead(r.statusCode || 502, r.statusMessage, headers);
      const z = enc === 'br' ? zlib.createBrotliCompress({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }) : zlib.createGzip({ level: 6 });
      z.on('error', () => res.destroy());
      r.pipe(z).pipe(res);
      return;
    }
    res.writeHead(r.statusCode || 502, r.statusMessage, headers);
    r.pipe(res);
  });
  up.on('error', (e) => {
    log('proxy error', target.host, path, e.code || e.message);
    if (!res.headersSent) json(res, 502, { ok: false, error: `${target === cfg.api ? 'API' : 'Diagram'} engine is not reachable (${e.code || e.message})`, engineDown: true });
    else res.destroy();
  });
  req.on('aborted', () => up.destroy());
  req.pipe(up);
}

function proxyUpgrade(req, socket, head, target, path) {
  const up = net.connect(Number(target.port) || 80, target.hostname, () => {
    const headers = forwardHeaders(req, target);
    headers.connection = 'Upgrade';
    headers.upgrade = req.headers.upgrade;
    const lines = [`${req.method} ${path} HTTP/1.1`, ...Object.entries(headers).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => `${k}: ${x}`) : [`${k}: ${v}`]))];
    up.write(lines.join('\r\n') + '\r\n\r\n');
    if (head && head.length) up.write(head);
    up.pipe(socket); socket.pipe(up);
  });
  const end = () => { up.destroy(); socket.destroy(); };
  up.on('error', end); socket.on('error', end);
}

/** GET a JSON document from an engine with the caller's cookies (used to read the API engine session). */
function fetchJson(target, path, cookie) {
  return new Promise((resolveP) => {
    const r = http.request({ protocol: target.protocol, hostname: target.hostname, port: target.port, path, method: 'GET',
      headers: { cookie: cookie || '', accept: 'application/json' }, timeout: 5000 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { body += c; });
      res.on('end', () => { try { resolveP({ status: res.statusCode, body: JSON.parse(body) }); } catch { resolveP({ status: res.statusCode, body: null }); } });
    });
    r.on('timeout', () => r.destroy(new Error('timeout')));
    r.on('error', () => resolveP({ status: 0, body: null }));
    r.end();
  });
}

/* ------------------------------------------------------------------ single sign-on */
async function studioSignIn(req, res) {
  if (!cfg.ssoSecret) return json(res, 404, { ok: false, error: 'Single sign-on is off (STUDIO_SSO_SECRET is not set)' });
  const me = await fetchJson(cfg.api, '/api/me', req.headers.cookie);
  if (me.status !== 200 || !me.body?.ok || !me.body.user) return json(res, 401, { ok: false, error: 'Sign in to the studio first', authRequired: true });
  const u = me.body.user;
  const who = Buffer.from(JSON.stringify({ id: u.id, username: u.username, displayName: u.displayName, role: u.role, email: u.email })).toString('base64url');
  // drain the (empty) body, then call the Diagram engine as a JSON write like any other
  req.resume();
  req.on('end', () => {
    const up = http.request({
      protocol: cfg.diagram.protocol, hostname: cfg.diagram.hostname, port: cfg.diagram.port, method: 'POST', path: '/api/auth/studio',
      headers: forwardHeaders(req, cfg.diagram, { 'content-type': 'application/json', 'content-length': '2', 'x-requested-with': 'isodraw', 'x-studio-secret': cfg.ssoSecret, 'x-studio-user': who }),
    }, (r) => {
      const headers = { ...BASE };
      for (const [k, v] of Object.entries(r.headers)) if (!HOP.has(k.toLowerCase())) headers[k] = v;
      // this Diagram session now belongs to that API session (see guard.mjs: one account)
      if ((r.statusCode || 500) < 300) sessions.remember(setCookieValue(r.headers['set-cookie'], 'isodraw_sid'), u.id);
      res.writeHead(r.statusCode || 502, headers);
      r.pipe(res);
    });
    up.on('error', (e) => json(res, 502, { ok: false, error: `Diagram engine is not reachable (${e.code || e.message})`, engineDown: true }));
    up.end('{}');
  });
}

/* ------------------------------------------------------------------ health */
async function health(req, res) {
  const ping = (target, path) => new Promise((ok) => {
    const t0 = Date.now();
    const r = http.get({ protocol: target.protocol, hostname: target.hostname, port: target.port, path, timeout: 3000 }, (x) => { x.resume(); ok({ up: (x.statusCode || 500) < 500, status: x.statusCode, ms: Date.now() - t0 }); });
    r.on('timeout', () => r.destroy(new Error('timeout')));
    r.on('error', (e) => ok({ up: false, error: e.code || e.message }));
  });
  const [api, diagram] = await Promise.all([ping(cfg.api, '/api/ping'), ping(cfg.diagram, '/api/health')]);
  // 503 until both engines answer: load balancers, Docker and test runners wait for a real start
  json(res, api.up && diagram.up ? 200 : 503, { ok: api.up && diagram.up, gateway: { up: true, version: VERSION, sso: !!cfg.ssoSecret }, api, diagram });
}

const VERSION = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version; } catch { return '0.0.0'; } })();

/* ------------------------------------------------------------------ router */
async function route(req, res) {
  const url = new URL(req.url || '/', 'http://x');
  const path = url.pathname;
  try {
    if (path === '/healthz') return void health(req, res);
    // sign-in attempts: a limit per address in front of both engines
    if (req.method === 'POST' && LOGIN_PATHS.has(path)) {
      const ip = clientIp(req);
      const r = logins.hit(ip);
      if (!r.ok) {
        log('sign-in limit', ip, path);
        return json(res, 429, { ok: false, error: `Too many sign-in attempts. Try again in ${Math.ceil(r.retryAfter / 60)} min.`, retryAfter: r.retryAfter }, { 'Retry-After': String(r.retryAfter) });
      }
      return proxy(req, res, path.startsWith('/diagram/') ? cfg.diagram : cfg.api, path.startsWith('/diagram/') ? req.url.slice('/diagram'.length) : req.url, {}, {
        onResponse: (up) => { if ((up.statusCode || 500) < 300) logins.reset(ip); },
      });
    }
    if (path.startsWith('/diagram/api/')) {
      if (path === '/diagram/api/auth/studio' && req.method === 'POST') return void studioSignIn(req, res);
      // one account: a Diagram session from the studio's sign-on ends with its API session
      if (await sessions.mustDrop(req.headers.cookie)) {
        return proxy(req, res, cfg.diagram, req.url.slice('/diagram'.length), { cookie: withoutCookies(req.headers.cookie, ['isodraw_sid']) }, {
          addHeaders: { 'Set-Cookie': `isodraw_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${HTTPS ? '; Secure' : ''}` },
        });
      }
      return proxy(req, res, cfg.diagram, req.url.slice('/diagram'.length));
    }
    if (path === '/diagram') { res.writeHead(301, { Location: '/diagram/' + url.search }); return res.end(); }
    if (path.startsWith('/diagram/')) return serveDiagram(req, res, path);
    if (path === '/' || path === '/index.html' || path.startsWith('/_shell/')) return serveShell(req, res, path);
    if (path === '/app') { res.writeHead(301, { Location: '/app/' + url.search }); return res.end(); }
    if (path === '/app/') return proxy(req, res, cfg.api, '/' + url.search);
    return proxy(req, res, cfg.api, req.url);
  } catch (e) {
    log('error', path, e);
    if (!res.headersSent) json(res, 500, { ok: false, error: 'Gateway error' });
  }
}

function onRequest(req, res) {
  if (cfg.accessLog) {
    const t0 = performance.now();
    res.on('finish', () => {
      const line = accessLine(req, res, performance.now() - t0, clientIp(req));
      if (cfg.accessLog === '-') console.log(line);
      else try { appendFileSync(cfg.accessLog, line + '\n'); } catch { /* the log must never take the studio down */ }
    });
  }
  void route(req, res);
}
const server = HTTPS
  ? https.createServer({ cert: readFileSync(cfg.tlsCert), key: readFileSync(cfg.tlsKey) }, onRequest)
  : http.createServer(onRequest);

server.on('upgrade', (req, socket, head) => {
  const path = (req.url || '/');
  if (path.startsWith('/diagram/api/')) return proxyUpgrade(req, socket, head, cfg.diagram, path.slice('/diagram'.length));
  if (cfg.diagramDev && path.startsWith('/diagram/')) return proxyUpgrade(req, socket, head, cfg.diagramDev, path);
  return proxyUpgrade(req, socket, head, cfg.api, path);
});
server.keepAliveTimeout = 65_000;
server.headersTimeout = 70_000;

server.listen(cfg.port, cfg.host, () => {
  log(`Iso Studio gateway on ${HTTPS ? 'https' : 'http'}://localhost:${cfg.port}`);
  log(`  API engine      ${cfg.api.origin}`);
  log(`  Diagram engine  ${cfg.diagram.origin}${cfg.ssoSecret ? '  (single sign-on on)' : ''}`);
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
