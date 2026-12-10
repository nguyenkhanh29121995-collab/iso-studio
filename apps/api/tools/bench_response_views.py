#!/usr/bin/env python3
"""Benchmark the response views on big payloads (V59).

    py tools/bench_response_views.py [--dist frontend-dist]

Measures (median of 3) for a 1.2 MB nested JSON and a 20 000-item array:
  tree_ms        switching to Tree               tree_kb   HTML the tree produced
  expand_ms      expanding a node with 2 000 children
  pretty_all_ms  Pretty → "Show all" (80 000 lines)
  scroll_ms      scrolling that Pretty view from top to bottom in 20 steps (layout/paint work)
"""
import argparse, http.server, json, pathlib, shutil, socket, statistics, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
NESTED = json.dumps({"returnCode": "200", "result": {"applications": [
    {"id": i, "code": "APP%06d" % i, "customer": {"name": "Nguyễn Văn %d" % i, "phone": "09%08d" % i, "addresses": [{"line": "Số %d" % j, "city": "HCM"} for j in range(3)]},
     "loanPurposePersonalData": json.dumps([{"code": "LOAN_PURPOSE_%d" % k, "name": "Mua sắm %d" % k} for k in range(6)], ensure_ascii=False),
     "flags": {"ekyc": i % 2 == 0, "pcb": None}} for i in range(2000)]}}, ensure_ascii=False).encode()
ARRAY = json.dumps([{"i": i, "v": "value %d" % i} for i in range(20000)]).encode()
class Srv(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        b = NESTED if self.path.startswith('/nested') else ARRAY
        self.send_response(200); self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
def free():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]
def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--dist', default=str(ROOT / 'frontend-dist')); ap.add_argument('--runs', type=int, default=3)
    args = ap.parse_args()
    tmp = pathlib.Path(tempfile.mkdtemp(prefix='aew-rv-'))
    shutil.copytree(ROOT / 'app', tmp / 'app', ignore=shutil.ignore_patterns('__pycache__')); shutil.copytree(ROOT / 'plugins', tmp / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, tmp / f)
    shutil.copytree(args.dist, tmp / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=tmp, capture_output=True, check=True, timeout=60)
    sp = free(); srv = http.server.ThreadingHTTPServer(('127.0.0.1', sp), Srv); threading.Thread(target=srv.serve_forever, daemon=True).start()
    port = free(); base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=tmp, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(150):
        try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
        except Exception: time.sleep(.1)
    rows = []
    try:
        with sync_playwright() as pw:
            for _ in range(args.runs):
                br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
                page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
                page.wait_for_function("!!(window.__AEW && window.AEWAppFixes)", timeout=20000); page.wait_for_timeout(800)
                send = lambda path: (page.evaluate("u=>{const t=__AEW.T(); t.req.method='GET'; t.req.url=u; t.view='pretty'; t.st='body'; __AEW.renderAll();}", 'http://127.0.0.1:%d%s' % (sp, path)),
                                     page.click('#send'), page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=30000), page.wait_for_timeout(600))
                timed = lambda js: page.evaluate("async()=>{const t0=performance.now(); %s; await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0))); return performance.now()-t0;}" % js)
                send('/nested')
                tree_ms = timed("document.querySelector('#resPanel .viewsel [data-view=\"tree\"]').click()")
                tree_kb = page.evaluate("Math.round(document.getElementById('resTreeRoot').innerHTML.length/1024)")
                # expand result → applications (2 000 children)
                page.evaluate("()=>{const a=[...document.querySelectorAll('#resTreeRoot .tarrow')].find(x=>x.closest('.tnode').querySelector(':scope>.tval-wrap .tkey')?.textContent==='result:'); if(a&&a.closest('.tnode').classList.contains('collapsed')) a.click();}")
                page.wait_for_timeout(300)
                expand_ms = timed("[...document.querySelectorAll('#resTreeRoot .tarrow')].find(x=>x.closest('.tnode').querySelector(':scope>.tval-wrap .tkey')?.textContent==='applications:').click()")
                send('/array')
                page.wait_for_selector('#resPanel [data-code-all]')
                pretty_all_ms = timed("document.querySelector('#resPanel [data-code-all]').click()")
                lines = page.evaluate("document.querySelectorAll('#resPanel .code .cl').length")
                scroll_ms = page.evaluate("""async()=>{const c=document.querySelector('#resPanel .code'); let s=c; while(s&&s.scrollHeight<=s.clientHeight+2) s=s.parentElement; const t0=performance.now();
                    for(let i=1;i<=20;i++){ s.scrollTop=s.scrollHeight*i/20; await new Promise(r=>requestAnimationFrame(r)); } return performance.now()-t0;}""")
                rows.append({'tree_ms': tree_ms, 'tree_kb': tree_kb, 'expand_ms': expand_ms, 'pretty_all_ms': pretty_all_ms, 'lines': lines, 'scroll_ms': scroll_ms})
                br.close()
    finally:
        proc.terminate(); srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
    med = {k: statistics.median(r[k] for r in rows) for k in rows[0]}
    print('payloads: nested %d KB, array %d KB' % (len(NESTED) // 1024, len(ARRAY) // 1024))
    print(json.dumps({k: round(v) for k, v in med.items()}))
if __name__ == '__main__':
    main()
