#!/usr/bin/env python3
"""V93 a long API Discovery result list scrolls smoothly: the full-screen Engineering Center no longer blurs
the app behind it (redone on every scroll frame) and the app behind it is not drawn while it is open."""
import os, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request, json
from playwright.sync_api import sync_playwright
import faulthandler; faulthandler.dump_traceback_later(300, exit=True)   # a stuck browser shows where it stuck instead of hanging the suite
ROOT = pathlib.Path(__file__).resolve().parents[1]; DIST = str(ROOT / 'frontend-dist')
N = 50                                  # 500 endpoints
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    p = pathlib.Path(tmp); files = []
    for c in range(N):
        body = ''.join('@GetMapping("/a%d") public Object m%d(@RequestParam String q){return null;}\n@PostMapping("/b%d") public Object p%d(@RequestBody Object b){return null;}\n' % (i, i, i, i) for i in range(5))
        f = p / ('C%dController.java' % c); f.write_text('@RestController @RequestMapping("/api/c%d") public class C%dController {\n%s}\n' % (c, c, body)); files.append(str(f))
    srv = p / 'srv'
    shutil.copytree(ROOT / 'app', srv / 'app', ignore=shutil.ignore_patterns('__pycache__')); shutil.copytree(ROOT / 'plugins', srv / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, srv / f)
    shutil.copytree(DIST, srv / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=srv, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=srv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
            page.route('**/cdn.jsdelivr.net/**', lambda r: r.abort())
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWDiscoveryResults)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            js("window.dispatchEvent(new CustomEvent('engineering:navigate',{detail:{tab:'discovery'}}))")
            page.wait_for_selector('.engineering-overlay > section', timeout=20000); page.wait_for_timeout(1500)
            if page.locator('.eng-nav-child', has_text='Discovery').count(): page.locator('.eng-nav-child', has_text='Discovery').first.click()
            page.wait_for_selector('text=Add library (.jar)')
            page.locator('.engineering-overlay input.eng-file-input[accept*=".java"]').set_input_files(files)
            page.locator('.eng-discovery-bar button.btn.primary').click()
            page.wait_for_function("document.body.innerText.includes('source files scanned')", timeout=90000)
            page.wait_for_selector('.eng-dr-bar'); page.wait_for_timeout(1500)
            assert js("document.querySelectorAll('.eng-endpoints details[data-ep]').length") == N * 10
            sc = js("""(()=>{ const l=document.querySelector('.eng-endpoints'); let e=l; while(e&&e!==document.body){ const c=getComputedStyle(e); if(/(auto|scroll)/.test(c.overflowY)&&e.scrollHeight>e.clientHeight+5){ e.id=e.id||'__sc'; return e.id; } e=e.parentElement;} return null;})()""")
            assert sc, 'no scroll container'
            # the app behind the Engineering Center is not drawn while it is open
            assert js("document.documentElement.classList.contains('aew-ec-open') && getComputedStyle(document.getElementById('root')).visibility==='hidden'")
            assert js("getComputedStyle(document.querySelector('.engineering-overlay')).backdropFilter") in ('none', '')
            # best of up to 3 rounds: the full test suite running alongside can slow one round down; a real
            # regression (the blur redone every frame, ~100 ms) is slow in every round
            med = 1e9
            for _round in range(3):
                frames = js("""async(id)=>{ const e=document.getElementById(id); const out=[]; const max=e.scrollHeight-e.clientHeight; for(let i=1;i<=30;i++){ const a=performance.now(); e.scrollTop=max*i/30; await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); out.push(performance.now()-a); } return out; }""", sc)
                med = min(med, sorted(frames)[len(frames) // 2])
                if med < 60:
                    break
            assert med < 60, 'scrolling the list: %.0f ms per frame' % med          # was ~100 ms (blur redone every frame)
            # closing it brings the app back
            page.locator('.engineering-overlay [aria-label="Close Engineering Center"]').first.click(); page.wait_for_timeout(500)
            assert not js("document.documentElement.classList.contains('aew-ec-open')") and js("getComputedStyle(document.getElementById('root')).visibility") == 'visible'
            print('discovery long list scroll: ok (%d endpoints, %.0f ms per scroll frame)' % (N * 10, med))
            br.close()
    finally:
        proc.terminate()
