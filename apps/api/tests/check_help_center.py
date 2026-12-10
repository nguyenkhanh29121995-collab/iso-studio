#!/usr/bin/env python3
"""V26 Help Center: ? button in the top bar / F1 open searchable help (EN/VI) in the app's own modal; the
guided tour spotlights real UI elements step by step; the first-visit card offers the tour."""
import io, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-help-') as tmp:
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
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function('window.__AEW && window.AEWHelp && document.getElementById("aewHelpBtn")', timeout=20000)
            page.wait_for_timeout(1800)
            assert page.locator('.aew-welcome').count() == 0                 # automated runs are never interrupted
            # button sits in the top bar next to the bell
            assert page.evaluate("document.getElementById('aewHelpBtn').nextElementSibling.classList.contains('bell-wrap')")
            page.click('#aewHelpBtn'); page.wait_for_selector('#overlay.show .aew-help-modal')
            topics = page.eval_on_selector_all('.aew-help-topic', 'e=>e.map(x=>x.textContent)')
            assert len(topics) == 10 and topics[0] in ('Getting started', 'Bắt đầu'), topics
            page.click('[data-help-lang="en"]')
            page.fill('[data-help-q]', 'runner'); page.wait_for_timeout(100)
            assert 'Collection Runner' in page.eval_on_selector_all('.aew-help-topic', 'e=>e.map(x=>x.textContent)')
            assert 'Advanced settings' in page.text_content('.aew-help-content')
            page.fill('[data-help-q]', '')
            page.click('[data-help-topic="keys"]'); assert 'Quick actions' in page.text_content('.aew-help-content')
            page.click('[data-help-lang="vi"]'); assert 'Trợ giúp' in page.text_content('.aew-help-h') and 'Phím tắt' in page.text_content('.aew-help-content')
            page.click('[data-help-lang="en"]')
            if SHOTS: page.screenshot(path=str(SHOTS / 'help-center.png'))
            # guided tour from the help footer
            page.click('[data-close-modal]'); page.wait_for_timeout(250)
            from PIL import Image
            before = Image.open(io.BytesIO(page.screenshot())).convert('L')
            page.click('#aewHelpBtn'); page.wait_for_selector('#overlay.show .aew-help-modal')
            page.click('.mfoot [data-help-tour=""]')
            page.wait_for_selector('.aew-tour .aew-tour-card'); page.wait_for_timeout(300)
            assert page.text_content('.aew-tour-step').startswith('1 / ')
            # the page around the spotlight is really darkened (measured on the screenshot, not the CSS)
            after = Image.open(io.BytesIO(page.screenshot())).convert('L')
            card = page.evaluate("document.querySelector('.aew-tour-card').getBoundingClientRect().toJSON()")
            pts = [(x, y) for x, y in [(700, 650), (1200, 500), (900, 820)] if not (card['left'] <= x <= card['right'] and card['top'] <= y <= card['bottom'])]
            assert all(after.getpixel(pt) < before.getpixel(pt) * 0.6 for pt in pts), [(before.getpixel(pt), after.getpixel(pt)) for pt in pts]
            first = page.evaluate("document.querySelector('.aew-tour-spot').getBoundingClientRect().toJSON()")
            page.click('[data-tour="next"]'); page.wait_for_timeout(350)
            second = page.evaluate("document.querySelector('.aew-tour-spot').getBoundingClientRect().toJSON()")
            assert first != second and page.text_content('.aew-tour-step').startswith('2 / ')
            if SHOTS: page.screenshot(path=str(SHOTS / 'help-tour.png'))
            page.keyboard.press('ArrowRight'); page.wait_for_timeout(250); assert page.text_content('.aew-tour-step').startswith('3 / ')
            page.keyboard.press('ArrowLeft'); page.wait_for_timeout(250); assert page.text_content('.aew-tour-step').startswith('2 / ')
            page.keyboard.press('Escape'); assert page.locator('.aew-tour').count() == 0
            # spotlights land on the real elements
            ids = page.evaluate("AEWHelp._steps.filter(s=>{const e=s.el(); return e&&e.getClientRects().length}).map(s=>s.id)")
            assert {'sidebar', 'url', 'send', 'env', 'reqtabs', 'response', 'history', 'help'} <= set(ids), ids
            # F1 opens help; Esc/backdrop closes it like every other dialog
            page.keyboard.press('F1'); page.wait_for_selector('#overlay.show .aew-help-modal')
            page.click('.aew-help-modal [data-close-modal]'); page.wait_for_function("!document.getElementById('overlay').classList.contains('show')")
            # first-visit card (forced here)
            page.evaluate('AEWHelp.welcome()'); page.wait_for_selector('.aew-welcome')
            page.click('[data-welcome="dismiss"]'); assert page.locator('.aew-welcome').count() == 0
            assert page.evaluate("localStorage.getItem('aew.onboarding.v1')") == '1'
            assert not errors, errors
            print('help center: ok')
            br.close()
    finally:
        proc.terminate()
