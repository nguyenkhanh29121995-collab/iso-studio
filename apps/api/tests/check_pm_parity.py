#!/usr/bin/env python3
"""V102 one pm implementation: script-sandbox.js is the only place pm exists (the runtime's own in-page copies
were removed). The same script — scopes, replaceIn, tests/expect, response, request headers, console,
pm.sendRequest, cookies, info — gives the SAME result in a Worker and in the in-page mode used when Workers
cannot start, and the pm API surface is identical in both. Runtime source keeps no second pm."""
import json, pathlib, re, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP pm parity:', e); raise SystemExit(0)

runtime = (ROOT / 'frontend/src/runtime/workspaceRuntime.js').read_text(encoding='utf-8')
assert "new Function('pm'" not in runtime, 'the runtime must not run scripts with its own pm'
for gone in ('pmSendRequestAsync', 'pmCookiesCompat', 'fallbackKeep', 'function expectWrap'):
    assert gone not in runtime, gone

class Echo(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        out = json.dumps({'path': self.path, 'h': self.headers.get('X-T', '')}).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(out))); self.end_headers(); self.wfile.write(out)
srv = ThreadingHTTPServer(('127.0.0.1', 0), Echo); threading.Thread(target=srv.serve_forever, daemon=True).start()
ECHO = 'http://127.0.0.1:%d' % srv.server_address[1]

SCRIPT = r"""
pm.variables.set('local', 'L'); pm.environment.set('e2', 'E2'); pm.collectionVariables.set('c2', 'C2'); pm.globals.set('g2', 'G2');
pm.environment.unset('gone');
console.log('replace', pm.variables.replaceIn('{{local}}-{{env1}}-{{col1}}-{{glob1}}-{{c2}}-{{missing}}'));
console.log('get', pm.variables.get('env1'), pm.variables.get('col1'), pm.variables.get('glob1'), String(pm.variables.get('$guid')));
console.log('has', pm.variables.has('col1'), pm.collectionVariables.has('env1'), pm.environment.has('gone'));
console.log('obj', JSON.stringify(pm.collectionVariables.toObject()));
console.log('guid', /^[0-9a-f-]{36}$/.test(pm.variables.replaceIn('{{$guid}}')));
pm.test('status', () => pm.response.to.have.status(201));
pm.test('json', () => { const j = pm.response.json(); pm.expect(j.items).to.have.lengthOf(2); pm.expect(j.items[0]).to.deep.equal({a:1}); pm.expect(j.name).to.be.a('string').and.include('Ca'); });
pm.test('header', () => pm.expect(pm.response.headers.get('content-type')).to.include('json'));
pm.test('fails on purpose', () => pm.expect(1).to.equal(2));
pm.request.headers.add({key:'X-Added', value:'yes'});
console.log('info', pm.info.requestName, typeof pm.cookies.get);
pm.sendRequest({url: pm.environment.get('echo') + '/side?n={{local}}', header: {'X-T': 'tv'}}, (err, res) => {
  pm.test('sendRequest', () => { pm.expect(err).to.equal(null); pm.expect(res.json().path).to.equal('/side?n=L'); pm.expect(res.json().h).to.equal('tv'); });
  pm.environment.set('fromCallback', String(res.code));
});
"""

SURFACE = r"""(()=>{const keys=o=>Object.keys(o).sort().join(','); const out={};
  out.pm=keys(pm); ['variables','environment','collectionVariables','globals','response','request','cookies','info'].forEach(k=>{ if(pm[k]) out[k]=keys(pm[k]); });
  out.expect=Object.getOwnPropertyNames(pm.expect(1)).sort().join(','); console.log('SURFACE '+JSON.stringify(out)); })();"""

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page()
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.__AEW_SCRIPT_SANDBOX__", timeout=20000)

        def run(inline, code):
            return page.evaluate("""async([inline,code,echo])=>{
              window.__AEW_FORCE_INLINE_SANDBOX__=inline;
              try{ return await window.__AEW_SCRIPT_SANDBOX__.run({code, timeoutMs:8000, maxRequests:5, context:{
                request:{name:'Create card',method:'POST',url:'https://h/x',headers:[{on:true,k:'A',v:'1',d:''}],body:{mode:'raw',raw:'{}'}},
                response:{status:201,statusText:'Created',time:12,headers:{'content-type':'application/json'},text:'{"items":[{"a":1},{"b":2}],"name":"Cards"}'},
                responseBody:'{"items":[{"a":1},{"b":2}],"name":"Cards"}',responseCode:201,responseHeaders:{'content-type':'application/json'},responseTime:12,
                variables:{}, environment:{env1:'E1',gone:'x',echo}, collectionVariables:{col1:'C1'}, globals:{glob1:'G1'}, cookies:{sid:'1'}},
                applyContext:{} }); }
              finally{ delete window.__AEW_FORCE_INLINE_SANDBOX__; } }""", [inline, code, ECHO])

        w, i = run(False, SCRIPT), run(True, SCRIPT)
        assert w.get('mode') == 'worker' and i.get('mode') == 'inline', (w.get('mode'), i.get('mode'))
        norm = lambda r: json.dumps({k: r.get(k) for k in ('tests', 'logs', 'variables', 'environment', 'collectionVariables', 'globals', 'error')}, sort_keys=True)
        assert norm(w) == norm(i), (norm(w), norm(i))
        logs = {l['args'][0]: l['args'][1:] for l in w['logs']}
        assert logs['replace'] == ['L-E1-C1-G1-C2-{{missing}}'], logs['replace']
        assert logs['get'] == ['E1', 'C1', 'G1', 'undefined'], logs['get']
        assert logs['has'] == ['true', 'false', 'false'], logs['has']
        assert json.loads(logs['obj'][0]) == {'col1': 'C1', 'c2': 'C2'}, logs['obj']
        assert logs['guid'] == ['true'] and logs['info'] == ['Create card', 'function'], logs
        tests = {t['name']: t.get('ok', t.get('passed')) for t in w['tests']}
        assert tests == {'status': True, 'json': True, 'header': True, 'fails on purpose': False, 'sendRequest': True}, w['tests']
        assert w['environment'] == {'e2': 'E2', 'gone': None, 'fromCallback': '200'}, w['environment']
        assert w['collectionVariables'] == {'c2': 'C2'} and w['globals'] == {'g2': 'G2'} and w['variables'] == {'local': 'L'}, w
        assert any(h.get('k') == 'X-Added' or h.get('key') == 'X-Added' for h in (w['request'].get('headers') or [])), w['request']
        sw, si = run(False, SURFACE), run(True, SURFACE)
        assert sw['logs'] == si['logs'], (sw['logs'], si['logs'])
        surface = json.loads(sw['logs'][0]['args'][0][len('SURFACE '):])
        for k in ('replaceIn', 'get', 'set', 'has', 'unset', 'clear', 'toObject'):
            for scope in ('variables', 'environment', 'collectionVariables', 'globals'):
                assert k in surface[scope].split(','), (scope, k, surface[scope])
        assert not errors, errors
        br.close()
print('pm parity: ok (worker == in-page)')
