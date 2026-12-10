"""V69/V71: response body visible, stored responses unchanged, response drags fully down, tabs shrink, compact header, resolved line only with variables."""
import os, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
MONACO_STUB = ('import{j as J}from"./' + entry + '";function E(p){return J.jsx("div",{className:"stub-monaco monaco-editor","data-theme":p.theme})}'
               'export default E;export{E as Editor,E as DiffEditor};export const loader={config(){}};export function useMonaco(){return null}')
CHROME = next((c for c in [os.environ.get('AEW_CHROMIUM'), '/usr/bin/chromium'] if c and pathlib.Path(c).exists()), None)
checks = {}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v69-ux-') as tmp:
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
            J("(()=>{const A=window.__AEW;const r=A.state.tabs.find(x=>!x.kind);A.state.active=r.id;r.responsePaneOpen=true;r.requestPaneHeight=Math.round(innerHeight*0.35);A.renderAll()})()")
            J("""(()=>{const t=window.__AEW.T();const arr=[];for(let i=0;i<60;i++)arr.push({id:i,name:'User '+i});const body=JSON.stringify(arr);
               t.res={status:200,statusText:'OK',time:5,size:body.length,headers:{'content-type':'application/json'},text:body,body:body,cookies:[]};t.loading=false;t.view='pretty';window.__AEW.renderAll()})()""")
            J("(()=>{const p=document.querySelector('#savedResPanel');if(p&&!p.querySelector('.sr-head')){p.className='saved-res';p.innerHTML='<div class=\\'sr-head\\'>Stored responses (1)</div><div class=\\'sr-row\\'><span class=\\'pill\\'>200</span><span class=\\'name\\'>Last response</span></div>'}})()")
            pg.wait_for_timeout(500)
            h = lambda s: J(f"(()=>{{const e=document.querySelector('{s}');return e?Math.round(e.getBoundingClientRect().height):0}})()")
            checks['response body box visible in a normal split'] = h('#resPanel > .code') >= 100
            checks['stored responses keep their original look (listed, no toggle)'] = J("(()=>{const r=document.querySelector('#savedResPanel .sr-row');return !!r&&getComputedStyle(r).display!=='none'})()") and not J("document.documentElement.classList.contains('aew-sr-open')") and J("getComputedStyle(document.querySelector('#savedResPanel > .sr-head'),'::before').content") in ('none', 'normal')
            # drag the splitter all the way down: the response follows to its header and collapses on release
            sp = J("(()=>{const r=document.querySelector('#splitter').getBoundingClientRect();return [r.left+300,r.top+r.height/2]})()")
            pg.mouse.move(*sp); pg.mouse.down()
            y = sp[1]
            while y < J("innerHeight") - 10:
                y += 40; pg.mouse.move(sp[0], y); pg.wait_for_timeout(20)
            res_during = h('.pane-res'); head = h('.pane-res .res-head')
            pg.mouse.up(); pg.wait_for_timeout(400)
            collapsed = J("document.querySelector('.pane-res').classList.contains('collapsed')||document.querySelector('.main').classList.contains('res-collapsed')")
            print('  drag-down: res', res_during, 'head', head, 'collapsed', collapsed)
            checks['response can be dragged all the way down (to its header) and collapses'] = res_during <= head + 4 and collapsed
            J("(()=>{const A=window.__AEW;const t=A.T();t.responsePaneOpen=true;t.requestPaneHeight=Math.round(innerHeight*0.35);A.renderAll()})()"); pg.wait_for_timeout(300)
            # tabs shrink and the active one is scrolled into view
            for _ in range(12): pg.keyboard.press('Control+t'); pg.wait_for_timeout(120)
            pg.wait_for_timeout(300)
            checks['request tabs shrink with ellipsis before overflowing'] = J("[...document.querySelectorAll('.tabstrip>.rtab')].every(t=>t.getBoundingClientRect().width<=241)") and J("getComputedStyle(document.querySelector('.tabstrip>.rtab .tname')).textOverflow") == 'ellipsis'
            checks['active tab is scrolled into view'] = J("(()=>{const s=document.querySelector('.tabstrip'),a=s.querySelector('.rtab.active');const sr=s.getBoundingClientRect(),ar=a.getBoundingClientRect();return ar.left>=sr.left-1&&ar.right<=sr.right+1})()")
            checks['edge fade shows there are more tabs'] = J("document.querySelector('.tabstrip').classList.contains('aew-fade-l')||document.querySelector('.tabstrip').classList.contains('aew-fade-r')")
            # resolved line only with variables
            J("(()=>{const t=window.__AEW.T();t.req.url='https://example.com/plain';window.__AEW.renderAll()})()"); pg.wait_for_timeout(300)
            hidden_plain = J("getComputedStyle(document.querySelector('#resolved')).display") == 'none'
            J("(()=>{const t=window.__AEW.T();t.req.url='{{baseUrl}}/posts';window.__AEW.renderAll()})()"); pg.wait_for_timeout(300)
            shown_var = J("getComputedStyle(document.querySelector('#resolved')).display") != 'none'
            checks['resolved-URL line only when the URL has variables'] = hidden_plain and shown_var
            # header compacts instead of truncating
            pg.set_viewport_size({'width': 1280, 'height': 760}); pg.wait_for_timeout(300)
            checks['header compacts at 1280 px (no clipped text)'] = J("getComputedStyle(document.querySelector('#offlineWrap > span')).display") == 'none' and J("getComputedStyle(document.querySelector('.studio-identity small')).display") == 'none'
            checks['big panels: spotlight moves on its own layer (no panel repaint)'] = J("(()=>{const g=document.querySelector('.o-spot > .o-spot-glow');return !g||getComputedStyle(g).willChange.includes('transform')})()")
            checks['no uncaught page errors'] = not errors
            J("AEWOrbitFX('auto')")
            browser.close()
    finally:
        proc.terminate()
for k, v in checks.items(): print(('PASS' if v else 'FAIL'), k)
failed = [k for k, v in checks.items() if not v]
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V69 UX: {len(checks)}/{len(checks)} PASS')
