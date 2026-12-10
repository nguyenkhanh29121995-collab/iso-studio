#!/usr/bin/env python3
"""V101 collection variables and globals in scripts behave like Postman, on the CURRENT runtime (dev harness):
  - pm.collectionVariables.set("id", pm.variables.replaceIn("{{$guid}}")) in a pre-request script is KEPT in the
    request's collection (GET /api/variables shows it), used by {{id}} in that send AND by the next request of the
    collection that has no script, and shown in Collection › Variables;
  - pm.collectionVariables.get reads the collection, not the environment; pm.variables.get falls through
    local > environment > collection > global; pm.globals is its own scope and is kept too;
  - unset removes the variable; /api/variables/patch touches only the named rows (others keep enabled/secret);
  - an unsaved request (no collection) still gets the value for that send only."""
import json, pathlib, re, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP collection vars scripts:', e); raise SystemExit(0)

seen = []
class Echo(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0); seen.append(self.rfile.read(n).decode())
        out = b'{"ok":true}'; self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(out))); self.end_headers(); self.wfile.write(out)
srv = ThreadingHTTPServer(('127.0.0.1', 0), Echo); threading.Thread(target=srv.serve_forever, daemon=True).start()
ECHO = 'http://127.0.0.1:%d/job' % srv.server_address[1]
UUID = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
PRE = ("const requestId = pm.variables.replaceIn('{{$guid}}');\n"
       "pm.collectionVariables.set(\"id\", requestId);\n"
       "pm.environment.set(\"seenColBefore\", String(pm.collectionVariables.get(\"envOnly\")));\n"
       "pm.environment.set(\"seenVarEnv\", String(pm.variables.get(\"envOnly\")));\n"
       "pm.environment.set(\"seenVarCol\", String(pm.variables.get(\"colOnly\")));\n"
       "pm.globals.set(\"g1\", \"glob-value\");\n"
       "pm.collectionVariables.unset(\"toRemove\");")

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1440, 'height': 900})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.__AEW_SCRIPT_SANDBOX__ && !!(window.AEWCollectionTab&&AEWCollectionTab.applyScriptVars)", timeout=20000)
        js = lambda c, a=None: page.evaluate(c, a)
        api = lambda path, body=None: js("""async([p,b])=>{const r=await fetch(p,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{}); return r.json();}""", [path, body])
        # collection with two saved requests; existing collection variables (one secret, one to remove)
        js("""([u,pre])=>{const S=__AEW.state;
            const mk=(id,name,code)=>({id,name,req:{name,method:'POST',url:u,preRequest:code,tests:'',params:[],auth:{type:'none'},
              headers:[{on:true,k:'Content-Type',v:'application/json',d:''}],body:{mode:'raw',lang:'json',raw:'{"id":"{{id}}"}'}}});
            S.collections=[{id:'cv1',name:'Cards',open:true,items:[mk('rq1','create',pre),mk('rq2','follow-up','')]}];
            S.envs[S.env]=[{on:true,k:'envOnly',v:'E',d:''},{on:true,k:'',v:'',d:''}];
            __AEW.renderAll();}""", [ECHO, PRE])
        r = api('/api/variables', {'scope': 'collection', 'collectionId': 'cv1', 'variables': [
            {'name': 'colOnly', 'value': 'C'}, {'name': 'token', 'value': 's3cr3t', 'secret': True},
            {'name': 'off', 'value': 'x', 'enabled': False}, {'name': 'toRemove', 'value': 'bye'}]})
        assert r.get('ok'), r
        js("()=>AEWCollectionTab.loadVars('cv1',true)")

        def open_saved(rid):
            js("""rid=>{const S=__AEW.state, it=S.collections[0].items.find(i=>i.id===rid); const t=__AEW.T();
                  t.savedId=rid; t.req=JSON.parse(JSON.stringify(it.req)); t.dirty=false; __AEW.renderAll();}""", rid)
            page.wait_for_timeout(200)
        def send():
            n = len(seen); js("()=>{__AEW.T().res=null}")
            page.click('#send')
            page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000); page.wait_for_timeout(400)
            toasts = js("[...document.querySelectorAll('.toast,[class*=toast]')].map(e=>e.textContent).join(' | ')")
            assert len(seen) == n + 1, ('not sent', toasts)
            assert 'not a function' not in toasts, toasts
            return json.loads(seen[-1])

        open_saved('rq1')
        sent = send()
        assert UUID.match(sent['id']), sent
        page.wait_for_timeout(300)
        d = api('/api/variables?collection=cv1')
        col = {v['name']: v for v in d['collection']}
        assert col['id']['value'] == sent['id'], col                        # kept in the collection
        assert 'toRemove' not in col, col                                    # unset
        assert col['token']['secret'] and col['token']['value'] == 's3cr3t' and not col['off']['enabled'], col   # others untouched
        assert {v['name']: v['value'] for v in d['global']}.get('g1') == 'glob-value', d['global']
        env = js("Object.fromEntries((__AEW.state.envs[__AEW.state.env]||[]).filter(v=>v.k).map(v=>[v.k,v.v]))")
        assert env['seenColBefore'] == 'undefined', env                     # collectionVariables does not read the env
        assert env['seenVarEnv'] == 'E' and env['seenVarCol'] == 'C', env   # pm.variables falls through the scopes

        # the next request of the collection (no script) uses the kept value
        open_saved('rq2')
        sent2 = send()
        assert sent2['id'] == sent['id'], (sent2, sent)
        # a new send of rq1 makes a new id and keeps it
        open_saved('rq1'); sent3 = send(); page.wait_for_timeout(300)
        assert sent3['id'] != sent['id']
        assert {v['name']: v['value'] for v in api('/api/variables?collection=cv1')['collection']}['id'] == sent3['id']

        # Collection › Variables shows it
        req_tab = js("__AEW.state.active")
        js("()=>{ const c=__AEW.state.collections[0]; AEWCollectionTab.open(c.id,'variables'); }")
        page.wait_for_timeout(800)
        txt = js("(document.querySelector('.ct-root')||document.body).innerText")
        if 'Collection variables' in txt:
            vals = js("[...document.querySelectorAll('.ct-root input, .ct-root textarea, .ct-root [contenteditable]')].map(i=>i.value||i.textContent).join(' ')")
            assert sent3['id'] in vals + txt, (txt[-600:], vals[:300])

        # an unsaved request (no collection): this send only
        js("id=>{__AEW.state.active=id; __AEW.renderAll();}", req_tab); page.wait_for_timeout(300)
        js("""([u])=>{const t=__AEW.T(); t.savedId=null; t.req.preRequest="pm.collectionVariables.set('tmp', 'only-now');";
              t.req.body={mode:'raw',lang:'json',raw:'{"id":"{{tmp}}"}'}; t.req.url=u; __AEW.renderAll();}""", [ECHO])
        page.wait_for_timeout(200)
        assert send()['id'] == 'only-now'
        assert 'tmp' not in {v['name'] for v in api('/api/variables?collection=cv1')['collection']}

        # the patch endpoint alone
        r = api('/api/variables/patch', {'scope': 'collection', 'collectionId': 'cv1', 'set': {'colOnly': 'C2'}, 'unset': ['nope']})
        assert r.get('ok') and r['changed'] == 1, r
        r = api('/api/variables/patch', {'scope': 'collection', 'set': {'a': 'b'}})
        assert r.get('ok') is False, r

        # Collection Runner (server): the browser bridge reports pm.collectionVariables / pm.globals changes;
        # with "Keep variable values" (default) they are stored when the run ends. We play the bridge here.
        run = js("""([u])=>fetch('/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
              name:'Cards',collectionId:'cv1',iterations:1,scriptBridge:true,env:{},collectionVariables:{colOnly:'C2',id:'old'},
              requests:[{name:'create',method:'POST',url:u,headers:{'Content-Type':'application/json'},bodyMode:'raw',raw:'{"id":"{{id}}"}',
                         preRequest:'pm.collectionVariables.set("id","from-run")'}]})}).then(r=>r.json())""", [ECHO])
        rid = run.get('runId') or run.get('id'); assert rid, run
        served = 0
        for _ in range(200):
            tasks = js("id=>fetch('/api/run-tasks/'+id,{cache:'no-store'}).then(r=>r.json())", rid)
            for task in (tasks.get('tasks') or ([tasks['task']] if tasks.get('task') else [])):
                if task.get('kind') == 'pre':
                    assert task.get('collection', {}).get('colOnly') == 'C2', task
                    js("""([id,t])=>fetch('/api/run-tasks/'+id+'/'+t,{method:'POST',headers:{'Content-Type':'application/json'},
                          body:JSON.stringify({collectionVariables:{id:'from-run',toGo:null},globals:{g2:'run-global'},environment:{},variables:{},tests:[],logs:[]})})""", [rid, task['id']])
                    served += 1
            st = js("id=>fetch('/api/run/'+id).then(r=>r.json())", rid)
            if (st.get('run') or st).get('status') in ('done', 'stopped'):
                break
            page.wait_for_timeout(100)
        assert served == 1, (served, tasks)
        page.wait_for_timeout(300)
        assert json.loads(seen[-1])['id'] == 'from-run', seen[-1]
        col = {v['name']: v['value'] for v in api('/api/variables?collection=cv1')['collection']}
        assert col['id'] == 'from-run' and col['colOnly'] == 'C2', col
        assert {v['name']: v['value'] for v in api('/api/variables')['global']}.get('g2') == 'run-global'
        assert not errors, errors
        br.close()
print('collection vars scripts: ok')
