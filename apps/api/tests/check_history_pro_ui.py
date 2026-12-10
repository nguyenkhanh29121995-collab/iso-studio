#!/usr/bin/env python3
"""V12 History Pro UI (served frontend-dist): day groups with real totals, per-day paging while scrolling,
loading skeleton, search/filter, preview vs pinned tabs, multi-select + bulk delete, collapse, runs, no errors."""
import json, pathlib, shutil, socket, sqlite3, subprocess, sys, tempfile, time, urllib.request, uuid
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
TZ = timezone(timedelta(hours=7))

def seed(db):
    con = sqlite3.connect(db); cur = con.cursor()
    uid = cur.execute("SELECT id FROM users WHERE username='smoke'").fetchone()[0]
    now = datetime.now(TZ).replace(microsecond=0)
    rows = []
    # Today: 137 rows written in bursts of the same second (the case the old cursor dropped)
    for i in range(137):
        at = (now - timedelta(seconds=i // 10)).isoformat()
        st = 404 if i % 9 == 0 else 200
        rows.append((uuid.uuid4().hex, 'POST' if i % 3 == 0 else 'GET', 'https://api.example.test/loans/%d' % i, st, 12, '{}', '', '{"content-type":"application/json"}', '{"n":%d}' % i, uid, at))
    for d in range(1, 4):                       # three older days
        for i in range(7):
            at = (now - timedelta(days=d, minutes=i)).isoformat()
            rows.append((uuid.uuid4().hex, 'GET', 'https://api.example.test/day%d/%d' % (d, i), 200, 5, '{}', '', '{}', '{}', uid, at))
    cur.executemany("INSERT INTO history (id, method, url, status, time_ms, req_headers, req_body, res_headers, res_body, user_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", rows)
    cols = [r[1] for r in cur.execute("PRAGMA table_info(runs)")]
    base = {'id': uuid.uuid4().hex, 'collection_name': 'LosProductV1', 'started_at': (now - timedelta(days=1, seconds=30)).isoformat(),
            'finished_at': (now - timedelta(days=1, seconds=20)).isoformat(), 'iterations': 1, 'delay_ms': 0, 'total': 2,
            'ok_count': 1, 'fail_count': 1, 'config': '{}', 'user_id': uid}
    keys = [k for k in base if k in cols]
    cur.execute("INSERT INTO runs (%s) VALUES (%s)" % (','.join(keys), ','.join('?' * len(keys))), [base[k] for k in keys])
    con.commit(); con.close()

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-hist-ui-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    seed(p / 'workspace.db')
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = 'http://127.0.0.1:%d' % port
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch()
            page = br.new_page(viewport={'width': 1400, 'height': 820})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('dialog', lambda d: d.accept())
            page.goto(base + '/')
            page.evaluate("""() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})""")
            page.goto(base + '/')
            page.wait_for_function('window.__AEW && window.AEWHistoryPro', timeout=20000)
            page.click('[data-left-panel="history"]')
            page.wait_for_selector('.hx-root .hist-day', timeout=10000)
            page.wait_for_function("document.querySelectorAll('.hx-root .hist-item').length>=50", timeout=10000)
            heads = page.eval_on_selector_all('.hx-root .hist-day', 'els=>els.map(e=>[e.querySelector(".name").textContent,e.querySelector(".hist-count").textContent])')
            assert heads[0] == ['Today', '137'] and heads[1][0] == 'Yesterday' and heads[1][1] == '8', heads
            assert len(heads) == 4, heads
            first = page.eval_on_selector_all('.hx-root .hist-item', 'els=>els.length')
            assert first == 50, first          # one page, not everything
            fails = page.text_content('.hx-group[data-day] .hist-fails')
            assert fails.strip() == '16 failed', fails
            # scroll -> next pages of Today, then older days
            for _ in range(30):
                page.eval_on_selector('.hx-scroll', 'e=>e.scrollTop=e.scrollHeight')
                page.wait_for_timeout(150)
            n = page.eval_on_selector_all('.hx-root .hist-item', 'els=>els.length')
            assert n == 137 + 21 + 1, n
            ids = page.eval_on_selector_all('.hx-root .hist-item', 'els=>els.map(e=>e.dataset.hxKey)')
            assert len(set(ids)) == len(ids)
            assert page.locator('.hx-root .hist-run .hist-kind').text_content() == 'RUN'
            # every theme: the sticky day header stays opaque and on top while rows scroll under it
            themes = ['dark', 'light', 'catppuccin', 'dracula', 'ghlight', 'gruvbox', 'high-contrast', 'holiday', 'monokai',
                      'nord', 'onedark', 'paper', 'solarized', 'solarized-light', 'vigilante', 'webhero']
            # theme-chibi.js / theme-apple.js are only part of a fresh `npm run build`; test them when present.
            themes += [t for t in ('chibi', 'apple') if page.evaluate("t => (document.documentElement.setAttribute('data-theme', t), getComputedStyle(document.documentElement).getPropertyValue('--bg2').trim()!=='')", t)]
            bad = []
            for th in themes:
                page.evaluate("t => document.documentElement.setAttribute('data-theme', t)", th)
                page.eval_on_selector('.hx-scroll', 'e=>e.scrollTop=420'); page.wait_for_timeout(400)  # themes animate their colours
                r = page.evaluate(r'''() => { const h=[...document.querySelectorAll('.hx-root .hist-day')].find(x=>{const r=x.getBoundingClientRect(), s=document.querySelector('.hx-scroll').getBoundingClientRect(); return Math.abs(r.top-s.top)<2;});
                    if(!h) return 'no sticky header'; const r=h.getBoundingClientRect(); const top=document.elementFromPoint(r.left+r.width/2, r.top+r.height/2);
                    const bg=getComputedStyle(h).backgroundColor; const m=bg.match(/rgba?\(([^)]+)\)/); const a=m?(m[1].split(',')[3]===undefined?1:parseFloat(m[1].split(',')[3])):0;
                    return (h.contains(top)?'':'covered ') + (a>=0.9?'':'transparent '+bg); }''')
                if r: bad.append((th, r))
            page.evaluate("document.documentElement.setAttribute('data-theme','dark')")
            assert not bad, bad
            page.eval_on_selector('.hx-scroll', 'e=>e.scrollTop=0')
            # sidebar re-render (e.g. switching panels) keeps the panel and its rows
            page.click('[data-left-panel="collections"]'); page.wait_for_timeout(200)
            page.click('[data-left-panel="history"]'); page.wait_for_timeout(200)
            assert page.eval_on_selector_all('.hx-root .hist-item', 'els=>els.length') == n
            page.eval_on_selector('.hx-scroll', 'e=>e.scrollTop=0')
            # preview tab: two single clicks reuse one tab; double click pins
            tabs0 = page.evaluate('__AEW.state.tabs.length')
            rows = page.locator('.hx-root .hist-item:not(.hist-run)')
            rows.nth(0).click(); page.wait_for_function('__AEW.state.tabs.some(t=>t.metadata&&t.metadata.historyPreview&&t.metadata.hxSig)')
            assert page.evaluate('__AEW.state.tabs.length') == tabs0 + 1
            want = rows.nth(1).locator('.name').text_content()
            rows.nth(1).click(); page.wait_for_timeout(400)
            assert page.evaluate('__AEW.state.tabs.length') == tabs0 + 1, 'preview tab should be reused'
            url1 = page.evaluate('__AEW.state.tabs.find(t=>t.id===__AEW.state.active).req.url')
            assert url1.endswith(want), (url1, want)
            assert page.locator('#tabstrip .rtab.hx-preview').count() == 1
            rows.nth(1).dblclick(); page.wait_for_timeout(300)
            assert page.locator('#tabstrip .rtab.hx-preview').count() == 0
            rows.nth(2).click(); page.wait_for_timeout(400)
            assert page.evaluate('__AEW.state.tabs.length') == tabs0 + 2
            # search (server side)
            page.fill('#hxSearch', 'day2'); page.wait_for_function("document.querySelectorAll('.hx-root .hist-item').length===7", timeout=5000)
            assert page.eval_on_selector_all('.hx-root .hist-day', 'e=>e.length') == 1
            page.fill('#hxSearch', 'zzz-nothing'); page.wait_for_selector('.hx-root .empty', timeout=5000)
            page.fill('#hxSearch', ''); page.wait_for_function("document.querySelectorAll('.hx-root .hist-day').length===4", timeout=5000)
            # filter: failed only
            page.click('#hxFilterBtn'); page.select_option('#hxFStatus', 'failed')
            page.wait_for_function("document.querySelectorAll('.hx-root .hist-day').length===2", timeout=5000)
            page.select_option('#hxFStatus', ''); page.wait_for_function("document.querySelectorAll('.hx-root .hist-day').length===4", timeout=5000)
            page.wait_for_function("document.querySelectorAll('.hx-root .hist-item').length>=50", timeout=5000)
            # multi-select + bulk delete
            rows = page.locator('.hx-root .hist-item:not(.hist-run)')
            rows.nth(0).click(modifiers=['Control']); rows.nth(3).click(modifiers=['Shift'])
            assert page.text_content('#hxSelCount') == '4 selected'
            page.click('#hxSelDelete')
            # V103: a themed confirm (aew-dialog.js) instead of window.confirm
            page.wait_for_selector('.aew-dlg', timeout=5000); page.click('.aew-dlg .ok'); page.wait_for_timeout(600)
            assert page.text_content('.hx-group .hist-count') == '133'
            api_total = page.evaluate("fetch('/api/history/days').then(r=>r.json()).then(d=>d.days.reduce((a,x)=>a+x.total,0))")
            assert api_total == 133 + 21 + 1, api_total
            # keyboard delete
            rows.nth(0).focus(); page.keyboard.press('Delete'); page.wait_for_timeout(500)
            assert page.text_content('.hx-group .hist-count') == '132'
            # collapse/expand
            page.click('.hx-group .hist-day'); page.wait_for_timeout(100)
            assert page.evaluate("getComputedStyle(document.querySelector('.hx-group .hx-rows')).display") == 'none'
            # collapsed + mouse moved away: the day "⋯" must not stay visible (the header keeps focus after
            # the click) and showing it on hover must not shift the label/counts
            page.mouse.move(900, 400); page.wait_for_timeout(150)
            vis = page.evaluate("getComputedStyle(document.querySelector('.hx-group .hx-daymore')).visibility")
            assert vis == 'hidden', vis
            before = page.evaluate("(()=>{const h=document.querySelector('.hx-group .hist-day');return [...h.querySelectorAll('.name,.hist-fails,.hist-count')].map(e=>Math.round(e.getBoundingClientRect().left))})()")
            page.hover('.hx-group .hist-day'); page.wait_for_timeout(100)
            assert page.evaluate("getComputedStyle(document.querySelector('.hx-group .hx-daymore')).visibility") == 'visible'
            after = page.evaluate("(()=>{const h=document.querySelector('.hx-group .hist-day');return [...h.querySelectorAll('.name,.hist-fails,.hist-count')].map(e=>Math.round(e.getBoundingClientRect().left))})()")
            assert before == after, (before, after)
            # a clicked row keeps its status badge once the mouse leaves (actions only on hover/keyboard focus)
            page.mouse.move(900, 400)
            page.click('#hxToggleAll'); page.wait_for_timeout(100)
            assert page.text_content('#hxToggleAll') == 'Collapse all'
            # context menu
            page.locator('.hx-root .hist-item:not(.hist-run)').nth(0).click(button='right')
            labels = page.eval_on_selector_all('.hx-menu button', 'b=>b.map(x=>x.textContent)')
            assert any('Save to collection' in l for l in labels) and any('Copy as cURL' in l for l in labels), labels
            page.keyboard.press('Escape')
            # save to collection
            page.locator('.hx-root .hist-item:not(.hist-run)').nth(0).click(button='right')
            page.click('.hx-menu button:has-text("Save to collection")')
            page.wait_for_selector('#hxDoSave'); page.fill('#hxSaveName', 'Loan detail'); page.click('#hxDoSave')
            page.wait_for_timeout(500)
            saved = page.evaluate("JSON.stringify(__AEW.state.collections.map(c=>[c.name,(c.items||[]).map(i=>i.name)]))")
            assert 'Loan detail' in saved, saved
            # live update: a new send shows up at the top of Today without resetting the list
            before = page.text_content('.hx-group .hist-count')
            page.evaluate("u => jQuery.ajax({url:'/api/send',method:'POST',contentType:'application/json',data:JSON.stringify({method:'PUT',url:u,headers:{},raw:''})})", base + '/api/ping?live=1')
            page.wait_for_function("document.querySelector('.hx-group .hist-count').textContent==='%d'" % (int(before) + 1), timeout=8000)
            page.wait_for_function("(document.querySelector('.hx-group .hist-item .name')||{}).textContent.includes('live=1')", timeout=8000)
            dom = page.eval_on_selector_all('.hx-group .hist-item', 'e=>e.slice(0,30).map(x=>x.dataset.hxKey.slice(2))')
            api = page.evaluate("fetch('/api/history/timeline?limit=30').then(r=>r.json()).then(d=>d.items.map(i=>i.id))")
            assert dom == api, 'sidebar order must match the server timeline after deletes + live refresh'
            assert not errors, errors
            print('history pro ui: ok', heads)
            br.close()
    finally:
        proc.terminate()
        try: proc.wait(timeout=5)
        except Exception: proc.kill()
