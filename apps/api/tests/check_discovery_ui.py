#!/usr/bin/env python3
"""V36 Engineering Center UI: no "Resize" button (the panel resizes with the native corner grip,
like a textarea), "Add library (.jar)" feeds a model library to API Discovery, and the scan
progress fill is coloured (accent → green with the percentage, striped while running)."""
import base64, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
import check_discovery_jar as fx  # noqa: E402  (jar builder + service sources)
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
if not shutil.which('java'):
    print('discovery ui: skipped (no java)'); sys.exit(0)
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-disc-') as tmp:
    p = pathlib.Path(tmp)
    jar = fx.build_jar(p / 'jar') if (p / 'jar').mkdir() is None else None
    src_dir = p / 'svc'
    for rel, code in fx.SERVICE.items():
        f = p / rel; f.parent.mkdir(parents=True, exist_ok=True); f.write_text(code)
    jar_path = p / 'acme-common-model-1.4.jar'; jar_path.write_bytes(jar)
    shutil.copytree(ROOT / 'app', p / 'srv' / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'srv' / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / 'srv' / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'srv' / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p / 'srv', capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p / 'srv', stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWAppFixes)", timeout=20000); page.wait_for_timeout(800)
            page.evaluate("window.dispatchEvent(new CustomEvent('engineering:navigate',{detail:{tab:'discovery'}}))")
            page.wait_for_selector('.engineering-overlay > section', timeout=20000)
            # ---- resize: no button, native grip like a textarea
            assert page.locator('.engineering-resizer').count() == 0
            assert page.evaluate("getComputedStyle(document.querySelector('.engineering-overlay>section')).resize") == 'both'
            # open the API Discovery feature
            page.locator('.eng-nav-child', has_text='Discovery').first.click() if page.locator('.eng-nav-child', has_text='Discovery').count() else None
            page.wait_for_selector('text=Add library (.jar)', timeout=10000)
            # the grip has its own strip: no scroll container reaches into the bottom-right corner
            # (on Windows the grip used to sit on top of the content scrollbar's ▼ button)
            overlap = page.evaluate("""(()=>{const sec=document.querySelector('.engineering-overlay>section'), r=sec.getBoundingClientRect();
                return [...sec.querySelectorAll('*')].filter(e=>/(auto|scroll)/.test(getComputedStyle(e).overflowY)&&e.scrollHeight>e.clientHeight)
                  .map(e=>e.getBoundingClientRect()).filter(b=>b.bottom>r.bottom-14&&b.right>r.right-14).length})()""")
            assert overlap == 0, overlap
            # resizing never scrolls the content
            page.evaluate("(()=>{const m=document.querySelector('.engineering-overlay main'); m.scrollTop=120; const n=document.querySelector('.engineering-overlay nav'); if(n) n.scrollTop=40;})()")
            tops0 = page.evaluate("[...document.querySelectorAll('.engineering-overlay main, .engineering-overlay nav')].map(e=>e.scrollTop)")
            # drag the native corner: the panel grows down/right, top-left stays put
            r0 = page.evaluate("(()=>{const r=document.querySelector('.engineering-overlay>section').getBoundingClientRect(); return [r.left,r.top,r.width,r.height]})()")
            x, y = r0[0] + r0[2] - 4, r0[1] + r0[3] - 4
            page.mouse.move(x, y); page.mouse.down(); page.mouse.move(x - 120, y - 80, steps=6); page.mouse.up(); page.wait_for_timeout(200)
            r1 = page.evaluate("(()=>{const r=document.querySelector('.engineering-overlay>section').getBoundingClientRect(); return [r.left,r.top,r.width,r.height]})()")
            assert abs(r1[0] - r0[0]) < 2 and abs(r1[1] - r0[1]) < 2 and r1[2] < r0[2] - 60 and r1[3] < r0[3] - 40, (r0, r1)
            tops1 = page.evaluate("[...document.querySelectorAll('.engineering-overlay main, .engineering-overlay nav')].map(e=>e.scrollTop)")
            assert tops1 == tops0, (tops0, tops1)
            # ---- scan the service first, WITHOUT the library
            src_input = '.engineering-overlay input.eng-file-input[accept*=".java"]'
            page.locator(src_input).set_input_files([str(p / rel) for rel in fx.SERVICE])
            page.locator('.eng-discovery-bar button.btn.primary').click()
            page.wait_for_function("document.body.innerText.includes('source files scanned')", timeout=60000)
            first = page.locator('.eng-discovery-summary article b').first.text_content().strip()
            assert first == '3', first
            # ---- then add the library jar: the result stays, a notice offers the rescan
            page.locator('#engLibraryInput').set_input_files(str(jar_path)); page.wait_for_timeout(300)
            assert page.locator('.eng-discovery-summary').count() == 1, 'scan result disappeared after adding a library'
            assert page.locator('.eng-discovery-summary article b').first.text_content().strip() == first
            assert page.locator('.eng-lib-chips span').count() == 1 and 'acme-common-model-1.4.jar' in page.text_content('.eng-lib-chips')
            assert 'acme-common-model-1.4.jar' in page.text_content('.eng-lib-pending')
            if SHOTS: page.locator('.eng-lib-pending').scroll_into_view_if_needed(); page.screenshot(path=str(SHOTS / 'discovery-pending.png'))
            assert page.locator('.eng-discovery-bar b').first.text_content().strip() == str(len(fx.SERVICE) + 1)
            # watch the progress fill while rescanning
            page.evaluate("""()=>{ window.__fills=[]; const mo=new MutationObserver(()=>{ const i=document.querySelector('.eng-scan-progress-track i'); if(i){ const c=getComputedStyle(i); window.__fills.push([c.backgroundColor,c.backgroundImage.slice(0,40),c.animationName,i.style.getPropertyValue('--p')]); } }); mo.observe(document.body,{subtree:true,childList:true,attributes:true}); }""")
            page.click('.eng-lib-pending .btn.primary')
            page.wait_for_function("document.body.innerText.includes('classes indexed') && !document.querySelector('.eng-lib-pending')", timeout=60000)
            # HTTP methods are coloured (GET ≠ POST), as everywhere else in the app
            colors = page.evaluate("""(()=>{const o={}; document.querySelectorAll('.eng-endpoints em.method').forEach(e=>{o[e.textContent.trim()]=getComputedStyle(e).color}); return o})()""")
            assert {'GET', 'POST'} <= set(colors) and colors['GET'] != colors['POST'], colors
            assert len(set(colors.values())) == len(colors), colors
            if SHOTS: page.locator('.eng-endpoints').scroll_into_view_if_needed(); page.screenshot(path=str(SHOTS / 'discovery-methods.png'))
            fills = page.evaluate("window.__fills")
            assert fills, 'progress bar never rendered'
            bg, img, anim, pct = fills[-1]
            assert bg not in ('rgba(0, 0, 0, 0)', 'transparent') and 'gradient' in img and anim == 'aewScanStripes', fills[-1]
            assert any(f[3] for f in fills), 'percentage variable not set'
            text = page.inner_text('.engineering-overlay')
            assert 'acme-common-model-1.4.jar' in text, 'library summary missing'
            # ---- unresolved constant: type its value, rescan, the route resolves
            page.wait_for_selector('.eng-const-form .eng-const-input[data-name="ApiPaths.AUDIT"]')
            if SHOTS: page.locator('.eng-const-form').scroll_into_view_if_needed(); page.screenshot(path=str(SHOTS / 'discovery-constants.png'))
            page.fill('.eng-const-input[data-name="ApiPaths.AUDIT"]', '/api/v1/audit')
            page.click('.eng-const-form .btn.primary')
            page.wait_for_function("!document.querySelector('.eng-const-form') && document.body.innerText.includes('source files scanned')", timeout=60000)
            assert page.evaluate("AEWDiscoveryProject.load('constants')['ApiPaths.AUDIT']") == '/api/v1/audit'
            assert page.locator('.eng-discovery-summary article b').first.text_content().strip() == '6'
            if SHOTS: page.screenshot(path=str(SHOTS / 'discovery-library.png'))
            # choosing the source files again keeps the library that was added by hand
            page.locator(src_input).set_input_files([str(p / rel) for rel in fx.SERVICE]); page.wait_for_timeout(200)
            assert page.locator('.eng-lib-chips span').count() == 1
            page.click('.eng-lib-chips button'); page.wait_for_timeout(100)
            assert page.locator('.eng-lib-chips').count() == 0 and page.locator('.eng-discovery-bar b').first.text_content().strip() == str(len(fx.SERVICE))
            assert not errors, errors
            print('discovery ui: ok')
            br.close()
    finally:
        proc.terminate()
