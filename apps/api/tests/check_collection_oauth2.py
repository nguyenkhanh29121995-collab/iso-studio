#!/usr/bin/env python3
"""V51 collection Authorization offers OAuth 2.0 like a request does: token URL / grant type / client
id+secret / scope (with {{variables}}), "Get new access token", and every request set to Inherit sends
Authorization: Bearer <token>. The Postman export carries the OAuth 2.0 settings."""
import http.server, json, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.parse, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
token_calls, seen_auth = [], []
class IdP(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get('Content-Length') or 0)).decode()
        form = dict(urllib.parse.parse_qsl(raw)); token_calls.append({'form': form, 'auth': self.headers.get('Authorization')})
        body = json.dumps({'access_token': 'tok-123', 'token_type': 'Bearer', 'expires_in': 3600, 'refresh_token': 'r-1'}).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        seen_auth.append(self.headers.get('Authorization'))
        self.send_response(200); self.send_header('Content-Length', '2'); self.end_headers(); self.wfile.write(b'ok')
def free():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-oauth-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    ip = free(); idp = http.server.ThreadingHTTPServer(('127.0.0.1', ip), IdP); threading.Thread(target=idp.serve_forever, daemon=True).start()
    port = free(); base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); ctx = br.new_context(accept_downloads=True, viewport={'width': 1440, 'height': 900}); page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWCollectionTab)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            js("""h=>{const s=__AEW.state; const env=s.envs[s.env]||(s.envs[s.env]=[]); env.push({on:true,k:'idp',v:h,d:''},{on:true,k:'clientSecret',v:'s3cret',d:''});
                 const c=s.collections[0]; c.items.forEach(i=>{ if(i.req){ i.req.auth={type:'inherit'}; i.req.url=h+'/api/thing'; i.req.method='GET'; } }); __AEW.renderAll(); __AEW.saveNow();}""", 'http://127.0.0.1:%d' % ip)
            page.wait_for_timeout(600)
            cid = js("__AEW.state.collections[0].id")
            js("c=>AEWCollectionTab.open(c,'auth')", cid); page.wait_for_selector('.au-grid')
            opts = js("[...document.querySelectorAll('[data-ct-auth=type] option')].map(o=>o.textContent)")
            assert 'OAuth 2.0' in opts, opts
            page.click('.au-type .cselect-btn'); page.click('.cselect-menu.open .cselect-opt[data-value="oauth2"]')
            page.wait_for_selector('[data-ct-auth="tokenUrl"]')
            page.fill('[data-ct-auth="tokenUrl"]', '{{idp}}/oauth/token')
            page.fill('[data-ct-auth="clientId"]', 'aew-client')
            page.fill('[data-ct-auth="clientSecret"]', '{{clientSecret}}')
            page.fill('[data-ct-auth="scope"]', 'read write')
            page.wait_for_timeout(300)
            page.click('[data-au-fetch]')
            page.wait_for_function("(document.querySelector('[data-au-fetch-status]')||{}).textContent?.includes('Token fetched')", timeout=10000)
            call = token_calls[-1]
            sent = dict(call['form']); auth_hdr = call['auth'] or ''
            assert sent.get('grant_type') == 'client_credentials' and sent.get('scope') == 'read write', call
            assert sent.get('client_id') == 'aew-client' or 'Basic' in auth_hdr, call                  # creds sent (body or basic)
            assert 's3cret' in json.dumps(call) or 'Basic' in auth_hdr, 'client secret {{variable}} not resolved'
            auth = js("c=>__AEW.state.collections.find(x=>x.id===c).auth", cid)
            assert auth['type'] == 'oauth2' and auth['token'] == 'tok-123' and auth['refreshToken'] == 'r-1', auth
            page.click('[data-au-reveal]'); page.wait_for_timeout(200)
            assert 'Bearer tok-123' in page.text_content('[data-au-preview]')
            # a request that inherits sends the token
            page.evaluate("document.querySelectorAll('#sideBody [data-open]')[0].click()"); page.wait_for_timeout(400)
            # the tab keeps its own copy of the request: make sure it inherits and points at the test server
            js("h=>{const t=__AEW.T(); t.req.auth={type:'inherit'}; t.req.url=h+'/api/thing'; t.req.method='GET'; __AEW.renderAll();}", 'http://127.0.0.1:%d' % ip)
            page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000)
            assert seen_auth and seen_auth[-1] == 'Bearer tok-123', seen_auth
            # Postman export carries the OAuth 2.0 settings
            js("c=>AEWCollectionTab.open(c,'overview')", cid); page.wait_for_selector('.ct-root [data-ct-export]')
            with page.expect_download() as dl:
                page.click('.ct-root [data-ct-export]')
            data = json.loads(pathlib.Path(dl.value.path()).read_text())
            kv = {x['key']: x['value'] for x in data['auth']['oauth2']}
            assert data['auth']['type'] == 'oauth2' and kv['accessToken'] == 'tok-123' and kv['accessTokenUrl'] == '{{idp}}/oauth/token', data['auth']
            assert not errors, errors
            print('collection oauth2: ok')
            br.close()
    finally:
        proc.terminate(); idp.shutdown()
