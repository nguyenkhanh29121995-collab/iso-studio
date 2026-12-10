#!/usr/bin/env python3
"""V49 the Code laboratory snippet follows request edits while the panel is open (it used to be generated
only when the panel opened or the tab changed): method, URL, params, headers, body, auth."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
SNIP = "[...document.querySelectorAll('#codeView > div')].map(d=>d.textContent.replace(/\\u00a0/g,' ')).join('\\n')"
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-snip-') as tmp:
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
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWAppFixes)", timeout=20000); page.wait_for_timeout(800)
            page.click('.right-rail button[data-right-panel="code"]'); page.wait_for_selector('#codeView > div')
            snip = lambda: page.evaluate(SNIP)
            wait_for = lambda text: page.wait_for_function("t=>(%s).includes(t)" % SNIP, arg=text, timeout=3000)
            # URL typed in the address bar
            page.fill('#url', 'https://api.example.com/v2/orders'); wait_for("'https://api.example.com/v2/orders'")
            # method from the method picker
            page.click('#methodButton'); page.click('#methodMenu .method-option[data-method="PUT"]'); wait_for('--request PUT')
            # a header typed in the Headers table
            page.click('#reqTabs [data-rt="headers"]'); page.wait_for_timeout(200)
            key = page.locator('#reqPanel table.kv tbody tr:last-child input[type=text]').first
            key.click(); page.keyboard.type('X-Trace-Id')
            page.keyboard.press('Tab'); page.keyboard.type('abc-123'); wait_for('X-Trace-Id: abc-123')
            # raw JSON body typed in the body editor
            page.evaluate("()=>{const t=__AEW.T(); t.req.body={mode:'raw',lang:'json',raw:'{}',form:[],urlenc:[]}; t.rt='body'; __AEW.renderAll();}")
            page.wait_for_selector('#bodyEditor .cl'); page.locator('#bodyEditor .cl').first.click(); page.keyboard.press('End')
            page.keyboard.press('ArrowLeft'); page.keyboard.type('"live": true'); wait_for('"live": true')
            # the panel follows the active tab, and stays closed work-free
            before = snip()
            page.click('.right-rail button[data-right-panel="code"]'); page.wait_for_timeout(300)      # close the panel
            page.fill('#url', 'https://api.example.com/v3/closed'); page.wait_for_timeout(500)
            page.click('.right-rail button[data-right-panel="code"]'); wait_for("'https://api.example.com/v3/closed'")
            assert snip() != before
            assert not errors, errors
            print('snippet live: ok')
            br.close()
    finally:
        proc.terminate()
