#!/usr/bin/env python3
"""V12 Compare responses (beautified: JSON incl. truncated/XSSI/BOM, XML): the body is shown side by side (Base | Compare) with aligned rows, line numbers,
char-level marks, folded unchanged context, Sort keys, change navigation and a Changed-fields view."""
import json, pathlib, shutil, socket, sqlite3, subprocess, sys, tempfile, time, urllib.request, uuid
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""

base_body = {"id": 42, "status": "ACTIVE", "customer": {"name": "Nguyen Van A", "phone": "0901234567", "tier": "gold"},
             "loans": [{"no": "L-%03d" % i, "amount": 1000 * i, "rate": 1.5} for i in range(1, 30)], "updatedAt": "2026-10-01T10:00:00Z"}
cmp_body = json.loads(json.dumps(base_body))
cmp_body["status"] = "SUSPENDED"; cmp_body["customer"]["tier"] = "silver"; del cmp_body["customer"]["phone"]
cmp_body["loans"][20]["amount"] = 99999; cmp_body["flags"] = ["late"]
TEXT_A = "\n".join("row %d" % i for i in range(40))
TEXT_B = TEXT_A.replace("row 7", "row seven").replace("row 30\n", "")

def seed(db):
    con = sqlite3.connect(db); uid = con.execute("SELECT id FROM users WHERE username='smoke'").fetchone()[0]
    now = datetime.now(timezone(timedelta(hours=7))).replace(microsecond=0)
    def add(i, url, body):
        con.execute("INSERT INTO history (id, method, url, status, time_ms, req_headers, req_body, res_headers, res_body, user_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                    ('h%d' % i, 'GET', url, 200, 10, '{}', '', '{"content-type":"application/json"}', body, uid, (now - timedelta(seconds=i)).isoformat()))
    add(1, 'https://api.example.test/loan/42?v=2', json.dumps(cmp_body))
    add(2, 'https://api.example.test/loan/42?v=1', json.dumps(base_body))
    add(3, 'https://api.example.test/text/b', TEXT_B)
    add(4, 'https://api.example.test/text/a', TEXT_A)
    # minified JSON with a BOM vs the same JSON cut off mid-way (history keeps only the first part)
    mini = json.dumps(base_body, separators=(',', ':'))
    add(5, 'https://api.example.test/big/cut', mini[:len(mini) // 2])
    add(6, 'https://api.example.test/big/full', '\ufeff' + mini)
    add(7, 'https://api.example.test/soap/b', '<?xml version="1.0"?><Envelope><Body><Resp><Code>01</Code><Msg>FAIL</Msg></Resp></Body></Envelope>')
    add(8, 'https://api.example.test/soap/a', '<?xml version="1.0"?><Envelope><Body><Resp><Code>00</Code><Msg>OK</Msg></Resp></Body></Envelope>')
    # 40 newer requests: the compared entries are no longer among the newest 30 the picker lists by itself
    for i in range(40):
        con.execute("INSERT INTO history (id, method, url, status, time_ms, req_headers, req_body, res_headers, res_body, user_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                    ('f%d' % i, 'GET', 'https://api.example.test/filler/%d' % i, 200, 3, '{}', '', '{}', '{}', uid, (now + timedelta(seconds=1 + i)).isoformat()))
    con.commit(); con.close()

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-compare-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    seed(p / 'workspace.db')
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1600, 'height': 1000})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function('window.__AEW && window.AEWHistoryPro && window.AEWCompare', timeout=20000)
            page.click('[data-left-panel="history"]'); page.wait_for_selector('.hx-root .hist-item')
            def compare(base_key, current_key):
                page.locator('[data-hx-key="s:%s"]' % current_key).click(); page.wait_for_timeout(500)   # opens as current tab
                page.locator('[data-hx-key="s:%s"]' % base_key).hover()
                page.locator('[data-hx-key="s:%s"] [data-hist-compare]' % base_key).click()
                page.wait_for_selector('#modal .cx-body', timeout=8000)
            # JSON: base = v1 (h2), compare = current tab (h1, v2)
            compare('h2', 'h1')
            # the Base side names the request it came from (was "Pick a response…" for older entries)
            base_label = page.evaluate('''(()=>{const el=document.querySelector('#modal select.sel')||document.querySelector('#modal [data-rd-pick="left"]');
                return el.tagName==='SELECT'?el.options[el.selectedIndex].text:el.textContent})()''')
            assert 'loan/42?v=1' in base_label and 'Pick a response' not in base_label, base_label
            cols = page.eval_on_selector_all('#modal .cx-table thead .cx-req', 'e=>e.map(x=>x.textContent)')
            assert len(cols) == 2 and 'GET https://api.example.test/loan/42?v=1' in cols[0] and 'Current response' in cols[1], cols
            heads = page.eval_on_selector_all('#modal .cx-table thead th', 'e=>e.map(x=>x.textContent.trim())')
            assert heads[0].startswith('Base') and heads[1].startswith('Compare'), heads
            row = page.evaluate("""(()=>{const r=[...document.querySelectorAll('#modal .cx-table tbody tr.cx-chg')].find(x=>x.textContent.includes('ACTIVE'));
                const c=r.querySelectorAll('td'); return [c[1].textContent, c[3].textContent, c[1].querySelector('mark.cx-del').textContent, c[3].querySelector('mark.cx-add').textContent]})()""")
            assert '"ACTIVE"' in row[0] and '"SUSPENDED"' in row[1], row          # same row, left vs right
            assert row[2] == 'ACTIVE' and row[3] == 'SUSPENDED', row             # only the differing chars marked
            # removed "phone" line: left only, right is a gap
            gap = page.evaluate("""(()=>{const r=[...document.querySelectorAll('#modal tr.cx-del')].find(x=>x.textContent.includes('phone'));return r&&r.querySelector('td.cx-r').classList.contains('cx-gap')})()""")
            assert gap, 'removed line must leave an empty right cell'
            added = page.evaluate("""[...document.querySelectorAll('#modal tr.cx-add')].map(x=>x.querySelector('td.cx-r').textContent).join('|')""")
            assert '"flags"' in added, added
            folds = page.locator('#modal .cx-fold').count(); assert folds >= 1, 'unchanged runs are folded'
            lines_before = page.locator('#modal .cx-table tbody tr').count()
            page.locator('#modal .cx-fold button').first.click(); page.wait_for_timeout(100)
            assert page.locator('#modal .cx-table tbody tr').count() > lines_before
            # line numbers on both sides
            nums = page.evaluate("""(()=>{const r=document.querySelector('#modal tr.cx-chg');const c=r.querySelectorAll('td.cx-ln');return [c[0].textContent,c[1].textContent]})()""")
            assert all(n.strip().isdigit() for n in nums), nums
            counts = page.text_content('#modal .cx-count'); assert '+' in counts and '−' in counts
            # navigation
            page.click('#modal [data-cx-nav="1"]'); page.click('#modal [data-cx-nav="1"]')
            assert page.locator('#modal tr.cx-focus').count() == 1
            if SHOTS: page.screenshot(path=str(SHOTS / 'compare-json.png'))
            # sort keys + full body
            page.check('#modal [data-cx-opt="full"]'); page.wait_for_timeout(100)
            assert page.locator('#modal .cx-fold').count() == 0
            page.check('#modal [data-cx-opt="sort"]'); page.wait_for_timeout(100)
            assert page.locator('#modal .cx-table').count() == 1
            # changed-fields view
            page.click('#modal [data-cx-mode="fields"]'); page.wait_for_timeout(100)
            paths = page.eval_on_selector_all('#modal .cx-fields .cx-path', 'e=>e.map(x=>x.textContent)')
            assert any('status' in x for x in paths) and any('phone' in x for x in paths), paths
            page.click('#modal [data-cx-mode="side"]')
            # swapping sides swaps the columns
            page.click('#rdiffSwap')
            page.wait_for_function("""(()=>{const r=[...document.querySelectorAll('#modal tr.cx-chg')].find(x=>x.textContent.includes('ACTIVE'));return r&&r.querySelector('td.cx-l').textContent.includes('SUSPENDED')})()""", timeout=5000)
            row = page.evaluate("""(()=>{const r=[...document.querySelectorAll('#modal .cx-table tbody tr.cx-chg')].find(x=>x.textContent.includes('ACTIVE'));const c=r.querySelectorAll('td');return [c[1].textContent,c[3].textContent]})()""")
            assert '"SUSPENDED"' in row[0] and '"ACTIVE"' in row[1], row
            page.click('#modal [data-close-modal]')
            # plain text bodies: also side by side (was a unified top/bottom list)
            compare('h4', 'h3')
            assert page.locator('#modal .linediff').count() == 0
            chg = page.evaluate("""[...document.querySelectorAll('#modal tr.cx-chg')].map(r=>[r.querySelector('td.cx-l').textContent,r.querySelector('td.cx-r').textContent])""")
            assert ['row 7', 'row seven'] in chg, chg
            dele = page.evaluate("""[...document.querySelectorAll('#modal tr.cx-del')].map(r=>r.querySelector('td.cx-l').textContent)""")
            assert dele == ['row 30'], dele
            assert page.locator('#modal [data-cx-mode="fields"]').count() == 0      # JSON-only view
            if SHOTS: page.screenshot(path=str(SHOTS / 'compare-text.png'))
            page.click('#modal [data-close-modal]'); page.wait_for_timeout(200)
            # minified + truncated JSON: both sides beautified (the cut one token by token)
            compare('h6', 'h5')
            fmts = page.eval_on_selector_all('#modal .cx-table thead .cx-fmt', 'e=>e.map(x=>x.textContent)')
            assert fmts == ['JSON', 'JSON'], fmts
            assert 'truncated' in page.text_content('#modal .cx-table thead'), 'truncated side is flagged'
            page.check('#modal [data-cx-opt="full"]'); page.wait_for_timeout(150)
            left_lines = page.evaluate("[...document.querySelectorAll('#modal td.cx-l')].map(x=>x.textContent)")
            assert any(l == '  "status": "ACTIVE",' for l in left_lines), left_lines[:8]
            right_lines = page.evaluate("[...document.querySelectorAll('#modal td.cx-r')].map(x=>x.textContent)")
            assert any(l == '  "status": "ACTIVE",' for l in right_lines), right_lines[:8]
            assert page.locator('#modal tr.cx-same').count() > 10, 'the common part lines up as unchanged lines'
            page.click('#modal [data-cx-raw="1"]'); page.wait_for_timeout(150)
            assert page.evaluate("document.querySelector('#modal td.cx-l').textContent").startswith('\ufeff{"id":42'), 'Raw shows the body as received'
            page.click('#modal [data-cx-raw="0"]'); page.wait_for_timeout(150)
            page.uncheck('#modal [data-cx-opt="full"]'); page.wait_for_timeout(150)
            if SHOTS: page.screenshot(path=str(SHOTS / 'compare-truncated.png'))
            page.click('#modal [data-close-modal]'); page.wait_for_timeout(200)
            # XML is indented too
            compare('h8', 'h7')
            chg = page.evaluate("[...document.querySelectorAll('#modal tr.cx-chg')].map(r=>[r.querySelector('td.cx-l').textContent,r.querySelector('td.cx-r').textContent])")
            assert ['      <Code>00</Code>', '      <Code>01</Code>'] in chg, chg
            assert page.eval_on_selector_all('#modal .cx-table thead .cx-fmt', 'e=>e.map(x=>x.textContent)') == ['XML', 'XML']
            assert not errors, errors
            print('response compare: ok')
            br.close()
    finally:
        proc.terminate()
