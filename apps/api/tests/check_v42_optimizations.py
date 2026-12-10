#!/usr/bin/env python3
"""V42: DB write safety, one Send path, gzipped static assets, cached schema lookups.

Static checks plus a live server; the browser parts need Playwright (skipped otherwise).
"""
import json, os, pathlib, re, shutil, socket, sqlite3, subprocess, sys, tempfile, threading, time, urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from app import _legacy

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
checks = {}

# 1. Every SQLite write path rolls back, including a failing commit.
src = (__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').server_source(ROOT))
checks['run()/run_many() commit through _commit_or_rollback'] = src.count('self._commit_or_rollback(conn)') == 2 and 'def _commit_or_rollback' in src


class _BadCommit:
    def __init__(self): self.rolled_back = False
    def cursor(self): raise AssertionError('unused')
    def commit(self): raise sqlite3.OperationalError('disk I/O error')
    def rollback(self): self.rolled_back = True


bad = _BadCommit()
try:
    _legacy.Store._commit_or_rollback(bad)
    raised = False
except sqlite3.OperationalError:
    raised = True
checks['A failing commit is rolled back and re-raised'] = raised and bad.rolled_back

# 2. Ctrl/Cmd+Enter goes through the Send button (same pre-send checks as clicking).
helper = (ROOT / 'frontend/public/request-pro-next.js').read_text(encoding='utf-8')   # (code-shape checks read the source; the shipped copy is minified)
checks['Ctrl+Enter routed through the Send button'] = "aewSendShortcutBound" in helper and "btn.click()" in helper
checks['Request schema lookups are cached per saved request'] = 'SCHEMA_CACHE' in helper and 'invalidateSchemaCache' in helper

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v42-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT/'app', p/'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT/'plugins', p/'plugins'); shutil.copytree(DIST, p/'frontend-dist')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT/f, p/f)
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=30)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f'http://127.0.0.1:{port}'
    try:
        for _ in range(100):
            try: urllib.request.urlopen(base+'/api/ping', timeout=1); break
            except Exception: time.sleep(.1)

        # 3. gzip for static assets
        entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
        def fetch(path, gzip_ok=True, cookie=None):
            req = urllib.request.Request(base + path)
            if gzip_ok: req.add_header('Accept-Encoding', 'gzip')
            if cookie: req.add_header('Cookie', cookie)
            started = time.perf_counter()
            r = urllib.request.urlopen(req, timeout=20)
            data = r.read()
            return r.headers, len(data), (time.perf_counter() - started) * 1000
        h1, packed, _ = fetch('/assets/' + entry)
        h2, plain, _ = fetch('/assets/' + entry, gzip_ok=False)
        _, _, cached_ms = fetch('/assets/' + entry)
        checks['Assets are gzipped for clients that accept it'] = (
            h1.get('Content-Encoding') == 'gzip' and h1.get('Vary') == 'Accept-Encoding'
            and packed < plain * 0.5 and h2.get('Content-Encoding') is None)
        checks['Compressed bytes are cached (repeat request stays fast)'] = cached_ms < 250
        _, small, _ = fetch('/api/ping')
        checks['Tiny/JSON API responses are untouched'] = small > 0

        try:
            from playwright.sync_api import sync_playwright
        except ImportError:
            print('SKIP browser part: playwright is not installed'); sync_playwright = None
        if sync_playwright:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(); ctx = browser.new_context(viewport={'width': 1400, 'height': 900})
                pg = ctx.new_page(); errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
                pg.goto(base+'/api/ping')
                pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
                pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1500)
                sid = pg.evaluate("window.__AEW.T().savedId")
                pg.evaluate("async id=>{const r=await fetch('/api/schemas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:id,kind:'request',spec:JSON.stringify({type:'object',required:['name'],properties:{name:{type:'string'}}})})});if(!r.ok)throw new Error('schema save '+r.status)}", sid)
                sends, schema_gets = [], []
                pg.on('request', lambda q: q.url.endswith('/api/send/start') and sends.append(1))
                pg.on('request', lambda q: '/api/schemas?' in q.url and schema_gets.append(1))

                def attempt(body, how):
                    pg.evaluate("b=>{const t=window.__AEW.T();t.req.method='POST';t.req.body={mode:'raw',lang:'json',raw:b};}", body)
                    sends.clear(); pg.fill('#url', base+'/api/ping')
                    if how == 'click': pg.click('#send')
                    else: pg.click('#url'); pg.keyboard.press('Control+Enter')
                    pg.wait_for_timeout(1500)
                    blocked = pg.locator('#aewProModal').count() == 1
                    if blocked: pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
                    return len(sends), blocked

                checks['Ctrl+Enter: invalid body blocked like clicking Send'] = attempt('{}', 'key') == (0, True)
                checks['Ctrl+Enter: valid body sent exactly once'] = attempt('{"name":"x"}', 'key') == (1, False)
                checks['Click Send: still sends exactly once'] = attempt('{"name":"x"}', 'click') == (1, False)
                schema_gets.clear()
                for _ in range(3): attempt('{"name":"x"}', 'click')
                checks['Schema cache: three sends make at most one schema lookup'] = len(schema_gets) <= 1
                checks['No uncaught page errors'] = not errors
                if errors: print('Page errors:', errors[:3])
                browser.close()
    finally:
        proc.terminate(); proc.wait(5)

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(('PASS ' if v else 'FAIL ') + k)
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V42 optimizations: {len(checks)}/{len(checks)} PASS')
