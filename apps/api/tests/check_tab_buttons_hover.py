#!/usr/bin/env python3
"""V47 the tab strip "+" (new request) and "⌄" (all tabs) buttons have a visible hover state in every
theme (it was missing / too faint to see)."""
import io, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
THEMES = ['dark', 'light', 'nord', 'dracula', 'solarized', 'paper', 'monokai', 'onedark', 'gruvbox', 'ghlight', 'high-contrast']
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-tabbtn-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWAppFixes)", timeout=20000); page.wait_for_timeout(800)
            weak = []
            for theme in THEMES:
                page.evaluate("t => { document.documentElement.setAttribute('data-theme', t); return window.AEWThemes ? AEWThemes.ensure(t) : null; }", theme); page.wait_for_timeout(150)
                for sel in ['#newTab', '#tabOverflowButton']:
                    box = page.locator(sel).bounding_box()
                    if not box: continue
                    clip = {'x': box['x'], 'y': box['y'], 'width': box['width'], 'height': box['height']}
                    page.mouse.move(5, 700); page.wait_for_timeout(220)
                    a = Image.open(io.BytesIO(page.screenshot(clip=clip))).convert('L')
                    page.hover(sel); page.wait_for_timeout(260)
                    b = Image.open(io.BytesIO(page.screenshot(clip=clip))).convert('L')
                    # mean brightness change of the button area (background + border + glyph)
                    diff = sum(abs(x - y) for x, y in zip(a.getdata(), b.getdata())) / (a.width * a.height)
                    if diff < 6: weak.append((theme, sel, round(diff, 1)))
            assert not weak, weak
            print('tab buttons hover: ok (%d themes)' % len(THEMES))
            br.close()
    finally:
        proc.terminate()
