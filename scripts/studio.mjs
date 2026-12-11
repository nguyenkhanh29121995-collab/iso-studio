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
 *
 * Settings can also live in a .env file next to package.json (same names; the real environment wins), e.g.
 *   STUDIO_ADMIN_USERNAME=admin  STUDIO_ADMIN_PASSWORD=…   the admin account, kept in step at every start
 *
 * Data lives in .studio-data/ (API workspace database, single sign-on secret). Ctrl+C stops everything.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
mkdirSync(join(DATA, 'api'), { recursive: true });

// one secret per installation, shared by the gateway and the Diagram engine (never sent to a browser)
const secretFile = join(DATA, 'sso-secret');
const SSO = env.STUDIO_SSO_SECRET || (existsSync(secretFile) ? readFileSync(secretFile, 'utf8').trim() : (() => {
  const s = randomBytes(32).toString('base64url'); writeFileSync(secretFile, s + '\n', { mode: 0o600 }); return s;
})());

const python = env.PYTHON || (process.platform === 'win32' ? 'py' : 'python3');
const diagramServer = join(ROOT, 'apps/diagram/server');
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
  cwd: join(ROOT, 'apps/api'), env: { PYTHONUNBUFFERED: '1', AEW_NO_BROWSER: '1', DATABASE_URL: '' },
});

// ---- Diagram engine: Iso Draw Studio server (accounts, projects, sharing, live co-editing)
const diagramEnv = {
  PORT: String(DIAGRAM_PORT), HOST: env.DIAGRAM_ENGINE_HOST || '127.0.0.1', STUDIO_SSO_SECRET: SSO, TRUST_PROXY: '1',
  ...(env.DATABASE_URL ? {} : { STORE: 'memory' }), ...(env.REDIS_URL ? {} : { CACHE: 'memory' }),
};
if (existsSync(builtServer)) run('diagram', process.execPath, [builtServer], { cwd: diagramServer, env: diagramEnv });
else run('diagram', process.execPath, ['--import', 'tsx', 'src/main.ts'], { cwd: diagramServer, env: diagramEnv });

// ---- gateway: one address for both, plus the studio shell
run('gateway', process.execPath, [join(ROOT, 'gateway/server.mjs')], {
  env: { PORT: String(PORT), API_ENGINE_URL: `http://127.0.0.1:${API_PORT}`, DIAGRAM_ENGINE_URL: `http://127.0.0.1:${DIAGRAM_PORT}`, STUDIO_SSO_SECRET: SSO },
});

console.log(env.STUDIO_ADMIN_PASSWORD
  ? `\n  Iso Studio → http://localhost:${PORT}\n  Sign in as "${env.STUDIO_ADMIN_USERNAME || 'admin'}" with the password set in .env (STUDIO_ADMIN_PASSWORD)\n`
  : `\n  Iso Studio → http://localhost:${PORT}\n  First run: sign in as "admin" with the password in ${join(DATA, 'api', 'admin-initial-password.txt')}\n`);
