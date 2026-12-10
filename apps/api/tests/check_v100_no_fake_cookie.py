#!/usr/bin/env python3
"""V100 — the automatic Cookie header must come from the cookie jar of the called domain.

Before V100 the frontend invented it: the workspace page's own document.cookie, or a permanent fake
`sessionid=<uuid>; client=api-client` kept in localStorage and sent to every API from every tab. With
a Cookie header always present the server never attached the real jar cookies (session / sticky-routing
cookies), so stateful servers kept seeing one fake session.

  1. Source and every shipped bundle: no invented cookie value, the jar fills Cookie instead.
  2. Server: the fake value from an old cached bundle or a stored request is dropped, real cookies kept.
  3. Real browser (optional, Playwright): first send has no Cookie, later sends replay the
     Set-Cookie the server returned, and the old localStorage value is removed.
"""
import http.server, json, pathlib, re, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
checks = {}

# 1. static
src = (ROOT / 'frontend/src/runtime/workspaceRuntime.js').read_text(encoding='utf-8')
bundles = [p for p in (ROOT / 'frontend-dist').rglob('*.js')]
checks['Source: automatic Cookie is not invented'] = (
    "if(h.k==='Cookie') return '';" in src and "client=api-client'" not in src.replace("removeItem('api-client-cookie')", ''))
checks['Bundles: no fake sessionid / document.cookie generator'] = not any(
    'client=api-client' in p.read_text(encoding='utf-8', errors='ignore') for p in bundles)

# 2. server unit
sys.path.insert(0, str(ROOT))
from app import _legacy  # noqa: E402
def strip(h):
    h = dict(h); _legacy._strip_fake_client_cookie(h); return h
checks['Server: fake cookie from an old client is dropped'] = strip(
    {'Cookie': 'sessionid=90096f3e730d4e95bcdfb88373b2f9b6; client=api-client', 'Accept': '*/*'}) == {'Accept': '*/*'}
checks['Server: a cookie the user typed is kept'] = strip({'Cookie': 'JSESSIONID=abc'}) == {'Cookie': 'JSESSIONID=abc'}

# 3. browser
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None
    print('SKIP browser part: playwright is not installed')

if sync_playwright:
    seen = []
    class Echo(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            n = int(self.headers.get('Content-Length') or 0); self.rfile.read(n)
            seen.append(self.headers.get('Cookie'))
            body = json.dumps({'n': len(seen)}).encode()
            self.send_response(200); self.send_header('Content-Type', 'application/json')
            if not self.headers.get('Cookie'): self.send_header('Set-Cookie', 'route=podA; Path=/; HttpOnly')
            self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
        def log_message(self, *a): pass
    echo = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Echo)
    threading.Thread(target=echo.serve_forever, daemon=True).start()
    target = 'http://127.0.0.1:%d/config' % echo.server_address[1]
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v100-cookie-') as tmp:
        p = pathlib.Path(tmp)
        shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
        shutil.copytree(ROOT / 'plugins', p / 'plugins'); shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
        for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
        subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
        with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
        proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        base = 'http://127.0.0.1:%d' % port
        try:
            for _ in range(150):
                try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
                except Exception: time.sleep(.1)
            with sync_playwright() as pw:
                browser = pw.chromium.launch(); pg = browser.new_page(viewport={'width': 1500, 'height': 950})
                pg.goto(base + '/api/ping')
                pg.evaluate("localStorage.setItem('api-client-cookie','sessionid=90096f3e730d4e95bcdfb88373b2f9b6; client=api-client')")
                pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
                pg.goto(base + '/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1500)
                pg.evaluate("u=>{const t=window.__AEW.T();t.req.method='POST';t.req.url=u;t.req.body={mode:'raw',lang:'json',raw:'{}',form:[],urlenc:[]};}", target)
                pg.fill('#url', target)
                for _ in range(3):
                    pg.click('#send'); pg.wait_for_timeout(1500)
                checks['Browser: first send carries no invented Cookie'] = len(seen) >= 1 and not seen[0]
                checks['Browser: later sends replay the Set-Cookie of the server'] = len(seen) >= 3 and seen[1] == seen[2] == 'route=podA'
                checks['Browser: old fake cookie removed from localStorage'] = pg.evaluate("localStorage.getItem('api-client-cookie')") is None
                browser.close()
        finally:
            proc.terminate()
            try: proc.wait(timeout=5)
            except Exception: proc.kill()
            echo.shutdown()

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(('PASS ' if v else 'FAIL ') + k)
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print('V100 cookie jar: %d/%d PASS' % (len(checks), len(checks)))
