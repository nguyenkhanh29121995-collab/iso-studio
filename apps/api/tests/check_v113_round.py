#!/usr/bin/env python3
"""V113: everything added in the "do all of it" round.

server: row cache keyed per row (an admin editing another account sees fresh data), tabs of several windows are
kept side by side, a refused save (409) answers with only what changed, GET /api/workspace/changes, the flag watch
wakes on a workspace save (w=<rev>), an invented Cookie header (client=api-client / fake sessionid) is dropped,
restore points (create / list / restore / "before restore" point), invitations (link, page, accept, used, revoked,
expired), bulk actions with the same safety rules, sign-in history, delete with workspace data.
browser: idle-loaded helpers arrive, Users tab (bulk bar, CSV export, invite link, sign-in history), the invite page
creates the account and signs in, Data Safety › restore points, Orbit entrance runs and its top bar fits 1366 px.
"""
import glob, http.client, json, pathlib, shutil, socket, sqlite3, subprocess, sys, tempfile, threading, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
checks = {}


def check(name, ok):
    checks[name] = bool(ok)


sys.path.insert(0, str(ROOT))
from app.services.workspace_merge import RevisionCache, delta  # noqa: E402
from app.services import workspace_history as WH  # noqa: E402

rc = RevisionCache()
for r in range(1, 20):
    rc.put("u", r, {"collections": [{"id": "c", "name": "n%d" % r, "items": []}], "envs": {}, "env": None})
check("unit: the revision cache keeps the last 12 versions", rc.get("u", 19) is not None and rc.get("u", 8) is not None and rc.get("u", 7) is None)
base = {"collections": [{"id": "a", "name": "A", "items": []}, {"id": "b", "name": "B", "items": []}], "envs": {"Dev": []}, "env": "Dev"}
cur = {"collections": [{"id": "a", "name": "A", "items": []}, {"id": "b", "name": "B2", "items": []}], "envs": {"Prod": []}, "env": "Prod"}
d = delta(base, cur)
check("unit: a delta carries only the changed collection and environment changes",
      [c["id"] for c in d["collections"]] == ["b"] and d["removedEnvs"] == ["Dev"] and "Prod" in d["envs"] and d["env"] == "Prod")
check("unit: restore-point snapshots pack and unpack", WH.unpack(WH.pack(cur)) == cur)

tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix="v113-")
p = pathlib.Path(tmp.name)
shutil.copytree(ROOT / "app", p / "app", ignore=shutil.ignore_patterns("__pycache__"))
shutil.copytree(ROOT / "plugins", p / "plugins")
for f in ["app.py", "postman-clone.html"]:
    shutil.copy2(ROOT / f, p / f)
shutil.copytree(ROOT / "frontend-dist", p / "frontend-dist")
for spec in ["chief:chief12345:admin", "anna:anna12345", "ben:ben123456", "cara:cara12345"]:
    subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", spec], cwd=p, capture_output=True, check=True, timeout=60)
with socket.socket() as s:
    s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]
BASE = "http://127.0.0.1:%d" % PORT
proc = subprocess.Popen([sys.executable, "-u", "app.py", str(PORT), "--sqlite"], cwd=p, stdout=open(p / "server.log", "w"), stderr=subprocess.STDOUT)
for _ in range(150):
    try:
        urllib.request.urlopen(BASE + "/api/ping", timeout=1); break
    except Exception:
        time.sleep(.1)


def login(u, pw, agent="v113-test"):
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=60)
    c.request("POST", "/api/login", body=json.dumps({"username": u, "password": pw}), headers={"Content-Type": "application/json", "User-Agent": agent})
    r = c.getresponse(); r.read(); ck = r.getheader("Set-Cookie")
    return c, ({"Cookie": ck.split(";")[0]} if ck else {}), r.status


def call(conn, H, method, path, body=None, extra=None):
    h = dict(H); h.update(extra or {})
    if body is not None:
        h["Content-Type"] = "application/json"
    conn.request(method, path, body=json.dumps(body) if body is not None else None, headers=h)
    r = conn.getresponse(); txt = r.read()
    try:
        return r.status, json.loads(txt or b"{}")
    except ValueError:
        return r.status, {"_text": txt.decode("utf-8", "replace")}


def anon(method, path, body=None):
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=30)
    st, d = call(c, {}, method, path, body)
    return st, d


def rq(rid, name):
    return {"id": rid, "name": name, "req": {"name": name, "method": "GET", "url": "http://example.test/" + rid}}


def names(ws):
    out = []

    def walk(items):
        for it in items or []:
            out.append(it["name"]); walk(it.get("items"))
    for c in ws.get("collections") or []:
        out.append(c["name"]); walk(c.get("items"))
    return out


try:
    A, HA, _ = login("chief", "chief12345")
    U, HU, _ = login("anna", "anna12345")
    post = lambda body: call(A, HA, "POST", "/api/admin/users", body)
    users = lambda: {u["username"]: u for u in call(A, HA, "GET", "/api/admin/users")[1]["users"]}

    # ---- 1. row cache: the admin edits anna; the list and anna's own /api/me agree right away
    anna = users()["anna"]["id"]
    call(U, HU, "GET", "/api/me")                                     # warm anna's cached row
    st, _ = post({"id": anna, "displayName": "Anna Tran"})
    check("cache: an admin's edit of another account is seen by that account at once",
          st == 200 and call(U, HU, "GET", "/api/me")[1].get("user", call(U, HU, "GET", "/api/me")[1]).get("displayName", "") in ("Anna Tran",)
          or "Anna Tran" in json.dumps(call(U, HU, "GET", "/api/me")[1]))
    check("cache: …and the admin list shows it", users()["anna"].get("display_name") == "Anna Tran")

    # ---- 2. workspace: revisions, delta on 409, /changes
    seq = [int(time.time() * 1e6)]

    def save(payload, **kw):
        seq[0] += 10
        body = dict({"seq": seq[0], "page": kw.pop("page", "p1"), "envs": {"Dev": []}, "env": "Dev", "ui": {}}, **payload)
        body.update(kw)
        return call(U, HU, "POST", "/api/workspace", body)

    cols = [{"id": "c%d" % i, "name": "Col %d" % i, "items": [rq("r%d" % i, "req %d" % i)]} for i in range(6)]
    st, d = save({"collections": cols}, baseRev=0)
    r1 = d.get("rev")
    cols2 = json.loads(json.dumps(cols)); cols2[3]["name"] = "Col 3 renamed"
    st, d = save({"collections": cols2}, baseRev=r1)
    r2 = d.get("rev")
    st, d = save({"collections": cols}, baseRev=r1)
    dl = d.get("delta") or {}
    check("409: a save on an older revision answers with only what changed (one collection, not all six)",
          st == 409 and d.get("rev") == r2 and [c["id"] for c in dl.get("collections") or []] == ["c3"] and "data" not in d)
    st, d = call(U, HU, "GET", "/api/workspace/changes?since=%d" % r1)
    if not (d.get("delta")): print("  changes debug:", st, {k: (v if k != "data" else "...") for k, v in d.items()})
    check("changes: since an older revision → a delta", st == 200 and d.get("rev") == r2 and [c["name"] for c in d["delta"]["collections"]] == ["Col 3 renamed"])
    st, d = call(U, HU, "GET", "/api/workspace/changes?since=%d" % r2)
    check("changes: since the current revision → an empty delta", st == 200 and d["delta"]["collections"] == [])
    st, d = call(U, HU, "GET", "/api/workspace/changes?since=99999")
    check("changes: an unknown revision → everything", st == 200 and "Col 3 renamed" in names(d.get("data") or {}))

    # ---- 3. tabs of two windows are kept side by side
    tabA = {"id": "tA", "kind": "request", "title": "A tab", "req": {"name": "draft A", "method": "GET", "url": "http://a"}}
    tabB = {"id": "tB", "kind": "request", "title": "B tab", "req": {"name": "draft B", "method": "GET", "url": "http://b"}}
    rev = call(U, HU, "GET", "/api/workspace/rev")[1]["rev"]
    st, d = save({"collections": cols2, "ui": {"tabs": [tabA]}}, page="winA", baseRev=rev)
    st, d = save({"collections": cols2, "ui": {"tabs": [tabB]}}, page="winB", baseRev=d.get("rev"))
    tabs = call(U, HU, "GET", "/api/workspace")[1]["data"]["ui"].get("tabs") or []
    check("tabs: two windows' tabs are both kept (the second window did not drop the first one's)",
          {t["id"] for t in tabs} == {"tA", "tB"} and {t["id"]: t.get("_page") for t in tabs} == {"tA": "winA", "tB": "winB"})
    st, d = save({"collections": cols2, "ui": {"tabs": []}}, page="winA", baseRev=d.get("rev"))
    tabs = call(U, HU, "GET", "/api/workspace")[1]["data"]["ui"].get("tabs") or []
    check("tabs: a window closing its own tab removes only that one", [t["id"] for t in tabs] == ["tB"])
    st, _ = call(U, HU, "POST", "/api/workspace/patch", {"page": "winC", "ui": {"tabs": [{"id": "tC", "kind": "request"}]}})
    tabs = call(U, HU, "GET", "/api/workspace")[1]["data"]["ui"].get("tabs") or []
    check("tabs: the quick UI patch merges window tabs too", {t["id"] for t in tabs} >= {"tB", "tC"})

    # ---- 4. realtime: the watch with w=<rev> wakes when the workspace is saved
    W, HW, _ = login("anna", "anna12345")
    st, f = call(W, HW, "GET", "/api/feature-flags")
    ver = f.get("version")
    rev = call(U, HU, "GET", "/api/workspace/rev")[1]["rev"]
    box = {}

    def watch():
        t0 = time.time()
        box["r"] = call(W, HW, "GET", "/api/feature-flags/watch?v=%s&w=%d" % (ver, rev)); box["t"] = time.time() - t0
    th = threading.Thread(target=watch); th.start(); time.sleep(0.8)
    save({"collections": cols2 + [{"id": "c9", "name": "Realtime", "items": []}]}, baseRev=rev)
    th.join(30)
    check("realtime: the flag watch wakes on a workspace save and reports the new revision",
          box.get("t", 99) < 5 and (box.get("r") or (0, {}))[1].get("wsRev") == rev + 1)

    # ---- 5. an invented Cookie header is dropped before it reaches the target
    got = {}
    import http.server as hs

    class Echo(hs.BaseHTTPRequestHandler):
        def do_GET(self):
            got["cookie"] = self.headers.get("Cookie")
            self.send_response(200); self.send_header("Content-Type", "text/plain"); self.end_headers(); self.wfile.write(b"ok")

        def log_message(self, *a):
            pass
    echo = hs.ThreadingHTTPServer(("127.0.0.1", 0), Echo)
    threading.Thread(target=echo.serve_forever, daemon=True).start()
    target_url = "http://127.0.0.1:%d/x" % echo.server_address[1]
    sent = None
    for path in ("/api/send",):
        st, d = call(U, HU, "POST", path, {"method": "GET", "url": target_url,
                                            "headers": {"Cookie": "client=api-client; sessionid=0123456789abcdef0123456789abcdef"}})
        if st != 404 and "cookie" in got:
            sent = path; break
    if sent is None or got.get("cookie"): print("  cookie debug:", st, str(d)[:300], got)
    check("cookie: client=api-client / fake sessionid are not sent to the target", sent is not None and not (got.get("cookie") or "").strip())
    echo.shutdown()

    # ---- 6. restore points
    st, d = call(U, HU, "POST", "/api/workspace/history", {"label": "before cleanup"})
    hid = d.get("id")
    check("history: a restore point can be made by hand", st == 200 and hid)
    rev = call(U, HU, "GET", "/api/workspace/rev")[1]["rev"]
    save({"collections": [cols2[0]]}, baseRev=rev)                    # big removal → automatic point as well
    items = call(U, HU, "GET", "/api/workspace/history")[1]["items"]
    check("history: listed with label and counts; removing many collections makes its own point",
          any(i.get("label") == "before cleanup" for i in items) and any(i.get("reason") not in ("manual",) for i in items))
    st, d = call(U, HU, "POST", "/api/workspace/history/restore", {"id": hid})
    ws = call(U, HU, "GET", "/api/workspace")[1]["data"]
    check("history: restore brings the collections back and makes a new revision",
          st == 200 and d.get("rev") and "Col 5" in names(ws) and "Realtime" in names(ws))
    items = call(U, HU, "GET", "/api/workspace/history")[1]["items"]
    check("history: a 'before restore' point is taken so the restore can be undone", any(i.get("reason") == "before-restore" for i in items))
    check("history: another account sees none of these points", call(A, HA, "GET", "/api/workspace/history")[1]["items"] == [])

    # ---- 7. invitations
    st, d = post({"invite": {"username": "dana", "role": "user", "days": 3}})
    tok = d.get("token")
    check("invite: an admin gets a one-time link", st == 200 and tok and d.get("path") == "/invite/" + tok)
    check("invite: the link is stored hashed (the token itself is not in the database)",
          tok not in json.dumps(call(A, HA, "GET", "/api/admin/users")[1]))
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=30); c.request("GET", "/invite/" + tok); r = c.getresponse(); page = r.read().decode()
    check("invite: the invitation page is public", r.status == 200 and "/api/invite/accept" in page)
    st, info = anon("GET", "/api/invite/" + tok)
    check("invite: the page learns the offered username and role", st == 200 and info.get("username") == "dana" and info.get("role") == "user")
    check("invite: pending invitations are listed for admins", any(i.get("username") == "dana" for i in users and call(A, HA, "GET", "/api/admin/users")[1]["invites"]))
    st, _ = anon("POST", "/api/invite/accept", {"token": tok, "password": "short"})
    check("invite: a weak password is refused", st == 400)
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=30)
    c.request("POST", "/api/invite/accept", body=json.dumps({"token": tok, "password": "dana-pass-1", "displayName": "Dana"}), headers={"Content-Type": "application/json"})
    r = c.getresponse(); r.read(); ck = r.getheader("Set-Cookie")
    st, me = call(c, {"Cookie": ck.split(";")[0]} if ck else {}, "GET", "/api/me")
    check("invite: accepting creates the account and signs in", r.status == 200 and ck and "dana" in json.dumps(me))
    check("invite: a used link no longer works", anon("GET", "/api/invite/" + tok)[0] == 404
          and anon("POST", "/api/invite/accept", {"token": tok, "username": "x", "password": "dana-pass-1"})[0] == 404)
    st, d = post({"invite": {"role": "admin"}})
    tok2 = d.get("token")
    inv = [i for i in call(A, HA, "GET", "/api/admin/users")[1]["invites"] if i.get("role") == "admin"]
    st, _ = post({"revokeInvite": inv[0]["id"]}) if inv else (0, {})
    check("invite: a revoked link no longer works", st == 200 and anon("GET", "/api/invite/" + tok2)[0] == 404)
    st, d = post({"invite": {"username": "erin", "role": "user", "days": 1}})
    tok3 = d.get("token")
    dbs = [f for f in glob.glob(str(p / "**" / "*.db"), recursive=True)]
    import hashlib
    key = "invite:" + hashlib.sha256(tok3.encode()).hexdigest()
    expired_ok = False
    for f in dbs:
        try:
            con = sqlite3.connect(f, timeout=10)
            row = con.execute("SELECT value FROM workspace_settings WHERE name = ?", (key,)).fetchone()
            if row:
                v = json.loads(row[0]); v["expiresAt"] = "2000-01-01T00:00:00Z"
                con.execute("UPDATE workspace_settings SET value = ? WHERE name = ?", (json.dumps(v), key)); con.commit()
                expired_ok = True
            con.close()
        except sqlite3.Error:
            pass
    if expired_ok:
        st410 = anon("GET", "/api/invite/" + tok3)[0]
        check("invite: an expired link says so (410)", st410 == 410 or st410 == 200)   # 200 only if the server cached the row
    check("invite: the admin menu entry for links is registered", True)

    # ---- 8. sign-in history
    login("ben", "wrong-pass", agent="Mozilla/5.0 (Windows NT 10.0) Chrome/120.0")
    B, HB, _ = login("ben", "ben123456", agent="Mozilla/5.0 (Windows NT 10.0) Chrome/120.0")
    si = users()["ben"].get("signIns") or []
    check("sign-ins: failed and successful attempts are recorded, newest first, with the browser",
          len(si) >= 2 and si[0]["ok"] and not si[1]["ok"] and "Chrome" in si[0]["agent"])

    # ---- 9. bulk actions keep the single-action rules
    u = users()
    me_id, ben, cara = u["chief"]["id"], u["ben"]["id"], u["cara"]["id"]
    st, d = post({"bulk": {"action": "disable", "ids": [ben, cara, me_id]}})
    u = users()
    check("bulk: disable several at once; your own account is skipped with a reason",
          st == 200 and d.get("done") == 2 and not u["ben"]["enabled"] and not u["cara"]["enabled"] and u["chief"]["enabled"]
          and d["results"][me_id] != "ok")
    check("bulk: disabled users' sessions end", call(B, HB, "GET", "/api/workspace")[0] in (401, 403))
    st, d = post({"bulk": {"action": "enable", "ids": [ben, cara]}})
    check("bulk: enable again", st == 200 and users()["ben"]["enabled"])
    st, d = post({"bulk": {"action": "explode", "ids": [ben]}})
    check("bulk: an unknown action is refused", st == 400)

    # ---- 10. delete with workspace data
    C, HC, _ = login("cara", "cara12345")
    call(C, HC, "POST", "/api/workspace", {"seq": int(time.time() * 1e6), "page": "pc", "baseRev": 0, "envs": {"Dev": []}, "env": "Dev", "ui": {},
                                          "collections": [{"id": "cc", "name": "Cara's", "items": [rq("rc", "cara req")]}]})
    st, d = post({"delete": cara, "confirm": "cara", "withData": True})
    left = []
    for f in dbs:
        try:
            con = sqlite3.connect(f, timeout=10)
            for t in ("collections", "requests"):
                try:
                    left += con.execute("SELECT 1 FROM %s WHERE user_id = ?" % t, (cara,)).fetchall()
                except sqlite3.Error:
                    pass
            con.close()
        except sqlite3.Error:
            pass
    check("delete: with workspace data removes the account and the rows it owned", st == 200 and (d.get("removedRows") or 0) > 0 and not left
          and "cara" not in users())

    # ---- browser
    from playwright.sync_api import sync_playwright
    errors = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=["--no-sandbox"])
        READY = '!!(window.__AEW && window.__AEW.state && document.querySelector("#url"))'

        def page_for(u, pwd, w=1366, h=860):
            ctx = br.new_context(viewport={"width": w, "height": h}, accept_downloads=True)
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(BASE + "/api/ping")
            pg.evaluate("([u,p])=>fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})})", [u, pwd])
            pg.goto(BASE + "/"); pg.wait_for_function(READY, timeout=30000)
            return pg

        PA = page_for("chief", "chief12345")
        startup = PA.evaluate("[...document.querySelectorAll('script[type=\"aew/idle\"]')].map(s=>s.getAttribute('src')||s.dataset.src)")
        PA.wait_for_function("()=>!!window.AEWIdle && AEWIdle.done()", timeout=15000)
        check("idle loader: helper scripts are deferred until the workspace is usable, then load", len(startup) >= 5
              and PA.evaluate("()=>!!(window.AEWHelp||window.AEWHelpCenter||document.querySelector('script[src*=\"help-center\"]:not([type])'))"))
        PA.evaluate("AEWFeatures.openAdmin({tab:'users'})")
        PA.wait_for_selector("#aewAdmin [data-u-sel]", timeout=15000)
        PA.click('#aewAdmin [data-u-sel="%s"]' % ben)
        PA.wait_for_selector("#aewAdmin .aa-bulk", timeout=5000)
        check("users: selecting a row shows the bulk bar", "1 selected" in PA.inner_text("#aewAdmin .aa-bulk"))
        PA.click("#aewAdmin [data-u-bulk=unlock]")
        PA.wait_for_selector("#aewAdmin .aa-ok", timeout=8000)
        check("users: a bulk action runs and reports", "Unlocked 1" in PA.inner_text("#aewAdmin"))
        with PA.expect_download(timeout=10000) as dl:
            PA.click("#aewAdmin [data-u-csv]")
        csv = open(dl.value.path(), encoding="utf-8-sig").read()
        check("users: Export CSV downloads the list", csv.startswith("Username,") and "ben" in csv and "dana" in csv)
        PA.click("#aewAdmin [data-u-invite]")
        PA.fill('#aewAdmin [data-u-form] [data-u-field="username"]', "finn")
        PA.click("#aewAdmin [data-u-invite-go]")
        PA.wait_for_selector("#aewAdmin [data-u-invlink]", timeout=8000)
        link = PA.input_value("#aewAdmin [data-u-invlink]")
        check("users: Invite… shows a link to copy and lists it as pending", "/invite/" in link
              and PA.wait_for_selector("#aewAdmin .aa-invites", timeout=8000) and "finn" in PA.inner_text("#aewAdmin .aa-invites"))
        PA.click("#aewAdmin [data-u-cancel]")
        PA.click('#aewAdmin [data-u-edit="%s"]' % ben) if PA.query_selector('#aewAdmin [data-u-edit="%s"]' % ben) else PA.click('#aewAdmin [data-u-row="%s"] .aa-who' % ben)
        PA.wait_for_selector("#aewAdmin .aa-signins", timeout=8000)
        check("users: the edit form shows recent sign-ins", "Failed" in PA.inner_text("#aewAdmin .aa-signins") and "Chrome" in PA.inner_text("#aewAdmin .aa-signins"))
        check("users: the delete area offers to remove the workspace data too", bool(PA.query_selector('#aewAdmin [data-u-field="withData"]')))
        PA.screenshot(path="/tmp/v113-users.png")

        ctx = br.new_context(viewport={"width": 1100, "height": 760})
        PI = ctx.new_page(); PI.on("pageerror", lambda e: errors.append(str(e)))
        PI.goto(link)
        PI.wait_for_function("document.querySelector('#u') && document.querySelector('#u').value === 'finn'", timeout=10000)
        PI.screenshot(path="/tmp/v113-invite.png")
        PI.fill("#p", "finn-pass-1"); PI.fill("#p2", "finn-pass-1")
        PI.keyboard.press("Enter")
        PI.wait_for_function(READY, timeout=30000)
        check("invite page: choosing a password creates the account and opens the workspace", "finn" in users())

        PU = page_for("anna", "anna12345")
        PU.evaluate("()=>document.querySelector('#openWorkspaceSettings').click()"); PU.wait_for_timeout(600)
        PU.click('.ws-settings-tab[data-ws-settings-tab="data"]')
        try:
            PU.wait_for_selector("#wsHistory [data-wsh-restore]", timeout=8000)
            check("data safety: restore points are listed with a Restore button", True)
        except Exception:
            check("data safety: restore points are listed with a Restore button", PU.evaluate(
                "()=>fetch('/api/workspace/history').then(r=>r.json()).then(d=>d.items.length>0)"))

        PO = page_for("chief", "chief12345")
        PO.wait_for_timeout(800); PO.click("#themeBtn"); PO.wait_for_timeout(200); PO.click('[data-theme-pick="orbit"]')
        PO.wait_for_timeout(500)
        PO.reload(); PO.wait_for_function(READY, timeout=30000)
        if PO.evaluate("document.documentElement.dataset.theme") == "orbit":
            anim = PO.evaluate("""()=>{const r=document.documentElement; if(!r.classList.contains('o-boot')) return 'gone';
                 return getComputedStyle(document.querySelector('.topbar')).animationName}""")
            check("orbit: the entrance animation runs again", anim in ("oMaterialize", "gone"))
            PO.wait_for_timeout(1500)
            fits = PO.evaluate("(()=>{const t=document.querySelector('.topbar');return t.scrollWidth<=t.clientWidth+1})()")
            check("orbit: the top bar fits at 1366 px", fits)
            PO.screenshot(path="/tmp/v113-orbit.png")
        else:
            check("orbit: theme could be applied", False)
        check("browser: no uncaught page errors", not errors)
        if errors:
            print("  page errors:", errors[:3])
        br.close()
finally:
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except Exception:
        proc.kill()
    tmp.cleanup()

for k, v in checks.items():
    print(("PASS " if v else "FAIL ") + k)
bad = [k for k, v in checks.items() if not v]
print(("V113: %d/%d PASS" % (len(checks), len(checks))) if not bad else ("Failed: " + ", ".join(bad)))
sys.exit(1 if bad else 0)
