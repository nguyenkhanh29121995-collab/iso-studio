#!/usr/bin/env node
/**
 * Git auto-sync: watches this project and, once the files have been quiet for a while after a change,
 * commits everything (git add -A, so .gitignore decides what is left out) and pushes to origin.
 *
 *   npm run autosync                       start watching (Ctrl+C to stop)
 *   npm run autosync -- --delay 120        seconds of quiet before a commit (default 60)
 *   npm run autosync -- --no-push          commit only
 *   npm run autosync -- --once             commit + push what is there now, then exit
 *
 * Remote: `git remote add origin https://github.com/<you>/<repo>.git`. Until there is an origin, commits stay local.
 * Sign-in: HTTPS with a personal access token, kept by Git Credential Manager (Windows asks once, on the first push;
 * use the token as the password). The token is never written into this project.
 * Log: .git/auto-sync.log. One watcher per repository (.git/auto-sync.lock).
 *
 * Safety: never commits during a merge / rebase / cherry-pick, never while another git command holds the index,
 * and leaves out files that look like secrets (.env, private keys…) even when .gitignore forgets them.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, unlinkSync, watch, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const QUIET_MS = Math.max(5, Number(value('--delay', process.env.AUTOSYNC_DELAY || 60)) || 60) * 1000;
const PUSH = !flag('--no-push') && process.env.AUTOSYNC_PUSH !== '0';
const ONCE = flag('--once');
const RETRY_MS = 5 * 60 * 1000;          // unpushed commits (offline, sign-in needed…) are tried again this often

/* ------------------------------------------------------------------ git */
function git(...a) {
  const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, windowsHide: true });
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}
const GIT_DIR = (() => { const r = git('rev-parse', '--absolute-git-dir'); if (!r.ok) { console.error('Not a git repository:', ROOT); process.exit(1); } return r.out; })();
const LOG = join(GIT_DIR, 'auto-sync.log');
const LOCK = join(GIT_DIR, 'auto-sync.lock');

function log(msg) {
  const line = `[${new Date().toLocaleString('sv-SE')}] ${msg}`;
  console.log(line);
  try { appendFileSync(LOG, line + '\n'); } catch { /* the log must never stop a sync */ }
}

/** a git command of the person's own is running, or a merge/rebase is half done: not now */
function busy() {
  return ['index.lock', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply', 'BISECT_LOG']
    .some((f) => existsSync(join(GIT_DIR, f)));
}

/** paths that must never leave this computer, whatever .gitignore says */
const SECRET = /(^|\/)(\.env(\..+)?|id_(rsa|ed25519|ecdsa|dsa)|[^/]*\.(key|p12|pfx|keystore|jks)|credentials\.json|\.npmrc|\.pypirc)$/i;
const SECRET_OK = /(^|\/)(\.env\.(example|studio)|[^/]*-public\.key)$/i;   // templates, build settings, public keys

/* ------------------------------------------------------------------ one sync */
let syncing = false;
function sync(reason) {
  if (syncing) return;
  if (busy()) { log('git is busy (another command, or a merge/rebase in progress): trying again shortly'); schedule(15_000); return; }
  syncing = true;
  try {
    commitChanges(reason);
    if (PUSH) pushIfAhead();
  } finally { syncing = false; }
}

function commitChanges(reason) {
  if (!git('status', '--porcelain').out) return false;
  const add = git('add', '-A');
  if (!add.ok) { log('git add failed: ' + add.err); return false; }
  // leave anything that looks like a secret out of the commit (it stays on disk, unstaged)
  const staged = git('diff', '--cached', '--name-only', '-z').out.split('\0').filter(Boolean);
  const secrets = staged.filter((f) => SECRET.test(f) && !SECRET_OK.test(f));
  if (secrets.length) {
    git('reset', '-q', '--', ...secrets);
    log('left out (looks like a secret, add it to .gitignore): ' + secrets.join(', '));
  }
  const files = git('diff', '--cached', '--name-status').out.split('\n').filter(Boolean);
  if (!files.length) return false;
  const names = files.map((l) => l.split('\t').pop());
  const head = names.length === 1 ? names[0] : `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}`;
  const message = `auto: ${head}\n\n${reason}. ${files.length} file(s):\n${files.slice(0, 50).join('\n')}${files.length > 50 ? '\n…' : ''}\n`;
  const msgFile = join(GIT_DIR, 'AUTO_SYNC_MSG');
  writeFileSync(msgFile, message);
  const c = git('commit', '-q', '-F', msgFile);
  try { unlinkSync(msgFile); } catch { /* gone already */ }
  if (!c.ok) { log('git commit failed: ' + (c.err || c.out)); return false; }
  log(`committed ${git('rev-parse', '--short', 'HEAD').out}: ${files.length} file(s) — ${head}`);
  return true;
}

let warnedNoRemote = false;
function pushIfAhead() {
  if (!git('remote', 'get-url', 'origin').ok) {
    if (!warnedNoRemote) log('no remote "origin" yet: commits stay on this computer (git remote add origin <url>)');
    warnedNoRemote = true;
    return;
  }
  warnedNoRemote = false;
  const branch = git('symbolic-ref', '--quiet', '--short', 'HEAD');
  if (!branch.ok) { log('detached HEAD: nothing pushed'); return; }
  const upstream = git('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}');
  const ahead = upstream.ok ? Number(git('rev-list', '--count', '@{u}..HEAD').out || 0) : 1;
  if (!ahead) return;
  const p = upstream.ok ? git('push', '--quiet') : git('push', '--quiet', '-u', 'origin', branch.out);
  if (p.ok) log(`pushed ${branch.out} to origin`);
  else log(`push failed (tried again in ${RETRY_MS / 60000} min): ${p.err.split('\n').slice(-2).join(' ')}` +
    (/auth|credential|403|401|terminal prompts/i.test(p.err) ? ' — sign in once: run `git push` yourself and use your access token as the password' : ''));
}

/* ------------------------------------------------------------------ watching */
let timer = null;
function schedule(ms = QUIET_MS) { clearTimeout(timer); timer = setTimeout(() => sync('Saved automatically after changes'), ms); }

const IGNORED = /^(\.git|node_modules|\.studio-data(-e2e)?)(\/|$)|(^|\/)(node_modules|__pycache__|\.pytest_cache|dist|dist-studio|test-results)(\/|$)/;

function alive(pid) { try { process.kill(pid, 0); return true; } catch { return false; } }

if (ONCE) {
  sync('Saved on request');
  process.exit(0);
}

if (existsSync(LOCK)) {
  const pid = Number(readFileSync(LOCK, 'utf8')) || 0;
  if (pid && pid !== process.pid && alive(pid)) { console.error(`Auto-sync already runs for this repository (process ${pid}).`); process.exit(1); }
}
writeFileSync(LOCK, String(process.pid));
const release = () => { try { if (readFileSync(LOCK, 'utf8') === String(process.pid)) unlinkSync(LOCK); } catch { /* gone */ } };
process.on('exit', release);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { log('stopped'); process.exit(0); });

watch(ROOT, { recursive: true }, (_event, file) => {
  if (!file) return schedule();
  const path = String(file).replace(/\\/g, '/');
  if (!IGNORED.test(path)) schedule();
});
setInterval(() => { if (PUSH && !syncing && !busy()) pushIfAhead(); }, RETRY_MS).unref?.();

log(`watching ${ROOT} — commit after ${QUIET_MS / 1000}s without changes${PUSH ? ', then push to origin' : ' (no push)'}`);
schedule(2000);   // what changed while it was not running
