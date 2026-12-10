"""V115.3: scrollbars are faint until the pointer is over their area, then darker — in every theme; the track is
transparent; scrollbars that are hidden on purpose stay hidden."""
import json, sys, time, subprocess, shutil, tempfile, pathlib, socket
from playwright.sync_api import sync_playwright
import re
SRC = pathlib.Path(__file__).resolve().parents[1]
checks = {}
tmp = pathlib.Path(tempfile.mkdtemp())
for d in ("app", "plugins", "frontend-dist"): shutil.copytree(SRC / d, tmp / d, ignore=shutil.ignore_patterns("__pycache__"))
for f in ("app.py", "postman-clone.html"): shutil.copy2(SRC / f, tmp / f)
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "b:bench12345:admin"], cwd=tmp, capture_output=True)
s = socket.socket(); s.bind(("127.0.0.1", 0)); P = s.getsockname()[1]; s.close()
pr = subprocess.Popen([sys.executable, "app.py", str(P), "--sqlite"], cwd=tmp, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(3)
B = "http://127.0.0.1:%d" % P
with sync_playwright() as pw:
    b = pw.chromium.launch(ignore_default_args=["--hide-scrollbars"])
    pg = b.new_page(viewport={"width": 1366, "height": 800}); pg.goto(B + "/api/ping")
    pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'b',password:'bench12345'})})")
    cols = [{"id": "c%d" % i, "name": "Collection %d" % i, "items": [{"id": "r%d_%d" % (i, j), "name": "Request %d.%d" % (i, j), "req": {"name": "x", "method": "GET", "url": "http://a/%d" % j}} for j in range(6)]} for i in range(14)]
    pg.evaluate("c=>fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({seq:Date.now()*1000,page:'s',baseRev:0,envs:{},env:null,ui:{},collections:c})})", cols)
    pg.goto(B + "/"); pg.wait_for_function("!!(window.__AEW&&document.querySelector('#sideBody [data-open]'))"); pg.wait_for_timeout(1200)
    THEMES = pg.evaluate("(()=>{document.querySelector('#themeBtn').click(); const t=[...document.querySelectorAll('[data-theme-pick]')].map(e=>e.getAttribute('data-theme-pick')); document.querySelector('#themeBtn').click(); return t})()")
    def alpha(c):
        m = re.match(r"\s*(color\(srgb [^)]*\)|rgba?\([^)]*\)|transparent)\s+(.*)$", c)
        thumb, track = (m.group(1), m.group(2)) if m else (c, "")
        a = re.search(r"/\s*([0-9.]+)\)", thumb) or re.search(r"rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\)", thumb)
        return (float(a.group(1)) if a else 1.0), track.strip()
    for th in THEMES:
        pg.mouse.move(900, 400)
        pg.click("#themeBtn"); pg.wait_for_timeout(150); pg.click('[data-theme-pick="%s"]' % th); pg.wait_for_timeout(900); pg.keyboard.press("Escape")
        pg.mouse.move(900, 400); pg.wait_for_timeout(300)
        tree = "#sideBody .collection-tree-scroll"
        box = pg.evaluate("s=>{const e=document.querySelector(s); const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height, sh:e.scrollHeight, ch:e.clientHeight}}", tree)
        rest = pg.evaluate("s=>getComputedStyle(document.querySelector(s)).scrollbarColor", tree)
        clip = {"x": box["x"] + box["w"] - 60, "y": box["y"], "width": 60, "height": min(360, box["h"])}
        pg.mouse.move(box["x"] + box["w"] / 2, box["y"] + 100); pg.wait_for_timeout(250)
        hov = pg.evaluate("s=>getComputedStyle(document.querySelector(s)).scrollbarColor", tree)
        hidden = pg.evaluate("""()=>[...document.querySelectorAll('*')].filter(e=>getComputedStyle(e).scrollbarWidth==='none').length""")
        ra, rt = alpha(rest); ha, ht = alpha(hov)
        hidden_tabs = pg.evaluate("(()=>{const e=document.querySelector('.subtabs'); return e?getComputedStyle(e).scrollbarWidth:'none'})()")
        checks["%s: faint at rest (%.2f), darker on hover (%.2f), transparent track" % (th, ra, ha)] = ra <= 0.4 and ha >= 0.6 and rt in ("rgba(0, 0, 0, 0)", "transparent") and ht in ("rgba(0, 0, 0, 0)", "transparent")
        checks["%s: hidden scrollbars stay hidden (%d elements)" % (th, hidden)] = hidden >= 2
    b.close()
pr.terminate()
for k, v in checks.items():
    print(("PASS " if v else "FAIL ") + k)
bad = [k for k, v in checks.items() if not v]
print(("V115.3 scrollbars: %d/%d PASS" % (len(checks), len(checks))) if not bad else ("Failed: " + ", ".join(bad)))
sys.exit(1 if bad else 0)
