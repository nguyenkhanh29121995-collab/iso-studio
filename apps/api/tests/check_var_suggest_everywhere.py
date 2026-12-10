#!/usr/bin/env python3
"""V102 the {{ variable list works the same in every place a request is typed (CURRENT runtime, dev harness):
the request URL lists environment AND collection variables (marked "collection"); the flow request editor's URL
field and raw body use the block's environment and insert with Enter; the flow editor paints a missing variable
red and {{$guid}} as known; the list sits above the full-screen flow overlay; Collection › Authorization fields
get it too; {{constructor}} is not treated as a defined variable."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
    from _flowfixture import make_flow
except ImportError as e:
    print('SKIP var suggest everywhere:', e); raise SystemExit(0)

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1440, 'height': 800})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.AEWDynamicVars && !!window.AEWCollectionTab", timeout=20000)
        js = lambda c, a=None: page.evaluate(c, a)
        rows = lambda: js("[...document.querySelectorAll('.sugg .srow')].map(r=>[r.querySelector('.sk').textContent,(r.querySelector('.sscope')||{}).textContent||''])")

        # flow first (make_flow builds its own collection + environment)
        fid, ids = make_flow(page, base, base + '/api/ping', base + '/api/ping?x=1')
        js("()=>{const S=__AEW.state; (S.envs[S.env]=S.envs[S.env]||[]).unshift({on:true,k:'flowHost',v:'http://fh',d:''});}")
        card = '[data-flow-node="n1"]'
        page.locator(card + ' [data-flow-node-quickedit]').click(); page.wait_for_selector('.fp-quickedit')
        page.fill('.fp-quickedit [data-qe-url]', '')
        page.click('.fp-quickedit [data-qe-url]'); page.keyboard.type('{{flowH')
        page.wait_for_selector('.sugg .srow', timeout=5000)
        assert rows()[0][0] == '{{flowHost}}', rows()
        top = js("(()=>{const s=document.querySelector('.sugg').getBoundingClientRect(); const e=document.elementFromPoint(s.left+10,s.top+8); return !!(e&&e.closest('.sugg'))})()")
        assert top, 'the list must be on top of the flow view'
        page.keyboard.press('Enter'); page.wait_for_timeout(150)
        assert page.input_value('.fp-quickedit [data-qe-url]') == '{{flowHost}}', page.input_value('.fp-quickedit [data-qe-url]')
        # raw body in the flow editor
        page.locator('.fp-quickedit [data-qe-toggle="body"]').click()
        page.select_option('.fp-quickedit [data-qe-bodymode]', 'raw:json')
        page.click('.fp-quickedit [data-qe-raw]'); page.keyboard.type('{"id":"{{$gu')
        page.wait_for_selector('.sugg .srow', timeout=5000)
        assert '{{$guid}}' in [r[0] for r in rows()], rows()
        page.keyboard.press('Enter'); page.wait_for_timeout(150)
        assert '{{$guid}}' in page.input_value('.fp-quickedit [data-qe-raw]')
        page.keyboard.type('", "x":"{{nope}}"}'); page.wait_for_timeout(300)
        hl = js("[...document.querySelectorAll('.fp-quickedit [data-qe-highlight] .j-var, .fp-quickedit [data-qe-highlight] .j-var-bad')].map(e=>[e.textContent,e.className])")
        d = dict(hl)
        assert d.get('{{$guid}}') == 'j-var' and d.get('{{nope}}') == 'j-var-bad', hl
        # the colour layer shows exactly what is typed (no re-indenting under the caret)
        assert js("document.querySelector('.fp-quickedit [data-qe-highlight]').textContent.replace(/\\n$/,'')") == page.input_value('.fp-quickedit [data-qe-raw]')
        page.keyboard.press('Escape'); js("()=>{const b=document.querySelector('[data-flow-qe-close]'); if(b) b.click();}")
        page.wait_for_timeout(200)

        # request URL: environment + collection variables, collection ones tagged
        js("""()=>{const S=__AEW.state; S.collections.push({id:'cs1',name:'Scoped',open:true,items:[{id:'rs1',name:'r',req:{name:'r',method:'GET',url:'',headers:[],params:[],body:{mode:'none'},auth:{type:'none'}}}]});
                 S.envs[S.env]=[{on:true,k:'envHost',v:'http://e',d:''},{on:true,k:'',v:'',d:''}];
                 const t=__AEW.newSpecialTab?null:null; }""")
        js("()=>fetch('/api/variables',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'collection',collectionId:'cs1',variables:[{name:'colToken',value:'abc'}]})}).then(r=>r.json())")
        js("()=>AEWCollectionTab.loadVars('cs1',true)")
        js("""()=>{const S=__AEW.state; const it=S.collections.find(c=>c.id==='cs1').items[0];
                 const rt=S.tabs.find(x=>!x.kind&&x.req&&x.rt!==undefined)||S.tabs.find(x=>!x.kind&&x.req); S.active=rt.id; const t=__AEW.T();
                 t.savedId='rs1'; t.req=JSON.parse(JSON.stringify(it.req)); __AEW.renderAll();}""")
        page.wait_for_timeout(300)
        if True:
            page.wait_for_selector('#url', state='visible', timeout=5000)
            page.fill('#url', ''); page.click('#url'); page.keyboard.type('{{')
            page.wait_for_selector('.sugg .srow', timeout=5000)
            got = dict(rows())
            assert '{{envHost}}' in got and got.get('{{colToken}}') == 'collection', got
            assert got['{{envHost}}'] == '', got
            page.keyboard.press('Escape')
        # {{constructor}} is not "defined"
        assert js("__AEW.state && !(Object.prototype.hasOwnProperty.call({}, 'constructor'))")
        assert js("window.AEWDynamicVars.substitute('{{constructor}}', {})") == '{{constructor}}'

        # Collection › Authorization fields
        js("()=>{ AEWCollectionTab.open('cs1','auth'); }"); page.wait_for_timeout(600)
        if js("!!document.querySelector('[data-ct-auth=\"type\"]')"):
            page.select_option('[data-ct-auth="type"]', 'bearer'); page.wait_for_timeout(300)
            f = js("(()=>{const i=[...document.querySelectorAll('input[data-ct-auth]')].find(x=>x.offsetParent); return i? i.getAttribute('data-ct-auth'):null})()")
            assert f, 'no auth field'
            sel = 'input[data-ct-auth="%s"]' % f
            page.fill(sel, ''); page.click(sel); page.keyboard.type('{{colT')
            page.wait_for_selector('.sugg .srow', timeout=5000)
            assert rows()[0][0] == '{{colToken}}', rows()
            page.keyboard.press('Enter'); page.wait_for_timeout(150)
            assert page.input_value(sel) == '{{colToken}}', page.input_value(sel)
        else:
            raise AssertionError('Collection › Authorization did not open')
        assert not errors, errors
        br.close()
print('var suggest everywhere: ok')
