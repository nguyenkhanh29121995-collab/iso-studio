#!/usr/bin/env node
/* Runs the whole studio on one computer: the API engine (Python), the Diagram engine (Node) and the
 * gateway that joins them at one address.
 *
 *   npm start                       → http://localhost:8080
 *   PORT=9000 npm start             → another address
 *   DATABASE_URL=postgres://… npm start   the Diagram engine keeps its data in PostgreSQL
 *                                         (without it, server-side diagram data lasts until the restart;
 *                                          every diagram is still saved in the browser)
 *   REDIS_URL=redis://…                   the Diagram engine's cache (optional)
 *   API_DATABASE_URL=postgresql://…       the API engine in PostgreSQL (default: SQLite in .studio-data/api)
 *   STUDIO_DATABASE_URL=postgresql://…    one database for both engines, each in its own schema
 *                                         (isodraw, apiclient; made when missing) — see scripts/database.mjs
 *
 * Settings can also live in a .env file next to package.json (same names; the real environment wins), e.g.
 *   STUDIO_ADMIN_USERNAME=admin  STUDIO_ADMIN_PASSWORD=…   the admin account, kept in step at every start
 *
 * Data lives in .studio-data/ (API workspace database, single sign-on secret). Ctrl+C stops everything.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { engineUrls, prepareDatabase } from './database.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
loadDotEnv(join(ROOT, '.env'));

/** KEY=value lines of a .env file into process.env: blank values and keys already set are left alone. */
function loadDotEnv(file) {
  if (!existsSync(file)) return;
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(raw);
    if (!m || raw.trim().startsWith('#')) continue;
    let v = m[2];
    if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, '');
    if (v !== '' && env[m[1]] === undefined) env[m[1]] = v;
  }
}
const DATA = resolve(ROOT, env.STUDIO_DATA_DIR || '.studio-data');
const PORT = Number(env.PORT || 8080);
const API_PORT = Number(env.API_ENGINE_PORT || 8000);
const DIAGRAM_PORT = Number(env.DIAGRAM_ENGINE_PORT || 8787);
// in Docker the gateway listens on 8080 inside the container; people open STUDIO_PORT on their computer
const SHOWN_PORT = existsSync('/.dockerenv') && env.STUDIO_PORT ? env.STUDIO_PORT : PORT;
mkdirSync(join(DATA, 'api'), { recursive: true });

// one secret per installation, shared by the gateway and both engines (never sent to a browser): with it the
// Diagram engine keeps the studio's accounts and the API engine trusts the person the gateway names
const secretFile = join(DATA, 'sso-secret');
const SSO = env.STUDIO_SSO_SECRET || (existsSync(secretFile) ? readFileSync(secretFile, 'utf8').trim() : (() => {
  const s = randomBytes(32).toString('base64url'); writeFileSync(secretFile, s + '\n', { mode: 0o600 }); return s;
})());

const python = env.PYTHON || (process.platform === 'win32' ? 'py' : 'python3');
const diagramServer = join(ROOT, 'apps/diagram/server');

// ---- one database for the whole studio (STUDIO_DATABASE_URL): each engine in its own schema of it.
// DATABASE_URL / API_DATABASE_URL, when set, still give one engine another database.
// Docker: without STUDIO_DATABASE_URL the studio uses its own PostgreSQL (service db); the password is
// encoded here, so any character can be in POSTGRES_PASSWORD
if (!env.STUDIO_DATABASE_URL && env.STUDIO_BUNDLED_DB_HOST) {
  env.STUDIO_DATABASE_URL = `postgresql://studio:${encodeURIComponent(env.POSTGRES_PASSWORD || 'change-me')}@${env.STUDIO_BUNDLED_DB_HOST}:5432/iso-studio`;
}
/** Settings that work but should not stay: said once at start, never blocking it. */
function warnAboutDatabase(base) {
  const u = new URL(base);
  const warn = (m) => console.warn(`\x1b[33m  ! ${m}\x1b[0m`);
  if (decodeURIComponent(u.password) === 'change-me') {
    warn('The database password is still "change-me" (POSTGRES_PASSWORD). Set your own in .env before anyone else can reach this studio.');
  }
  // inside Docker, the compose database reached through the computer's published port: every query leaves the
  // container network and comes back (measured ≈ 3.6 ms instead of ≈ 0.2 ms a query)
  if (existsSync('/.dockerenv') && u.hostname === 'host.docker.internal' && env.STUDIO_BUNDLED_DB_HOST
      && u.port === String(env.DB_PORT || 5433)) {
    warn(`STUDIO_DATABASE_URL reaches the studio's own database through host.docker.internal:${u.port}. `
      + 'Remove STUDIO_DATABASE_URL from .env (the studio then uses service db directly): each query is about 20× faster.');
  }
}
if (env.STUDIO_DATABASE_URL) {
  try {
    const urls = engineUrls(env.STUDIO_DATABASE_URL, { drawSchema: env.STUDIO_DRAW_SCHEMA || undefined, apiSchema: env.STUDIO_API_SCHEMA || undefined, inContainer: existsSync('/.dockerenv') });
    warnAboutDatabase(urls.base);
    const dropped = await prepareDatabase(createRequire(join(diagramServer, 'package.json'))('pg'), urls,
      { reset: env.STUDIO_RESET_DATABASE, confirm: env.STUDIO_RESET_DATABASE_CONFIRM });
    if (dropped.length) {
      // a new start: what this computer kept about the old accounts goes too (the sign-on secret stays)
      for (const f of [join(DATA, 'diagram-accounts.json'), join(DATA, 'api', 'admin-initial-password.txt')]) rmSync(f, { force: true });
      console.log(`  STUDIO_RESET_DATABASE=${env.STUDIO_RESET_DATABASE}: the database was emptied (schemas dropped: ${dropped.join(', ')}); every table is made again`);
    }
    if (!env.DATABASE_URL) env.DATABASE_URL = urls.draw; else console.log('  Draw module: DATABASE_URL is set, so it does not use STUDIO_DATABASE_URL');
    if (!env.API_DATABASE_URL) env.API_DATABASE_URL = urls.api; else console.log('  API module: API_DATABASE_URL is set, so it does not use STUDIO_DATABASE_URL');
    console.log(`  Database: ${urls.base.replace(/\/\/([^:@/]+):[^@]*@/, '//$1:***@')}  (schemas ${urls.schemas.draw}, ${urls.schemas.api})`);
  } catch (e) {
    console.error(`\n  ${e.message}\n`);
    process.exit(1);
  }
}
const builtServer = join(diagramServer, 'dist/main.js');
const children = [];
const COLORS = { api: '\x1b[35m', diagram: '\x1b[36m', gateway: '\x1b[33m' };

function run(name, cmd, args, opts = {}) {
  const child = spawn(cmd, args, { cwd: opts.cwd || ROOT, env: { ...env, ...opts.env }, stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
  const tag = `${COLORS[name] || ''}${name.padEnd(8)}\x1b[0m│ `;
  const pipe = (stream, out) => {
    let buf = '';
    stream.setEncoding('utf8');
    stream.on('data', (d) => { buf += d; const lines = buf.split(/\r?\n/); buf = lines.pop() ?? ''; for (const l of lines) out.write(tag + l + '\n'); });
  };
  pipe(child.stdout, process.stdout); pipe(child.stderr, process.stderr);
  child.on('exit', (code, sig) => {
    process.stderr.write(`${tag}stopped (${sig || code})\n`);
    if (!stopping) { stopping = true; stopAll(code ?? 1); }
  });
  children.push(child);
  return child;
}
let stopping = false;
function stopAll(code = 0) {
  for (const c of children) { try { c.kill('SIGTERM'); } catch { /* gone */ } }
  setTimeout(() => process.exit(code), 600);
}
process.on('SIGINT', () => { stopping = true; stopAll(0); });
process.on('SIGTERM', () => { stopping = true; stopAll(0); });

// ---- API engine: API Engineering Workspace (Python standard library only)
const apiArgs = ['app.py', String(API_PORT), '--data-dir', join(DATA, 'api'), '--host', env.API_ENGINE_HOST || '127.0.0.1', '--no-browser'];
// a database you named must be used: if it cannot be reached, stop rather than open an empty SQLite workspace
if (env.API_DATABASE_URL) { apiArgs.push('--db', env.API_DATABASE_URL); env.API_WORKSPACE_REQUIRE_POSTGRES ??= '1'; }
run('api', python, apiArgs, {
  // DATABASE_URL belongs to the Diagram engine; the API engine would read it too, so it gets its own (--db)
  cwd: join(ROOT, 'apps/api'), env: { PYTHONUNBUFFERED: '1', AEW_NO_BROWSER: '1', DATABASE_URL: '', STUDIO_SSO_SECRET: SSO },
});

// ---- Diagram engine: Iso Draw Studio server (accounts, projects, sharing, live co-editing)
const diagramEnv = {
  PORT: String(DIAGRAM_PORT), HOST: env.DIAGRAM_ENGINE_HOST || '127.0.0.1', STUDIO_SSO_SECRET: SSO, TRUST_PROXY: '1',
  // without PostgreSQL the engine runs in memory; it keeps the studio's accounts, so those go to a file
  ...(env.DATABASE_URL ? {} : { STORE: 'memory', ACCOUNTS_FILE: join(DATA, 'diagram-accounts.json') }), ...(env.REDIS_URL ? {} : { CACHE: 'memory' }),
};
if (existsSync(builtServer)) run('diagram', process.execPath, [builtServer], { cwd: diagramServer, env: diagramEnv });
else run('diagram', process.execPath, ['--import', 'tsx', 'src/main.ts'], { cwd: diagramServer, env: diagramEnv });

// ---- gateway: one address for both, plus the studio shell
run('gateway', process.execPath, [join(ROOT, 'gateway/server.mjs')], {
  env: { PORT: String(PORT), API_ENGINE_URL: `http://127.0.0.1:${API_PORT}`, DIAGRAM_ENGINE_URL: `http://127.0.0.1:${DIAGRAM_PORT}`, STUDIO_SSO_SECRET: SSO },
});

console.log(env.STUDIO_ADMIN_PASSWORD
  ? `\n  Iso Studio → http://localhost:${SHOWN_PORT}\n  Sign in as "${env.STUDIO_ADMIN_USERNAME || 'admin'}" with the password set in .env (STUDIO_ADMIN_PASSWORD)\n`
  : `\n  Iso Studio → http://localhost:${SHOWN_PORT}\n  First run: sign in as "admin" with the password in ${join(DATA, 'api', 'admin-initial-password.txt')}\n  (or set STUDIO_ADMIN_PASSWORD in .env)\n`);
