#!/usr/bin/env python3
"""Radios are round and concentric (dot exactly in the middle of the ring, ring equally thick on all
sides) at 100 / 125 / 150 / 200 % zoom on every theme, and all radios have the same size.

Measured on pixels: the radio is screenshotted at each device scale factor, the ring (choice colour)
and the dot (light centre) are separated by colour distance and their centres compared."""
import io, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
try:
    from playwright.sync_api import sync_playwright
    from PIL import Image
except ImportError:
    print('SKIP radio geometry: playwright / Pillow not installed'); raise SystemExit(0)
THEMES = ['dark', 'light', 'nord', 'dracula', 'solarized', 'solarized-light', 'paper', 'monokai', 'onedark',
          'gruvbox', 'catppuccin', 'high-contrast', 'ghlight', 'webhero', 'holiday', 'vigilante', 'orbit', 'chibi', 'apple', 'apple-dark', 'isometric']
SCALES = [1, 1.25, 1.5, 2]

def analyse(png):
    """Whole disc = ring colour + dot colour; dot = the light centre. Compare their centres."""
    im = Image.open(io.BytesIO(png)).convert('RGB'); w, h = im.size; px = im.load()
    dist = lambda a, b: sum((x - y) ** 2 for x, y in zip(a, b)) ** .5
    dot_c = px[w // 2, h // 2]
    ring_c = px[w // 2, max(0, int(round(h * 0.2)))]      # between the border and the dot
    if dist(dot_c, ring_c) < 60:
        return None
    disc = [(x, y) for y in range(h) for x in range(w) if dist(px[x, y], ring_c) < 70 or dist(px[x, y], dot_c) < 40]
    dot = [(x, y) for y in range(h) for x in range(w) if dist(px[x, y], dot_c) < 40 and dist(px[x, y], ring_c) >= 70]
    # the dot region must be the CENTRE blob only (a white page around the radio is also "light")
    dot = [p for p in dot if abs(p[0] - w / 2) < w * 0.35 and abs(p[1] - h / 2) < h * 0.35]
    disc = [p for p in disc if abs(p[0] - w / 2) <= w / 2 and abs(p[1] - h / 2) <= h / 2]
    if not disc or not dot:
        return None
    c = lambda pts: (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
    ring_pts = [p for p in disc if dist(px[p[0], p[1]], ring_c) < 70]
    (rx, ry), (dx, dy) = c(ring_pts), c(dot)
    xs = [p[0] for p in ring_pts]; ys = [p[1] for p in ring_pts]
    return {'offset': max(abs(rx - dx), abs(ry - dy)), 'w': max(xs) - min(xs) + 1, 'h': max(ys) - min(ys) + 1}

fails = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--no-sandbox'])
    for scale in SCALES:
        page = browser.new_page(viewport={'width': 900, 'height': 500}, device_scale_factor=scale)
        for theme in THEMES:
            page.goto((ROOT / 'tests/fixtures/eng_form_parity.html').as_uri())
            page.evaluate("t => document.documentElement.setAttribute('data-theme', t)", theme)
            for sc in ('theme-orbit.js', 'theme-chibi.js', 'theme-apple.js', 'theme-isometric.js'):
                page.add_script_tag(path=str(ROOT / 'frontend/public' / sc))
            page.add_style_tag(content='input[type=radio]{transition:none!important}')
            page.wait_for_timeout(120)
            sizes = page.evaluate("() => [...document.querySelectorAll('input[type=radio]')].map(e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; })")
            if len({tuple(x) for x in sizes}) != 1 or abs(sizes[0][0] - sizes[0][1]) > .01:
                fails.append(f'{theme} @{scale}: radios differ in size or are not round {sizes}')
            for rid in ('m-rd', 'e-rd'):
                res = analyse(page.locator('#' + rid).screenshot())
                if not res:
                    fails.append(f'{theme} @{scale} #{rid}: could not find ring/dot'); continue
                if res['offset'] > .5 * scale + .35:
                    fails.append(f'{theme} @{scale} #{rid}: dot off-centre by {res["offset"]:.2f}px')
                if abs(res['w'] - res['h']) > 1:
                    fails.append(f'{theme} @{scale} #{rid}: ring not round {res["w"]}x{res["h"]}')
        page.close()
    browser.close()
for f in fails[:40]: print('  ' + f)
print(('OK' if not fails else 'FAIL') + f': radio geometry, {len(THEMES)} themes × {len(SCALES)} zoom levels, {len(fails)} problem(s)')
sys.exit(1 if fails else 0)
