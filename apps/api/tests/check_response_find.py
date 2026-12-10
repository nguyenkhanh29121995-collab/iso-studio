#!/usr/bin/env python3
"""V56 Find in response, like Postman / VS Code: 🔍 in the response toolbar or Ctrl+F over the response;
match case / whole word / regex, "n of N", next / previous, every match highlighted, Esc closes;
follows view switches; Ctrl+F elsewhere is left to the browser."""
import http.server, json, pathlib, re, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
DOC = {"returnCode": "200", "returnMessage": "Success", "result": {"items": [{"id": 101, "name": "Return policy", "story": "return within 30 days"}, {"id": 202, "name": "Refund", "story": "no returns after 300 days"}]}}
class Srv(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        b = json.dumps(DOC).encode(); self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
def free():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-find-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    sp = free(); srv = http.server.ThreadingHTTPServer(('127.0.0.1', sp), Srv); threading.Thread(target=srv.serve_forever, daemon=True).start()
    port = free(); base = 'http://127.0.0.1:%d' % port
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
            page.wait_for_function("!!(window.__AEW && window.AEWResponseFind)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            js("u=>{const t=__AEW.T(); t.req.method='GET'; t.req.url=u; __AEW.renderAll();}", 'http://127.0.0.1:%d/data' % sp)
            page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000)
            page.wait_for_selector('#resPanel .aew-find-btn')
            assert not page.locator('#resSearch').is_visible()                      # the old box is replaced
            pretty = json.dumps(DOC, indent=2)
            expect = lambda pat, flags=re.I: len(re.findall(pat, pretty, flags))
            count = lambda: js("AEWResponseFind.state()")
            # open from the toolbar button, type
            page.click('#resPanel .aew-find-btn'); page.wait_for_selector('.aew-find input')
            assert js("document.activeElement === document.querySelector('.aew-find input')")
            page.keyboard.type('return')
            n = expect('return'); assert n == 5, n
            page.wait_for_function("t=>document.querySelector('.aew-find-count').textContent===t", arg='1 of %d' % n, timeout=3000)
            assert js("CSS.highlights.get('aew-find').size") == n and js("CSS.highlights.get('aew-find-current').size") == 1
            if SHOTS: page.locator('#resPanel').screenshot(path=str(SHOTS / 'response-find.png'))
            page.keyboard.press('Enter'); assert count()['index'] == 1
            page.keyboard.press('Shift+Enter'); page.keyboard.press('Shift+Enter'); assert count()['index'] == n - 1     # wraps around
            # match case
            page.click('.aew-find [data-opt="caseSensitive"]'); page.wait_for_timeout(100)
            assert count()['count'] == expect('return', 0), (count(), expect('return', 0))
            page.keyboard.press('Alt+c'); assert count()['count'] == n                                       # Alt+C toggles back
            # whole word: "return" is a word only in "return within" (returnCode/returns are not)
            page.click('.aew-find [data-opt="word"]'); page.wait_for_timeout(100)
            assert count()['count'] == expect(r'\breturn\b'), (count(), expect(r'\breturn\b'))
            page.click('.aew-find [data-opt="word"]')
            # regex
            page.click('.aew-find [data-opt="regex"]'); page.fill('.aew-find input', r'\d{3}'); page.wait_for_timeout(300)
            assert count()['count'] == expect(r'\d{3}'), (count(), expect(r'\d{3}'))
            page.fill('.aew-find input', '('); page.wait_for_timeout(300)
            assert 'Invalid' in page.text_content('.aew-find-count')
            page.click('.aew-find [data-opt="regex"]'); page.fill('.aew-find input', 'story'); page.wait_for_timeout(300)
            assert count()['count'] == 2
            # follows a view switch (Raw) with the bar open
            page.click('#resPanel .viewsel [data-view="raw"]'); page.wait_for_timeout(500)
            assert count()['count'] == len(re.findall('story', json.dumps(DOC))), count()
            page.click('#resPanel .viewsel [data-view="pretty"]'); page.wait_for_timeout(500)
            # Esc closes and clears the highlights
            page.focus('.aew-find input'); page.keyboard.press('Escape'); page.wait_for_timeout(100)
            assert not page.locator('.aew-find').is_visible() and js("CSS.highlights.has('aew-find')") is False
            # Ctrl+F with the pointer over the response opens it (and keeps the last query)
            page.hover('#resPanel .code'); page.keyboard.press('Control+f'); page.wait_for_timeout(150)
            assert page.locator('.aew-find').is_visible() and page.input_value('.aew-find input') == 'story'
            page.keyboard.press('Escape')
            # a very long response shows only its first lines: matches in the hidden part are counted too
            js("()=>{const t=__AEW.T(); const arr=[]; for(let i=0;i<4000;i++) arr.push({i, v: i>3990?'needle':'x'}); t.res=Object.assign({},t.res,{text:JSON.stringify(arr)});}")
            page.click('#resTabs [data-st="headers"]'); page.click('#resTabs [data-st="body"]'); page.wait_for_timeout(500)
            js("AEWResponseFind.open()"); page.fill('.aew-find input', 'needle'); page.wait_for_timeout(400)
            st = count(); assert st['partial'] and st['total'] == 9 and st['count'] == 0, st
            assert '9 more in hidden lines' in page.text_content('.aew-find-more')
            # rendering every line takes the main thread a moment, so dispatch the click from the page
            page.evaluate("setTimeout(()=>document.querySelector('.aew-find-more').click(),0)")
            for _ in range(40):
                page.wait_for_timeout(500)
                if count()['count'] == 9: break
            assert page.text_content('.aew-find-count') == '1 of 9' and page.locator('.aew-find-more').count() == 0
            page.keyboard.press('Escape')
            # Ctrl+F while typing in the URL bar is left to the browser
            page.click('#url'); page.keyboard.press('Control+f'); page.wait_for_timeout(150)
            assert not page.locator('.aew-find').is_visible()
            assert not errors, errors
            print('response find: ok (%d matches for "return")' % n)
            br.close()
    finally:
        proc.terminate(); srv.shutdown()
