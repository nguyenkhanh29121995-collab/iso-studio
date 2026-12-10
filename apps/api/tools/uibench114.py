"""V114 browser benchmark with a big workspace (needs Playwright).
Usage: python3 tools/uibench114.py <app folder> [label] [--allopen] [--cols=300] [--profile]"""
import json, pathlib, shutil, socket, subprocess, sys, tempfile, time, http.client, statistics
SRC = pathlib.Path(sys.argv[1]); LABEL = sys.argv[2] if len(sys.argv) > 2 else ""
N_COLS = int(next((a.split("=")[1] for a in sys.argv if a.startswith("--cols=")), "300"))
tmp = pathlib.Path(tempfile.mkdtemp(prefix="ui114-"))
for d in ("app", "plugins", "frontend-dist"):
    shutil.copytree(SRC / d, tmp / d, ignore=shutil.ignore_patterns("__pycache__"))
for f in ("app.py", "postman-clone.html"):
    shutil.copy2(SRC / f, tmp / f)
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "b:bench12345:admin"], cwd=tmp, capture_output=True, check=True)
with socket.socket() as s:
    s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]
proc = subprocess.Popen([sys.executable, "app.py", str(PORT), "--sqlite"], cwd=tmp, stdout=open(tmp / "log", "w"), stderr=subprocess.STDOUT)
B = "http://127.0.0.1:%d" % PORT
for _ in range(100):
    try:
        c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=2); c.request("GET", "/api/ping"); c.getresponse().read(); break
    except Exception:
        time.sleep(.1)
c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=120)
c.request("POST", "/api/login", json.dumps({"username": "b", "password": "bench12345"}), {"Content-Type": "application/json"})
r = c.getresponse(); r.read(); ck = r.getheader("Set-Cookie").split(";")[0]
def req(i, j):
    return {"id": "r%d_%d" % (i, j), "name": "Request %d.%d" % (i, j), "req": {"name": "Request %d.%d" % (i, j), "method": "POST",
            "url": "https://api.example.test/v1/items/%d/%d?x=1" % (i, j), "headers": [{"k": "Content-Type", "v": "application/json", "on": True}],
            "body": json.dumps({"id": j, "name": "x" * 200}), "bodyMode": "raw"}}
cols = [{"id": "c%d" % i, "name": "Collection %d" % i, "open": i < 3, "items": [{"id": "f%d" % i, "name": "Folder", "folder": True, "items": [req(i, j) for j in range(10)]}] + [req(i, 100 + j) for j in range(10)]} for i in range(N_COLS)]
c.request("POST", "/api/workspace", json.dumps({"seq": int(time.time() * 1e6), "page": "seed", "baseRev": 0, "collections": cols, "envs": {"Dev": []}, "env": "Dev", "ui": {} if "--allopen" in sys.argv else {"collectionOpen": {"c%d" % i: i < 3 for i in range(N_COLS)}}}), {"Content-Type": "application/json", "Cookie": ck})
c.getresponse().read()
from playwright.sync_api import sync_playwright
res = {}
with sync_playwright() as pw:
    br = pw.chromium.launch(args=["--no-sandbox"])
    ctx = br.new_context(viewport={"width": 1440, "height": 900})
    ctx.add_cookies([{"name": ck.split("=")[0], "value": ck.split("=", 1)[1], "url": B}])
    pg = ctx.new_page()
    PROFILE = "--profile" in sys.argv
    cdp = ctx.new_cdp_session(pg) if PROFILE else None
    if cdp: cdp.send("Profiler.enable"); cdp.send("Profiler.setSamplingInterval", {"interval": 200})
    def prof(label, fn):
        if not cdp: return fn()
        cdp.send("Profiler.start"); out = fn(); p = cdp.send("Profiler.stop")["profile"]
        nodes = {n["id"]: n for n in p["nodes"]}; self_t = {}
        dt = p.get("timeDeltas") or []
        for sid, d in zip(p.get("samples") or [], dt):
            cf = nodes[sid]["callFrame"]; k = "%s %s:%s" % (cf["functionName"] or "(anon)", cf["url"].split("/")[-1], cf["lineNumber"])
            self_t[k] = self_t.get(k, 0) + d / 1000
        # inclusive time by function
        parent = {}
        for n in p["nodes"]:
            for ch in n.get("children", []): parent[ch] = n["id"]
        incl = {}
        for sid, d in zip(p.get("samples") or [], dt):
            seen = set(); x = sid
            while x is not None:
                cf = nodes[x]["callFrame"]; k = "%s %s:%s" % (cf["functionName"] or "(anon)", cf["url"].split("/")[-1], cf["lineNumber"])
                if k not in seen: incl[k] = incl.get(k, 0) + d / 1000; seen.add(k)
                x = parent.get(x)
        print("=== %s" % label)
        print("  self:", "; ".join("%s %.0f" % (k, v) for k, v in sorted(self_t.items(), key=lambda x: -x[1])[:10]))
        print("  incl:", "; ".join("%s %.0f" % (k, v) for k, v in sorted(incl.items(), key=lambda x: -x[1])[:25] if "(root)" not in k and "(program)" not in k))
        return out
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); cons=[]; pg.on("console", lambda m: cons.append(m.text[:200]) if m.type in ("error","warning") else None)
    t = time.time(); pg.goto(B + "/"); pg.wait_for_function("!!(window.__AEW && document.querySelectorAll('#sideBody [data-open]').length)", timeout=60000)
    res["ready_ms"] = (time.time() - t) * 1000
    pg.wait_for_timeout(2500)
    res["dom_nodes"] = pg.evaluate("document.getElementsByTagName('*').length")
    res["side_nodes"] = pg.evaluate("document.querySelectorAll('#sideBody .node').length")
    res["payload_ms"] = pg.evaluate("(()=>{const t=performance.now(); for(let i=0;i<5;i++) __AEW.payload(); return (performance.now()-t)/5})()")
    # typing in the collection search: time from key to the next painted frame
    def typing():
        out = []
        for ch in "Request 12":
            out.append(pg.evaluate("""ch=>new Promise(res=>{const i=document.querySelector('#collectionSearch'); i.focus();
                const t=performance.now(); document.execCommand('insertText',false,ch);
                requestAnimationFrame(()=>setTimeout(()=>res(performance.now()-t),0))})""", ch))
        pg.evaluate("""()=>{const i=document.querySelector('#collectionSearch'); i.focus(); i.select(); document.execCommand('delete')}""")
        pg.wait_for_timeout(800)
        return out
    ty = prof("search typing", typing)
    res["search_key_ms_median"] = statistics.median(ty); res["search_key_ms_max"] = max(ty)
    # toggle a closed collection open / closed
    def toggle():
        return pg.evaluate("""()=>new Promise(res=>{const n=document.querySelector('#sideBody [data-col="c150"].node .caret')||document.querySelector('#sideBody [data-col="c150"]');
            const t=performance.now(); n.click(); requestAnimationFrame(()=>setTimeout(()=>res(performance.now()-t),0))})""")
    tg = prof("toggle", lambda: [toggle() for _ in range(4)])
    res["toggle_ms_median"] = statistics.median(tg)
    # open a request (click in the tree) → editor shown
    def open_req(rid):
        return pg.evaluate("""rid=>new Promise(res=>{const n=document.querySelector('#sideBody [data-open="'+rid+'"]'); const t=performance.now(); n.click();
            requestAnimationFrame(()=>setTimeout(()=>res(performance.now()-t),0))})""", rid)
    pg.wait_for_timeout(600)       # collection-tab.js treats a click within 450 ms of a chevron click at the same spot as a 2nd chevron click
    op = prof("open request", lambda: [open_req("r%d_%d" % (i % 3, 100 + i)) for i in range(6)])
    res["open_request_ms_median"] = statistics.median(op)
    # edit the URL: one keystroke → frame
    pg.click("#url"); pg.wait_for_timeout(300)
    def key():
        return pg.evaluate("""()=>new Promise(res=>{const t=performance.now(); document.execCommand('insertText',false,'z');
            requestAnimationFrame(()=>setTimeout(()=>res(performance.now()-t),0))})""")
    ks = prof("url key", lambda: [key() for _ in range(15)])
    res["url_key_ms_median"] = statistics.median(ks); res["url_key_ms_max"] = max(ks)
    saves = []
    pg.on("request", lambda r: saves.append((len(r.post_data or ""), r.url.split("/api/")[-1][:20] + " " + (r.post_data or "")[:12])) if "/api/workspace" in r.url and r.method == "POST" else None)
    # long tasks during an autosave cycle after one edit
    pg.evaluate("""()=>{window.__lt=[]; new PerformanceObserver(l=>l.getEntries().forEach(e=>__lt.push(e.duration))).observe({type:'longtask',buffered:false})}""")
    pg.evaluate("document.execCommand('insertText',false,'q')"); pg.wait_for_timeout(3000)
    lt = pg.evaluate("__lt")
    res["longtasks_after_edit"] = len(lt); res["longtask_total_ms"] = sum(lt); res["longtask_max_ms"] = max(lt) if lt else 0
    pg.keyboard.press("Control+s"); pg.wait_for_timeout(3500)
    res["saves_after_edit"] = [(n // 1024, k) for n, k in saves]
    res["server_has_edit"] = pg.evaluate("""()=>fetch('/api/workspace').then(r=>r.json()).then(d=>JSON.stringify(d.data.collections).includes('zzzz'))""")
    res["heap_mb"] = pg.evaluate("performance.memory? performance.memory.usedJSHeapSize/1048576 : 0")
    res["errors"] = len(errs)
    br.close()
proc.terminate(); proc.wait(5); shutil.rmtree(tmp, ignore_errors=True)
print(LABEL, json.dumps({k: (round(v, 1) if isinstance(v, float) else v) for k, v in res.items()}))
