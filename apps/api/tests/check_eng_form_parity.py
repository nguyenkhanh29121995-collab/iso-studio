#!/usr/bin/env python3
"""Engineering Center form controls look exactly like the same controls outside it, on every theme.

Compares computed styles (background, border, radius, font, size) of text input, textarea, native
select, dropdown (.cselect) and checkbox inside .engineering-overlay against the app's own
.field / select.sel / .cselect / checkbox, with the real workspace.css and theme scripts."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP eng form parity: playwright is not installed'); raise SystemExit(0)
THEMES = ['dark', 'light', 'nord', 'dracula', 'solarized', 'solarized-light', 'paper', 'monokai', 'onedark',
          'gruvbox', 'catppuccin', 'high-contrast', 'ghlight', 'webhero', 'holiday', 'vigilante', 'orbit', 'chibi', 'apple', 'apple-dark', 'isometric']
PAIRS = {
    'text input': ('m-input', 'e-input', ['backgroundImage', 'boxShadow', '@height', 'backgroundColor', 'borderTopColor', 'borderTopWidth', 'borderRadius', 'fontSize', 'fontFamily', 'color']),
    'textarea':   ('m-ta', 'e-ta', ['backgroundImage', 'boxShadow', 'backgroundColor', 'borderTopColor', 'borderTopWidth', 'borderRadius', 'fontSize', 'fontFamily', 'color']),
    'select':     ('m-sel', 'e-sel', ['backgroundImage', 'boxShadow', '@height', 'backgroundColor', 'borderTopColor', 'borderTopWidth', 'borderRadius', 'fontSize', 'color']),
    'dropdown':   ('m-csel', 'e-csel', ['backgroundImage', 'backgroundColor', 'borderTopColor', 'borderTopWidth', 'borderRadius', 'fontSize', 'color', 'boxShadow', '@height']),
    'checkbox':   ('m-cb', 'e-cb', ['backgroundColor', 'borderTopColor', 'borderRadius', '@width', '@height']),
    'checkbox (off)': ('m-cb0', 'e-cb0', ['backgroundColor', 'borderTopColor', 'borderRadius', '@width', '@height']),
    'radio':      ('m-rd', 'e-rd', ['backgroundImage', 'backgroundColor', 'borderTopColor', 'borderTopWidth', '@width', '@height']),
    'radio (off)': ('m-rd0', 'e-rd0', ['backgroundImage', 'backgroundColor', 'borderTopColor', 'borderTopWidth', '@width', '@height']),
}
JS = """([id, props]) => { const e = document.getElementById(id), c = getComputedStyle(e), r = e.getBoundingClientRect();
  return props.map(p => p === '@height' ? Math.round(r.height) : p === '@width' ? Math.round(r.width) : c[p]); }"""
fails = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1100, 'height': 700})
    for theme in THEMES:
        page.goto((ROOT / 'tests/fixtures/eng_form_parity.html').as_uri())
        page.evaluate("t => { document.documentElement.setAttribute('data-theme', t); return window.AEWThemes ? AEWThemes.ensure(t) : null; }", theme)
        for script in ('theme-orbit.js', 'theme-chibi.js', 'theme-apple.js', 'theme-isometric.js'):
            page.add_script_tag(path=str(ROOT / 'frontend/public' / script))
        page.add_style_tag(content='*,*::before,*::after{transition:none!important;animation:none!important}')
        page.wait_for_timeout(450)   # outside controls animate colour changes (.14s transitions)
        for label, (outside, inside, props) in PAIRS.items():
            a, b = page.evaluate(JS, [outside, props]), page.evaluate(JS, [inside, props])
            for prop, x, y in zip(props, a, b):
                if x != y:
                    fails.append(f"{theme:<16} {label:<15} {prop.lstrip('@'):<15} outside={str(x)[:44]}  engineering={str(y)[:44]}")
    browser.close()
for f in fails[:80]:
    print('  ' + f)
print(('OK' if not fails else 'FAIL') + f': {len(THEMES)} themes × {len(PAIRS)} controls, {len(fails)} difference(s)')
sys.exit(1 if fails else 0)
