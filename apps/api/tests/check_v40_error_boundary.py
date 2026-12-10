"""V40 error boundaries — static wiring + real-browser failure injection.

Before V40 any error in a lazily loaded feature unmounted the whole React tree and
left a blank page (the V35/V36 incident). This test injects the failure modes that
matter and checks the workspace keeps working:

  A. Engineering Center chunk cannot be downloaded  -> card shown, app usable, Retry recovers
  B. Metrics Studio throws while rendering          -> card shown, requests still send, dismissable
  C. Monaco chunk cannot be downloaded              -> silent; Code Laboratory switches to offline viewer at once
  D. The root App throws                            -> recovery screen instead of a blank page
Browser part is optional (needs Playwright + Chromium).
"""
import json, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
checks = {}

index = (DIST / 'index.html').read_text(encoding='utf-8')
entry = re.search(r'/assets/(index-[^"]+\.js)', index).group(1)
bundle = (__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_bundle').all_bundles_text(ROOT))
# (names in a build are minified differently each time: look for the shapes, not for one build's names)
# (the minifier may rename aewLazy itself; what matters is that no React.lazy wraps an import() directly —
#  every lazy feature goes through the retrying wrapper, whose factory takes the attempt number)
checks['Bundle: no bare React.lazy left'] = not re.search(r'\.lazy\(\(\)=>import\(', bundle) and bool(
    re.search(r'\.lazy\(\(\)=>\w+\(\w+\)\)', bundle))
checks['Bundle: each lazy feature rendered inside a boundary'] = all(
    f'name:"{n}"' in bundle for n in ['Metrics Studio', 'Workflow Studio', 'Engineering Center', 'Code Laboratory editor'])
checks['Bundle: root rendered inside an app-level boundary'] = bool(re.search(r'name:"Workspace",mode:"app",children:\w+\.jsx\(\w+,\{\}\)', bundle))
src = ROOT / 'frontend/src'
checks['Source parity: ErrorBoundary component + wiring'] = (
    (src / 'components/ErrorBoundary.tsx').is_file()
    and 'ErrorBoundary name="Engineering Center"' in (src / 'studio/StudioEnhancements.tsx').read_text()
    and 'markMonacoUnavailable' in (src / 'studio/MonacoSnippet.tsx').read_text()
    and 'mode="app"' in (src / 'main.tsx').read_text())

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None
    print('SKIP browser part: playwright is not installed')

if sync_playwright:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v40-eb-') as tmp:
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
                login = ctx.new_page(); login.goto(base+'/api/ping')
                login.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
                login.close()
                card = lambda pg, n: pg.evaluate(f"!!document.querySelector('.aew-feature-error[data-feature=\"{n}\"]')")

                # A
                pg = ctx.new_page(); block = {'on': True}
                pg.route('**/EngineeringCenter-*.js', lambda r: r.abort() if block['on'] else r.continue_())
                pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1500)
                # Since V43 the chunk is only fetched when the user opens the feature.
                pg.click('#engineeringCenterButton'); pg.wait_for_timeout(2500)
                a1 = card(pg, 'Engineering Center') and pg.locator('#url').count() == 1
                block['on'] = False
                pg.click('.aew-feature-error[data-feature="Engineering Center"] button:has-text("Retry")'); pg.wait_for_timeout(3000)
                checks['A chunk download failure: card shown, app usable'] = a1
                checks['A Retry recovers once the network is back'] = pg.locator('.aew-feature-error').count() == 0 and pg.locator('.engineering-overlay').count() == 1
                pg.close()

                # B
                pg = ctx.new_page()
                pg.route('**/MetricsStudio-*.js', lambda r: r.fulfill(status=200, content_type='text/javascript',
                    body="export function MetricsStudio(){throw new Error('Simulated render failure');}"))
                pg.route('**/cdn.jsdelivr.net/**', lambda r: r.abort())
                pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1500)
                pg.evaluate("(()=>{let b=document.querySelector('[data-tool=\"metrics\"]');if(!b){b=document.createElement('button');b.dataset.tool='metrics';document.body.appendChild(b);}b.click();})()")
                pg.wait_for_timeout(1500)
                b1 = card(pg, 'Metrics Studio')
                pg.fill('#url', base+'/api/ping'); pg.click('#send'); pg.wait_for_timeout(1200)
                b2 = '200' in pg.evaluate("document.querySelector('#resStat').innerText")
                pg.click('.aew-feature-error[data-feature="Metrics Studio"] button[aria-label="Dismiss"]'); pg.wait_for_timeout(200)
                checks['B render error: card shown, requests still send, card dismissable'] = b1 and b2 and not card(pg, 'Metrics Studio')
                checks['B error recorded for diagnostics'] = pg.evaluate("(window.__AEW_COMPONENT_ERRORS__||[]).some(e=>e.name==='Metrics Studio')")
                pg.close()

                # C
                monaco_chunk = next((p.name for p in (DIST / 'assets').glob('*.js') if 'monacoLoader' in p.read_text(encoding='utf-8', errors='ignore') or 'monaco-editor' in p.read_text(encoding='utf-8', errors='ignore')[:20000] and p.name != entry), 'index-BD3M2ndz-*.js')
                pg = ctx.new_page(); pg.route('**/' + monaco_chunk, lambda r: r.abort())
                pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1500)
                pg.fill('#url', base+'/api/ping'); pg.click('#send'); pg.wait_for_timeout(800)
                pg.locator('[data-right-panel="code"]').first.click(); pg.wait_for_timeout(1500)
                checks['C Monaco chunk failure: offline viewer immediately, no Code Laboratory card'] = (
                    pg.evaluate("document.documentElement.classList.contains('aew-monaco-offline')")
                    and not card(pg, 'Code Laboratory editor')
                    and pg.evaluate("getComputedStyle(document.querySelector('#codePane .legacy-code-source')).opacity") == '1')
                pg.close()

                # D
                pg = ctx.new_page(); errors = []; pg.on('pageerror', lambda e: errors.append(str(e)))
                def crash(route):
                    src = (DIST / 'assets' / entry).read_text(encoding='utf-8')
                    body = re.sub(r'(name:"Workspace",mode:"app",children:)(\w+)\.jsx\((\w+),\{\}\)', lambda m: m.group(1) + m.group(2) + '.jsx(()=>{throw new Error("Simulated root failure")},{})', src, count=1) \
                        if 'function yE(){' not in src else src.replace('function yE(){', 'function yE(){throw new Error("Simulated root failure");', 1)
                    route.fulfill(status=200, content_type='text/javascript', body=body)
                pg.route(f'**/assets/{entry}', crash)
                pg.goto(base+'/'); pg.wait_for_timeout(2500)
                txt = pg.evaluate("(document.querySelector('.aew-crash')||{}).innerText||''")
                checks['D root failure: recovery screen with Reload instead of a blank page'] = 'unexpected error' in txt and 'Simulated root failure' in txt and 'Reload' in txt
                pg.close(); browser.close()
        finally:
            proc.terminate(); proc.wait(5)

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(('PASS ' if v else 'FAIL ') + k)
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V40 error boundaries: {len(checks)}/{len(checks)} PASS')
