#!/usr/bin/env python3
"""V31 Body editor paste replaces the selection (it used to insert before it: pasting "CHS_011" over a
selected "CHS_04" gave "CHS_011CHS_04"; pasting again duplicated it)."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
SEL = """([row,needle,row2,needle2])=>{const find=(r,nd,end)=>{const el=document.querySelector('#bodyEditor .cl[data-n="'+r+'"]'); const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT); let n; while((n=w.nextNode())){ if(n.parentElement.closest('.fold')) continue; const i=n.data.indexOf(nd); if(i>=0) return [n,end?i+nd.length:i]; } };
  const a=find(row,needle,false), b=find(row2||row,needle2||needle,true); const rg=document.createRange(); rg.setStart(a[0],a[1]); rg.setEnd(b[0],b[1]);
  document.getElementById('bodyEditor').focus(); const s=getSelection(); s.removeAllRanges(); s.addRange(rg);}"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-paste-') as tmp:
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
            br = pw.chromium.launch(); ctx = br.new_context(permissions=['clipboard-read', 'clipboard-write']); page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWAppFixes)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            body = lambda: js("__AEW.T().req.body.raw")
            js("""()=>{const t=__AEW.T(); t.req.method='POST'; t.req.body={mode:'raw',lang:'json',raw:'{\\n  "scoreType": "CBSCORE",\\n  "rankScore": "AAA",\\n  "schemeProduct": "CHS_04",\\n  "partnerCode": "MOMO"\\n}',form:[],urlenc:[]}; t.rt='body'; __AEW.renderAll();}""")
            page.wait_for_timeout(300)
            clip = lambda v: js("v=>navigator.clipboard.writeText(v)", v)
            # 1. whole value selected → replaced, twice in a row stays single
            page.locator('#bodyEditor .cl[data-n="4"]').click(); js(SEL, [4, 'CHS_04', None, None]); clip('CHS_011'); page.keyboard.press('Control+v'); page.wait_for_timeout(300)
            assert '"schemeProduct": "CHS_011",' in body(), body()
            js(SEL, [4, 'CHS_011', None, None]); page.keyboard.press('Control+v'); page.wait_for_timeout(300)
            assert '"schemeProduct": "CHS_011",' in body() and 'CHS_011CHS' not in body(), body()
            # 2. part of a value ("4" in "AAA4"? → select "AA" inside "AAA")
            js(SEL, [3, 'AA', None, None]); clip('BB'); page.keyboard.press('Control+v'); page.wait_for_timeout(300)
            assert '"rankScore": "BBA",' in body(), body()
            # 3. selection across lines → replaced by the clipboard, lines merged correctly
            js(SEL, [2, '"CBSCORE"', 3, '"BBA"']); clip('"X", "y": "Z"'); page.keyboard.press('Control+v'); page.wait_for_timeout(300)
            assert body().split('\n')[1] == '  "scoreType": "X", "y": "Z",', body()
            assert body().count('\n') == 4, body()
            # 4. collapsed caret still inserts; Ctrl+Z undoes just the paste (edits >600 ms apart are separate steps)
            page.wait_for_timeout(900)
            before = body()
            js(SEL, [4, 'MOMO', None, None]); js("(()=>{const s=getSelection(); s.collapseToStart();})()")
            clip('PAY'); page.keyboard.press('Control+v'); page.wait_for_timeout(300)
            assert '"partnerCode": "PAYMOMO"' in body(), body()
            page.keyboard.press('Control+z'); page.wait_for_timeout(300)
            assert body() == before, (body(), before)
            # 5. Ctrl+A + paste replaces everything (unchanged behaviour)
            page.locator('#bodyEditor .cl[data-n="2"]').click(); page.keyboard.press('Control+a'); clip('{"only": true}'); page.keyboard.press('Control+v'); page.wait_for_timeout(300)
            assert body() == '{\n  "only": true\n}', body()
            assert not errors, errors
            print('body paste: ok')
            br.close()
    finally:
        proc.terminate()
