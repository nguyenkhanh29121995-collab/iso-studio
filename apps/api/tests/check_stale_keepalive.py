#!/usr/bin/env python3
"""V89 a server that silently closes idle keep-alive connections (common behind load balancers / nginx
keepalive_timeout) no longer makes the next request fail with "Remote end closed connection without
response": the stale pooled connection is retried once on a fresh one."""
import http.cookiejar, json, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[1]
hits = []
def serve(sock):
    while True:
        try: c, _ = sock.accept()
        except OSError: return
        def handle(c=c):
            # answers the first request, keeps the connection open, and drops the NEXT request on it without
            # answering — what an idle-timed-out keep-alive connection behind a proxy / VPN looks like
            try:
                data = c.recv(65536)
                if not data: return
                hits.append(1)
                body = b'{"ok":true}'
                c.sendall(b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: keep-alive\r\nContent-Length: %d\r\n\r\n" % len(body) + body)
                c.recv(65536)                          # the reused connection's next request…
            finally:
                c.close()                              # …is never answered
        threading.Thread(target=handle, daemon=True).start()
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__')); shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    up = socket.socket(); up.bind(('127.0.0.1', 0)); up.listen(16); threading.Thread(target=serve, args=(up,), daemon=True).start()
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        post = lambda path, body: json.loads(op.open(urllib.request.Request(base + path, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'}), timeout=30).read())
        post('/api/login', {'username': 'smoke', 'password': 'temporary123'})
        url = 'http://127.0.0.1:%d/x' % up.getsockname()[1]
        results = []
        for i in range(4):
            r = post('/api/send', {'method': 'GET', 'url': url, 'headers': {}, 'raw': ''})
            results.append((r.get('status'), r.get('error')))
            time.sleep(0.5)                             # longer than the upstream's idle timeout
        assert all(st == 200 and not err for st, err in results), results
        print('stale keep-alive: ok', results)
    finally:
        proc.terminate(); up.close()
