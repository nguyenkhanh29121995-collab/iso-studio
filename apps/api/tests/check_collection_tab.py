#!/usr/bin/env python3
"""V12–V16 Collection tab (Postman-style): Documentation editor + Changelog with field diffs; opening from the sidebar, Overview (description, counts, pinned
environments + default, recent changes), Authorization inherited by requests (Send + Runner), collection
Scripts (Send + Runner), collection Variables (precedence env > collection), Runs list, persistence."""
import http.server, json, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""

class Echo(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        body = json.dumps({'auth': self.headers.get('Authorization') or '', 'path': self.path}).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body)))
        self.end_headers(); self.wfile.write(body)

def free_port():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-coltab-') as tmp:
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
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1500, 'height': 950})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('dialog', lambda d: d.accept())
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function('window.__AEW && window.AEWCollectionTab && __AEW.newSpecialTab', timeout=20000)
            js = lambda code, arg=None: page.evaluate(code, arg)
            js("""E => { const a=__AEW, s=a.state; s.envs['DEV']=[{on:true,k:'base',v:E,d:''},{on:true,k:'tok',v:'ABC',d:''}];
                s.envs['UAT']=[{on:true,k:'base',v:E,d:''},{on:true,k:'tok',v:'UAT1',d:''}]; s.env='UAT';
                const req=(id,name,path,auth,extra)=>Object.assign({id,name,req:Object.assign({name,method:'GET',url:'{{base}}'+path,params:[{on:true,k:'',v:'',d:''}],
                  headers:[{on:true,k:'',v:'',d:''}],auth:{type:auth},body:{mode:'none',raw:'',lang:'json',form:[],urlenc:[]},tests:'',preRequest:'',settings:{}},extra||{})});
                s.collections.push({id:'cT',name:'LosMasterAPI',open:false,items:[
                  req('q1','Echo','/me?x={{colVar}}','inherit',{tests:"pm.test('own test',()=>pm.response.to.have.status(200));"}),
                  {id:'f1',name:'Folder A',folder:true,open:true,req:{name:'Folder A'},items:[req('q2','No auth','/plain','none')]}]});
                a.renderAll(); a.saveNow(); }""", E)
            page.wait_for_timeout(800)
            # ---- open from the sidebar ---------------------------------------------------------
            if js("__AEW.state.side!=='collections' || !!document.querySelector('.sidebar.collapsed')"):
                page.click('[data-left-panel="collections"]'); page.wait_for_timeout(200)
            page.dblclick('#sideBody [data-col="cT"]:not([data-open]):not([data-folder]) .name')
            page.wait_for_selector('.ct-root')
            assert js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).kind") == 'collection'
            assert page.locator('#tabstrip .rtab.active .tname').text_content().strip() == 'LosMasterAPI'
            assert page.eval_on_selector_all('.ct-tab', 'e=>e.map(x=>x.textContent.trim())') == ['Overview', 'Documentation', 'Authorization', 'Scripts', 'Variables', 'Runs', 'Changelog']
            # double click opens the page; a single click only expands / collapses
            assert not js("document.querySelector('#sideBody .inline-name, #sideBody input.rename')")   # no inline rename
            js("document.querySelectorAll('.menu').forEach(m=>m.remove())")
            # clicking the row opens (expands) but never closes; the chevron toggles
            ROW = '#sideBody [data-col="cT"]:not([data-open]):not([data-folder])'
            is_open = lambda: js("__AEW.state.collections.find(c=>c.id==='cT').open")
            tabs_before = js("__AEW.state.tabs.length")
            if is_open():
                page.click(ROW + ' .caret'); page.wait_for_timeout(600)
            assert is_open() is False
            page.click(ROW + ' .name'); page.wait_for_timeout(600)
            assert is_open() is True and js("__AEW.state.tabs.length") == tabs_before          # expanded, no tab opened
            page.click(ROW + ' .name'); page.wait_for_timeout(600)
            assert is_open() is True                                                            # stays open
            page.click(ROW + ' .caret'); page.wait_for_timeout(600)
            assert is_open() is False                                                           # chevron closes
            page.click(ROW + ' .caret'); page.wait_for_timeout(600)
            assert is_open() is True
            # double-clicking the chevron = two toggles; it must not open the collection page
            tabs_now = js("__AEW.state.tabs.length"); active_now = js("__AEW.state.active"); open_now = is_open()
            page.dblclick(ROW + ' .caret'); page.wait_for_timeout(700)
            assert js("__AEW.state.tabs.length") == tabs_now and js("__AEW.state.active") == active_now, 'chevron double-click opened the page'
            assert is_open() == open_now                                                        # toggled twice
            assert not js("!!document.querySelector('#sideBody input.inline-name, #sideBody .inline-name input')")
            # the chevron box does not move when hovered or toggled (only the arrow rotates)
            box = lambda: js("(()=>{const c=document.querySelector('" + ROW.replace("'", "\\'") + " .caret').getBoundingClientRect(); return [Math.round(c.left),Math.round(c.top),Math.round(c.width)]})()")
            b_open = box(); page.hover(ROW + ' .caret'); page.wait_for_timeout(200); b_hover = box()
            assert b_open == b_hover, (b_open, b_hover)
            assert js("getComputedStyle(document.querySelector('" + ROW.replace("'", "\\'") + " .caret')).transform") in ('none', '')
            # right-click menu offers the collection page sections
            page.click('#sideBody [data-col="cT"]:not([data-open]):not([data-folder]) .name', button='right'); page.wait_for_selector('.menu [data-ct-menu-open]')
            assert page.eval_on_selector_all('.menu [data-ct-menu-open]', 'e=>e.map(x=>x.textContent)') == ['Overview', 'Documentation', 'Runs', 'Changelog']
            page.click('.menu [data-ct-menu-sec="runs"]'); page.wait_for_selector('.rn')
            assert js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).ctab") == 'runs' and page.locator('.menu').count() == 0
            page.click('.ct-tab[data-ct-tab="overview"]'); page.wait_for_selector('.kpis')
            # bigger chevrons in the tree
            assert js("document.querySelector('#sideBody .node .caret').getBoundingClientRect().width") >= 16
            kpis = page.eval_on_selector_all('.kpi', 'e=>e.map(x=>x.querySelector(".kpi-l").textContent+"="+x.querySelector(".kpi-v").textContent.trim())')
            assert kpis[:2] == ['Requests=2', 'Folders=1'] and [k.split('=')[0] for k in kpis] == ['Requests', 'Folders', 'Last run', 'Pass rate', 'Avg. response', 'Variables'], kpis
            # the KPI strip spans the full content width, above both columns
            assert js("(()=>{const k=document.querySelector('.kpis').getBoundingClientRect(), g=document.querySelector('.ov-grid').getBoundingClientRect(); return Math.abs(k.width-g.width)<2 && k.bottom<=g.top})()")
            # two balanced columns: main + side rail, cards aligned at the top
            geo = js("(()=>{const m=document.querySelector('.ov-main').getBoundingClientRect(), s=document.querySelector('.ov-side').getBoundingClientRect(); return [m.left<s.left, Math.abs(m.top-s.top)<2, m.width>s.width]})()")
            assert geo == [True, True, True], geo
            # ---- description ---------------------------------------------------------------------
            page.click('[data-ct-doc-edit="collection"]'); page.wait_for_selector('.md-ed [data-md-input]')
            ta = page.locator('.md-ed [data-md-input]')
            ta.fill('# LOS API\nUse UAT first.\n- token in `tok`\n\n| Env | Base |\n| --- | --- |\n| UAT | uat-los |')
            # toolbar + shortcuts: select "UAT" and make it bold with Ctrl+B
            js("(()=>{const ta=document.querySelector('.md-ed [data-md-input]'); const i=ta.value.indexOf('UAT'); ta.focus(); ta.setSelectionRange(i,i+3);})()")
            page.keyboard.press('Control+b')
            assert '**UAT**' in ta.input_value()
            page.wait_for_timeout(200)
            assert page.locator('.md-ed .md-preview strong').text_content() == 'UAT'                 # live preview
            assert page.locator('.md-ed .md-preview table td').count() == 2
            page.click('.md-ed [data-md-mode="preview"]'); assert not ta.is_visible()
            page.click('.md-ed [data-md-mode="split"]')
            page.click('.md-ed [data-md-save]')
            assert page.locator('.ov-desc h1').text_content() == 'LOS API' and page.locator('.ov-desc strong').text_content() == 'UAT'
            assert page.locator('.ov-desc ul li').count() == 1 and page.locator('.ov-desc table').count() == 1
            # ---- pinned environments + default ---------------------------------------------------
            page.click('[data-ct-pin-menu]'); page.click('.ct-menu [data-ct-pin="DEV"]')
            page.click('[data-ct-pin-menu]'); page.click('.ct-menu [data-ct-pin="UAT"]')
            envs = page.eval_on_selector_all('.ct-env', 'e=>e.map(x=>x.textContent.replace(/\\s+/g," ").trim())')
            assert envs[0].startswith('DEV DEFAULT') and envs[1].startswith('UAT'), envs
            # ---- authorization -------------------------------------------------------------------
            page.click('.ct-tab[data-ct-tab="auth"]')
            # pick through the app's own dropdown (it reports the choice with jQuery .trigger('change'),
            # which a native listener never received — choosing a type used to do nothing)
            page.click('.ct-root .cselect-btn'); page.click('.cselect-opt[data-value="bearer"]')
            page.wait_for_selector('[data-ct-auth="token"]', timeout=3000)
            assert js("__AEW.state.collections.find(c=>c.id==='cT').auth.type") == 'bearer'
            assert 'Bearer Token' in page.text_content('.ct-root .cselect-btn')
            page.fill('[data-ct-auth="token"]', '{{tok}}')
            assert '1 of 2 inherit' in page.text_content('.au-reqs .card-h')
            prev = page.text_content('[data-au-preview]')
            assert 'Authorization:' in prev and 'Bearer' in prev and 'UAT1' not in prev, prev        # masked by default
            page.click('[data-au-reveal]'); assert 'Bearer UAT1' in page.text_content('[data-au-preview]')   # resolved from the active env
            if SHOTS: page.screenshot(path=str(SHOTS / 'collection-auth.png'))
            # per-request switch: inherit, then back to No Auth
            page.click('[data-au-set="q2"]'); page.wait_for_function("document.querySelector('.au-reqs .card-h').textContent.includes('2 of 2')")
            page.click('[data-au-set="q2"]'); page.wait_for_function("document.querySelector('.au-reqs .card-h').textContent.includes('1 of 2')")
            assert js("__AEW.state.collections.find(c=>c.id==='cT').items[1].items[0].req.auth.type") == 'none'
            # the page header and tabs never scroll; the body does
            top0 = js("document.querySelector('.ct-tabs').getBoundingClientRect().top")
            js("document.querySelector('.ct-body').scrollTop=400"); page.wait_for_timeout(50)
            assert js("document.querySelector('.ct-tabs').getBoundingClientRect().top") == top0
            assert js("document.getElementById('specialPane').scrollTop") == 0
            # ---- scripts -------------------------------------------------------------------------
            page.click('.ct-tab[data-ct-tab="scripts"]')
            page.fill('[data-ct-script-code="pre"]', "pm.variables.set('fromCol','1');")
            assert page.locator('.sc-snip').count() >= 5
            # same editor as a request's Scripts tab: syntax colours + pm.* suggestions while typing
            ta = page.locator('[data-ct-script-code="pre"]')
            ta.click(); page.keyboard.press('End'); page.keyboard.press('Enter'); page.keyboard.type('pm.envi')
            page.wait_for_selector('.sugg', timeout=3000)
            assert 'pm.environment.set' in page.text_content('.sugg'), page.text_content('.sugg')
            page.keyboard.press('Escape')
            assert page.locator('.sc-ed .hl span').count() > 0                                      # highlighted
            assert page.evaluate("getComputedStyle(document.querySelector('.sc-ed textarea')).fontFamily") == page.evaluate("getComputedStyle(document.querySelector('.editor textarea.raw')).fontFamily")
            page.fill('[data-ct-script-code="pre"]', "pm.variables.set('fromCol','1');")
            page.click('[data-ct-script="post"]')
            page.click('.sc-snip:has-text("Status code is 200")')
            assert 'pm.response.to.have.status(200)' in page.input_value('[data-ct-script-code="post"]')
            if SHOTS: page.screenshot(path=str(SHOTS / 'collection-scripts.png'))
            page.fill('[data-ct-script-code="post"]', "pm.test('collection test', () => pm.expect(pm.response.code).to.eql(200));")
            # ---- variables -----------------------------------------------------------------------
            page.click('.ct-tab[data-ct-tab="variables"]'); page.wait_for_selector('[data-ct-var="0"] [data-ct-var-f="name"]')
            page.fill('[data-ct-var="0"] [data-ct-var-f="name"]', 'colVar'); page.fill('[data-ct-var="0"] [data-ct-var-f="value"]', '42')
            page.click('[data-ct-vars-save]'); page.wait_for_function("document.querySelector('[data-ct-vars-save]') && document.querySelector('[data-ct-vars-save]').disabled", timeout=5000)
            saved = js("fetch('/api/variables?collection=cT').then(r=>r.json()).then(d=>d.collection.map(v=>v.name+'='+v.value))")
            assert saved == ['colVar=42'], saved
            page.wait_for_selector('.vr-table [data-ct-var="0"] .vr-use .ct-chip')
            assert page.text_content('.vr-table [data-ct-var="0"] .vr-use') == '1 use'                # {{colVar}} in the Echo URL
            page.click('[data-vr-secret="0"]'); assert page.get_attribute('[data-ct-var="0"] [data-ct-var-f="value"]', 'type') == 'password'
            page.click('[data-vr-secret="0"]'); assert page.is_disabled('[data-ct-vars-save]') is False
            page.click('[data-vr-discard]'); page.wait_for_function("document.querySelector('[data-ct-vars-save]').disabled")
            page.wait_for_timeout(900)
            if SHOTS: page.screenshot(path=str(SHOTS / 'collection-variables.png'))
            # ---- Send: opening a request switches to the default env; inherit auth + collection var + scripts
            page.click('#sideBody [data-open="q1"]'); page.wait_for_timeout(300)
            # the collection page must disappear when a request tab is active (it used to stay painted underneath)
            assert js("getComputedStyle(document.getElementById('specialPane')).display") == 'none'
            assert js("document.querySelector('.ct-root') ? document.querySelector('.ct-root').getBoundingClientRect().height : 0") == 0
            assert js("__AEW.state.env") == 'DEV', js("__AEW.state.env")
            hdr = js("(()=>{const s=document.getElementById('envSel'); return s? (s.tagName==='SELECT'? s.value : s.textContent) : 'DEV'})()")
            assert 'DEV' in hdr, hdr                                                   # header picker follows
            page.click('#reqTabs [data-rt="auth"]')
            assert 'Inherit auth from parent' in page.text_content('#authType') and 'LosMasterAPI' in page.text_content('#reqPanel')
            inh = page.text_content('#reqPanel .ct-inherit')
            assert 'Bearer Token' in inh and '{{tok}}' in inh and 'Authorization: Bearer' in inh, inh
            page.click('#send')
            page.wait_for_function("(()=>{const t=__AEW.state.tabs.find(t=>t.id===__AEW.state.active);return t.res&&!t.loading&&t.tests&&t.tests.length})()", timeout=10000)
            res = json.loads(js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).res.text"))
            assert res['auth'] == 'Bearer ABC' and res['path'] == '/me?x=42', res
            tests = js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).tests.map(x=>x.name+':'+x.ok)")
            assert tests[:2] == ['collection test:true', 'own test:true'], tests
            # environment wins over collection variable
            js("__AEW.state.envs.DEV.push({on:true,k:'colVar',v:'envwins',d:''})")
            page.click('#send'); page.wait_for_timeout(1500)
            assert json.loads(js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).res.text"))['path'] == '/me?x=envwins'
            js("__AEW.state.envs.DEV=__AEW.state.envs.DEV.filter(v=>v.k!=='colVar')")
            # "No Auth" request does not inherit
            page.click('#sideBody [data-open="q2"]'); page.wait_for_timeout(200); page.click('#send'); page.wait_for_timeout(1500)
            assert json.loads(js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).res.text"))['auth'] == ''
            # ---- Runner uses the same collection settings ------------------------------------------
            page.evaluate("document.querySelector('[data-run=\"cT\"]').click()"); page.wait_for_selector('#runStartBtn')
            page.click('#runStartBtn')
            page.wait_for_function("(()=>{const t=__AEW.state.tabs.find(t=>t.id===__AEW.state.active);return t.kind==='run-results'&&t.runId})()")
            rid = js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).runId")
            for _ in range(100):
                d = js("id=>fetch('/api/run/'+id).then(r=>r.json())", rid)
                if d['status'] != 'running': break
                time.sleep(.1)
            echo_item = next(x for x in d['items'] if x['name'] == 'Echo')
            body = json.loads(echo_item['body'])
            assert body['auth'] == 'Bearer ABC' and body['path'] == '/me?x=42', body
            assert [t['name'] for t in echo_item['scriptResults']] == ['collection test', 'own test'], echo_item['scriptResults']
            # ---- Runs tab + recent changes ---------------------------------------------------------
            page.dblclick('#sideBody [data-col="cT"]:not([data-open]):not([data-folder]) .name'); page.wait_for_selector('.ct-root')
            page.click('.ct-tab[data-ct-tab="runs"]'); page.wait_for_selector('.rn-table tbody tr')
            # visible again with a definite height: the body scrolls inside the pane
            assert js("getComputedStyle(document.getElementById('specialPane')).display") != 'none'
            assert js("document.querySelector('.ct-body').getBoundingClientRect().height") > 200
            assert page.eval_on_selector_all('.rn-views button', 'e=>e.map(x=>x.textContent.replace(/\\d+/g,"").trim())') == ['Functional', 'Scheduled', 'Performance']
            heads = page.eval_on_selector_all('.rn-table th', 'e=>e.map(x=>x.textContent)')
            assert heads == ['Status', 'Start time', 'Source', 'Duration', 'All tests', 'Passed', 'Failed', 'Skipped', 'Avg. Resp. Time', 'Run by', 'Comments'], heads
            assert page.locator('.rn-table tbody tr').count() == 1
            row = page.text_content('.rn-table tbody tr')
            assert 'Passed' in row and 'Runner' in row and 'DEV' in row and 'smoke' in row, row
            # table spans the page
            assert js("document.querySelector('.rn-table-wrap').getBoundingClientRect().width > document.querySelector('.ct-root').getBoundingClientRect().width*0.85")
            # filters
            # filters use the app's own themed dropdown (no unstyled native list)
            assert page.locator('.rn-filter .cselect-btn').count() == 4
            page.locator('.rn-filter:has([data-rn-filter="status"]) .cselect-btn').click()
            page.click('.cselect-menu.open .cselect-opt[data-value="failed"]'); page.wait_for_selector('.rn-empty.small')
            page.click('.rn-empty [data-rn-clear]'); page.wait_for_selector('.rn-table tbody tr')
            # comment: editing it does not open the run
            tabs_before = js("__AEW.state.tabs.length")
            page.click('.rn-table tbody tr [data-rn-comment]'); page.fill('.rn-comment-input', 'baseline after deploy'); page.keyboard.press('Enter')
            page.wait_for_function("document.querySelector('.rn-comment-text') && document.querySelector('.rn-comment-text').textContent==='baseline after deploy'", timeout=5000)
            assert js("__AEW.state.tabs.length") == tabs_before
            assert js("fetch('/api/runs?collection=cT').then(r=>r.json()).then(d=>d.runs[0].comment)") == 'baseline after deploy'
            # Scheduled: monitor card + monitor runs land here (monitor runs now carry the collection id)
            js("fetch('/api/monitors',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Nightly',collectionId:'cT',intervalSeconds:3600,environment:'DEV',enabled:true})})")
            page.wait_for_timeout(400)
            page.click('[data-rn-view="scheduled"]'); page.wait_for_selector('.rn-mon')
            assert 'Nightly' in page.text_content('.rn-mon') and 'Every 1 hour' in page.text_content('.rn-mon')
            page.click('[data-rn-mon-run]')
            page.wait_for_function("document.querySelectorAll('.rn-table tbody tr').length===1", timeout=15000)
            assert 'monitor' in page.text_content('.rn-table tbody tr').lower()
            page.click('.rn-switch'); page.wait_for_timeout(600)
            assert js("fetch('/api/monitors').then(r=>r.json()).then(d=>d.monitors.find(m=>m.name==='Nightly').enabled)") == 0
            # Performance: a performance run shows up only here, with its own columns
            js("E=>fetch('/api/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'performance',name:'LosMasterAPI',collectionId:'cT',environmentName:'DEV',virtualUsers:2,durationSeconds:1,env:{base:E},requests:[{name:'Echo',method:'GET',url:E+'/perf',headers:{},bodyMode:'none'}]})})", E)
            page.wait_for_timeout(3500)
            page.click('[data-rn-view="performance"]'); page.wait_for_selector('.rn-table tbody tr', timeout=8000)
            ph = page.eval_on_selector_all('.rn-table th', 'e=>e.map(x=>x.textContent)')
            assert ph[:4] == ['Status', 'Start time', 'Virtual users', 'Duration'], ph
            prow = page.text_content('.rn-table tbody tr')
            assert 'Passed' in prow and '2' in prow and '0.0%' in prow and ' ms' in prow, prow
            if SHOTS: page.screenshot(path=str(SHOTS / 'collection-runs-performance.png'))
            page.click('[data-rn-view="functional"]'); page.wait_for_selector('.rn-table tbody tr')
            assert page.locator('.rn-table tbody tr').count() == 1                      # monitor + perf runs not mixed in
            if SHOTS: page.screenshot(path=str(SHOTS / 'collection-runs.png'))
            page.click('.ct-tab[data-ct-tab="overview"]')
            page.wait_for_selector('.ov-chart .ov-bar', timeout=8000)
            assert page.locator('.ov-chart .ov-bar.ok').count() >= 1
            assert 'Passed' in page.text_content('.kpi >> nth=2') and page.text_content('.kpi >> nth=3 >> .kpi-v').strip().endswith('%')
            js("(()=>{const c=__AEW.state.collections.find(c=>c.id==='cT'); c.items[0].name='Echo renamed'; c.items[0].req.name='Echo renamed'; __AEW.saveNow();})()")
            js("(()=>{const c=__AEW.state.collections.find(c=>c.id==='cT'); c.items[1].items[0].req.url='{{base}}/plain/v2'; c.items[1].items[0].req.headers=[{on:true,k:'X-Trace',v:'1',d:''}]; __AEW.saveNow();})()")
            page.wait_for_timeout(800); page.click('.ct-tab[data-ct-tab="runs"]'); page.click('.ct-tab[data-ct-tab="overview"]')
            page.wait_for_function("document.querySelector('.ov-timeline') && document.querySelector('.ov-timeline').textContent.includes('Echo renamed')", timeout=5000)
            tl = page.text_content('.ov-timeline')
            assert 'Today' in tl and 'Echo renamed' in tl and 'No auth' in tl, tl
            if SHOTS: page.screenshot(path=str(SHOTS / 'collection-overview.png'), full_page=False)
            # ---- Changelog tab: filters + field-level diff ----------------------------------------
            page.click('.ct-tab[data-ct-tab="changelog"]'); page.wait_for_selector('.chg-item')
            item = page.locator('.chg-item', has_text='No auth').first
            assert 'URL' in item.text_content() and 'Headers' in item.text_content()
            assert 'smoke' in item.locator('.chg-line').text_content() and 'edited' in item.locator('.chg-line').text_content()
            assert '{{base}}/plain/v2' in item.locator('.chg-req').text_content() and 'Folder A' in item.locator('.chg-path').text_content()
            assert item.locator('.chg-avatar').text_content() == 'S'
            item.locator('[data-cl-toggle]').click(); page.wait_for_selector('.chg-diff')
            diff = page.text_content('.chg-diff')
            assert '{{base}}/plain' in diff and '{{base}}/plain/v2' in diff and 'X-Trace: 1' in diff, diff
            assert page.locator('.chg-diff .chg-del').first.text_content() == '{{base}}/plain'
            if SHOTS: page.screenshot(path=str(SHOTS / 'collection-changelog-diff.png'))
            # a request that is added and then only renamed shows up as "Renamed … from <old>"
            js("""(()=>{const c=__AEW.state.collections.find(c=>c.id==='cT'); c.items.push({id:'q3',name:'Draft',req:{name:'Draft',method:'POST',url:'{{base}}/draft',params:[],headers:[],auth:{type:'none'},body:{mode:'none'},tests:'',preRequest:'',settings:{}}}); __AEW.saveNow();})()""")
            page.wait_for_timeout(600)
            js("(()=>{const c=__AEW.state.collections.find(c=>c.id==='cT'); const q=c.items.find(i=>i.id==='q3'); q.name='Create draft'; q.req.name='Create draft'; __AEW.saveNow();})()")
            page.wait_for_timeout(600)
            page.click('[data-cl-filter="renamed"]'); page.wait_for_function("document.querySelectorAll('.chg-item').length===2&&document.querySelector('.chg-item').textContent.includes('Create draft')", timeout=5000)
            assert page.eval_on_selector_all('.chg-item s', 'e=>e.map(x=>x.textContent)') == ['Draft', 'Echo']
            page.click('[data-cl-filter="added"]'); page.wait_for_function("[...document.querySelectorAll('.chg-item')].some(x=>x.textContent.includes('added') && x.textContent.includes('Draft'))", timeout=5000)
            page.click('[data-cl-filter="all"]'); page.wait_for_selector('.chg-item')
            page.fill('[data-cl-q]', 'no auth'); page.wait_for_function("[...document.querySelectorAll('.chg-item')].every(x=>x.textContent.includes('No auth'))", timeout=5000)
            if SHOTS: page.screenshot(path=str(SHOTS / 'collection-changelog.png'))
            # ---- Documentation tab: TOC, per-request docs editor, example request --------------------
            # browser-copied headers on "No auth": a session cookie, a raw bearer token and lots of noise
            js("""(()=>{const q=__AEW.state.collections.find(c=>c.id==='cT').items[1].items[0];
                q.req.headers=[{on:true,k:'X-Trace',v:'1',d:''},{on:true,k:'Cookie',v:'PHPSESSID=abc123secret; ys-grid='+'x'.repeat(400),d:''},
                  {on:true,k:'Authorization',v:'Bearer realtoken1234567890',d:''}].concat(Array.from({length:9},(_,i)=>({on:true,k:'Sec-Fetch-'+i,v:'v'+i,d:''})));
                q.req.body={mode:'raw',lang:'json',raw:'{\\n  "appUid": "3828",\\n  "variables": {\\n    "saleDecision": "APPROVE",\\n    "amount": 1000\\n  }\\n}',form:[],urlenc:[]};
                __AEW.saveNow();})()""")
            page.wait_for_timeout(400)
            page.click('.ct-tab[data-ct-tab="docs"]'); page.wait_for_selector('.doc-req')
            na = page.locator('.doc-req', has_text='No auth').first
            assert 'abc123secret' not in na.text_content() and 'realtoken' not in na.text_content(), 'secrets visible in docs'
            assert 'Bearer ••••••••' in na.locator('.doc-code').text_content()
            assert na.locator('.doc-sens').count() == 2
            assert na.locator('.doc-kv-toggle').text_content() == 'Show 4 more'                     # 12 headers, 8 shown
            # syntax colours, not plain white text
            assert na.locator('.doc-code .dk-flag').count() > 3 and na.locator('.doc-code .dk-hname').count() > 3
            # --data-raw JSON: keys and values coloured differently
            keys = na.locator('.doc-code .dk-key').all_text_contents()
            assert '"appUid"' in keys and '"saleDecision"' in keys, keys
            assert '"APPROVE"' in na.locator('.doc-code .dk-str').all_text_contents() and na.locator('.doc-code .dk-num').all_text_contents() == ['1000']
            assert js("(()=>{const k=document.querySelector('.doc-code .dk-key'), v=document.querySelector('.doc-code .dk-str'); return getComputedStyle(k).color!==getComputedStyle(v).color})()")
            na.locator('[data-doc-reveal]').click()
            na = page.locator('.doc-req', has_text='No auth').first
            assert 'realtoken1234567890' in na.locator('.doc-code').text_content()
            assert na.locator('.doc-v.long').count() == 1                                            # revealed long cookie is clamped
            if SHOTS: na.scroll_into_view_if_needed(); page.wait_for_timeout(200); page.screenshot(path=str(SHOTS / 'collection-docs-headers.png'))
            na.locator('[data-doc-reveal]').click()
            toc = page.eval_on_selector_all('.doc-toc-row', 'e=>e.map(x=>x.textContent.replace(/\\s+/g," ").trim())')
            assert toc == ['Introduction', 'GETEcho renamed', 'Folder A', 'GETNo auth', 'POSTCreate draft'], toc
            assert 'Bearer' in page.text_content('.doc-req >> nth=0') and 'inherited from collection' in page.text_content('.doc-req >> nth=0')
            assert "curl --location --request GET '{{base}}/me?x={{colVar}}'" in page.text_content('.doc-req >> nth=0 >> .doc-code')
            # two columns: details left, example request/response right
            geo = js("(()=>{const a=document.querySelector('.doc-req .doc-left').getBoundingClientRect(), b=document.querySelector('.doc-req .doc-right').getBoundingClientRect(); return [a.right<=b.left, Math.abs(a.top-b.top)<4]})()")
            assert geo == [True, True], geo
            # {{variables}} in the URL are highlighted (defined → normal, unknown → missing)
            assert page.locator('.doc-req >> nth=0 >> .doc-url .doc-var').count() == 2
            assert page.locator('.doc-req >> nth=0 >> .doc-url .doc-var.missing').count() == 0
            # HTTP view of the example request
            page.click('.doc-req >> nth=0 >> [data-doc-lang="http"]')
            http = page.text_content('.doc-req >> nth=0 >> .doc-code')
            assert http.startswith('GET /me?x={{colVar}} HTTP/1.1') and 'Authorization: Bearer {{tok}}' in http, http
            # example response = the request's last response from Response History (it was sent above)
            page.wait_for_function("document.querySelector('.doc-req [data-doc-example] .doc-status')", timeout=8000)
            assert page.text_content('.doc-req >> nth=0 >> .doc-status').strip().startswith('200')
            assert '"auth"' in page.text_content('.doc-req >> nth=0 >> [data-doc-example] pre')
            # never-sent request (loaded lazily when scrolled near): clear empty state
            sy = js("document.querySelector('[data-ct-doc-filter]').getBoundingClientRect().top")
            js("document.querySelector('.doc-main').scrollTop=1e6")
            assert js("document.querySelector('[data-ct-doc-filter]').getBoundingClientRect().top") == sy      # search stays pinned
            page.wait_for_function("[...document.querySelectorAll('[data-doc-example]')].some(e=>e.textContent.includes('No response yet'))", timeout=8000)
            page.locator('.doc-req >> nth=0 >> [data-ct-doc-edit="request"]').click(); page.wait_for_selector('.doc-req .md-ed')
            page.locator('.doc-req .md-ed [data-md-input]').fill('Returns the caller.')
            page.click('.doc-req .md-ed [data-md-cmd="ul"]')                                 # toolbar: bulleted list
            page.click('.doc-req .md-ed [data-md-save]')
            assert js("__AEW.state.collections.find(c=>c.id==='cT').items[0].req.description") == '- Returns the caller.'
            assert page.locator('.doc-req >> nth=0 >> .doc-desc li').text_content() == 'Returns the caller.'
            page.locator('[data-ct-doc-edit="folder"]').click(); page.locator('.doc-folder .md-ed [data-md-input]').fill('Endpoints without auth.')
            page.click('.doc-folder .md-ed [data-md-save]')
            page.fill('[data-ct-doc-filter]', 'no auth'); page.wait_for_timeout(400)
            assert page.locator('.doc-req').count() == 1
            if SHOTS:
                page.fill('[data-ct-doc-filter]', ''); page.wait_for_timeout(500)
                js("document.querySelector('.doc-main').scrollTop=0"); page.wait_for_timeout(300)
                page.screenshot(path=str(SHOTS / 'collection-docs.png'))
                js("document.querySelector('.doc-req').scrollIntoView()"); page.wait_for_timeout(500)
                page.screenshot(path=str(SHOTS / 'collection-docs-2.png'))
            page.wait_for_timeout(700)
            # ---- actions menu + keyboard shortcuts ---------------------------------------------------
            page.dblclick('#sideBody [data-col="cT"]:not([data-open]):not([data-folder]) .name'); page.wait_for_selector('.ct-root')
            js("document.activeElement && document.activeElement.blur()")
            page.keyboard.press('d'); page.wait_for_selector('.doc-req')
            assert js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).ctab") == 'docs'
            page.keyboard.press('c'); page.wait_for_selector('.chg')
            page.keyboard.press('o'); page.wait_for_selector('.kpis')
            page.keyboard.press('/')
            assert js("document.activeElement && document.activeElement.matches('[data-ct-filter]')")
            js("document.activeElement.blur()")
            page.keyboard.type('?'); page.wait_for_selector('#overlay.show #modal.ct-kbd-modal')        # the app's own dialog
            sheet = page.text_content('#modal.ct-kbd-modal')
            assert 'Run collection' in sheet and 'Documentation' in sheet and 'Add request' in sheet
            if SHOTS: page.screenshot(path=str(SHOTS / 'collection-shortcuts.png'))
            page.keyboard.press('Escape'); page.wait_for_function("!document.getElementById('overlay').classList.contains('show')", timeout=3000)
            # ⋯ menu lists every collection action with its shortcut
            page.click('[data-ct-more]'); page.wait_for_selector('.menu.ct-more-menu'); page.wait_for_timeout(150)
            assert page.locator('.menu.ct-more-menu').count() == 1                                      # survives the app's "close all menus" click
            labels = page.eval_on_selector_all('.ct-more-menu [data-ct-action] span:first-child', 'e=>e.map(x=>x.textContent)')
            assert labels[:3] == ['Add request', 'Add folder', 'Run collection'] and labels[-1] == 'Delete collection', labels
            if SHOTS: page.screenshot(path=str(SHOTS / 'collection-actions.png'))
            page.keyboard.press('Escape'); assert page.locator('.ct-more-menu').count() == 0
            # N opens a new draft request for this collection (saved into it on Save, like Postman)
            before = js("__AEW.state.tabs.length")
            js("document.activeElement && document.activeElement.blur()")
            page.keyboard.press('n'); page.wait_for_timeout(500)
            assert js("__AEW.state.tabs.length") == before + 1 and not js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).kind")
            # back to the collection tab; F2 renames, Escape cancels
            page.dblclick('#sideBody [data-col="cT"]:not([data-open]):not([data-folder]) .name'); page.wait_for_selector('.ct-root')
            js("document.activeElement && document.activeElement.blur()")
            page.keyboard.press('F2'); page.wait_for_selector('.ct-rename'); page.keyboard.press('Escape')
            # Ctrl+Enter opens the Runner for this collection
            js("document.activeElement && document.activeElement.blur()")
            page.keyboard.press('Control+Enter'); page.wait_for_timeout(400)
            assert js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).kind") == 'runner'
            # typing in a field never triggers single-key shortcuts
            page.dblclick('#sideBody [data-col="cT"]:not([data-open]):not([data-folder]) .name'); page.wait_for_selector('.kpis')
            page.click('[data-ct-filter]'); page.keyboard.type('docs')
            assert js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).ctab") == 'overview'
            page.fill('[data-ct-filter]', '')
            # ---- persisted across reload ----------------------------------------------------------
            page.wait_for_timeout(600); page.goto(base + '/')
            page.wait_for_function('window.__AEW && __AEW.state.collections.some(c=>c.id==="cT")', timeout=20000)
            c = js("(()=>{const c=__AEW.state.collections.find(c=>c.id==='cT');return {d:c.description,a:c.auth,p:c.preRequest,t:c.tests,pins:c.pinnedEnvs,def:c.defaultEnv,fd:c.folderDocs,rd:(c.items.find(i=>i.id==='q1')||{req:{}}).req.description}})()")
            assert c['fd'] == {'f1': 'Endpoints without auth.'} and c['rd'] == '- Returns the caller.', c
            assert c['d'].startswith('# LOS API') and c['a']['type'] == 'bearer' and c['a']['token'] == '{{tok}}', c
            assert 'fromCol' in c['p'] and 'collection test' in c['t'] and c['pins'] == ['DEV', 'UAT'] and c['def'] == 'DEV', c
            assert js("__AEW.state.tabs.some(t=>t.kind==='collection')"), 'collection tab restored'
            assert not errors, errors
            print('collection tab: ok')
            br.close()
    finally:
        proc.terminate(); echo.shutdown()
