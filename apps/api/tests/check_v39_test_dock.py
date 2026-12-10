"""V39 AI Tests split dock — real-browser regression test (optional: needs Playwright + Chromium).

Covers: split layout (response never covered), semantic highlighting, editor alignment,
run results, syntax validation, duplicate-safe append, replace confirmation, keyboard,
narrow layout, draft restore, and modal accessibility for AI Debug.
"""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP V39 test dock: playwright is not installed'); raise SystemExit(0)

ROOT = pathlib.Path(__file__).resolve().parents[1]
TESTS = '''```javascript
// Status
pm.test("Status code is 200", function () {
    pm.response.to.have.status(200);
});
const jsonData = pm.response.json();
pm.test("Body fields", () => {
    pm.expect(jsonData).to.have.property("ok", true);
    pm.expect(jsonData.storage).to.eql("sqlite");
    pm.expect(jsonData.platform).to.be.a("string").that.is.not.empty;
});
pm.test("Deliberately wrong", () => {
    pm.expect(jsonData.storage).to.eql("postgres");
});
```'''
checks, ai_calls = {}, {'n': 0}

def boot(tmp):
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT/'app', p/'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT/'plugins', p/'plugins'); shutil.copytree(ROOT/'frontend-dist', p/'frontend-dist')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT/f, p/f)
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=30)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f'http://127.0.0.1:{port}'
    for _ in range(100):
        try: urllib.request.urlopen(base+'/api/ping', timeout=1); break
        except Exception: time.sleep(.1)
    return proc, base

def ai(route):
    body = json.loads(route.request.post_data)
    if 'Generate ONLY' in body['messages'][0]['content']:
        ai_calls['n'] += 1; text = TESTS
    else:
        text = '## Findings\n- ok'
    route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'text': text}))

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v39-dock-') as tmp:
    proc, base = boot(tmp)
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(); pg = browser.new_page(viewport={'width': 1500, 'height': 950})
            errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.route('**/cdn.jsdelivr.net/**', lambda r: r.abort()); pg.route('**/api/ai/chat', ai)
            pg.goto(base+'/api/ping')
            pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
            pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1500)
            pg.fill('#url', base+'/api/ping'); pg.click('#send'); pg.wait_for_timeout(1200)
            pg.evaluate("window.__AEW.T().req.tests=''")

            pg.click('#aewAiTests'); pg.wait_for_selector('#aewTestDock'); pg.wait_for_selector('#aewDockResults:not([hidden])', timeout=8000)
            lay = pg.evaluate("""()=>{const d=document.querySelector('#aewTestDock').getBoundingClientRect(),r=document.querySelector('#resPanel').getBoundingClientRect(),p=document.querySelector('.pane-res').getBoundingClientRect();
              return {modal:!!document.querySelector('#aewProModal'),inside:d.top>=p.top-1&&d.bottom<=p.bottom+1&&d.right<=p.right+1,sideBySide:d.left>=r.right-1,resW:r.width,backdrop:!!document.querySelector('[style*="rgba(0, 0, 0"]')}}""")
            checks['Split: dock inside response pane, response still visible, no modal'] = not lay['modal'] and lay['inside'] and lay['sideBySide'] and lay['resW'] > 300

            tok = pg.evaluate("""()=>{const pre=document.querySelector('.aew-generated-highlight');const cls=t=>{const s=[...pre.querySelectorAll('span')].find(x=>x.textContent===t);return s?s.className:null};
              return {title:cls('"Status code is 200"'),field:cls('storage'),assert:cls('eql'),value:cls('"sqlite"'),lit:cls('true'),chain:cls('have'),not:cls('not'),kw:cls('const'),pm:cls('expect'),num:cls('200')}}""")
            checks['Highlight: title / field / assertion / value / chain / not / syntax / pm API classified'] = tok == {
                'title': 'tk-title', 'field': 'tk-field', 'assert': 'tk-assert', 'value': 'tk-str', 'lit': 'tk-lit', 'chain': 'tk-chain', 'not': 'tk-not', 'kw': 'tk-kw', 'pm': 'tk-pm', 'num': 'tk-num'}
            colours = pg.evaluate("""()=>{const pre=document.querySelector('.aew-generated-highlight');const c=k=>{const s=pre.querySelector('.'+k);return s?getComputedStyle(s).color:null};
              return ['tk-str','tk-field','tk-assert','tk-chain','tk-kw','tk-pm','tk-title'].map(c)}""")
            checks['Highlight: seven token groups use seven different colours'] = None not in colours and len(set(colours)) == 7
            align = pg.evaluate("""()=>{const ta=document.querySelector('#aewGeneratedTests');const lh=parseFloat(getComputedStyle(ta).lineHeight);const g=[...document.querySelectorAll('.aew-dock-gutter div')].map(d=>d.getBoundingClientRect().height);
              const pre=document.querySelector('.aew-generated-highlight code');return {lh,pre:pre.getBoundingClientRect().height/Math.max(1,ta.value.split('\\n').length),g:g[0]}}""")
            checks['Editor: highlight, gutter and textarea share one line height'] = abs(align['pre']-align['lh']) < .6 and abs(align['g']-align['lh']) < .6

            res = pg.evaluate("document.querySelector('#aewDockResults').innerText")
            checks['Run: results shown with the failing test and its message'] = '2 passed' in res and '1 failed' in res and 'Deliberately wrong' in res and 'postgres' in res

            pg.click('#aewApplyTests'); pg.wait_for_timeout(500)
            first = pg.evaluate("window.__AEW.T().req.tests")
            nav = pg.evaluate("({rt:(document.querySelector('#reqTabs .subtab.active')||{}).dataset?.rt,post:!!document.querySelector('[data-script=\"post\"].active')})")
            checks['Append: tests added, request marked dirty, Post-response opened'] = 'Status code is 200' in first and pg.evaluate("!!window.__AEW.T().dirty") and nav == {'rt': 'scripts', 'post': True}
            pg.click('#aewApplyTests'); pg.wait_for_timeout(300)
            second = pg.evaluate("window.__AEW.T().req.tests"); status = pg.evaluate("document.querySelector('#aewDockStatus').innerText")
            checks['Append twice: no duplicate tests or redeclared const'] = second == first and 'Nothing new' in status
            checks['Merged script is valid JavaScript'] = pg.evaluate("window.__AEW_TEST_DOCK__.validateTestScript(window.__AEW.T().req.tests).ok")

            before = pg.evaluate("window.__AEW.T().req.tests")
            pg.evaluate("(t=>{t.value=t.value.replace(/\\}\\);\\s*$/,'');t.dispatchEvent(new Event('input'))})(document.querySelector('#aewGeneratedTests'))")
            pg.wait_for_timeout(150)
            err = pg.evaluate("({status:document.querySelector('#aewDockStatus').innerText,gutterErr:!!document.querySelector('.aew-dock-gutter .err')})")
            pg.click('#aewApplyTests'); pg.wait_for_timeout(200)
            checks['Syntax error: reported with line, gutter marked, nothing appended'] = 'Line' in err['status'] and err['gutterErr'] and pg.evaluate("window.__AEW.T().req.tests") == before

            pg.evaluate("(t=>{t.value='';t.dispatchEvent(new Event('input'))})(document.querySelector('#aewGeneratedTests'))")
            pg.click('#aewGeneratedTests'); pg.keyboard.press('Tab'); pg.keyboard.type('x')
            checks['Keyboard: Tab indents inside the editor'] = pg.evaluate("document.activeElement.id==='aewGeneratedTests'&&document.activeElement.value==='  x'")
            pg.evaluate("(t=>{t.value='pm.test(\"only\", () => {});';t.dispatchEvent(new Event('input'))})(document.querySelector('#aewGeneratedTests'))")
            pg.click('[data-dock-act="replace"]'); pg.wait_for_timeout(150)
            armed = pg.evaluate("window.__AEW.T().req.tests") == before and pg.evaluate("document.querySelector('[data-dock-act=\"replace\"]').textContent") == 'Confirm replace'
            pg.click('[data-dock-act="replace"]'); pg.wait_for_timeout(300)
            checks['Replace: needs a second click, then replaces'] = armed and pg.evaluate("window.__AEW.T().req.tests").strip() == 'pm.test("only", () => {});'

            pg.click('#aewGeneratedTests'); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
            closed = pg.locator('#aewTestDock').count() == 0 and 'aew-split' not in pg.evaluate("document.querySelector('.pane-res').className")
            calls = ai_calls['n']; pg.click('#aewAiTests'); pg.wait_for_selector('#aewTestDock'); pg.wait_for_timeout(500)
            checks['Escape closes; reopening restores the draft without a new AI call'] = closed and ai_calls['n'] == calls and 'only' in pg.evaluate("document.querySelector('#aewGeneratedTests').value")
            pg.click('#aewAiTests'); pg.wait_for_timeout(200)
            checks['AI Tests button toggles the dock'] = pg.locator('#aewTestDock').count() == 0

            pg.set_viewport_size({'width': 1280, 'height': 720}); pg.wait_for_timeout(300)
            pg.locator('[data-right-panel="ai"]').first.click(); pg.wait_for_timeout(600)
            pg.click('#aewAiTests'); pg.wait_for_selector('#aewTestDock'); pg.wait_for_timeout(600)
            n1 = pg.evaluate("({narrow:document.querySelector('.pane-res').classList.contains('aew-split-narrow'),dockVisible:document.querySelector('#aewTestDock').getBoundingClientRect().height>200,footVisible:(f=>f.bottom<=document.querySelector('.pane-res').getBoundingClientRect().bottom+1)(document.querySelector('.aew-dock-foot').getBoundingClientRect())})")
            pg.click('[data-dock-act="show-response"]'); pg.wait_for_timeout(200)
            n2 = pg.evaluate("document.querySelector('#resPanel').getBoundingClientRect().height>100")
            pg.click('#aewAiTests'); pg.wait_for_timeout(200)
            n3 = pg.evaluate("document.querySelector('#aewTestDock').getBoundingClientRect().height>200")
            checks['Narrow: dock fits (footer visible) and switches with the response'] = n1 == {'narrow': True, 'dockVisible': True, 'footVisible': True} and n2 and n3
            pg.keyboard.press('Escape'); pg.wait_for_timeout(200)

            pg.click('#aewAiDebug'); pg.wait_for_selector('#aewTestDock [data-panel="debug"]:not([hidden])')
            pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
            checks['AI Debug (V41: in the dock) closes with Escape'] = pg.locator('#aewProModal').count() == 0 and pg.locator('#aewTestDock').count() == 0
            checks['No uncaught page errors'] = not errors
            if errors: print('Page errors:', errors[:3])
            browser.close()
    finally:
        proc.terminate(); proc.wait(5)

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(('PASS ' if v else 'FAIL ') + k)
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V39 test dock: {len(checks)}/{len(checks)} PASS')
