"""V70 (P4): paste cURL into the URL bar; unsaved tabs named after method + path."""
import os, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
MONACO_STUB = ('import{j as J}from"./' + entry + '";function E(p){return J.jsx("div",{className:"stub-monaco monaco-editor","data-theme":p.theme})}'
               'export default E;export{E as Editor,E as DiffEditor};export const loader={config(){}};export function useMonaco(){return null}')
CHROME = next((c for c in [os.environ.get('AEW_CHROMIUM'), '/usr/bin/chromium'] if c and pathlib.Path(c).exists()), None)
checks = {}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v70-p4-') as tmp:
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
            n0 = J("window.__AEW.state.tabs.length")
            pg.click('#url')
            J("""(()=>{const u=document.querySelector('#url');const dt=new DataTransfer();dt.setData('text/plain',"curl -X POST 'https://api.example.com/v1/users?page=2' -H 'Content-Type: application/json' -H 'X-Trace: abc' -d '{\\"name\\":\\"An\\"}'");
               u.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))})()""")
            pg.wait_for_timeout(600)
            t = J("(()=>{const t=window.__AEW.T();return {n:window.__AEW.state.tabs.length,m:t.req.method,u:t.req.url,h:(t.req.headers||[]).filter(x=>x.k).map(x=>x.k),b:(t.req.body||{}).mode,name:t.req.name,url:document.querySelector('#url').value}})()")
            print('  imported', t)
            # (the source build imports into the CURRENT tab, like Postman, with Ctrl+Z to undo — older builds opened a draft tab)
            undo = J("!!(window.__AEW.T()._curlUndo)")
            checks['pasting a cURL into the URL bar imports it (new draft tab)'] = (t['n'] == n0 + 1 or (t['n'] == n0 and undo)) and t['m'] == 'POST' and t['u'].startswith('https://api.example.com/v1/users') and 'X-Trace' in t['h'] and t['b'] == 'raw'
            # auto-name: fresh tab, type a URL
            pg.keyboard.press('Control+t'); pg.wait_for_timeout(400)
            pg.click('#url'); pg.keyboard.type('https://api.example.com/v2/orders/42/items', delay=5); pg.wait_for_timeout(900)
            checks['unsaved "Untitled request" is named after method + path'] = J("window.__AEW.T().req.name") == 'GET /…/42/items' and J("document.querySelector('.tabstrip>.rtab.active .tname').textContent") == 'GET /…/42/items'
            J("(()=>{const t=window.__AEW.T();t.req.name='My custom name';window.__AEW.renderAll()})()"); pg.wait_for_timeout(200)
            pg.click('#url'); pg.keyboard.press('End'); pg.keyboard.type('?x=1', delay=5); pg.wait_for_timeout(900)
            checks['a name you typed is never overwritten'] = J("window.__AEW.T().req.name") == 'My custom name'
            checks['no uncaught page errors'] = not errors
            J("AEWOrbitFX('auto')")
            browser.close()
    finally:
        proc.terminate()
for k, v in checks.items(): print(('PASS' if v else 'FAIL'), k)
failed = [k for k, v in checks.items() if not v]
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V70 P4: {len(checks)}/{len(checks)} PASS')
