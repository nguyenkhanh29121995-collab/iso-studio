#!/usr/bin/env python3
"""V103 script APIs that were missing, on the CURRENT runtime (dev harness), Worker AND in-page mode:
pm.iterationData, pm.info (iteration, iterationCount, eventName, requestId), pm.execution.skipRequest() (pre-request
only; Send then sends nothing), pm.execution.setNextRequest() and postman.setNextRequest(), top-level await and
`await pm.sendRequest()`, pm.vault.get/set/unset (asks once in a themed dialog, remembered; "Don't allow" makes
it fail with a clear message). Collection Runner: setNextRequest jumps (B is never sent), skipRequest records a
skipped item that is not a failure, setNextRequest(null) stops the run."""
import json, pathlib, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP script apis v103:', e); raise SystemExit(0)

hits = []
class Echo(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _do(self):
        hits.append(self.path)
        out = json.dumps({'path': self.path}).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(out))); self.end_headers(); self.wfile.write(out)
    do_GET = do_POST = _do
srv = ThreadingHTTPServer(('127.0.0.1', 0), Echo); threading.Thread(target=srv.serve_forever, daemon=True).start()
ECHO = 'http://127.0.0.1:%d' % srv.server_address[1]

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1440, 'height': 900})
        native = []; page.on('dialog', lambda d: (native.append(d.message), d.dismiss()))
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.__AEW_SCRIPT_SANDBOX__ && !!window.AEWDialog", timeout=20000)
        js = lambda c, a=None: page.evaluate(c, a)
        run = lambda code, ctx, inline=False: js("""async([code,ctx,inline,echo])=>{ window.__AEW_FORCE_INLINE_SANDBOX__=inline;
            try{ return await window.__AEW_SCRIPT_SANDBOX__.run({code, timeoutMs:8000, maxRequests:5,
               context:Object.assign({request:{name:'Create',method:'GET',url:'https://h/',headers:[],body:{mode:'none'}},variables:{},environment:{echo},collectionVariables:{},globals:{}},ctx), applyContext:{}}); }
            finally{ delete window.__AEW_FORCE_INLINE_SANDBOX__; } }""", [code, ctx, inline, ECHO])

        CODE = r"""
pm.environment.set('row', pm.iterationData.get('user') + '/' + pm.iterationData.has('nope') + '/' + JSON.stringify(pm.iterationData.toObject()));
pm.environment.set('info', [pm.info.requestName, pm.info.requestId, pm.info.iteration, pm.info.iterationCount, pm.info.eventName].join('|'));
const res = await pm.sendRequest(pm.environment.get('echo') + '/awaited?u=' + pm.iterationData.get('user'));
pm.environment.set('awaited', res.json().path);
pm.execution.setNextRequest('Pay');
pm.execution.skipRequest();
"""
        for inline in (False, True):
            r = run(CODE, {'iterationData': {'user': 'an'}, 'iteration': 2, 'iterationCount': 5, 'eventName': 'prerequest', 'requestId': 'r9'}, inline)
            assert not r.get('error'), (inline, r.get('error'))
            env = r['environment']
            assert env['row'] == 'an/false/{"user":"an"}', env
            assert env['info'] == 'Create|r9|2|5|prerequest', env
            assert env['awaited'] == '/awaited?u=an', env
            assert r['skipRequest'] is True and r['nextRequestSet'] is True and r['nextRequest'] == 'Pay', r
        r = run("pm.execution.skipRequest()", {'eventName': 'test', 'response': {'status': 200, 'headers': {}, 'text': ''}})
        assert 'only works in a pre-request script' in (r.get('error') or ''), r
        r = run("postman.setNextRequest(null)", {})
        assert r['nextRequestSet'] is True and r['nextRequest'] is None, r

        # pm.vault: asks once, remembered; then get / set / unset
        js("()=>fetch('/api/secrets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'apiKey',value:'s3cret'})})")
        p = js("""()=>{ window.__vr = window.__AEW_SCRIPT_SANDBOX__.run({code:"pm.environment.set('k', await pm.vault.get('apiKey')); await pm.vault.set('made','v1'); pm.environment.set('m', await pm.vault.get('made')); await pm.vault.unset('made'); pm.environment.set('gone', String(await pm.vault.get('made')));",
              timeoutMs:1500, context:{variables:{},environment:{},collectionVariables:{},globals:{}}, applyContext:{}}); return true; }""")
        page.wait_for_selector('.aew-dlg', timeout=5000)
        assert 'Allow scripts to use your vault' in js("document.querySelector('.aew-dlg').textContent")
        page.wait_for_timeout(1800)                                   # longer than the script's 1.5 s limit: paused while asking
        assert js("document.querySelector('.aew-dlg .ok').textContent.trim()") == 'Allow'
        page.click('.aew-dlg .ok')
        r = js("window.__vr")
        assert not r.get('error'), r
        assert r['environment'] == {'k': 's3cret', 'm': 'v1', 'gone': 'undefined'}, r['environment']
        assert js("__AEW.state.ui.scriptVault") == 'allow'
        r = run("pm.environment.set('k', await pm.vault.get('apiKey'))", {})
        assert r['environment'] == {'k': 's3cret'} and not js("!!document.querySelector('.aew-dlg')"), r   # not asked again
        js("()=>{ __AEW.state.ui.scriptVault='deny'; }")
        r = run("await pm.vault.get('apiKey')", {})
        assert 'turned off' in (r.get('error') or ''), r

        # Send: skipRequest sends nothing
        js("""u=>{const t=__AEW.T(); t.req.method='GET'; t.req.url=u+'/skipped'; t.req.preRequest='pm.execution.skipRequest()'; __AEW.renderAll();}""", ECHO)
        n = len(hits); page.click('#send'); page.wait_for_timeout(1200)
        assert len(hits) == n and '/skipped' not in hits, hits
        assert 'skipRequest' in js("[...document.querySelectorAll('.toast,[class*=toast]')].map(e=>e.textContent).join(' ')")

        # Collection Runner: A jumps to C (B never sent), C is skipped, D is not reached (setNextRequest(null) in C)
        reqs = [{'name': n_, 'method': 'GET', 'url': ECHO + '/' + n_, 'headers': {}, 'bodyMode': 'none', 'preRequest': 'x'} for n_ in 'ABCD']
        run_ = js("rq=>fetch('/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Jump',iterations:1,scriptBridge:true,env:{},requests:rq})}).then(r=>r.json())", reqs)
        rid = run_.get('runId') or run_.get('id')
        answers = {'A': {'nextRequestSet': True, 'nextRequest': 'C'}, 'C': {'skipRequest': True, 'nextRequestSet': True, 'nextRequest': None}}
        served = []
        for _ in range(200):
            tasks = js("id=>fetch('/api/run-tasks/'+id,{cache:'no-store'}).then(r=>r.json())", rid)
            for task in (tasks.get('tasks') or ([tasks['task']] if tasks.get('task') else [])):
                served.append(task['name'])
                body = dict({'environment': {}, 'variables': {}, 'tests': [], 'logs': []}, **answers.get(task['name'], {}))
                js("([id,t,b])=>fetch('/api/run-tasks/'+id+'/'+t,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})", [rid, task['id'], body])
            st = js("id=>fetch('/api/run/'+id).then(r=>r.json())", rid)
            run_state = st.get('run') or st
            if run_state.get('status') in ('done', 'stopped'):
                break
            page.wait_for_timeout(100)
        assert served == ['A', 'C'], served
        runner_hits = [h for h in hits if h in ('/A', '/B', '/C', '/D')]
        assert runner_hits == ['/A'], runner_hits                    # B jumped over, C skipped, D never reached
        items = run_state.get('items') or []
        assert [i.get('name') for i in items] == ['A', 'C'] and items[1].get('skipped') is True, items
        assert run_state.get('status') == 'stopped', run_state.get('status')
        assert not native, native
        assert not errors, errors
        br.close()
print('script apis v103: ok')
