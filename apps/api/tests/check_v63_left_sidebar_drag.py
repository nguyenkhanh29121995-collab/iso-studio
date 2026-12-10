"""V63: in Orbit, the left sidebar follows the cursor while resizing and collapses without a jump."""
import os, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
MONACO_STUB = ('import{j as J}from"./' + entry + '";function E(p){return J.jsx("div",{className:"stub-monaco monaco-editor","data-theme":p.theme})}'
               'export default E;export{E as Editor,E as DiffEditor};export const loader={config(){}};export function useMonaco(){return null}')
CHROME = next((c for c in [os.environ.get('AEW_CHROMIUM'), '/usr/bin/chromium'] if c and pathlib.Path(c).exists()), None)
checks = {}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v63-sidebar-') as tmp:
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
            if J("document.querySelector('#leftSidebar').classList.contains('collapsed')"): pg.click('[data-left-panel="collections"]'); pg.wait_for_timeout(500)
            right = lambda: J("Math.round(document.querySelector('#leftSidebar').getBoundingClientRect().right)")
            sp = J("(()=>{const r=document.querySelector('#sideSplitter').getBoundingClientRect();return [r.left+r.width/2,r.top+200]})()")
            offset = sp[0] - right()
            pg.mouse.move(*sp); pg.mouse.down()
            x = sp[0]; track = []
            while x > 40:
                x -= 20; pg.mouse.move(x, sp[1]); pg.wait_for_timeout(25); track.append((x, right()))
            floor = track[-1][1]; before = right()
            pg.mouse.up(); pg.wait_for_timeout(400)
            after = right(); collapsed = J("document.querySelector('#leftSidebar').classList.contains('collapsed')")
            follow = [abs((cx - offset) - r) for cx, r in track if cx - offset > floor + 30]
            checks['left sidebar follows the cursor while shrinking'] = bool(follow) and max(follow) <= 16
            checks['sidebar width never increases while dragging left'] = all(b[1] <= a[1] for a, b in zip(track, track[1:]))
            checks['it reaches the rail before release (no freeze)'] = track[-1][1] == track[-2][1] and floor < 110
            checks['collapsing on release causes no jump'] = collapsed and abs(after - before) <= 2
            pg.mouse.move(*J("(()=>{const r=document.querySelector('#sideSplitter').getBoundingClientRect();return [r.left+r.width/2,r.top+200]})()")); pg.mouse.down()
            xs = J("document.querySelector('#sideSplitter').getBoundingClientRect().left"); grow = []
            for dx in range(40, 320, 40): pg.mouse.move(xs + dx, 300); pg.wait_for_timeout(25); grow.append(right())
            pg.mouse.up(); pg.wait_for_timeout(300)
            checks['re-opening by drag grows smoothly'] = all(b > a for a, b in zip(grow[1:], grow[2:])) and not J("document.querySelector('#leftSidebar').classList.contains('collapsed')")
            checks['no uncaught page errors'] = not errors
            J("AEWOrbitFX('auto')")
            browser.close()
    finally:
        proc.terminate()
for k, v in checks.items(): print(('PASS' if v else 'FAIL'), k)
failed = [k for k, v in checks.items() if not v]
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V63 left sidebar drag: {len(checks)}/{len(checks)} PASS')
