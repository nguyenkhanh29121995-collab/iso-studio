#!/usr/bin/env python3
"""V103 initial vs current values + Quick Look, on the CURRENT runtime (dev harness):
Environment: an Initial value column; typing the initial value fills the current one while they were equal;
requests use the current value; a script changes only the current value; Reset all / Persist all.
Collection variables: Initial + Current columns, saved as initialValue; a script (pm.collectionVariables.set)
changes only the current value; old rows show initial = current.
Quick Look (eye by the environment): environment, collection and global variables in force, an overridden one is
marked, Edit opens the editor, Esc closes."""
import json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP variables v103:', e); raise SystemExit(0)

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1440, 'height': 900})
        native = []; page.on('dialog', lambda d: (native.append(d.message), d.dismiss()))
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.AEWCollectionTab && !!window.AEWDialog", timeout=20000)
        js = lambda c, a=None: page.evaluate(c, a)
        api = lambda path, body=None: js("""async([p,b])=>{const r=await fetch(p,b?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}:{}); return r.json();}""", [path, body])

        # ---- environment ----
        js("""()=>{const S=__AEW.state; S.envs['QA']=[{on:true,k:'host',v:'http://cur',iv:'http://init',d:''},{on:true,k:'',v:'',d:''}]; S.env='QA';
                 S.collections=[{id:'cq',name:'Cards',open:true,items:[{id:'rq',name:'r',req:{name:'r',method:'GET',url:'{{host}}/x',headers:[],params:[],body:{mode:'none'},auth:{type:'none'}}}]}];
                 const t=__AEW.T(); t.savedId='rq'; t.req=JSON.parse(JSON.stringify(S.collections[0].items[0].req)); __AEW.renderAll(); }""")
        assert js("__AEW.state.envs.QA[0].iv") == 'http://init'
        js("()=>{ $('#envEdit').trigger('click'); }"); page.wait_for_selector('table.kv-env', timeout=5000)
        heads = js("[...document.querySelectorAll('table.kv-env thead th')].map(t=>t.textContent.trim()).filter(Boolean)")
        assert heads == ['Variable', 'Initial value', 'Current value', 'Description'], heads
        assert js("document.querySelector('table.kv-env tbody tr [data-f=\"iv\"]').classList.contains('iv-differs')")
        # new row: initial fills current
        last = 'table.kv-env tbody tr:last-child'
        page.fill(last + ' [data-f="k"]', 'token'); page.fill(last.replace(':last-child', ':nth-child(2)') + ' [data-f="iv"]', 'abc')
        row = js("__AEW.state.envs.QA.find(r=>r.k==='token')")
        assert row['iv'] == 'abc' and row['v'] == 'abc', row
        page.fill('table.kv-env tbody tr:nth-child(2) [data-f="v"]', 'mine')
        page.fill('table.kv-env tbody tr:nth-child(2) [data-f="iv"]', 'shared')       # no longer equal: current stays
        row = js("__AEW.state.envs.QA.find(r=>r.k==='token')")
        assert row == {**row, 'iv': 'shared', 'v': 'mine'}, row
        # Reset all → current = initial
        page.click('#envResetAll'); page.wait_for_selector('.aew-dlg'); page.click('.aew-dlg .ok'); page.wait_for_timeout(200)
        vals = js("Object.fromEntries(__AEW.state.envs.QA.filter(r=>r.k).map(r=>[r.k,r.v]))")
        assert vals == {'host': 'http://init', 'token': 'shared'}, vals
        js("()=>{ const r=__AEW.state.envs.QA.find(x=>x.k==='host'); r.v='http://changed'; }")
        page.click('#envPersistAll'); page.wait_for_selector('.aew-dlg'); page.click('.aew-dlg .ok'); page.wait_for_timeout(200)
        assert js("__AEW.state.envs.QA.find(r=>r.k==='host').iv") == 'http://changed'
        # a script changes only the current value
        r = js("""()=>window.__AEW_SCRIPT_SANDBOX__.run({code:"pm.environment.set('host','http://script')",context:{variables:{},environment:{host:'http://changed'},collectionVariables:{},globals:{}},
                 applyContext:{environmentArray:__AEW.state.envs.QA}}).then(()=>__AEW.state.envs.QA.find(r=>r.k==='host'))""")
        assert r['v'] == 'http://script' and r['iv'] == 'http://changed', r
        js("()=>{ $('#closeEnvPanel').trigger('click'); }")

        # ---- collection variables ----
        api('/api/variables', {'scope': 'collection', 'collectionId': 'cq', 'variables': [
            {'name': 'old', 'value': 'same'}, {'name': 'pair', 'value': 'cur', 'initialValue': 'ini'}, {'name': 'host', 'value': 'http://col'}]})
        rows = {v['name']: v for v in api('/api/variables?collection=cq')['collection']}
        assert rows['old']['initial_value'] == 'same' and rows['pair']['initial_value'] == 'ini', rows
        api('/api/variables/patch', {'scope': 'collection', 'collectionId': 'cq', 'set': {'pair': 'fromScript', 'fresh': 'x'}})
        rows = {v['name']: v for v in api('/api/variables?collection=cq')['collection']}
        assert rows['pair']['value'] == 'fromScript' and rows['pair']['initial_value'] == 'ini', rows['pair']   # script: current only
        assert rows['fresh']['initial_value'] == '' and rows['fresh']['value'] == 'x', rows['fresh']
        api('/api/variables', {'scope': 'global', 'variables': [{'name': 'g1', 'value': 'G'}]})
        req_tab = js("__AEW.state.active")
        js("()=>AEWCollectionTab.open('cq','variables')"); page.wait_for_selector('.vr-table', timeout=6000); page.wait_for_timeout(300)
        heads = js("[...document.querySelectorAll('.vr-table thead th')].map(t=>t.textContent.trim()).filter(Boolean)")
        assert heads[:3] == ['Variable', 'Initial value', 'Current value'], heads
        pair = js("""(()=>{const tr=[...document.querySelectorAll('.vr-table tbody tr')].find(t=>t.querySelector('[data-ct-var-f="name"]').value==='pair');
                     return [tr.querySelector('[data-ct-var-f="initial"]').value, tr.querySelector('[data-ct-var-f="value"]').value, tr.querySelector('[data-ct-var-f="initial"]').classList.contains('iv-differs')]})()""")
        assert pair == ['ini', 'fromScript', True], pair
        page.click('[data-vr-reset]'); page.click('[data-ct-vars-save]'); page.wait_for_timeout(500)
        rows = {v['name']: v for v in api('/api/variables?collection=cq')['collection']}
        assert rows['pair']['value'] == 'ini' and rows['fresh']['value'] == '', rows                       # reset → saved

        # ---- Quick Look ----
        js("id=>{__AEW.state.active=id; __AEW.renderAll();}", req_tab); page.wait_for_timeout(300)
        js("()=>AEWCollectionTab.loadVars('cq',true)")
        assert js("!!document.getElementById('envQuickLook')")
        page.click('#envQuickLook'); page.wait_for_selector('#quickLook', timeout=5000)
        ql = js("""[...document.querySelectorAll('#quickLook .ql-sec')].map(s=>({h:s.querySelector('.ql-h b').textContent,
                    rows:[...s.querySelectorAll('.ql-row')].map(r=>[r.querySelector('.ql-k').textContent, r.querySelector('.ql-v').textContent, r.classList.contains('shadowed')])}))""")
        env_rows = {k: (v, sh) for k, v, sh in ql[0]['rows']}
        col_rows = {k: (v, sh) for k, v, sh in ql[1]['rows']}
        assert ql[0]['h'] == 'Environment' and env_rows['host'] == ('http://script', False), ql[0]
        assert col_rows['host'][1] is True and col_rows['pair'][0] == 'ini', ql[1]                        # env wins over collection
        assert any(k == 'g1' for k, _, _ in ql[2]['rows']), ql[2]
        page.keyboard.press('Escape'); page.wait_for_timeout(100)
        assert not js("!!document.getElementById('quickLook')")
        page.click('#envQuickLook'); page.wait_for_selector('#quickLook'); page.click('[data-ql-edit="env"]'); page.wait_for_timeout(300)
        assert js("!!document.querySelector('table.kv-env')") and not js("!!document.getElementById('quickLook')")
        assert not native, native
        assert not errors, errors
        br.close()
print('variables v103: ok')
