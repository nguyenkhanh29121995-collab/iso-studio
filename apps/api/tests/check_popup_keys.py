#!/usr/bin/env python3
"""V82 popups work from the keyboard: the Environment, Notifications, Theme and Account menus take focus
when they open, ↑/↓ move between items, Escape closes them and gives focus back to their button; the
Engineering Center is a dialog (role, aria-modal, focus inside) and Escape closes it."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-pk-') as tmp:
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
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1280, 'height': 760})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWPopupKeys)", timeout=20000); page.wait_for_timeout(1000)
            js = lambda c, a=None: page.evaluate(c, a)
            shown = "m=>{const e=document.getElementById(m); return !!e && !e.hidden && getComputedStyle(e).display!=='none' && e.getClientRects().length>0}"
            for trigger, menu in (('envButton', 'envMenu'), ('bellBtn', 'bellMenu'), ('themeBtn', 'themeMenu'), ('acctBtn', 'acctMenu')):
                page.click('#' + trigger); page.wait_for_timeout(250)
                assert js(shown, menu), menu + ' did not open'
                assert js("t=>document.getElementById(t).getAttribute('aria-expanded')", trigger) == 'true', trigger
                assert js("m=>!!document.getElementById(m).getAttribute('role')", menu), menu
                has_items = js("m=>document.getElementById(m).querySelectorAll('button,[role=option],[role=menuitem],a[href],[tabindex]').length", menu) > 0
                # (the notifications menu puts focus on its own "turn on desktop notifications" switch)
                if has_items and menu != 'bellMenu':
                    assert js("m=>document.getElementById(m).contains(document.activeElement)", menu), menu + ': focus did not move in'
                    before = js("document.activeElement && document.activeElement.textContent.trim()")
                    page.keyboard.press('ArrowDown'); page.wait_for_timeout(50)
                    after = js("document.activeElement && document.activeElement.textContent.trim()")
                    n = js("m=>document.getElementById(m).querySelectorAll('button,[role=option],[role=menuitem],a[href]').length", menu)
                    assert n < 2 or before != after, (menu, before, after)
                page.keyboard.press('Escape'); page.wait_for_timeout(200)
                assert not js(shown, menu), menu + ': Escape did not close it'
                assert js("t=>document.activeElement && document.activeElement.id===t", trigger), trigger + ': focus not returned'
            # V83: the app's own dialog (#modal — here: Import): dialog role, focus inside, Tab stays inside,
            # Esc closes and focus returns to the button
            imp = js("(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.offsetParent&&/^import/i.test((b.title||b.getAttribute('aria-label')||b.textContent||'').trim())); if(!b) return null; b.id=b.id||'__imp'; return b.id})()")
            assert imp, 'no Import button'
            page.click('#' + imp); page.wait_for_selector('#overlay.show', timeout=5000); page.wait_for_timeout(300)
            assert js("(()=>{const m=document.getElementById('modal'); return m.getAttribute('role')==='dialog' && m.getAttribute('aria-modal')==='true' && m.contains(document.activeElement)})()")
            for _ in range(25):
                page.keyboard.press('Tab')
            assert js("document.getElementById('modal').contains(document.activeElement)"), 'Tab left the dialog'
            for _ in range(5):
                page.keyboard.press('Shift+Tab')
            assert js("document.getElementById('modal').contains(document.activeElement)")
            js("document.activeElement.blur()")
            page.keyboard.press('Escape'); page.wait_for_timeout(400)
            assert not js("document.getElementById('overlay').classList.contains('show')")
            assert js("i=>document.activeElement && document.activeElement.id===i", imp), 'focus not returned to Import'
            # Engineering Center
            page.click('#engineeringCenterButton'); page.wait_for_selector('.engineering-overlay > section', timeout=20000); page.wait_for_timeout(500)
            assert js("(()=>{const e=document.querySelector('.engineering-overlay'); return e.getAttribute('role')==='dialog' && e.getAttribute('aria-modal')==='true' && e.contains(document.activeElement)})()")
            for _ in range(40):
                page.keyboard.press('Tab')
            assert js("document.querySelector('.engineering-overlay').contains(document.activeElement)"), 'Tab left the Engineering Center'
            js("document.activeElement.blur(); document.querySelector('.engineering-overlay .eng-nav-child')?.focus()")
            page.keyboard.press('Escape'); page.wait_for_timeout(400)
            assert not js("(()=>{const e=document.querySelector('.engineering-overlay'); return !!e && e.getClientRects().length>0 && getComputedStyle(e).display!=='none'})()"), 'Escape did not close the Engineering Center'
            assert not errors, errors
            print('popup keys: ok')
            br.close()
    finally:
        proc.terminate()
