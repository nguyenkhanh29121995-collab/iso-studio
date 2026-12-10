#!/usr/bin/env python3
"""Character-level highlights in Compare responses and Compare versions (current runtime, dev harness).

Only the characters that changed are marked (PAID→PENDING marks "ID"/"ENDING", REQ-004→REQ-005 marks
"4"/"5"), long unchanged text is collapsed around the change, and the version diff marks the changed part
of a URL and of a JSON body value."""
import json, pathlib, re, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP char diff UI:', e); raise SystemExit(0)

N = [0]
class API(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        N[0] += 1; v = N[0]
        body = json.dumps({"requestId": "REQ-00%d" % (3 + v), "status": "PAID" if v == 1 else "PENDING",
                           "note": "a" * 400 + ("X" if v == 1 else "Y") + "b" * 400}).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
srv = ThreadingHTTPServer(('127.0.0.1', 0), API); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/orders' % srv.server_address[1]
checks = {}
ROW = """path => { const r = [...document.querySelectorAll('.rd-json tr')].find(tr => (tr.querySelector('.rd-key') || {}).textContent === path);
  if (!r) return null; const c = r.querySelectorAll('td');
  return {del: [...c[2].querySelectorAll('.cd-del')].map(e => e.textContent), ins: [...c[3].querySelectorAll('.cd-ins')].map(e => e.textContent),
          gaps: r.querySelectorAll('.cd-gap').length, base: c[2].textContent, cmp: c[3].textContent}; }"""
with harness_app() as base:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 1440, 'height': 900})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.locator('#url').fill(URL)
        for _ in range(2):
            page.locator('#send').click(); page.wait_for_timeout(900)
        hist = page.evaluate("() => window.__AEW.state.history.map(h => h.id)")
        page.evaluate("ids => window.__AEW.compareResponses('history:' + ids[1], 'history:' + ids[0])", hist)
        page.wait_for_selector('.rd-json', timeout=8000); page.wait_for_timeout(300)
        r = page.evaluate(ROW, '$.requestId')
        checks['Compare responses: REQ-004 → REQ-005 marks only "4" / "5"'] = r and r['del'] == ['4'] and r['ins'] == ['5']
        r = page.evaluate(ROW, '$.status')
        checks['Compare responses: PAID → PENDING marks only the differing letters'] = r and ''.join(r['del']) in ('AID', 'AI', 'ID') and 'ENDING' in ''.join(r['ins']) or (r and r['del'] and r['ins'] and len(''.join(r['del'])) < 4)
        r = page.evaluate(ROW, '$.note')
        checks['Compare responses: one changed char in 800 is marked and the rest collapsed'] = r and r['del'] == ['X'] and r['ins'] == ['Y'] and r['gaps'] >= 2 and len(r['cmp']) < 200
        inline = page.evaluate("() => [...document.querySelectorAll('.rd-json .cd-del, .rd-json .cd-ins')].every(e => getComputedStyle(e).display === 'inline')")
        checks['Change marks flow inline with the text (not on their own lines)'] = inline
        hdr = page.evaluate("""() => { const r = [...document.querySelectorAll('.rd-table tr.chg')].find(tr => tr.textContent.includes('content-length') || tr.textContent.includes('date'));
            return r ? r.querySelectorAll('.cd-del,.cd-ins').length : -1; }""")
        checks['Compare responses: changed header values are marked too'] = hdr > 0
        page.screenshot(path='/tmp/chardiff-responses.png')
        page.locator('[data-close-modal]').first.click(); page.wait_for_timeout(300)
        # --- versions: change URL + body value between two snapshots
        cid = page.evaluate("() => window.__AEW.state.collections[0].id")
        page.evaluate("async cid => fetch('/api/versions', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({collectionId: cid, label: 'before'})})", cid)
        page.evaluate("""async () => { const st = window.__AEW.state, it = st.collections[0].items.find(i => !i.items);
            it.req.url = it.req.url.replace(/posts/, 'comments'); it.req.body = {mode: 'raw', lang: 'json', raw: JSON.stringify({customerId: 'C-1001', amount: 250})};
            window.__AEW.saveNow && await window.__AEW.saveNow(); }""")
        page.wait_for_timeout(800)
        page.evaluate("""async () => { const st = window.__AEW.state, it = st.collections[0].items.find(i => !i.items);
            it.req.body.raw = JSON.stringify({customerId: 'C-1002', amount: 250}); window.__AEW.saveNow && await window.__AEW.saveNow(); }""")
        page.wait_for_timeout(800)
        page.evaluate("async cid => fetch('/api/versions', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({collectionId: cid, label: 'after'})})", cid)
        vers = page.evaluate("async cid => (await (await fetch('/api/versions?collection=' + encodeURIComponent(cid))).json())", cid)
        vlist = vers.get('versions') or vers.get('items') or []
        if len(vlist) >= 2:
            ids = sorted(vlist, key=lambda v: v.get('version', 0))
            page.evaluate("([a, b, cid]) => window.__AEW.compareVersions(a, b, cid)", [ids[0]['id'], ids[-1]['id'], cid])
            page.wait_for_selector('.diff-modal', timeout=8000); page.wait_for_timeout(800)
            marks = page.evaluate("() => ({del: [...document.querySelectorAll('#modal .cd-del')].map(e => e.textContent), ins: [...document.querySelectorAll('#modal .cd-ins')].map(e => e.textContent)})")
            checks['Compare versions: changed characters are marked'] = bool(marks['del']) and bool(marks['ins'])
            print('version marks:', marks)
        else:
            checks['Compare versions: two snapshots available'] = False; print('versions payload:', str(vers)[:300])
        checks['No page errors'] = not errors
        if errors: print(errors[:3])
        page.screenshot(path='/tmp/chardiff-versions.png')
        browser.close()
for k, v in checks.items(): print(('ok   ' if v else 'FAIL ') + k)
print(('OK' if all(checks.values()) else 'FAIL') + ': %d/%d character-diff checks' % (sum(map(bool, checks.values())), len(checks)))
sys.exit(0 if all(checks.values()) else 1)
