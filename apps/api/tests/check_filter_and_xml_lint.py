#!/usr/bin/env python3
"""V63 (a) "Filter using JSONPath" over a JSON response, like Postman: funnel button / Ctrl+Shift+F,
matches count, filtered coloured view, bad expression explained while the last good view stays, Copy
result, closes back to the full body, remembered per tab, Find works on the result.
(b) XML bodies get the red error marker JSON bodies have (line number, underline, message)."""
import http.server, json, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
DOC = {"returnCode": "200", "result": {"items": [{"id": i, "name": "Item %d" % i, "price": i * 5} for i in range(1, 7)]}}
class Srv(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        b = json.dumps(DOC).encode(); self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
def free():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-rf-') as tmp:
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
            br = pw.chromium.launch(); ctx = br.new_context(viewport={'width': 1440, 'height': 900}, permissions=['clipboard-read', 'clipboard-write']); page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWResponseFilter && AEWAppFixes.xmlError)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            js("u=>{const t=__AEW.T(); t.req.method='GET'; t.req.url=u; t.view='pretty'; __AEW.renderAll();}", 'http://127.0.0.1:%d/data' % sp)
            page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000)
            page.wait_for_selector('#resPanel .aew-rf-btn')
            # ---------------- (a) JSONPath filter
            page.click('#resPanel .aew-rf-btn'); page.wait_for_selector('#resPanel .aew-rf-bar input')
            page.fill('#resPanel .aew-rf-bar input', '$.result.items[?(@.price > 15)].name'); page.wait_for_timeout(500)
            assert page.text_content('#resPanel .aew-rf-msg') == '3 matches'
            shown = json.loads(js("[...document.querySelectorAll('#resPanel .aew-rf-result .cl .tx')].map(e=>e.textContent).join('\\n')"))
            assert shown == ['Item 4', 'Item 5', 'Item 6'], shown
            assert js("document.querySelectorAll('#resPanel .aew-rf-result .j-s').length") == 3            # coloured
            assert not js("[...document.querySelectorAll('#resPanel > .code')].some(e=>e.offsetParent)")     # the full body is hidden meanwhile
            if SHOTS: page.locator('#resPanel').screenshot(path=str(SHOTS / 'jsonpath-filter.png'))
            # a definite path shows the value itself
            page.fill('#resPanel .aew-rf-bar input', '$.result.items[0]'); page.wait_for_timeout(500)
            assert json.loads(js("[...document.querySelectorAll('#resPanel .aew-rf-result .cl .tx')].map(e=>e.textContent).join('\\n')")) == DOC['result']['items'][0]
            # a broken expression is explained; the last good result stays
            page.fill('#resPanel .aew-rf-bar input', '$.result.items[0'); page.wait_for_timeout(500)
            assert 'Missing ]' in page.text_content('#resPanel .aew-rf-msg') and js("document.querySelector('#resPanel .aew-rf-msg').classList.contains('bad')")
            assert js("document.querySelectorAll('#resPanel .aew-rf-result .cl').length") > 0
            page.fill('#resPanel .aew-rf-bar input', '$..price'); page.wait_for_timeout(500)
            assert page.text_content('#resPanel .aew-rf-msg') == '6 matches'
            # Copy result
            page.click('#resPanel [data-rf-copy]'); page.wait_for_timeout(200)
            assert json.loads(js("navigator.clipboard.readText()")) == [5, 10, 15, 20, 25, 30]
            # Find searches the filtered result
            js("AEWResponseFind.open()"); page.fill('.aew-find input', '25'); page.wait_for_timeout(400)
            assert js("AEWResponseFind.state().count") == 1; page.keyboard.press('Escape')
            # remembered per tab: switch views / re-render → still filtered
            page.click('#resPanel .viewsel [data-view="raw"]'); page.click('#resPanel .viewsel [data-view="pretty"]'); page.wait_for_timeout(400)
            assert page.input_value('#resPanel .aew-rf-bar input') == '$..price' and page.text_content('#resPanel .aew-rf-msg') == '6 matches'
            # close → the whole body is back
            page.click('#resPanel [data-rf-close]'); page.wait_for_timeout(300)
            assert js("!document.querySelector('#resPanel .aew-rf-bar') && !document.querySelector('#resPanel .aew-rf-result')")
            assert js("[...document.querySelectorAll('#resPanel > .code')].some(e=>e.offsetParent)")
            # Ctrl+Shift+F over the response opens it again with the last expression
            page.hover('#resPanel .code'); page.keyboard.press('Control+Shift+F'); page.wait_for_timeout(300)
            assert page.input_value('#resPanel .aew-rf-bar input') == '$..price'
            page.click('#resPanel [data-rf-close]')
            # ---------------- (b) XML lint
            js("""()=>{const t=__AEW.T(); t.req.method='POST'; t.req.body={mode:'raw',lang:'xml',raw:'<env:Envelope xmlns:env="http://e">\\n  <env:Body>\\n    <a>1</b>\\n  </env:Body>\\n</env:Envelope>',form:[],urlenc:[]}; t.rt='body'; __AEW.renderAll();}""")
            page.wait_for_selector('.aew-json-lint', timeout=5000)
            msg = page.text_content('.aew-json-lint')
            assert msg.startswith('✕Line 3') and 'mismatch' in msg.lower(), msg
            assert js("document.querySelector('#bodyEditor .cl[data-n=\"3\"]').classList.contains('aew-json-err-row')")
            assert js("document.querySelector('#bodyEditor .cl[data-n=\"3\"]').title").startswith('XML error')
            if SHOTS: page.locator('#bodyEditor').screenshot(path=str(SHOTS / 'xml-lint.png'))
            # fixing it removes the marker; comments and {{vars}} are fine
            js("""()=>{document.getElementById('bodyEditor').blur(); const t=__AEW.T(); t.req.body.raw='<a>\\n  <!-- <old/> -->\\n  <b>{{value}}</b>\\n</a>'; __AEW.renderAll();}""")
            page.wait_for_function("!document.querySelector('.aew-json-lint')", timeout=5000)
            assert js("AEWAppFixes.xmlError('<a><b></a>')")['line'] == 0
            assert js("AEWAppFixes.xmlError('<a/>')") is None
            assert not errors, errors
            print('filter + xml lint: ok')
            br.close()
    finally:
        proc.terminate(); srv.shutdown()
