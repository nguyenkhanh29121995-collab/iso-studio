#!/usr/bin/env python3
"""V73 Contracts: a type change is breaking (it was reported as safe), the comparison is shown as a readable
list (BREAKING / safe), payload validation says clearly whether it matches, and a JSON typo is reported
with its editor, line and column."""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
BEFORE = {"type": "object", "properties": {"id": {"type": "string"}, "name": {"type": "string"}}, "required": ["id", "name"]}
AFTER = {"type": "object", "properties": {"id": {"type": "integer"}, "email": {"type": "string"}, "name": {"type": ["string", "null"]}}, "required": ["id", "email"]}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-cv-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 1000})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route('**/cdn.jsdelivr.net/**', lambda r: r.abort()); page.route('**/monaco/**', lambda r: r.abort())   # a build ships Monaco locally (frontend-dist/monaco): block it too          # plain editors (no Monaco)
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWContractsView)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            js("window.dispatchEvent(new CustomEvent('engineering:navigate',{detail:{tab:'contracts'}}))")
            page.wait_for_selector('.engineering-overlay > section', timeout=20000); page.wait_for_timeout(600)
            if page.locator('.eng-nav-child', has_text='Contract intelligence').count(): page.locator('.eng-nav-child', has_text='Contract intelligence').first.click()
            page.locator('.engineering-overlay h3', has_text='Candidate contract').first.wait_for(timeout=20000)
            page.wait_for_function("document.querySelectorAll('.engineering-overlay section textarea').length >= 3", timeout=20000)
            ta = lambda title: page.locator('.engineering-overlay section:not(:has(section))', has=page.locator('h3', has_text=title)).locator('textarea').first
            summary = lambda: page.text_content('.eng-contract-summary')
            # a typo: which editor, line, column
            ta('Baseline contract').fill(json.dumps(BEFORE, indent=2))
            ta('Candidate contract').fill('{\n  "type": "object",\n  "properties": {}\n  "required": []\n}')
            page.locator('.engineering-overlay button', has_text='Detect breaking changes').click(); page.wait_for_timeout(400)
            assert 'Candidate contract — line 4, column 3' in summary() and "Expected ','" in summary(), summary()
            # readable comparison; a type change is breaking, widening to ["string","null"] is not
            ta('Candidate contract').fill(json.dumps(AFTER, indent=2))
            page.locator('.engineering-overlay button', has_text='Detect breaking changes').click()
            page.wait_for_function("(document.querySelector('.eng-contract-summary')||{}).textContent?.includes('compatible')", timeout=10000)
            text = summary()
            assert text.startswith('✗ Not compatible') and '2 breaking · 3 safe' in text, text
            items = js("[...document.querySelectorAll('.eng-contract-summary li')].map(l=>l.textContent)")
            assert 'BREAKINGType of id changed: string → integer' in items, items
            assert 'BREAKINGemail is now required' in items, items
            assert any(i.startswith('safeType of name changed') for i in items) and 'safename is no longer required' in items, items
            assert not any('required[' in i for i in items), items                              # no index noise
            if SHOTS: page.locator('.eng-contract-summary').screenshot(path=str(SHOTS / 'contracts-summary.png'))
            # payload validation
            ta('Payload under test').fill(json.dumps({"id": 7, "email": "a@b.c"}))
            page.locator('.engineering-overlay button', has_text='Validate payload').click()
            page.wait_for_function("(document.querySelector('.eng-contract-summary')||{}).textContent?.includes('payload')", timeout=10000)
            assert 'matches the candidate contract' in summary(), summary()
            ta('Payload under test').fill(json.dumps({"id": "seven"}))
            page.locator('.engineering-overlay button', has_text='Validate payload').click(); page.wait_for_timeout(800)
            assert 'does not match' in summary(), summary()
            assert not errors, errors
            print('contracts view: ok')
            br.close()
    finally:
        proc.terminate()
