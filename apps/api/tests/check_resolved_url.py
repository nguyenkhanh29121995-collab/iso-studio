#!/usr/bin/env python3
"""V12 resolved URL line: an inline {{var}} value box is as wide as its value, so "base" + "path" read as one
URL (it was a fixed 180px box, leaving a big gap after short values / clipping long ones); typing resizes it."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOT = sys.argv[1] if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-resolved-') as tmp:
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
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1400, 'height': 800})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function('window.__AEW && document.getElementById("url")', timeout=20000)
            page.evaluate("""(()=>{const a=__AEW, env=a.state.env; const list=a.state.envs[env]||(a.state.envs[env]=[]);
                const set=(k,v)=>{const f=list.find(x=>x.k===k); if(f){f.v=v;f.on=true}else list.unshift({on:true,k,v,d:''})};
                set('host','https://uat-los-uw.sfinance.com.vn/'); set('h','x');})()""")
            page.click('#newTab'); page.wait_for_timeout(200)
            page.fill('#url', '{{host}}uw/i/v1/underwriting/pti/re-offer'); page.wait_for_timeout(200)
            page.wait_for_selector('#resolved input.env-inline')
            def gap():
                return page.evaluate('''(()=>{const inp=document.querySelector('#resolved input.env-inline');
                    // width the value needs vs. the box: the leftover is the visible gap before the path
                    const c=document.createElement('canvas').getContext('2d'); const cs=getComputedStyle(inp); c.font=cs.font;
                    const need=c.measureText(inp.value).width; return {box:inp.getBoundingClientRect().width, need}})()''')
            g = gap()
            assert g['box'] - g['need'] < 6, g         # was 180px box vs ~250px text (clipped) or big empty tail
            assert g['box'] >= g['need'], g            # nothing clipped
            if SHOT: page.locator('#resolved').screenshot(path=SHOT)
            # short value: no 180px gap
            page.fill('#url', '{{h}}/uw/i/v1/x'); page.wait_for_timeout(200)
            g = gap(); assert g['box'] - g['need'] < 9, g     # no 48px floor for short values
            # the path starts right after the value (no flex gap / margin between them)
            sp = page.evaluate('''(()=>{const r=document.getElementById('resolved'), i=r.querySelector('input.env-inline');
                const rng=document.createRange(); let n=i.nextSibling; rng.selectNodeContents(n); const b=rng.getBoundingClientRect();
                return b.left - i.getBoundingClientRect().right})()''')
            assert -1 <= sp <= 3, sp
            # typing grows/shrinks the box
            inp = page.locator('#resolved input.env-inline'); inp.click(); inp.press('End'); inp.type('yyyyyyyyyy')
            g2 = gap(); assert g2['box'] > g['box'] + 40 and g2['box'] - g2['need'] < 9, (g, g2)
            assert not errors, errors
            print('resolved url: ok')
            br.close()
    finally:
        proc.terminate()
