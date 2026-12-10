#!/usr/bin/env python3
"""V12 History (Postman-style) API: keyset paging never skips/duplicates rows written in the same
second, day summary counts, server-side search/filters, bulk + per-day delete, legacy hasMore fix."""
import http.cookiejar, json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
ROOT = pathlib.Path(__file__).resolve().parents[1]

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-hist-api-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p,
                   capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p,
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = 'http://127.0.0.1:%d' % port
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    def req(path, data=None, method=None):
        r = urllib.request.Request(base + path, data=json.dumps(data).encode() if data is not None else None,
                                   headers={'Content-Type': 'application/json'}, method=method)
        return json.loads(opener.open(r, timeout=30).read().decode())
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        assert req('/api/login', {'username': 'smoke', 'password': 'temporary123'})['ok']
        target = base + '/api/ping'
        def send(i):
            m = 'POST' if i % 3 == 0 else 'GET'
            return req('/api/send', {'method': m, 'url': target + '?n=%d' % i, 'headers': {}, 'raw': ''})
        with ThreadPoolExecutor(8) as ex: list(ex.map(send, range(137)))
        days = req('/api/history/days')['days']
        assert days and sum(d['total'] for d in days) == 137, days
        # page through everything with a small page size: no gaps, no duplicates
        seen, cursor, pages = [], None, 0
        while True:
            q = '/api/history/timeline?limit=10' + ('&cursor=' + urllib.parse.quote(cursor) if cursor else '')
            page = req(q); pages += 1
            seen += [x['id'] for x in page['items']]
            assert all(x['kind'] == 'send' for x in page['items'])
            if not page['hasMore']: break
            cursor = page['nextCursor']
        assert len(seen) == 137 and len(set(seen)) == 137, (len(seen), len(set(seen)))
        assert pages == 14, pages
        # order is newest first
        allp = req('/api/history/timeline?limit=200')['items']
        ats = [x['at'] for x in allp]; assert ats == sorted(ats, reverse=True)
        # per-day paging matches the day total
        d0 = days[0]['day']
        day_items = req('/api/history/timeline?limit=200&day=' + d0)['items']
        assert len(day_items) == days[0]['total']
        # filters
        posts = req('/api/history/timeline?limit=200&method=POST')['items']
        assert len(posts) == len([i for i in range(137) if i % 3 == 0]) and all(x['method'] == 'POST' for x in posts)
        hit = req('/api/history/timeline?limit=200&q=' + urllib.parse.quote('n=13'))['items']
        assert {x['url'].split('n=')[1] for x in hit} == {'13', '130', '131', '132', '133', '134', '135', '136'}, hit
        assert req('/api/history/timeline?limit=200&q=' + urllib.parse.quote('%'))['items'] == []  # LIKE wildcard escaped
        n_post = len([i for i in range(137) if i % 3 == 0])     # POST /api/ping -> 404 (GET-only route)
        assert sum(d['failed'] for d in days) == n_post
        assert sum(d['total'] for d in req('/api/history/days?status=failed')['days']) == n_post
        assert sum(d['total'] for d in req('/api/history/days?status=2xx')['days']) == 137 - n_post
        assert sum(d['total'] for d in req('/api/history/days?status=4xx')['days']) == n_post
        assert req('/api/history/days?kind=run')['days'] == []
        # bulk delete by id
        r = req('/api/history/bulk-delete', {'ids': seen[:5]})
        assert r['ok'] and r['removed']['requests'] == 5
        assert sum(d['total'] for d in req('/api/history/days')['days']) == 132
        # delete the POST rows of a day (filter-scoped day delete)
        r = req('/api/history/bulk-delete', {'day': d0, 'filter': {'method': 'POST'}})
        left = req('/api/history/timeline?limit=200')['items']
        assert r['ok'] and all(x['method'] == 'GET' for x in left), r
        # legacy endpoint: limit=500 must still report hasMore correctly
        legacy = req('/api/history?limit=500')
        assert legacy['ok'] and legacy['hasMore'] is False and len(legacy['items']) == len(left)
        legacy = req('/api/history?limit=3')
        assert legacy['hasMore'] is True and len(legacy['items']) == 3
        print('history pro api: ok (%d rows, %d pages)' % (len(seen), pages))
    finally:
        proc.terminate()
        try: proc.wait(timeout=5)
        except Exception: proc.kill()
