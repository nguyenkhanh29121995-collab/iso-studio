#!/usr/bin/env python3
"""V67 API Discovery remembers typed values PER PROJECT: values for unresolved path constants and the
base-URL block saved while scanning one project are not applied to another; each project gets its own
back on the next scan; values saved before V67 (global) are offered ("Use previous"), never applied."""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
CTRL = '''package x; import com.acme.Constants;
@RestController public class %sController { @GetMapping(Constants.PATH.X) public Object a(){ return null; } }'''
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-pp-') as tmp:
    p = pathlib.Path(tmp)
    for proj in ('proj-a', 'proj-b'):
        d = p / 'src' / proj / 'src' / 'main' / 'java'; d.mkdir(parents=True)
        (d / ('%sController.java' % proj[-1].upper())).write_text(CTRL % proj[-1].upper())
    srv = p / 'srv'
    shutil.copytree(ROOT / 'app', srv / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', srv / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, srv / f)
    shutil.copytree(ROOT / 'frontend-dist', srv / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=srv, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=srv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN)
            # values saved by an older version (global, not tied to a project)
            page.evaluate("""()=>{ localStorage.setItem('aew.discovery.constants', JSON.stringify({'Constants.PATH.X':'/legacy'}));
                localStorage.setItem('aew.discovery.baseUrl', JSON.stringify({variable:'oldVar', value:'https://old.example.com', environment:'__new__', newEnv:'Old'})); }""")
            page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWDiscoveryProject && window.AEWDiscoveryBase)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            js("window.dispatchEvent(new CustomEvent('engineering:navigate',{detail:{tab:'discovery'}}))")
            page.wait_for_selector('.engineering-overlay > section', timeout=20000); page.wait_for_timeout(600)
            if page.locator('.eng-nav-child', has_text='Discovery').count(): page.locator('.eng-nav-child', has_text='Discovery').first.click()
            page.wait_for_selector('text=Add library (.jar)')
            folder = '.engineering-overlay input.eng-file-input[webkitdirectory]'
            def choose(proj):
                page.locator(folder).set_input_files(str(p / 'src' / proj)); page.wait_for_selector('.eng-baseurl'); page.wait_for_timeout(300)
            def scan():
                page.locator('.eng-discovery-bar button.btn.primary').click()
                page.wait_for_function("document.body.innerText.includes('source files scanned')", timeout=60000); page.wait_for_timeout(300)
            paths = lambda: js("[...document.querySelectorAll('.eng-endpoints code')].map(e=>e.textContent)")
            def rescan_with(value):
                page.fill('.eng-const-input[data-name="Constants.PATH.X"]', value); page.click('.eng-const-form .btn.primary')
                page.wait_for_function("v=>[...document.querySelectorAll('.eng-endpoints code')].some(e=>e.textContent===v)", arg=value, timeout=60000)
            # ---- project A: nothing applied automatically from the old global values
            choose('proj-a')
            assert 'proj-a' in page.text_content('.eng-baseurl .eng-bu-project')
            assert page.input_value('[data-bu="variable"]') == 'baseUrl'                                   # not 'oldVar'
            assert page.locator('.eng-bu-legacy').count() == 1 and 'oldVar' in page.text_content('.eng-bu-legacy')
            # the old global setting can be taken over explicitly (then it is project A's)
            page.click('.eng-bu-legacy [data-bu-legacy="use"]'); page.wait_for_timeout(200)
            assert page.input_value('[data-bu="variable"]') == 'oldVar' and js("localStorage.getItem('aew.discovery.baseUrl')") is None
            assert json.loads(js("localStorage.getItem('aew.discovery.baseUrl@folder:proj-a')"))['variable'] == 'oldVar'
            scan()
            assert paths() == ['/{Constants.PATH.X}'], paths()                                             # '/legacy' NOT applied
            assert page.input_value('.eng-const-input[data-name="Constants.PATH.X"]') == ''
            assert 'Use previous: /legacy' in page.text_content('.eng-const-form'), page.text_content('.eng-const-form')
            assert 'proj-a' in page.text_content('.eng-const-form .eng-bu-project')
            rescan_with('/a-path'); assert paths() == ['/a-path']
            page.fill('[data-bu="variable"]', 'aUrl'); page.wait_for_timeout(200)
            # ---- project B: A's values are not used
            choose('proj-b'); scan()
            assert paths() == ['/{Constants.PATH.X}'], paths()
            assert page.input_value('.eng-const-input[data-name="Constants.PATH.X"]') == ''
            assert page.input_value('[data-bu="variable"]') == 'baseUrl', page.input_value('[data-bu="variable"]')
            rescan_with('/b-path'); assert paths() == ['/b-path']
            # ---- back to A: its own values come back by themselves
            choose('proj-a')
            assert page.input_value('[data-bu="variable"]') == 'aUrl'
            scan(); assert paths() == ['/a-path'], paths()
            stored = js("Object.keys(localStorage).filter(k=>k.startsWith('aew.discovery.')).sort()")
            assert 'aew.discovery.constants@folder:proj-a' in stored and 'aew.discovery.constants@folder:proj-b' in stored, stored
            assert json.loads(js("localStorage.getItem('aew.discovery.constants@folder:proj-b')")) == {'Constants.PATH.X': '/b-path'}
            assert not errors, errors
            print('discovery per project: ok')
            br.close()
    finally:
        proc.terminate()
