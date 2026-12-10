#!/usr/bin/env python3
"""V95: syntax tokens stay readable on every theme (WCAG contrast), overlays never double-paint text,
and the Code laboratory picker is one even field. Runs against SOURCE CSS/JS (no build needed).

Guards the class of bugs fixed in V93–V93c: pale tokens on a light surface, dark text-fill of the
overlay textarea painted on top of the highlight ("text shadow"), double borders in the picker."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP theme contrast: playwright is not installed'); raise SystemExit(0)

THEMES = ['dark', 'light', 'nord', 'dracula', 'solarized', 'solarized-light', 'paper', 'monokai', 'onedark',
          'gruvbox', 'catppuccin', 'high-contrast', 'ghlight', 'webhero', 'holiday', 'vigilante', 'orbit', 'chibi', 'apple', 'apple-dark', 'isometric']
MIN_TOKEN = 3.0      # WCAG AA for large/UI text; code tokens are read at 13px mono, 3:1 is the floor
MIN_COMMENT = 2.2    # comments are intentionally muted

JS = r"""
() => {
  const parse = c => { const m = String(c).match(/[\d.]+/g) || []; return m.map(Number); };
  const lum = ([r,g,b]) => { const f = v => { v/=255; return v <= .03928 ? v/12.92 : ((v+.055)/1.055)**2.4; };
                             return .2126*f(r) + .7152*f(g) + .0722*f(b); };
  const ratio = (a,b) => { const [x,y] = [lum(a), lum(b)].sort((p,q)=>q-p); return (x+.05)/(y+.05); };
  const bgOf = el => { for (let n = el; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor);
                        if (c.length >= 3 && (c.length < 4 || c[3] > .5)) return c.slice(0,3); } return [255,255,255]; };
  const out = [];
  document.querySelectorAll('[data-surface] span[class]').forEach(el => {
    const cs = getComputedStyle(el);
    const fill = parse(cs.webkitTextFillColor); const fg = (fill.length >= 3 && (fill.length < 4 || fill[3] > 0)) ? fill : parse(cs.color);
    out.push({surface: el.closest('[data-surface]').dataset.surface, cls: el.className, ratio: +ratio(fg.slice(0,3), bgOf(el)).toFixed(2),
              shadow: cs.textShadow});
  });
  // A highlight is only readable if nothing opaque sits on top of it (the overlay textarea must be
  // see-through: transparent text AND transparent background).
  const hidden = [];
  document.querySelectorAll('.editor [data-surface] span[class]').forEach(el => {
    const r = el.getBoundingClientRect(); if (!r.width) return;
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (top && top.tagName === 'TEXTAREA') { const bg = parse(getComputedStyle(top).backgroundColor);
      if (bg.length >= 3 && (bg.length < 4 || bg[3] > .05)) hidden.push(top.id + ' covers .' + el.className); }
  });
  const overlays = [...document.querySelectorAll('#preScript, #mockBody')].map(t => { const c = getComputedStyle(t);
    const f = parse(c.webkitTextFillColor), col = parse(c.color);
    const invisible = (f.length === 4 && f[3] === 0) || (col.length === 4 && col[3] === 0 && !(f.length >= 3 && (f.length < 4 || f[3] > 0)));
    return {id: t.id, invisible}; });
  const box = s => { const e = document.querySelector(s), c = getComputedStyle(e), r = e.getBoundingClientRect();
    return {h: Math.round(r.height), top: Math.round(r.top), bw: parseFloat(c.borderTopWidth) + parseFloat(c.borderRightWidth)}; };
  return {tokens: out, overlays, hidden: [...new Set(hidden)], lang: box('#codePane .code-language'), btn: box('#codePane .cselect-btn'), icon: box('#codePane .iconbtn')};
}
"""

failures, checked = [], 0
fixture = (ROOT / 'tests/fixtures/syntax_surfaces.html').as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--no-sandbox'])
    for theme in THEMES:
        page = browser.new_page(viewport={'width': 900, 'height': 500})
        page.goto(fixture)
        page.evaluate("t => { document.documentElement.setAttribute('data-theme', t); return window.AEWThemes ? AEWThemes.ensure(t) : null; }", theme)
        for script in ('theme-orbit.js', 'theme-chibi.js', 'theme-apple.js', 'theme-isometric.js'):
            page.add_script_tag(path=str(ROOT / 'frontend/public' / script))
        page.wait_for_timeout(150)
        r = page.evaluate(JS)
        for t in r['tokens']:
            checked += 1
            floor = MIN_COMMENT if 'comment' in t['cls'] else MIN_TOKEN
            if t['ratio'] < floor:
                failures.append(f"{theme:<16} {t['surface']:<8} .{t['cls']:<13} contrast {t['ratio']} < {floor}")
            if t['shadow'] not in ('none', ''):
                failures.append(f"{theme:<16} {t['surface']:<8} .{t['cls']:<13} has text-shadow {t['shadow']}")
        for o in r['overlays']:
            if not o['invisible']:
                failures.append(f"{theme:<16} #{o['id']} overlay textarea paints its own text (ghost/shadow text)")
        for h in r['hidden']:
            failures.append(f"{theme:<16} opaque overlay hides the highlight: {h}")
        if r['btn']['bw'] > 0 and r['lang']['bw'] > 0:
            failures.append(f"{theme:<16} code picker draws two borders (wrapper + inner button)")
        if r['btn']['h'] > r['lang']['h']:
            failures.append(f"{theme:<16} code picker button ({r['btn']['h']}px) overflows its field ({r['lang']['h']}px)")
        page.close()
    browser.close()

for f in failures:
    print('  ' + f)
print(f"{'FAIL' if failures else 'OK'}: {checked} tokens on {len(THEMES)} themes, {len(failures)} problem(s)")
sys.exit(1 if failures else 0)
