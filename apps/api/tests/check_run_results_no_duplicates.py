#!/usr/bin/env python3
"""V77 a collection run's live result list must not repeat requests. Each API call is made once (the
server's run has exactly iterations × requests items); when the page's 500 ms poll took longer than 500 ms
(busy server), two polls asked from the same offset and both answers were appended — the same request
appeared several times in an iteration. The list now matches the server one-to-one."""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request, http.server
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
hits = []
class Srv(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        hits.append(self.path); time.sleep(0.15)
        b = b'{"ok":true}'; self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
def free():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]
ITER, REQS = 12, 2
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-run-') as tmp:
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
            # a busy server: every poll of the live run answers after 1.3 s (longer than the 500 ms interval)
            page.add_init_script("""(()=>{const o=XMLHttpRequest.prototype.open, s=XMLHttpRequest.prototype.send;
              XMLHttpRequest.prototype.open=function(m,u){ this.__u=String(u); return o.apply(this,arguments); };
              XMLHttpRequest.prototype.send=function(){ const a=arguments; if(/\\/api\\/run\\/[^?]+\\?from=/.test(this.__u)){ setTimeout(()=>s.apply(this,a),1300); return; } return s.apply(this,a); };})()""")
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.__AEW.newSpecialTab)", timeout=20000); page.wait_for_timeout(800)
            run = page.evaluate("""async([u,iters])=>{ const reqs=[{name:'A',method:'GET',url:u+'/a',headers:{},body:null},{name:'B',method:'GET',url:u+'/b',headers:{},body:null}];
                const r=await fetch('/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'dup test',iterations:iters,delayMs:0,env:{},data:null,requests:reqs})});
                const d=await r.json(); const A=window.__AEW; const tab=A.newSpecialTab('run-results',{runId:d.runId,rvFilter:'all',rvConsole:false,rvItems:[],rvSeen:0});
                A.state.tabs.push(tab); A.state.active=tab.id; A.renderAll(); return d.runId; }""", ['http://127.0.0.1:%d' % sp, ITER])
            page.wait_for_function("(()=>{const t=__AEW.T(); return t.rvItems.length>=%d && !t.rvPolling})()" % (ITER * REQS), timeout=90000, polling=500)
            page.wait_for_timeout(1500)
            items = page.evaluate("__AEW.T().rvItems.map(x=>x.iteration+':'+x.seq)")
            server = json.loads(urllib.request.urlopen(urllib.request.Request(base + '/api/run/' + run, headers={'Cookie': '; '.join('%s=%s' % (c['name'], c['value']) for c in page.context.cookies())})).read())
            assert len(hits) == ITER * REQS, len(hits)                                  # the API: each call made once
            assert len(server['items']) == ITER * REQS, len(server['items'])
            assert len(items) == len(set(items)) == ITER * REQS, (len(items), len(set(items)))   # the list: no repeats
            rows = page.evaluate("document.querySelectorAll('.rv-list .rv-row, .rv-list [data-rv-open]').length")
            print('run results: ok — %d calls, %d items, %d rows shown' % (len(hits), len(items), rows))
            assert not errors, errors
            br.close()
    finally:
        proc.terminate(); srv.shutdown()
