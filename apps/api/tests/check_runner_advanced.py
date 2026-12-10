#!/usr/bin/env python3
"""V12 Runner › Advanced settings (Postman parity), end to end in the served app:
variables set by a test script reach the next request during the run (script bridge), Keep variable values
on/off, Run without stored cookies, Save cookies after run on/off, Stop run if an error occurs, Persist
responses on/off, Turn off logs during run."""
import http.server, json, pathlib, shutil, socket, sqlite3, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""

class Echo(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, code, obj, extra=None):
        body = json.dumps(obj).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body)))
        for k, v in (extra or {}).items(): self.send_header(k, v)
        self.end_headers(); self.wfile.write(body)
    def do_POST(self):
        self.rfile.read(int(self.headers.get('Content-Length') or 0))
        if self.path.startswith('/login'):
            return self._send(200, {'token': 'T123'}, {'Set-Cookie': 'sid=abc; Path=/'})
        self._send(404, {})
    def do_GET(self):
        self._send(200, {'auth': self.headers.get('Authorization') or '', 'cookie': self.headers.get('Cookie') or '', 'path': self.path})

def free_port():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-runner-adv-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    eport = free_port(); echo = http.server.ThreadingHTTPServer(('127.0.0.1', eport), Echo)
    threading.Thread(target=echo.serve_forever, daemon=True).start()
    E = 'http://127.0.0.1:%d' % eport
    port = free_port(); base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1400, 'height': 950})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('dialog', lambda d: d.accept())
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function('window.__AEW && window.AEWRunnerAdvanced && window.AEWRunnerConsole', timeout=20000)
            api = lambda js, arg=None: page.evaluate(js, arg)
            api("""E => { const a=__AEW, s=a.state, env=s.env; const list=s.envs[env]||(s.envs[env]=[]);
                const set=(k,v)=>{const f=list.find(x=>x.k===k); if(f){f.v=v;f.on=true}else list.unshift({on:true,k,v,d:''})};
                set('base',E); set('token','OLD');
                const req=(id,name,method,path,extra)=>Object.assign({id,name,req:Object.assign({name,method,url:'{{base}}'+path,params:[{on:true,k:'',v:'',d:''}],
                  headers:[{on:true,k:'',v:'',d:''}],auth:{type:'none'},body:{mode:'none',raw:'',lang:'json',form:[],urlenc:[]},tests:'',preRequest:'',settings:{}},extra||{})});
                s.collections.push({id:'cAdv',name:'Adv run',open:true,items:[
                  req('r0','Cookie probe','GET','/probe',{tests:"pm.test('probe',()=>pm.response.to.have.status(200));"}),
                  req('r1','Login','POST','/login',{tests:"const j=pm.response.json(); pm.environment.set('token', j.token); console.log('got', j.token); pm.test('login ok',()=>pm.response.to.have.status(200));"}),
                  req('r2','Me','GET','/me',{headers:[{on:true,k:'Authorization',v:'Bearer {{token}}',d:''}],
                     preRequest:"pm.variables.set('n','42'); console.log('pre ran');",
                     tests:"const j=pm.response.json(); pm.test('auth chained',()=>pm.expect(j.auth).to.eql('Bearer T123')); pm.test('cookie from login',()=>pm.expect(j.cookie).to.include('sid=abc'));"}),
                  req('r3','Local var','GET','/q?n={{n}}',{tests:"pm.test('local var',()=>pm.expect(pm.response.json().path).to.eql('/q?n=42'));"}),
                ]});
                a.renderAll(); a.queueSave&&a.queueSave(0); }""", E)
            def open_runner():
                page.click('[data-left-panel="collections"]'); page.wait_for_timeout(200)
                page.evaluate("document.querySelector('[data-run=\"cAdv\"]').click()")
                page.wait_for_selector('#advToggle')
                if not page.locator('.ra-block').count():
                    page.click('#advToggle'); page.wait_for_selector('.ra-block')
            def set_opts(**kw):
                for k, v in kw.items():
                    box = page.locator('[data-ra-opt="%s"]' % k)
                    if box.is_checked() != v: box.click()
            def run_and_wait():
                page.click('#runStartBtn')
                page.wait_for_function("(()=>{const t=__AEW.state.tabs.find(t=>t.id===__AEW.state.active);return t.kind==='run-results'&&t.runId})()", timeout=10000)
                rid = api("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).runId")
                for _ in range(200):
                    d = api("id=>fetch('/api/run/'+id).then(r=>r.json())", rid)
                    if d['status'] != 'running': break
                    time.sleep(.1)
                page.wait_for_timeout(600)          # pump applies kept variables after the run
                return rid, d
            env_token = lambda: api("(()=>{const s=__AEW.state;return (s.envs[s.env].find(x=>x.k==='token')||{}).v})()")
            jar = lambda: api("fetch('/api/cookies').then(r=>r.json()).then(d=>d.cookies.map(c=>c.name+'='+c.value))")

            # ---- the panel ----------------------------------------------------------------
            open_runner()
            labels = page.eval_on_selector_all('.ra-opt', 'e=>e.map(x=>[x.textContent.trim(), x.querySelector("input").checked])')
            assert labels == [['Persist responses for a session', True], ['Turn off logs during run', False], ['Stop run if an error occurs', False],
                              ['Keep variable values', True], ['Run collection without using stored cookies', False], ['Save cookies after collection run', True]], labels
            page.hover('.ra-opt >> nth=3 >> .ra-info'); page.wait_for_selector('.ra-tip')
            assert 'pm.environment.set' in page.text_content('.ra-tip')
            if SHOTS: page.locator('.rr-adv').screenshot(path=str(SHOTS / 'runner-advanced.png'))

            # ---- A: defaults — chaining works, variables kept, cookies saved ------------------
            rid, d = run_and_wait()
            items = {x['name']: x for x in d['items']}
            assert d['status'] == 'done' and len(d['items']) == 4, d['status']
            assert [t['ok'] for t in items['Me']['scriptResults']] == [True, True], items['Me']['scriptResults']   # token + cookie chained
            assert items['Local var']['scriptResults'][0]['ok'], items['Local var']['scriptResults']                  # pm.variables in pre-request
            assert any(l['text'] == 'got T123' for l in items['Login']['scriptLogs'])
            assert any(l['text'] == 'pre ran' and l['phase'] == 'pre-request' for l in items['Me']['scriptLogs'])
            assert env_token() == 'T123', env_token()                                                                  # Keep variable values
            assert 'sid=abc' in jar(), jar()                                                                           # Save cookies
            # results tab shows the bridged test results (no re-run)
            page.wait_for_selector('[data-rv-console]'); page.click('[data-rv-console]'); page.wait_for_selector('.rx-entry')
            assert '2/2 tests' in page.locator('.rx-entry').nth(2).text_content()

            # ---- B: keep variable values OFF — chaining still works, env untouched -----------
            api("(()=>{const s=__AEW.state;s.envs[s.env].find(x=>x.k==='token').v='OLD'})()")
            open_runner(); set_opts(keepVariableValues=False)
            rid, d = run_and_wait()
            items = {x['name']: x for x in d['items']}
            assert all(t['ok'] for t in items['Me']['scriptResults'])
            assert env_token() == 'OLD', env_token()
            # stored cookie (sid=abc) is sent by the first request when stored cookies are used
            assert 'sid=abc' in json.loads(items['Cookie probe']['body'])['cookie']

            # ---- C: without stored cookies + don't save cookies ------------------------------
            api("fetch('/api/cookies',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clear:true})})")
            api("fetch('/api/cookies',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({domain:'127.0.0.1',path:'/',name:'stored',value:'1'})})")
            open_runner(); set_opts(noStoredCookies=True, saveCookies=False)
            rid, d = run_and_wait()
            items = {x['name']: x for x in d['items']}
            assert json.loads(items['Cookie probe']['body'])['cookie'] == '', items['Cookie probe']['body']        # empty jar at start
            assert 'sid=abc' in json.loads(items['Me']['body'])['cookie']                                        # run-scoped cookies still flow
            assert jar() == ['stored=1'], jar()                                                                  # nothing saved
            set_opts(noStoredCookies=False, saveCookies=True) if page.locator('.ra-block').count() else None

            # ---- D: stop run if an error occurs ------------------------------------------------
            api("(()=>{const c=__AEW.state.collections.find(c=>c.id==='cAdv'); c.items[1].req.url='http://127.0.0.1:9/dead';})()")
            open_runner(); set_opts(stopOnError=True, noStoredCookies=False, saveCookies=True)
            rid, d = run_and_wait()
            assert d['status'] == 'stopped' and len(d['items']) == 2, (d['status'], len(d['items']))
            assert d.get('stopReason'), d.get('stopReason')
            api("(()=>{const c=__AEW.state.collections.find(c=>c.id==='cAdv'); c.items[1].req.url='{{base}}/login';})()")

            # ---- E: persist responses OFF + logs OFF ----------------------------------------------
            api("fetch('/api/console').then(r=>r.json()).then(d=>window.__lastConsole=d.last)")
            open_runner(); set_opts(stopOnError=False, persistResponses=False, disableLogs=True)
            rid, d = run_and_wait()
            items = {x['name']: x for x in d['items']}
            assert items['Login']['body'] and items['Login']['scriptLogs'] == [] and items['Login'].get('logsDisabled')
            con = sqlite3.connect(p / 'workspace.db')
            bodies = [r[0] for r in con.execute("SELECT res_body FROM run_items WHERE run_id = ?", (rid,))]
            con.close()
            assert len(bodies) == 4 and all(b == '' for b in bodies), bodies                                     # not persisted
            new_console = api("fetch('/api/console?after='+window.__lastConsole).then(r=>r.json()).then(d=>d.entries.filter(e=>String(e.url||'').includes('127.0.0.1:%d')).length)" % eport)
            assert new_console == 0, new_console                                                                 # no request log
            # options are remembered for the next runner
            open_runner()
            assert page.locator('[data-ra-opt="persistResponses"]').is_checked() is False
            assert not errors, errors
            print('runner advanced: ok')
            br.close()
    finally:
        proc.terminate(); echo.shutdown()
