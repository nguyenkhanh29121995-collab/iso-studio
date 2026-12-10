#!/usr/bin/env python3
"""V60 XML / HTML get syntax colours like JSON (they were plain white): in the request Body editor
(xml / html), while typing and on Enter, and in the response Pretty / Raw view of XML and HTML
responses — tag name, attribute, value, < > / =, comment each in its own colour."""
import http.server, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
XML = b'<?xml version="1.0" encoding="UTF-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><!-- result --><getLoanResponse code="200"><name>Tom &amp; Jerry</name><amount currency="VND">64500000</amount></getLoanResponse></soap:Body></soap:Envelope>'
HTML = b'<!DOCTYPE html><html lang="vi"><head><title>OK</title></head><body class="main"><p id="x">Xin chao</p></body></html>'
class Srv(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        b, ct = (XML, 'application/xml') if self.path == '/xml' else (HTML, 'text/html')
        self.send_response(200); self.send_header('Content-Type', ct + '; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
def free():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]
COLOURS = """(sel)=>{const root=document.querySelector(sel); const pick=c=>{const e=root.querySelector('.'+c); return e?getComputedStyle(e).color:null};
  return {tag:pick('j-k'), attr:pick('j-b'), val:pick('j-s'), punct:pick('j-p'), comment:pick('j-c'), text:getComputedStyle(root).color}}"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-mk-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    sp = free(); srv = http.server.ThreadingHTTPServer(('127.0.0.1', sp), Srv); threading.Thread(target=srv.serve_forever, daemon=True).start()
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
            page.wait_for_function("!!(window.__AEW && window.AEWShared && AEWShared.highlightMarkup)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            def distinct(c, need):
                vals = [c[k] for k in need]
                assert all(vals) and len(set(vals)) >= len(need) - 1, c        # (attribute and value may share a colour in a theme)
                assert c['tag'] != c['text'] and c['val'] != c['text'], c
            # ---- response: XML (Pretty and Raw) and HTML
            for path, kind in (('/xml', 'xml'), ('/html', 'html')):
                js("u=>{const t=__AEW.T(); t.req.method='GET'; t.req.url=u; t.view='pretty'; __AEW.renderAll();}", 'http://127.0.0.1:%d%s' % (sp, path))
                page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000); page.wait_for_timeout(400)
                page.wait_for_selector('#resPanel .code .j-k')
                c = js(COLOURS, '#resPanel .code')
                distinct(c, ['tag', 'attr', 'val', 'punct'])
                if kind == 'xml':
                    assert c['comment'], c
                    assert js("[...document.querySelectorAll('#resPanel .code .j-k')].map(e=>e.textContent).includes('getLoanResponse')")
                    if SHOTS: page.locator('#resPanel').screenshot(path=str(SHOTS / 'markup-response.png'))
                    page.click('#resPanel .viewsel [data-view="raw"]'); page.wait_for_timeout(300)
                    assert js("document.querySelectorAll('#resPanel .code .j-k').length") == 0      # Raw stays exact, uncoloured (as for JSON)
                    page.click('#resPanel .viewsel [data-view="pretty"]'); page.wait_for_timeout(300)
                else:
                    assert js("[...document.querySelectorAll('#resPanel .code .j-b')].map(e=>e.textContent).includes('class')")
            # ---- body editor: xml
            js("""()=>{const t=__AEW.T(); t.req.method='POST'; t.req.body={mode:'raw',lang:'xml',raw:'<root>\\n  <item id="1">a &amp; b</item>\\n</root>',form:[],urlenc:[]}; t.rt='body'; __AEW.renderAll();}""")
            page.wait_for_selector('#bodyEditor .cl .j-k')
            distinct(js(COLOURS, '#bodyEditor'), ['tag', 'attr', 'val', 'punct'])
            # typing and Enter keep the colours (V44 for JSON)
            page.locator('#bodyEditor .cl[data-n="2"]').click(); page.keyboard.press('End'); page.keyboard.press('Enter')
            page.keyboard.type('<note lang="vi">x</note>'); page.wait_for_timeout(300)
            uncoloured = js("[...document.querySelectorAll('#bodyEditor > .cl')].filter(r=>/</.test(r.textContent)&&!r.querySelector('.j-k')).map(r=>r.textContent)")
            assert uncoloured == [], uncoloured
            assert '  <note lang="vi">x</note>' in js("__AEW.T().req.body.raw").split('\n')
            if SHOTS: page.locator('#bodyEditor').screenshot(path=str(SHOTS / 'markup-body.png'))
            # html body too; text / json unchanged
            js("()=>{document.getElementById('bodyEditor').blur(); const t=__AEW.T(); t.req.body.lang='html'; t.req.body.raw='<div class=\"a\">hi</div>'; __AEW.renderAll();}")
            page.wait_for_selector('#bodyEditor .cl .j-k')
            js("()=>{const t=__AEW.T(); t.req.body.lang='text'; t.req.body.raw='<div class=\"a\">hi</div>'; __AEW.renderAll();}"); page.wait_for_timeout(200)
            assert js("document.querySelectorAll('#bodyEditor .j-k').length") == 0
            assert not errors, errors
            print('markup colours: ok')
            br.close()
    finally:
        proc.terminate(); srv.shutdown()
