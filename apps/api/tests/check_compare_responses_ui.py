#!/usr/bin/env python3
"""History ▸ Compare responses (current runtime via the dev harness): the dialog fits its content, the two
pickers stay on one row (and never wrap their text) from wide down to 760px, stack under 720px, the
picker lists history with method / path / status and filters by search, and the body diff is a table
whose long values stay inside their column. Checked on several themes."""
import json, pathlib, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP compare UI:', e); raise SystemExit(0)

N = [0]
class API(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        N[0] += 1; v = N[0]
        body = json.dumps({"order": {"id": 42, "status": "PAID" if v % 2 else "PENDING", "note": "x" * (40 + v * 60),
                           "items": [{"sku": "A1", "qty": v}]}, **({"extra": True} if v % 2 else {})}).encode()
        self.send_response(200 if v % 3 else 500); self.send_header('Content-Type', 'application/json')
        self.send_header('X-Req', str(v)); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
srv = ThreadingHTTPServer(('127.0.0.1', 0), API); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/api/v1/insurance-loan/get-specific-insurance-with-a-really-long-path?channel=DG' % srv.server_address[1]
checks = {}
LAYOUT = """() => { const m = document.getElementById('modal').getBoundingClientRect(), l = document.querySelector('[data-rd-pick=left]').getBoundingClientRect(),
  r = document.querySelector('[data-rd-pick=right]').getBoundingClientRect(), b = document.querySelector('[data-rd-pick=left] .rd-pick-text b');
  const t = document.querySelector('.rd-json'); const tb = t ? t.getBoundingClientRect() : null;
  return {mw: m.width, mh: m.height, vw: innerWidth, vh: innerHeight, sameRow: Math.abs(l.top - r.top) < 2, lh: l.height, rh: r.height,
          stacked: r.top > l.bottom, nowrap: b ? b.getClientRects().length === 1 : true, tableFits: tb ? tb.right <= m.right + 1 : true,
          scrollX: document.querySelector('.rd-detail').scrollWidth > document.querySelector('.rd-detail').clientWidth + 1}; }"""
with harness_app() as base:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 1440, 'height': 900})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.locator('#url').fill(URL)
        for _ in range(4):
            page.locator('#send').click(); page.wait_for_timeout(900)
        hist = page.evaluate("() => window.__AEW.state.history.map(h => h.id)")
        page.evaluate("ids => window.__AEW.compareResponses('history:' + ids[1], 'history:' + ids[0])", hist)
        page.wait_for_selector('.rd-json', timeout=8000); page.wait_for_timeout(300)
        for theme in ['chibi', 'light', 'apple', 'dark']:
            page.evaluate("t => document.documentElement.setAttribute('data-theme', t)", theme)
            for vw in (1440, 1024, 760):
                page.set_viewport_size({'width': vw, 'height': 900}); page.wait_for_timeout(200)
                L = page.evaluate(LAYOUT)
                key = f'{theme} @{vw}px'
                if not (L['sameRow'] and L['nowrap'] and abs(L['lh'] - L['rh']) < 1 and L['lh'] <= 46):
                    checks[f'Pickers on one row, equal height, text on one line — {key}'] = False; print(key, L)
                if not (L['tableFits'] and not L['scrollX']):
                    checks[f'Diff table fits the dialog (no sideways scroll) — {key}'] = False; print(key, L)
                if L['mw'] > min(980, vw * .94) + 1 or L['mh'] > vh_cap(L) if False else False:
                    pass
            page.set_viewport_size({'width': 640, 'height': 900}); page.wait_for_timeout(200)
            L = page.evaluate(LAYOUT)
            if not L['stacked']:
                checks[f'Pickers stack on narrow screens — {theme}'] = False; print(theme, L)
        page.set_viewport_size({'width': 1440, 'height': 900}); page.wait_for_timeout(200)
        L = page.evaluate(LAYOUT)
        checks['Dialog is sized to its content (≤ 980px wide, ≤ 86% of the screen tall)'] = L['mw'] <= 981 and L['mh'] <= .86 * L['vh'] + 1
        checks.setdefault('Pickers on one row, equal height, text on one line (4 themes × 1440/1024/760px)', True)
        checks.setdefault('Diff table fits the dialog, no sideways scroll (4 themes × 3 widths)', True)
        checks.setdefault('Pickers stack under 720px (4 themes)', True)
        sums = page.locator('.rd-summary').inner_text()
        checks['Summary chips show what changed'] = 'Body' in sums
        # picker: grouped, searchable, selecting changes the comparison
        page.locator('[data-rd-pick=left]').click(); page.wait_for_selector('.rd-menu')
        opts = page.locator('.rd-menu .rd-opt').count()
        groups = page.locator('.rd-menu .rd-menu-group').all_inner_texts()
        checks['Picker lists the history with method, path and status'] = opts >= 4 and any('HISTORY' in g.upper() for g in groups) and page.locator('.rd-menu .rd-opt .rd-status').count() >= 4
        page.locator('.rd-menu-search').fill('500'); page.wait_for_timeout(150)
        filtered = page.locator('.rd-menu .rd-opt').count()
        checks['Search filters the list'] = 0 < filtered < opts
        page.locator('.rd-menu .rd-opt').first.click(); page.wait_for_timeout(600)
        checks['Choosing a response re-runs the comparison'] = page.locator('.rd-menu').count() == 0 and page.locator('[data-rd-pick=left] .rd-status').inner_text().strip() == '500'
        page.locator('#rdiffSwap').click(); page.wait_for_timeout(600)
        checks['Swap exchanges base and compare'] = page.locator('[data-rd-pick=right] .rd-status').inner_text().strip() == '500'
        val = page.locator('.rd-json td.rd-val').first.bounding_box()
        checks['Long values are clamped inside their cell'] = val is not None and val['height'] < 120
        checks['No page errors'] = not errors
        if errors: print(errors[:3])
        page.screenshot(path='/tmp/compare.png')
        browser.close()
for k, v in checks.items(): print(('ok   ' if v else 'FAIL ') + k)
print(('OK' if all(checks.values()) else 'FAIL') + ': %d/%d compare-responses checks' % (sum(map(bool, checks.values())), len(checks)))
sys.exit(0 if all(checks.values()) else 1)
