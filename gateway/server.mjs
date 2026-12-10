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
import http from 'node:http';
import net from 'node:net';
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
};

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.map': 'application/json', '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm',
};
const HOP = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade']);
const log = (...a) => { if (!cfg.quiet) console.log(new Date().toISOString().slice(11, 19), ...a); };

/* ------------------------------------------------------------------ static files */
function sendFile(req, res, file, { immutable = false, html = false } = {}) {
  const st = statSync(file);
  const type = MIME[extname(file).toLowerCase()] || 'application/octet-stream';
  const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const headers = {
    'Content-Type': type, 'Content-Length': st.size, ETag: etag, 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : html ? 'no-cache' : 'public, max-age=300',
  };
  if (html) headers['Referrer-Policy'] = 'same-origin';
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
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
  return sendFile(req, res, join(cfg.shellDir, 'index.html'), { html: true });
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
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(text);
}
function json(res, status, body, extra = {}) {
  const b = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(b), ...extra });
  res.end(b);
}

/* ------------------------------------------------------------------ proxy */
function forwardHeaders(req, target, extra = {}) {
  const h = {};
  for (const [k, v] of Object.entries(req.headers)) {
    const key = k.toLowerCase();
    if (HOP.has(key) || key.startsWith('x-studio-')) continue;   // only the gateway may vouch for a person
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

function proxy(req, res, target, path, extra = {}) {
  const up = http.request({
    protocol: target.protocol, hostname: target.hostname, port: target.port, method: req.method, path,
    headers: forwardHeaders(req, target, extra),
  }, (r) => {
    const headers = {};
    for (const [k, v] of Object.entries(r.headers)) if (!HOP.has(k.toLowerCase())) headers[k] = v;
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
      const headers = {};
      for (const [k, v] of Object.entries(r.headers)) if (!HOP.has(k.toLowerCase())) headers[k] = v;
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
  json(res, 200, { ok: api.up && diagram.up, gateway: { up: true, version: VERSION, sso: !!cfg.ssoSecret }, api, diagram });
}

const VERSION = (() => { try { return JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version; } catch { return '0.0.0'; } })();

/* ------------------------------------------------------------------ router */
const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://x');
  const path = url.pathname;
  try {
    if (path === '/healthz') return void health(req, res);
    if (path.startsWith('/diagram/api/')) {
      if (path === '/diagram/api/auth/studio' && req.method === 'POST') return void studioSignIn(req, res);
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
});

server.on('upgrade', (req, socket, head) => {
  const path = (req.url || '/');
  if (path.startsWith('/diagram/api/')) return proxyUpgrade(req, socket, head, cfg.diagram, path.slice('/diagram'.length));
  if (cfg.diagramDev && path.startsWith('/diagram/')) return proxyUpgrade(req, socket, head, cfg.diagramDev, path);
  return proxyUpgrade(req, socket, head, cfg.api, path);
});
server.keepAliveTimeout = 65_000;
server.headersTimeout = 70_000;

server.listen(cfg.port, cfg.host, () => {
  log(`Iso Studio gateway on http://localhost:${cfg.port}`);
  log(`  API engine      ${cfg.api.origin}`);
  log(`  Diagram engine  ${cfg.diagram.origin}${cfg.ssoSecret ? '  (single sign-on on)' : ''}`);
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
