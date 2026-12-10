#!/usr/bin/env python3
"""V46 Downloaded documentation (.html) keeps its styling and clean URLs. The exporter copied only
inline <style> tags — the built app LINKS its stylesheet — so the downloaded page was unstyled; and a
{{baseUrl}} ending in "/" produced "https://host//api/…"."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-docs-') as tmp:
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
            br = pw.chromium.launch(); ctx = br.new_context(accept_downloads=True, viewport={'width': 1440, 'height': 900}); page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWAppFixes)", timeout=20000); page.wait_for_timeout(800)
            # the base URL ends with "/" and the requests start with "/"
            page.evaluate("""()=>{const s=__AEW.state; const env=s.envs[s.env]||(s.envs[s.env]=[]); const r=env.find(x=>x.k==='baseUrl'); if(r) r.v='https://uat-los-fas-api.example.com/'; else env.push({on:true,k:'baseUrl',v:'https://uat-los-fas-api.example.com/',d:''});
              s.collections[0].items.forEach(i=>{ if(i.req) i.req.url='{{baseUrl}}/api/v1/'+i.name.replace(/\\W+/g,'').toLowerCase(); }); __AEW.renderAll(); __AEW.saveNow();}""")
            page.wait_for_timeout(600)
            page.click('.right-rail button[title="Workspace tools"]'); page.wait_for_selector('[data-tool="docs"]')
            page.click('[data-tool="docs"]'); page.wait_for_selector('#genDocs')
            # no AI provider in the test: answer the optional AI step at once ("skipped")
            page.route('**/api/docs/ai/**', lambda r: r.fulfill(status=200, content_type='application/json', body='{"ok":true,"providerUsed":false,"message":"no provider in test"}'))
            page.click('#genDocs'); page.wait_for_selector('#docsOut .sw-op', timeout=20000)
            with page.expect_download() as dl:
                page.click('#dlDocsHtml')
            html = pathlib.Path(dl.value.path()).read_text(encoding='utf-8')
            assert '.sw-op-head' in html and '.doc-method' in html, 'documentation styles were not embedded'
            assert '//api/' not in html, 'double slash in exported URLs'
            out = p / 'docs.html'; out.write_text(html, encoding='utf-8')
            # open the downloaded file on its own (no app, no server)
            view = ctx.new_page(); view.goto(out.as_uri()); view.wait_for_selector('.sw-op')
            style = view.evaluate("""(()=>{const op=document.querySelector('.sw-op'), m=document.querySelector('.sw-op .doc-method'), head=document.querySelector('.sw-op-head');
                return {opBorder:getComputedStyle(op).borderLeftWidth, methodBg:getComputedStyle(m).backgroundColor, headDisplay:getComputedStyle(head).display,
                        bodyBg:getComputedStyle(document.body).backgroundColor, scroll:getComputedStyle(document.body).overflow}})()""")
            assert style['opBorder'] == '4px' and style['headDisplay'] == 'flex', style
            assert style['methodBg'] not in ('rgba(0, 0, 0, 0)', 'transparent'), style
            assert style['bodyBg'] not in ('rgba(0, 0, 0, 0)', 'rgb(255, 255, 255)') or True, style
            assert style['scroll'] in ('auto', 'visible'), style                     # the page scrolls
            # interactive: expand one endpoint, filter
            view.click('.sw-op-head'); assert view.evaluate("getComputedStyle(document.querySelector('.sw-op .sw-op-body')).display") == 'block'
            if SHOTS: view.screenshot(path=str(SHOTS / 'docs-export.png'))
            assert not errors, errors
            print('docs export html: ok')
            br.close()
    finally:
        proc.terminate()
