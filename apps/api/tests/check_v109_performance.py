#!/usr/bin/env python3
"""V109 performance pass — regression checks (real app server; one Chromium check for Send latency).

1. static files: content-hashed helper URLs are cached for good, others revalidate with an ETag (304);
2. HTTP/1.1 keep-alive: many requests on one connection, an unread request body does not corrupt the next one;
3. GET /api/send/job/<id>?wait= answers the moment the job finishes;
4. a "uiOnly" workspace save stores the UI and leaves collections alone; a stale save is reported;
5. the fast JSON copies give exactly what copy.deepcopy / json round trips gave, and never mutate their input;
6. frontend wiring: runtime preload, self-hosted fonts, UI-only saves, held polls, sky/mascot animations;
7. (browser) Send shows a fast local response in well under the old 250 ms poll tick.
"""
import datetime, decimal, http.client, json, pathlib, re, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
checks = {}


def check(name, ok):
    checks[name] = bool(ok)


# ---------------------------------------------------------------- 5. pure functions (no server)
from app import _legacy as L  # noqa: E402

tricky = {"a": [1, 2.5, True, None, "x", {"b": (1, 2)}], 3: "int key", "d": datetime.datetime(2026, 1, 2, 3, 4, 5),
          "n": decimal.Decimal("1.50"), "nested": {"deep": [[{"k": "v"}]]}}
check("fast cache copy == json round trip (tuples, int keys, datetime, Decimal)",
      L._json_roundtrip_fast(tricky) == json.loads(json.dumps(tricky, ensure_ascii=False, default=str)))
plain = {"collections": [{"id": "c", "items": [{"id": "r", "req": {"auth": {"token": "t"}, "headers": [{"k": "a", "v": 1.5}]}}]}]}
import copy  # noqa: E402
cl = L._json_clone(plain)
check("fast deep copy == copy.deepcopy and shares nothing", cl == copy.deepcopy(plain)
      and cl["collections"][0]["items"][0]["req"] is not plain["collections"][0]["items"][0]["req"])
before = json.dumps(plain, sort_keys=True)
L._hydrate_workspace_payload(plain, "u1")
check("hydrate (copy_input default) leaves its input untouched", json.dumps(plain, sort_keys=True) == before)

# ---------------------------------------------------------------- frontend wiring (source)
rt = (ROOT / "frontend/src/runtime/workspaceRuntime.js").read_text(encoding="utf-8")
idx_src = (ROOT / "frontend/index.html").read_text(encoding="utf-8")
dist_idx = (ROOT / "frontend-dist/index.html").read_text(encoding="utf-8")
check("no render-blocking Google Fonts stylesheet", "fonts.googleapis.com" not in idx_src and "fonts.googleapis.com" not in dist_idx)
check("fonts are self-hosted (fonts.css imported by main.tsx)", "./styles/fonts.css" in (ROOT / "frontend/src/main.tsx").read_text(encoding="utf-8")
      and len(list((ROOT / "frontend/src/styles/fonts").glob("*.woff2"))) >= 20)
m = re.search(r'<link rel="modulepreload" crossorigin href="/assets/(workspaceRuntime-[^"]+\.js)">', dist_idx)
check("built index preloads the runtime chunk", bool(m) and (ROOT / "frontend-dist/assets" / m.group(1)).is_file())
check("runtime saves UI-only when the collections are unchanged", "uiOnly" in rt and "lastSavedWorkspaceCore" in rt)
check("recovery snapshot is serialised once and de-duplicated", "JSON.parse(workspacePayload(" not in rt and "lastRecoverySnapshot" in rt)
_i = rt.index("function sendJob(")
check("Send / sendJob use held polls (?wait=) with a slot limit", "?wait=" in rt and "__AEW_JOB_WAIT__" in rt[_i:_i + 3000])
check("Body editor hot path has no jQuery .children('.cl') scans", "function bodyRows(" in rt
      and "$(area).children('.cl').each(function(){ this.setAttribute('data-n'" not in rt)
orbit = (ROOT / "frontend/public/theme-orbit.js").read_text(encoding="utf-8")
step = orbit[orbit.index("function stepSky("):orbit.index("function startSkyMotion(")]
check("Orbit sky: star drift moves layers (no per-frame background-position)", "backgroundPosition" not in step and "% 1024" in step)
chibi = (ROOT / "frontend/public/theme-chibi.js").read_text(encoding="utf-8")
check("Chibi mascots: no continuous SMIL <animate> left", "%3Canimate" not in chibi and "%3Cset" in chibi)

# ---------------------------------------------------------------- server checks
class Target(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path.startswith("/slow"):
            time.sleep(0.6)
        body = b'{"ok":true}'
        self.send_response(200); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)


tgt = ThreadingHTTPServer(("127.0.0.1", 0), Target); tgt.daemon_threads = True
threading.Thread(target=tgt.serve_forever, daemon=True).start()
TARGET = "http://127.0.0.1:%d" % tgt.server_address[1]

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix="v109-") as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / "app", p / "app", ignore=shutil.ignore_patterns("__pycache__")); shutil.copytree(ROOT / "plugins", p / "plugins")
    for f in ["app.py", "postman-clone.html"]:
        shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / "frontend-dist", p / "frontend-dist")
    subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "smoke:temporary123"], cwd=p, capture_output=True, check=True, timeout=60)
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, "-u", "app.py", str(port), "--sqlite"], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = "http://127.0.0.1:%d" % port
    try:
        for _ in range(150):
            try:
                urllib.request.urlopen(base + "/api/ping", timeout=1); break
            except Exception:
                time.sleep(.1)
        c = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
        c.request("POST", "/api/login", body=json.dumps({"username": "smoke", "password": "temporary123"}), headers={"Content-Type": "application/json"})
        r = c.getresponse(); r.read(); cookie = r.getheader("Set-Cookie").split(";")[0]
        H = {"Cookie": cookie}
        # 2. keep-alive
        sock = c.sock
        for _ in range(20):
            c.request("GET", "/api/ping", headers=H); r = c.getresponse(); r.read()
        check("HTTP/1.1 keep-alive: 20 requests on one connection", r.version == 11 and c.sock is sock and r.status == 200)
        c2 = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
        c2.request("POST", "/api/workspace", body="{" + '"x":1,' * 3000 + '"y":2}', headers={"Content-Type": "application/json"})   # not signed in: body never read
        r = c2.getresponse(); r.read()
        c2.request("GET", "/api/ping"); r2 = c2.getresponse(); ping = json.loads(r2.read())
        check("an unread request body does not corrupt the next request on the connection", r.status == 401 and ping.get("ok") is True)
        # 1. static caching
        c.request("GET", "/", headers=H); r = c.getresponse(); html = r.read().decode("utf-8")
        hashed = re.findall(r'src="(/[a-z0-9-]+\.js\?v=[0-9a-f]{10})"', html)[0]
        c.request("GET", hashed, headers=H); r = c.getresponse(); r.read()
        check("content-hashed helper script is cached for good", "immutable" in (r.getheader("Cache-Control") or ""))
        c.request("GET", hashed.split("?")[0], headers=H); r = c.getresponse(); r.read(); etag = r.getheader("ETag")
        check("helper without hash revalidates (no-cache + ETag)", "no-cache" in (r.getheader("Cache-Control") or "") and bool(etag))
        c.request("GET", hashed.split("?")[0], headers=dict(H, **{"If-None-Match": etag})); r = c.getresponse(); body = r.read()
        check("unchanged file answers 304 with no body", r.status == 304 and body == b"")
        c.request("GET", "/v109-does-not-exist.js", headers=H); r = c.getresponse(); r.read()
        check("missing static file is still a 404", r.status == 404)
        c = http.client.HTTPConnection("127.0.0.1", port, timeout=10)   # a 404 (send_error) closes its connection
        # 3. held poll
        def start(url):
            c.request("POST", "/api/send/start", body=json.dumps({"method": "GET", "url": url, "headers": {}}),
                      headers=dict(H, **{"Content-Type": "application/json"}))
            return json.loads(c.getresponse().read())["jobId"]
        jid = start(TARGET + "/slow")
        t0 = time.perf_counter(); c.request("GET", "/api/send/job/%s?wait=1500" % jid, headers=H); j = json.loads(c.getresponse().read())
        held = (time.perf_counter() - t0) * 1000
        check("held poll returns when the job completes (not at the wait limit)", j.get("status") == "complete" and 450 < held < 1400)
        jid = start(TARGET + "/slow")
        c.request("GET", "/api/send/job/%s" % jid, headers=H); j0 = json.loads(c.getresponse().read())
        check("a poll without ?wait still answers at once", j0.get("status") in ("queued", "running"))
        time.sleep(0.8)
        # 4. UI-only save
        c.request("GET", "/api/workspace", headers=H); ws = json.loads(c.getresponse().read())["data"]
        ws["collections"] = [{"id": "c109", "name": "V109", "open": True, "items": [{"id": "r109", "name": "Ping", "folder": False,
                              "req": {"method": "GET", "url": "https://example.test/a", "headers": [], "params": []}}]}]
        seq = int(time.time() * 1e6)
        c.request("POST", "/api/workspace", body=json.dumps(dict(ws, seq=seq)), headers=dict(H, **{"Content-Type": "application/json"}))
        full = json.loads(c.getresponse().read())
        ui = dict(ws.get("ui") or {}, side="history", sidebarWidth=333)
        c.request("POST", "/api/workspace", body=json.dumps({"seq": seq + 1, "uiOnly": True, "ui": ui}), headers=dict(H, **{"Content-Type": "application/json"}))
        res = json.loads(c.getresponse().read())
        c.request("GET", "/api/workspace", headers=H); ws2 = json.loads(c.getresponse().read())["data"]
        check("UI-only save stores the UI", res.get("uiOnly") and ws2["ui"].get("sidebarWidth") == 333 and ws2["ui"].get("side") == "history")
        check("UI-only save leaves the collections exactly as the full save stored them",
              full.get("ok") and [x["id"] for x in ws2["collections"]] == ["c109"] and ws2["collections"][0]["items"][0]["req"]["url"] == "https://example.test/a")
        c.request("POST", "/api/workspace", body=json.dumps({"seq": seq - 5, "uiOnly": True, "ui": {}}), headers=dict(H, **{"Content-Type": "application/json"}))
        check("a stale save is reported as stale", json.loads(c.getresponse().read()).get("stale") is True)
        # 7. browser: Send latency
        try:
            from playwright.sync_api import sync_playwright
        except ImportError:
            sync_playwright = None
        if sync_playwright:
            with sync_playwright() as pw:
                br = pw.chromium.launch(args=["--no-sandbox"])
                pg = br.new_context().new_page(); pg.goto(base + "/api/ping")
                pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
                pg.goto(base + "/"); pg.wait_for_function('!!(window.__AEW && window.__AEW.state && document.querySelector("#url"))', timeout=30000)
                pg.wait_for_timeout(1000)
                times = []
                for i in range(5):
                    times.append(pg.evaluate("""async (url) => {
                      const t=__AEW.T(); t.req.method='GET'; t.req.url=url; t.res=null; __AEW.renderAll();
                      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
                      const stat=document.getElementById('resStat');
                      const done=new Promise(res=>{ const ob=new MutationObserver(()=>{ const p=stat.querySelector('.pill'); if(p&&/\\d{3}/.test(p.textContent)){ ob.disconnect(); res(); } }); ob.observe(stat,{childList:true,subtree:true,characterData:true}); });
                      const t0=performance.now(); document.getElementById('send').click(); await done; return performance.now()-t0; }""", TARGET + "/fast?i=%d" % i))
                    pg.wait_for_timeout(200)
                times.sort()
                print("  Send to a local API, ms:", [round(x) for x in times])
                check("Send shows a fast local response in < 200 ms (old floor: ~250 ms poll tick)", times[len(times) // 2] < 200)
                br.close()
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()

for k, v in checks.items():
    print(("PASS " if v else "FAIL ") + k)
bad = [k for k, v in checks.items() if not v]
print(("V109 performance: %d/%d PASS" % (len(checks), len(checks))) if not bad else ("Failed: " + ", ".join(bad)))
sys.exit(1 if bad else 0)
