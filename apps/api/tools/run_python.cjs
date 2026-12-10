const { spawnSync } = require('node:child_process');

const scriptArgs = process.argv.slice(2);
if (!scriptArgs.length) {
  console.error('Usage: node run_python.cjs <script.py> [...args]');
  process.exit(2);
}

const path = require('node:path');
const fs = require('node:fs');
// V115: the private test environment made by tools/build_and_report.py (PEP 668 systems) comes first — it is the
// Python that has Playwright and Pillow, so `npm run build:verify` runs the tests there too.
const venv = path.join(__dirname, '..', '.venv-tests', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const candidates = (fs.existsSync(venv) ? [{ command: venv, prefix: [] }] : []).concat(process.platform === 'win32'
  ? [
      { command: 'py', prefix: ['-3'] },
      { command: 'python3', prefix: [] },
      { command: 'python', prefix: [] },
    ]
  : [
      { command: 'python3', prefix: [] },
      { command: 'python', prefix: [] },
    ]);

for (const candidate of candidates) {
  const version = spawnSync(candidate.command, [...candidate.prefix, '--version'], {
    encoding: 'utf8',
  });
  if (version.error?.code === 'ENOENT' || version.status !== 0) continue;

  const result = spawnSync(
    candidate.command,
    [...candidate.prefix, ...scriptArgs],
    { stdio: 'inherit' },
  );
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  process.exit(result.status ?? 1);
}

console.error(
  'Python 3 was not found. Install Python 3 and ensure py, python3, or python is available in PATH.',
);
process.exit(1);
