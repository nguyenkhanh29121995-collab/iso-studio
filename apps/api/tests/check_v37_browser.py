"""Real-browser smoke test for V37 (optional: needs `pip install playwright` + `playwright install chromium`).

Covers what string-matching tests cannot see:
  1. App renders in a clean browser (no cached assets).
  2. Opening a lazy chunk does not mount the app a second time.
  3. Timing tab renders the V36 layout, and a quick tab switch is not overwritten.
  4. AI Debug renders safe Markdown; AI Tests editor applies and marks the tab dirty.
"""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP V37 browser smoke: playwright is not installed'); raise SystemExit(0)

ROOT = pathlib.Path(__file__).resolve().parents[1]
checks = {}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v37-browser-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT/'app', p/'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT/'plugins', p/'plugins')
    shutil.copytree(ROOT/'frontend-dist', p/'frontend-dist')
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
            browser = pw.chromium.launch(); pg = browser.new_page(viewport={'width': 1500, 'height': 950})
            errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
            answers = {'debug': "## Findings\n- Status **200**\n\n```js\npm.expect(1).to.equal(1)\n```\n<img src=x onerror=alert(1)>",
                       'tests': "```javascript\npm.test('status is 200', () => {\n  pm.response.to.have.status(200);\n});\n```"}
            def ai(route):
                kind = 'tests' if 'Generate ONLY' in json.loads(route.request.post_data)['messages'][0]['content'] else 'debug'
                route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'text': answers[kind]}))
            pg.route('**/api/ai/chat', ai)
            pg.goto(base+'/api/ping')
            pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
            pg.add_init_script("window.__ready=0;addEventListener('workspace:react-ready',()=>window.__ready++)")
            pg.goto(base+'/'); pg.wait_for_timeout(2500)
            checks['App renders in a clean browser'] = pg.locator('#url').count() == 1
            if checks['App renders in a clean browser']:
                for name in sorted((ROOT/'frontend-dist/assets').glob('index-BD3M2ndz*.js')):
                    pg.evaluate(f"import('/assets/{name.name}')")
                pg.wait_for_timeout(1500)
                checks['Lazy chunk does not re-mount the app'] = pg.evaluate('window.__ready') == 1
                pg.fill('#url', base+'/api/ping'); pg.click('#send'); pg.wait_for_timeout(1500)
                pg.click('#resTabs [data-st="timing"]'); pg.wait_for_timeout(300)
                checks['Timing uses contained layout'] = pg.evaluate("!!document.querySelector('#resPanel .timing-summary') && !document.querySelector('#resPanel .timing-panel .side-head')")
                race_ok = True
                for _ in range(5):
                    pg.evaluate("""()=>{document.querySelector('#resTabs [data-st="timing"]').click();setTimeout(()=>document.querySelector('#resTabs [data-st="body"]').click(),15)}""")
                    pg.wait_for_timeout(200)
                    race_ok &= not pg.evaluate("!!document.querySelector('#resPanel .timing-summary')")
                checks['Quick tab switch is not overwritten by Timing'] = race_ok
                pg.click('#aewAiDebug'); pg.wait_for_selector('#aewAiDebugOut h3', timeout=5000)
                checks['AI Debug renders Markdown without injecting HTML'] = pg.evaluate("(o=>!!o.querySelector('.ai-code')&&!o.querySelector('img'))(document.querySelector('#aewAiDebugOut'))")
                pg.keyboard.press('Escape'); pg.wait_for_timeout(200); pg.evaluate('window.__AEW.T().dirty=false')
                pg.click('#aewAiTests'); pg.wait_for_selector('#aewGeneratedTests', timeout=5000); pg.click('#aewApplyTests'); pg.wait_for_timeout(300)
                checks['AI Tests append and mark tab dirty'] = pg.evaluate("(t=>!!t.dirty&&(t.req.tests||'').includes('status is 200'))(window.__AEW.T())")
            checks['No uncaught page errors'] = not errors
            if errors: print('Page errors:', errors[:3])
            browser.close()
    finally:
        proc.terminate(); proc.wait(5)

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(('PASS ' if v else 'FAIL ') + k)
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V37 browser smoke: {len(checks)}/{len(checks)} PASS')
