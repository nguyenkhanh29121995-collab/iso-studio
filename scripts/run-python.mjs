#!/usr/bin/env node
/* Runs a Python script with the platform's launcher (py on Windows, python3 elsewhere): npm run seed:demo -- --password … */
import { spawnSync } from 'node:child_process';
import { python } from './run.mjs';
const r = spawnSync(python, process.argv.slice(2), { stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(r.status ?? 1);
