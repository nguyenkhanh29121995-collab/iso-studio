#!/usr/bin/env python3
"""V61/V62 commenting XML bodies works like JSON: Ctrl+/ comments exactly the caret line (V62 — V61
widened it to the whole element) or the selected lines, the commented line is grey all the way (a
"//" inside an xmlns URL used to re-colour it white), and <!-- --> parts are removed before sending
(CDATA untouched), so the server gets only the active XML — also in the generated cURL."""
import http.server, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
import xml.etree.ElementTree as ET
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
got = []
class Echo(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        got.append(self.rfile.read(int(self.headers.get('Content-Length') or 0)).decode())
        self.send_response(200); self.send_header('Content-Length', '2'); self.end_headers(); self.wfile.write(b'ok')
def free():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]
BODY = '\n'.join([
    '<env:Envelope xmlns:env="http://e" xmlns:ns3="http://n3">',
    '  <env:Body>',
    '    <ns3:PHHoiTin xmlns:ns2="http://n2">',
    '      <ns3:TTPhanHoi>',
    '        <ns3:TrangThai>1</ns3:TrangThai>',
    '      </ns3:TTPhanHoi>',
    '    </ns3:PHHoiTin>',
    '    <ns3:Keep><![CDATA[ a <!-- kept --> b ]]></ns3:Keep>',
    '    <ns3:Other>2</ns3:Other>',
    '  </env:Body>',
    '</env:Envelope>'])
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-xmlc-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    ep = free(); echo = http.server.ThreadingHTTPServer(('127.0.0.1', ep), Echo); threading.Thread(target=echo.serve_forever, daemon=True).start()
    port = free(); base = 'http://127.0.0.1:%d' % port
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
            page.wait_for_function("!!(window.__AEW && window.AEWShared && AEWShared.cleanBody)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            raw = lambda: js("__AEW.T().req.body.raw")
            js("([u,b])=>{const t=__AEW.T(); t.req.method='POST'; t.req.url=u; t.req.body={mode:'raw',lang:'xml',raw:b,form:[],urlenc:[]}; t.rt='body'; __AEW.renderAll();}", ['http://127.0.0.1:%d/soap' % ep, BODY])
            page.wait_for_selector('#bodyEditor .cl')
            # Ctrl+/ on one line comments THAT line only (the opening tag with its xmlns URL)
            page.locator('#bodyEditor .cl[data-n="3"]').click(); page.keyboard.press('End'); page.keyboard.press('Control+/'); page.wait_for_timeout(400)
            lines = raw().split('\n')
            assert lines[2].strip().startswith('<!--') and lines[2].strip().endswith('-->'), lines[2]
            assert sum(l.strip().startswith('<!--') for l in lines) == 1, lines
            page.locator('#bodyEditor .cl[data-n="9"]').click(); page.wait_for_timeout(300)                # caret elsewhere
            col = js("""(()=>{const row=document.querySelector('#bodyEditor .cl[data-n="3"]'); const c=[...row.querySelectorAll('.j-c')];
                const covered=c.map(e=>e.textContent).join(''); return {covered, text:row.textContent.trim(), first:c[0]&&getComputedStyle(c[0]).fontStyle}})()""")
            assert col['covered'].strip() == col['text'] and col['first'] == 'italic', col             # grey/italic all the way
            page.locator('#bodyEditor .cl[data-n="3"]').click(); page.keyboard.press('End'); page.keyboard.press('Control+/'); page.wait_for_timeout(300)
            assert raw() == BODY, raw()
            # switch the whole PHHoiTin element off: select its lines 3..7
            js("""(()=>{const rows=document.querySelectorAll('#bodyEditor > .cl'); const rg=document.createRange(); rg.setStart(rows[2],1); rg.setEnd(rows[6],1); document.getElementById('bodyEditor').focus(); const s=getSelection(); s.removeAllRanges(); s.addRange(rg);})()""")
            page.keyboard.press('Control+/'); page.wait_for_timeout(300)
            lines = raw().split('\n')
            assert all(l.strip().startswith('<!--') for l in lines[2:7]) and not lines[7].strip().startswith('<!--'), lines
            ET.fromstring(js("AEWShared.cleanBody(__AEW.T().req.body.raw)"))                       # well-formed once comments go
            # send: the server gets the active XML only (CDATA kept)
            page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000)
            sent = got[-1]
            assert 'PHHoiTin' not in sent and '<!--' not in sent.replace('<!-- kept -->', ''), sent
            assert '<![CDATA[ a <!-- kept --> b ]]>' in sent and '<ns3:Other>2</ns3:Other>' in sent, sent
            ET.fromstring(sent)
            # the generated cURL sends the same
            page.click('.right-rail button[data-right-panel="code"]'); page.wait_for_selector('#codeView > div')
            snippet = js("[...document.querySelectorAll('#codeView > div')].map(d=>d.textContent).join('\\n')")
            assert 'PHHoiTin' not in snippet and 'ns3:Other' in snippet, snippet[:400]
            page.click('.right-rail button[data-right-panel="code"]')
            # Ctrl+/ again with the same lines selected → the block comes back exactly
            js("""(()=>{const rows=document.querySelectorAll('#bodyEditor > .cl'); const rg=document.createRange(); rg.setStart(rows[2],1); rg.setEnd(rows[6],1); document.getElementById('bodyEditor').focus(); const s=getSelection(); s.removeAllRanges(); s.addRange(rg);})()""")
            page.keyboard.press('Control+/'); page.wait_for_timeout(300)
            assert raw() == BODY, raw()
            # a leaf line: only that line
            page.locator('#bodyEditor .cl[data-n="9"]').click(); page.keyboard.press('Control+/'); page.wait_for_timeout(300)
            lines = raw().split('\n')
            assert lines[8].strip() == '<!-- <ns3:Other>2</ns3:Other> -->' and sum('<!--' in l for l in lines) == 2, lines   # (+ the one inside CDATA)
            page.keyboard.press('Control+/'); page.wait_for_timeout(300)
            assert raw() == BODY
            # an explicit selection is commented exactly as selected
            js("""(()=>{const rows=document.querySelectorAll('#bodyEditor > .cl'); const rg=document.createRange(); rg.setStart(rows[4],1); rg.setEnd(rows[5],1); document.getElementById('bodyEditor').focus(); const s=getSelection(); s.removeAllRanges(); s.addRange(rg);})()""")
            page.keyboard.press('Control+/'); page.wait_for_timeout(300)
            lines = raw().split('\n')
            assert [l.strip().startswith('<!--') for l in lines[3:7]] == [False, True, True, False], lines[3:7]
            # HTML keeps its comments when sent
            assert js("AEWShared.cleanBody('<html><!-- keep --><p>x</p></html>')") == '<html><!-- keep --><p>x</p></html>'
            assert not errors, errors
            print('xml comments: ok')
            br.close()
    finally:
        proc.terminate(); echo.shutdown()
