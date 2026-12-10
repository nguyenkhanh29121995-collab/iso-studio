#!/usr/bin/env python3
"""V74 Network timeline: every captured request can be chosen (not only the last one), filtered, and new
requests appear while the panel is open."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-dbg-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 1000})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWDebuggerView)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            def send(path):
                js("u=>{const t=__AEW.T(); t.req.method='GET'; t.req.url=u; __AEW.renderAll();}", base + path)
                page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000); page.wait_for_timeout(200)
            for path in ('/api/ping', '/api/ping?one=1', '/api/does-not-exist'):
                send(path)
            js("window.dispatchEvent(new CustomEvent('engineering:navigate',{detail:{tab:'debug'}}))")
            page.wait_for_selector('.engineering-overlay > section', timeout=20000); page.wait_for_timeout(600)
            if page.locator('.eng-nav-child', has_text='Network timeline').count(): page.locator('.eng-nav-child', has_text='Network timeline').first.click()
            page.wait_for_selector('.eng-dbg-row', timeout=10000)
            rows = lambda: js("[...document.querySelectorAll('.eng-dbg-row')].map(r=>r.textContent)")
            assert len(rows()) == 3 and 'does-not-exist' in rows()[0], rows()                     # newest first
            assert 'does-not-exist' in page.text_content('.eng-dbg-detail .eng-summary')          # the last one is selected
            # choose an older one
            page.locator('.eng-dbg-row', has_text='one=1').click(); page.wait_for_timeout(100)
            assert 'one=1' in page.text_content('.eng-dbg-detail .eng-summary')
            assert js("document.querySelectorAll('.eng-dbg-detail .timeline > div').length") >= 4
            if SHOTS: page.locator('.eng-dbg').screenshot(path=str(SHOTS / 'debugger.png'))
            # filter
            status = js("document.querySelector('.eng-dbg-row em').textContent")          # the newest row's status
            page.fill('.eng-dbg-head input', 'does-not ' + status); page.wait_for_timeout(100)
            assert len(rows()) == 1 and 'does-not-exist' in rows()[0], (status, rows())
            page.fill('.eng-dbg-head input', '')
            # a new request appears while the panel is open (polling only the new ones)
            # (the Engineering Center covers the Send button; a request made meanwhile — runner, monitor, another
            # window — goes through the same server endpoint)
            js("u=>fetch('/api/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({method:'GET',url:u,headers:{},raw:''})})", base + '/api/ping?two=2')
            page.wait_for_function("[...document.querySelectorAll('.eng-dbg-row')].some(r=>r.textContent.includes('two=2'))", timeout=8000)
            assert 'one=1' in page.text_content('.eng-dbg-detail .eng-summary')                    # the choice is kept
            assert not errors, errors
            print('debugger view: ok')
            br.close()
    finally:
        proc.terminate()
