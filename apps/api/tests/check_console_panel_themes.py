#!/usr/bin/env python3
"""The Console / Monitor log panel opens, shows its body and can be closed again on every theme that
changes the window layout (real app server + current frontend-dist bundle + source theme scripts).

Regression for Apple v3: a fixed `.footbar{height:28px!important}` overrode the panel's own inline
height, so clicking Console did nothing."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[1]
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP console panel: playwright is not installed'); raise SystemExit(0)
THEMES = ['dark', 'light', 'orbit', 'chibi', 'apple', 'apple-dark']
SCRIPTS = ['theme-orbit.js', 'theme-chibi.js', 'theme-apple.js']
STATE = """() => { const f = document.getElementById('footbar'), b = document.getElementById('footBody');
  return {open: f.classList.contains('open'), h: Math.round(f.getBoundingClientRect().height),
          body: b ? Math.round(b.getBoundingClientRect().height) : 0, bodyShown: b ? getComputedStyle(b).display !== 'none' : false,
          bottom: Math.round(f.getBoundingClientRect().bottom), vh: innerHeight}; }"""
fails = []
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='console-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__')); shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = 'http://127.0.0.1:%d' % port
    try:
        for _ in range(100):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(args=['--no-sandbox'])
            page = browser.new_page(viewport={'width': 1400, 'height': 860})
            page.goto(base + '/'); page.wait_for_timeout(500)
            page.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
            page.wait_for_timeout(600)
            for theme in THEMES:
                page.goto(base + '/'); page.wait_for_timeout(2500)
                for sc in SCRIPTS: page.add_script_tag(path=str(ROOT / 'frontend/public' / sc))
                page.evaluate("t => document.documentElement.setAttribute('data-theme', t)", theme); page.wait_for_timeout(300)
                if not page.locator('#footbar').count():
                    fails.append(f'{theme}: no #footbar in this bundle'); continue
                for tab in ('Console', 'Monitor log'):
                    page.locator('#footbar').get_by_text(tab, exact=True).first.click(); page.wait_for_timeout(450)
                    st = page.evaluate(STATE)
                    if not (st['open'] and st['h'] >= 150 and st['bodyShown'] and st['body'] >= 100 and st['bottom'] <= st['vh']):
                        fails.append(f'{theme}: {tab} did not open properly {st}')
                    page.locator('#footbar').get_by_text(tab, exact=True).first.click(); page.wait_for_timeout(350)
                    st = page.evaluate(STATE)
                    if st['open'] or st['h'] > 60:
                        fails.append(f'{theme}: {tab} did not close {st}')
            browser.close()
    finally:
        proc.terminate()
        try: proc.wait(timeout=5)
        except Exception: proc.kill()
for f in fails: print('  ' + f)
print(('OK' if not fails else 'FAIL') + f': console / monitor log on {len(THEMES)} themes, {len(fails)} problem(s)')
sys.exit(1 if fails else 0)
