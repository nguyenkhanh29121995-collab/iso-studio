#!/usr/bin/env python3
"""V12 Runner console + run duration (ms stamps; legacy same-second runs no longer show 0ms) (served frontend-dist): a stored run opened from History (after a server restart)
loads instead of hanging on "Loading…", every entry shows overview/network/timing/sent headers/bodies/
tests/script console, results are persisted once, filters + expand/collapse work, scroll survives re-render."""
import json, sqlite3, uuid, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
TESTS = "pm.test('status is 200', () => pm.response.to.have.status(200));\nconsole.log('checked', pm.response.code);"

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-runner-console-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    def start(): return subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    def wait():
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); return
            except Exception: time.sleep(.1)
    proc = start(); wait(); errors = []
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1500, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN)
            run = page.evaluate("""([u,t]) => fetch('/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'LosProductV1',iterations:3,
              requests:[{name:'Ping',method:'GET',url:u+'/api/ping',headers:{'X-Trace':'abc'},bodyMode:'none',tests:t},
                        {name:'Create loan',method:'POST',url:u+'/api/ping',headers:{'Content-Type':'application/json'},bodyMode:'raw',raw:'{"amount":1000}',tests:t},
                        {name:'Dead host',method:'GET',url:'http://127.0.0.1:9/x',headers:{},bodyMode:'none',tests:''}]})}).then(r=>r.json())""", [base, TESTS])
            run_id = run['runId']; time.sleep(2.5)
            proc.terminate(); proc.wait()
            # a pre-V12 run: whole-second stamps in the same second, two requests of 120 + 85 ms
            con = sqlite3.connect(p / 'workspace.db'); uid = con.execute("SELECT id FROM users WHERE username='smoke'").fetchone()[0]
            legacy = uuid.uuid4().hex
            con.execute("INSERT INTO runs (id, collection_name, started_at, finished_at, iterations, delay_ms, total, ok_count, fail_count, config, user_id)"
                        " VALUES (?,?,?,?,1,0,2,2,0,'{}',?)", (legacy, 'Old run', '2026-01-02T10:00:05+07:00', '2026-01-02T10:00:05+07:00', uid))
            for seq, ms_ in ((1, 120), (2, 85)):
                con.execute("INSERT INTO run_items (id, run_id, iteration, seq, name, method, url, status, time_ms, size_bytes, req_headers, req_body, res_headers, res_body, error, created_at, user_id)"
                            " VALUES (?,?,1,?,?,'GET','http://x/y',200,?,0,'{}','','{}','',NULL,'2026-01-02T10:00:05+07:00',?)", (uuid.uuid4().hex, legacy, seq, 'r%d' % seq, ms_, uid))
            con.commit(); con.close()
            proc = start(); wait()          # stored run, not the in-memory one
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function('window.__AEW && window.AEWHistoryPro && window.AEWRunnerConsole', timeout=20000)
            stored = page.evaluate("id => fetch('/api/run/'+id).then(r=>r.json())", run_id)
            meta = stored['meta']
            assert '.' in meta['started_at'] and '.' in meta['finished_at'], meta   # millisecond stamps
            assert isinstance(meta['duration_ms'], int) and meta['duration_ms'] > 0, meta
            old = page.evaluate("id => fetch('/api/run/'+id).then(r=>r.json())", legacy)
            assert old['meta']['duration_ms'] == 205, old['meta']                   # was shown as 0ms
            runs = page.evaluate("fetch('/api/runs').then(r=>r.json())")['runs']
            assert all(isinstance(r.get('duration_ms'), int) for r in runs), runs
            first = stored['items'][1]
            for k in ('statusText', 'sentHeaders', 'timeline', 'network', 'executionId', 'at'):
                assert first.get(k), ('stored run item lost', k)
            assert first['sentHeaders'].get('Host') and first['statusText'] == 'Not Found'
            page.click('[data-left-panel="history"]'); page.wait_for_selector('.hx-root .hist-run', timeout=10000)
            page.click('.hx-root .hist-run')
            page.wait_for_selector('[data-rv-console]', timeout=8000)      # used to hang on "Loading…"
            page.wait_for_function("(()=>{const t=__AEW.state.tabs.find(t=>t.id===__AEW.state.active);return t.rvItems.length===9&&!t.rvItems.some(x=>x.scoring)})()", timeout=10000)
            dur = page.evaluate('''[...document.querySelectorAll('.rv-stats > div')].find(d=>d.textContent.includes('Duration')).querySelector('.rvv').textContent''')
            assert dur != '0ms' and dur == ('%dms' % meta['duration_ms'] if meta['duration_ms'] < 1000 else dur), (dur, meta['duration_ms'])
            page.click('[data-rv-console]'); page.wait_for_selector('.rx-entry')
            assert page.locator('.rx-entry').count() == 9 and page.locator('.rx-iter').count() == 3
            heads = page.eval_on_selector_all('.rx-entry > summary', 'e=>e.slice(0,3).map(x=>x.textContent.replace(/\\s+/g," ").trim())')
            assert '1/1 tests' in heads[0] and '200 OK' in heads[0] and '1 log' in heads[0], heads
            assert '404 Not Found' in heads[1] and '0/1 tests' in heads[1], heads
            assert 'ERR' in heads[2], heads
            page.locator('.rx-entry > summary').nth(1).click()
            page.wait_for_function("document.querySelectorAll('.rx-entry')[1].querySelector('.rx-body').textContent.length>50")
            body = page.locator('.rx-entry').nth(1).locator('.rx-body').text_content()
            for want in ('Remote address', 'Execution ID', 'Timing', 'Waiting (TTFB)', 'Request Headers', 'Host', 'Request Body',
                         '"amount"', 'Response Headers', 'Response Body', 'Tests', 'expected status 200', 'Console', 'checked 404'):
                assert want in body, ('missing in console entry', want)
            page.locator('.rx-entry > summary').nth(2).click(); page.wait_for_timeout(150)
            assert 'Nothing is listening' in page.locator('.rx-entry').nth(2).text_content() or 'Connection refused' in page.locator('.rx-entry').nth(2).text_content()
            # results were persisted: the stored run now carries them, so reopening never re-runs scripts
            page.wait_for_timeout(1200)
            again = page.evaluate("id => fetch('/api/run/'+id).then(r=>r.json())", run_id)
            assert all(isinstance(x.get('scriptResults'), list) for x in again['items'] if x['tests']), 'script results not persisted'
            assert again['items'][0]['scriptLogs'][0]['text'] == 'checked 200'
            # filters
            page.click('[data-rx-level="errors"]'); page.wait_for_timeout(150)
            assert page.locator('.rx-entry').count() == 3
            page.click('[data-rx-level="all"]'); page.fill('.rx-q', 'create'); page.wait_for_timeout(400)
            assert page.locator('.rx-entry').count() == 3
            assert page.evaluate('document.activeElement.classList.contains("rx-q")'), 'search keeps focus across re-render'
            page.fill('.rx-q', ''); page.wait_for_timeout(400)
            page.click('[data-rx-expand]'); page.wait_for_timeout(200)
            assert page.locator('.rx-entry[open]').count() == 9
            page.eval_on_selector('#specialPane', 'e=>e.scrollTop=900'); page.wait_for_timeout(100)
            page.evaluate('__AEW.renderAll()'); page.wait_for_timeout(150)
            assert abs(page.eval_on_selector('#specialPane', 'e=>e.scrollTop') - 900) < 3, 'scroll position lost on re-render'
            assert page.locator('.rx-entry[open]').count() == 9, 'open entries lost on re-render'
            page.click('[data-rx-collapse]'); page.wait_for_timeout(150)
            assert page.locator('.rx-entry[open]').count() == 0
            # Open in tab rebuilds the request
            page.locator('.rx-entry > summary').nth(1).click(); page.wait_for_timeout(150); page.locator('.rx-entry').nth(1).locator('[data-rv-open]').click(); page.wait_for_timeout(300)
            assert 'Create loan' in page.evaluate('__AEW.state.tabs.find(t=>t.id===__AEW.state.active).req.name')
            assert not errors, errors
            print('runner console: ok')
            br.close()
    finally:
        proc.terminate()
