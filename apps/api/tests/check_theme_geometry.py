#!/usr/bin/env python3
"""V102 themes change colours, not the build of the screen: on every main theme (CURRENT runtime, dev harness)
the URL bar's method / URL / Send line up (same height, same centre line), the request tabs sit on one line,
a component that draws its own field (data-aew-plain, e.g. the Save dialog search) gets no theme box inside its
box, and the theme layout ratchet holds: the number of layout-changing !important rules and of :not(#id)
specificity boosters in the theme files may go down, never up (tests/theme_layout_baseline.json)."""
import json, pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))

# ---- ratchet (static) ----
LAYOUT = re.compile(r'(?<![-\w])(margin(?:-[a-z]+)?|padding(?:-[a-z]+)?|width|height|min-width|min-height|max-width|max-height|display|position|top|left|right|bottom|gap|flex(?:-[a-z]+)?|grid(?:-[a-z-]+)?|font-size|line-height|transform|inset|order|align-items|justify-content)\s*:', re.I)
def audit(path):
    s = path.read_text(encoding='utf-8')
    lay = boost = 0
    for sel, body in re.findall(r'([^{}]+)\{([^{}]*)\}', s):
        if len(sel) > 4000:
            continue
        lay += sum(1 for p in body.split(';') if ':' in p and LAYOUT.match(p.strip()) and '!important' in p)
        boost += sel.count(':not(#')
    return {'layoutImportant': lay, 'idBoosters': boost}
base_path = ROOT / 'tests/theme_layout_baseline.json'
now = {f: audit(ROOT / 'frontend/public' / f) for f in ('theme-orbit.js', 'theme-chibi.js', 'theme-apple.js', 'theme-isometric.js')}
if '--write-baseline' in sys.argv:
    base_path.write_text(json.dumps(now, indent=2) + '\n', encoding='utf-8'); print('baseline written', now); raise SystemExit(0)
base = json.loads(base_path.read_text(encoding='utf-8'))
for f, v in now.items():
    for k in v:
        assert v[k] <= base[f][k], ('%s: %s went up %d -> %d — express it as a colour variable instead, '
                                    'or lower the baseline if you removed others' % (f, k, base[f][k], v[k]))
# every generic "all inputs" theme rule lets a component opt out
for f in ('theme-orbit.js', 'theme-chibi.js', 'theme-apple.js', 'theme-isometric.js'):
    s = (ROOT / 'frontend/public' / f).read_text(encoding='utf-8')
    bad = [m.start() for m in re.finditer(r'input:not\(\[type="?checkbox"?\]\):not\(\[type="?radio"?\]\)(?::not\(\[type="?range"?\]\))?', s)
           if not s.startswith(':not(:where([data-aew-plain]))', m.end())]   # :where — the opt-out adds no specificity
    assert not bad, (f, len(bad))
    assert not re.search(r'\.modal (input|select|textarea)(?=[,)\s])', s), f
    assert ':not([data-aew-plain])' not in s, (f, 'use :not(:where([data-aew-plain])) — a bare :not([...]) raises the specificity of a whole :is() list')

try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP theme geometry (browser part):', e); raise SystemExit(0)

THEMES = ['dark', 'light', 'paper', 'dracula', 'orbit', 'chibi', 'apple', 'apple-dark', 'isometric']
MEASURE = """()=>{
  const box=s=>{const e=document.querySelector(s); if(!e||!e.offsetParent) return null; const r=e.getBoundingClientRect(); return {t:r.top,b:r.bottom,h:r.height,c:(r.top+r.bottom)/2};};
  const method=box('#methodButton')||box('#methodPicker');
  const url=box('.url-edit')||box('#url'), send=box('#send');
  const tabs=[...document.querySelectorAll('#reqTabs [data-rt]')].filter(e=>e.offsetParent).map(e=>Math.round(e.getBoundingClientRect().top));
  return {method,url,send,tabs};
}"""
problems = []
with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1440, 'height': 860})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.AEWSaveLocation", timeout=20000)
        js = lambda c, a=None: page.evaluate(c, a)
        for th in THEMES:
            js("t=>{document.documentElement.dataset.theme=t;}", th); page.wait_for_timeout(700)
            m = js(MEASURE)
            if m['method'] and m['url'] and m['send']:
                hs = [m['method']['h'], m['url']['h'], m['send']['h']]
                cs = [m['method']['c'], m['url']['c'], m['send']['c']]
                if max(cs) - min(cs) > 3: problems.append((th, 'URL bar centre lines differ', [round(c, 1) for c in cs]))
                # method + URL form one field (same height); Send may be a slightly smaller button, centred on it
                if abs(hs[0] - hs[1]) > 2 or hs[2] > hs[1] + 2: problems.append((th, 'URL bar heights differ', [round(h, 1) for h in hs]))
            else:
                problems.append((th, 'URL bar not found', m))
            if len(set(m['tabs'])) > 1: problems.append((th, 'request tabs not on one line', m['tabs']))
            # a field that opts out keeps no theme box
            js("t=>{const S=__AEW.state; S.collections=[{id:'g1',name:'G',items:[]}]; const x=__AEW.T(); x.savedId=null; x.target='g1';}", th)
            page.keyboard.press('Control+s'); page.wait_for_selector('#modal .sl-picker', timeout=5000); page.wait_for_timeout(400)
            q = js("""(()=>{const cs=getComputedStyle(document.querySelector('.sl-q')); return {bw:cs.borderTopWidth, bg:cs.backgroundColor, bi:cs.backgroundImage, sh:cs.boxShadow};})()""")
            if q['bw'] not in ('0px',) or q['bi'] != 'none' or q['sh'] != 'none' or q['bg'] not in ('rgba(0, 0, 0, 0)', 'transparent'):
                problems.append((th, 'Save dialog search field got a theme box', q))
            page.keyboard.press('Escape'); page.wait_for_timeout(300)
        assert not errors, errors
        br.close()
assert not problems, problems
print('theme geometry: ok (%d themes)' % len(THEMES))
