"""V115.2: the left sidebar does not jump — opening / closing the panel is one layout change (no width animation
re-laying out the main panel every frame), and expanding / collapsing a collection moves the rows below it once
(tree rows used to be laid out at a 30px placeholder first, then snapped to their real height)."""
import json, sys, time, subprocess, shutil, tempfile, pathlib, socket
from playwright.sync_api import sync_playwright
SRC = pathlib.Path(__file__).resolve().parents[1]
THEMES = ["isometric", "light", "dark", "chibi"]
tmp = pathlib.Path(tempfile.mkdtemp())
for d in ("app", "plugins", "frontend-dist"): shutil.copytree(SRC / d, tmp / d, ignore=shutil.ignore_patterns("__pycache__"))
for f in ("app.py", "postman-clone.html"): shutil.copy2(SRC / f, tmp / f)
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "b:bench12345:admin"], cwd=tmp, capture_output=True)
s = socket.socket(); s.bind(("127.0.0.1", 0)); P = s.getsockname()[1]; s.close()
pr = subprocess.Popen([sys.executable, "app.py", str(P), "--sqlite"], cwd=tmp, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(3)
B = "http://127.0.0.1:%d" % P
TRACE = """(sel)=>{ window.__tr=[]; const t0=performance.now(); let n=0;
  const f=()=>{ const q=s=>document.querySelector(s); const r=e=>e?e.getBoundingClientRect():null;
    const side=q('#leftSidebar'), main=q('#reqPanel, .main, main, #main')||q('.topbar'), tree=q('#sideBody .collection-tree-scroll'),
          c3=q('#sideBody [data-col="c3"].node'), hdr=q('#sideBody .side-head, #sideBody .collections-head, #sideBody input#collectionSearch');
    window.__tr.push({t:Math.round(performance.now()-t0), side:side?Math.round(r(side).width):-1, sideCls:side?side.className:'',
      body:q('#sideBody')?Math.round(r(q('#sideBody')).width):-1, mainL:main?Math.round(r(main).left):-1,
      treeTop:tree?Math.round(tree.scrollTop):-1, c3y:c3?Math.round(r(c3).top):-1, hdrY:hdr?Math.round(r(hdr).top):-1, hdrW:hdr?Math.round(r(hdr).width):-1});
    if(++n<70) requestAnimationFrame(f); }; requestAnimationFrame(f); }"""
with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={"width": 1366, "height": 800})
    pg = ctx.new_page(); pg.goto(B + "/api/ping")
    pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'b',password:'bench12345'})})")
    cols = [{"id": "c%d" % i, "name": "Collection %d" % i, "items": [{"id": "r%d_%d" % (i, j), "name": "Request %d.%d" % (i, j), "req": {"name": "x", "method": "GET", "url": "http://a/%d" % j}} for j in range(6)]} for i in range(12)]
    pg.evaluate("c=>fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({seq:Date.now()*1000,page:'s',baseRev:0,envs:{},env:null,ui:{collectionOpen:{c0:true,c1:true,c2:false,c3:true}},collections:c})})", cols)
    pg.goto(B + "/"); pg.wait_for_function("!!(window.__AEW&&document.querySelector('#sideBody [data-open]'))"); pg.wait_for_timeout(1200)
    checks = {}
    for THEME in THEMES:
      pg.click("#themeBtn"); pg.wait_for_timeout(150); pg.click('[data-theme-pick="%s"]' % THEME); pg.wait_for_timeout(900); pg.keyboard.press("Escape")
      pg.wait_for_timeout(800)
      res = {}
      def act(name, js):
          pg.evaluate(TRACE, None); pg.evaluate(js); pg.wait_for_timeout(1400)
          tr = pg.evaluate("__tr")
          # show only frames where something changed
          out, last = [], None
          for fr in tr:
              key = {k: v for k, v in fr.items() if k != "t"}
              if key != last: out.append(fr); last = key
          res[name] = out
      # 1. collapse whole sidebar via rail (click active section)
      act("rail collapse", "document.querySelector('.left-rail button[data-left-panel].active, .left-rail button[data-left-panel=\"collections\"]').click()")
      act("rail expand", "document.querySelector('.left-rail button[data-left-panel=\"collections\"]').click()")
      # 2. collection expand / collapse (c2 closed -> open, then close)
      act("collection c2 expand", "document.querySelector('#sideBody [data-col=\"c2\"].node .caret').click()")
      pg.wait_for_timeout(500)
      act("collection c2 collapse", "document.querySelector('#sideBody [data-col=\"c2\"].node .caret').click()")
      sides = lambda k: sorted({f["side"] for f in res[k]})
      c3 = lambda k: [f["c3y"] for f in res[k]]
      checks["%s: collapsing the sidebar is one step (widths %s)" % (THEME, sides("rail collapse"))] = len(sides("rail collapse")) <= 2
      checks["%s: expanding the sidebar is one step (widths %s)" % (THEME, sides("rail expand"))] = len(sides("rail expand")) <= 2
      e = c3("collection c2 expand"); k = c3("collection c2 collapse")
      checks["%s: opening a collection moves the rows below once, no overshoot (%s)" % (THEME, e)] = len(set(e)) <= 2 and e[-1] == max(e)
      checks["%s: closing it moves them back once (%s)" % (THEME, k)] = len(set(k)) <= 2 and k[-1] == min(k)
      checks["%s: tree rows are not render-skipped (content-visibility)" % THEME] = pg.evaluate("getComputedStyle(document.querySelector('#sideBody .node')).contentVisibility") != "auto"
    ctx.close(); b.close()
pr.terminate()
for k, v in checks.items():
    print(("PASS " if v else "FAIL ") + k)
bad = [k for k, v in checks.items() if not v]
print(("V115.2 sidebar no jump: %d/%d PASS" % (len(checks), len(checks))) if not bad else ("Failed: " + ", ".join(bad)))
sys.exit(1 if bad else 0)
