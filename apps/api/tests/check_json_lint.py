#!/usr/bin/env python3
"""V45 JSON body lint: an invalid raw JSON body shows a red marker at the error (red line number, wavy
underline under the offending character, message under the editor) like Postman; valid JSON, comments,
{{variables}} and the trailing comma left by commenting out a last line are not errors."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-lint-') as tmp:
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
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWAppFixes && AEWAppFixes.jsonError)", timeout=20000); page.wait_for_timeout(600)
            js = lambda c, a=None: page.evaluate(c, a)
            err = lambda text: js("t=>AEWAppFixes.jsonError(t)", text)
            # ---- the checker
            assert err('{\n  "a": 1,\n  "b": [1, 2]\n}') is None
            assert err('{\n  // "x": 1,\n  "a": 1 /* note */\n}') is None                       # comments are fine
            assert err('{\n  "a": 1,\n  // "b": 2\n}') is None                                  # trailing comma left by a commented last line
            assert err('{\n  "url": "{{baseUrl}}/x",\n  "n": {{count}}\n}') is None              # variables
            assert err('{{payload}}') is None and err('') is None
            e = err('{\n  "appCode": "DG05"\n  "type": "DRAFT"\n}')                                # missing comma
            assert e['line'] == 2 and e['col'] == 2, e
            e = err('{\n  "a": 1,\n}')                                                            # trailing comma, no comments
            assert e['line'] == 1 and e['col'] == 8 and 'Trailing comma' in e['message'], e      # points at the comma
            e = err('{\n  "a": tru\n}')
            assert e['line'] == 1 and e['col'] == 7 and e['len'] == 3, e
            e = err('{\n  "a": 1')                                                                # unterminated
            assert e is not None and e['line'] == 1, e
            # ---- in the editor
            js("""()=>{const t=__AEW.T(); t.req.method='POST'; t.req.body={mode:'raw',lang:'json',raw:'{\\n  "requestId": "REQ-004",\\n  "appCode": "DG05"\\n  "type": "DRAFT"\\n}',form:[],urlenc:[]}; t.rt='body'; __AEW.renderAll();}""")
            page.wait_for_selector('.aew-json-lint', timeout=5000)
            assert page.text_content('.aew-json-lint').startswith('✕Line 4, column 3'), page.text_content('.aew-json-lint')
            assert js("document.querySelector('#bodyEditor .cl[data-n=\"4\"]').classList.contains('aew-json-err-row')")
            sq = js("(()=>{const s=document.querySelector('#bodyEditor .cl[data-n=\"4\"] .aew-json-squiggle'); return s&&s.getBoundingClientRect().width})()")
            assert sq and sq > 30, sq                                                            # under the whole "type" token
            assert js("__AEW.T().req.body.raw").count('\n') == 4                                # the overlay is not text
            if SHOTS: page.locator('#bodyEditor').screenshot(path=str(SHOTS / 'json-lint.png'))
            # fix it by typing the comma: the marker goes away
            page.locator('#bodyEditor .cl[data-n="3"]').click(); page.keyboard.press('End'); page.keyboard.type(',')
            page.wait_for_function("!document.querySelector('.aew-json-lint') && !document.querySelector('.aew-json-squiggle')", timeout=5000)
            assert js("__AEW.T().req.body.raw").split('\n')[2] == '  "appCode": "DG05",'
            # break it again while typing: it comes back on the right line
            page.keyboard.type(' x'); page.wait_for_selector('.aew-json-lint', timeout=5000)
            assert 'Line 3' in page.text_content('.aew-json-lint')
            # other languages are not linted
            js("""()=>{document.getElementById('bodyEditor').blur(); const t=__AEW.T(); t.req.body.lang='text'; __AEW.renderAll();}""")
            page.wait_for_timeout(600)
            assert js("!document.querySelector('.aew-json-lint')")
            assert not errors, errors
            print('json lint: ok')
            br.close()
    finally:
        proc.terminate()
