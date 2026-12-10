#!/usr/bin/env python3
"""V50 the collection page's tab row (Overview … Changelog): no squashed vertical scrollbar, and a
thin horizontal scrollbar (plus mouse-wheel scrolling) when the page is too narrow for all tabs."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
M = "(()=>{const r=document.querySelector('.ct-tabs'); return {sw:r.scrollWidth,cw:r.clientWidth,sh:r.scrollHeight,ch:r.clientHeight,bar:r.offsetHeight-r.clientHeight-1,oy:getComputedStyle(r).overflowY,sl:r.scrollLeft}})()"
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-cttabs-') as tmp:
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
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1600, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWCollectionTab)", timeout=20000); page.wait_for_timeout(800)
            page.evaluate("AEWCollectionTab.open(__AEW.state.collections[0].id,'overview')"); page.wait_for_selector('.ct-tabs')
            wide = page.evaluate(M)
            assert wide['oy'] == 'hidden' and wide['sh'] <= wide['ch'], wide                 # no vertical scrollbar
            assert wide['sw'] <= wide['cw'], wide                       # nothing to scroll, no bar
            # narrow window: the tabs scroll sideways with a visible bar
            # (a narrow collection pane — small window, wide sidebar / right panel)
            page.evaluate("document.querySelector('.ct-root').style.width='440px'"); page.wait_for_timeout(300)
            narrow = page.evaluate(M)
            assert narrow['sw'] > narrow['cw'], narrow
            # a real (thin) scrollbar, not hidden; overlay scrollbars in headless Chrome take no layout space
            assert page.evaluate("getComputedStyle(document.querySelector('.ct-tabs')).scrollbarWidth") == 'thin'
            assert narrow['sh'] <= narrow['ch'], narrow
            box = page.locator('.ct-tabs').bounding_box()
            page.mouse.move(box['x'] + 40, box['y'] + 12); page.mouse.wheel(0, 300); page.wait_for_timeout(200)
            assert page.evaluate(M)['sl'] > 0, 'mouse wheel does not scroll the tab row'
            # choosing a tab that was off-screen brings it into view
            page.evaluate("document.querySelector('.ct-tabs').scrollLeft=0")
            page.evaluate("document.querySelector('.ct-tab[data-ct-tab=\"changelog\"]').click()"); page.wait_for_timeout(300)
            r = page.evaluate("(()=>{const t=document.querySelector('.ct-tab.active').getBoundingClientRect(), row=document.querySelector('.ct-tabs').getBoundingClientRect(); return [t.left>=row.left-1, t.right<=row.right+1]})()")
            assert all(r), r
            assert not errors, errors
            print('collection tabs scroll: ok')
            br.close()
    finally:
        proc.terminate()
