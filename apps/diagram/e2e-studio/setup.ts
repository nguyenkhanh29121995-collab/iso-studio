import { request, type FullConfig } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Sign in once as admin (password from STUDIO_PASSWORD or the file the API engine writes on first run),
 *  connect the Diagram engine, add the demo collections if the workspace is empty, keep the cookies. */
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
function password(): string {
  if (process.env.STUDIO_PASSWORD) return process.env.STUDIO_PASSWORD;
  if (process.env.STUDIO_ADMIN_PASSWORD) return process.env.STUDIO_ADMIN_PASSWORD;
  for (const dir of [process.env.STUDIO_DATA_DIR, '.studio-data-e2e', '.studio-data']) {
    if (!dir) continue;
    const f = join(resolve(ROOT, dir), 'api', 'admin-initial-password.txt');
    if (existsSync(f)) { const m = /password:\s*(\S+)/.exec(readFileSync(f, 'utf8')); if (m) return m[1]; }
  }
  throw new Error('No admin password: set STUDIO_PASSWORD');
}

export default async function setup(config: FullConfig) {
  const base = config.projects[0].use.baseURL!;
  const pw = password();
  const ctx = await request.newContext({ baseURL: base });
  const login = await ctx.post('/api/login', { data: { username: process.env.STUDIO_ADMIN_USERNAME || 'admin', password: pw } });
  if (!login.ok()) throw new Error(`Sign-in failed: ${login.status()} ${await login.text()}`);
  const sso = await ctx.post('/diagram/api/auth/studio');
  if (!sso.ok()) throw new Error(`Single sign-on failed: ${sso.status()}`);
  const ws = await (await ctx.get('/api/workspace')).json().catch(() => ({}));
  if (!(ws.collections ?? ws.workspace?.collections ?? []).length) {
    execFileSync(process.platform === 'win32' ? 'py' : 'python3', [join(ROOT, 'scripts/seed_demo.py'), '--url', base, '--user', 'admin', '--password', pw], { stdio: 'inherit' });
  }
  await ctx.storageState({ path: join(HERE, '.auth.json') });
  await ctx.dispose();
}
