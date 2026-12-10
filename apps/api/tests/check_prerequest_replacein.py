#!/usr/bin/env python3
"""V99 the exact pre-request script users copy from Postman:
    const requestId = pm.variables.replaceIn('{{$guid}}');
    pm.collectionVariables.set("id", requestId);
must work (and {{id}} in the body must not be refused as "unresolved" before the script ran) on the CURRENT runtime (dev harness) both in the worker sandbox and in the in-page fallback that runs
when the sandbox is missing (an old cached script-sandbox.js): no 'replaceIn is not a function', {{id}} in the
body is the generated UUID, and every send gets a new one."""
import json, pathlib, re, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP prerequest replaceIn:', e); raise SystemExit(0)

seen = []
class Echo(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0); seen.append(self.rfile.read(n).decode())
        out = b'{"ok":true}'; self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(out))); self.end_headers(); self.wfile.write(out)
srv = ThreadingHTTPServer(('127.0.0.1', 0), Echo); threading.Thread(target=srv.serve_forever, daemon=True).start()
ECHO = 'http://127.0.0.1:%d/job' % srv.server_address[1]
UUID = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
SCRIPT = ("const requestId = pm.variables.replaceIn('{{$guid}}');\n"
          "pm.collectionVariables.set(\"id\", requestId);\n"
          "console.log(\"Generated requestId:\", requestId);")

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1440, 'height': 900})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.AEWDynamicVars && !!window.__AEW_SCRIPT_SANDBOX__", timeout=20000)
        js = lambda c, a=None: page.evaluate(c, a)
        js("""([u,code])=>{const t=__AEW.T(); t.req.method='POST'; t.req.url=u; t.req.preRequest=code;
              t.req.headers=[{on:true,k:'Content-Type',v:'application/json',d:''}];
              t.req.body={mode:'raw',lang:'json',raw:'{"id":"{{id}}","jobName":"AP_ONLINE_PRE_SCREENING_CARD"}'}; __AEW.renderAll();}""", [ECHO, SCRIPT])
        page.wait_for_timeout(300)

        def send():
            n = len(seen); js("()=>{__AEW.T().res=null}")
            page.click('#send')
            page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000); page.wait_for_timeout(300)
            assert len(seen) == n + 1, ('not sent', js("[...document.querySelectorAll('.toast,[class*=toast]')].map(e=>e.textContent).join(' | ')"))
            toasts = js("[...document.querySelectorAll('.toast,[class*=toast]')].map(e=>e.textContent).join(' | ')")
            assert 'not a function' not in toasts and 'Pre-request script' not in toasts, toasts

        for mode in ('sandbox', 'fallback'):
            if mode == 'fallback':                      # V102: the same pm, run in the page (no Worker)
                js("()=>{ window.__AEW_FORCE_INLINE_SANDBOX__=true; }")
            before = len(seen)
            send(); send()
            assert len(seen) == before + 2, (mode, seen)
            ids = [json.loads(b)['id'] for b in seen[-2:]]
            assert all(UUID.match(i) for i in ids) and ids[0] != ids[1], (mode, ids)
        js("()=>{ delete window.__AEW_FORCE_INLINE_SANDBOX__; }")
        # no sandbox at all: a clear message, no half-working second pm
        js("()=>{ window.__keptSandbox=window.__AEW_SCRIPT_SANDBOX__; delete window.__AEW_SCRIPT_SANDBOX__; __AEW.T().res=null; }")
        page.click('#send'); page.wait_for_timeout(800)
        toast = js("[...document.querySelectorAll('.toast,[class*=toast]')].map(e=>e.textContent).join(' | ')")
        assert 'sandbox did not load' in toast, toast
        js("()=>{ window.__AEW_SCRIPT_SANDBOX__=window.__keptSandbox; }")
        assert not errors, errors
        br.close()
print('prerequest replaceIn: ok (sandbox + fallback)')
