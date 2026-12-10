"""V51 UI polish: quick-win UI fixes, shortcuts and undo-close work in the real UI."""
import os, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
MONACO_STUB = ('import{j as J}from"./' + entry + '";function E(p){return J.jsx("div",{className:"stub-monaco monaco-editor","data-theme":p.theme})}'
               'export default E;export{E as Editor,E as DiffEditor};export const loader={config(){}};export function useMonaco(){return null}')
CHROME = next((c for c in [os.environ.get('AEW_CHROMIUM'), '/usr/bin/chromium'] if c and pathlib.Path(c).exists()), None)
checks = {}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v51-polish-') as tmp:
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
            pg = browser.new_context(viewport={'width': 1500, 'height': 950}).new_page(); errors = []
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.route('**/index-BD3M2ndz-*.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body=MONACO_STUB))
            pg.goto(base+'/api/ping')
            pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
            pg.wait_for_timeout(300); pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1200)
            J = pg.evaluate
            checks['helper loaded'] = J("document.documentElement.dataset.aewUiPolish") == 'ready'
            checks['runtime exposes render/save hooks'] = J("['renderAll','saveNow','queueSave'].every(k=>typeof window.__AEW[k]==='function')")
            checks['resolved base URL not truncated'] = J("(()=>{const i=document.querySelector('#resolved input.env-inline');return !!i&&i.scrollWidth<=i.clientWidth+1})()")
            J("""v=>{const i=document.querySelector('#resolved input.env-inline');i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))}""", 'https://uat-los-master-api.sfinance.com.vn/'); pg.wait_for_timeout(150)
            checks['resolved chip has no trailing gap'] = J("""(()=>{const i=document.querySelector('#resolved input.env-inline');const cs=getComputedStyle(i);const c=document.createElement('canvas').getContext('2d');c.font=cs.font;
              const pad=['paddingLeft','paddingRight','borderLeftWidth','borderRightWidth'].reduce((n,k)=>n+parseFloat(cs[k]),0);const gap=i.getBoundingClientRect().width-c.measureText(i.value).width-pad;return gap>=0&&gap<=4&&i.scrollWidth<=i.clientWidth+1})()""")
            checks['env editor icon differs from settings gear'] = 'svg' in J("getComputedStyle(document.querySelector('#envEdit'),'::before').maskImage")
            checks['no text below 11px'] = J("""[...document.querySelectorAll('body *')].filter(e=>{if(e.closest('svg,.editor,.code-editor,pre'))return false;const r=e.getBoundingClientRect();if(!r.width)return false;return [...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<11&&parseFloat(getComputedStyle(e).fontSize)>0}).length""") == 0
            checks['buttons at least 24px and named'] = J("[...document.querySelectorAll('button')].filter(x=>{const r=x.getBoundingClientRect();return r.width>0&&(r.height<24||r.width<24||!(x.innerText.trim()||x.getAttribute('aria-label')||x.title))}).length") == 0
            checks['send button uses the shared shape'] = J("getComputedStyle(document.querySelector('#send')).clipPath") == 'none'
            checks['empty response shows shortcuts'] = bool(J("document.querySelector('#resPanel .aew-empty-extra')"))
            pg.click('#reqTabs [data-rt="params"]'); pg.wait_for_timeout(200)
            checks['kv columns rebalanced'] = J("[...document.querySelectorAll('#reqPanel table.kv col')].map(c=>c.style.width).filter(Boolean).join()") == '28%,47%,25%'
            J("(()=>{const t=window.__AEW.T();t.req.body={mode:'none',raw:'',lang:'json',form:[],urlenc:[]};window.__AEW.renderAll()})()"); pg.wait_for_timeout(200)
            # V92 moved the request sections to Alt+Shift+1…8 (Alt+1…9 switch request tabs, like a browser)
            pg.keyboard.press('Alt+Shift+4'); pg.wait_for_timeout(200)
            checks['Alt+Shift+4 opens Body'] = J("document.querySelector('#reqTabs .active').dataset.rt") == 'body'
            pg.click('[data-aew-body="raw"]'); pg.wait_for_timeout(200)
            checks['body quick pick selects raw'] = J("document.querySelector('input[name=bmode][value=raw]').checked")
            pg.keyboard.press('Control+l'); checks['Ctrl+L focuses URL'] = J("document.activeElement.id") == 'url'
            pg.keyboard.press('Escape'); pg.keyboard.press('Control+/'); pg.wait_for_timeout(150)
            checks['Ctrl+/ shows shortcut list'] = bool(J("document.querySelector('.aew-help')")); pg.keyboard.press('Escape')
            pg.keyboard.press('Control+t'); pg.wait_for_timeout(300)
            before = J("[...document.querySelectorAll('#tabstrip .rtab')].findIndex(x=>x.classList.contains('active'))")
            pg.keyboard.press('Control+Alt+ArrowLeft'); pg.wait_for_timeout(200)
            checks['Ctrl+Alt+Arrow switches request tab'] = J("[...document.querySelectorAll('#tabstrip .rtab')].findIndex(x=>x.classList.contains('active'))") != before
            J("(()=>{const t=window.__AEW.T();t.dirty=true;t.req.name='Dirty one';window.__AEW.renderAll()})()"); pg.wait_for_timeout(200)
            n = J("document.querySelectorAll('#tabstrip .rtab').length")
            pg.click('#tabstrip .rtab.active .close'); pg.wait_for_timeout(300)
            # V103: the × asks first; Undo is offered once "Don't save" really drops the edits
            checks['closing a dirty tab asks first, no Undo before an answer'] = bool(J("document.querySelector('.aew-dlg-back')")) and not J("document.querySelector('#aewToasts .btn.primary')")
            pg.click(".aew-dlg-back button:has-text(\"Don't save\")"); pg.wait_for_timeout(300)
            checks['closing a dirty tab offers Undo'] = bool(J("document.querySelector('#aewToasts .btn.primary')")) and J("document.querySelectorAll('#tabstrip .rtab').length") == n-1
            pg.click('#aewToasts .btn.primary'); pg.wait_for_timeout(300)
            checks['Undo restores the tab with its changes'] = J("document.querySelectorAll('#tabstrip .rtab').length") == n and J("window.__AEW.T().req.name") == 'Dirty one' and J("window.__AEW.T().dirty")
            pg.keyboard.press('Alt+Shift+R'); pg.wait_for_timeout(150)
            checks['right rail can be hidden'] = J("getComputedStyle(document.querySelector('.right-sidebar')).display") == 'none'
            pg.click('#aewRailShow'); pg.wait_for_timeout(150)
            checks['right rail comes back'] = J("getComputedStyle(document.querySelector('.right-sidebar')).display") != 'none'
            # --- V51.2 groups 1/2/3/7 ---
            pg.evaluate("(()=>{const t=window.__AEW.T();t.req.url=location.origin+'/api/does-not-exist-401';window.__AEW.renderAll()})()")
            pg.click('#send')
            pg.wait_for_function("window.__AEW.T().res && !window.__AEW.T().loading", timeout=15000); pg.wait_for_timeout(300)
            checks['status pill sits on the right, after the response tabs'] = J("(()=>{const s=document.querySelector('#resStat').getBoundingClientRect(),t=document.querySelector('#resTabs').getBoundingClientRect(),a=document.querySelector('.res-head>.response-pro-actions');return s.left>t.right&&(!a||s.right<=a.getBoundingClientRect().left+1)})()")
            checks['response toolbar is compact (<=44px)'] = J("document.querySelector('#resPanel>.res-toolbar').getBoundingClientRect().height") <= 44
            checks['download/save moved into the more menu'] = J("getComputedStyle(document.querySelector('#dlRes')).display") == 'none' and J("document.querySelectorAll('.aew-more-menu button').length") == 2
            st = J("window.__AEW.T().res && window.__AEW.T().res.status")
            checks['error response shows an actionable hint'] = (st is not None and (st == 0 or st >= 400)) and bool(J("document.querySelector('.aew-res-hint .aew-hint-acts button')"))
            checks['variables have their own colour'] = J("getComputedStyle(document.documentElement).getPropertyValue('--var-ok').trim()") != J("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()")
            checks['active environment dot is green (ok)'] = J("getComputedStyle(document.querySelector('.env-live-dot')).backgroundColor") == J("(()=>{const d=document.createElement('i');d.style.color='var(--ok)';document.body.appendChild(d);const c=getComputedStyle(d).color;d.remove();return c})()")
            pg.hover('[data-left-panel="history"]'); pg.wait_for_timeout(250)
            checks['rail tooltip appears instantly and replaces the native title'] = J("(()=>{const t=document.querySelector('#aewTip');return !!t&&t.classList.contains('show')&&t.innerText==='History'})()") and J("document.querySelector('[data-left-panel=history]').title") == ''
            pg.mouse.move(700, 400)
            J("(()=>{const t=document.querySelector('#toast');t.textContent='Long runtime warning';t.style.borderLeftColor='var(--warn)';t.classList.add('show')})()"); pg.wait_for_timeout(150)
            J("document.querySelector('#toast').classList.remove('show')"); pg.wait_for_timeout(2200)
            checks['runtime toasts go to the stack and outlive 1.9s'] = J("[...document.querySelectorAll('#aewToasts .aew-toast')].some(x=>x.innerText.includes('Long runtime warning'))") and J("getComputedStyle(document.querySelector('#toast')).display") == 'none'
            J("window.AEWNotify('Same',{level:'success'});window.AEWNotify('Same',{level:'success'})")
            checks['repeated toasts are counted, not stacked'] = J("[...document.querySelectorAll('#aewToasts .aew-toast')].filter(x=>x.innerText.includes('Same')).length") == 1
            # Flow tab must fully replace the request UI even with the AI dock open (split response).
            pg.click('#aewAiDebug'); pg.wait_for_timeout(600)
            split_open = 'aew-split' in J("document.querySelector('.pane-res').className")
            pg.click('[data-left-panel="flows"]'); pg.wait_for_timeout(300); pg.click('#flowSidebarAdd'); pg.wait_for_timeout(900)
            hidden = J("['.urlbar','.resolved','.pane-req','.splitter','.pane-res'].every(s=>{const e=document.querySelector(s);return !e||getComputedStyle(e).display==='none'})")
            checks['flow tab hides request + response (AI dock open)'] = split_open and J("window.__AEW.T().kind") == 'flow' and hidden
            J("(()=>{const A=window.__AEW;const r=A.state.tabs.find(x=>!x.kind);A.state.active=r.id;A.renderAll()})()"); pg.wait_for_timeout(400)
            checks['request tab brings request + response back'] = J("['.urlbar','.pane-req','.pane-res'].every(s=>getComputedStyle(document.querySelector(s)).display!=='none')") and J("getComputedStyle(document.querySelector('#specialPane')).display") == 'none'
            # V52.5 icon actions
            if J("document.querySelector('#leftSidebar').classList.contains('collapsed')"): pg.click('[data-left-panel="collections"]'); pg.wait_for_timeout(300)
            J("(()=>{const b=document.querySelector('[data-left-panel=collections]');if(!b.classList.contains('active'))b.click()})()"); pg.wait_for_timeout(300)
            checks['Import / + New are named icon buttons'] = J("""(()=>{const i=document.querySelector('#importCol'),n=document.querySelector('#newCol');if(!i||!n)return false;
              const ok=b=>b.dataset.aewIco&&b.getAttribute('aria-label')&&getComputedStyle(b).fontSize==='0px'&&getComputedStyle(b,'::before').maskImage.includes('svg');return ok(i)&&ok(n)})()""")
            checks['response download uses an SVG icon'] = J("(()=>{const m=document.querySelector('#resMenu');return !!m&&getComputedStyle(m).fontSize==='0px'&&getComputedStyle(m,'::before').maskImage.includes('svg')&&!!m.getAttribute('aria-label')})()")
            checks['no uncaught page errors'] = not errors
            browser.close()
    finally:
        proc.terminate()
for k, v in checks.items(): print(('PASS' if v else 'FAIL'), k)
failed = [k for k, v in checks.items() if not v]
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V51 UI polish: {len(checks)}/{len(checks)} PASS')
