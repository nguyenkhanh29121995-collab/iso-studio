#!/usr/bin/env python3
"""V41 API Discovery: after choosing what to scan, a block asks for the base-URL variable, the environment
that holds it (existing or new) and its value. Generated requests use {{variable}}/path and applying the
sync writes the value into that environment (and can make it the active one)."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
CTRL = '''@RestController @RequestMapping("/api/v1/orders") public class OrderController {
  @GetMapping("/{id}") public Object get(@PathVariable Long id) { return null; }
  @PostMapping public Object create(@RequestBody Object body) { return null; } }'''
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-bu-') as tmp:
    p = pathlib.Path(tmp)
    (p / 'svc').mkdir(); src = p / 'svc' / 'OrderController.java'; src.write_text(CTRL)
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
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWDiscoveryBase)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            js("""()=>{const s=__AEW.state; s.envs['UAT']=[{on:true,k:'losMaster',v:'https://uat-old.example.com',d:''},{on:true,k:'',v:'',d:''}]; s.envs['DEV']=[{on:true,k:'host',v:'http://dev',d:''}]; __AEW.renderAll(); __AEW.saveNow();}""")
            page.wait_for_timeout(500)
            js("window.dispatchEvent(new CustomEvent('engineering:navigate',{detail:{tab:'discovery'}}))")
            page.wait_for_selector('.engineering-overlay > section', timeout=20000); page.wait_for_timeout(800)
            if page.locator('.eng-nav-child', has_text='Discovery').count(): page.locator('.eng-nav-child', has_text='Discovery').first.click()
            page.wait_for_selector('text=Add library (.jar)', timeout=20000)
            assert page.locator('.eng-baseurl').count() == 0                      # only after something is chosen
            page.locator('.engineering-overlay input.eng-file-input[accept*=".java"]').set_input_files(str(src))
            page.wait_for_selector('.eng-baseurl')
            opts = js("[...document.querySelectorAll('[data-bu=environment] option')].map(o=>o.value)")
            assert 'UAT' in opts and 'DEV' in opts and opts[-1] == '__new__' and 'No environment' not in opts, opts
            # variable + environment: the value field shows what that environment already has
            page.fill('[data-bu="variable"]', 'losMaster')
            # pick the environment with the real dropdown: its menu must open ABOVE the Engineering Center
            page.click('.eng-baseurl .cselect-btn')
            page.wait_for_selector('.cselect-menu.open')
            top = js("(()=>{const o=document.querySelector('.cselect-menu.open .cselect-opt[data-value=\"UAT\"]'); const r=o.getBoundingClientRect(); return document.elementFromPoint(r.left+r.width/2, r.top+r.height/2)===o})()")
            assert top, 'dropdown menu is hidden behind the Engineering Center'
            page.click('.cselect-menu.open .cselect-opt[data-value="UAT"]'); page.wait_for_timeout(200)
            assert page.text_content('.eng-baseurl .cselect-label').strip() == 'UAT'
            assert page.input_value('[data-bu="value"]') == 'https://uat-old.example.com'
            page.fill('[data-bu="value"]', 'https://uat-los.example.com')
            page.wait_for_timeout(100)
            assert '{{losMaster}}' in page.text_content('.eng-bu-preview') and 'uat-los' in page.text_content('.eng-bu-preview')
            # scan → preview → apply
            page.locator('.eng-discovery-bar button.btn.primary').click()
            page.wait_for_function("document.body.innerText.includes('source files scanned')", timeout=60000)
            page.click('text=Preview smart sync'); page.click('text=Apply sync', timeout=15000)
            page.wait_for_function("__AEW.state.collections.some(c=>c.name==='Discovered APIs')", timeout=15000)
            page.wait_for_timeout(400)
            urls = js("(()=>{const out=[]; const walk=a=>a.forEach(i=>{ if(i.items) walk(i.items); else if(i.req) out.push(i.req.url); }); walk(__AEW.state.collections.find(c=>c.name==='Discovered APIs').items); return out})()")
            assert urls and all(u.startswith('{{losMaster}}/api/v1/orders') for u in urls), urls
            uat = js("__AEW.state.envs['UAT']")
            assert [r for r in uat if r['k'] == 'losMaster'][0]['v'] == 'https://uat-los.example.com', uat
            assert len([r for r in uat if r['k'] == 'losMaster']) == 1
            assert js("__AEW.state.env") == 'UAT'
            # the request resolves against the environment
            # ---- new environment
            js("cid=>{const i=__AEW.state.collections.findIndex(c=>c.name==='Discovered APIs'); __AEW.state.collections.splice(i,1); __AEW.renderAll();}")
            page.click('.eng-baseurl .cselect-btn'); page.wait_for_selector('.cselect-menu.open')
            page.click('.cselect-menu.open .cselect-opt[data-value="__new__"]')
            page.wait_for_timeout(150)
            assert js("!document.querySelector('.eng-bu-new').hidden")
            page.fill('[data-bu="newEnv"]', 'STAGING'); page.fill('[data-bu="value"]', 'https://stg.example.com')
            page.uncheck('[data-bu="activate"]')
            page.locator('.eng-discovery-bar button.btn.primary').click()
            page.wait_for_function("document.body.innerText.includes('source files scanned')", timeout=60000)
            page.wait_for_timeout(300)
            page.click('text=Preview smart sync'); page.click('text=Apply sync', timeout=15000)
            page.wait_for_function("!!__AEW.state.envs['STAGING']", timeout=15000)
            stg = js("__AEW.state.envs['STAGING']")
            assert any(r['k'] == 'losMaster' and r['v'] == 'https://stg.example.com' for r in stg), stg
            assert js("__AEW.state.env") == 'UAT'                                    # not activated this time
            assert not errors, errors
            print('discovery base url: ok')
            br.close()
    finally:
        proc.terminate()
