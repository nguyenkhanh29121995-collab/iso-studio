#!/usr/bin/env python3
"""V44: the response body view stays cheap on large payloads.

Before V44 every render built four DOM nodes per line: a 20k-line JSON filled #resPanel
with ~230k nodes and took ~450 ms on each switch back to Body. Now a line budget is
rendered (with a "show more" footer) and the rendered node is cached per tab.
"""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
checks = {}

runtime = (ROOT / 'frontend/src/runtime/workspaceRuntime.js').read_text(encoding='utf-8')
checks['Source runtime renders a line budget and caches the node'] = (
    'CODE_LINE_BUDGET' in runtime and '__codeCache' in runtime and 'code-more' in runtime)
checks['Classic UI (postman-clone.html) kept in sync'] = 'CODE_LINE_BUDGET' in (ROOT / 'postman-clone.html').read_text(encoding='utf-8')
checks['Long lines and huge bodies are capped by characters too'] = all(
    s in runtime for s in ['CODE_LINE_CHARS', 'CODE_CHAR_BUDGET'])
checks['Shipped bundle has the same budget + cache'] = all(
    s in (__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_bundle').all_bundles_text(ROOT))
    for s in ['__codeCache', 'data-code-more', 'data-code-all'])

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP browser part: playwright is not installed'); raise SystemExit(0)

BIG = "JSON.stringify({items:Array.from({length:4000},(_,i)=>({id:i,name:'row '+i,ok:i%2===0}))})"
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v44-') as tmp:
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
            browser = pw.chromium.launch(); ctx = browser.new_context(viewport={'width': 1400, 'height': 900})
            pg = ctx.new_page(); errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.route('**/cdn.jsdelivr.net/**', lambda r: r.abort())
            pg.goto(base+'/api/ping')
            pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
            pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1500)
            pg.fill('#url', base+'/api/ping'); pg.click('#send'); pg.wait_for_timeout(1200)
            pg.evaluate(f"()=>{{const t=window.__AEW.T();t.res=Object.assign({{}},t.res,{{text:{BIG}}});}}")

            timing = pg.evaluate("""()=>{const a=performance.now();document.querySelector('#resTabs [data-st="headers"]').click();
              const m=performance.now();document.querySelector('#resTabs [data-st="body"]').click();const e=performance.now();
              const b2=performance.now();document.querySelector('#resTabs [data-st="headers"]').click();document.querySelector('#resTabs [data-st="body"]').click();
              return {first:Math.round(e-m),roundTrip:Math.round(performance.now()-b2),
                lines:document.querySelectorAll('#resPanel .code .cl').length,
                nodes:document.getElementById('resPanel').getElementsByTagName('*').length,
                footer:(document.querySelector('#resPanel .code-more span')||{}).textContent||''}}""")
            checks['A 20k-line body renders a budget, not every line'] = timing['lines'] == 2000 and timing['nodes'] < 30000
            checks['Rendering stays well under 150 ms'] = timing['first'] < 150 and timing['roundTrip'] < 150
            checks['Footer reports how much is shown'] = '2,000 of 20,004 lines' in timing['footer']

            pg.click('[data-code-more]'); pg.wait_for_timeout(700)
            more = pg.evaluate("(()=>{const c=document.querySelector('#resPanel .code'); return c&&window.AEWVirtualCode&&AEWVirtualCode.isVirtual(c)?AEWVirtualCode.texts(c).length:document.querySelectorAll('#resPanel .code .cl').length})()")
            pg.click('[data-code-all]'); pg.wait_for_timeout(2500)
            every = pg.evaluate("({lines:(()=>{const c=document.querySelector('#resPanel .code'); return c&&window.AEWVirtualCode&&AEWVirtualCode.isVirtual(c)?AEWVirtualCode.texts(c).length:document.querySelectorAll('#resPanel .code .cl').length})(),footer:!!document.querySelector('#resPanel .code-more')})")
            # V59: thousands of rows are virtualized — only rows near the viewport are in the page
            checks['Big views keep few rows in the page'] = pg.evaluate("document.querySelectorAll('#resPanel .code .cl').length") < 1500
            checks['"Show more" and "Show all" reveal the rest'] = more == 7000 and every == {'lines': 20004, 'footer': False}

            pg.evaluate("()=>{const t=window.__AEW.T();t.res=Object.assign({},t.res,{text:JSON.stringify({a:1,b:'needle',c:[1,2,3]},null,2)});}")
            pg.click('#resTabs [data-st="headers"]'); pg.click('#resTabs [data-st="body"]'); pg.wait_for_timeout(300)
            checks['A new response resets the budget'] = pg.evaluate(
                "({lines:document.querySelectorAll('#resPanel .code .cl').length,shown:window.__AEW.T().__codeShown})") == {'lines': 9, 'shown': 0}
            # V56: the response search is the Find bar (Ctrl+F / 🔍), highlighting with the CSS Highlight API
            pg.evaluate("AEWResponseFind.open()"); pg.fill('.aew-find input', 'needle'); pg.wait_for_timeout(400)
            checks['Search still highlights and counts'] = pg.evaluate(
                "AEWResponseFind.state().count===1 && CSS.highlights.get('aew-find').size===1 && document.querySelector('.aew-find-count').textContent==='1 of 1'")
            pg.evaluate("AEWResponseFind.close()")
            # A minified payload: one giant line must not be laid out in full
            pg.evaluate("()=>{const t=window.__AEW.T();t.res=Object.assign({},t.res,{text:'var a='+JSON.stringify({blob:'y'.repeat(300*1024)})});}")
            pg.click('#resTabs [data-st="headers"]'); pg.click('#resTabs [data-st="body"]'); pg.wait_for_timeout(400)
            checks['A 300 KB single line is shown truncated with a marker'] = pg.evaluate(
                "(()=>{const tx=document.querySelector('#resPanel .code .cl .tx');return !!tx&&tx.textContent.length<4000&&/\\+[\\d,]+ chars/.test(tx.textContent)})()")
            checks['No uncaught page errors'] = not errors
            if errors: print('Page errors:', errors[:3])
            browser.close()
    finally:
        proc.terminate(); proc.wait(5)

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(('PASS ' if v else 'FAIL ') + k)
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V44 large response: {len(checks)}/{len(checks)} PASS')
