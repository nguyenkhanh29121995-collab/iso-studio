"""V65: stable side-panel icons, response scrolls inside its code box, uncut rounded shadows."""
import os, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
MONACO_STUB = ('import{j as J}from"./' + entry + '";function E(p){return J.jsx("div",{className:"stub-monaco monaco-editor","data-theme":p.theme})}'
               'export default E;export{E as Editor,E as DiffEditor};export const loader={config(){}};export function useMonaco(){return null}')
CHROME = next((c for c in [os.environ.get('AEW_CHROMIUM'), '/usr/bin/chromium'] if c and pathlib.Path(c).exists()), None)
checks = {}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v65-ui-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT/'app', p/'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT/'plugins', p/'plugins'); shutil.copytree(DIST, p/'frontend-dist')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT/f, p/f)
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=30)
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f'http://127.0.0.1:{port}'
    try:
        for _ in range(100):
            try: urllib.request.urlopen(base+'/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox']) if CHROME else pw.chromium.launch(args=['--no-sandbox'])
            pg = browser.new_context(viewport={'width': 1600, 'height': 900}).new_page(); errors = []
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.route('**/index-BD3M2ndz-*.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body=MONACO_STUB))
            pg.goto(base+'/api/ping')
            pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
            pg.wait_for_timeout(300); pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1200)
            J = pg.evaluate
            pg.click('#themeBtn'); pg.wait_for_timeout(200); pg.click('[data-theme-pick="orbit"]'); pg.wait_for_timeout(600)
            J("AEWOrbitFX('lite')"); pg.wait_for_timeout(400)
            # 1. side-panel action buttons are icons at the very moment the runtime rebuilds the header
            J("(()=>{const b=document.querySelector('[data-left-panel=collections]');if(document.querySelector('#leftSidebar').classList.contains('collapsed')||!b.classList.contains('active'))b.click()})()"); pg.wait_for_timeout(400)
            J("""window.__snap=[];new MutationObserver(()=>{const b=document.querySelector('#importCol'),n=document.querySelector('#newCol');if(b&&n)window.__snap.push(getComputedStyle(b).fontSize+'|'+Math.round(b.getBoundingClientRect().width)+'|'+getComputedStyle(n).fontSize+'|'+Math.round(n.getBoundingClientRect().width))}).observe(document.querySelector('#sideBody'),{childList:true,subtree:true})""")
            for i in range(4):
                vis = pg.locator('#sideBody .node:visible'); k = vis.count()
                vis.nth(i % max(1, k)).click(); pg.wait_for_timeout(200)
            snaps = J("[...new Set(window.__snap)]")
            checks['Import / New never flash as text when the sidebar re-renders'] = bool(snaps) and snaps == ['0px|28|0px|28']
            # 2. response body scrolls inside its code box
            J("(()=>{const A=window.__AEW;const r=A.state.tabs.find(x=>!x.kind);A.state.active=r.id;r.responsePaneOpen=true;r.requestPaneHeight=260;A.renderAll()})()")
            J("""(()=>{const t=window.__AEW.T();const arr=[];for(let i=0;i<80;i++)arr.push({id:i,name:'User '+i});const body=JSON.stringify(arr);
               t.res={status:400,statusText:'Bad Request',time:5,size:body.length,headers:{'content-type':'application/json'},text:body,body:body,cookies:[]};t.loading=false;t.view='pretty';window.__AEW.renderAll()})()""")
            pg.wait_for_timeout(400)
            ok_views = []
            for v in ['Pretty', 'Tree', 'Raw', 'Preview']:
                b = pg.locator('#resPanel .viewsel button', has_text=v)
                if b.count(): b.first.click(); pg.wait_for_timeout(300)
                # wait for that view's own box (the switch re-renders the panel)
                sel = {'Pretty': ':scope > .code', 'Raw': ':scope > .code', 'Tree': ':scope > .res-tree', 'Preview': ':scope > pre.out, :scope > .code'}[v]
                try: pg.wait_for_function("s=>{const c=document.querySelector('#resPanel')?.querySelector(s); return !!c && c.scrollHeight>c.clientHeight}", arg=sel, timeout=2000)
                except Exception: pass
                ok_views.append(J("""(()=>{const p=document.querySelector('#resPanel');const c=p.querySelector(':scope > .code, :scope > pre.out, :scope > .res-tree');
                  return !!c&&['hidden','clip'].includes(getComputedStyle(p).overflowY)&&c.scrollHeight>c.clientHeight&&getComputedStyle(c).overflowY==='auto'&&parseFloat(getComputedStyle(c).borderTopWidth)>=1&&parseFloat(getComputedStyle(c).borderTopLeftRadius)>0})()"""))
            checks['Pretty / Tree / Raw / Preview scroll inside the code box (panel itself never scrolls, even with the error hint)'] = all(ok_views)
            try: pg.wait_for_function("(()=>{const h=document.querySelector('#resPanel > .aew-res-hint');return !!h&&h.getBoundingClientRect().height<=40})()", timeout=2000)
            except Exception: pass
            checks['error hint is a single compact line'] = J("(()=>{const h=document.querySelector('#resPanel > .aew-res-hint');return !!h&&h.getBoundingClientRect().height<=40})()")
            pg.locator('#resPanel .viewsel button', has_text='Pretty').first.click(); pg.wait_for_timeout(300)
            pg.locator('#resPanel > .code').hover(); pg.mouse.wheel(0, 300)
            # (the code box scrolls smoothly: wait for it instead of a fixed 200 ms)
            try: pg.wait_for_function("document.querySelector('#resPanel > .code').scrollTop > 0", timeout=2000)
            except Exception: pass
            checks['toolbar stays put while the body scrolls'] = J("document.querySelector('#resPanel').scrollTop") == 0 and J("document.querySelector('#resPanel > .code').scrollTop") > 0
            # 3. rounded panel shadows are not clipped by rectangular wrappers
            clipped = J("""(()=>{const bad=[];for(const s of ['.request-workspace','.right-rail','.left-rail','.side-body','.pane-res']){const e=document.querySelector(s);if(!e)continue;let p=e.parentElement;
              while(p&&p.id!=='root'&&p!==document.body){const c=getComputedStyle(p);if((c.overflow!=='visible'||/paint|content|strict/.test(c.contain))&&parseFloat(c.borderTopLeftRadius)===0)bad.push(s+' in '+(p.id||p.className));p=p.parentElement}}return bad})()""")
            if clipped: print('  clipped:', clipped)
            checks['panel shadows are not clipped by rectangular wrappers'] = not clipped
            checks['no uncaught page errors'] = not errors
            J("AEWOrbitFX('auto')")
            browser.close()
    finally:
        proc.terminate()
for k, v in checks.items(): print(('PASS' if v else 'FAIL'), k)
failed = [k for k, v in checks.items() if not v]
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V65 UI details: {len(checks)}/{len(checks)} PASS')
