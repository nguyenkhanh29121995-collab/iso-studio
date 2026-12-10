#!/usr/bin/env python3
"""V48 the generated cURL runs as-is in a terminal: it uses --data (not --data-raw), quotes values the
POSIX way (a ' inside '…' is '\\'' — the old '' doubling broke bash/zsh/Git Bash), strips comments from
a JSON body like Send does, and the server receives exactly the request."""
import http.server, json, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
got = []
class Echo(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get('Content-Length') or 0)).decode()
        got.append({'path': self.path, 'body': body, 'headers': dict(self.headers)})
        self.send_response(200); self.send_header('Content-Length', '2'); self.end_headers(); self.wfile.write(b'ok')
def free():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]
def _real_bash():
    # Windows: "bash" is often only the WSL launcher with no Linux installed — it exists but cannot run
    if not shutil.which('bash'): return False
    try: return subprocess.run(['bash', '-c', 'echo ok'], capture_output=True, text=True, timeout=20).stdout.strip() == 'ok'
    except Exception: return False
if not shutil.which('curl') or not _real_bash():
    print('curl snippet: skipped (no curl/bash)'); sys.exit(0)
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-curl-') as tmp:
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
            page.wait_for_function("!!(window.__AEW && window.AEWAppFixes)", timeout=20000); page.wait_for_timeout(800)
            body = '{\n  // "debug": true,\n  "name": "O\'Brien",\n  "note": "say \\"hi\\" $HOME `id`",\n  "ranges": [6, 9, 12]\n}'
            page.evaluate("""([url,body])=>{const t=__AEW.T(); t.req.method='POST'; t.req.url=url; t.req.headers=[{on:true,k:'X-Quote',v:"it's",d:''},{on:true,k:'',v:'',d:''}];
                t.req.body={mode:'raw',lang:'json',raw:body,form:[],urlenc:[]}; __AEW.renderAll();}""", ['http://127.0.0.1:%d/uw/i?q=a%%25b&x=1' % ep, body])
            page.click('.right-rail button[data-right-panel="code"]'); page.wait_for_selector('#codeView > div')
            def snippet():
                return page.evaluate("[...document.querySelectorAll('#codeView > div')].map(d=>d.textContent.replace(/\\u00a0/g,' ')).join('\\n')")
            expected = {'name': "O'Brien", 'note': 'say "hi" $HOME `id`', 'ranges': [6, 9, 12]}
            for mode in ['single', 'double']:
                page.evaluate("m=>{ __AEW.state.ui.codeSettings=Object.assign({},__AEW.state.ui.codeSettings||{},{quote:m}); __AEW.renderAll(); }", mode)
                page.click('.right-rail button[data-right-panel="code"]') if not page.locator('#codeView > div').count() else None
                page.wait_for_timeout(300)
                cmd = snippet()
                assert '--data ' in cmd and '--data-raw' not in cmd, cmd
                assert '"debug"' not in cmd, 'JSON comments must be stripped from the snippet'
                got.clear()
                r = subprocess.run(['bash', '-c', cmd + ' -s -o /dev/null -w "%{http_code}"'], capture_output=True, text=True, timeout=30)
                assert r.returncode == 0 and r.stdout.strip() == '200', (mode, r.returncode, r.stdout, r.stderr, cmd)
                req = got[-1]
                assert req['path'] == '/uw/i?q=a%25b&x=1', req['path']
                assert json.loads(req['body']) == expected, req['body']
                assert req['headers'].get('X-Quote') == "it's", req['headers']
            assert not errors, errors
            print('curl snippet: ok (single and double quotes run in bash)')
            br.close()
    finally:
        proc.terminate(); echo.shutdown()
