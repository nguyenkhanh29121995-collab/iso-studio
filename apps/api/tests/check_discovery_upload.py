#!/usr/bin/env python3
"""V69 a rescan uploads only what changed: files the server already has (SHA-256 of their content) are
sent as {path, hash}; a changed file carries its content again; if the server's cache lost a file the
scan resends everything once and still succeeds; results are identical."""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-up-') as tmp:
    p = pathlib.Path(tmp); files = []
    for i in range(40):
        f = p / ('C%02dController.java' % i)
        f.write_text('@RestController @RequestMapping("/api/c%d") public class C%02dController {\n  @GetMapping("/{id}") public Object get(@PathVariable Long id){ return null; }\n  // %s\n}\n' % (i, i, 'x' * 2000))
        files.append(str(f))
    srv = p / 'srv'
    shutil.copytree(ROOT / 'app', srv / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', srv / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, srv / f)
    shutil.copytree(ROOT / 'frontend-dist', srv / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=srv, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=srv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    errors, bodies = [], []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('request', lambda r: bodies.append(r.post_data or '') if r.url.endswith('/api/engineering/discovery/scan/start') else None)
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWDiscoveryUpload)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            js("window.dispatchEvent(new CustomEvent('engineering:navigate',{detail:{tab:'discovery'}}))")
            page.wait_for_selector('.engineering-overlay > section', timeout=20000); page.wait_for_timeout(600)
            if page.locator('.eng-nav-child', has_text='Discovery').count(): page.locator('.eng-nav-child', has_text='Discovery').first.click()
            page.wait_for_selector('text=Add library (.jar)')
            def scan(sel=None):
                page.locator('.engineering-overlay input.eng-file-input[accept*=".java"]').set_input_files(sel or files)
                page.wait_for_timeout(200)
                page.locator('.eng-discovery-bar button.btn.primary').click()
                page.wait_for_function("document.body.innerText.includes('source files scanned')", timeout=60000); page.wait_for_timeout(300)
                return sorted(js("[...document.querySelectorAll('.eng-endpoints code')].map(e=>e.textContent)"))
            first = scan(); b1 = json.loads(bodies[-1])
            assert len(first) == 40 and all('content' in f for f in b1['files']), (len(first), b1['files'][0].keys())
            again = scan(); b2 = json.loads(bodies[-1])
            assert again == first
            assert all('content' not in f and len(f.get('hash', '')) == 64 for f in b2['files']), b2['files'][0]
            assert len(bodies[-1]) < len(bodies[-2]) / 10, (len(bodies[-1]), len(bodies[-2]))          # a fraction of the upload
            assert js("AEWDiscoveryUpload.last()")['reused'] == 40
            # change one file: only it is uploaded
            # (a fresh copy: Chrome refuses to re-read a file that changed after it was first picked)
            v2 = p / 'v2'; v2.mkdir(); files2 = []
            for f in files: g = v2 / pathlib.Path(f).name; g.write_text(pathlib.Path(f).read_text()); files2.append(str(g))
            pathlib.Path(files2[3]).write_text(pathlib.Path(files2[3]).read_text().replace('"/{id}"', '"/{id}/detail"'))
            changed = scan(files2); b3 = json.loads(bodies[-1])
            assert [f['path'] for f in b3['files'] if 'content' in f] == ['C03Controller.java'], [f['path'] for f in b3['files'] if 'content' in f]
            assert '/api/c3/{id}/detail' in changed and '/api/c3/{id}' not in changed
            # the server lost its cache: it says so, the page resends everything, the scan still works
            shutil.rmtree(srv / 'cache' / 'discovery', ignore_errors=True)
            js("window.__chk=0; const of=window.fetch; window.fetch=function(u,o){ if(String(u).includes('/discovery/cache/check')){ window.__chk++; return Promise.resolve(new Response(JSON.stringify({ok:true,known:JSON.parse(o.body).hashes}),{headers:{'Content-Type':'application/json'}})); } return of.apply(this,arguments); }")
            after = scan(files2)
            assert after == changed, (len(after), len(changed))
            assert any('content' in f for f in json.loads(bodies[-1])['files']) and len(bodies) >= 5          # the full resend
            assert not errors, errors
            print('discovery upload: ok (rescan sent %d of %d bytes)' % (len(bodies[1]), len(bodies[0])))
            br.close()
    finally:
        proc.terminate()
