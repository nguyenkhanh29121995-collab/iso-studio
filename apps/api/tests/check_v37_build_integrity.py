"""V37 build integrity: catches the classes of bugs found in V35/V36.

- Every asset referenced by index.html / the module graph exists.
- Exactly one copy of the entry bundle is reachable (no double React mount).
- Every JS asset parses as an ES module (a hand-patched chunk once broke the app).
- frontend/public helpers match frontend-dist so `npm run build` cannot regress.
- Response helper keeps the V37 behavioural guards.
"""
import sys, re, shutil, subprocess, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
ASSETS = DIST / 'assets'

def _same_script(pub, dst):
    """identical, or the build's minified copy of exactly this source (aew-build.json keys the source)"""
    import hashlib, json as _j
    if not (pub.is_file() and dst.is_file()): return False
    if pub.read_bytes() == dst.read_bytes(): return True
    m = dst.parent / 'aew-build.json'
    if not m.is_file(): return False
    files = (_j.loads(m.read_text(encoding='utf-8')).get('publicFiles') or {})
    return dst.stat().st_size > 0 and files.get(pub.name) == hashlib.sha256(pub.read_bytes()).hexdigest()[:10]

checks = {}

index = (DIST / 'index.html').read_text(encoding='utf-8')
entries = re.findall(r'<script type="module"[^>]*src="/assets/([^"]+\.js)"', index)
checks['Single module entry in index.html'] = len(entries) == 1
entry = entries[0] if entries else ''

# Walk the static + dynamic module graph from the entry.
ref_re = re.compile(r'(?:from\s*"|import\(\s*"|"assets/)\.?/?([A-Za-z0-9_.-]+\.(?:js|css))"')
seen, missing, stack = set(), [], [entry]
while stack:
    name = stack.pop()
    if name in seen:
        continue
    seen.add(name)
    path = ASSETS / name
    if not path.is_file():
        missing.append(name)
        continue
    if name.endswith('.js'):
        stack.extend(ref_re.findall(path.read_text(encoding='utf-8')))
checks['All module-graph assets exist'] = not missing
index_like = [n for n in seen if n.startswith('index-') and n.endswith('.js') and (ASSETS / n).stat().st_size > 100_000]
checks['Entry bundle reachable under one URL only'] = index_like == [entry]
checks['Chunks import the live entry, not a stale copy'] = all(
    'index-B1sbqm3G' not in (ASSETS / n).read_text(encoding='utf-8') for n in seen if n.endswith('.js'))
for link in re.findall(r'href="/assets/([^"]+)"', index):
    checks.setdefault('index.html preload/css links exist', True)
    checks['index.html preload/css links exist'] &= (ASSETS / link).is_file()

node = shutil.which('node')
if node:
    bad = []
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        for js in sorted(ASSETS.glob('*.js')):
            probe = Path(tmp) / (js.stem + '.mjs')
            shutil.copy2(js, probe)
            if subprocess.run([node, '--check', str(probe)], capture_output=True).returncode:
                bad.append(js.name)
        for js in sorted(DIST.glob('*.js')):
            if subprocess.run([node, '--check', str(js)], capture_output=True).returncode:
                bad.append(js.name)
    checks['Every JS asset parses (node --check)'] = not bad
    if bad:
        print('Syntax errors in:', ', '.join(bad))
else:
    print('SKIP syntax check: node not found')

for f in ['request-pro-next.js', 'script-sandbox.js', 'desktop-api-proxy.js', 'desktop-loading.html',
          'request-pro.js', 'docs-ai-enhancement.js', 'workspace-settings-enhancement.js', 'ui-fixes.js']:
    pub, dst = ROOT / 'frontend/public' / f, DIST / f
    checks[f'public/{f} == dist/{f}'] = _same_script(pub, dst)
src_index = (ROOT / 'frontend/index.html').read_text(encoding='utf-8')
# Every classic script in dist/index.html must appear with the same URL in the source index.html.
# Classic helper scripts must be identical in both index.html files (the module entry
# differs by design: /assets/index-*.js in the build, /src/main.tsx in the source).
# V95: cache keys are content hashes added by the build, so compare URLs without ?v=.
sys.path.insert(0, str(ROOT / 'tests'))
from _assets import strip_v, helper_scripts
dist_scripts = [strip_v(u) for u in helper_scripts(index)]
checks['Source index.html loads the same helper scripts'] = bool(dist_scripts) and dist_scripts == [
    strip_v(u) for u in helper_scripts(src_index)]

helper = (ROOT / 'frontend/public/request-pro-next.js').read_text(encoding='utf-8')   # (code-shape checks read the source; the shipped copy is minified)
timing = helper[helper.find('function renderTimingFallback'):helper.find('function bindTiming')]
checks['Timing render guarded by active tab'] = "live.st!=='timing'" in timing
checks['Append to Tests marks the originating tab dirty'] = 'const ta=dockEditor(),owner=ctx()' in helper and 'live.dirty=true' in helper
checks['Generated editor: no wrap, highlight layer not scrollable'] = 'wrap="off"' in helper and 'z-index:1;overflow:hidden' in helper

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items():
    print(('PASS ' if v else 'FAIL ') + k)
if missing:
    print('Missing assets:', missing)
if failed:
    raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V37 build integrity: {len(checks)}/{len(checks)} PASS')
