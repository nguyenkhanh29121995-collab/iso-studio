#!/usr/bin/env python3
"""V27 collection export: large collections no longer fail with "URI too long" (the whole collection used to
be base64-encoded into the GET URL); the exported Postman file now carries the collection's documentation,
authorization, scripts and variables, folder and request descriptions, and explicit "noauth"."""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request, urllib.error, base64
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-export-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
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
            page.wait_for_function('window.__AEW && window.AEWCollectionTab', timeout=20000)
            page.evaluate("""() => { const a=__AEW, s=a.state, doc='Lorem ipsum dolor sit amet. '.repeat(120);
                const req=(i,auth)=>({id:'r'+i,name:'Request '+i,req:{name:'Request '+i,method:'POST',url:'{{base}}/items/'+i,params:[],
                  headers:[{on:true,k:'Content-Type',v:'application/json',d:''}],auth:{type:auth},body:{mode:'raw',lang:'json',raw:JSON.stringify({i,payload:'x'.repeat(400)}),form:[],urlenc:[]},
                  tests:"pm.test('ok',()=>pm.response.to.have.status(200));",preRequest:'',description:'Docs for request '+i+'. '+doc,settings:{}}});
                const items=[]; for(let i=0;i<60;i++) items.push(req(i,i%2?'inherit':'none'));
                s.collections.push({id:'cBig',name:'Big LOS',open:true,description:'# Big LOS\\n'+doc,auth:{type:'bearer',token:'{{tok}}'},
                  preRequest:"pm.variables.set('t',Date.now());",tests:"pm.test('2xx',()=>pm.expect(pm.response.code).to.be.below(300));",
                  folderDocs:{f1:'Folder docs'},items:items.concat([{id:'f1',name:'Folder 1',folder:true,req:{name:'Folder 1'},items:[req(99,'basic')]}])});
                a.renderAll(); a.saveNow(); }""")
            page.wait_for_timeout(800)
            page.evaluate("fetch('/api/variables',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'collection',collectionId:'cBig',variables:[{name:'base',value:'https://uat',enabled:true},{name:'apiKey',value:'s3cret',enabled:true,secret:true}]})})")
            page.wait_for_timeout(300)
            size = page.evaluate("JSON.stringify(__AEW.state.collections.find(c=>c.id==='cBig')).length")
            assert size > 200000, size                                       # big enough to break the old GET export
            # the old way really fails for this collection
            b64 = base64.b64encode(page.evaluate("JSON.stringify(__AEW.state.collections.find(c=>c.id==='cBig'))").encode()).decode()
            try:
                urllib.request.urlopen(base + '/api/export?c=' + urllib.request.quote(b64), timeout=10); old_ok = True
            except Exception: old_ok = False
            assert not old_ok, 'expected the legacy GET export to fail for a large collection'
            # open the collection page and export from its header
            page.evaluate("AEWCollectionTab.open('cBig')"); page.wait_for_selector('.ct-root [data-ct-export]')
            with page.expect_download(timeout=15000) as dl:
                page.click('.ct-root [data-ct-export]')
            path = dl.value.path(); name = dl.value.suggested_filename
            assert name == 'Big_LOS.postman_collection.json', name
            data = json.loads(pathlib.Path(path).read_text(encoding='utf-8'))
            assert data['info']['description'].startswith('# Big LOS')
            assert data['auth']['type'] == 'bearer' and data['auth']['bearer'][0]['value'] == '{{tok}}'
            assert [e['listen'] for e in data['event']] == ['prerequest', 'test']
            vars_ = {v['key']: v for v in data['variable']}
            assert vars_['base']['value'] == 'https://uat' and vars_['apiKey']['value'] == '' and vars_['apiKey']['type'] == 'secret'
            reqs = {it['name']: it for it in data['item'] if 'request' in it}
            assert len(reqs) == 60
            assert reqs['Request 0']['request']['auth'] == {'type': 'noauth'}                    # explicit No Auth
            assert 'auth' not in reqs['Request 1']['request']                                    # inherits
            assert reqs['Request 2']['request']['description'].startswith('Docs for request 2')
            folder = next(it for it in data['item'] if it['name'] == 'Folder 1')
            assert folder['description'] == 'Folder docs' and folder['item'][0]['request']['auth']['type'] == 'basic'
            # ⋯ menu › Export collection uses the same path
            page.click('[data-ct-more]'); page.wait_for_selector('.ct-more-menu')
            with page.expect_download(timeout=15000) as dl2:
                page.click('.ct-more-menu [data-ct-action="export"]')
            assert dl2.value.suggested_filename == 'Big_LOS.postman_collection.json'
            # stored copy by id still works for links
            with urllib.request.urlopen(urllib.request.Request(base + '/api/export?id=cBig', headers={'Cookie': '; '.join('%s=%s' % (c['name'], c['value']) for c in ctx.cookies())}), timeout=10) as r:
                assert json.loads(r.read())['info']['name'] == 'Big LOS'
            assert not errors, errors
            print('collection export: ok (%d KB collection)' % (size // 1024))
            br.close()
    finally:
        proc.terminate()
