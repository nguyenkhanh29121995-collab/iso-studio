#!/usr/bin/env node

// Tauri runs beforeBuildCommand from the workspace root. A freshly extracted
// release intentionally has no node_modules, so install the locked development
// dependencies before asking npm to execute tsc and Vite.
const { existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { spawnSync } = require('node:child_process');

const root = resolve(__dirname, '..');
const frontend = resolve(root, 'frontend');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(args, label) {
  const result = spawnSync(npm, args, {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
  });
  if (result.error) {
    console.error(`${label} could not start: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!existsSync(resolve(frontend, 'package.json'))) {
  console.error(`Frontend package not found: ${resolve(frontend, 'package.json')}`);
  process.exit(1);
}

if (!existsSync(resolve(frontend, 'node_modules', 'typescript', 'bin', 'tsc'))) {
  console.log('Frontend dependencies are missing; installing locked devDependencies…');
  run(['--prefix', frontend, 'ci', '--include=dev'], 'npm ci');
}

run(['--prefix', frontend, 'run', 'build'], 'frontend build');
