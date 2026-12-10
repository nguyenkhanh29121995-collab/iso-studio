"""V115 benchmark: real sends of big responses (JSON 0.2–5 MB, HTML, log text) — time to body, long tasks, tab switch.
Usage: python3 tools/respbench115.py <app folder> [label] [--reqs] [--profile]   (needs Playwright)"""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, statistics, threading, http.server, socketserver
SRC = pathlib.Path(sys.argv[1]); LABEL = sys.argv[2] if len(sys.argv) > 2 else ""
def make_json(n):
    return json.dumps({"ok": True, "count": n, "items": [{"id": i, "name": "Item %d" % i, "active": i % 3 == 0, "price": i * 1.25,
        "tags": ["alpha", "beta", "gamma"][: (i % 3) + 1], "owner": {"id": i * 7, "email": "u%d@example.com" % i}} for i in range(n)]}).encode()
PAY = {"/m": make_json(1500), "/l": make_json(9000), "/xl": make_json(35000),
       "/html": ("<html><body>" + "".join("<div class='row'><span>Row %d</span><a href='#%d'>link</a></div>\n" % (i, i) for i in range(30000)) + "</body></html>").encode(),
       "/text": "\n".join("2026-12-10T00:00:%02d INFO line %d some log text here" % (i % 60, i) for i in range(120000)).encode()}
CT = {"/html": "text/html", "/text": "text/plain"}
class T(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def do_GET(self):
        p = self.path.split("?")[0]; b = PAY.get(p, b"{}")
        self.send_response(200); self.send_header("Content-Type", CT.get(p, "application/json")); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
class TS(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True
tsrv = TS(("127.0.0.1", 0), T); threading.Thread(target=tsrv.serve_forever, daemon=True).start(); TGT = "http://127.0.0.1:%d" % tsrv.server_address[1]
tmp = pathlib.Path(tempfile.mkdtemp(prefix="rb-"))
for d in ("app", "plugins", "frontend-dist"): shutil.copytree(SRC / d, tmp / d, ignore=shutil.ignore_patterns("__pycache__"))
for f in ("app.py", "postman-clone.html"): shutil.copy2(SRC / f, tmp / f)
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "b:bench12345:admin"], cwd=tmp, capture_output=True, check=True)
s = socket.socket(); s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]; s.close()
proc = subprocess.Popen([sys.executable, "app.py", str(PORT), "--sqlite"], cwd=tmp, stdout=open(tmp / "log", "w"), stderr=subprocess.STDOUT)
B = "http://127.0.0.1:%d" % PORT; time.sleep(3)
from playwright.sync_api import sync_playwright
res = {}
with sync_playwright() as pw:
    br = pw.chromium.launch(args=["--no-sandbox"]); ctx = br.new_context(viewport={"width": 1440, "height": 900}); pg = ctx.new_page()
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(B + "/api/ping"); pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'b',password:'bench12345'})})")
    pg.goto(B + "/"); pg.wait_for_function("!!(window.__AEW&&document.querySelector('#url'))"); pg.wait_for_timeout(2500)
    pg.evaluate("""()=>{window.__lt=[]; new PerformanceObserver(l=>l.getEntries().forEach(e=>__lt.push(e.duration))).observe({type:'longtask',buffered:false})}""")
    def send(path):
        pg.fill("#url", TGT + path); pg.evaluate("window.__lt=[]")
        t = pg.evaluate("""()=>new Promise(res=>{ const t0=performance.now(); const old=document.querySelector('#resPanel');
            const mark=old?old.textContent.length:0; document.querySelector('#send').click();
            const iv=setInterval(()=>{ const st=document.querySelector('#resStat'); const p=document.querySelector('#resPanel');
              const txt=(st?st.textContent:'')+' '; if(/200/.test(txt) && p && p.textContent.length>200 && !__AEW.T().loading){ clearInterval(iv);
                requestAnimationFrame(()=>setTimeout(()=>res(performance.now()-t0),0)); } },5); setTimeout(()=>{clearInterval(iv);res(-1)},30000); })""")
        pg.wait_for_timeout(1500)
        lt = pg.evaluate("__lt")
        return round(t), len(lt), round(sum(lt)), round(max(lt) if lt else 0)
    timing = {}
    pg.on("requestfinished", lambda r: timing.__setitem__(r.url.split("/api/")[-1], (r.timing, r.response().headers.get("content-length") if r.response() else None)) if "/api/send" in r.url else None)
    PROF = "--profile" in sys.argv
    cdp = ctx.new_cdp_session(pg) if PROF else None
    if cdp: cdp.send("Profiler.enable"); cdp.send("Profiler.setSamplingInterval", {"interval": 200})
    REQS = []
    def fin(r):
        if "/api/" in r.url:
            t = r.timing; resp = r.response()
            REQS.append((r.method, r.url.split("/api/")[-1][:40], round(t["responseEnd"]) if t["responseEnd"] > 0 else -1,
                         round(t["responseStart"] - t["requestStart"]) if t["responseStart"] > 0 else -1, len(r.post_data or "") // 1024,
                         int((resp.headers.get("content-length") if resp else 0) or 0) // 1024))
    pg.on("requestfinished", fin)
    for path in ("/m", "/l", "/xl", "/html", "/text"):
        REQS.clear()
        if cdp and path in ("/xl", "/text"): cdp.send("Profiler.start")
        res["send" + path] = send(path)        # (ms to body shown, longtasks, total longtask ms, max)
        if cdp and path in ("/xl", "/text"):
            p = cdp.send("Profiler.stop")["profile"]; nodes = {n["id"]: n for n in p["nodes"]}; parent = {}
            for n in p["nodes"]:
                for ch in n.get("children", []): parent[ch] = n["id"]
            selft, incl = {}, {}
            for sid, d in zip(p["samples"], p["timeDeltas"]):
                cf = nodes[sid]["callFrame"]; k = "%s %s:%s" % (cf["functionName"] or "(anon)", cf["url"].split("/")[-1][:30], cf["lineNumber"])
                selft[k] = selft.get(k, 0) + d / 1000; seen = set(); x = sid
                while x is not None:
                    cf = nodes[x]["callFrame"]; k = "%s %s:%s" % (cf["functionName"] or "(anon)", cf["url"].split("/")[-1][:30], cf["lineNumber"])
                    if k not in seen: incl[k] = incl.get(k, 0) + d / 1000; seen.add(k)
                    x = parent.get(x)
            print("=== " + path); print("  self:", "; ".join("%s %.0f" % kv for kv in sorted(selft.items(), key=lambda x: -x[1])[:14]))
            print("  incl:", "; ".join("%s %.0f" % kv for kv in sorted(incl.items(), key=lambda x: -x[1])[:30] if "(root)" not in kv[0] and "idle" not in kv[0] and "program" not in kv[0]))
        if "--reqs" in sys.argv: print(path, "requests (method, path, total ms, server-wait ms, up KB, down KB):", REQS)
        t = timing.get("send")
        if t: res["net" + path] = {"server_wait_ms": round(t[0]["responseStart"] - t[0]["requestStart"]), "download_ms": round(t[0]["responseEnd"] - t[0]["responseStart"]), "kb": int(t[1] or 0) // 1024}
    # tab switch: big response tab <-> another tab
    pg.fill("#url", TGT + "/xl"); pg.click("#send"); pg.wait_for_timeout(3000)
    pg.evaluate("document.querySelector('#newTab, [data-new-tab], .tab-new, #tabAdd') && document.querySelector('#newTab, [data-new-tab], .tab-new, #tabAdd').click()"); pg.wait_for_timeout(600)
    ids = pg.evaluate("__AEW.state.tabs.map(t=>t.id)")
    def sw(i):
        return pg.evaluate("""id=>new Promise(res=>{ const el=document.querySelector('[data-tab="'+id+'"]'); const t=performance.now(); el.click();
            requestAnimationFrame(()=>setTimeout(()=>res(performance.now()-t),0)) })""", ids[i])
    if cdp: cdp.send("Profiler.start")
    xs = [sw(len(ids) - 2) for _ in range(1)] + [sw(len(ids) - 1), sw(len(ids) - 2), sw(len(ids) - 1), sw(len(ids) - 2)]
    if cdp:
        p = cdp.send("Profiler.stop")["profile"]; nodes = {n["id"]: n for n in p["nodes"]}; parent = {}
        for n in p["nodes"]:
            for ch in n.get("children", []): parent[ch] = n["id"]
        incl = {}
        for sid, d in zip(p["samples"], p["timeDeltas"]):
            seen = set(); x = sid
            while x is not None:
                cf = nodes[x]["callFrame"]; k = "%s %s:%s" % (cf["functionName"] or "(anon)", cf["url"].split("/")[-1][:30], cf["lineNumber"])
                if k not in seen: incl[k] = incl.get(k, 0) + d / 1000; seen.add(k)
                x = parent.get(x)
        print("=== tab switch"); print("  incl:", "; ".join("%s %.0f" % kv for kv in sorted(incl.items(), key=lambda x: -x[1])[:30] if "(root)" not in kv[0] and "idle" not in kv[0] and "program" not in kv[0]))
    res["tab_switch_to_big_ms"] = [round(x) for x in xs[::2]]; res["tab_switch_away_ms"] = [round(x) for x in xs[1::2]]
    res["dom_nodes_with_big"] = pg.evaluate("document.getElementsByTagName('*').length")
    res["heap_mb"] = round(pg.evaluate("performance.memory.usedJSHeapSize/1048576"))
    res["errors"] = errs[:2]
    br.close()
proc.terminate(); shutil.rmtree(tmp, ignore_errors=True)
print(LABEL, json.dumps(res))
