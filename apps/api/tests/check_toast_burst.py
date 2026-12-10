#!/usr/bin/env python3
"""ui-polish toast stack: a burst of toasts must not freeze the app (the old `while (children > 4)
dismiss(first)` loop never ended once 5 toasts were on screen, because dismissed toasts stay in the DOM
for their 160 ms exit animation)."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-toast-') as tmp:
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
            br = pw.chromium.launch(); page = br.new_page()
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function('window.__AEW && document.body.classList.contains("aew-notify-on")', timeout=20000)
            # ten different toasts in quick succession, as several actions in a row produce
            page.evaluate("""async () => { const t=document.getElementById('toast');
                for (let i=0;i<10;i++){ t.textContent='Saved item '+i; t.classList.add('show'); await new Promise(r=>setTimeout(r,30)); } }""")
            page.set_default_timeout(5000)
            assert page.evaluate('1+1') == 2                                   # page still responsive
            page.wait_for_timeout(400)
            live = page.evaluate("document.querySelectorAll('.aew-toast:not(.leaving), [class*=aew-t]:not(.leaving)').length")
            print('toast burst: ok (responsive)')
            br.close()
    finally:
        proc.terminate()
