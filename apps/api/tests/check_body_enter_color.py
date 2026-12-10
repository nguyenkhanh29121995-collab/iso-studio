#!/usr/bin/env python3
"""V44 Body editor keeps JSON colours on the rows it rebuilds by hand: Enter (at the end of a line,
in the middle of a line, between braces) and Backspace that joins two lines used to leave those
rows as plain white text until the editor lost focus."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
UNCOLOURED = """(()=>[...document.querySelectorAll('#bodyEditor > .cl')].filter(r=>r.textContent.trim()&&!r.querySelector('span:not(.fold)')).map(r=>r.dataset.n+':'+r.textContent))()"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-enter-') as tmp:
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
            js = lambda c, a=None: page.evaluate(c, a)
            js("""()=>{const t=__AEW.T(); t.req.method='POST'; t.req.body={mode:'raw',lang:'json',raw:'{\\n  "requestId": "REQ-004",\\n  "body": {\\n    "appCode": "DG05B4E",\\n    "type": "DRAFT"\\n  }\\n}',form:[],urlenc:[]}; t.rt='body'; __AEW.renderAll();}""")
            page.wait_for_timeout(300)
            raw = lambda: js("__AEW.T().req.body.raw")
            # 1. Enter at the end of a line (the case in the screenshot)
            page.locator('#bodyEditor .cl[data-n="4"]').click(); page.keyboard.press('End'); page.keyboard.press('Enter'); page.wait_for_timeout(150)
            assert js(UNCOLOURED) == [], js(UNCOLOURED)
            page.keyboard.type('"x": 1,'); page.wait_for_timeout(150)
            assert raw().split('\n')[4] == '    "x": 1,' and js(UNCOLOURED) == [], (raw(), js(UNCOLOURED))
            # 2. Enter in the middle of a line splits it; both halves stay coloured
            js("""(()=>{const r=document.querySelector('#bodyEditor .cl[data-n="2"]'); const w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT); let n,acc=0; while((n=w.nextNode())){ if(n.parentElement.closest('.fold')) continue; const i=n.data.indexOf('"REQ'); if(i>=0){ const rg=document.createRange(); rg.setStart(n,i); rg.collapse(true); document.getElementById('bodyEditor').focus(); const s=getSelection(); s.removeAllRanges(); s.addRange(rg); return;} } })()""")
            page.keyboard.press('Enter'); page.wait_for_timeout(150)
            lines = raw().split('\n')
            assert lines[1] == '  "requestId": ' and lines[2].strip() == '"REQ-004",', lines
            assert js(UNCOLOURED) == [], js(UNCOLOURED)
            # 3. Backspace at the start of a line joins it back, coloured
            page.keyboard.press('Home'); page.keyboard.press('Backspace'); page.wait_for_timeout(150)
            assert js(UNCOLOURED) == [], js(UNCOLOURED)
            # 4. Enter between braces opens a block
            js("document.getElementById('bodyEditor').blur()"); page.wait_for_timeout(200)
            js("""()=>{const t=__AEW.T(); t.req.body.raw='{\\n  "a": {}\\n}'; __AEW.renderAll();}"""); page.wait_for_timeout(300)
            js("""(()=>{const r=document.querySelector('#bodyEditor .cl[data-n="2"]'); const w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT); let n; while((n=w.nextNode())){ if(n.parentElement.closest('.fold')) continue; const i=n.data.indexOf('}'); if(i>=0){ const rg=document.createRange(); rg.setStart(n,i); rg.collapse(true); document.getElementById('bodyEditor').focus(); const s=getSelection(); s.removeAllRanges(); s.addRange(rg); return;} } })()""")
            page.keyboard.press('Enter'); page.wait_for_timeout(150)
            page.keyboard.type('"b": 2'); page.wait_for_timeout(150)
            assert raw() == '{\n  "a": {\n    "b": 2\n  }\n}', repr(raw())
            assert js(UNCOLOURED) == [], js(UNCOLOURED)
            assert not errors, errors
            print('body enter colour: ok')
            br.close()
    finally:
        proc.terminate()
