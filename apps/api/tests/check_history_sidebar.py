#!/usr/bin/env python3
"""History sidebar (current runtime, dev harness) on all 20 themes: the sticky "History" bar and the sticky
day rows are opaque while the list scrolls under them (nothing shows through), a day collapses / expands
(click and keyboard) with aria-expanded and a rotated chevron, Collapse all / Expand all work, and runs are
tagged RUN instead of a ▶ glyph that looked like another collapse arrow."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP history sidebar:', e); raise SystemExit(0)
THEMES = ['dark', 'light', 'nord', 'dracula', 'solarized', 'solarized-light', 'paper', 'monokai', 'onedark',
          'gruvbox', 'catppuccin', 'high-contrast', 'ghlight', 'webhero', 'holiday', 'vigilante', 'orbit', 'chibi', 'apple', 'apple-dark']
SEED = """() => { const st = window.__AEW.state;
  const mk = (i, name, day, ok, total) => ({id: 'r' + i, started_at: `2026-08-${day}T0${i % 9}:00:00Z`, collection_name: name, ok_count: ok, fail_count: total - ok, total});
  st.runHistory = []; let i = 0;
  [['New flow','30',0,2],['New flow','30',0,2],['LosDsaAPI','30',10,10],['LosDsaAPI','30',1,1],['LosDsaAPI','30',0,1],['LosDsaAPI','30',1,1]].forEach(x => st.runHistory.push(mk(i++, ...x)));
  for (let k = 0; k < 6; k++) st.runHistory.push(mk(i++, 'LosProductV1', '25', 2, 2));
  for (let k = 0; k < 20; k++) st.runHistory.push(mk(i++, 'Monitor', '23', 1, 1));
  st.historyOpen = {}; st.side = 'history'; window.__AEW.renderAll(); }"""
OPAQUE = """() => { const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', {willReadFrequently: true});
  const alpha = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = 'rgba(0,0,0,0)'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return cx.getImageData(0, 0, 1, 1).data[3] / 255; };
  const sb = document.getElementById('sideBody'); sb.scrollTop = 260;
  const head = sb.querySelector('.hist-head'), hr = head.getBoundingClientRect();
  const days = [...sb.querySelectorAll('.hist-day')]; const stuck = days.filter(d => Math.abs(d.getBoundingClientRect().top - hr.bottom) < 2);
  const hit = (el) => { const r = el.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width * .45, r.top + r.height / 2); return t && (t === el || el.contains(t)); };
  // day rows are siblings: the current day sticks on top of earlier ones (later in the DOM paints above)
  const cur = stuck[stuck.length - 1];
  return {headAlpha: alpha(getComputedStyle(head).backgroundColor), headOnTop: hit(head), stuck: stuck.length,
          dayAlpha: cur ? alpha(getComputedStyle(cur).backgroundColor) : 1, dayOnTop: cur ? hit(cur) : true}; }"""
fails = []
with harness_app() as base:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 1200, 'height': 760})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.evaluate(SEED); page.wait_for_timeout(400)
        for theme in THEMES:
            page.evaluate("t => document.documentElement.setAttribute('data-theme', t)", theme); page.wait_for_timeout(150)
            r = page.evaluate(OPAQUE)
            if r['headAlpha'] < .97 or not r['headOnTop']: fails.append(f'{theme}: History bar is see-through or covered {r}')
            if r['stuck'] < 1: fails.append(f'{theme}: day row does not stick under the History bar {r}')
            elif r['dayAlpha'] < .97 or not r['dayOnTop']: fails.append(f'{theme}: sticky day row is see-through or covered {r}')
        page.evaluate("t => document.documentElement.setAttribute('data-theme', 'apple-dark')")
        page.evaluate("() => { document.getElementById('sideBody').scrollTop = 0; }")
        day = page.locator('[data-hist-day]').nth(1)
        key = day.get_attribute('data-hist-day')
        before = page.locator('[data-hist-run]').count()
        day.click(); page.wait_for_timeout(200)
        d = page.locator(f'[data-hist-day="{key}"]')
        collapsed = page.locator('[data-hist-run]').count()
        if not (d.get_attribute('aria-expanded') == 'false' and collapsed == before - 6):
            fails.append(f'click does not collapse the day ({before} -> {collapsed}, aria {d.get_attribute("aria-expanded")})')
        rot = page.evaluate("k => getComputedStyle(document.querySelector(`[data-hist-day=\"${k}\"] .hist-chev`)).transform", key)
        if rot not in ('none', 'matrix(1, 0, 0, 1, 0, 0)'): fails.append(f'collapsed chevron still rotated: {rot}')
        d.focus(); page.keyboard.press('Enter'); page.wait_for_timeout(200)
        if page.locator(f'[data-hist-day="{key}"]').get_attribute('aria-expanded') != 'true': fails.append('Enter does not expand the day')
        page.locator('#histToggleAll').click(); page.wait_for_timeout(200)
        if page.locator('[data-hist-run]').count() != 0 or page.locator('#histToggleAll').inner_text().strip() != 'Expand all': fails.append('Collapse all failed')
        page.locator('#histToggleAll').click(); page.wait_for_timeout(200)
        if page.locator('[data-hist-run]').count() != before: fails.append('Expand all failed')
        if page.locator('#sideBody .hist-item .rico').count() or '▶' in page.locator('#sideBody').inner_text():
            fails.append('runs still use a ▶ glyph')
        if page.locator('#sideBody .hist-run .hist-kind').count() != before: fails.append('runs are not tagged RUN')
        if errors: fails.append('page errors: ' + '; '.join(errors[:2]))
        page.evaluate("() => { document.getElementById('sideBody').scrollTop = 150; }"); page.wait_for_timeout(150)
        page.locator('#leftSidebar').screenshot(path='/tmp/history-sidebar.png')
        browser.close()
for f in fails: print('  ' + f)
print(('OK' if not fails else 'FAIL') + f': history sidebar on {len(THEMES)} themes + collapse behaviour, {len(fails)} problem(s)')
sys.exit(1 if fails else 0)
