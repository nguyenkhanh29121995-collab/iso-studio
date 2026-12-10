#!/usr/bin/env python3
"""Flow debugger + Flow Studio on the CURRENT runtime (dev harness: real app server + esbuild bundle).

F9 on a hovered step, the gutter toggle, Debug run pausing, debugger panel move / resize / remembered,
JSON pretty-printed with key/value colours, break on error (pause AFTER a 500 with its response),
one-shot request override, mock response, conditional breakpoint + logpoint via the step menu, history,
Flow Studio full screen with free node drag that is saved, and the step header's Save button staying
inside its card on several themes."""
import json, pathlib, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
    from _flowfixture import make_flow
except ImportError as e:
    print('SKIP flow debugger UI:', e); raise SystemExit(0)

class API(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        code = 500 if 'fail' in self.path else 200
        body = json.dumps({"order": {"id": 42, "items": [{"sku": "A1", "qty": 2}], "paid": False}, "ok": code == 200}).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
srv = ThreadingHTTPServer(('127.0.0.1', 0), API); threading.Thread(target=srv.serve_forever, daemon=True).start()
OK, FAIL = 'http://127.0.0.1:%d/ok' % srv.server_address[1], 'http://127.0.0.1:%d/fail' % srv.server_address[1]
checks = {}
SNAP = "() => window.__AEW.flowDebug.snapshot()"
HIDE_LOGS = "() => { const l = document.getElementById('flowRunLogsPanel'); if (l) l.style.display = 'none'; }"   # run log drawer would cover the cards
def wait_paused(page, phase=None, name=None, timeout=8000):
    page.wait_for_function("""([ph, nm]) => { const p = window.__AEW.flowDebug.snapshot().paused;
        return p && (!ph || p.phase === ph) && (!nm || p.name === nm); }""", arg=[phase, name], timeout=timeout)
    page.wait_for_selector('#flowDebugPanel', timeout=3000)

with harness_app() as base:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 1600, 'height': 1100})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('dialog', lambda d: d.accept(DIALOG.pop(0) if DIALOG else ''))
        DIALOG = []

        def answer(values):            # V103: the breakpoint prompts are themed dialogs (aew-dialog.js)
            for v in values:
                page.wait_for_selector('.aew-dlg .aew-dlg-in', timeout=5000)
                page.fill('.aew-dlg .aew-dlg-in', v); page.click('.aew-dlg .ok'); page.wait_for_timeout(120)
        open_harness(page, base)
        fid, ids = make_flow(page, base, OK, FAIL)
        # spread the cards so they don't overlap
        page.evaluate("""() => { document.querySelectorAll('[data-flow-node]').forEach((n, i) => {}); }""")
        # --- F9 on hover + gutter
        page.locator('[data-flow-node="n1"]').first.hover(); page.keyboard.press('F9'); page.wait_for_timeout(300)
        bps = page.evaluate(SNAP)['breakpoints'].get(fid, [])
        checks['F9 on a hovered step sets a breakpoint (no click needed)'] = bps == ['n1']
        checks['Breakpoint is visible on the step (red gutter dot)'] = page.locator('[data-flow-bp="n1"].on').count() == 1
        page.locator('[data-flow-node="n2"]').first.hover(); page.locator('[data-flow-bp="n2"]').click(); page.wait_for_timeout(300)
        page.locator('[data-flow-node="n2"]').first.hover(); page.locator('[data-flow-bp="n2"]').click(); page.wait_for_timeout(300)
        checks['Gutter dot toggles a breakpoint on and off'] = page.evaluate(SNAP)['breakpoints'].get(fid, []) == ['n1']
        # --- Debug run pauses before n1
        page.locator('#flowDebugBtn').click(); wait_paused(page, 'before', 'Get order')
        checks['Debug pauses before the first request'] = True
        panel = page.locator('#flowDebugPanel')
        b0 = panel.bounding_box()
        hdr = page.locator('#flowDebugPanel .fdbg-title')
        hb = hdr.bounding_box()
        page.mouse.move(hb['x'] + 40, hb['y'] + 8); page.mouse.down(); page.mouse.move(hb['x'] - 360, hb['y'] - 300, steps=8); page.mouse.up()
        b1 = panel.bounding_box()
        checks['Debugger panel moves by dragging its header'] = abs((b1['x'] - b0['x']) + 400) < 6 and abs((b1['y'] - b0['y']) + 308) < 10
        # resize from the bottom-right corner (CSS resize handle)
        page.mouse.move(b1['x'] + b1['width'] - 3, b1['y'] + b1['height'] - 3); page.mouse.down()
        page.mouse.move(b1['x'] + b1['width'] + 140, b1['y'] + b1['height'] + 90, steps=8); page.mouse.up(); page.wait_for_timeout(200)
        b2 = panel.bounding_box()
        checks['Debugger panel resizes from its corner'] = b2['width'] > b1['width'] + 100 and b2['height'] > b1['height'] + 60
        page.locator('[data-flow-debug-tab="hist"]').click(); page.wait_for_timeout(200)
        b3 = panel.bounding_box()
        checks['Position and size survive a re-render'] = abs(b3['x'] - b2['x']) < 2 and abs(b3['width'] - b2['width']) < 2
        # --- one-shot override: send step 1 to the failing URL; break on error then pauses AFTER it
        page.locator('[data-debug-boe]').check(); page.wait_for_timeout(100)
        page.locator('[data-flow-debug-tab="req"]').click()
        page.locator('[data-debug-ov="url"]').fill(FAIL); page.locator('[data-debug-ov-apply]').click(); page.wait_for_timeout(200)
        page.locator('[data-flow-debug="continue"]').click()
        wait_paused(page, 'after', 'Get order')
        snap = page.evaluate(SNAP)['paused']
        checks['Request override is used for this send (500 from the overridden URL)'] = snap['response']['status'] == 500
        checks['Break on error pauses AFTER the failing step, showing its response'] = 'Break on error' in snap['reason']
        html = page.locator('#flowDebugPanel pre.fdbg-json').first.inner_html()
        checks['Response JSON is pretty-printed with key / value colours'] = ('class="j-k"' in html and 'class="j-n"' in html and 'class="j-b"' in html and '\n  ' in html)
        saved_url = page.evaluate("id => { for (const c of window.__AEW.state.collections) for (const i of c.items) if (i.id === id) return i.req.url; }", ids[0])
        checks['Override did not modify the saved request'] = saved_url == OK
        page.locator('[data-flow-debug="stop"]').click(); page.wait_for_timeout(600); page.evaluate(HIDE_LOGS)
        # --- mock: breakpoint on n2, answer it with a mock 200 → no error pause, n3 runs
        page.locator('[data-flow-node="n1"]').first.hover(); page.keyboard.press('F9')     # remove n1 bp
        page.locator('[data-flow-node="n2"]').first.hover(); page.keyboard.press('F9'); page.wait_for_timeout(200)
        page.locator('#flowRunBtn').click(); wait_paused(page, 'before', 'Pay order')
        page.locator('[data-flow-debug-tab="mock"]').click()
        page.locator('[data-debug-mock="status"]').fill('200'); page.locator('[data-debug-mock="body"]').fill('{"paid": true}')
        page.locator('[data-debug-mock-send]').click()
        page.wait_for_function("() => window.__AEW.flowDebug.snapshot().history.length >= 3 && !window.__AEW.flowDebug.snapshot().paused", timeout=8000)
        hist = page.evaluate(SNAP)['history']; page.wait_for_timeout(400); page.evaluate(HIDE_LOGS)
        checks['Mock response replaces the real call (no error pause, next step runs)'] = [h['name'] for h in hist] == ['Get order', 'Pay order', 'Notify'] and hist[1]['mocked'] and hist[1]['status'] == 200
        # --- conditional breakpoint + logpoint through the step menu
        page.locator('[data-flow-node="n2"]').first.hover(); page.keyboard.press('F9')     # remove
        page.locator('[data-flow-node-menu="n2"]').click(); page.locator('[data-flow-node-action="breakpoint-edit"]').click(); answer(['status >= 400', ''])
        page.locator('[data-flow-node-menu="n3"]').click(); page.locator('[data-flow-node-action="breakpoint-edit"]').click(); answer(['', 'order ${json.order.id} → {{token}}'])
        page.evaluate("() => window.__AEW.flowDebug.setBreakOnError(false)")
        page.locator('#flowRunBtn').click()
        page.wait_for_function("() => window.__AEW.flowDebug.snapshot().logs.length > 0 || window.__AEW.flowDebug.snapshot().paused", timeout=10000)
        snap = page.evaluate(SNAP)
        checks['False condition (previous response is 200, cond status >= 400) does not stop'] = not snap['paused']
        checks['Logpoint logs ${expr} and {{var}} without stopping'] = bool(snap['logs']) and snap['logs'][-1]['msg'] == 'order 42 → abc'
        page.wait_for_timeout(800); page.evaluate(HIDE_LOGS)
        page.evaluate("id => window.__AEW.flowDebug.setBreakpoint(id, 'n2', {cond: 'json.order.id == 42'})", fid)
        page.locator('#flowRunBtn').click(); wait_paused(page, 'before', 'Pay order')
        checks['True condition stops, with the reason shown'] = 'Condition met' in page.evaluate(SNAP)['paused']['reason'] and 'Condition met' in page.locator('#flowDebugPanel .fdbg-reason').inner_text()
        page.locator('[data-flow-debug="continue"]').click()
        page.wait_for_timeout(800); page.evaluate(HIDE_LOGS)
        # --- Flow Studio: full screen + free drag that is saved
        page.locator('#flowStudioBtn').click(); page.wait_for_timeout(400)
        st = page.evaluate("() => ({studio: document.body.classList.contains('flow-studio-mode'), top: getComputedStyle(document.querySelector('.topbar')).display, w: document.getElementById('flowCanvasWrap').getBoundingClientRect().width})")
        checks['Studio mode hides the app chrome and gives the canvas the full window'] = st['studio'] and st['top'] == 'none' and st['w'] > 1500
        card = page.locator('[data-flow-node="n3"]').first
        cb = card.bounding_box()
        page.mouse.move(cb['x'] + 60, cb['y'] + 14); page.mouse.down(); page.mouse.move(cb['x'] + 360, cb['y'] + 94, steps=12); page.mouse.up(); page.wait_for_timeout(1200)
        cb2 = card.bounding_box()
        checks['Steps drag freely in Studio'] = abs((cb2['x'] - cb['x']) - 300) < 12 and abs((cb2['y'] - cb['y']) - 80) < 12
        saved = page.evaluate("async id => { const d = await (await fetch('/api/flows')).json(); const f = d.flows.find(x => x.id === id); const g = typeof f.graph === 'string' ? JSON.parse(f.graph) : f.graph; return g.nodes.find(n => n.id === 'n3'); }", fid)
        checks['Dragged position is saved'] = abs(saved['x'] - 1210) < 25 and abs(saved['y'] - 120) < 25
        page.keyboard.press('Escape'); page.wait_for_timeout(300)
        checks['Esc leaves Studio mode'] = not page.evaluate("() => document.body.classList.contains('flow-studio-mode')")
        # --- Save (💾) button stays inside its card on several themes
        bad = []
        for theme in ['dark', 'light', 'orbit', 'chibi', 'apple', 'apple-dark']:
            page.evaluate("t => document.documentElement.setAttribute('data-theme', t)", theme); page.wait_for_timeout(250)
            for nid in ('n1', 'n2', 'n3'):
                r = page.evaluate("""id => { const card = document.querySelector('[data-flow-node="' + id + '"]'), b = card.querySelector('[data-flow-node-save]'), s = card.querySelector('.fp-vars-head .cselect-btn') || card.querySelector('.fp-env-select');
                    const c = card.getBoundingClientRect(), x = b.getBoundingClientRect(), y = s.getBoundingClientRect();
                    return {inside: x.right <= c.right - 2 && y.right <= x.left, mid: Math.abs((x.top + x.height / 2) - (y.top + y.height / 2)), w: x.width, h: x.height}; }""", nid)
                if not r['inside'] or r['mid'] > 1.5 or abs(r['w'] - r['h']) > 1:
                    bad.append((theme, nid, r))
        checks['Step Save button sits inside the card, centred with the env picker (6 themes)'] = not bad
        if bad: print('save button:', bad[:4])
        checks['No page errors'] = not errors
        if errors: print('errors:', errors[:3])
        browser.close()
for k, v in checks.items(): print(('ok   ' if v else 'FAIL ') + k)
print(('OK' if all(checks.values()) else 'FAIL') + ': %d/%d flow debugger UI checks' % (sum(map(bool, checks.values())), len(checks)))
sys.exit(0 if all(checks.values()) else 1)
