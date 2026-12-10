#!/usr/bin/env python3
"""V110 admin feature flags — regression checks.

1. registry: unique keys, parents exist, known view kinds, valid API patterns; every API route the server knows is owned
   by a feature or explicitly core;
2. frontend wiring: the flags client loads first, the runtime / Engineering Center consult it at their choke points;
3. server (real app): non-admins cannot read or change flags; a switched-off feature's routes answer 403 (GET, POST,
   DELETE, /mock/, protocol connect by kind) while core routes keep working; locked / unknown keys are refused; admin
   bypass; the realtime watch answers the moment a flag changes; the state survives a restart;
4. browser (two signed-in users): the admin panel switches features and the other user's page follows live — rail
   sections, Send + Ctrl+Enter, an open special tab, an open right panel, the theme in use, the command palette, the
   Engineering Center — and everything comes back when switched on again.
"""
import ast, http.client, json, pathlib, re, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
checks = {}


def check(name, ok):
    checks[name] = bool(ok)


# ---------------------------------------------------------------- 1. registry
from app.services.feature_registry import CORE_API, GROUP_ORDER, REGISTRY  # noqa: E402
from app.services.feature_flags import FeatureFlagService, _compile, _match  # noqa: E402

keys = [f["key"] for f in REGISTRY]
check("registry: %d features, keys unique" % len(keys), len(keys) == len(set(keys)) and len(keys) >= 150)
check("registry: every feature's parent exists", all(k.rsplit(".", 1)[0] in keys for k in keys if "." in k))
KINDS = {"left", "right", "rt", "st", "view", "tool", "wss", "theme", "foot", "ct", "cfg", "script", "auth", "bmode",
         "rawlang", "khome", "tab", "eng", "engtab", "cmd", "key", "drag", "drop", "modal"}
bad_views = [(f["key"], v) for f in REGISTRY for v in f["views"] if v.split(":", 1)[0] not in KINDS]
check("registry: every view has a known kind", not bad_views)
bad_api = [(f["key"], a) for f in REGISTRY for a in f["api"]
           if not re.match(r"^(GET|POST|DELETE|PUT|PATCH|\*) /(api|mock)/", a)]
check("registry: every API pattern is 'METHOD /path'", not bad_api)
check("registry: groups are the top-level keys, in order", GROUP_ORDER == [k for k in keys if "." not in k])
check("registry: the admin panel and sign-out are locked", all(next(f for f in REGISTRY if f["key"] == k).get("locked")
                                                              for k in ("account.admin", "account.signOut")))

# every API route literal the server checks must belong to a feature or be core
sources = [ROOT / "app/_legacy.py"] + sorted((ROOT / "app/server/routes").glob("*.py")) + sorted((ROOT / "app/engineering").glob("*.py"))
routes = set()
for src in sources:
    text = src.read_text(encoding="utf-8")
    routes.update(re.findall(r'route\s*==\s*"(/api/[A-Za-z0-9_/.\-]*)"', text))
    routes.update(re.findall(r'route\s+in\s+\(([^)]*)\)', text) and
                  [r for grp in re.findall(r'route\s+in\s+\(([^)]*)\)', text) for r in re.findall(r'"(/api/[^"]*)"', grp)])
    routes.update(r for r in re.findall(r'route\.startswith\(\s*"(/api/[A-Za-z0-9_/.\-]*)"', text) if len(r) > 6)
routes.discard("/api/")
owned = [_compile(f["api"]) for f in REGISTRY if f["api"]] + [_compile(CORE_API)]
ADMIN_FLAGS = {"/api/admin/feature-flags", "/api/feature-flags", "/api/feature-flags/watch"}
unowned = sorted(r for r in routes if r not in ADMIN_FLAGS and not any(
    _match(c, m, r) or _match(c, m, r.rstrip("/") + "/x") for c in owned for m in ("GET", "POST", "DELETE")))
# /api/proto/* is gated by kind in FeatureFlagService.blocked (WebSocket / SSE)
unowned = [r for r in unowned if not r.startswith("/api/proto/")]
check("every API route is owned by a feature or core (%d routes)" % len(routes), not unowned)
if unowned:
    print("  unowned routes:", unowned)

svc = FeatureFlagService(lambda: None)
svc.loaded = True
svc.disabled = {"history", "eng.websocket"}
svc._recompute()
check("gate: a switched-off group blocks its children's routes", svc.blocked("GET", "/api/history/search", {"role": "user"}) is not None)
check("gate: core routes are never blocked", svc.blocked("GET", "/api/workspace", {"role": "user"}) is None
      and svc.blocked("POST", "/api/workspace/patch", None) is None)
check("gate: WebSocket off blocks a websocket connect, not an SSE connect",
      svc.blocked("POST", "/api/proto/connect", None, lambda: {"kind": "websocket"}) is not None
      and svc.blocked("POST", "/api/proto/connect", None, lambda: {"kind": "sse"}) is None
      and svc.blocked("POST", "/api/proto/send", None) is None)

# ---------------------------------------------------------------- 2. frontend wiring
idx = (ROOT / "frontend/index.html").read_text(encoding="utf-8")
dist = (ROOT / "frontend-dist/index.html").read_text(encoding="utf-8")
check("index.html loads feature-flags.js right after the desktop proxy (before the app)",
      '<script defer src="/desktop-api-proxy.js"></script><script defer src="/feature-flags.js"></script>' in idx
      and dist.index("feature-flags.js") < dist.index('type="module"'))
check("admin panel script ships with the build", (ROOT / "frontend-dist/feature-admin.js").is_file())
rt = (ROOT / "frontend/src/runtime/workspaceRuntime.js").read_text(encoding="utf-8")
check("runtime consults the flags at its choke points",
      all(x in rt for x in ("window.AEWFeatures.blockSend(t.req)", "if(!ffView('right:'+name)){", "renderFeatureOffPane('tab:'+t.kind)",
                            "window.AEWFeatures.modalOff(modalKey)", "if(!ffView('cmd:'+c.id)) return;", "function applyFeatureState(",
                            "lifecycle.listen(window,'aew:features'", 'id="menuFeatureAdmin"', "id:'open-admin-panel'")))
ec = (ROOT / "frontend/src/studio/EngineeringCenter.tsx").read_text(encoding="utf-8")
check("Engineering Center follows the flags (nav, overview, open state)",
      "useFeatureFlags()" in ec and "visibleTabs.map" in ec and "engCenterOn()" in ec and "data-eng-feature" in ec)

# ---------------------------------------------------------------- 3. server
tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix="v110-")
p = pathlib.Path(tmp.name)
shutil.copytree(ROOT / "app", p / "app", ignore=shutil.ignore_patterns("__pycache__"))
shutil.copytree(ROOT / "plugins", p / "plugins")
for f in ["app.py", "postman-clone.html"]:
    shutil.copy2(ROOT / f, p / f)
shutil.copytree(ROOT / "frontend-dist", p / "frontend-dist")
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "ffadmin:admin12345:admin"], cwd=p, capture_output=True, check=True, timeout=60)
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "ffuser:user12345"], cwd=p, capture_output=True, check=True, timeout=60)
with socket.socket() as s:
    s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]
BASE = "http://127.0.0.1:%d" % PORT


def start():
    pr = subprocess.Popen([sys.executable, "-u", "app.py", str(PORT), "--sqlite"], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(150):
        try:
            urllib.request.urlopen(BASE + "/api/ping", timeout=1); break
        except Exception:
            time.sleep(.1)
    return pr


def stop(pr):
    pr.terminate()
    try:
        pr.wait(timeout=5)
    except Exception:
        pr.kill()


def login(u, pw):
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=40)
    c.request("POST", "/api/login", body=json.dumps({"username": u, "password": pw}), headers={"Content-Type": "application/json"})
    r = c.getresponse(); r.read()
    return c, {"Cookie": r.getheader("Set-Cookie").split(";")[0]}


def call(conn, H, method, path, body=None, raw=None):
    h = dict(H)
    data = raw if raw is not None else (json.dumps(body) if body is not None else None)
    if data is not None:
        h["Content-Type"] = "application/json"
    conn.request(method, path, body=data, headers=h)
    r = conn.getresponse(); txt = r.read()
    try:
        return r.status, json.loads(txt or b"{}")
    except ValueError:
        return r.status, {}


proc = start()
try:
    A, HA = login("ffadmin", "admin12345")
    U, HU = login("ffuser", "user12345")
    st, d = call(U, HU, "GET", "/api/feature-flags")
    check("everyone reads the flags (all on at first)", st == 200 and d["off"] == [] and d.get("registryHash"))
    st, d = call(U, HU, "GET", "/api/feature-flags?registry=1")
    check("the registry is served to the page", st == 200 and len(d["registry"]["features"]) == len(REGISTRY))
    check("non-admins cannot read the admin view", call(U, HU, "GET", "/api/admin/feature-flags")[0] == 403)
    check("non-admins cannot change flags", call(U, HU, "POST", "/api/admin/feature-flags", {"set": {"history": False}})[0] == 403)
    st, d = call(A, HA, "GET", "/api/admin/feature-flags")
    v0 = d["version"]
    check("admins get registry + state", st == 200 and d["registry"]["groups"] == GROUP_ORDER)

    got = {}

    def watcher():
        c, H = login("ffuser", "user12345")
        t0 = time.perf_counter()
        st, d = call(c, H, "GET", "/api/feature-flags/watch?v=%s&wait=20000" % v0)
        got["ms"], got["d"] = (time.perf_counter() - t0) * 1000, d
    th = threading.Thread(target=watcher); th.start(); time.sleep(0.7)
    t_change = time.perf_counter()
    st, d = call(A, HA, "POST", "/api/admin/feature-flags", {"set": {"history": False, "tools.mocks": False}})
    th.join(10)
    check("admin switches features off", st == 200 and "history.export" in d["effectiveOff"] and "tools.mocks" in d["effectiveOff"])
    check("realtime: an open watch answers the moment a flag changes",
          "d" in got and "history" in got["d"]["off"] and 600 < got["ms"] < 1500)
    st, d = call(U, HU, "GET", "/api/history")
    check("a switched-off feature's GET route answers 403 featureDisabled", st == 403 and d.get("featureDisabled") == "history")
    check("…and its DELETE / POST routes too", call(U, HU, "DELETE", "/api/history")[0] == 403
          and call(U, HU, "POST", "/api/history/bulk-delete", {"ids": []})[0] == 403)
    check("core routes keep working (workspace, me, ping)", call(U, HU, "GET", "/api/workspace")[0] == 200
          and call(U, HU, "GET", "/api/me")[0] == 200 and call(U, HU, "GET", "/api/ping")[0] == 200)
    check("the mock server is switched off with its feature", call(U, HU, "GET", "/mock/anything")[0] == 403)
    check("other features are untouched", call(U, HU, "GET", "/api/variables")[0] == 200)
    st, d = call(A, HA, "POST", "/api/admin/feature-flags", {"set": {"account.admin": False}})
    check("locked features cannot be switched off", st == 400)
    st, d = call(A, HA, "POST", "/api/admin/feature-flags", {"set": {"account": False}})
    check("…not even through their group (Accounts off keeps the admin panel and sign-out)",
          st == 200 and "account.password" in d["effectiveOff"] and "account.admin" not in d["effectiveOff"]
          and "account.signOut" not in d["effectiveOff"])
    call(A, HA, "POST", "/api/admin/feature-flags", {"set": {"account": True}})
    check("unknown features are refused", call(A, HA, "POST", "/api/admin/feature-flags", {"set": {"nope.nothing": False}})[0] == 400)
    call(A, HA, "POST", "/api/admin/feature-flags", {"adminBypass": True})
    check("admin bypass: admins keep the feature, users stay blocked",
          call(A, HA, "GET", "/api/history")[0] == 200 and call(U, HU, "GET", "/api/history")[0] == 403)
    call(A, HA, "POST", "/api/admin/feature-flags", {"adminBypass": False, "set": {"eng.websocket": False}})
    st1, _ = call(U, HU, "POST", "/api/proto/connect", {"kind": "websocket", "url": "ws://127.0.0.1:1/x"})
    st2, d2 = call(U, HU, "POST", "/api/proto/connect", {"kind": "sse", "url": "http://127.0.0.1:1/x"})
    check("protocol connect is gated by its kind (WebSocket off, SSE on)", st1 == 403 and st2 != 403)
    stop(proc); proc = start()
    A, HA = login("ffadmin", "admin12345"); U, HU = login("ffuser", "user12345")
    st, d = call(U, HU, "GET", "/api/feature-flags")
    check("flags survive a restart", "history" in d["off"] and "eng.websocket" in d["off"])
    st, d = call(A, HA, "POST", "/api/admin/feature-flags", {"enableAll": True})
    check("enable all turns everything back on", st == 200 and d["off"] == [] and call(U, HU, "GET", "/api/history")[0] == 200)

    # ------------------------------------------------------------ 4. browser
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sync_playwright = None
    if sync_playwright:
        errors = []
        with sync_playwright() as pw:
            br = pw.chromium.launch(args=["--no-sandbox"])

            def page_for(u, pwd):
                ctx = br.new_context(viewport={"width": 1500, "height": 950})
                pg = ctx.new_page(); pg.goto(BASE + "/api/ping")
                pg.evaluate("([u,p])=>fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})})", [u, pwd])
                pg.goto(BASE + "/")
                pg.wait_for_function('!!(window.__AEW && window.__AEW.state && document.querySelector("#url") && window.AEWFeatures && window.AEWFeatures.registry)', timeout=30000)
                pg.on("pageerror", lambda e: errors.append(str(e)))
                return pg
            PA = page_for("ffadmin", "admin12345")
            PU = page_for("ffuser", "user12345")
            bad = PU.evaluate("""()=>{const out=[];for(const f of AEWFeatures.registry.features)
                 for(const s of f.ui){try{document.querySelector(s)}catch(e){out.push(f.key+' '+s)}}return out}""")
            check("browser: every registry selector is valid CSS", not bad)
            check("browser: non-admins have no admin entry", not PU.evaluate("""()=>{document.getElementById('acctBtn').click();
                 const has=!!document.getElementById('menuFeatureAdmin'); document.getElementById('acctBtn').click(); return has;}"""))
            PA.click("#acctBtn"); PA.wait_for_selector("#menuFeatureAdmin", timeout=5000); PA.click("#menuFeatureAdmin")
            PA.wait_for_selector('#aewAdmin [data-aa-toggle="history"]', timeout=10000)
            check("browser: the admin panel opens from the account menu with every group",
                  PA.locator("#aewAdmin .aa-group").count() == len(GROUP_ORDER))

            def hidden(pg, sel):
                return pg.evaluate("(s)=>{const el=document.querySelector(s); return !el||getComputedStyle(el).display==='none'}", sel)

            def toggle(key):
                PA.click('#aewAdmin [data-aa-toggle="%s"]' % key)

            # rail section, live
            PU.evaluate("""()=>{window.__hid=null;const el=document.querySelector('.left-rail [data-left-panel="history"]');
               (function l(){ if(getComputedStyle(el).display==='none'){window.__hid=performance.now();return;} requestAnimationFrame(l);})();}""")
            t0 = time.perf_counter(); toggle("history")
            PU.wait_for_function("window.__hid!==null", timeout=5000)
            check("browser realtime: History disappears from the other user's page (%d ms)" % ((time.perf_counter() - t0) * 1000),
                  (time.perf_counter() - t0) < 2.0)
            toggle("history"); PU.wait_for_function("""getComputedStyle(document.querySelector('.left-rail [data-left-panel="history"]')).display!=='none'""", timeout=5000)
            check("browser realtime: …and comes back when switched on", True)
            # Send + Ctrl+Enter
            toggle("request.send"); PU.wait_for_function("getComputedStyle(document.getElementById('send')).display==='none'", timeout=5000)
            n0 = PU.evaluate("performance.getEntriesByType('resource').filter(e=>/\\/api\\/send/.test(e.name)).length")
            PU.click("#url"); PU.keyboard.press("Control+Enter"); PU.wait_for_timeout(500)
            n1 = PU.evaluate("performance.getEntriesByType('resource').filter(e=>/\\/api\\/send/.test(e.name)).length")
            check("browser: Send off hides the button and Ctrl+Enter sends nothing", n0 == n1
                  and "turned off" in PU.evaluate("document.getElementById('toast').textContent"))
            toggle("request.send"); PU.wait_for_function("getComputedStyle(document.getElementById('send')).display!=='none'", timeout=5000)
            # an open special tab: the collection runner
            PU.evaluate("()=>{ const t=__AEW.newSpecialTab('runner',{collectionId:(__AEW.state.collections[0]||{}).id}); __AEW.state.tabs.push(t); __AEW.state.active=t.id; __AEW.renderAll(); }")
            PU.wait_for_timeout(300)
            toggle("runner"); PU.wait_for_selector("#specialPane .ff-off-pane", timeout=5000)
            check("browser: an open runner tab turns into a 'turned off' placeholder", True)
            toggle("runner"); PU.wait_for_function("!document.querySelector('#specialPane .ff-off-pane')", timeout=5000)
            check("browser: …and the runner is back when switched on", True)
            # an open right panel
            PU.click('.right-rail [data-right-panel="ai"]'); PU.wait_for_function("document.getElementById('rightSidebar').classList.contains('open')", timeout=5000)
            toggle("ai"); PU.wait_for_function("!document.getElementById('rightSidebar').classList.contains('open')", timeout=5000)
            check("browser: the AI panel closes when AI is switched off", hidden(PU, '.right-rail [data-right-panel="ai"]'))
            toggle("ai")
            # the theme in use
            PU.evaluate("document.getElementById('themeBtn').click()"); PU.click('[data-theme-pick="nord"]'); PU.wait_for_timeout(300)
            PA.fill("#aewAdmin .aa-search", "nord"); PA.wait_for_timeout(250); toggle("ui.themes.nord")
            PU.wait_for_function("document.documentElement.dataset.theme!=='nord'", timeout=5000)
            check("browser: a switched-off theme in use falls back to another theme", True)
            PA.fill("#aewAdmin .aa-search", ""); PA.wait_for_timeout(250)
            # command palette without Flows
            toggle("flows"); PU.wait_for_function("document.documentElement.getAttribute('data-ff-off').split(' ').includes('flows')", timeout=5000)
            PU.evaluate("()=>{ const t=__AEW.state.tabs.find(x=>!x.kind); if(t){ __AEW.state.active=t.id; __AEW.renderAll(); } }")
            PU.keyboard.press("Escape"); PU.click("#url"); PU.keyboard.press("Control+k"); PU.wait_for_selector(".cmdk-item", timeout=5000)
            titles = PU.evaluate("[...document.querySelectorAll('.cmdk-item .cmdk-item-title')].map(x=>x.textContent)")
            check("browser: switched-off commands leave the command palette", "Open Workflows" not in titles and "Send Request" in titles)
            PU.wait_for_function("document.activeElement&&document.activeElement.id==='cmdkInput'", timeout=5000)
            PU.keyboard.press("Escape")
            PU.wait_for_function("!document.getElementById('overlay').classList.contains('show')", timeout=5000)
            # the Engineering Center
            PU.click("#engineeringCenterButton"); PU.wait_for_selector(".engineering-overlay", timeout=8000)
            toggle("eng.graphql")
            PU.wait_for_function("""!document.querySelector('.engineering-overlay [data-eng-feature="graphql"]')||getComputedStyle(document.querySelector('.engineering-overlay [data-eng-feature="graphql"]')).display==='none'""", timeout=5000)
            toggle("eng"); PU.wait_for_function("!document.querySelector('.engineering-overlay')", timeout=5000)
            check("browser: Engineering Center features leave, then the whole center closes", True)
            # an open context menu: Delete disappears while the menu is open, the rest stays
            PU.click('.left-rail [data-left-panel="collections"]') if not PU.evaluate("__AEW.state.side==='collections'") else None
            PU.wait_for_timeout(300)
            PU.locator("#sideBody [data-col]:not([data-open]):not([data-folder])").first.click(button="right")
            PU.wait_for_selector('[data-node-action="delete-col"]', timeout=5000)
            toggle("collections.delete")
            PU.wait_for_function("""getComputedStyle(document.querySelector('[data-node-action="delete-col"]')).display==='none'""", timeout=5000)
            check("browser: an open context menu loses 'Delete collection' live, keeps 'Add request'",
                  not hidden(PU, '[data-node-action="new-request"]'))
            PU.keyboard.press("Escape"); PU.mouse.click(700, 500)
            # a section shortcut (Alt+Shift+3 = Headers) is blocked while Headers is off
            PU.evaluate("()=>{ const t=__AEW.state.tabs.find(x=>!x.kind); if(t){ __AEW.state.active=t.id; t.rt='params'; __AEW.renderAll(); } }")
            toggle("request.headers"); PU.wait_for_function("""getComputedStyle(document.querySelector('#reqTabs .subtab[data-rt="headers"]')).display==='none'""", timeout=5000)
            PU.click("#url"); PU.keyboard.press("Alt+Shift+3"); PU.wait_for_timeout(300)
            check("browser: the keyboard shortcut of a switched-off section does nothing", PU.evaluate("__AEW.T().rt") == "params")
            # all back on
            PA.click("#aewAdmin [data-aa-allon]"); PA.click("#aewAdmin [data-aa-allon]")
            PU.wait_for_function("AEWFeatures.state.off.length===0", timeout=5000)
            check("browser: 'Turn everything back on' reaches the other page", hidden(PU, "#aew-nothing") and not hidden(PU, "#engineeringCenterButton"))
            check("browser: no uncaught page errors", not errors)
            if errors:
                print("  page errors:", errors[:3])
            br.close()
finally:
    stop(proc)
    tmp.cleanup()

for k, v in checks.items():
    print(("PASS " if v else "FAIL ") + k)
bad = [k for k, v in checks.items() if not v]
print(("V110 feature flags: %d/%d PASS" % (len(checks), len(checks))) if not bad else ("Failed: " + ", ".join(bad)))
sys.exit(1 if bad else 0)
