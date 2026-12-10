#!/usr/bin/env python3
"""Run every tests/check_*.py and print one summary line per script.

Use as the CI entry point and after `npm run build`:
    python tools/run_checks.py              # everything
    python tools/run_checks.py v4           # only scripts whose name contains "v4"
    python tools/run_checks.py --fast       # skip the browser (Playwright) scripts
Exit code is non-zero if any script fails, so it can gate a commit or a release.
"""
import re, subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TESTS = sorted((ROOT / 'tests').glob('check_*.py'))
BROWSER = re.compile(r'playwright', re.I)

args = [a for a in sys.argv[1:]]
fast = '--fast' in args
needle = next((a for a in args if not a.startswith('-')), '')

selected = []
for path in TESTS:
    if needle and needle not in path.name:
        continue
    if fast and BROWSER.search(path.read_text(encoding='utf-8')):
        continue
    selected.append(path)

failures, skipped, started = [], [], time.perf_counter()
for path in selected:
    t0 = time.perf_counter()
    proc = subprocess.run([sys.executable, str(path)], cwd=ROOT, capture_output=True, text=True, timeout=600)
    out = (proc.stdout or '').strip().splitlines()
    last = out[-1] if out else (proc.stderr or '').strip().splitlines()[-1:] or ['(no output)']
    last = last if isinstance(last, str) else last[0]
    status = 'ok  ' if proc.returncode == 0 else 'FAIL'
    if proc.returncode == 0 and last.startswith('SKIP'):
        status, _ = 'skip', skipped.append(path.name)
    print(f'{status} {path.name:<42} {time.perf_counter()-t0:6.1f}s  {last[:70]}')
    if proc.returncode != 0:
        failures.append(path.name)
        print('     ' + '\n     '.join((proc.stdout or '').strip().splitlines()[-6:]))
        if proc.stderr.strip():
            print('     ' + proc.stderr.strip().splitlines()[-1])

print(f'\n{len(selected) - len(failures)}/{len(selected)} scripts passed in {time.perf_counter()-started:.0f}s'
      + (f', {len(skipped)} skipped' if skipped else ''))
if failures:
    print('failed: ' + ', '.join(failures))
    raise SystemExit(1)
