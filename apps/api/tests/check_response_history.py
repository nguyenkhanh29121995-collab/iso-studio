#!/usr/bin/env python3
"""V12 Response › History (Postman-style): sends are tagged with their request, the dropdown lists that
request's earlier responses newest first (date + status), pages while scrolling, shows a past response
in the normal viewer, "Current" restores, a new send replaces the past view, other requests stay separate."""
import json, pathlib, shutil, socket, sqlite3, subprocess, sys, tempfile, time, urllib.request, uuid
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-res-history-') as tmp:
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
    proc = start(); wait(); proc.terminate(); proc.wait()      # run migrations once
    # 45 pre-V12 rows (untagged) for the ping URL, spread over days -> matched by method + URL
    con = sqlite3.connect(p / 'workspace.db'); uid = con.execute("SELECT id FROM users WHERE username='smoke'").fetchone()[0]
    now = datetime.now(timezone(timedelta(hours=7))).replace(microsecond=0)
    for i in range(45):
        con.execute("INSERT INTO history (id, method, url, status, time_ms, req_headers, req_body, res_headers, res_body, user_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                    (uuid.uuid4().hex, 'GET', base + '/api/ping', 500 if i == 3 else 200, 7, '{}', '', '{"x-old":"1"}', '{"old":%d}' % i, uid,
                     (now - timedelta(days=2, hours=i)).isoformat()))
    con.execute("INSERT INTO history (id, method, url, status, time_ms, req_headers, req_body, res_headers, res_body, user_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (uuid.uuid4().hex, 'GET', base + '/api/other', 200, 7, '{}', '', '{}', '{"not":"mine"}', uid, now.isoformat()))
    con.commit(); con.close()
    proc = start(); wait(); errors = []
    try:
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1400, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function('window.__AEW && window.AEWResponseHistory && document.getElementById("rhBtn")', timeout=20000)
            assert page.locator('#rhBtn').is_visible()
            # sits on the right of the response header: after the status/time/size, before the save (⇩) button
            assert page.evaluate("document.getElementById('rhWrap').nextElementSibling.id") == 'resMenu'
            geo = page.evaluate('''(()=>{const r=id=>document.getElementById(id).getBoundingClientRect();
                return {btn:r('rhBtn'),stat:r('resStat'),save:r('resMenu'),pro:document.querySelector('.response-pro-actions').getBoundingClientRect()}})()''')
            assert geo['btn']['left'] >= geo['stat']['right'] - 1 and geo['btn']['left'] >= geo['pro']['right'] - 1, geo   # visually right of status + Diff/AI
            assert geo['btn']['right'] <= geo['save']['left'] + 1, geo                                                  # just before ⇩
            # new request tab -> ping, send twice
            page.click('#newTab'); page.wait_for_timeout(300)
            page.fill('#url', base + '/api/ping'); page.keyboard.press('Tab')
            for _ in range(2):
                page.click('#send'); page.wait_for_function('(()=>{const t=__AEW.state.tabs.find(t=>t.id===__AEW.state.active);return t.res&&!t.loading})()', timeout=10000)
                page.wait_for_timeout(1100)
            key = page.evaluate('AEWResponseHistory.keyFor(__AEW.state.tabs.find(t=>t.id===__AEW.state.active))')
            tagged = page.evaluate("k => fetch('/api/history/request?key='+encodeURIComponent(k)).then(r=>r.json())", key)
            assert len(tagged['items']) == 2, tagged                                      # both sends tagged
            page.click('#rhBtn'); page.wait_for_selector('.rh-menu .rh-item[data-rh-id]')
            assert abs(page.evaluate("document.querySelector('.rh-menu').getBoundingClientRect().right - document.getElementById('rhBtn').getBoundingClientRect().right")) < 2   # right-aligned
            labels = page.eval_on_selector_all('.rh-menu .rh-item', 'e=>e.map(x=>x.textContent.replace(/\\s+/g," ").trim())')
            assert labels[0].startswith('Current') and '200' in labels[0], labels
            import re
            assert re.match(r'^\d{2} [A-Z][a-z]{2} \d{4}, \d{1,2}:\d{2} (AM|PM) ?200$', labels[1]), labels[1]   # "04 Sep 2026, 3:18 PM 200"
            if SHOTS: page.screenshot(path=str(SHOTS / 'response-history.png'), clip={'x': 0, 'y': 0, 'width': 1400, 'height': 900})
            # paging: 2 tagged + 45 untagged legacy rows, loaded 30 at a time while scrolling
            for _ in range(10):
                page.eval_on_selector('.rh-menu', 'm=>m.scrollTop=m.scrollHeight'); page.wait_for_timeout(200)
            n = page.locator('.rh-menu .rh-item[data-rh-id]').count()
            assert n == 47, n
            assert 'not' not in page.text_content('.rh-menu')                             # other request excluded
            # pick the 500 legacy entry -> shown in the normal viewer
            page.locator('.rh-menu .rh-item[data-rh-id]').filter(has_text='500').first.click()
            page.wait_for_function('document.getElementById("rhBtn").classList.contains("on")')
            assert 'old' in page.evaluate('__AEW.state.tabs.find(t=>t.id===__AEW.state.active).res.text')
            assert '500' in page.text_content('#resStat') and 'Past response' in page.text_content('#resStat')
            assert re.match(r'^\d{2} [A-Z][a-z]{2} \d{4}', page.text_content('#rhBtn .rh-label'))
            # headers tab of the past response
            page.click('#resTabs [data-st="headers"]'); page.wait_for_timeout(200)
            assert 'x-old' in page.text_content('#resPanel')
            page.click('#resTabs [data-st="body"]')
            # back to current
            page.click('#rhBtn'); page.click('.rh-menu [data-rh-current]'); page.wait_for_timeout(200)
            assert page.text_content('#rhBtn .rh-label') == 'History'
            assert '"pong"' in page.evaluate('__AEW.state.tabs.find(t=>t.id===__AEW.state.active).res.text') or 'ok' in page.evaluate('__AEW.state.tabs.find(t=>t.id===__AEW.state.active).res.text')
            # view past again, then Send -> the new response replaces the past view
            page.click('#rhBtn'); page.wait_for_selector('.rh-menu .rh-item[data-rh-id]'); page.locator('.rh-menu .rh-item[data-rh-id]').nth(5).click()
            page.wait_for_function('document.getElementById("rhBtn").classList.contains("on")')
            page.click('#send'); page.wait_for_function('!document.getElementById("rhBtn").classList.contains("on")', timeout=10000)
            page.wait_for_function('(()=>{const t=__AEW.state.tabs.find(t=>t.id===__AEW.state.active);return t.res&&!t.loading&&!t.__rhView})()', timeout=10000)
            page.wait_for_timeout(500)
            assert 'old' not in page.evaluate('__AEW.state.tabs.find(t=>t.id===__AEW.state.active).res.text')
            assert page.evaluate("k => fetch('/api/history/request?key='+encodeURIComponent(k)).then(r=>r.json()).then(d=>d.items.length)", key) == 3
            # a different request has its own list
            page.click('#newTab'); page.wait_for_timeout(300)
            page.fill('#url', base + '/api/ping?other=1'); page.keyboard.press('Tab')
            page.click('#rhBtn'); page.wait_for_selector('.rh-menu .rh-note:has-text("No earlier responses")', timeout=8000)
            assert page.locator('.rh-menu .rh-item[data-rh-id]').count() == 0
            assert 'No earlier responses' in page.text_content('.rh-menu')
            page.keyboard.press('Escape'); assert page.locator('.rh-menu').count() == 0
            # past view is not written into the saved workspace
            assert '__rhBackup' not in page.evaluate('JSON.stringify(__AEW.state.tabs)')
            assert not errors, errors
            print('response history: ok')
            br.close()
    finally:
        proc.terminate()
