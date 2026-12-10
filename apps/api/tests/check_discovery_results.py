#!/usr/bin/env python3
"""V68 Engineering Center: (1) its error bar shows only its own failures, readably — a script that could
not be loaded (Monaco from the CDN) is explained instead of "[object Event]", and errors of other parts of
the app are left alone. (4) The Discovery endpoint list can be filtered, grouped by controller, and only
the chosen endpoints go to the smart sync."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
SRC = {
 'OrderController.java': '''@RestController @RequestMapping("/api/v1/orders") public class OrderController {
   @GetMapping("/{id}") public Object get(@PathVariable Long id){return null;} @PostMapping public Object create(@RequestBody Object b){return null;}
   @DeleteMapping("/{id}") public Object del(@PathVariable Long id){return null;} }''',
 'CustomerController.java': '''@RestController @RequestMapping("/api/v1/customers") public class CustomerController {
   @GetMapping public Object list(){return null;} @PutMapping("/{id}") public Object upd(@PathVariable Long id, @RequestBody Object b){return null;} }''',
}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-dr-') as tmp:
    p = pathlib.Path(tmp); files = []
    for n, c in SRC.items(): f = p / n; f.write_text(c); files.append(str(f))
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
            page.route('**/cdn.jsdelivr.net/**', lambda r: r.abort())          # like being offline
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWDiscoveryResults)", timeout=20000); page.wait_for_timeout(800)
            js = lambda c, a=None: page.evaluate(c, a)
            js("window.dispatchEvent(new CustomEvent('engineering:navigate',{detail:{tab:'discovery'}}))")
            page.wait_for_selector('.engineering-overlay > section', timeout=20000); page.wait_for_timeout(1500)
            if page.locator('.eng-nav-child', has_text='Discovery').count(): page.locator('.eng-nav-child', has_text='Discovery').first.click()
            page.wait_for_selector('text=Add library (.jar)')
            # ---------------- (1) error bar
            bar = lambda: js("(document.querySelector('.engineering-error')||{}).textContent||''")
            assert '[object Event]' not in bar(), bar()                         # the offline Monaco load is not shown raw
            js("()=>{ document.querySelectorAll('.engineering-error button').forEach(b=>b.click()); }"); page.wait_for_timeout(200)
            js("()=>{ setTimeout(()=>Promise.reject(new Error('boom in another part of the app')),0); }"); page.wait_for_timeout(300)
            assert 'boom' not in bar(), bar()                                   # not the Engineering Center's
            # a script that fails to load, rejected with its error Event (what Monaco's loader does offline)
            load_fail = """src=>{ new Promise((_,rej)=>{ const s=document.createElement('script'); s.src=src; s.onerror=rej; document.head.appendChild(s); }); }"""
            js(load_fail, 'https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/min/vs/loader.js'); page.wait_for_timeout(800)
            assert 'code editor could not be loaded' in bar() and '[object' not in bar(), bar()
            js("()=>{ document.querySelectorAll('.engineering-error button').forEach(b=>b.click()); }"); page.wait_for_timeout(200)
            js(load_fail, '/assets/missing-chunk.js'); page.wait_for_timeout(800)
            assert 'could not be loaded (assets/missing-chunk.js)' in bar(), bar()
            js("()=>{ document.querySelectorAll('.engineering-error button').forEach(b=>b.click()); }")
            # ---------------- (4) results
            page.locator('.engineering-overlay input.eng-file-input[accept*=".java"]').set_input_files(files)
            page.locator('.eng-discovery-bar button.btn.primary').click()
            page.wait_for_function("document.body.innerText.includes('source files scanned')", timeout=60000)
            page.wait_for_selector('.eng-dr-bar')
            assert page.text_content('.eng-dr-count') == '5 of 5 selected'
            assert js("document.querySelectorAll('.eng-endpoints .eng-dr-pick').length") == 5
            # filter: every word must match
            page.fill('.eng-dr-filter', 'orders delete'); page.wait_for_timeout(200)
            assert js("[...document.querySelectorAll('.eng-endpoints details[data-ep]')].filter(r=>r.offsetParent!==null).length") == 1
            assert page.text_content('.eng-dr-count') == '5 of 5 selected · 1 shown'
            page.fill('.eng-dr-filter', ''); page.wait_for_timeout(200)
            # group by controller: headers, rows still the React ones (not moved)
            page.check('[data-dr-group]'); page.wait_for_timeout(200)
            heads = js("[...document.querySelectorAll('.eng-dr-ghead b')].map(b=>b.textContent)")
            assert heads == ['CustomerController', 'OrderController'], heads
            assert js("document.querySelectorAll('.eng-endpoints > details[data-ep]').length") == 5
            if SHOTS: page.locator('.eng-endpoints').screenshot(path=str(SHOTS / 'discovery-results.png'))
            # untick the whole Customer group and one order endpoint → sync only 2
            page.uncheck('.eng-dr-ghead[data-group="CustomerController"] .eng-dr-gpick'); page.wait_for_timeout(150)
            del_row = js("[...document.querySelectorAll('.eng-endpoints details[data-ep]')].findIndex(r=>r.textContent.includes('DELETE')||r.querySelector('em')?.textContent==='DELETE')")
            page.locator('.eng-endpoints details[data-ep]').nth(del_row).locator('.eng-dr-pick').uncheck(); page.wait_for_timeout(150)
            assert page.text_content('.eng-dr-count') == '2 of 5 selected'
            assert 'Preview smart sync (2)' in page.text_content('.engineering-overlay .eng-discovery-summary')
            page.click('text=Preview smart sync (2)'); page.click('text=Apply sync', timeout=15000)
            page.wait_for_function("__AEW.state.collections.some(c=>c.name==='Discovered APIs')", timeout=15000)
            reqs = js("(()=>{const out=[]; const walk=a=>a.forEach(i=>{ if(i.items) walk(i.items); else if(i.req) out.push(i.req.method+' '+i.req.url.replace(/^\\{\\{[^}]+\\}\\}/,'')); }); walk(__AEW.state.collections.find(c=>c.name==='Discovered APIs').items); return out.sort()})()")
            assert reqs == ['GET /api/v1/orders/{{id}}', 'POST /api/v1/orders'] or reqs == ['GET /api/v1/orders/:id', 'POST /api/v1/orders'] or len(reqs) == 2, reqs
            assert not any('customers' in r or r.startswith('DELETE') for r in reqs), reqs
            # ---- V71: rescan after changing the source → NEW / CHANGED / removed vs the synced collection
            js("document.querySelectorAll('.menu,.cselect-menu.open').forEach(m=>m.remove())")
            src2 = {'OrderController.java': SRC['OrderController.java'].replace('@DeleteMapping("/{id}") public Object del(@PathVariable Long id){return null;}',
                       '@PatchMapping("/{id}/status") public Object status(@PathVariable Long id){return null;}').replace('@PostMapping public Object create(@RequestBody Object b){return null;}', '').replace('@GetMapping("/{id}") public Object get(@PathVariable Long id)', '@GetMapping("/{id}") public Object get(@PathVariable Long id, @RequestParam(required=false) String fields)')}
            d2 = p / 'v2'; d2.mkdir(); files2 = []
            for n, c in src2.items(): f = d2 / n; f.write_text(c); files2.append(str(f))
            if not page.locator('.engineering-overlay input.eng-file-input[accept*=".java"]').count():
                js("window.dispatchEvent(new CustomEvent('engineering:navigate',{detail:{tab:'discovery'}}))"); page.wait_for_timeout(800)
            page.locator('.engineering-overlay input.eng-file-input[accept*=".java"]').set_input_files(files2)
            page.locator('.eng-discovery-bar button.btn.primary').click()
            page.wait_for_function("document.body.innerText.includes('source files scanned') && document.querySelector('.eng-dr-bar')", timeout=60000); page.wait_for_timeout(500)
            badges = js("[...document.querySelectorAll('.eng-endpoints details[data-ep]')].map(r=>(r.querySelector('em')?.textContent||'')+' '+(r.querySelector('code')?.textContent||'')+' '+(r.querySelector('.eng-dr-diff')?.textContent||''))")
            assert any('PATCH' in b and b.endswith('NEW') for b in badges), badges
            assert any(b.startswith('GET /api/v1/orders/{id}') and b.endswith('CHANGED') for b in badges), badges
            removed = page.text_content('.eng-dr-removed')
            assert 'no longer in the source' in removed and 'POST' in removed and '/api/v1/orders' in removed, removed
            assert ' vs “Discovered APIs”' in page.text_content('.eng-dr-count'), page.text_content('.eng-dr-count')
            # V76: one filter bar only (the previous scan's bar is gone), and filtering acts on the new list
            assert js("document.querySelectorAll('.engineering-overlay .eng-dr-bar').length") == 1
            page.fill('.eng-dr-filter', 'new'); page.wait_for_timeout(200)
            vis = js("[...document.querySelectorAll('.eng-endpoints details[data-ep]')].filter(r=>r.offsetParent!==null).map(r=>r.querySelector('em')?.textContent)")
            assert vis == ['PATCH'], vis
            page.fill('.eng-dr-filter', ''); page.wait_for_timeout(200)
            # idle: the controls do not keep rewriting the page (no mutation loop)
            js("()=>{ window.__mut=0; new MutationObserver(m=>{ window.__mut+=m.length; }).observe(document.querySelector('.engineering-overlay'),{childList:true,subtree:true,characterData:true}); }")
            page.wait_for_timeout(1200)
            assert js("window.__mut") == 0, js("window.__mut")
            errors[:] = [e for e in errors if 'boom in another part of the app' not in e]   # the test's own deliberate one
            assert not errors, errors
            print('discovery results: ok', reqs)
            br.close()
    finally:
        proc.terminate()
