#!/usr/bin/env python3
"""V33 double-clicking UI chrome (collections, tabs, sub-tabs, buttons, menu items) no longer highlights
text; double-click in editors and content (URL, body, response, docs) still selects words."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-dbl-') as tmp:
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
            page.wait_for_function("!!(window.__AEW && window.AEWAppFixes && window.AEWCollectionTab)", timeout=20000); page.wait_for_timeout(1000)
            js = lambda c, a=None: page.evaluate(c, a)
            sel = lambda: js("getSelection().toString()")
            clear = lambda: js("getSelection().removeAllRanges(); document.activeElement && document.activeElement.blur && document.activeElement.blur()")
            chrome = {
                'request sub-tab': '#reqTabs [data-rt="headers"]',
                'tab strip tab': '#tabstrip .rtab .tname',
                'Send button': '#send',
                'response sub-tab': '#resTabs .subtab >> nth=1',
                'sidebar request': '#sideBody [data-open] .name >> nth=0',
            }
            for name, css in chrome.items():
                clear(); page.dblclick(css); page.wait_for_timeout(150)
                assert sel() == '', (name, sel())
            # collection row: double click opens the page, no highlight
            cid = js("__AEW.state.collections[0].id")
            clear(); page.dblclick('#sideBody [data-col="%s"]:not([data-open]):not([data-folder]) .name' % cid); page.wait_for_selector('.ct-root')
            assert sel() == '', ('collection', sel())
            # collection page chrome
            for css in ['.ct-tab[data-ct-tab="runs"]', '.ct-title', '.ct-tab[data-ct-tab="overview"]']:
                clear(); page.dblclick(css); page.wait_for_timeout(200)
                if js("!!document.querySelector('.ct-rename')"): page.keyboard.press('Escape')
                assert sel() == '', (css, sel())
            # right-click menu item
            clear(); page.click('#sideBody [data-col="%s"]:not([data-open]):not([data-folder]) .name' % cid, button='right')
            page.wait_for_selector('.menu [data-ct-menu-open]')
            js("(()=>{const b=document.querySelector('.menu [data-ct-menu-sec=\"overview\"]'); const r=b.getBoundingClientRect(); window.__mx=[r.left+10,r.top+8];})()")
            x, y = js("window.__mx")
            page.mouse.dblclick(x, y); page.wait_for_timeout(200)
            assert sel() == '', ('menu', sel())
            # content still selectable by double-click
            page.evaluate("document.querySelectorAll('#sideBody [data-open]')[0].click()"); page.wait_for_timeout(300)
            page.dblclick('#url'); page.wait_for_timeout(100)
            assert js("(()=>{const u=document.getElementById('url'); return u.selectionStart!==u.selectionEnd || getSelection().toString().length>0})()"), 'URL word selection'
            js("document.getElementById('url').blur()")
            js("cid=>AEWCollectionTab.open(cid,'docs')", cid); page.wait_for_selector('.doc-h1')
            clear(); page.dblclick('.doc-h1', position={'x': 24, 'y': 14}); page.wait_for_timeout(100)
            assert sel().strip() != '', 'docs text should stay selectable'
            assert not errors, errors
            print('dblclick select: ok')
            br.close()
    finally:
        proc.terminate()
