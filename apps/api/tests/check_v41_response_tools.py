"""V41 consistent response tools — real-browser regression test (optional: Playwright + Chromium).

AI Tests, AI Debug and Diff share one split dock; response history (needed by Diff) is
recorded for every response; the helper's observers attach after React renders; the
Engineering Center editor follows light themes live.
"""
import json, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP V41 response tools: playwright is not installed'); raise SystemExit(0)

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
TESTS = "```javascript\npm.test(\"Status code is 200\", () => {\n  pm.response.to.have.status(200);\n});\n```"
DEBUG = "## Findings\n- Status **200**\n\n### Checks\n1. One\n2. Two\n"
calls = {'debug': 0, 'tests': 0}
checks = {}

def ai(route):
    kind = 'tests' if 'Generate ONLY' in json.loads(route.request.post_data)['messages'][0]['content'] else 'debug'
    calls[kind] += 1
    route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'text': TESTS if kind == 'tests' else DEBUG}))

# The @monaco-editor/react chunk is found by its content (its file name changes with every build) and replaced by a
# stub that renders the theme it is given; React comes from the same import the real chunk uses.
MONACO_CHUNK, REACT_IMPORT = None, None
for _f in sorted((DIST / 'assets').glob('*.js')):
    _t = _f.read_text(encoding='utf-8', errors='ignore')
    if len(_t) < 120000 and 'DiffEditor' in _t and 'useMonaco' in _t:
        _m = re.match(r'import\{([^}]*)\}from"\./(' + re.escape(entry) + ')"', _t)
        _r = re.search(r'\b(\w+) as (\w+)\b', _m.group(1)) if _m else None
        _react = [a for a, b in re.findall(r'(\w+) as (\w+)', _m.group(1))] if _m else []
        MONACO_CHUNK, REACT_IMPORT = _f.name, ('R' if 'R' in _react else (_react[-1] if _react else None))
        break
MONACO_STUB = ('import{' + str(REACT_IMPORT) + ' as T}from"./' + entry + '";function E(p){return T.createElement("div",{className:"stub-monaco monaco-editor","data-theme":p.theme})}'
               'export default E;export{E as Editor,E as DiffEditor};export const loader={config(){}};export function useMonaco(){return null}')

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v41-tools-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT/'app', p/'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT/'plugins', p/'plugins'); shutil.copytree(DIST, p/'frontend-dist')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT/f, p/f)
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=30)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f'http://127.0.0.1:{port}'
    try:
        for _ in range(100):
            try: urllib.request.urlopen(base+'/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(); ctx = browser.new_context(viewport={'width': 1500, 'height': 950})
            pg = ctx.new_page(); errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.route('**/api/ai/chat', ai); pg.route('**/assets/' + str(MONACO_CHUNK), lambda r: r.fulfill(status=200, content_type='text/javascript', body=MONACO_STUB))
            pg.goto(base+'/api/ping')
            pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
            pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1500)
            sid = pg.evaluate("window.__AEW.T().savedId")
            pg.evaluate("async id=>{const r=await fetch('/api/schemas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:id,kind:'request',spec:JSON.stringify({type:'object',required:['name'],properties:{name:{type:'string'}}})})});if(!r.ok)throw new Error('schema save failed '+r.status)}", sid)
            hist = "(()=>{const t=window.__AEW.T();return JSON.parse(localStorage.getItem('aew:response-history:'+(t.savedId||t.req.url||t.id))||'[]').length})()"
            for _ in range(2):
                pg.fill('#url', base+'/api/ping'); pg.click('#send'); pg.wait_for_timeout(1200)
            checks['History: every response is recorded (Diff has data)'] = pg.evaluate(hist) == 2

            pg.click('#reqTabs [data-rt="schema"]'); pg.wait_for_timeout(600)
            checks['Observers attached after React render: Schema panel enhanced, Send validation bound'] = (
                pg.locator('#aewRequestSchema').count() == 1 and pg.evaluate("document.querySelector('#send').dataset.aewValidationBound") == '1')
            pg.click('#reqTabs [data-rt="params"]')
            pg.click('#aewAiDebug'); pg.wait_for_selector('#aewAiDebugOut h3')
            st = pg.evaluate("({modal:!!document.querySelector('#aewProModal'),tool:document.querySelector('#aewTestDock [role=tab].active').dataset.tool,btn:document.querySelector('#aewAiDebug').classList.contains('active'),ol:getComputedStyle(document.querySelector('#aewAiDebugOut ol')).listStyleType,resVisible:document.querySelector('#resPanel').getBoundingClientRect().width>300})")
            checks['AI Debug opens in the dock beside the response (no modal)'] = st == {'modal': False, 'tool': 'debug', 'btn': True, 'ol': 'decimal', 'resVisible': True}

            pg.click('#aewDiffBtn'); pg.wait_for_timeout(400)
            d1 = pg.evaluate("({tool:document.querySelector('#aewTestDock [role=tab].active').dataset.tool,text:document.querySelector('#aewDiffOut').innerText})")
            pg.evaluate("""(()=>{const t=window.__AEW.T();const k='aew:response-history:'+(t.savedId||t.req.url||t.id);const a=JSON.parse(localStorage.getItem(k));
              const prev=JSON.parse(JSON.stringify(a[0]));const o=JSON.parse(prev.text);o.storage='postgres';delete o.platform;o.extra=1;prev.text=JSON.stringify(o);a[1]=prev;localStorage.setItem(k,JSON.stringify(a));})()""")
            pg.click('[data-dock-act="diff-refresh"]'); pg.wait_for_timeout(200)
            kinds = pg.evaluate("[...document.querySelectorAll('#aewDiffOut tbody tr')].map(r=>r.className).sort()")
            checks['Diff: switches in place; identical and changed responses both explained'] = d1['tool'] == 'diff' and 'identical' in d1['text'] and kinds == ['added', 'changed', 'removed']

            pg.click('#aewTestDock [role=tab][data-tool="debug"]'); pg.wait_for_timeout(300)
            checks['AI Debug result cached per request (switching tools does not re-ask the AI)'] = calls['debug'] == 1
            pg.click('[data-dock-act="debug-regen"]'); pg.wait_for_selector('#aewAiDebugOut h3'); pg.wait_for_timeout(200)
            checks['Re-analyze asks the AI again'] = calls['debug'] == 2

            pg.focus('#aewTestDock [role=tab][data-tool="debug"]'); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(200)
            checks['Keyboard: arrow keys move between tool tabs'] = pg.evaluate("document.activeElement.dataset.tool==='diff'&&document.querySelector('#aewTestDock [role=tab].active').dataset.tool==='diff'")

            pg.click('#aewAiTests'); pg.wait_for_selector('#aewDockResults:not([hidden])', timeout=8000)
            checks['AI Tests still generate and run inside the same dock'] = '1 passed' in pg.evaluate("document.querySelector('#aewDockResults').innerText") and pg.locator('#aewTestDock').count() == 1
            pg.click('#aewAiTests'); pg.wait_for_timeout(200)
            checks['Clicking the active tool again closes the dock'] = pg.locator('#aewTestDock').count() == 0

            # Send-time schema validation (active since V41): blocks invalid bodies, fails open on service errors
            sends = []; pg.on('request', lambda q: q.url.endswith('/api/send/start') and sends.append(1))
            def attempt(body):
                pg.evaluate("b=>{const t=window.__AEW.T();t.req.method='POST';t.req.body={mode:'raw',lang:'json',raw:b};}", body)
                sends.clear(); pg.click('#send'); pg.wait_for_timeout(1500)
                blocked = pg.locator('#aewProModal').count() == 1
                if blocked: pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
                return len(sends), blocked
            bad, good = attempt('{}'), attempt('{"name":"x"}')
            pg.route('**/api/schemas*', lambda q: q.fulfill(status=500, content_type='application/json', body='{"ok":false,"error":"down"}'))
            pg.evaluate('window.__AEW_REQUEST_PRO_TEST__.invalidateSchemaCache()')  # V42 caches schemas; test the outage path
            down = attempt('{}'); pg.unroute('**/api/schemas*')
            checks['Send validation: invalid body blocked, valid body sent once, schema service down still sends'] = bad == (0, True) and good == (1, False) and down == (1, False)
            pg.evaluate("document.documentElement.dataset.theme='paper'")
            pg.click('#engineeringCenterButton'); pg.wait_for_selector('.engineering-overlay'); pg.wait_for_timeout(800)
            pg.locator('.engineering-overlay button').filter(has_text='Contracts').first.click(); pg.wait_for_timeout(800)
            light = pg.evaluate("[...new Set([...document.querySelectorAll('.stub-monaco')].map(e=>e.dataset.theme))]")
            pg.evaluate("document.documentElement.dataset.theme='dracula'"); pg.wait_for_timeout(300)
            dark = pg.evaluate("[...new Set([...document.querySelectorAll('.stub-monaco')].map(e=>e.dataset.theme))]")
            checks['Engineering Center editor: light theme in Paper, follows a live switch to Dracula'] = light == ['light'] and dark == ['vs-dark']
            checks['No uncaught page errors'] = not errors
            if errors: print('Page errors:', errors[:3])
            browser.close()
    finally:
        proc.terminate(); proc.wait(5)

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(('PASS ' if v else 'FAIL ') + k)
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V41 response tools: {len(checks)}/{len(checks)} PASS')
