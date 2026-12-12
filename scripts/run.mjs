/* Small helpers shared by setup / build / test: run a command in a folder, stop on the first failure. */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const win = process.platform === 'win32';
export const npm = win ? 'npm.cmd' : 'npm';
export const npx = win ? 'npx.cmd' : 'npx';
export const python = process.env.PYTHON || (win ? 'py' : 'python3');

export function step(title, cmd, args, { cwd = ROOT, env = {} } = {}) {
  console.log(`\n\x1b[1m▸ ${title}\x1b[0m  (${cmd} ${args.join(' ')} — ${cwd.replace(ROOT, '.') || '.'})`);
  // Windows runs through cmd.exe (npm.cmd needs it): a program path with spaces (process.execPath under
  // "C:\Program Files") must be quoted there, or cmd runs "C:\Program" and fails
  const program = win && /\s/.test(cmd) && !/^".*"$/.test(cmd) ? `"${cmd}"` : cmd;
  const r = spawnSync(program, args, { cwd, stdio: 'inherit', env: { ...process.env, ...env }, shell: win });
  if (r.status !== 0) { console.error(`\n✗ ${title} failed (exit ${r.status})`); process.exit(r.status || 1); }
}
