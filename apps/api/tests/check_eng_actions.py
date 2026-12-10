#!/usr/bin/env python3
"""V72 every Engineering Center action shows that it is running (busy button, further clicks ignored)
and its error right under the button — not only in the shared bar at the top, or nowhere."""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-ea-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    errors, calls = [], []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            mode = {'fail': False}
            def assertions(route):
                calls.append(1)
                if mode['fail']: route.fulfill(status=422, content_type='application/json', body=json.dumps({'ok': False, 'error': 'Assertion 2: "path" is required'}))
                else: route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'code': 'pm.test("ok", () => {});'}))
            page.route('**/api/testing/assertions', assertions)
            # a slow endpoint (the delay sits under the page's fetch, like a slow server)
            page.add_init_script("(()=>{const f=window.fetch; window.fetch=function(u,o){ const p=f.apply(this,arguments); return String(u).includes('/api/testing/assertions')?p.then(r=>new Promise(res=>setTimeout(()=>res(r),700))):p; };})()")
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWEngActions)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            js("window.dispatchEvent(new CustomEvent('engineering:navigate',{detail:{tab:'tests'}}))")
            page.wait_for_selector('.engineering-overlay > section', timeout=20000); page.wait_for_timeout(600)
            if page.locator('.eng-nav-child', has_text='Visual tests').count(): page.locator('.eng-nav-child', has_text='Visual tests').first.click()
            page.locator('.engineering-overlay button', has_text='Generate test code').first.wait_for(timeout=20000)
            btn = page.locator('.engineering-overlay button', has_text='Generate test code').first
            # busy while running; a second click is ignored
            btn.click(); page.wait_for_timeout(150)
            assert js("document.querySelector('.engineering-overlay button.eng-busy')?.textContent.includes('Generate test code')"), 'not busy'
            js("[...document.querySelectorAll('.engineering-overlay button')].find(b=>b.textContent.includes('Generate test code')).click()")
            page.wait_for_timeout(900)
            assert len(calls) == 1, calls                                          # no double submit
            assert not js("document.querySelector('.engineering-overlay .eng-busy')")
            assert not js("document.querySelector('.eng-action-error')")
            # a failure is shown under the button, cleared by the next click
            mode['fail'] = True
            btn.click(); page.wait_for_selector('.eng-action-error', timeout=5000)
            text = page.text_content('.eng-action-error')
            assert 'Assertion 2: "path" is required' in text, text
            page.wait_for_timeout(300)
            assert 'path' not in (js("(document.querySelector('.engineering-error')||{}).textContent") or ''), 'repeated in the top bar'
            if SHOTS: page.locator('.engineering-overlay').screenshot(path=str(SHOTS / 'eng-action-error.png'))
            mode['fail'] = False
            btn.click(); page.wait_for_timeout(100)
            assert not js("document.querySelector('.eng-action-error')")
            page.wait_for_timeout(900)
            assert not js("document.querySelector('.eng-action-error')") and len(calls) == 3
            # navigation buttons are never marked busy
            page.locator('.engineering-overlay .eng-nav-child').first.click(); page.wait_for_timeout(200)
            assert not js("document.querySelector('.engineering-overlay .eng-nav-child.eng-busy')")
            assert not errors, errors
            print('eng actions: ok')
            br.close()
    finally:
        proc.terminate()
