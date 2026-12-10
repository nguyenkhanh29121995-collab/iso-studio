"""Visual regression: key screens compared with stored baselines (tolerant pixel diff).

Baselines are machine-specific (fonts, rasteriser). On a new machine run once with --update;
the check SKIPs when no baseline for the current platform/Chromium exists."""
import os, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
MONACO_STUB = ('import{j as J}from"./' + entry + '";function E(p){return J.jsx("div",{className:"stub-monaco monaco-editor","data-theme":p.theme})}'
               'export default E;export{E as Editor,E as DiffEditor};export const loader={config(){}};export function useMonaco(){return null}')
CHROME = next((c for c in [os.environ.get('AEW_CHROMIUM'), '/usr/bin/chromium'] if c and pathlib.Path(c).exists()), None)
checks = {}
BASE = ROOT / 'tests' / 'visual_baseline'
UPDATE = '--update' in sys.argv
SCREENS = [  # (name, theme, width, height)
    ('dark-1600', 'dark', 1600, 900),
    ('orbit-1600', 'orbit', 1600, 900),
    ('orbit-1280', 'orbit', 1280, 760),
]
TOL_MEAN, TOL_CHANGED = 2.0, 0.015   # mean abs diff /255, share of pixels changed by > 24/255

def fingerprint(browser):
    import platform
    return f"{platform.system()}-{platform.machine()}|chromium {browser.version}"

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='visual-') as tmp:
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
            fp = fingerprint(browser)
            meta = BASE / 'meta.txt'
            if not UPDATE and (not meta.exists() or meta.read_text().strip() != fp):
                print(f'SKIP visual regression: no baseline for this machine ({fp}). Run: python3 tests/check_visual_regression.py --update')
                browser.close(); proc.terminate(); raise SystemExit(0)
            ctx = browser.new_context(viewport={'width': 1600, 'height': 900}, reduced_motion='reduce')
            pg = ctx.new_page(); errors = []
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.route('**/index-BD3M2ndz-*.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body=MONACO_STUB))
            pg.goto(base+'/api/ping')
            pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
            pg.wait_for_timeout(300); pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1200)
            J = pg.evaluate
            from PIL import Image, ImageChops
            import numpy as np, io
            BASE.mkdir(parents=True, exist_ok=True)
            for name, theme, w, h in SCREENS:
                pg.set_viewport_size({'width': w, 'height': h})
                J(f"(()=>{{document.querySelector('#themeBtn').click();const b=document.querySelector('[data-theme-pick=\"{theme}\"]');b&&b.click()}})()"); pg.wait_for_timeout(500)
                J("typeof AEWOrbitFX==='function'&&AEWOrbitFX('lite')")
                J("(()=>{const A=window.__AEW;const r=A.state.tabs.find(x=>!x.kind);A.state.active=r.id;r.req.url='{{baseUrl}}/posts';r.responsePaneOpen=true;r.requestPaneHeight=null;document.querySelector('.pane-req')&&document.querySelector('.pane-req').style.removeProperty('height');A.renderAll()})()")
                J("""(()=>{const t=window.__AEW.T();const arr=[];for(let i=0;i<30;i++)arr.push({id:i,name:'User '+i});const body=JSON.stringify(arr);
                   t.res={status:200,statusText:'OK',time:5,size:body.length,headers:{'content-type':'application/json'},text:body,body:body,cookies:[]};t.loading=false;t.view='pretty';window.__AEW.renderAll()})()""")
                # hide what legitimately changes between runs (starfield canvas, clocks, toasts, cursor glow)
                J("""(()=>{let st=document.getElementById('vr-freeze');if(!st){st=document.createElement('style');st.id='vr-freeze';document.head.appendChild(st)}
                   st.textContent='#orbitSky,.o-spot,.o-spot-rim,#aewToasts,#aewTip,.when,.foot-body{visibility:hidden!important}*{caret-color:transparent!important;animation:none!important;transition:none!important}'})()""")
                pg.mouse.move(2, h - 2); pg.wait_for_timeout(700)
                shot = Image.open(io.BytesIO(pg.screenshot())).convert('RGB')
                ref = BASE / f'{name}.png'
                if UPDATE:
                    shot.save(ref); checks[f'{name}: baseline written'] = True; continue
                if not ref.exists(): checks[f'{name}: baseline exists'] = False; continue
                b = Image.open(ref).convert('RGB')
                if b.size != shot.size: checks[f'{name}: same size as baseline'] = False; continue
                d = np.asarray(ImageChops.difference(b, shot).convert('L'), dtype=np.float32)
                mean, changed = float(d.mean()), float((d > 24).mean())
                ok = mean <= TOL_MEAN and changed <= TOL_CHANGED
                if not ok:
                    out = ROOT / 'tests' / 'visual_diff'; out.mkdir(exist_ok=True)
                    shot.save(out / f'{name}.actual.png')
                    Image.fromarray(np.clip(d * 4, 0, 255).astype('uint8')).save(out / f'{name}.diff.png')
                print(f'  {name}: mean diff {mean:.2f}/255, changed {changed*100:.2f}%')
                checks[f'{name}: matches baseline'] = ok
            if UPDATE: meta.write_text(fp + '\n')
            checks['no uncaught page errors'] = not errors
            browser.close()
    finally:
        proc.terminate()
for k, v in checks.items(): print(('PASS' if v else 'FAIL'), k)
failed = [k for k, v in checks.items() if not v]
if failed: raise SystemExit('Failed: ' + ', '.join(failed) + ' (see tests/visual_diff/)')
print(f'Visual regression: {len(checks)}/{len(checks)} PASS')
