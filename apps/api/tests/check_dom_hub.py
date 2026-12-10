#!/usr/bin/env python3
"""V102 one page-wide MutationObserver (aew-shared.js AEWDom) instead of fifteen: the helpers that watched the
whole document subscribe to it; records are filtered per subscriber (body only, class attribute only when
asked), batch subscribers run once per frame; and the page really has (almost) no other whole-document
subtree observers left. Source check: no helper creates its own whole-document observer without the hub."""
import pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP dom hub:', e); raise SystemExit(0)

# every whole-document subtree observer in the helpers goes through AEWDom (a fallback is allowed only in the
# same expression / the else branch)
for f in sorted((ROOT / 'frontend/public').glob('*.js')):
    src = f.read_text(encoding='utf-8')
    for m in re.finditer(r'\.observe\(\s*document\.(documentElement|body)\s*,\s*\{[^}]*subtree', src):
        line_start = src.rfind('\n', 0, m.start()) + 1
        line = src[line_start:src.find('\n', m.end())]
        prev = src[src.rfind('\n', 0, line_start - 1) + 1:line_start]
        assert 'AEWDom' in line or 'AEWDom' in prev, (f.name, line.strip()[:160])

COUNT = """(()=>{ const seen=[]; const o=MutationObserver.prototype.observe;
  MutationObserver.prototype.observe=function(t,opts){ if((t===document.documentElement||t===document.body)&&opts&&opts.subtree) seen.push(new Error().stack.split('\\n')[2]||'?'); return o.call(this,t,opts); };
  window.__aewObs=seen; })();"""

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page()
        page.add_init_script(COUNT)
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.AEWDom && !!window.AEWSaveLocation", timeout=20000)
        page.wait_for_timeout(800)
        subs = page.evaluate("AEWDom.size()")
        whole = page.evaluate("window.__aewObs.length")
        # the hub + (in this harness only) the runtime, which loads before aew-shared.js here
        assert subs >= 5 and whole <= 3, (subs, whole, page.evaluate("window.__aewObs"))
        out = page.evaluate("""async()=>{ const got={a:[],b:0,c:[]};
          const offA=AEWDom.observe(r=>got.a.push(r.map(x=>x.type).join()),{scope:'body'});
          const offB=AEWDom.observe(()=>got.b++,{batch:true});
          const offC=AEWDom.observe(r=>got.c.push(r.map(x=>x.attributeName||x.type).join()),{attributeFilter:['data-x']});
          const d=document.createElement('div'); document.body.appendChild(d); for(let i=0;i<5;i++) d.appendChild(document.createElement('span'));
          d.setAttribute('data-x','1'); d.className='zz';
          const h=document.createElement('meta'); document.head.appendChild(h);
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          offA(); offB(); offC(); d.remove(); h.remove(); return got; }""")
        assert all('attributes' not in x for x in out['a']), out          # no class/attr records unless asked
        assert out['b'] == 1, out                                          # batched: once per frame
        assert any('data-x' in x for x in out['c']) and not any('class' in x for x in out['c']), out
        # head changes do not reach a body-scoped subscriber
        heads = page.evaluate("""async()=>{ let n=0; const off=AEWDom.observe(()=>n++,{scope:'body'});
          document.head.appendChild(document.createElement('meta')); await new Promise(r=>setTimeout(r,50)); off(); return n; }""")
        assert heads == 0, heads
        assert not errors, errors
        br.close()
print('dom hub: ok')
