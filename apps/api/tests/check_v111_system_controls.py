#!/usr/bin/env python3
"""V111 Admin panel › System + Isometric theme — regression checks.

server (real app): only admins change system settings, bad values are refused; maintenance (503 for users, admins
work, sign-in refused, grace for unsaved work, schedule windows, mocks); read-only mode (423 for changes, UI-only saves
and sending still work, a workspace patch keeps only its UI part); sign-ins paused; sign out all users (also wakes a
held watch with 401); idle sign-out (automatic polls do not count as activity); network rules (private networks,
allowed hosts); rate limit; response-size and timeout caps; access-log and performance-log switches; persistence.
browser (admin + user): announcement banner (dismiss, new text shows again), maintenance screen live + admin banner +
automatic return, a scheduled start shown on time, forced theme (menu hidden, own theme kept and restored), read-only
banner + save refusal kept for later, sign out all users → sign-in page, the System tab, the Isometric theme.
"""
import datetime, http.client, json, pathlib, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
checks = {}


def check(name, ok):
    checks[name] = bool(ok)


# ---------------------------------------------------------------- pure functions
from app.services import system_settings as SYS  # noqa: E402

check("host rules: exact and *.wildcard", SYS.host_allowed("api.example.com", ["api.example.com"])
      and SYS.host_allowed("a.b.example.com", ["*.example.com"]) and not SYS.host_allowed("example.org", ["*.example.com"]))
check("private addresses: loopback / 10.x / metadata are private, a public IP is not",
      SYS.private_address("127.0.0.1", 80) and SYS.private_address("10.1.2.3", 80) and SYS.private_address("169.254.169.254", 80)
      and not SYS.private_address("93.184.216.34", 80))
now = time.time()
st = SYS.maintenance_state({"enabled": True, "startAt": datetime.datetime.fromtimestamp(now + 600, datetime.timezone.utc).isoformat(), "endAt": ""}, now)
check("a future window is upcoming, not active", st["upcoming"] and not st["active"])
st = SYS.maintenance_state({"enabled": True, "startAt": "", "endAt": datetime.datetime.fromtimestamp(now - 5, datetime.timezone.utc).isoformat()}, now)
check("a window that has ended is not active", not st["active"] and st["ended"])


# ---------------------------------------------------------------- a target API
class Target(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path.startswith("/slow"):
            time.sleep(2.5)
        body = b"x" * (300 * 1024) if self.path.startswith("/big") else b'{"ok":true}'
        self.send_response(200); self.send_header("Content-Length", str(len(body))); self.end_headers()
        try:
            self.wfile.write(body)
        except OSError:
            pass


tgt = ThreadingHTTPServer(("127.0.0.1", 0), Target); tgt.daemon_threads = True
tgt.handle_error = lambda *a: None          # the caps checks cut connections on purpose
threading.Thread(target=tgt.serve_forever, daemon=True).start()
TARGET = "http://127.0.0.1:%d" % tgt.server_address[1]

# ---------------------------------------------------------------- server
tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix="v111-")
p = pathlib.Path(tmp.name)
shutil.copytree(ROOT / "app", p / "app", ignore=shutil.ignore_patterns("__pycache__"))
shutil.copytree(ROOT / "plugins", p / "plugins")
for f in ["app.py", "postman-clone.html"]:
    shutil.copy2(ROOT / f, p / f)
shutil.copytree(ROOT / "frontend-dist", p / "frontend-dist")
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "sysadmin:admin12345:admin"], cwd=p, capture_output=True, check=True, timeout=60)
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "sysuser:user12345"], cwd=p, capture_output=True, check=True, timeout=60)
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "sysrun:user12345"], cwd=p, capture_output=True, check=True, timeout=60)
with socket.socket() as s:
    s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]
BASE = "http://127.0.0.1:%d" % PORT
LOG = p / "server.log"


def start():
    pr = subprocess.Popen([sys.executable, "-u", "app.py", str(PORT), "--sqlite"], cwd=p, stdout=open(LOG, "a"), stderr=subprocess.STDOUT)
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
    r = c.getresponse(); d = json.loads(r.read() or b"{}"); ck = r.getheader("Set-Cookie")
    return c, ({"Cookie": ck.split(";")[0]} if ck else {}), r.status, d


def call(conn, H, method, path, body=None):
    h = dict(H)
    if body is not None:
        h["Content-Type"] = "application/json"
    conn.request(method, path, body=json.dumps(body) if body is not None else None, headers=h)
    r = conn.getresponse(); txt = r.read()
    try:
        return r.status, json.loads(txt or b"{}")
    except ValueError:
        return r.status, {}


def iso(seconds):
    return datetime.datetime.fromtimestamp(time.time() + seconds, datetime.timezone.utc).isoformat()


proc = start()
try:
    A, HA, _, _ = login("sysadmin", "admin12345")
    U, HU, _, _ = login("sysuser", "user12345")
    sysset = lambda patch: call(A, HA, "POST", "/api/admin/system", {"set": patch})

    def setok(patch):                       # a setting the test relies on must really be applied
        st, d = sysset(patch)
        if st != 200:
            raise SystemExit("setting %r was refused: %s %s" % (patch, st, d))
        return st, d
    check("users cannot change system settings", call(U, HU, "POST", "/api/admin/system", {"set": {"readOnly": True}})[0] == 403)
    st, d = call(A, HA, "GET", "/api/admin/feature-flags")
    check("admins read system settings + sessions", st == 200 and "systemSettings" in d and d["sessions"]["users"] >= 1)
    check("bad values are refused (level, window order, unknown key, unknown theme)",
          sysset({"announcement": {"level": "loud"}})[0] == 400 and sysset({"maintenance": {"startAt": iso(600), "endAt": iso(60)}})[0] == 400
          and sysset({"nope": 1})[0] == 400 and sysset({"forceTheme": "nope"})[0] == 400)

    # maintenance
    st, d = setok({"maintenance": {"enabled": True, "message": "DB upgrade", "startAt": "", "endAt": iso(3600)}})
    check("maintenance switches on", st == 200 and d["system"]["maintenance"]["active"])
    st, d = call(U, HU, "GET", "/api/history")
    check("maintenance: users get 503 with the message", st == 503 and d.get("maintenance") and d.get("error") == "DB upgrade")
    check("maintenance: the page can still read its state", call(U, HU, "GET", "/api/feature-flags")[1]["system"]["maintenance"]["blocksMe"])
    check("maintenance: administrators keep working", call(A, HA, "GET", "/api/history")[0] == 200)
    check("maintenance: open pages may still flush unsaved work (grace)", call(U, HU, "POST", "/api/workspace/patch", {"ui": {"x": 1}})[0] == 200)
    check("maintenance: the mock server is down too", call(U, HU, "GET", "/mock/anything")[0] == 503)
    _, _, st, d = login("sysuser", "user12345")
    check("maintenance: users cannot sign in (message shown)", st == 503 and d.get("error") == "DB upgrade")
    check("maintenance: admins can sign in", login("sysadmin", "admin12345")[2] == 200)
    setok({"maintenance": {"enabled": True, "startAt": iso(1800), "endAt": ""}})
    check("scheduled maintenance does not block before it starts", call(U, HU, "GET", "/api/history")[0] == 200)
    setok({"maintenance": {"enabled": False, "startAt": ""}})

    # read-only
    setok({"readOnly": True})
    seq = int(time.time() * 1e6)
    check("read-only: a full workspace save is refused (423)",
          call(U, HU, "POST", "/api/workspace", {"seq": seq, "collections": [], "envs": {}, "env": "", "ui": {}})[0] == 423)
    check("read-only: UI-only saves still work", call(U, HU, "POST", "/api/workspace", {"seq": seq + 9, "uiOnly": True, "ui": {"side": "history"}})[0] == 200)
    check("read-only: changing data is refused, sending works",
          call(U, HU, "POST", "/api/mocks", {"method": "GET", "path": "x", "status": 200, "body": "{}"})[0] == 423
          and call(U, HU, "POST", "/api/send", {"method": "GET", "url": TARGET + "/a", "headers": {}})[1].get("status") == 200)
    check("read-only: administrators are not affected", call(A, HA, "POST", "/api/mocks", {"method": "GET", "path": "y", "status": 200, "body": "{}"})[0] == 200)
    setok({"readOnly": False})

    # sign-ins, sign out all, idle
    setok({"signIns": False})
    check("sign-ins paused: users refused, admins allowed", login("sysuser", "user12345")[2] == 403 and login("sysadmin", "admin12345")[2] == 200)
    setok({"signIns": True})
    W, HW, _, _ = login("sysuser", "user12345")
    v = call(W, HW, "GET", "/api/feature-flags")[1]["version"]
    held = {}

    def watcher():
        c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=40)
        t0 = time.perf_counter(); st, d = call(c, HW, "GET", "/api/feature-flags/watch?v=%s&wait=20000" % v)
        held["st"], held["ms"] = st, (time.perf_counter() - t0) * 1000
    th = threading.Thread(target=watcher); th.start(); time.sleep(0.6)
    st, d = call(A, HA, "POST", "/api/admin/system", {"action": "signOutUsers"})
    th.join(10)
    check("sign out all users: users signed out, admins stay", st == 200 and d.get("signedOut", 0) >= 2
          and call(U, HU, "GET", "/api/me")[0] == 401 and call(A, HA, "GET", "/api/me")[0] == 200)
    check("sign out all users: an open page's watch answers 401 at once", held.get("st") == 401 and held.get("ms", 9e9) < 2000)
    U, HU, _, _ = login("sysuser", "user12345")
    A2, HA2, _, _ = login("sysadmin", "admin12345")                # a second admin session that stays idle
    setok({"idleMinutes": 0.05})                                   # 3 s
    for _ in range(4):
        call(U, HU, "GET", "/api/feature-flags")                   # the user: automatic polls only
        call(A, HA, "GET", "/api/history"); time.sleep(1)          # the admin doing the test: real activity
    check("idle sign-out: automatic polls do not keep a session alive", call(U, HU, "GET", "/api/me")[0] == 401)
    check("idle sign-out: applies to administrators too", call(A2, HA2, "GET", "/api/me")[0] == 401)
    U, HU, _, _ = login("sysuser", "user12345")
    for _ in range(4):
        call(U, HU, "GET", "/api/history"); call(A, HA, "GET", "/api/history"); time.sleep(1)
    check("idle sign-out: activity keeps the session", call(U, HU, "GET", "/api/history")[0] == 200)
    setok({"idleMinutes": 0})

    # network, limits
    setok({"network": {"blockPrivate": True}})
    st, d = call(U, HU, "POST", "/api/send", {"method": "GET", "url": TARGET + "/a", "headers": {}})
    check("network: private addresses blocked for users", "private" in str(d.get("error")))
    check("network: administrators are not limited", call(A, HA, "POST", "/api/send", {"method": "GET", "url": TARGET + "/a", "headers": {}})[1].get("status") == 200)
    setok({"network": {"blockPrivate": False, "allowHosts": "api.example.com\n*.example.org"}})
    st, d = call(U, HU, "POST", "/api/send", {"method": "GET", "url": TARGET + "/a", "headers": {}})
    check("network: only allowed hosts", "allowed hosts" in str(d.get("error")))
    setok({"network": {"allowHosts": []}, "rateLimitPerMinute": 3})
    codes = [call(U, HU, "POST", "/api/send", {"method": "GET", "url": TARGET + "/a", "headers": {}})[0] for _ in range(5)]
    check("rate limit: the 4th request in a minute gets 429", codes == [200, 200, 200, 429, 429])
    # runs are paced by the limit rather than failed: they wait for a slot, follow a lifted limit at once, and stop on Stop
    R, HR, _, _ = login("sysrun", "user12345")
    setok({"rateLimitPerMinute": 2})
    four = [{"name": "R%d" % k, "method": "GET", "url": TARGET + "/a", "headers": {}, "body": None} for k in range(4)]
    run1 = call(R, HR, "POST", "/api/run", {"name": "paced", "iterations": 1, "delayMs": 0, "env": {}, "data": None, "requests": four})[1]["runId"]
    time.sleep(2.5)
    d = call(R, HR, "GET", "/api/run/" + run1)[1]
    paced = d.get("status") == "running" and len(d.get("items") or []) == 2
    setok({"rateLimitPerMinute": 0})
    for _ in range(40):
        d = call(R, HR, "GET", "/api/run/" + run1)[1]
        if d.get("status") != "running":
            break
        time.sleep(0.15)
    check("rate limit: a run waits for a slot instead of failing, and goes on as soon as the limit is lifted",
          paced and d.get("status") == "done" and [it.get("status") for it in d.get("items") or []] == [200] * 4)
    setok({"rateLimitPerMinute": 1})                               # this user already used 2 slots this minute
    run2 = call(R, HR, "POST", "/api/run", {"name": "held", "iterations": 1, "delayMs": 0, "env": {}, "data": None, "requests": four[:3]})[1]["runId"]
    time.sleep(1.5)
    held_items = len(call(R, HR, "GET", "/api/run/" + run2)[1].get("items") or [])
    t0 = time.perf_counter(); call(R, HR, "POST", "/api/run-stop/" + run2, {})
    for _ in range(40):
        d = call(R, HR, "GET", "/api/run/" + run2)[1]
        if d.get("status") != "running":
            break
        time.sleep(0.15)
    check("rate limit: Stop ends a waiting run at once, nothing sent or counted",
          held_items == 0 and d.get("status") != "running" and (time.perf_counter() - t0) < 3 and not (d.get("items") or []))
    setok({"rateLimitPerMinute": 0, "maxTimeoutSeconds": 1, "maxResponseMB": 0.1})
    st, d = call(U, HU, "POST", "/api/send", {"method": "GET", "url": TARGET + "/slow", "headers": {}, "settings": {"timeoutSeconds": 30}})
    check("timeout cap applies to users", "timed out" in str(d.get("error")).lower())
    st, d = call(U, HU, "POST", "/api/send", {"method": "GET", "url": TARGET + "/big", "headers": {}})
    check("response size cap applies to users", d.get("truncated") and len(d.get("body") or "") < 120 * 1024)
    setok({"maxTimeoutSeconds": 0, "maxResponseMB": 0})

    # logging switches
    before = len(call(A, HA, "GET", "/api/admin/access-log")[1].get("items") or [])
    setok({"accessLog": False})
    for _ in range(3):
        call(U, HU, "GET", "/api/ping")
    after = len(call(A, HA, "GET", "/api/admin/access-log")[1].get("items") or [])
    setok({"accessLog": True})
    check("access log switch stops recording", after <= before + 1)
    setok({"perfLog": True}); call(U, HU, "GET", "/api/history"); time.sleep(0.3)
    check("performance log switch turns the server's [PERF] lines on", "[PERF]" in LOG.read_text(errors="replace"))
    setok({"perfLog": False})

    # persistence
    setok({"announcement": {"enabled": True, "text": "Persist me", "level": "info"}, "forceTheme": "isometric"})
    stop(proc); proc = start()
    A, HA, _, _ = login("sysadmin", "admin12345"); U, HU, _, _ = login("sysuser", "user12345")
    d = call(U, HU, "GET", "/api/feature-flags")[1]["system"]
    check("system settings survive a restart", d["announcement"]["text"] == "Persist me" and d["forceTheme"] == "isometric")
    setok({"announcement": {"enabled": False}, "forceTheme": ""})

    # ------------------------------------------------------------ browser
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sync_playwright = None
    if sync_playwright:
        errors = []
        with sync_playwright() as pw:
            br = pw.chromium.launch(args=["--no-sandbox"])

            def page_for(u, pwd):
                ctx = br.new_context(viewport={"width": 1440, "height": 900})
                pg = ctx.new_page(); pg.goto(BASE + "/api/ping")
                pg.evaluate("([u,p])=>fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})})", [u, pwd])
                pg.goto(BASE + "/")
                pg.wait_for_function('!!(window.__AEW && window.__AEW.state && document.querySelector("#url") && window.AEWFeatures && window.AEWFeatures.registry)', timeout=30000)
                pg.on("pageerror", lambda e: errors.append(str(e)))
                return pg
            PA = page_for("sysadmin", "admin12345"); PU = page_for("sysuser", "user12345")
            post = lambda body: PA.evaluate("""(b)=>fetch('/api/admin/system',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})
                .then(async r=>{ const d=await r.json(); if (!r.ok) throw new Error('admin call refused: '+r.status+' '+JSON.stringify(d)); return d; })""", body)

            # announcement
            t0 = time.perf_counter(); post({"set": {"announcement": {"enabled": True, "text": "Release tonight", "level": "warning"}}})
            PU.wait_for_selector("#aewSysBar .sb-warning", timeout=5000)
            check("browser realtime: the announcement appears on the user's page (%d ms)" % ((time.perf_counter() - t0) * 1000), True)
            PU.click("#aewSysBar [data-sb-dismiss]"); PU.wait_for_function("!document.querySelector('#aewSysBar .sb-warning')", timeout=3000)
            post({"set": {"announcement": {"text": "Release moved to 23:00"}}})
            PU.wait_for_selector("#aewSysBar .sb-warning >> text=Release moved", timeout=5000)
            check("browser: a dismissed announcement shows again when its text changes", True)
            post({"set": {"announcement": {"enabled": False}}})

            # maintenance live
            t0 = time.perf_counter()
            post({"set": {"maintenance": {"enabled": True, "message": "Back at 02:00", "startAt": "", "endAt": iso(3600)}}})
            PU.wait_for_selector("#aewMaint", timeout=5000)
            check("browser realtime: the maintenance screen covers the user's page (%d ms)" % ((time.perf_counter() - t0) * 1000),
                  "Back at 02:00" in PU.inner_text("#aewMaint"))
            PA.wait_for_selector("#aewSysBar .sb-maint", timeout=5000)
            check("browser: administrators get a banner, not the screen", not PA.evaluate("!!document.getElementById('aewMaint')"))
            PU.evaluate("window.__before_reload=1")
            post({"set": {"maintenance": {"enabled": False}}})
            PU.wait_for_function("!window.__before_reload", timeout=10000)
            PU.wait_for_function('!!(window.__AEW && document.querySelector("#url"))', timeout=30000)
            check("browser: the user's page comes back by itself when maintenance ends", not PU.evaluate("!!document.getElementById('aewMaint')"))
            post({"set": {"maintenance": {"enabled": True, "startAt": iso(4), "endAt": "", "noticeMinutes": 5}}})
            PU.wait_for_selector("#aewSysBar >> text=Scheduled maintenance", timeout=5000)
            PU.wait_for_selector("#aewMaint", timeout=10000)
            check("browser: a scheduled window shows a notice, then starts on time", True)
            post({"set": {"maintenance": {"enabled": False, "startAt": ""}}})
            PU.wait_for_function('!document.getElementById("aewMaint")', timeout=10000)
            PU.wait_for_function('!!(window.__AEW && document.querySelector("#url"))', timeout=30000)

            # forced theme
            PU.evaluate("document.getElementById('themeBtn').click()"); PU.click('[data-theme-pick="nord"]'); PU.wait_for_timeout(400)
            post({"set": {"forceTheme": "isometric"}})
            PU.wait_for_function("document.documentElement.dataset.theme==='isometric'", timeout=5000)
            PU.wait_for_function("!!document.getElementById('aew-theme-isometric')", timeout=5000)
            hidden_menu = PU.evaluate("getComputedStyle(document.querySelector('.theme-wrap')).display==='none'")
            PU.evaluate("()=>__AEW.saveNow()"); PU.wait_for_timeout(800)
            saved = call(U, HU, "GET", "/api/workspace")[1]["data"]["ui"].get("theme")
            check("browser: a forced theme reaches the user's page (theme menu hidden) and their own theme is what gets saved",
                  hidden_menu and saved == "nord")
            post({"set": {"forceTheme": ""}})
            PU.wait_for_function("document.documentElement.dataset.theme==='nord'", timeout=5000)
            check("browser: lifting the force brings the user's own theme back", True)

            # read-only
            post({"set": {"readOnly": True}})
            PU.wait_for_selector("#aewSysBar .sb-ro", timeout=5000)
            PU.evaluate("()=>{ const s=__AEW.state; s.collections.push({id:'ro1',name:'RO col',items:[]}); __AEW.renderAll(); __AEW.saveNow(); }")
            PU.wait_for_function("/Read-only mode/.test(document.getElementById('toast').textContent)", timeout=5000)
            names = [c["name"] for c in call(U, HU, "GET", "/api/workspace")[1]["data"]["collections"]]
            check("browser: read-only mode shows a banner and does not store the change", "RO col" not in names)
            post({"set": {"readOnly": False}})
            ok = False
            for _ in range(30):
                time.sleep(0.3)
                if "RO col" in [c["name"] for c in call(U, HU, "GET", "/api/workspace")[1]["data"]["collections"]]:
                    ok = True; break
            check("browser: the kept change is saved as soon as read-only mode ends", ok)

            # System tab
            PA.evaluate("AEWFeatures.openAdmin({tab:'system'})"); PA.wait_for_selector("#aewAdmin .aa-card", timeout=8000)
            PA.click('#aewAdmin [data-sys-switch="signIns"]')
            PA.wait_for_function("document.querySelector('#aewAdmin [data-sys-switch=\"signIns\"]') && !document.querySelector('#aewAdmin [data-sys-switch=\"signIns\"]').classList.contains('on')", timeout=5000)
            check("browser: the System tab switches settings (sign-ins paused)", login("sysuser", "user12345")[2] == 403)
            PA.click('#aewAdmin [data-sys-switch="signIns"]'); PA.wait_for_timeout(400)
            check("browser: Recent changes name system changes", "Sign-ins" in PA.inner_text("#aewAdmin .aa-hist"))
            PA.click("#aewAdmin [data-sys-signout]"); PA.click("#aewAdmin [data-sys-signout]")
            PU.wait_for_selector("input#u", timeout=15000)
            check("browser: sign out all users sends the user's page to the sign-in screen", True)
            # Isometric theme on its own
            PA.evaluate("AEWFeatureAdmin.close()")
            PA.evaluate("document.getElementById('themeBtn').click()")
            check("browser: Isometric is in the theme menu", PA.locator('[data-theme-pick="isometric"]').count() == 1)
            PA.click('[data-theme-pick="isometric"]'); PA.wait_for_function("!!document.getElementById('aew-theme-isometric')", timeout=5000)
            try:   # colours ease in when a theme changes
                PA.wait_for_function("getComputedStyle(document.body).backgroundColor==='rgb(251, 247, 239)'", timeout=5000)
            except Exception:
                pass
            look = PA.evaluate("""()=>{const b=getComputedStyle(document.body), s=getComputedStyle(document.getElementById('send'));
                return {grid:b.backgroundImage.includes('svg'), paper:b.backgroundColor, send:s.boxShadow}}""")
            check("browser: Isometric draws its paper grid and extruded blocks", look["grid"] and look["paper"] == "rgb(251, 247, 239)" and "px" in look["send"])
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
print(("V111 system controls: %d/%d PASS" % (len(checks), len(checks))) if not bad else ("Failed: " + ", ".join(bad)))
sys.exit(1 if bad else 0)
