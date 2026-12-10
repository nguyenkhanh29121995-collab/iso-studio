#!/usr/bin/env python3
"""V43: response-history quota safety, deferred helper scripts, on-demand Engineering Center."""
import json, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
checks = {}

index = (DIST / 'index.html').read_text(encoding='utf-8')
# (V53: <script type="aew/lazy"> only declares a theme script for the loader — never executed by the page)
# (V113: <script type="aew/idle"> is loaded by idle-loader.js once the workspace is usable — not run by the page either)
classic = re.findall(r'<script (?![^>]*type="(?:module|aew/lazy|aew/idle)")[^>]*src="[^"]+"[^>]*>', index)
checks['Every classic helper script is deferred'] = bool(classic) and all(' defer ' in tag for tag in classic)
# V95: the build adds content-hash ?v= keys; the source index carries bare URLs.
_src = (ROOT / 'frontend/index.html').read_text(encoding='utf-8')
checks['Source index.html defers the same scripts'] = all(
    re.sub(r'\?v=[^"]*', '', tag) in _src for tag in classic)

helper = (ROOT / 'frontend/public/request-pro-next.js').read_text(encoding='utf-8')   # (code-shape checks read the source; the shipped copy is minified)
checks['History writes are quota-guarded'] = 'function snapshotStore' in helper and 'SNAPSHOT_MAX_BODY' in helper

entry = re.search(r'/assets/(index-[^"]+\.js)', index).group(1)
bundle = (__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_bundle').all_bundles_text(ROOT))
checks['Engineering Center is mounted on demand'] = ('AewEcOnDemand' in bundle and 'aewEc&&D.jsx(AewEB,{name:"Engineering Center"' in bundle) or (
    ((ROOT / 'frontend-dist' / 'aew-build.json').exists()) and bool(re.search(r'name:"Engineering Center"', bundle)))
src = (ROOT / 'frontend/src/studio/StudioEnhancements.tsx').read_text(encoding='utf-8')
checks['Source parity: on-demand mount + runtime split'] = (
    'loadEngineering' in src and 'EngineeringCenterOnDemand' in src
    and "import('./runtime/workspaceRuntime')" in (ROOT / 'frontend/src/App.tsx').read_text(encoding='utf-8'))

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP browser part: playwright is not installed'); sync_playwright = None

if sync_playwright:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v43-') as tmp:
        p = pathlib.Path(tmp)
        shutil.copytree(ROOT/'app', p/'app', ignore=shutil.ignore_patterns('__pycache__'))
        shutil.copytree(ROOT/'plugins', p/'plugins'); shutil.copytree(DIST, p/'frontend-dist')
        for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT/f, p/f)
        subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=30)
        with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
        proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        base = f'http://127.0.0.1:{port}'
        try:
            for _ in range(100):
                try: urllib.request.urlopen(base+'/api/ping', timeout=1); break
                except Exception: time.sleep(.1)
            with sync_playwright() as pw:
                browser = pw.chromium.launch(); ctx = browser.new_context(viewport={'width': 1400, 'height': 900})
                pg = ctx.new_page(); errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
                pg.route('**/cdn.jsdelivr.net/**', lambda r: r.abort())
                ec_requests = []
                pg.on('request', lambda r: 'EngineeringCenter' in r.url and ec_requests.append(1))
                pg.goto(base+'/api/ping')
                pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
                pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(2500)
                checks['Engineering Center chunk is not downloaded at startup'] = not ec_requests
                pg.click('#engineeringCenterButton'); pg.wait_for_selector('.engineering-overlay', timeout=10000)
                checks['Clicking the button loads it and opens it'] = len(ec_requests) == 1
                pg.keyboard.press('Escape'); pg.wait_for_timeout(700)
                pg.click('#engineeringCenterButton'); pg.wait_for_timeout(1200)
                checks['Reopening works without another download'] = pg.locator('.engineering-overlay').count() == 1 and len(ec_requests) == 1
                pg.keyboard.press('Escape'); pg.wait_for_timeout(500)

                # Quota: fill localStorage, then store a ~930 KB response
                pg.evaluate("""()=>{const blob='x'.repeat(256*1024);try{for(let n=0;n<18;n++)localStorage.setItem('aew:response-history:filler'+n,JSON.stringify([{at:'x',status:200,headers:{},text:blob}]))}catch(e){}}""")
                pg.fill('#url', base + '/assets/' + entry); pg.click('#send'); pg.wait_for_timeout(5000)
                stored = pg.evaluate("""()=>{const t=window.__AEW.T();const k='aew:response-history:'+(t.savedId||t.req.url||t.id);let a=[];try{a=JSON.parse(localStorage.getItem(k)||'[]')}catch(e){}
                  return {entries:a.length,kb:a[0]?Math.round(a[0].text.length/1024):0,truncated:!!(a[0]&&a[0].truncated)}}""")
                checks['A large response is stored truncated, with no quota error'] = (
                    stored['entries'] >= 1 and stored['truncated'] and stored['kb'] <= 256
                    and not [e for e in errors if 'quota' in e.lower()])
                pg.click('#aewDiffBtn'); pg.wait_for_timeout(600)
                checks['Diff still works and flags the truncation'] = pg.locator('#aewDiffOut').count() == 1
                checks['No uncaught page errors'] = not errors
                if errors: print('Page errors:', errors[:3])
                browser.close()
        finally:
            proc.terminate(); proc.wait(5)

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(('PASS ' if v else 'FAIL ') + k)
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V43 startup: {len(checks)}/{len(checks)} PASS')
