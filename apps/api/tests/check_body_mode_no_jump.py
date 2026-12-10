#!/usr/bin/env python3
"""Clicking the Body mode radios (none / form-data / x-www-form-urlencoded / raw) must not move anything:
same radio positions, same row height, same position of the editor below — on several themes.
Real app server + current bundle + source CSS/theme scripts (the source workspace.css is injected so the
check runs before a rebuild)."""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[1]
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP body mode jump: playwright is not installed'); raise SystemExit(0)
_css = (ROOT / 'frontend/src/styles/workspace.css').read_text(encoding='utf-8')
FIX_RULES = '\n'.join(l for l in _css.splitlines() if l.startswith('#reqPanel .radios{'))
assert FIX_RULES, 'body-mode row rule missing from workspace.css'
THEMES = ['dark', 'light', 'orbit', 'chibi', 'apple', 'apple-dark']
MEASURE = """() => { const r = document.querySelector('#reqPanel .radios'); if (!r) return null;
  const radios = [...r.querySelectorAll('input[name=bmode]')].map(i => { const b = i.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top * 2) / 2]; });
  const next = r.nextElementSibling;
  return {rowH: Math.round(r.getBoundingClientRect().height * 2) / 2, radios, nextTop: next ? Math.round(next.getBoundingClientRect().top) : null}; }"""
fails = []
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='bodymode-') as tmp:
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
            page.wait_for_timeout(500)
            for theme in THEMES:
                page.goto(base + '/'); page.wait_for_timeout(2500)
                page.add_style_tag(content=FIX_RULES)   # the source rule(s), so the check runs before a rebuild
                for sc in ('theme-orbit.js', 'theme-chibi.js', 'theme-apple.js'):
                    page.add_script_tag(path=str(ROOT / 'frontend/public' / sc))
                page.evaluate("t => document.documentElement.setAttribute('data-theme', t)", theme); page.wait_for_timeout(300)
                page.wait_for_selector('#reqTabs', timeout=15000)
                if not page.locator('#reqPanel input[name=bmode]').count():
                    page.evaluate("""() => { const b = [...document.querySelectorAll('#reqTabs *')].find(x => /^Body\\b/.test((x.textContent || '').trim()) && x.children.length < 3);
                      if (b) b.click(); }""")
                page.wait_for_selector('#reqPanel input[name=bmode]', timeout=10000); page.wait_for_timeout(300)
                seen = {}
                for mode in ['none', 'form', 'urlenc', 'raw', 'none', 'raw', 'urlenc']:
                    page.locator(f'#reqPanel input[name=bmode][value={mode}]').click(); page.wait_for_timeout(350)
                    seen.setdefault(mode, []).append(page.evaluate(MEASURE))
                ref = seen['none'][0]
                for mode, states in seen.items():
                    for st in states:
                        if st['radios'] != ref['radios']:
                            fails.append(f'{theme}: radios moved on "{mode}": {ref["radios"]} -> {st["radios"]}')
                        if abs(st['rowH'] - ref['rowH']) > .5:
                            fails.append(f'{theme}: row height {ref["rowH"]} -> {st["rowH"]} on "{mode}"')
                # the editor below may differ by mode (none has no editor); compare modes that both have one
                tops = {m: s[0]['nextTop'] for m, s in seen.items() if s[0]['nextTop'] is not None and m != 'none'}
                if len(set(tops.values())) > 1:
                    fails.append(f'{theme}: content below starts at different heights {tops}')
            browser.close()
    finally:
        proc.terminate()
        try: proc.wait(timeout=5)
        except Exception: proc.kill()
for f in fails[:30]: print('  ' + f)
print(('OK' if not fails else 'FAIL') + f': body mode radios on {len(THEMES)} themes, {len(fails)} problem(s)')
sys.exit(1 if fails else 0)
