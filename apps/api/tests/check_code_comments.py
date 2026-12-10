#!/usr/bin/env python3
"""V29 Ctrl+/ in code editors toggles comments (it used to open the shortcut list); outside editors it still
shows the shortcuts. Commented JSON bodies are sent without the comments (like Postman)."""
import http.server, json, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
class Echo(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get('Content-Length') or 0)).decode()
        body = json.dumps({'received': raw}).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
def free_port():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-comments-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    eport = free_port(); echo = http.server.ThreadingHTTPServer(('127.0.0.1', eport), Echo); threading.Thread(target=echo.serve_forever, daemon=True).start()
    port = free_port(); base = 'http://127.0.0.1:%d' % port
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
            page.wait_for_function('window.__AEW && window.AEWAppFixes', timeout=20000); page.wait_for_timeout(1000)
            js = lambda c, a=None: page.evaluate(c, a)
            # ---- request Scripts › Pre-request: select two lines, Ctrl+/ comments, again uncomments
            page.click('#reqTabs [data-rt="scripts"]'); page.wait_for_selector('#preScript')
            page.fill('#preScript', "const a = 1;\n  pm.environment.set('x', a);\n")
            js("(()=>{const t=document.getElementById('preScript'); t.focus(); t.setSelectionRange(0, t.value.length-1);})()")
            page.keyboard.press('Control+/')
            assert page.locator('.aew-help').count() == 0, 'shortcut list opened instead of commenting'
            assert page.input_value('#preScript') == "// const a = 1;\n//   pm.environment.set('x', a);\n", repr(page.input_value('#preScript'))
            assert js("__AEW.T().req.preRequest").startswith('// const a')                    # the request picked it up
            page.keyboard.press('Control+/')
            assert page.input_value('#preScript') == "const a = 1;\n  pm.environment.set('x', a);\n", repr(page.input_value('#preScript'))
            # caret only: toggles just the current line, keeps indentation
            js("(()=>{const t=document.getElementById('preScript'); const i=t.value.indexOf('pm.'); t.focus(); t.setSelectionRange(i,i);})()")
            page.keyboard.press('Control+/')
            assert page.input_value('#preScript') == "const a = 1;\n  // pm.environment.set('x', a);\n", repr(page.input_value('#preScript'))
            page.keyboard.press('Control+z')                                                      # undo works
            assert page.input_value('#preScript') == "const a = 1;\n  pm.environment.set('x', a);\n", repr(page.input_value('#preScript'))
            # ---- outside an editor Ctrl+/ still shows the shortcuts
            js("document.activeElement.blur()")
            page.keyboard.press('Control+/'); page.wait_for_selector('.aew-help')
            page.keyboard.press('Escape'); assert page.locator('.aew-help').count() == 0
            # ---- commented JSON body is sent without the comments
            js("""E=>{const t=__AEW.T(); t.req.method='POST'; t.req.url=E+'/echo'; t.req.preRequest='';
                 t.req.body={mode:'raw',lang:'json',raw:'{\\n  "a": 1,\\n  // "debug": true,\\n  "b": "http://x//y" /* keep url */\\n}',form:[],urlenc:[]}; __AEW.renderAll();}""", 'http://127.0.0.1:%d' % eport)
            page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=10000)
            got = json.loads(json.loads(js("__AEW.T().res.text"))['received'])
            assert got == {'a': 1, 'b': 'http://x//y'}, got
            # ---- the body editor itself comments with // too
            page.click('#reqTabs [data-rt="body"]'); page.wait_for_timeout(200)
            page.locator('#bodyEditor .cl[data-n="2"]').click()
            page.keyboard.press('Control+/'); page.wait_for_timeout(150)
            assert page.locator('.aew-help').count() == 0
            raw = js("__AEW.T().req.body.raw")
            assert raw.split('\n')[1] == '  // "a": 1,', repr(raw)
            assert page.locator('#bodyEditor .cl[data-n="2"] .j-k').count() == 1 or 'a' in page.text_content('#bodyEditor .cl[data-n="2"]')
            page.keyboard.press('Control+/'); page.wait_for_timeout(150)
            assert js("__AEW.T().req.body.raw").split('\n')[1] == '  "a": 1,', js("__AEW.T().req.body.raw")
            # ---- collection Scripts and the Markdown docs editor
            cid = js("__AEW.state.collections[0].id")
            js("cid=>AEWCollectionTab.open(cid,'scripts')", cid); page.wait_for_selector('[data-pm-script]')
            page.fill('[data-pm-script]', 'console.log(1);'); page.keyboard.press('Control+a'); page.keyboard.press('Control+/')
            assert page.input_value('[data-pm-script]') == '// console.log(1);'
            js("cid=>AEWCollectionTab.open(cid,'overview')", cid); page.wait_for_selector('.kpis')
            page.click('[data-ct-doc-edit="collection"]'); page.wait_for_selector('.md-ed [data-md-input]')
            page.fill('.md-ed [data-md-input]', 'Draft note'); page.keyboard.press('Control+/')
            assert page.input_value('.md-ed [data-md-input]') == '<!-- Draft note -->'
            assert not errors, errors
            print('code comments: ok')
            br.close()
    finally:
        proc.terminate(); echo.shutdown()
