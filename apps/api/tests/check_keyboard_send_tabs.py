#!/usr/bin/env python3
"""V92 keyboard: Ctrl+Enter sends the request (from the URL bar and from elsewhere on the page), and
Alt+1…8 switch between the open request TABS (Alt+9 = last) — the request sections (Params, Auth…) are
on Alt+Shift+1…8."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__')); shutil.copytree(ROOT / 'plugins', p / 'plugins')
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
            page.wait_for_function("!!(window.__AEW && window.AEWAppFixes)", timeout=20000); page.wait_for_timeout(1000)
            js = lambda c, a=None: page.evaluate(c, a)
            sends = []
            page.on('request', lambda r: sends.append(r.url) if ('/api/send' in r.url or '/api/proxy' in r.url) and r.method == 'POST' else None)
            js("u=>{const t=__AEW.T(); t.req.method='GET'; t.req.url=u; __AEW.renderAll();}", base + '/api/ping')
            page.wait_for_timeout(300)
            # Ctrl+Enter from the URL bar, then from the page
            for where in ('url', 'page'):
                sends.clear()
                if where == 'url': page.click('#url')
                else: page.mouse.click(700, 650)
                page.keyboard.press('Control+Enter')
                page.wait_for_timeout(1500)
                assert len(sends) == 1, (where, sends)                     # sent once, not zero / twice
            # Alt+1…9 between request tabs
            for _ in range(3): page.click('#newTab'); page.wait_for_timeout(150)
            ids = js("[...document.querySelectorAll('#tabstrip .rtab[data-tab]')].map(t=>t.dataset.tab)")
            assert len(ids) >= 4, ids
            active = lambda: js("__AEW.state.active")
            page.mouse.click(700, 650)
            page.keyboard.press('Alt+1'); page.wait_for_timeout(200); assert active() == ids[0], (active(), ids)
            page.keyboard.press('Alt+3'); page.wait_for_timeout(200); assert active() == ids[2]
            page.keyboard.press('Alt+9'); page.wait_for_timeout(200); assert active() == ids[-1]
            rt = js("__AEW.T().rt")
            page.keyboard.press('Alt+2'); page.wait_for_timeout(200)
            assert active() == ids[1] and js("__AEW.T().rt") == rt                 # the section did not change
            # Alt+Shift+N: request sections
            page.keyboard.press('Alt+Shift+3'); page.wait_for_timeout(200)
            assert js("__AEW.T().rt") == 'headers' and active() == ids[1], js("__AEW.T().rt")
            assert not errors, errors
            print('keyboard send / tabs: ok')
            br.close()
    finally:
        proc.terminate()
