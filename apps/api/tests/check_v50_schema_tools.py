"""V50 Schema panel regression: request/response schema actions are functional in-browser."""
import json, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
MONACO_STUB = ('import{j as J}from"./' + entry + '";function E(p){return J.jsx("div",{className:"stub-monaco monaco-editor","data-theme":p.theme})}'
               'export default E;export{E as Editor,E as DiffEditor};export const loader={config(){}};export function useMonaco(){return null}')
checks = {}

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v50-schema-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT/'app', p/'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT/'plugins', p/'plugins')
    shutil.copytree(DIST, p/'frontend-dist')
    for f in ['app.py', 'postman-clone.html']:
        shutil.copy2(ROOT/f, p/f)
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=30)
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f'http://127.0.0.1:{port}'
    try:
        for _ in range(100):
            try:
                urllib.request.urlopen(base+'/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox']) if pathlib.Path('/usr/bin/chromium').exists() else pw.chromium.launch(args=['--no-sandbox'])
            ctx = browser.new_context(viewport={'width': 1600, 'height': 1000})
            pg = ctx.new_page(); errors=[]; pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.route('**/index-BD3M2ndz-*.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body=MONACO_STUB))
            pg.goto(base+'/api/ping')
            pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
            pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1200)
            sid = pg.evaluate("window.__AEW.T().savedId")
            checks['saved request exists'] = bool(sid)

            # Request schema panel.
            pg.evaluate("""(()=>{const t=window.__AEW.T();t.req.method='POST';t.req.body={mode:'raw',lang:'json',raw:JSON.stringify({name:'Ada',age:30,active:true,tags:['a']},null,2)};})()""")
            pg.click('#reqTabs [data-rt="schema"]'); pg.wait_for_selector('#aewRequestSchema')
            pg.click('#aewSchemaFromBody'); pg.wait_for_timeout(100)
            generated = json.loads(pg.input_value('#aewReqSchemaText'))
            checks['generate schema from body'] = generated.get('properties',{}).get('name',{}).get('type') == 'string' and generated['properties']['age']['type'] == 'integer'
            checks['generated schema status visible'] = 'Schema generated from the current request body' in pg.inner_text('#aewReqSchemaStatus')

            pg.click('#aewValidateReq'); pg.wait_for_timeout(250)
            checks['validate current body success'] = 'matches schema' in pg.inner_text('#aewReqSchemaStatus')

            pg.evaluate("window.__AEW.T().req.body.raw=JSON.stringify({name:123,age:30,active:true,tags:['a']})")
            pg.click('#aewValidateReq'); pg.wait_for_timeout(250)
            checks['validate current body failure'] = 'expected string' in pg.inner_text('#aewReqSchemaStatus')

            custom = {"type":"object","required":["id","name"],"properties":{"id":{"type":"integer","example":7},"name":{"type":"string","default":"demo"}}}
            pg.fill('#aewReqSchemaText', json.dumps(custom))
            pg.click('#aewApplySchemaExample'); pg.wait_for_timeout(100)
            body = json.loads(pg.evaluate("window.__AEW.T().req.body.raw"))
            checks['generate body from schema applies directly'] = body == {'id':7,'name':'demo'}

            pg.click('#aewSaveReqSchema'); pg.wait_for_timeout(300)
            saved = pg.evaluate("async id=>await (await fetch('/api/schemas?request='+encodeURIComponent(id))).json()", sid)
            req_rows = [x for x in saved.get('schemas',[]) if x.get('kind')=='request']
            checks['save request schema'] = len(req_rows)==1 and json.loads(req_rows[0]['spec'])['properties']['id']['example']==7

            # Existing response schema tools.
            pg.fill('#schemaText', json.dumps({"type":"object","required":["id"],"properties":{"id":{"type":"integer"}}}))
            pg.evaluate("window.__AEW.T().schemaText=document.querySelector('#schemaText').value;window.__AEW.T().res={text:'{\"id\":1}',status:200,time:1,headers:{}}")
            pg.click('#checkSchema'); pg.wait_for_timeout(250)
            checks['check current response success'] = 'matches the schema' in pg.inner_text('#schemaResult')
            pg.evaluate("window.__AEW.T().res.text='{\"id\":\"bad\"}'")
            pg.click('#checkSchema'); pg.wait_for_timeout(250)
            checks['check current response failure'] = 'expected integer' in pg.inner_text('#schemaResult')
            pg.click('#saveSchema'); pg.wait_for_timeout(250)
            saved2 = pg.evaluate("async id=>await (await fetch('/api/schemas?request='+encodeURIComponent(id))).json()", sid)
            checks['save response schema'] = any(x.get('kind')=='response' for x in saved2.get('schemas',[]))

            checks['no uncaught page errors'] = not errors
            if errors: print('Page errors:', errors[:5])
            browser.close()
    finally:
        proc.terminate(); proc.wait(5)

failed=[k for k,v in checks.items() if not v]
for k,v in checks.items(): print(('PASS ' if v else 'FAIL ')+k)
if failed: raise SystemExit('Failed: '+', '.join(failed))
print(f'V50 schema tools: {len(checks)}/{len(checks)} PASS')
