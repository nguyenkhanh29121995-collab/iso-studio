#!/usr/bin/env python3
"""V45: pm header helpers are consistent across every script runner.

pm.response.headers gained get/has/all/toObject/each/count/one. This test checks that
pm.request.headers exposes the same API (plus add), that the classic single-file UI
(/classic, which runs scripts in-page instead of in the worker sandbox) has the same
helper, and that both are exercised in a real post-response script.
"""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'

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
API = ['get', 'has', 'all', 'toObject', 'each', 'count', 'one']

sandbox = (DIST / 'script-sandbox.js').read_text(encoding='utf-8')
checks['Sandbox wraps response headers'] = 'headers:headerListWrap' in sandbox or 'responseWrap' in sandbox
checks['Sandbox gives pm.request.headers the same API'] = all(f'{name}:' in sandbox for name in API) and 'add:(k,v)=>' in sandbox
checks['Sandbox copies are identical'] = _same_script(ROOT / 'frontend/public/script-sandbox.js', DIST / 'script-sandbox.js')
classic = (ROOT / 'postman-clone.html').read_text(encoding='utf-8')
checks['Classic UI has the header helper too'] = classic.count('pmHeadersCompat') >= 3
checks['Classic UI no longer uses the get-only shim'] = 'headers:{get:k=>' not in classic
runtime = (ROOT / 'frontend/src/runtime/workspaceRuntime.js').read_text(encoding='utf-8')
# V102: the runtime keeps no pm of its own any more (one pm: script-sandbox.js, see check_pm_parity)
checks['Runtime keeps no second pm'] = 'pmHeadersCompat' not in runtime and "new Function('pm'" not in runtime

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP browser part: playwright is not installed'); sync_playwright = None

SCRIPT = """
pm.test('response headers API', () => {
  const h = pm.response.headers;
  pm.expect(h.has('content-type')).to.eql(true);
  pm.expect(h.all().length > 0).to.eql(true);
  pm.expect(typeof h.toObject()['content-type']).to.eql('string');
  let seen = 0; h.each(() => seen++);
  pm.expect(seen).to.eql(h.count());
  pm.expect(h.one('content-type').key.toLowerCase()).to.eql('content-type');
  pm.expect(typeof h.get('content-type')).to.eql('string');
});
pm.test('request headers API', () => {
  const h = pm.request.headers;
  pm.expect(typeof h.add).to.eql('function');
  pm.expect(h.count() > 0).to.eql(true);
  pm.expect(h.all().length).to.eql(h.count());
  pm.expect(h.has(h.all()[0].key)).to.eql(true);
  pm.expect(h.get(h.all()[0].key)).to.eql(h.all()[0].value);
  let seen = 0; h.each(() => seen++);
  pm.expect(seen).to.eql(h.count());
  pm.expect(typeof h.toObject()).to.eql('object');
});
"""

if sync_playwright:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v45-headers-') as tmp:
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
                pg.goto(base+'/api/ping')
                pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
                pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1500)
                pg.evaluate("s=>{const t=window.__AEW.T();t.req.tests=s;}", SCRIPT)
                pg.fill('#url', base+'/api/ping'); pg.click('#send'); pg.wait_for_timeout(2500)
                pg.click('#resTabs [data-st="tests"]'); pg.wait_for_timeout(500)
                results = pg.evaluate("document.querySelector('#resPanel').innerText")
                checks['Both APIs pass in a real post-response script'] = (
                    'response headers API' in results and 'request headers API' in results
                    and 'fail' not in results.lower())
                if 'fail' in results.lower(): print(results[:400])
                checks['No uncaught page errors'] = not errors
                if errors: print('Page errors:', errors[:3])
                browser.close()
        finally:
            proc.terminate(); proc.wait(5)

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(('PASS ' if v else 'FAIL ') + k)
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V45 header API: {len(checks)}/{len(checks)} PASS')
