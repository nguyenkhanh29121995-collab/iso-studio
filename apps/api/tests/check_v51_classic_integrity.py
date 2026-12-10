#!/usr/bin/env python3
"""V51: Classic UI inline scripts must parse exactly the way the browser splits them.

A browser ends an inline <script> at the first literal "</script>", even inside a
JS string/template. A V44–V50 cache-bust edit appended helper <script> tags to the
first "</body>" in the file, which was inside the export-HTML template literal, and
the whole Classic UI failed with "Unexpected end of input".
"""
import re, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
html = (ROOT / 'postman-clone.html').read_text(encoding='utf-8')
node = shutil.which('node')
# Split like the HTML tokenizer: an inline script's body ends at the first </script.
blocks = [m.group(1) for m in re.finditer(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script', html, re.S | re.I)]
checks = {'classic has inline runtime': any(len(b) > 100000 for b in blocks)}
if node:
    ok = True
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        for i, body in enumerate(blocks):
            f = Path(td) / f'inline{i}.js'; f.write_text(body, encoding='utf-8')
            r = subprocess.run([node, '--check', str(f)], capture_output=True, text=True)
            if r.returncode:
                ok = False; print(f'inline script #{i} ({len(body)} chars):', r.stderr.strip().splitlines()[-1])
    checks['every inline script parses as the browser splits it'] = ok
else:
    print('SKIP node --check (node not found)')
checks['helper tags only at the real document end'] = html.rstrip().endswith('</html>') and html.count('/request-pro-next.js?v=') == 1
for k, v in checks.items():
    print(('PASS' if v else 'FAIL'), k)
failed = [k for k, v in checks.items() if not v]
if failed:
    raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V51 classic integrity: {len(checks)}/{len(checks)} PASS')
