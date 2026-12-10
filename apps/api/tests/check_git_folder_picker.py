#!/usr/bin/env python3
"""V79 Git workspace sync works in the web version: "Browse repository" opens a folder picker that browses
the server machine (folders only, Git repositories marked), registers the chosen service folder, and the
Git actions run on it."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
if not shutil.which('git'):
    print('git folder picker: skipped (no git)'); sys.exit(0)
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-git-') as tmp:
    p = pathlib.Path(tmp)
    repos = p / 'repos'; svc = repos / 'los-master-api'; (svc / 'src').mkdir(parents=True); (repos / 'not-a-repo').mkdir()
    (svc / 'pom.xml').write_text('<project/>'); (svc / 'src' / 'A.java').write_text('class A {}')
    g = lambda *a: subprocess.run(['git', '-C', str(svc), *a], capture_output=True, check=True)
    g('init', '-q'); g('-c', 'user.email=t@t', '-c', 'user.name=t', 'add', '.'); g('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'init')
    (svc / 'src' / 'B.java').write_text('class B {}')                 # an uncommitted change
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
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 950})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWFolderPicker)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            js("window.dispatchEvent(new CustomEvent('engineering:navigate',{detail:{tab:'integrations'}}))")
            page.wait_for_selector('.engineering-overlay > section', timeout=20000); page.wait_for_timeout(600)
            if page.locator('.eng-nav-child', has_text='Git workspace sync').count(): page.locator('.eng-nav-child', has_text='Git workspace sync').first.click()
            page.locator('.engineering-overlay button', has_text='Browse repository').first.click()
            page.wait_for_selector('.aew-fp .aew-fp-row, .aew-fp .aew-fp-empty', timeout=10000)
            # type the parent folder, see the repository marked as Git (listed first), choose it
            page.fill('.aew-fp-path input', str(repos)); page.keyboard.press('Enter')
            page.wait_for_function("t=>[...document.querySelectorAll('.aew-fp-row')].some(r=>r.textContent.includes(t))", arg='los-master-api', timeout=5000)
            rows = js("[...document.querySelectorAll('.aew-fp-row')].map(r=>r.textContent)")
            assert rows[0].startswith('⎇') and 'los-master-api' in rows[0] and rows[0].endswith('Git'), rows
            assert any('not-a-repo' in r for r in rows)
            if SHOTS: page.locator('.aew-fp-box').screenshot(path=str(SHOTS / 'folder-picker.png'))
            page.locator('.aew-fp-row', has_text='los-master-api').dblclick()                 # open it…
            page.wait_for_function("document.querySelector('.aew-fp-msg').textContent.includes('Git repository')", timeout=5000)
            page.click('.aew-fp [data-fp="select"]')                                           # …and select it
            page.wait_for_selector('.aew-fp', state='detached')
            # the project is registered and Git works on it
            page.wait_for_function("t=>document.querySelector('.engineering-overlay').textContent.includes(t)", arg='los-master-api', timeout=10000)
            page.locator('.engineering-overlay button', has_text='Status').first.click()
            page.wait_for_function("[...document.querySelectorAll('.engineering-overlay pre, .engineering-overlay textarea, .engineering-overlay .eng-editor')].some(e=>(e.textContent||e.value||'').includes('B.java'))", timeout=15000)
            assert not js("document.querySelector('.eng-action-error')"), js("document.querySelector('.eng-action-error').textContent")
            # Escape closes the picker without choosing
            page.locator('.engineering-overlay button', has_text='Browse repository').first.click(); page.wait_for_selector('.aew-fp')
            page.keyboard.press('Escape'); page.wait_for_selector('.aew-fp', state='detached')
            assert not errors, errors
            print('git folder picker: ok')
            br.close()
    finally:
        proc.terminate()
