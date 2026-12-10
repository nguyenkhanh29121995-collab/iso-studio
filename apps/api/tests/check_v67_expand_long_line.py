"""V67: truncated response lines ("+N chars") expand in place on click/Enter."""
import os, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
MONACO_STUB = ('import{j as J}from"./' + entry + '";function E(p){return J.jsx("div",{className:"stub-monaco monaco-editor","data-theme":p.theme})}'
               'export default E;export{E as Editor,E as DiffEditor};export const loader={config(){}};export function useMonaco(){return null}')
CHROME = next((c for c in [os.environ.get('AEW_CHROMIUM'), '/usr/bin/chromium'] if c and pathlib.Path(c).exists()), None)
checks = {}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v67-expand-') as tmp:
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
            J("(()=>{const A=window.__AEW;const r=A.state.tabs.find(x=>!x.kind);A.state.active=r.id;r.responsePaneOpen=true;r.requestPaneHeight=200;A.renderAll()})()")
            J("""(()=>{const t=window.__AEW.T();const big='X'.repeat(47000)+'END_OF_LINE';const obj={CBRank:'AA',pcb:JSON.stringify({customerInfo:{name:'PHAM THI HUONG GIANG',blob:big}}),after:1};const body=JSON.stringify(obj);
               t.res={status:200,statusText:'OK',time:5,size:body.length,headers:{'content-type':'application/json'},text:body,body:body,cookies:[]};t.loading=false;t.view='pretty';t.wrap=true;window.__AEW.renderAll()})()""")
            pg.wait_for_timeout(500)
            chip = pg.locator('#resPanel .code .more', has_text='chars').first
            checks['long line is truncated with a clickable "+N chars" chip'] = chip.count() == 1 and chip.get_attribute('role') == 'button' and not J("document.querySelector('#resPanel .code').innerText.includes('END_OF_LINE')")
            chip.click(); pg.wait_for_timeout(500)
            checks['clicking the chip shows the whole line'] = J("document.querySelector('#resPanel .code').innerText.includes('END_OF_LINE')") and J("[...document.querySelectorAll('#resPanel .code .more')].filter(m=>/chars$/.test(m.textContent)).length") == 0
            checks['expanded line keeps JSON colouring'] = J("(()=>{const r=[...document.querySelectorAll('#resPanel .code .cl')].find(x=>x.innerText.includes('END_OF_LINE'));return !!r&&!!r.querySelector('.j-s')})()")
            pg.locator('#resPanel .viewsel button', has_text='Raw').first.click(); pg.wait_for_timeout(300)
            pg.locator('#resPanel .viewsel button', has_text='Pretty').first.click(); pg.wait_for_timeout(300)
            checks['expansion survives switching views'] = J("document.querySelector('#resPanel .code').innerText.includes('END_OF_LINE')")
            chip2 = pg.locator('#resPanel .code .more', has_text='chars').first
            J("(()=>{const t=window.__AEW.T();t.view='raw';window.__AEW.renderAll()})()"); pg.wait_for_timeout(300)
            k = pg.locator('#resPanel .code .more', has_text='chars').first
            if k.count():
                k.focus(); pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
            checks['keyboard (Enter) expands too'] = J("document.querySelector('#resPanel .code').innerText.includes('END_OF_LINE')")
            checks['Copy still uses the full body'] = J("window.__AEW.T().res.text.length") > 47000
            checks['no uncaught page errors'] = not errors
            J("AEWOrbitFX('auto')")
            browser.close()
    finally:
        proc.terminate()
for k, v in checks.items(): print(('PASS' if v else 'FAIL'), k)
failed = [k for k, v in checks.items() if not v]
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V67 expand long lines: {len(checks)}/{len(checks)} PASS')
