#!/usr/bin/env python3
"""V28 app fixes: single request/response separator, no password-manager autofill into app fields,
flow toolbar icons that don't overlap, Console rail button active state, Help button survives view
switches, collection page remembers its section across F5."""
import io, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-fixes-') as tmp:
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
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            loaded = []
            page.on('request', lambda r: loaded.append(r.url) if '/assets/' in r.url else None)
            page.on('dialog', lambda d: d.accept('My flow'))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function('window.__AEW && window.AEWAppFixes && window.AEWCollectionTab', timeout=20000); page.wait_for_timeout(1200)
            js = lambda c, a=None: page.evaluate(c, a)
            # 1. one separator line between request and response
            y = int(js("document.querySelector('.splitter').getBoundingClientRect().top"))
            img = Image.open(io.BytesIO(page.screenshot())).convert('L')
            col = [img.getpixel((900, yy)) for yy in range(y - 8, y + 10)]
            rows = [i for i, v in enumerate(col) if abs(v - col[0]) > 8]
            assert len(rows) == 1, ('separator rows', rows, col)
            # 2. password-manager hygiene
            assert js("document.getElementById('collectionSearch').getAttribute('autocomplete')") == 'off'
            cid = js("__AEW.state.collections[0].id")
            js("cid=>AEWCollectionTab.open(cid,'auth')", cid); page.wait_for_selector('.au-grid')
            page.click('.au-type .cselect-btn'); page.click('.cselect-opt[data-value="basic"]'); page.wait_for_selector('[data-ct-auth="pass"]')
            page.wait_for_timeout(100)
            assert js("[...document.querySelectorAll('input[type=password]')].every(i=>i.getAttribute('autocomplete')==='new-password')")
            assert js("document.getElementById('collectionSearch').value") == ''
            # 3. collection page remembers its section across F5
            page.wait_for_timeout(600); page.reload()
            page.wait_for_function('window.__AEW && window.AEWCollectionTab', timeout=20000); page.wait_for_timeout(1200)
            if js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).kind") != 'collection':
                js("cid=>AEWCollectionTab.open(cid)", cid)
            page.wait_for_selector('.ct-root')
            assert js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).ctab") == 'auth'
            assert page.locator('.ct-tab.active').text_content().startswith('Authorization')
            js("cid=>AEWCollectionTab.open(cid,'basic-reset')", cid)
            # 4. console rail button reflects the open console
            page.click('.right-rail button[data-right-panel="console"]'); page.wait_for_timeout(300)
            assert js("document.querySelector('.right-rail button[data-right-panel=\"console\"]').classList.contains('aew-foot-on')")
            page.click('.right-rail button[data-right-panel="console"]'); page.wait_for_timeout(300)
            assert not js("document.querySelector('.right-rail button[data-right-panel=\"console\"]').classList.contains('aew-foot-on')")
            # 5. flows: help button stays; toolbar has icons and nothing overlaps
            js("window.__aewFirst = window.__AEW")            # the runtime instance of this page load
            page.click('[data-left-panel="flows"]'); page.wait_for_timeout(300)
            page.click('#flowSidebarAdd'); page.wait_for_timeout(800)
            if js("document.getElementById('overlay').classList.contains('show')"):
                inp = page.locator('#modal input').first
                if inp.count(): inp.fill('My flow')
                page.locator('#modal .btn.primary').first.click(); page.wait_for_timeout(600)
            page.wait_for_selector('.flow-toolbar-inner'); page.wait_for_timeout(200)
            assert js("!!document.getElementById('aewHelpBtn')")
            # lazy chunks (Workflow Studio, Engineering Center…) used to import the OLD core bundle
            # (index-v70.js): a second copy of the whole runtime and React ran next to the current one
            assert not [u for u in loaded if 'index-v70.js' in u], [u for u in loaded if 'v70' in u]
            # …and the core bundle is evaluated once: a chunk importing "./index-vNN.js" while the page loaded
            # "/assets/index-vNN.js?v=…" made two module instances (two runtimes, two states)
            core = [u.split('/assets/')[1] for u in loaded if __import__('re').search(r'/assets/index-v\d+\.js', u)]
            assert js("window.__AEW === window.__aewFirst"), 'a second copy of the runtime replaced window.__AEW'
            assert js("typeof __AEW.newSpecialTab==='function' && typeof __AEW.payload==='function'")
            icons = js("['flowUndo','flowRedo','flowZoomOut','flowZoomIn','flowZoomFit','flowHistoryBtn','flowAddStep','flowAddCondition','flowAddNote'].filter(id=>document.getElementById(id)).map(id=>!!document.querySelector('#'+id+' svg'))")
            assert icons and all(icons), icons
            overlap = js("""(()=>{const bs=[...document.querySelectorAll('.flow-toolbar-inner button')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect());
                for(let i=1;i<bs.length;i++) if(bs[i].left < bs[i-1].right-0.5) return true; return false})()""")
            assert not overlap
            assert js("document.getElementById('flowAddStep').scrollWidth <= document.getElementById('flowAddStep').clientWidth + 1")
            if SHOTS: page.screenshot(path=str(SHOTS / 'flow-toolbar.png'))
            # 6a. toggling a collection in a scrolled sidebar keeps the row under the pointer; double-clicking
            #     its chevron toggles twice and opens nothing
            page.click('[data-left-panel="collections"]'); page.wait_for_timeout(300)
            js("""()=>{const s=__AEW.state; for(let i=0;i<12;i++) s.collections.push({id:'cx'+i,name:'Coll '+i,open:true,items:[1,2,3].map(j=>({id:'cx'+i+'r'+j,name:'Req '+j,req:{name:'Req '+j,method:'GET',url:'/x',params:[],headers:[],auth:{type:'none'},body:{mode:'none'},tests:'',preRequest:'',settings:{}}}))}); __AEW.renderAll(); __AEW.saveNow();}""")
            page.wait_for_timeout(1200); js("document.getElementById('sideBody').scrollTop=400"); page.wait_for_timeout(100)
            rowc = js("(()=>{const r=[...document.querySelectorAll('#sideBody [data-col]:not([data-open]):not([data-folder])')].find(e=>{const b=e.getBoundingClientRect(); return b.top>200&&b.top<600}); return r.getAttribute('data-col')})()")
            RS = '#sideBody [data-col="%s"]:not([data-open]):not([data-folder])' % rowc
            top0 = js("s=>document.querySelector(s).getBoundingClientRect().top", RS)
            page.click(RS + ' .caret'); page.wait_for_timeout(300)
            assert abs(js("s=>document.querySelector(s).getBoundingClientRect().top", RS) - top0) < 1
            ntabs = js("__AEW.state.tabs.length"); open0 = js("c=>__AEW.state.collections.find(x=>x.id===c).open", rowc)
            page.dblclick(RS + ' .caret'); page.wait_for_timeout(700)
            assert js("__AEW.state.tabs.length") == ntabs and js("c=>__AEW.state.collections.find(x=>x.id===c).open", rowc) == open0
            # 6. quick F5 keeps special tabs whole (the fast UI patch used to drop collectionId/flowId…)
            page.click('[data-left-panel="collections"]'); page.wait_for_timeout(300)
            page.evaluate("document.querySelectorAll('#sideBody [data-open]')[0].click()"); page.wait_for_timeout(200)
            page.fill('#url', '{{baseUrl}}/quick-f5')
            js("cid=>AEWCollectionTab.open(cid,'variables')", cid); page.wait_for_timeout(150)
            page.reload(); page.wait_for_function('window.__AEW && window.AEWCollectionTab', timeout=20000); page.wait_for_timeout(1500)
            tabs = js("__AEW.state.tabs.map(t=>t.kind?[t.kind,t.collectionId||null,t.flowId||null]:['req',t.req.url])")
            assert ['req', '{{baseUrl}}/quick-f5'] in tabs, tabs
            assert all(x[1] or x[2] for x in tabs if x[0] in ('collection', 'flow')), tabs
            assert js("!!document.querySelector('.ct-root')") and js("__AEW.state.tabs.find(t=>t.id===__AEW.state.active).ctab") == 'variables'
            assert not errors, errors
            print('app fixes: ok')
            br.close()
    finally:
        proc.terminate()
