#!/usr/bin/env python3
"""Response-tools splitter: the response side is one grid cell that resizes as a unit.

Static checks (both copies of the helper) plus real-browser behaviour: dragging the
splitter resizes the response and the dock together without overlap, and closing the
dock puts #resPanel / #savedResPanel back where React rendered them.
"""
import re, json, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
checks = {}

for path in [ROOT / 'frontend/public/request-pro-next.js', DIST / 'request-pro-next.js']:
    text = path.read_text(encoding='utf-8')
    css = text[text.index('.pane-res.aew-split{'):text.index('#aewTestDock{display:flex')]
    minified = path.parent.name == 'frontend-dist' and 'function dockEnsureResponseStack' not in text and path.stat().st_size < (ROOT / 'frontend/public/request-pro-next.js').stat().st_size
    checks[f'{path.parent.name}: stack helpers present'] = minified or (
        'function dockEnsureResponseStack' in text and 'function dockReleaseResponseStack' in text
        and 'dockReleaseResponseStack(dock.pane)' in text)
    checks[f'{path.parent.name}: stack owns the response column'] = (
        '#aewResponseStack{grid-column:1;grid-row:2;display:flex;flex-direction:column' in css
        and '#aewResponseStack>#resPanel{flex:1 1 auto' in css
        and re.search(r'#aewResponseStack>#savedResPanel\{flex:0 [01] auto', css) is not None   # V95: may shrink (capped list)
        and '#aewDockSplitter{grid-column:2;grid-row:2;' in css
        and '#aewTestDock{grid-column:3;grid-row:2;' in css
        and 'grid-row:2 / 4' not in css)

# Cache-bust: read it from index.html instead of pinning a value that changes every release.
index = (DIST / 'index.html').read_text(encoding='utf-8')
tags = dict(re.findall(r'src="/([a-z-]+\.js)\?v=([^"]+)"', index))
checks['Helper scripts carry a cache-bust tag'] = 'request-pro-next.js' in tags
# V95: each key is the content hash of its own file (one shared tag is no longer the contract).
import hashlib
checks['Every cache key matches its file content'] = all(
    (ROOT / 'frontend/public' / name).is_file()
    and hashlib.sha256((ROOT / 'frontend/public' / name).read_bytes()).hexdigest()[:10] == value
    for name, value in tags.items())
src_index = (ROOT / 'frontend/index.html').read_text(encoding='utf-8')
checks['Source index.html loads the same helpers'] = all(f'src="/{name}"' in src_index for name in tags)
classic = (ROOT / 'postman-clone.html').read_text(encoding='utf-8')
checks['Classic UI references the helper build'] = '/request-pro-next.js' in classic

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP browser part: playwright is not installed'); sync_playwright = None

if sync_playwright:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='splitter-') as tmp:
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
                pg.route('**/cdn.jsdelivr.net/**', lambda r: r.abort())
                pg.route('**/api/ai/chat', lambda r: r.fulfill(status=200, content_type='application/json',
                    body=json.dumps({'ok': True, 'text': '## Findings\n- ok\n'})))
                pg.goto(base+'/api/ping')
                pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
                pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1500)
                before = pg.evaluate("[...document.querySelector('.pane-res').children].map(c=>c.id||c.className)")
                pg.fill('#url', base+'/api/ping'); pg.click('#send'); pg.wait_for_timeout(1200)
                pg.click('#aewAiDebug'); pg.wait_for_selector('#aewAiDebugOut h3'); pg.wait_for_timeout(300)
                opened = pg.evaluate("""()=>{const st=document.querySelector('#aewResponseStack');const r=document.querySelector('#resPanel').getBoundingClientRect();
                  return {stack:!!st,parent:document.querySelector('#resPanel').parentElement.id,saved:!!(st&&st.querySelector('#savedResPanel')),width:Math.round(r.width)}}""")
                checks['Opening a tool moves both panels into the stack'] = (
                    opened['stack'] and opened['parent'] == 'aewResponseStack' and opened['saved'] and opened['width'] > 300)

                box = pg.locator('#aewDockSplitter').bounding_box()
                pg.mouse.move(box['x'] + 3, box['y'] + box['height'] / 2); pg.mouse.down()
                pg.mouse.move(box['x'] - 200, box['y'] + box['height'] / 2, steps=8); pg.mouse.up(); pg.wait_for_timeout(400)
                dragged = pg.evaluate("""()=>{const r=document.querySelector('#resPanel').getBoundingClientRect(),d=document.querySelector('#aewTestDock').getBoundingClientRect(),
                  s=document.querySelector('#aewResponseStack').getBoundingClientRect();
                  return {res:Math.round(r.width),dock:Math.round(d.width),stack:Math.round(s.width),overlap:r.right>d.left+1}}""")
                checks['Dragging the splitter resizes both sides, no overlap'] = (
                    dragged['res'] < opened['width'] - 100 and dragged['dock'] > 600 and not dragged['overlap']
                    and abs(dragged['res'] - dragged['stack']) < 2)

                pg.keyboard.press('Escape'); pg.wait_for_timeout(600)
                after = pg.evaluate("[...document.querySelector('.pane-res').children].map(c=>c.id||c.className)")
                checks['Closing the dock restores the original DOM order'] = (
                    after == before and not pg.evaluate("!!document.querySelector('#aewResponseStack')"))

                pg.click('#aewDiffBtn'); pg.wait_for_selector('#aewTestDock'); pg.wait_for_timeout(500)
                pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
                pg.click('#aewAiTests'); pg.wait_for_selector('#aewTestDock'); pg.wait_for_timeout(500)
                checks['Reopening repeatedly keeps one stack and a usable response pane'] = pg.evaluate(
                    "document.querySelectorAll('#aewResponseStack').length") == 1 and pg.evaluate(
                    "document.querySelector('#resPanel').getBoundingClientRect().width") > 200
                checks['No uncaught page errors'] = not errors
                if errors: print('Page errors:', errors[:3])
                browser.close()
        finally:
            proc.terminate(); proc.wait(5)

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items(): print(('PASS ' if v else 'FAIL ') + k)
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'Response tools splitter: {len(checks)}/{len(checks)} PASS')
