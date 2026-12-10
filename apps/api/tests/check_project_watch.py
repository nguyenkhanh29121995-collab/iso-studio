#!/usr/bin/env python3
"""V79 a registered service folder is re-scanned when its code changes (the Discovery panel asks
/api/engineering/projects/watch every 10 s): unchanged → no new result; a new endpoint → changed, with the
new route, and its request carries generated contract tests."""
import http.cookiejar, json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-watch-') as tmp:
    p = pathlib.Path(tmp); svc = p / 'svc' / 'src'; svc.mkdir(parents=True)
    (svc / 'OrderController.java').write_text('@RestController @RequestMapping("/api/orders") public class OrderController {\n  @GetMapping("/{id}") public OrderDto get(@PathVariable Long id){ return null; }\n}\n')
    (svc / 'OrderDto.java').write_text('public class OrderDto { private Long id; private String status; }\n')
    srv = p / 'srv'
    shutil.copytree(ROOT / 'app', srv / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', srv / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, srv / f)
    shutil.copytree(ROOT / 'frontend-dist', srv / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=srv, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=srv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        def post(path, body):
            req = urllib.request.Request(base + path, data=json.dumps(body).encode(), headers={'Content-Type': 'application/json'}, method='POST')
            return json.loads(opener.open(req, timeout=60).read())
        post('/api/login', {'username': 'smoke', 'password': 'temporary123'})
        # the folder browser sees the service folder
        listing = post('/api/engineering/fs/browse', {'path': str(p / 'svc')})
        assert [e['name'] for e in listing['entries']] == ['src'], listing
        reg = post('/api/engineering/projects', {'rootPath': str(p / 'svc'), 'name': 'svc', 'collectionName': 'svc', 'watch': True})
        assert reg.get('ok') and reg.get('project'), reg
        first = post('/api/engineering/projects/watch', {})['projects'][0]
        again = post('/api/engineering/projects/watch', {})['projects'][0]
        assert again.get('changed') is False and again.get('result') is None, again                 # nothing changed
        time.sleep(1.1)
        (svc / 'OrderController.java').write_text((svc / 'OrderController.java').read_text().replace('}\n', '  @PostMapping public OrderDto create(@RequestBody OrderDto body){ return body; }\n}\n', 1)[::-1].replace('\n}\n'[::-1], '\n}\n'[::-1], 1)[::-1])
        changed = post('/api/engineering/projects/watch', {})['projects'][0]
        assert changed.get('changed') is True and changed.get('result'), changed
        eps = {(e['method'], e['path']): e for e in changed['result']['endpoints']}
        assert ('POST', '/api/orders') in eps and ('GET', '/api/orders/{id}') in eps, sorted(eps)
        assert '@generated contract-tests' in eps[('GET', '/api/orders/{id}')]['request']['tests']
        print('project watch: ok (%d → %d endpoints)' % (first.get('endpoints', 0), len(eps)))
    finally:
        proc.terminate()
