"""V115.4: with the isometric theme the Admin panel (Features, System, Users), Manage users and the Engineering
Center look like the rest of the isometric workspace (ink frames, solid offset shadows, lilac active tabs, grid
paper behind the Engineering Center); other themes are untouched; nothing moves or changes size."""
import sys, time, subprocess, shutil, tempfile, pathlib, socket
from playwright.sync_api import sync_playwright
SRC = pathlib.Path(__file__).resolve().parents[1]
checks = {}
def check(name, ok): checks[name] = bool(ok); print(("PASS " if ok else "FAIL ") + name)
tmp = pathlib.Path(tempfile.mkdtemp())
for d in ("app", "plugins", "frontend-dist"): shutil.copytree(SRC / d, tmp / d, ignore=shutil.ignore_patterns("__pycache__"))
for f in ("app.py", "postman-clone.html"): shutil.copy2(SRC / f, tmp / f)
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "b:bench12345:admin"], cwd=tmp, capture_output=True)
s = socket.socket(); s.bind(("127.0.0.1", 0)); P = s.getsockname()[1]; s.close()
pr = subprocess.Popen([sys.executable, "app.py", str(P), "--sqlite"], cwd=tmp, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
B = "http://127.0.0.1:%d" % P
import urllib.request
for _ in range(150):
    try: urllib.request.urlopen(B + "/api/ping", timeout=1); break
    except Exception: time.sleep(.1)
STYLE = """(sel)=>{const e=document.querySelector(sel); if(!e) return null; const c=getComputedStyle(e); const r=e.getBoundingClientRect();
 return {bg:c.backgroundColor, img:c.backgroundImage.slice(0,20), bc:c.borderTopColor, bw:c.borderTopWidth, sh:c.boxShadow, rect:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]}}"""
SELS = {"shell": "#aewAdmin .aa-shell", "tab": "#aewAdmin .aa-tabs button.on", "btn": "#aewAdmin #aewAdminAccessLog",
        "pill": "#aewAdmin .aa-pills button.on", "table": "#aewAdmin .aa-utable", "new": "#aewAdmin [data-u-new]"}
errors = []
def grab(pg, theme):
    pg.click("#themeBtn"); pg.wait_for_timeout(150); pg.click('[data-theme-pick="%s"]' % theme); pg.wait_for_timeout(900); pg.keyboard.press("Escape")
    pg.evaluate("document.getElementById('menuAdmin') ? document.getElementById('menuAdmin').click() : (()=>{ const b=document.createElement('button'); b.id='menuAdmin'; document.body.appendChild(b); b.click(); b.remove(); })()")
    pg.wait_for_selector("#aewAdmin[data-tab=users] .aa-utable", timeout=10000); pg.wait_for_timeout(500)
    out = {k: pg.evaluate(STYLE, v) for k, v in SELS.items()}
    pg.click('#aewAdmin [data-aa-tab=features]'); pg.wait_for_selector('#aewAdmin .aa-group'); pg.wait_for_timeout(300)
    out["group"] = pg.evaluate(STYLE, "#aewAdmin .aa-group")
    pg.click('#aewAdmin [data-aa-tab=users]'); pg.wait_for_timeout(200)
    pg.click('#aewAdmin [data-aa-close]'); pg.wait_for_timeout(300)
    pg.evaluate("window.dispatchEvent(new CustomEvent('engineering:navigate',{detail:{tab:'overview'}}))")
    pg.wait_for_selector('.engineering-overlay > section', timeout=20000); pg.wait_for_timeout(1200)
    out["ec"] = pg.evaluate(STYLE, ".engineering-overlay"); out["ecsec"] = pg.evaluate(STYLE, ".engineering-overlay>section")
    out["ecclose"] = pg.evaluate(STYLE, ".engineering-overlay>section>header>button"); out["eccollapse"] = pg.evaluate(STYLE, ".engineering-overlay .eng-nav-collapse")
    out["eccard"] = pg.evaluate(STYLE, ".engineering-overlay .eng-grid>button")
    pg.locator('.engineering-overlay [aria-label="Close Engineering Center"]').first.click(); pg.wait_for_timeout(500)
    return out
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(); pg = b.new_page(viewport={"width": 1440, "height": 900}); pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.route('**/cdn.jsdelivr.net/**', lambda r: r.abort()); pg.goto(B + "/api/ping")
        pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'b',password:'bench12345'})})")
        pg.goto(B + "/"); pg.wait_for_function("!!(window.__AEW && window.AEWFeatures)", timeout=30000); pg.wait_for_timeout(1200)
        light = grab(pg, "light"); iso = grab(pg, "isometric"); light2 = grab(pg, "light")
        b.close()
finally:
    pr.terminate()
ink = "rgb(38, 35, 46)"
def offset(sh): return sh and sh != "none" and " 0px 0px" not in sh.split(")")[-1][:12] and "px" in sh
check("isometric: Admin panel is an ink-framed sheet with an offset shadow", iso["shell"]["bc"] == ink and iso["shell"]["bw"] in ("1.5px", "1px") and "8px 8px 0px" in iso["shell"]["sh"])
check("isometric: Admin panel paper has the grid", iso["shell"]["img"].startswith("url("))
check("isometric: active tab is a lilac block", iso["tab"]["bg"] == "rgb(220, 213, 255)" and "2px 2px 0px" in iso["tab"]["sh"])
check("isometric: buttons are blocks (offset shadow)", "2px 2px 0px" in iso["btn"]["sh"] and iso["btn"]["bg"] == "rgb(255, 253, 248)")
check("isometric: New user is the indigo block", iso["new"]["bg"] == "rgb(71, 87, 214)" and "3px 3px 0px" in iso["new"]["sh"])
check("isometric: active filter pill is lilac", iso["pill"]["bg"] == "rgb(220, 213, 255)")
check("isometric: users table and feature groups are sheets", "3px 3px 0px" in iso["table"]["sh"] and "3px 3px 0px" in iso["group"]["sh"])
check("isometric: Engineering Center backdrop is grid paper, not dark", iso["ec"]["img"].startswith("url(") and iso["ec"]["bg"] == "rgb(236, 227, 209)")
check("isometric: Engineering Center close / collapse / cards are blocks", all("px 0px" in iso[k]["sh"] and iso[k]["sh"] != "none" for k in ("ecclose", "eccollapse", "eccard")))
check("light theme: Admin panel has no isometric look", light["shell"]["bw"] == "1px" and "8px 8px 0px" not in light["shell"]["sh"] and light["tab"]["bg"] != "rgb(220, 213, 255)")
check("light theme: Engineering Center backdrop unchanged", not light["ec"]["img"].startswith("url("))
check("switching back to light restores it", light == light2)
for k in ("shell", "tab", "btn", "pill", "table", "new", "ecsec", "ecclose", "eccard"):
    a, c = light[k]["rect"], iso[k]["rect"]
    check("nothing moves: %s %s vs %s" % (k, a, c), all(abs(x - y) <= 1 for x, y in zip(a, c)))
check("no page errors", not errors)
print("V115.4 isometric admin: %d/%d %s" % (sum(checks.values()), len(checks), "PASS" if all(checks.values()) else "FAIL"))
sys.exit(0 if all(checks.values()) else 1)
