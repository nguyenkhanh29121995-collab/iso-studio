/**
 * Iso Studio without PostgreSQL (`npm start` with no DATABASE_URL): this engine runs on the in-memory store, and
 * it keeps the studio's accounts — so the accounts themselves (users and their sign-in identities) are kept in a
 * file and loaded again at start. Diagrams are not: they are kept in the browser and, with PostgreSQL, here.
 * The file holds password hashes and two-factor secrets: it is written with owner-only permissions.
 */
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { MemoryStore } from './memory.js';

export function keepAccountsInFile(store: MemoryStore, file: string, everyMs = 2000) {
  if (existsSync(file)) {
    try {
      const saved = JSON.parse(readFileSync(file, 'utf8')) as { users?: [string, never][]; identities?: [string, string][] };
      for (const [id, u] of saved.users ?? []) store.users.set(id, u);
      for (const [k, v] of saved.identities ?? []) store.identities.set(k, v);
      console.log(`[server] ${store.users.size} account(s) loaded from ${file}`);
    } catch (e) { console.error(`[server] could not read the accounts file ${file}: ${(e as Error).message} — not overwriting it`); return () => {}; }
  }
  let last = '';
  const save = () => {
    const text = JSON.stringify({ users: [...store.users], identities: [...store.identities] });
    if (text === last) return;
    const tmp = file + '.tmp';
    writeFileSync(tmp, text, { mode: 0o600 });
    try { chmodSync(tmp, 0o600); } catch { /* Windows */ }
    renameSync(tmp, file);
    last = text;
  };
  last = existsSync(file) ? JSON.stringify({ users: [...store.users], identities: [...store.identities] }) : '';
  const timer = setInterval(() => { try { save(); } catch (e) { console.error('[server] accounts file:', (e as Error).message); } }, everyMs);
  timer.unref();
  const final = () => { try { save(); } catch { /* exiting */ } };
  process.on('exit', final);
  return final;
}
