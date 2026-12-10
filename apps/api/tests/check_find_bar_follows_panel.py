#!/usr/bin/env python3
"""V97 the response Find bar follows the response panel: dragging the request/response splitter up or down
(no scroll, no window resize) moves the bar with the panel instead of leaving it floating over the request."""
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
            page.wait_for_function("!!(window.__AEW && window.AEWResponseFind)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            js("u=>{const t=__AEW.T(); t.req.method='GET'; t.req.url=u; __AEW.renderAll();}", base + '/api/me')
            page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000); page.wait_for_timeout(400)
            js("AEWResponseFind.open()"); page.fill('.aew-find input', 'user'); page.wait_for_timeout(300)
            gap = lambda: js("""()=>{ const b=document.querySelector('.aew-find').getBoundingClientRect(), p=document.getElementById('resPanel').getBoundingClientRect(); return Math.round(b.top-p.top); }""")
            g0 = gap()
            for dy in (-220, 160):                              # drag the splitter up, then down
                s = js("(()=>{const r=document.querySelector('#splitter').getBoundingClientRect();return [r.left+300,r.top+r.height/2]})()")
                page.mouse.move(*s); page.mouse.down()
                for k in range(1, 9): page.mouse.move(s[0], s[1] + dy * k / 8)
                page.mouse.up(); page.wait_for_timeout(250)
                moved = js("(()=>Math.round(document.getElementById('resPanel').getBoundingClientRect().top))()")
                assert abs(gap() - g0) <= 2, ('find bar left behind', dy, g0, gap(), moved)
            assert not errors, errors
            print('find bar follows panel: ok (offset %d px kept)' % g0)
            br.close()
    finally:
        proc.terminate()
