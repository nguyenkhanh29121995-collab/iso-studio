#!/usr/bin/env python3
"""V58 Tree view: a long value without spaces (a JSON array stored as a string, a token list…) used to run
off the right edge of the tree and was cut off with no horizontal scrollbar — the end of the value
was simply gone. It now wraps inside the tree; a long response is complete down to its last key."""
import http.server, json, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
NOSPACE = json.dumps(["FC_EVN", "FC_MIRAE_ASSET", "FC_FE_CREDIT", "FC_HD_SAISON", "FC_HOME_CREDIT", "FC_JACCS", "FC_TOYOTA",
                      "FC_SHB_FINANCE", "FC_VIETCREDIT", "FC_MCREDIT"] + ["BANK_%02d" % i for i in range(40)] + ["ENDMARKER"]).replace(' ', '')
JSON_IN_STRING = json.dumps([{"code": "LOAN_PURPOSE_%d" % i, "name": "Mua sắm thiết bị (laptop, điện thoại,…) %d" % i} for i in range(30)], ensure_ascii=False)
DOC = {"returnCode": "200", "result": {"creditInstitutionsPcb_label": NOSPACE, "loanPurposePersonalData": JSON_IN_STRING,
                                       **{"field%03d" % i: "v%d" % i for i in range(300)}, "LAST_KEY": "the end"}}
BODY = json.dumps(DOC, ensure_ascii=False).encode()
class Srv(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        self.send_response(200); self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Content-Length', str(len(BODY))); self.end_headers(); self.wfile.write(BODY)
def free():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-tree-') as tmp:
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
            page.wait_for_function("!!(window.__AEW && window.AEWAppFixes)", timeout=20000); page.wait_for_timeout(800)
            page.evaluate("u=>{const t=__AEW.T(); t.req.method='GET'; t.req.url=u; __AEW.renderAll();}", 'http://127.0.0.1:%d/app' % sp)
            page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000)
            page.click('#resPanel .viewsel [data-view="tree"]'); page.wait_for_selector('#resTreeRoot')
            page.evaluate("()=>{const a=document.querySelectorAll('#resTreeRoot .tnode.collapsed > .tarrow')[0]; if(a) a.click();}"); page.wait_for_timeout(500)
            # big objects show 300 children at a time (V59): show the rest
            if page.locator('#resTreeRoot [data-tree-all]').count(): page.click('#resTreeRoot [data-tree-all]'); page.wait_for_timeout(300)
            m = page.evaluate("""(()=>{const r=document.getElementById('resTreeRoot'), box=r.getBoundingClientRect();
                const out={};
                for(const [name,mark] of [['nospace','ENDMARKER'],['jsonInString','LOAN_PURPOSE_29']]){
                  const s=[...r.querySelectorAll('.j-s')].find(x=>x.textContent.includes(mark)); const rs=[...s.getClientRects()];
                  out[name]={right:Math.max(...rs.map(x=>x.right)), lines:rs.length};
                }
                out.treeRight=box.right; out.hScroll=r.scrollWidth>r.clientWidth; out.keys=[...r.querySelectorAll('.tkey')].map(k=>k.textContent).slice(-1)[0];
                return out})()""")
            for name in ('nospace', 'jsonInString'):
                assert m[name]['right'] <= m['treeRight'] + 1, (name, m)            # nothing runs off the edge
                assert m[name]['lines'] > 1, (name, m)                              # it wraps instead
            assert m['keys'] == 'LAST_KEY:', m                                      # complete to the end
            page.evaluate("document.getElementById('resTreeRoot').scrollTop=1e9"); page.wait_for_timeout(200)
            last = page.evaluate("(()=>{const r=document.getElementById('resTreeRoot'); const k=[...r.querySelectorAll('.tkey')].pop().getBoundingClientRect(), b=r.getBoundingClientRect(); return k.bottom<=b.bottom+1 && k.top>=b.top-1})()")
            assert last, 'the last key cannot be scrolled into view'
            assert not errors, errors
            print('tree long values: ok')
            br.close()
    finally:
        proc.terminate(); srv.shutdown()
