"""V115.4: in the isometric theme the response pane shows the isometric scene, alive (packets, blinking lights)
while a request is in flight; the scene keeps its shape and shrinks with the pane / window instead of being cut.
Other themes keep their spinner."""
import sys, time, subprocess, shutil, tempfile, pathlib, socket, threading, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
SRC = pathlib.Path(__file__).resolve().parents[1]
checks = {}
def check(name, ok): checks[name] = bool(ok); print(("PASS " if ok else "FAIL ") + name)
class Slow(BaseHTTPRequestHandler):
    def do_GET(self):
        time.sleep(4); b = b'{"ok":true}'
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
up = ThreadingHTTPServer(('127.0.0.1', 0), Slow); threading.Thread(target=up.serve_forever, daemon=True).start()
UP = 'http://127.0.0.1:%d/slow' % up.server_address[1]
tmp = pathlib.Path(tempfile.mkdtemp())
for d in ("app", "plugins", "frontend-dist"): shutil.copytree(SRC / d, tmp / d, ignore=shutil.ignore_patterns("__pycache__"))
for f in ("app.py", "postman-clone.html"): shutil.copy2(SRC / f, tmp / f)
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "b:bench12345:admin"], cwd=tmp, capture_output=True)
s = socket.socket(); s.bind(("127.0.0.1", 0)); P = s.getsockname()[1]; s.close()
pr = subprocess.Popen([sys.executable, "app.py", str(P), "--sqlite"], cwd=tmp, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
B = "http://127.0.0.1:%d" % P
for _ in range(150):
    try: urllib.request.urlopen(B + "/api/ping", timeout=1); break
    except Exception: time.sleep(.1)
GEO = """()=>{const s=document.querySelector('#resPanel .res-loading .spinner'); if(!s) return null; const r=s.getBoundingClientRect();
 const p=document.querySelector('#resPanel .res-loading').getBoundingClientRect(); const c=getComputedStyle(s);
 return {cancel:!!document.querySelector('#cancelSend:not([hidden])'),inline:getComputedStyle(document.getElementById('cancelInline')).display,w:r.width,h:r.height,pw:p.width,left:r.left-p.left,right:p.right-r.right,img:c.backgroundImage.slice(0,60),anim:c.animationName,radius:c.borderTopLeftRadius,
 ph:p.height, fits:(r.width<1)||(r.top>=p.top-0.5&&r.bottom<=p.bottom+0.5),
 svg:decodeURIComponent((c.backgroundImage.match(/svg\\+xml,(.*)"\\)$/)||[,''])[1])}}"""
WAIT = """()=>{const w=document.querySelector('#resPanel .waiting'); if(!w) return null; const b=getComputedStyle(w,'::before'); const r=w.getBoundingClientRect();
 return {w:parseFloat(b.width),h:parseFloat(b.height),pw:r.width}}"""
errors = []
def send_and_measure(pg):
    pg.evaluate("u=>{const t=__AEW.T(); t.req.method='GET'; t.req.url=u; t.res=null; __AEW.renderAll();}", UP)
    pg.click('#send'); pg.wait_for_selector('#resPanel .res-loading .spinner', state='attached', timeout=5000); pg.wait_for_timeout(300)
    g = pg.evaluate(GEO)
    pg.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=20000)
    return g
def theme(pg, th):
    pg.click("#themeBtn"); pg.wait_for_timeout(150); pg.click('[data-theme-pick="%s"]' % th); pg.wait_for_timeout(900); pg.keyboard.press("Escape")
try:
    with sync_playwright() as pw:
        b = pw.chromium.launch(); pg = b.new_page(viewport={"width": 1440, "height": 900}); pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.route('**/cdn.jsdelivr.net/**', lambda r: r.abort()); pg.goto(B + "/api/ping")
        pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'b',password:'bench12345'})})")
        pg.goto(B + "/"); pg.wait_for_function("!!(window.__AEW && window.__AEW.T)", timeout=30000); pg.wait_for_timeout(1200)
        theme(pg, "isometric")
        pg.evaluate("()=>{const t=__AEW.T(); t.res=null; __AEW.renderAll();}"); pg.wait_for_timeout(300)
        wbig = pg.evaluate(WAIT)
        big = send_and_measure(pg)
        check("isometric: the loading scene replaces the spinner", big and "svg" in big["img"] and big["anim"] == "none" and big["radius"] == "0px")
        check("isometric: the scene is animated (keyframes inside the SVG)", big and "@keyframes" in big["svg"] and "prefers-reduced-motion" in big["svg"])
        check("isometric: full size in a big pane (%s)" % (big and round(big["w"])), big and 200 <= big["w"] <= 221)
        check("isometric: keeps its shape 240:150", big and abs(big["w"] / big["h"] - 1.6) < .02)
        sizes = []
        for vw, vh in ((1100, 700), (900, 560), (700, 500)):
            pg.set_viewport_size({"width": vw, "height": vh}); pg.wait_for_timeout(500)
            g = send_and_measure(pg); sizes.append(g)
            ok = g["w"] < 1 or g["left"] >= -0.5 and g["right"] >= -0.5 and g["w"] <= g["pw"] * .71 + 1 and g["fits"]
            check("isometric %dx%d: scene inside the pane, nothing pushed out (%.0fx%.0f, pane %.0fx%.0f)" % (vw, vh, g["w"], g["h"], g["pw"], g["ph"]),
                  ok and (g["w"] < 1 or (abs(g["w"] / g["h"] - 1.6) < .03 and g["w"] >= 60)))
            check("isometric %dx%d: a way to cancel stays visible" % (vw, vh), g["cancel"] or g["inline"] != "none")
        check("isometric: the scene shrinks with the window (%s)" % [round(x["w"]) for x in [big] + sizes], sizes[-1]["w"] < big["w"] and all(sizes[i + 1]["w"] <= sizes[i]["w"] + .5 for i in range(len(sizes) - 1)))
        pg.evaluate("()=>{const t=__AEW.T(); t.res=null; __AEW.renderAll();}"); pg.wait_for_timeout(300)
        wsmall = pg.evaluate(WAIT)
        check("isometric: the idle scene shrinks too and keeps its shape (%s -> %s)" % (wbig and round(wbig["w"]), wsmall and round(wsmall["w"])),
              wbig and wsmall and wsmall["w"] <= wbig["w"] and (wsmall["w"] < 1 or (wsmall["w"] <= wsmall["pw"] * .63 + 1 and abs(wsmall["w"] / wsmall["h"] - 1.6) < .03)))
        pg.set_viewport_size({"width": 1440, "height": 900}); pg.wait_for_timeout(400)
        theme(pg, "light")
        lg = send_and_measure(pg)
        check("light theme: still the spinner", lg and "svg" not in lg["img"] and lg["anim"] != "none" and lg["radius"] == "50%")
        b.close()
finally:
    pr.terminate(); up.shutdown()
check("no page errors", not errors)
print("V115.4 isometric loading: %d/%d %s" % (sum(checks.values()), len(checks), "PASS" if all(checks.values()) else "FAIL"))
sys.exit(0 if all(checks.values()) else 1)
