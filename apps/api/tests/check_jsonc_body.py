#!/usr/bin/env python3
"""V30 commented JSON bodies behave like Postman: comments are shown in the comment colour (not as JSON
keys/strings), Beautify formats the body and keeps the comments (it used to refuse: "isn't valid JSON"),
typing a new comment colours it as you type, and the comments are still stripped when sending."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request, json
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-jsonc-') as tmp:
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
            page.wait_for_function("!!(window.__AEW && window.AEWAppFixes && typeof AEWAppFixes.formatJsonc==='function')", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            # ---- formatter keeps comments, output is valid once stripped
            cases = {
                'own-line': '{\n    // "scoreType": "CBSCORE",\n    "rankScore": "CCC",\n    "schemeProduct": "CHS_04"\n}',
                'mixed': '{"a":1, // one\n"b":[1,2,{"c":"http://x//y"}], /* block */ "d":{}}',
                'last-commented': '{"a":1,\n// "last": true\n}',
            }
            out = {k: js("s=>AEWAppFixes.formatJsonc(s)", v) for k, v in cases.items()}
            assert out['own-line'] == '{\n  // "scoreType": "CBSCORE",\n  "rankScore": "CCC",\n  "schemeProduct": "CHS_04"\n}', out['own-line']
            assert '"a": 1, // one' in out['mixed'] and '"c": "http://x//y"' in out['mixed'] and '/* block */' in out['mixed'] and '"d": {}' in out['mixed'], out['mixed']
            assert '// "last": true' in out['last-commented'], out['last-commented']
            for v in out.values():
                assert json.loads(js("s=>AEWAppFixes.cleanBody(s)", v)) is not None
            assert js("s=>AEWAppFixes.formatJsonc(s)", '{"bad": }') is None
            # ---- body editor: comment colour, Beautify keeps comments
            js("""()=>{const t=__AEW.T(); t.req.method='POST'; t.req.body={mode:'raw',lang:'json',raw:'{\\n    // "scoreType": "CBSCORE",\\n"rankScore":"CCC", "schemeProduct": "CHS_04" /* v2 */\\n}',form:[],urlenc:[]}; t.rt='body'; __AEW.renderAll();}""")
            page.wait_for_timeout(300)
            row2 = page.locator('#bodyEditor .cl[data-n="2"]')
            assert row2.locator('.j-c').count() == 1 and row2.locator('.j-c').text_content() == '// "scoreType": "CBSCORE",'
            assert js("getComputedStyle(document.querySelector('#bodyEditor .cl[data-n=\"2\"] .j-c')).color") == js("getComputedStyle(document.querySelector('#bodyEditor .cl[data-n=\"2\"] .j-c span')||document.querySelector('#bodyEditor .cl[data-n=\"2\"] .j-c')).color")
            page.click('#beautify'); page.wait_for_timeout(300)
            raw = js("__AEW.T().req.body.raw")
            assert raw == '{\n  // "scoreType": "CBSCORE",\n  "rankScore": "CCC",\n  "schemeProduct": "CHS_04" /* v2 */\n}', repr(raw)
            assert "isn't valid" not in (js("(document.getElementById('toast')||{}).textContent") or '')
            page.wait_for_timeout(200)
            assert page.locator('#bodyEditor .cl[data-n="2"] .j-c').count() == 1 and page.locator('#bodyEditor .cl[data-n="4"] .j-c').text_content() == '/* v2 */'
            # ---- Ctrl+/ on a line then it is coloured as a comment immediately
            page.locator('#bodyEditor .cl[data-n="3"]').click(); page.keyboard.press('Control+/'); page.wait_for_timeout(250)
            assert js("__AEW.T().req.body.raw").split('\n')[2] == '  // "rankScore": "CCC",'
            assert page.locator('#bodyEditor .cl[data-n="3"] .j-c').count() == 1
            # typing a comment by hand is coloured as you type (caret stays put)
            page.locator('#bodyEditor .cl[data-n="4"]').click(); page.keyboard.press('End'); page.keyboard.type(' // note')
            page.wait_for_timeout(250)
            assert page.locator('#bodyEditor .cl[data-n="4"] .j-c').count() >= 1
            page.keyboard.type('s'); page.wait_for_timeout(200)
            assert js("__AEW.T().req.body.raw").split('\n')[3].endswith('// notes'), repr(js("__AEW.T().req.body.raw"))
            if SHOTS: page.locator('#bodyEditor').screenshot(path=str(SHOTS / 'jsonc-body.png'))
            # ---- still sent without comments
            sent = js("s=>AEWAppFixes.cleanBody(s)", js("__AEW.T().req.body.raw"))
            assert json.loads(sent) == {'schemeProduct': 'CHS_04'}, sent
            assert not errors, errors
            print('jsonc body: ok')
            br.close()
    finally:
        proc.terminate()
