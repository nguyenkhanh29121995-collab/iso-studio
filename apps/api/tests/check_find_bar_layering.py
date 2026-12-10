#!/usr/bin/env python3
"""V78 the response Find bar sits over the response, but UNDER the app's menus and popovers: with the Find
bar open, the theme menu (and the other header menus) must cover it, not the other way round."""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-fl-') as tmp:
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
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1100, 'height': 760})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWResponseFind)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            js("u=>{const t=__AEW.T(); t.req.method='GET'; t.req.url=u; __AEW.renderAll();}", base + '/api/ping')
            page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000)
            js("AEWResponseFind.open()"); page.fill('.aew-find input', 'ok'); page.wait_for_timeout(200)
            page.click('#themeBtn'); page.wait_for_selector('#themeMenu:not([hidden])')
            # put the Find bar right under the menu (as in the report: response at the top right, long theme list)
            js("(()=>{const b=document.getElementById('themeMenu').getBoundingClientRect(), f=document.querySelector('.aew-find'); f.style.top=(b.top+b.height/2-15)+'px'; f.style.left=(b.left-60)+'px';})()")
            # every point where the two overlap shows the menu, not the Find bar
            res = js("""(()=>{const a=document.querySelector('.aew-find').getBoundingClientRect(), b=document.getElementById('themeMenu').getBoundingClientRect();
                const x1=Math.max(a.left,b.left), x2=Math.min(a.right,b.right), y1=Math.max(a.top,b.top), y2=Math.min(a.bottom,b.bottom);
                if(x2<=x1||y2<=y1) return 'no overlap';
                const pts=[[x1+2,y1+2],[(x1+x2)/2,(y1+y2)/2],[x2-2,y2-2]];
                return pts.map(([x,y])=>{const e=document.elementFromPoint(x,y); return !!(e&&e.closest('#themeMenu'));});})()""")
            assert res != 'no overlap' and all(res), res
            # the Find bar is still above the response body itself
            above = js("""(()=>{const r=document.querySelector('.aew-find').getBoundingClientRect(); document.getElementById('themeMenu').hidden=true;
                const e=document.elementFromPoint(r.left+20, r.top+r.height/2); return !!(e&&e.closest('.aew-find'));})()""")
            assert above, 'the Find bar went under the response'
            assert not errors, errors
            print('find bar layering: ok', res)
            br.close()
    finally:
        proc.terminate()
