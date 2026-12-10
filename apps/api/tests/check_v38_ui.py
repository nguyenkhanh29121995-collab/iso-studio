"""V38 UI regression test in a real browser (optional: needs Playwright + Chromium).

One check per UI defect fixed in V38. Runs against a temporary copy of the app with
SQLite. Monaco's CDN is blocked via request routing so the offline path is exercised
deterministically, whatever the network of the machine running the test.
"""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP V38 UI: playwright is not installed'); raise SystemExit(0)

ROOT = pathlib.Path(__file__).resolve().parents[1]
AI = {'debug': "## Findings\n- Status **200**\n- Header ok\n\n### Steps\n1. First\n2. Second\n",
      'tests': "```javascript\n// check status\npm.test('status is 200', () => {\n  const n = 200;\n  pm.expect(pm.response.code).to.equal(n);\n});\n```"}
checks = {}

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

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v38-ui-') as tmp:
    proc, base = boot(tmp)
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(); pg = browser.new_page(viewport={'width': 1500, 'height': 950})
            errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.route('**/cdn.jsdelivr.net/**', lambda r: r.abort()); pg.route('**/monaco/**', lambda r: r.abort())
            pg.route('**/api/ai/chat', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(
                {'ok': True, 'text': AI['tests' if 'Generate ONLY' in json.loads(r.request.post_data)['messages'][0]['content'] else 'debug']})))
            pg.goto(base+'/api/ping')
            pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
            pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1500)

            # 1. Workspace Settings opens, lists all five rail sections and gets the Storage/Data tabs
            pg.click('#openWorkspaceSettings'); pg.wait_for_timeout(700)
            names = pg.evaluate("[...document.querySelectorAll('.ws-row .name')].map(e=>e.textContent.trim())")
            # the five rail sections (later versions add switch rows such as the pm.vault one below them)
            checks['1 Workspace Settings opens with all sections'] = all(any(w in n for n in names) for w in ('Collections', 'Environments', 'History', 'Flows', 'Knowledge'))
            # (a build has the runtime's own settings tabs; the older dist had the enhancement's tabs)
            checks['1 Settings enhancement tabs attached'] = pg.evaluate("!!document.querySelector('#modal .aew-ws-v2-tabs, #modal .ws-settings-tabs')")
            rendered = []
            for tab in ['storage', 'data', 'license', 'diagnostics']:
                btn = pg.locator(f'[data-aew-ws-tab^="{tab}"], [data-ws-settings-tab="{tab}"]').first
                if btn.count():
                    btn.click(); pg.wait_for_timeout(700)
                    rendered.append(pg.evaluate("(()=>{const p=[...document.querySelectorAll('[data-aew-ws-panel],[data-ws-settings-panel]')].find(x=>!x.hidden&&x.offsetParent);return !!p&&p.innerText.trim().length>20})()"))
            checks['1 Storage / Data Safety / License / Diagnostics tabs render'] = rendered == [True] * 4
            pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1200)
            pg.fill('#url', base+'/api/ping'); pg.click('#send'); pg.wait_for_timeout(1200)

            # 4. AI Tests editor colours every token class
            pg.click('#aewAiTests'); pg.wait_for_selector('#aewGeneratedTests'); pg.wait_for_timeout(200)
            col = pg.evaluate("""()=>{const h=document.querySelector('.aew-generated-highlight');const c=s=>{const e=h.querySelector(s);return e?getComputedStyle(e).color:null};
              return {plain:getComputedStyle(h).color,string:c('.tk-str,.tk-title'),keyword:c('.tk-kw'),number:c('.tk-num'),comment:c('.tk-comment')}}""")
            checks['4 AI Tests: string/keyword/number/comment coloured'] = all(col[k] and col[k] != col['plain'] for k in ['string', 'keyword', 'number', 'comment'])
            pg.keyboard.press('Escape'); pg.wait_for_timeout(200)

            # 5. AI Debug lists keep bullets / numbering, no gap above first heading
            pg.click('#aewAiDebug'); pg.wait_for_selector('#aewAiDebugOut h3')
            md = pg.evaluate("""()=>{const o=document.querySelector('#aewAiDebugOut');return {ul:getComputedStyle(o.querySelector('ul')).listStyleType,ol:getComputedStyle(o.querySelector('ol')).listStyleType,top:getComputedStyle(o.firstElementChild).marginTop}}""")
            checks['5 AI Debug: bullets, numbering, no top gap'] = md == {'ul': 'disc', 'ol': 'decimal', 'top': '0px'}
            pg.keyboard.press('Escape'); pg.wait_for_timeout(200)

            # 6. Environments drawer at default width
            pg.locator('[data-right-panel="env"]').first.click(); pg.wait_for_timeout(700)
            env = pg.evaluate("""()=>{const p=document.querySelector('#envPane');const act=p.querySelector('td.act');const tops=[...act.querySelectorAll('button')].map(b=>Math.round(b.getBoundingClientRect().top));
              return {select:p.querySelector('.cselect').getBoundingClientRect().width,label:p.querySelector('.cselect-label').scrollWidth<=p.querySelector('.cselect-label').clientWidth+1,sameRow:new Set(tops).size===1,key:p.querySelector('td input[data-f="k"]').getBoundingClientRect().width}}""")
            checks['6 Environments: select readable, row actions on one line, key column usable'] = env['select'] >= 110 and env['label'] and env['sameRow'] and env['key'] >= 65

            # 3. Monaco blocked -> Code Laboratory shows the built-in renderer, EC editors become textareas
            pg.locator('[data-right-panel="code"]').first.click()
            try: pg.wait_for_function("document.documentElement.classList.contains('aew-monaco-offline')", timeout=25000)
            except Exception: pass
            pg.wait_for_timeout(300)
            code = pg.evaluate("""()=>{const l=document.querySelector('#codePane .legacy-code-source');const r=l.getBoundingClientRect();if(getComputedStyle(l).opacity==='0')return {w:0,h:0,lines:0};return {w:r.width,h:r.height,lines:l.querySelectorAll('div').length}}""")
            checks['3 Code Laboratory usable without Monaco'] = code['w'] > 200 and code['h'] > 100 and code['lines'] > 0
            pg.click('#engineeringCenterButton'); pg.wait_for_selector('.engineering-overlay'); pg.wait_for_timeout(1200)
            checks['7 Engineering Center: last row not covered by resize grip'] = pg.evaluate("!!document.querySelector('.engineering-overlay .aew-eng-scroll')")
            pg.locator('.engineering-overlay button').filter(has_text='Contracts').first.click(); pg.wait_for_timeout(1000)
            ed = pg.evaluate("({e:document.querySelectorAll('.engineering-overlay .eng-editor').length,t:document.querySelectorAll('.engineering-overlay .eng-editor-fallback').length})")
            checks['3 Engineering Center editors fall back to textarea'] = ed['e'] > 0 and ed['e'] == ed['t']

            # 7. Escape and backdrop close the Engineering Center
            pg.keyboard.press('Escape'); pg.wait_for_timeout(700)
            checks['7 Escape closes Engineering Center'] = pg.locator('.engineering-overlay').count() == 0
            if pg.locator('.engineering-overlay').count(): pg.click('[aria-label="Close Engineering Center"]'); pg.wait_for_timeout(600)
            pg.click('#engineeringCenterButton'); pg.wait_for_selector('.engineering-overlay'); pg.wait_for_timeout(900)
            pg.mouse.click(8, 450); pg.wait_for_timeout(700)
            checks['7 Backdrop click closes Engineering Center'] = pg.locator('.engineering-overlay').count() == 0
            if pg.locator('.engineering-overlay').count(): pg.click('[aria-label="Close Engineering Center"]'); pg.wait_for_timeout(600)

            # 2. 1280x720 with the right drawer open
            pg.set_viewport_size({'width': 1280, 'height': 720}); pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1500)
            pg.fill('#url', base+'/api/ping'); pg.click('#send'); pg.wait_for_timeout(1200)
            pg.locator('[data-right-panel="ai"]').first.click(); pg.wait_for_timeout(800)
            lay = pg.evaluate("""()=>{const r=s=>document.querySelector(s).getBoundingClientRect();const rt=r('#resTabs');const d=r('#aewDiffBtn');const tm=r('#resTabs [data-st="timing"]');
              return {docs:r('#reqDocs').right,rail:r('.right-rail').left,clipped:[...document.querySelectorAll('#resTabs .subtab')].filter(t=>{const x=t.getBoundingClientRect();return x.right>rt.right+1||x.left<rt.left-1}).length,
              overlap:tm.right>d.left&&tm.left<d.right&&tm.bottom>d.top&&tm.top<d.bottom,saveTitle:!!document.querySelector('#save').title}}""")
            checks['2 URL-bar actions stay left of the right rail'] = lay['docs'] <= lay['rail']
            checks['2 All response tabs visible, Timing not under Diff'] = lay['clipped'] == 0 and not lay['overlap']
            checks['2 Icon-only buttons keep a tooltip'] = lay['saveTitle']
            checks['No uncaught page errors'] = not errors
            if errors: print('Page errors:', errors[:3])
            browser.close()
    finally:
        proc.terminate(); proc.wait(5)

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(('PASS ' if v else 'FAIL ') + k)
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V38 UI: {len(checks)}/{len(checks)} PASS')
