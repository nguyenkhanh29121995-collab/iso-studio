#!/usr/bin/env node
/* contracts/studio-messages.json → shell/src/studioMessages.ts: the messages the shell may send to each frame, as
 * TypeScript types. Run by scripts/build.mjs before the shell is built, so the types always follow the contract;
 * `--check` only says whether the committed file is current (npm test). */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './run.mjs';

const contract = JSON.parse(readFileSync(join(ROOT, 'contracts/studio-messages.json'), 'utf8'));
const OUT = join(ROOT, 'shell/src/studioMessages.ts');
const TS = { string: 'string', boolean: 'boolean', number: 'number', object: 'object', array: 'unknown[]' };
const list = (v) => (Array.isArray(v) ? v : [v]);

const lines = [
  '/* Generated from contracts/studio-messages.json by scripts/gen-studio-messages.mjs — do not edit by hand. */',
  '',
  '/** Every message the shell sends to a module frame, by type: its fields and the frames that take it. */',
  'export interface ShellMessages {',
];
for (const [type, m] of Object.entries(contract.messages)) {
  if (!list(m.from).includes('shell')) continue;
  const fields = Object.entries(m.fields).filter(([k]) => k !== 'reqId')
    .map(([k, t]) => { const opt = t.endsWith('?'); const base = TS[opt ? t.slice(0, -1) : t]; if (!base) throw new Error(`${type}.${k}: unknown type ${t}`); return `${k}${opt ? '?' : ''}: ${base}`; });
  if (m.note) lines.push(`  /** ${m.note} */`);
  lines.push(`  '${type}': { to: ${list(m.to).map((x) => `'${x}'`).join(' | ')}; fields: { ${fields.join('; ')}${fields.length ? ' ' : ''}}${m.reply ? `; reply: '${m.reply}'` : ''} };`);
}
lines.push('}', '',
  "export type StudioApp = 'api' | 'draw';",
  '/** the message types a frame takes from the shell */',
  "export type MessageFor<A extends StudioApp> = { [K in keyof ShellMessages]: A extends ShellMessages[K]['to'] ? K : never }[keyof ShellMessages];",
  '/** one message, as sent (reqId is added by ask())*/',
  "export type ShellMessage<K extends keyof ShellMessages> = { type: K } & ShellMessages[K]['fields'];",
  '');
const text = lines.join('\n');

if (process.argv.includes('--check')) {
  let current = '';
  try { current = readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n'); } catch { /* missing */ }
  if (current !== text) { console.error('✗ shell/src/studioMessages.ts is out of date: node scripts/gen-studio-messages.mjs'); process.exit(1); }
  console.log('✓ shell/src/studioMessages.ts follows the contract');
} else {
  writeFileSync(OUT, text);
  console.log(`✓ shell/src/studioMessages.ts: ${Object.keys(contract.messages).length} message types in the contract`);
}
