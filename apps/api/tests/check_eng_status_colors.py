#!/usr/bin/env python3
"""Engineering Center: completed vs error (and warning / running) are clearly different on every theme.

For all 18 themes: each status badge's text is readable on its own background (>= 4.5:1), success reads
green and error reads red (hue check, not just "different"), error and completed rows get different
left-edge accents, and the active filter chip is readable."""
import colorsys, pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP eng status colours: playwright is not installed'); raise SystemExit(0)
THEMES = ['dark', 'light', 'nord', 'dracula', 'solarized', 'solarized-light', 'paper', 'monokai', 'onedark',
          'gruvbox', 'catppuccin', 'high-contrast', 'ghlight', 'webhero', 'holiday', 'vigilante', 'orbit', 'chibi', 'apple', 'apple-dark', 'isometric']
JS = """() => {
  // Computed colours come back as rgb(), color(srgb …) or oklab(…) depending on color-mix / theme vars:
  // let the browser convert by painting one pixel on a canvas.
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', {willReadFrequently: true});
  const px = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return Array.from(cx.getImageData(0, 0, 1, 1).data); };
  const rgb = c => px(c).slice(0, 3);
  const opaqueBg = el => { for (let n = el; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor, d = px(c);
    if (d[3] > 128) return d.slice(0, 3); } return [255, 255, 255]; };
  const out = {};
  for (const id of ['b-ok', 'b-error', 'b-warn', 'b-running', 'b-neutral', 'chip-error']) {
    const e = document.getElementById(id); out[id] = {fg: rgb(getComputedStyle(e).color), bg: opaqueBg(e)}; }
  for (const id of ['row-ok', 'row-error', 'row-warn']) out[id] = {edge: rgb(getComputedStyle(document.getElementById(id)).borderLeftColor),
    width: getComputedStyle(document.getElementById(id)).borderLeftWidth};
  return out; }"""

def lum(c):
    f = lambda v: v / 12.92 if (v := v / 255) <= .03928 else ((v + .055) / 1.055) ** 2.4
    return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2])
def ratio(a, b):
    x, y = sorted((lum(a), lum(b)), reverse=True); return (x + .05) / (y + .05)
def hue(c):
    h, _, s = colorsys.rgb_to_hls(*(v / 255 for v in c)); return h * 360, s

fails = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 900, 'height': 500})
    for theme in THEMES:
        page.goto((ROOT / 'tests/fixtures/eng_status.html').as_uri())
        page.evaluate("t => { document.documentElement.setAttribute('data-theme', t); return window.AEWThemes ? AEWThemes.ensure(t) : null; }", theme)
        for script in ('theme-orbit.js', 'theme-chibi.js', 'theme-apple.js', 'theme-isometric.js'):
            page.add_script_tag(path=str(ROOT / 'frontend/public' / script))
        page.wait_for_timeout(200)
        r = page.evaluate(JS)
        for k in ('b-ok', 'b-error', 'b-warn', 'b-running', 'b-neutral', 'chip-error'):
            cr = ratio(r[k]['fg'], r[k]['bg'])
            if cr < 4.5:
                fails.append(f"{theme:<16} {k:<11} text contrast {cr:.2f} < 4.5")
        h_ok, s_ok = hue(r['b-ok']['fg']); h_err, s_err = hue(r['b-error']['fg'])
        if not (70 <= h_ok <= 170):
            fails.append(f"{theme:<16} completed badge is not green (hue {h_ok:.0f})")
        if not (h_err >= 330 or h_err <= 20):
            fails.append(f"{theme:<16} error badge is not red (hue {h_err:.0f})")
        if r['row-ok']['edge'] == r['row-error']['edge'] or r['row-error']['width'] != '3px':
            fails.append(f"{theme:<16} error and completed rows are not visually distinct")
    browser.close()
for f in fails:
    print('  ' + f)
print(('OK' if not fails else 'FAIL') + f': {len(THEMES)} themes, {len(fails)} problem(s)')
sys.exit(1 if fails else 0)
