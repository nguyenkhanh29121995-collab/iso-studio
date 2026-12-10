#!/usr/bin/env python3
"""Engineering 1: Protocol Studio routes through the REAL app server (auth, routing, long-poll).

Starts app.py (SQLite), signs in, connects to a local WebSocket echo server that requires an
Authorization header, sends a message and long-polls /api/proto/events. Also proves the routes are
behind sign-in."""
import base64, hashlib, http.cookiejar, json, pathlib, shutil, socket, socketserver, subprocess, sys, tempfile, threading, time
import urllib.error, urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[1]
GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

class Echo(socketserver.BaseRequestHandler):
    def handle(self):
        req = b''
        while b'\r\n\r\n' not in req: req += self.request.recv(4096)
        h = {l.split(':', 1)[0].lower(): l.split(':', 1)[1].strip() for l in req.decode().split('\r\n')[1:] if ':' in l}
        if h.get('authorization') != 'Bearer ok':
            self.request.sendall(b'HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n'); return
        acc = base64.b64encode(hashlib.sha1((h['sec-websocket-key'] + GUID).encode()).digest()).decode()
        self.request.sendall(('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n' % acc).encode())
        while True:
            head = self.request.recv(2)
            if len(head) < 2: return
            n = head[1] & 0x7F; mask = self.request.recv(4); data = b''
            while len(data) < n: data += self.request.recv(n - len(data))
            data = bytes(c ^ mask[i % 4] for i, c in enumerate(data))
            if head[0] & 0x0F == 0x8: return
            self.request.sendall(bytes([0x81, len(b'echo:' + data)]) + b'echo:' + data)

class TS(socketserver.ThreadingTCPServer): allow_reuse_address = True; daemon_threads = True
ws = TS(('127.0.0.1', 0), Echo); threading.Thread(target=ws.serve_forever, daemon=True).start()
checks = {}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='proto-http-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=30)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = 'http://127.0.0.1:%d' % port
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def req(path, data=None, anon=False):
        o = urllib.request.build_opener() if anon else opener
        try:
            r = o.open(urllib.request.Request(base + path, data=json.dumps(data).encode() if data is not None else None,
                                              headers={'Content-Type': 'application/json'}), timeout=30)
            return r.status, json.loads(r.read().decode() or '{}')
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read().decode() or '{}')
    try:
        for _ in range(100):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        st, _ = req('/api/proto/connect', {'kind': 'websocket', 'url': 'ws://127.0.0.1:%d/' % ws.server_address[1]}, anon=True)
        checks['Routes require sign-in'] = st == 401
        assert req('/api/login', {'username': 'smoke', 'password': 'temporary123'})[1].get('ok')
        st, r = req('/api/proto/connect', {'kind': 'websocket', 'url': 'ws://127.0.0.1:%d/' % ws.server_address[1],
                                           'headers': {'Authorization': 'Bearer ok'}})
        checks['POST /api/proto/connect is routed'] = st == 200 and bool(r.get('id'))
        sid, after, got, state = r.get('id'), 0, [], ''
        for _ in range(20):
            st, d = req('/api/proto/events?id=%s&after=%d&wait=2' % (sid, after))
            got += d.get('events', []); after = d.get('next', after); state = d.get('session', {}).get('state')
            if state == 'open': break
        checks['Connection opened with the Authorization header'] = state == 'open'
        st, _ = req('/api/proto/send', {'id': sid, 'data': 'ping-1'})
        t0 = time.time()
        st, d = req('/api/proto/events?id=%s&after=%d&wait=10' % (sid, after))
        got += d.get('events', [])
        checks['Long-poll returns as soon as the message arrives'] = any(e.get('data') == 'echo:ping-1' for e in got) and time.time() - t0 < 5
        st, d = req('/api/proto/sessions')
        checks['GET /api/proto/sessions lists it'] = any(s['id'] == sid for s in d.get('sessions', []))
        req('/api/proto/close', {'id': sid})
        st, d = req('/api/proto/events?id=%s&after=0&wait=3' % sid)
        checks['Close is reported'] = d.get('session', {}).get('state') == 'closed'
        st, d = req('/api/graphql/introspect', {'url': 'ftp://x'})
        checks['POST /api/graphql/introspect is routed and validates'] = st == 400 and 'http' in d.get('error', '')
    finally:
        proc.terminate()
        try: proc.wait(timeout=5)
        except Exception: proc.kill()
for name, ok in checks.items():
    print(('ok   ' if ok else 'FAIL ') + name)
print(('OK' if all(checks.values()) else 'FAIL') + ': %d/%d protocol HTTP checks' % (sum(checks.values()), len(checks)))
sys.exit(0 if all(checks.values()) else 1)
