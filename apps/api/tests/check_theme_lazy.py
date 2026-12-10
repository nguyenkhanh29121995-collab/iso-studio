#!/usr/bin/env python3
"""V53 heavy themes load on demand: with a normal theme, theme-orbit/-chibi/-apple/-isometric are neither
downloaded nor running (they used to load on every start and watch the whole page); choosing one loads
it and it styles the page."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-themes-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            loaded = []
            page.on('request', lambda r: loaded.append(r.url.split('/')[-1].split('?')[0]) if '/theme-' in r.url else None)
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWThemes)", timeout=20000); page.wait_for_timeout(1200)
            assert page.evaluate("document.documentElement.getAttribute('data-theme')") not in ('orbit', 'chibi', 'apple', 'apple-dark', 'isometric')
            heavy = {'theme-orbit.js', 'theme-chibi.js', 'theme-apple.js', 'theme-isometric.js'}
            assert not (heavy & set(loaded)), loaded                               # nothing heavy at start
            # Iso Studio: Studio and Studio Ink are drawn by theme-isometric.js too
            assert page.evaluate("Object.keys(AEWThemes.sources()).sort()") == ['apple', 'apple-dark', 'chibi', 'isometric', 'orbit', 'studio', 'studio-ink']
            # pick Orbit: its script loads and styles the page
            page.evaluate("()=>{ document.documentElement.setAttribute('data-theme','orbit'); return AEWThemes.ensure('orbit'); }")
            assert 'theme-orbit.js' in loaded and 'theme-chibi.js' not in loaded, loaded
            assert page.evaluate("[...document.querySelectorAll('style')].some(s=>s.textContent.includes('html[data-theme=\"orbit\"]'))")
            # Apple Dark → theme-apple.js (shared by apple / apple-dark), loaded once
            page.evaluate("()=>{ document.documentElement.setAttribute('data-theme','apple-dark'); return AEWThemes.ensure('apple-dark'); }")
            page.evaluate("()=>{ document.documentElement.setAttribute('data-theme','apple'); return AEWThemes.ensure('apple'); }")
            assert loaded.count('theme-apple.js') == 1, loaded
            assert page.evaluate("!!window.__AEW_THEME_APPLE__")
            # back to dark: Orbit cleans up after itself (it is loaded now)
            page.evaluate("()=>document.documentElement.setAttribute('data-theme','dark')"); page.wait_for_timeout(300)
            assert page.evaluate("document.querySelectorAll('.o-ink').length") == 0
            assert not errors, errors
            print('theme lazy: ok')
            br.close()
    finally:
        proc.terminate()
