#!/usr/bin/env python3
"""V95: one build pipeline, one source of truth.

Static (always): cache keys come from the build, not hand edits; the server serves whatever the build
emitted; `npm run extract` cannot overwrite the runtime; parsers live in tested modules; no synchronous
XHR in the runtime.
Freshness (the drift check): frontend-dist must have been built from the current frontend/public.
A stale dist is reported as FAIL with the exact files — rebuild with `cd frontend && npm run build`."""
import json, os, pathlib, re, shutil, subprocess, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
from _assets import content_key, helper_scripts, strip_v

checks = {}
src_index = (ROOT / 'frontend/index.html').read_text(encoding='utf-8')
checks['Source index.html carries no hand-written ?v= keys'] = '?v=' not in src_index
checks['vite.config.ts uses the aewPublicAssets plugin'] = 'aewPublicAssets()' in (ROOT / 'frontend/vite.config.ts').read_text(encoding='utf-8')

node = shutil.which('node')
if node:
    probe = ("import('./build/aewPublicAssets.mjs').then(m=>{const fs=require('fs'),p=require('path');const miss=[];"
             "const out=m.versionPublicRefs(fs.readFileSync('index.html','utf8'),p.resolve('public'),f=>miss.push(f));"
             "console.log(JSON.stringify({out,miss}))})")
    res = subprocess.run([node, '-e', probe], cwd=ROOT / 'frontend', capture_output=True, text=True)
    data = json.loads(res.stdout or '{}') if res.returncode == 0 else {}
    keyed = re.findall(r'src="/([\w.-]+\.js)\?v=([0-9a-f]{10})"', data.get('out', ''))
    checks['Plugin keys every helper script by content hash'] = bool(keyed) and all(
        content_key(ROOT / 'frontend/public' / f) == v for f, v in keyed) and len(keyed) == len(helper_scripts(src_index))
    checks['Plugin reports no missing public files'] = data.get('miss') == []

legacy = (__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').server_source(ROOT))
checks['Server serves build output generically (no hand-kept allow-list gate)'] = (
    'def is_frontend_root_asset' in legacy and 'if is_frontend_root_asset(route):' in legacy
    and 'or is_frontend_root_asset(route))' in legacy)
checks['Server warns about a stale frontend-dist at startup'] = 'def frontend_dist_problems' in legacy and 'stale = frontend_dist_problems()' in legacy
checks['`npm run extract` cannot silently overwrite workspaceRuntime.js'] = '--i-know-this-reverts-runtime-only-fixes' in (ROOT / 'tools/extract_react_workspace.py').read_text(encoding='utf-8')

runtime = (ROOT / 'frontend/src/runtime/workspaceRuntime.js').read_text(encoding='utf-8')
checks['Runtime imports the tested parser modules'] = "from './lib/httpCommand.js'" in runtime and "from './lib/pmRequest.js'" in runtime
checks['No duplicate parser copies left in the runtime'] = 'function tokenizeCurl' not in runtime and 'function pmRequestSpec' not in runtime
code_only = re.sub(r'/\*[\s\S]*?\*/', '', runtime)
checks['No synchronous XHR (async:false) in the runtime'] = 'async:false' not in code_only.replace(' ', '')

# ---- freshness --------------------------------------------------------------
import hashlib
ns = {'os': os, 'json': json, 'hashlib': hashlib, 'HERE': str(ROOT)}
# V101 put frontend_source_hash() (used by frontend_dist_problems) right above it: take both
i, j = legacy.index('def frontend_source_hash'), legacy.index('def route_is_public')
exec(legacy[i:j], ns)
problems = ns['frontend_dist_problems'](str(ROOT))
checks['frontend-dist was built from the current frontend/public'] = not problems
dist_index = (ROOT / 'frontend-dist/index.html').read_text(encoding='utf-8') if (ROOT / 'frontend-dist/index.html').is_file() else ''
if not problems and dist_index:
    keyed = re.findall(r'src="/([\w.-]+\.js)\?v=([0-9a-f]+)"', dist_index)
    checks['dist index.html keys match file contents'] = bool(keyed) and all(
        content_key(ROOT / 'frontend/public' / f) == v or content_key(ROOT / 'frontend-dist' / f) == v for f, v in keyed)
    checks['dist index.html loads the same helpers as the source'] = [strip_v(u) for u in helper_scripts(dist_index)] == helper_scripts(src_index)

for name, ok in checks.items():
    print(('ok   ' if ok else 'FAIL ') + name)
for p in problems[:8]:
    print('       - ' + p)
if problems:
    print('       → cd frontend && npm ci && npm run build')
print(('OK' if all(checks.values()) else 'FAIL') + f': {sum(checks.values())}/{len(checks)} build-pipeline checks')
sys.exit(0 if all(checks.values()) else 1)
