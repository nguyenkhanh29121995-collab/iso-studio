"""V51 regression: Schema/Scripts editors resize together with the request/response split."""
import json, os, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
MONACO_STUB = ('import{j as J}from"./' + entry + '";function E(p){return J.jsx("div",{className:"stub-monaco monaco-editor","data-theme":p.theme})}'
               'export default E;export{E as Editor,E as DiffEditor};export const loader={config(){}};export function useMonaco(){return null}')
CHROME = next((c for c in [os.environ.get('AEW_CHROMIUM'), '/usr/bin/chromium'] if c and pathlib.Path(c).exists()), None)
GEO = """()=>{const g=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {top:r.top,h:r.height,bottom:r.bottom,ch:e.clientHeight}};
return {req:g('.pane-req'),panel:g('#reqPanel'),split:g('#splitter'),res:g('.pane-res'),schema:g('#schemaText'),grip:g('#schemaText+.aew-edgrip'),editor:g('#reqPanel>.editor'),ta:g('#preScript')}}"""
checks = {}

def drag(pg, x, y, dy):
    pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x, y+dy, steps=10); pg.mouse.up(); pg.wait_for_timeout(300)

def drag_sel(pg, sel, dy):
    r = pg.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}", sel)
    drag(pg, r[0], r[1], dy)

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v51-resize-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT/'app', p/'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT/'plugins', p/'plugins')
    shutil.copytree(DIST, p/'frontend-dist')
    for f in ['app.py', 'postman-clone.html']:
        shutil.copy2(ROOT/f, p/f)
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=30)
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f'http://127.0.0.1:{port}'
    try:
        for _ in range(100):
            try:
                urllib.request.urlopen(base+'/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox']) if CHROME else pw.chromium.launch(args=['--no-sandbox'])
            pg = browser.new_context(viewport={'width': 1500, 'height': 950}).new_page(); errors = []
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.route('**/index-BD3M2ndz-*.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body=MONACO_STUB))
            pg.goto(base+'/api/ping')
            pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
            pg.wait_for_timeout(300)
            pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1200)

            # Schema: the grip moves the editor AND the split by the same amount.
            pg.click('#reqTabs [data-rt="schema"]'); pg.wait_for_selector('#schemaText+.aew-edgrip')
            g0 = pg.evaluate(GEO)
            checks['schema editor + grip visible in default split'] = g0['grip']['bottom'] <= g0['panel']['bottom']
            drag_sel(pg, '#schemaText+.aew-edgrip', 120); g1 = pg.evaluate(GEO)
            checks['schema grip grows editor'] = abs((g1['schema']['h']-g0['schema']['h'])-120) <= 2
            checks['pane-res follows schema grip'] = abs((g1['split']['top']-g0['split']['top'])-120) <= 2
            drag_sel(pg, '#schemaText+.aew-edgrip', -80); g2 = pg.evaluate(GEO)
            checks['schema grip shrinks editor and split together'] = abs((g1['schema']['h']-g2['schema']['h'])-80) <= 2 and abs((g1['split']['top']-g2['split']['top'])-80) <= 2
            drag_sel(pg, '#schemaText+.aew-edgrip', 900); g3 = pg.evaluate(GEO)
            # V71: the response may be dragged all the way down to its header (it used to stop at a 100 px CSS floor)
            head_h = pg.evaluate("Math.round(document.querySelector('.pane-res .res-head').getBoundingClientRect().height)")
            checks['split stops at response minimum, grip stays visible'] = g3['res']['h'] >= head_h - 1 and g3['grip']['bottom'] <= g3['panel']['bottom']+1
            checks['split persisted on the tab'] = pg.evaluate("window.__AEW.T().requestPaneHeight") == round(g3['req']['h'])
            pg.wait_for_timeout(800); pg.reload(); pg.wait_for_selector('#url'); pg.wait_for_timeout(1200)
            checks['split survives a reload'] = pg.evaluate("window.__AEW.T().requestPaneHeight") == round(g3['req']['h'])
            pg.click('#reqTabs [data-rt="schema"]'); pg.wait_for_selector('#schemaText+.aew-edgrip')

            # Scripts: the editor (and its textarea scrollbar) always fits the panel.
            pg.click('#reqTabs [data-rt="scripts"]'); pg.wait_for_selector('#preScript')
            pg.evaluate("""(()=>{const t=document.querySelector('#preScript');t.value=Array.from({length:80},(_,i)=>'x'+i).join('\\n');t.dispatchEvent(new Event('input',{bubbles:true}))})()""")
            ok = True
            for target in (100, 140, 200, 260, 340, 480, 620):
                cur = pg.evaluate("document.querySelector('.pane-req').getBoundingClientRect().height")
                s = pg.evaluate("(()=>{const r=document.querySelector('#splitter').getBoundingClientRect();return [r.left+300,r.top]})()")
                drag(pg, s[0], s[1], target-cur)
                g = pg.evaluate(GEO)
                fits = g['editor']['bottom'] <= g['panel']['bottom']+.5 and g['ta']['ch'] <= g['editor']['h']
                if not fits: print('  scripts overflow at', target, g['editor'], g['panel'], g['ta'])
                ok = ok and fits
            checks['script editor + scrollbar never clipped by the pane'] = ok
            g4 = pg.evaluate(GEO); drag_sel(pg, '#reqPanel>.editor+.aew-edgrip', -60); g5 = pg.evaluate(GEO)
            checks['script grip moves the split'] = abs((g4['split']['top']-g5['split']['top'])-60) <= 2 and g5['editor']['bottom'] <= g5['panel']['bottom']+.5
            checks['no uncaught page errors'] = not errors
            browser.close()
    finally:
        proc.terminate()

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items():
    print(('PASS' if v else 'FAIL'), k)
if failed:
    raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V51 editor resize: {len(checks)}/{len(checks)} PASS')
