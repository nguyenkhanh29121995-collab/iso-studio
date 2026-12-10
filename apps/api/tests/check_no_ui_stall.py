#!/usr/bin/env python3
"""A slow API must not stall the UI (real app server + real Chromium, which allows 6 HTTP/1.1
connections per origin).

- 8 requests to an API that takes 12 s, sent the way flows / pm.sendRequest now send them (sendJob:
  POST /api/send/start + short polls, code taken from workspaceRuntime.js) -> /api/ping still answers fast.
- Control: the same 8 requests through the old synchronous POST /api/send -> /api/ping is blocked
  (proves the test can see a stall).
- 4 WebSocket sessions followed by ONE shared POST /api/proto/poll -> /api/ping fast.
- Control: one GET /api/proto/events long-poll per session (old way, 6 sessions) -> /api/ping blocked."""
import base64, hashlib, json, pathlib, shutil, socket, socketserver, subprocess, sys, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(__file__).resolve().parents[1]
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP ui stall: playwright is not installed'); raise SystemExit(0)

SLOW = 12
class Slow(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        time.sleep(SLOW); body = b'{"slow":true}'
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
class WS(socketserver.BaseRequestHandler):
    def handle(self):
        req = b''
        while b'\r\n\r\n' not in req: req += self.request.recv(4096)
        h = {l.split(':', 1)[0].lower(): l.split(':', 1)[1].strip() for l in req.decode().split('\r\n')[1:] if ':' in l}
        acc = base64.b64encode(hashlib.sha1((h['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
        self.request.sendall(('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n' % acc).encode())
        time.sleep(60)
class TS(socketserver.ThreadingTCPServer): allow_reuse_address = True; daemon_threads = True
slow = ThreadingHTTPServer(('127.0.0.1', 0), Slow); slow.daemon_threads = True
threading.Thread(target=slow.serve_forever, daemon=True).start()
ws = TS(('127.0.0.1', 0), WS); threading.Thread(target=ws.serve_forever, daemon=True).start()
SLOW_URL = 'http://127.0.0.1:%d/slow' % slow.server_address[1]
WS_URL = 'ws://127.0.0.1:%d/' % ws.server_address[1]

src = (ROOT / 'frontend/src/runtime/workspaceRuntime.js').read_text(encoding='utf-8')
_i = src.index('function sendJob('); SEND_JOB = src[_i:src.index('\nfunction ', _i + 10) + 1]   # V102: up to the next top-level function

PING = """async () => { const t = performance.now(); await fetch('/api/ping', {cache: 'no-store'}); return Math.round(performance.now() - t); }"""
checks, info = {}, {}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='stall-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__')); shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = 'http://127.0.0.1:%d' % port
    try:
        for _ in range(100):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(args=['--no-sandbox'])
            ctx = browser.new_context(); page = ctx.new_page()
            page.route(base + '/stall-test', lambda r: r.fulfill(status=200, content_type='text/html', body='<!doctype html><title>t</title>'))
            page.goto(base + '/stall-test')
            assert page.evaluate("""async () => (await (await fetch('/api/login', {method:'POST', headers:{'Content-Type':'application/json'},
                body: JSON.stringify({username:'smoke', password:'temporary123'})})).json()).ok""")
            page.add_script_tag(content=SEND_JOB + "\nwindow.__sendJob = sendJob;")
            # --- 1. job API: 8 slow requests in flight, UI calls stay fast
            page.evaluate("""url => { window.__jobs = []; for (let i = 0; i < 8; i++)
                window.__jobs.push(window.__sendJob({method:'GET', url, headers:{}, bodyMode:'none', settings:{timeoutSeconds:30}})); }""", SLOW_URL)
            page.wait_for_timeout(1500)
            lat = [page.evaluate(PING) for _ in range(3)]
            info['job API ping ms'] = lat
            checks['8 slow requests via job API: UI calls still answer < 1.5 s'] = max(lat) < 1500
            results = page.evaluate("async () => (await Promise.all(window.__jobs)).map(r => r.status)")
            checks['… and all 8 slow requests still complete with their result'] = results == [200] * 8
            # --- 2. control: old synchronous /api/send
            page.evaluate("""url => { for (let i = 0; i < 8; i++) fetch('/api/send', {method:'POST', headers:{'Content-Type':'application/json'},
                body: JSON.stringify({method:'GET', url, headers:{}, bodyMode:'none', settings:{timeoutSeconds:30}})}); }""", SLOW_URL)
            page.wait_for_timeout(1500)
            blocked = page.evaluate(PING); info['sync /api/send ping ms (control)'] = blocked
            checks['Control: synchronous /api/send DOES stall the UI (test can see stalls)'] = blocked > 4000
            page.wait_for_timeout((SLOW + 2) * 1000)
            # --- 3. protocol sessions: one shared poll
            ids = page.evaluate("""async url => { const ids = []; for (let i = 0; i < 6; i++) { const d = await (await fetch('/api/proto/connect', {method:'POST',
                headers:{'Content-Type':'application/json'}, body: JSON.stringify({kind:'websocket', url})})).json(); ids.push(d.id); } return ids; }""", WS_URL)
            page.wait_for_timeout(800)
            page.evaluate("""ids => { window.__stopPoll = false; const cursors = Object.fromEntries(ids.map(i => [i, 1e9]));
                (async () => { while (!window.__stopPoll) await fetch('/api/proto/poll', {method:'POST', headers:{'Content-Type':'application/json'},
                  body: JSON.stringify({cursors, wait: 10})}); })(); }""", ids)
            page.wait_for_timeout(1000)
            lat = [page.evaluate(PING) for _ in range(3)]; info['shared proto poll ping ms'] = lat
            checks['6 open WebSocket sessions with ONE shared poll: UI calls < 1.5 s'] = max(lat) < 1500
            page.evaluate("() => { window.__stopPoll = true; }")
            page.wait_for_timeout(11000)
            # --- 4. control: one long-poll per session
            page.evaluate("""ids => { for (const id of ids) fetch('/api/proto/events?id=' + id + '&after=1000000000&wait=10'); }""", ids)
            page.wait_for_timeout(800)
            blocked = page.evaluate(PING); info['per-session long-poll ping ms (control)'] = blocked
            checks['Control: one long-poll per session DOES stall the UI'] = blocked > 4000
            browser.close()
    finally:
        proc.terminate()
        try: proc.wait(timeout=5)
        except Exception: proc.kill()
for k, v in info.items(): print('info ', k, v)
for k, v in checks.items(): print(('ok   ' if v else 'FAIL ') + k)
print(('OK' if all(checks.values()) else 'FAIL') + ': %d/%d ui-stall checks' % (sum(checks.values()), len(checks)))
sys.exit(0 if all(checks.values()) else 1)
