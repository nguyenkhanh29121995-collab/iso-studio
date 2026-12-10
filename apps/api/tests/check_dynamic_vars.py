#!/usr/bin/env python3
"""V98 Postman dynamic variables ({{$guid}}, {{$timestamp}}, {{$isoTimestamp}}, {{$randomInt}}, {{$randomEmail}}…)
on the CURRENT runtime (dev harness): resolved in URL / headers / body with a NEW value on every send, painted
as known in the URL bar, offered when typing {{$, available in scripts through pm.variables.replaceIn (while
pm.variables.get("$guid") stays undefined, as in Postman), resolved by the server-side Collection Runner, and
the browser and server lists name the same variables."""
import json, pathlib, re, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP dynamic vars:', e); raise SystemExit(0)
from app.services.dynamic_vars import GENERATORS
from app._legacy import substitute

# the two lists are the same
js_names = set(re.findall(r'^\s+(\$\w+): \[', (ROOT / 'frontend/public/dynamic-vars.js').read_text(encoding='utf-8'), re.M))
assert js_names == set(GENERATORS), (sorted(js_names ^ set(GENERATORS)))
assert len(js_names) >= 90, len(js_names)
for name in GENERATORS:                                            # every generator works on the server
    assert isinstance(GENERATORS[name](), str), name
UUID = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
a, b = substitute('{{$guid}}', {}), substitute('{{$guid}}', {})
assert UUID.match(a) and a != b, (a, b)
assert substitute('{{$guid}}', {'$guid': 'mine'}) == 'mine' and substitute('{{$unknown}}', {}) == '{{$unknown}}'

seen = []
class Echo(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _do(self):
        n = int(self.headers.get('Content-Length') or 0); body = self.rfile.read(n).decode() if n else ''
        seen.append({'path': self.path, 'h': self.headers.get('X-Req', ''), 'body': body})
        out = b'{"ok":true}'; self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(out))); self.end_headers(); self.wfile.write(out)
    do_GET = do_POST = _do
srv = ThreadingHTTPServer(('127.0.0.1', 0), Echo); threading.Thread(target=srv.serve_forever, daemon=True).start()
ECHO = 'http://127.0.0.1:%d' % srv.server_address[1]

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1440, 'height': 900})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.AEWDynamicVars", timeout=20000)
        js = lambda c, a=None: page.evaluate(c, a)
        js("""u=>{const t=__AEW.T(); t.req.method='POST'; t.req.url=u+'/x?id={{$guid}}&ts={{$timestamp}}&n={{$randomInt}}';
              t.req.headers=[{on:true,k:'X-Req',v:'{{$randomUUID}}',d:''},{on:true,k:'Content-Type',v:'application/json',d:''}];
              t.req.body={mode:'raw',lang:'json',raw:'{"email":"{{$randomEmail}}","at":"{{$isoTimestamp}}"}'}; __AEW.renderAll();}""", ECHO)
        page.wait_for_timeout(300)
        # the URL bar paints them as known (not red)
        cls = js("[...document.querySelectorAll('#urlHL span')].map(s=>s.className)")
        assert cls and all('v-ok' in c for c in cls), cls
        for _ in range(2):
            page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000); page.wait_for_timeout(300)
        assert len(seen) == 2, seen
        q = [dict(x.split('=', 1) for x in s['path'].split('?', 1)[1].split('&')) for s in seen]
        assert all(UUID.match(x['id']) for x in q) and q[0]['id'] != q[1]['id'], q
        assert all(x['ts'].isdigit() and len(x['ts']) == 10 for x in q) and all(0 <= int(x['n']) <= 1000 for x in q), q
        assert all(UUID.match(s['h']) for s in seen), [s['h'] for s in seen]
        bodies = [json.loads(s['body']) for s in seen]
        assert all('@' in x['email'] and x['at'].endswith('Z') for x in bodies), bodies
        assert '{{' not in json.dumps(seen)
        # typing {{$ suggests them
        js("()=>{const t=__AEW.T(); t.req.url=''; __AEW.renderAll();}")
        page.click('#url'); page.keyboard.type('https://x/{{$gu'); page.wait_for_selector('.sugg .srow', timeout=5000)
        rows = js("[...document.querySelectorAll('.sugg .srow .sk')].map(e=>e.textContent)")
        assert '{{$guid}}' in rows, rows
        page.keyboard.press('Enter'); page.wait_for_timeout(200)
        assert page.input_value('#url') == 'https://x/{{$guid}}', page.input_value('#url')
        # scripts: pm.variables.replaceIn resolves them; pm.variables.get("$guid") does not (as in Postman)
        out = js("""async()=>{ const r=await window.__AEW_SCRIPT_SANDBOX__.run({code:'pm.environment.set("rid", pm.variables.replaceIn("{{$guid}}")); pm.environment.set("two", pm.variables.replaceIn("{{$guid}}|{{$guid}}")); pm.environment.set("g", String(pm.variables.get("$guid"))); pm.environment.set("mix", pm.variables.replaceIn("{{base}}/{{$randomInt}}"));', context:{environment:{base:'http://h'}}}); return r; }""")
        env = out.get('environment') or {}
        assert UUID.match(env.get('rid', '')), out
        t1, t2 = env['two'].split('|'); assert t1 != t2 and UUID.match(t1), env
        assert env['g'] == 'undefined' and re.match(r'^http://h/\d+$', env['mix']), env
        assert not errors, errors
        br.close()

# the server-side Collection Runner resolves them too
from app import _legacy as L
spec = L.materialize({'url': ECHO + '/r?id={{$guid}}', 'headers': {'X-Req': '{{$randomUUID}}'}, 'raw': '{"e":"{{$randomEmail}}"}'}, {})
assert UUID.match(spec['url'].split('id=')[1]) and UUID.match(spec['headers']['X-Req']) and '@' in spec['raw'], spec
print('dynamic vars: ok (%d variables)' % len(js_names))
