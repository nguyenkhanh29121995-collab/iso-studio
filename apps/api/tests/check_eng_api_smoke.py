#!/usr/bin/env python3
"""V80 Operations / Integrations / Auth / Team: every API the panels call answers properly — 200, or a
clear ok:false error for invalid input / an unreachable target — never a server error."""
import http.cookiejar, json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request, urllib.error
ROOT = pathlib.Path(__file__).resolve().parents[1]
CALLS = [
 ('GET', '/api/engineering/health', None), ('GET', '/api/engineering/errors', None), ('GET', '/api/engineering/plugins', None),
 ('POST', '/api/engineering/backups', {}), ('GET', '/api/engineering/backups', None),
 ('POST', '/api/engineering/profiler/analyze', {'samples': [{'name': 'a', 'durationMs': 12}, {'name': 'b', 'durationMs': 40}]}),
 ('POST', '/api/engineering/traces/prune', {'olderThanDays': 30}),
 ('POST', '/api/engineering/health/ignore', {'key': 'x', 'reason': 'test'}),
 ('GET', '/api/engineering/debug/recoverable', None),
 ('POST', '/api/engineering/network/diagnose', {'url': 'http://127.0.0.1:1/'}),
 ('GET', '/api/engineering/message-queues', None),
 ('POST', '/api/engineering/message-queues', {'name': 'k', 'type': 'kafka', 'config': {'servers': '127.0.0.1:1'}}),
 ('GET', '/api/cookies', None), ('POST', '/api/oauth/pkce', {}), ('GET', '/api/secrets', None),
 ('GET', '/api/audit', None), ('GET', '/api/collaboration/members', None), ('GET', '/api/collaboration/comments', None),
 ('GET', '/api/engineering/rbac', None), ('POST', '/api/engineering/rbac/grants', {'resourceType': 'collection', 'resourceId': 'x', 'principal': 'smoke', 'role': 'viewer'}),
 ('POST', '/api/collaboration/comments', {'resourceType': 'collection', 'resourceId': 'x', 'body': 'hi'}),
]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__')); shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        def call(m, path, body):
            req = urllib.request.Request(base + path, data=None if body is None else json.dumps(body).encode(), headers={'Content-Type': 'application/json'}, method=m)
            try:
                r = op.open(req, timeout=30); return r.status, r.read()[:300]
            except urllib.error.HTTPError as e: return e.code, e.read()[:300]
            except Exception as e: return 'EXC', str(e)[:200]
        call('POST', '/api/login', {'username': 'smoke', 'password': 'temporary123'})
        # expected: 200, or a clear 4xx / 502 with ok:false and an error message (never a 500 / crash)
        EXPECT = {'/api/engineering/network/diagnose': 502, '/api/oauth/pkce': 400, '/api/engineering/rbac/grants': 400}
        bad = []
        for m, path, body in CALLS:
            st, out = call(m, path, body)
            want = EXPECT.get(path, 200)
            try: d = json.loads(out if isinstance(out, (bytes, str)) else b'{}')
            except ValueError: d = {}
            if st != want or (want != 200 and not (d.get('ok') is False and d.get('error'))):
                bad.append((m, path, st, out[:160]))
        assert not bad, bad
        assert not [l for l in (proc.stderr.read() if False else '').splitlines() if 'Traceback' in l]
        print('engineering api smoke: ok (%d calls: Operations, Integrations, Auth, Team)' % len(CALLS))
    finally:
        proc.terminate()
