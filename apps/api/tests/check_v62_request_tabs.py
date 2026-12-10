"""V62: request tabs share one clipped shape, join the card seamlessly; compact URL row."""
import os, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
MONACO_STUB = ('import{j as J}from"./' + entry + '";function E(p){return J.jsx("div",{className:"stub-monaco monaco-editor","data-theme":p.theme})}'
               'export default E;export{E as Editor,E as DiffEditor};export const loader={config(){}};export function useMonaco(){return null}')
CHROME = next((c for c in [os.environ.get('AEW_CHROMIUM'), '/usr/bin/chromium'] if c and pathlib.Path(c).exists()), None)
checks = {}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v62-tabs-') as tmp:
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
            for _ in range(2): pg.keyboard.press('Control+t'); pg.wait_for_timeout(300)
            J("(()=>{const A=window.__AEW;const ts=A.state.tabs.filter(x=>!x.kind);A.state.active=ts[1].id;A.renderAll()})()"); pg.wait_for_timeout(400)
            shapes = J("[...document.querySelectorAll('.tabstrip>.rtab')].map(t=>{const c=getComputedStyle(t);return [Math.round(t.getBoundingClientRect().height),c.borderTopLeftRadius,c.borderTopRightRadius,c.borderBottomLeftRadius]})")
            checks['all tabs share one shape (same height, equal top radii, flat bottom)'] = len({tuple(x) for x in shapes}) == 1 and shapes[0][1] == shapes[0][2] and shapes[0][3] == '0px'
            checks['no square "feet" painted outside the tabs'] = J("[...document.querySelectorAll('.tabstrip>.rtab')].every(t=>['::before','::after'].every(p=>getComputedStyle(t,p).content==='none'))")
            checks['tab fill is clipped to its rounded shape'] = J("[...document.querySelectorAll('.tabstrip>.rtab')].every(t=>getComputedStyle(t).overflow==='hidden'&&getComputedStyle(t).backgroundClip.startsWith('padding-box'))")
            checks['active tab sits on the card edge'] = J("Math.abs(document.querySelector('.tabstrip>.rtab.active').getBoundingClientRect().bottom-document.querySelector('.request-workspace>.orbit-crumbs').getBoundingClientRect().top)<=1")
            J("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))")   # gap is re-measured on the next frame(s)
            checks['card edge opens under the active tab'] = J("""(()=>{const ws=document.querySelector('.request-workspace'),t=document.querySelector('.tabstrip>.rtab.active').getBoundingClientRect(),c=document.querySelector('.request-workspace>.orbit-crumbs').getBoundingClientRect();
              const l=parseFloat(getComputedStyle(ws).getPropertyValue('--o-tab-l')),w=parseFloat(getComputedStyle(ws).getPropertyValue('--o-tab-w'));return Math.abs(l-(t.left-c.left+1))<=1.5&&Math.abs(w-(t.width-2))<=1.5})()""")
            checks['inactive first tab sits flush on a square card corner (no notch)'] = J("""(()=>{const t=document.querySelector('.tabstrip>.rtab:first-child'),c=document.querySelector('.request-workspace>.orbit-crumbs');
              const tr=t.getBoundingClientRect(),cr=c.getBoundingClientRect();return !t.classList.contains('active')&&Math.abs(tr.left-cr.left)<=1&&getComputedStyle(c).borderTopLeftRadius==='0px'})()""")
            checks['card gradient starts at its border (no dark seam)'] = J("getComputedStyle(document.querySelector('.request-workspace>.orbit-crumbs')).backgroundOrigin.startsWith('border-box')")
            h = J("(()=>{const g=s=>Math.round(document.querySelector(s).getBoundingClientRect().height);return [g('.urlwrap'),g('#methodButton'),g('#send')]})()")
            checks['URL field, method and Send are one compact 40px row'] = h == [40, 40, 40]
            checks['method + URL text at 14px'] = J("[getComputedStyle(document.querySelector('#methodButton')).fontSize,getComputedStyle(document.querySelector('#url')).fontSize,getComputedStyle(document.querySelector('.url-hl')).fontSize]") == ['14px', '14px', '14px']
            checks['no uncaught page errors'] = not errors
            J("AEWOrbitFX('auto')")
            browser.close()
    finally:
        proc.terminate()
for k, v in checks.items(): print(('PASS' if v else 'FAIL'), k)
failed = [k for k, v in checks.items() if not v]
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V62 request tabs: {len(checks)}/{len(checks)} PASS')
