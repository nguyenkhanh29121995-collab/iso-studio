#!/usr/bin/env python3
"""V59 big responses stay fast.
Tree: only open nodes are built (small HTML), open/close happens in place, big objects/arrays come 300
children at a time, the right-click menu still gets the node's value. Pretty: thousands of rows are
virtualized — few rows in the page, scrolling reaches the last line, Find counts and reaches every match."""
import http.server, json, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
NESTED = {"returnCode": "200", "result": {"applications": [{"id": i, "code": "APP%06d" % i, "customer": {"name": "Nguyễn Văn %d" % i, "addresses": [{"city": "HCM"}] * 2}} for i in range(2000)], "meta": {"page": 1}}}
ARRAY = [{"i": i, "v": "value %d" % i} for i in range(20000)]
B = {'/nested': json.dumps(NESTED, ensure_ascii=False).encode(), '/array': json.dumps(ARRAY).encode()}
class Srv(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        b = B[self.path]; self.send_response(200); self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
def free():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-big-') as tmp:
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
            page.wait_for_function("!!(window.__AEW && window.AEWResponseTree && window.AEWVirtualCode)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            def send(path):
                js("u=>{const t=__AEW.T(); t.req.method='GET'; t.req.url=u; t.view='pretty'; __AEW.renderAll();}", 'http://127.0.0.1:%d%s' % (sp, path))
                page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=30000); page.wait_for_timeout(400)
            node = lambda key: "[...document.querySelectorAll('#resTreeRoot .tnode')].find(n=>n.querySelector(':scope>.tval-wrap .tkey')?.textContent===%s)" % json.dumps(key)
            # ---------------- Tree
            send('/nested')
            page.click('#resPanel .viewsel [data-view="tree"]'); page.wait_for_selector('#resTreeRoot')
            assert js("document.getElementById('resTreeRoot').innerHTML.length") < 50000             # was ~20 MB for this payload
            js("document.getElementById('resTreeRoot').__mark=1")
            js("(%s).querySelector(':scope>.tarrow').click()" % node('applications:'))               # depth 2 → closed by default
            assert js("document.getElementById('resTreeRoot').__mark") == 1                           # opened in place, no re-render
            assert js("(%s).querySelectorAll(':scope>.tkids>.tnode').length" % node('applications:')) == 300
            assert js("(%s).querySelector(':scope>.tval-wrap .thint').textContent" % node('applications:')) == '[2,000]'
            page.click('#resTreeRoot [data-tree-next]'); assert js("(%s).querySelectorAll(':scope>.tkids>.tnode').length" % node('applications:')) == 600
            page.click('#resTreeRoot [data-tree-all]'); assert js("(%s).querySelectorAll(':scope>.tkids>.tnode').length" % node('applications:')) == 2000
            # closing and re-opening keeps what was built; the state is remembered across views
            js("(%s).querySelector(':scope>.tarrow').click()" % node('applications:')); assert js("(%s).classList.contains('collapsed')" % node('applications:'))
            js("(%s).querySelector(':scope>.tarrow').click()" % node('applications:'))
            page.click('#resPanel .viewsel [data-view="raw"]'); page.click('#resPanel .viewsel [data-view="tree"]'); page.wait_for_selector('#resTreeRoot')
            assert not js("(%s).classList.contains('collapsed')" % node('applications:'))
            # right-click: the value is supplied for Copy value / Create variable / Add assertion
            target = "[...document.querySelectorAll('#resTreeRoot .tval-wrap')].find(w=>w.dataset.resPath==='$.result.meta')"
            js("(%s).querySelector(':scope>.tarrow')?.click()" % node('meta:'))
            page.locator('#resTreeRoot .tval-wrap[data-res-path="$.result.meta"]').click(button='right')
            assert json.loads(js("(%s).getAttribute('data-res-value')" % target)) == {"page": 1}
            assert page.locator('.menu [data-rtm="copy-value"]').count() == 1
            page.keyboard.press('Escape'); js("document.querySelectorAll('.menu').forEach(m=>m.remove())")
            # ---------------- Pretty, 80 000 lines
            send('/array')
            page.click('#resPanel .viewsel [data-view="pretty"]'); page.wait_for_selector('#resPanel [data-code-all]')
            page.evaluate("setTimeout(()=>document.querySelector('#resPanel [data-code-all]').click(),0)"); page.wait_for_timeout(2500)
            code = "document.querySelector('#resPanel .code')"
            assert js("AEWVirtualCode.isVirtual(%s) && AEWVirtualCode.texts(%s).length" % (code, code)) == 80002
            assert js("document.querySelectorAll('#resPanel .code .cl').length") < 1500
            # scroll to the very end: the last line is there
            js("(()=>{const c=%s; c.scrollTop=c.scrollHeight;})()" % code); page.wait_for_timeout(600)
            js("(()=>{const c=%s; c.scrollTop=c.scrollHeight;})()" % code); page.wait_for_timeout(600)
            assert js("[...document.querySelectorAll('#resPanel .code .cl .no')].some(n=>n.textContent==='80002')")
            # scrolling stays smooth: wheel scrolling has no long frames, and a far jump (scrollbar drag)
            # shows rows on the very first frame — no blank flash
            js("(()=>{const c=%s; c.scrollTop=0;})()" % code); page.wait_for_timeout(300)
            box = page.locator('#resPanel .code').bounding_box(); page.mouse.move(box['x'] + 200, box['y'] + 100)
            js("()=>{window.__f=[]; let last=performance.now(); const loop=t=>{window.__f.push(t-last); last=t; if(window.__rec) requestAnimationFrame(loop)}; window.__rec=true; requestAnimationFrame(loop);}")
            for _ in range(80):
                page.mouse.wheel(0, 120); page.wait_for_timeout(16)
            js("window.__rec=false")
            frames = sorted(js("window.__f.slice(2)"))
            assert frames and max(frames) < 120 and frames[int(len(frames) * .95)] < 40, frames[-5:]
            jumps = js("""async()=>{const c=%s; const out=[];
                for(const frac of [0.5,0.9,0.25,1]){ c.scrollTop=c.scrollHeight*frac; await new Promise(r=>requestAnimationFrame(r));
                  const r=c.getBoundingClientRect(); const el=document.elementFromPoint(r.left+120, r.top+r.height/2); out.push(!!(el&&el.closest('.cl'))); }
                return out}""" % code)
            assert all(jumps), jumps
            # Find counts every match and brings the current one into the page
            js("(()=>{const c=%s; c.scrollTop=0;})()" % code); page.wait_for_timeout(300)
            js("AEWResponseFind.open()"); page.fill('.aew-find input', '"value 19999"'); page.wait_for_timeout(500)
            assert page.text_content('.aew-find-count') == '1 of 1', page.text_content('.aew-find-count')
            assert js("CSS.highlights.get('aew-find-current')?.size") == 1                            # the far row was revealed
            page.fill('.aew-find input', 'value 1999'); page.wait_for_timeout(500)
            n = js("AEWResponseFind.state().count"); assert n == 11, n                                 # value 1999 and 19990–19999
            page.keyboard.press('Enter'); page.keyboard.press('Enter'); page.wait_for_timeout(300)
            assert js("AEWResponseFind.state().index") == 2 and js("CSS.highlights.get('aew-find-current')?.size") == 1
            page.keyboard.press('Escape')
            assert not errors, errors
            print('response big views: ok')
            br.close()
    finally:
        proc.terminate(); srv.shutdown()
