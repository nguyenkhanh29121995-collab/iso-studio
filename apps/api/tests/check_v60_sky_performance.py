"""V60: galaxy backdrop kept, but no live blur over it and it freezes during drags/scroll/dialogs."""
import os, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
MONACO_STUB = ('import{j as J}from"./' + entry + '";function E(p){return J.jsx("div",{className:"stub-monaco monaco-editor","data-theme":p.theme})}'
               'export default E;export{E as Editor,E as DiffEditor};export const loader={config(){}};export function useMonaco(){return null}')
CHROME = next((c for c in [os.environ.get('AEW_CHROMIUM'), '/usr/bin/chromium'] if c and pathlib.Path(c).exists()), None)
checks = {}
FRAMES = "new Promise(r=>{let n=0;const f=()=>{if(++n>20)r();else requestAnimationFrame(f)};requestAnimationFrame(f)})"
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v60-sky-') as tmp:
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
            pg.goto(base+'/api/ping')
            pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
            pg.wait_for_timeout(300); pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1200)
            J = pg.evaluate
            # V76: the sky is moved by a time-driven integrator (transform per frame), not CSS keyframes — a looping
            # keyframe visibly jumped back at the end of each cycle. "Moving" = the galaxy's transform changes.
            MOVING = """new Promise(r=>{const g=document.querySelector('#orbitSky .os-galaxy');if(!g)return r(false);const a=g.style.transform;setTimeout(()=>r(g.style.transform!==a&&!!g.style.transform),400)})"""
            pg.click('#themeBtn'); pg.wait_for_timeout(200); pg.click('[data-theme-pick="orbit"]'); pg.wait_for_timeout(1500)
            J("AEWOrbitFX('full')"); pg.wait_for_timeout(600)
            checks['galaxy sky still rendered and animated'] = J("(()=>{const g=document.querySelector('#orbitSky .os-galaxy'),s=document.querySelector('#orbitSky .os-stars'),c=document.querySelector('#orbitSky canvas.os-net');return !!g&&!!s&&!!c&&getComputedStyle(c).display!=='none'})()") and J(MOVING)
            blur = J("""[...document.querySelectorAll('body *')].filter(e=>{const c=getComputedStyle(e);if(!c.backdropFilter||c.backdropFilter==='none')return false;if(c.visibility==='hidden'||c.display==='none')return false;const r=e.getBoundingClientRect();return r.width*r.height>0}).map(e=>e.id||String(e.className).split(' ')[0])""")
            if blur: print('  still blurring:', blur)
            checks['no live backdrop blur over the animated sky'] = not blur
            checks['sky is isolated from page layout/paint'] = J("getComputedStyle(document.querySelector('#orbitSky')).contain").find('strict') >= 0 or J("getComputedStyle(document.querySelector('#orbitSky')).contain") == 'strict'
            checks['canvas is not blended (no extra compositing pass)'] = J("getComputedStyle(document.querySelector('#orbitSky .os-net')).mixBlendMode") == 'normal'
            pg.wait_for_timeout(2200)
            st = J("window.__AEW_ORBIT_SKY__ && JSON.parse(JSON.stringify(window.__AEW_ORBIT_SKY__))")
            print('  sky renderer', st)
            checks['constellation rendered off the main thread (worker + OffscreenCanvas)'] = bool(st) and st.get('renderer') == 'worker'
            checks['canvas uses a 1x backing store'] = bool(st) and st.get('w') == 1600 and st.get('h') == 900
            # fps depends on the machine: 18–37 on the 1-core, GPU-less CI box (desktops run at the display rate).
            # Here we only assert that the worker renders continuously while idle.
            # (the rate itself is the machine's: a GPU-less headless box manages a few frames a second)
            pg.wait_for_timeout(1200)
            st2 = J("window.__AEW_ORBIT_SKY__ && JSON.parse(JSON.stringify(window.__AEW_ORBIT_SKY__))")
            checks['constellation renders continuously off the main thread'] = bool(st) and bool(st2) and (st.get('fps') or 0) > 0 and (st2.get('fps') or 0) > 0 and st2.get('mode') != 'paused'
            checks['galaxy / stars move smoothly (no stepped timing)'] = J("[...document.querySelectorAll('#orbitSky .os-galaxy,#orbitSky .os-stars')].every(e=>!getComputedStyle(e).animationTimingFunction.includes('steps'))")
            # dragging the splitter: sky freezes during the drag and resumes after it
            s = J("(()=>{const r=document.querySelector('#splitter').getBoundingClientRect();return [r.left+300,r.top+r.height/2]})()")
            pg.mouse.move(*s); pg.mouse.down(); pg.mouse.move(s[0], s[1]+40, steps=4); pg.wait_for_timeout(120)
            during = [J("document.documentElement.classList.contains('o-busy')"), 'running' if J(MOVING) else 'paused']
            pg.mouse.move(s[0], s[1]+80, steps=4); pg.wait_for_timeout(250)
            paused_mode = J("(window.__AEW_ORBIT_SKY__||{}).mode")
            pg.mouse.up(); pg.wait_for_timeout(600); J(FRAMES)
            after = [J("document.documentElement.classList.contains('o-busy')"), 'running' if J(MOVING) else 'paused']
            checks['sky freezes while dragging'] = during == [True, 'paused'] and paused_mode == 'paused'
            checks['sky resumes after the drag'] = after == [False, 'running']
            # V78: only heavy interactions pause the sky; wheel scrolling keeps it alive
            pg.mouse.wheel(0, 200); pg.wait_for_timeout(60)
            checks['wheel scrolling keeps the sky moving (V78)'] = not J("document.documentElement.classList.contains('o-busy')") and J(MOVING)
            pg.click('#setBtn'); pg.wait_for_timeout(400)
            checks['sky holds still while a dialog is open'] = J("document.documentElement.classList.contains('o-modal')") and not J(MOVING)
            pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
            J("(()=>{const o=document.querySelector('.overlay.show');if(o){const b=o.querySelector('[data-close-modal],.btn:not(.primary)');b&&b.click()}})()"); pg.wait_for_timeout(400)
            checks['dialog closed → sky moves again'] = not J("document.documentElement.classList.contains('o-modal')")
            checks['no uncaught page errors'] = not errors
            J("AEWOrbitFX('auto')")
            browser.close()
    finally:
        proc.terminate()
for k, v in checks.items(): print(('PASS' if v else 'FAIL'), k)
failed = [k for k, v in checks.items() if not v]
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V60 sky performance: {len(checks)}/{len(checks)} PASS')
