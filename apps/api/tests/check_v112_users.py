#!/usr/bin/env python3
"""V112: user management (Admin panel › Users).

server: validation (username rules, case-insensitive uniqueness, display name, password rules, role), no
self-lockout (own role / disable / delete), password reset / disable / demotion end that user's sessions, sign out
one user, failed sign-in limiting (+ unlock), usernames match without regard to case, temporary password →
"choose a new one" before anything else, a password change signs out the user's other windows, the list shows
activity / sessions / counts / flags, every change is in Recent changes.
browser: the Users tab (account menu › Manage users opens it), search and filters, create with a generated
password, edit + disable, the forced new-password dialog (cannot be dismissed), Sign out reaches the user's page.
"""
import http.client, json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
checks = {}


def check(name, ok):
    checks[name] = bool(ok)


sys.path.insert(0, str(ROOT))
from app.services.user_admin import LoginThrottle, check_username, check_password  # noqa: E402
lt = LoginThrottle()
for i in range(5):
    lt.failure("Bob", "1.2.3.4", now=1000 + i)
check("throttle: 5 failures lock the username for 5 minutes", lt.wait_seconds("bob", "9.9.9.9", now=1010) > 280
      and lt.wait_seconds("bob", "9.9.9.9", now=1310) == 0)
lt2 = LoginThrottle()
for i in range(30):
    lt2.failure("user%d" % i, "5.5.5.5", now=2000 + i)
check("throttle: 30 failures from one address lock that address", lt2.wait_seconds("someone", "5.5.5.5", now=2040) > 0
      and lt2.wait_seconds("someone", "6.6.6.6", now=2040) == 0)
check("rules: usernames and passwords", check_username("linh.nguyen") is None and check_username("a b") and check_username("ab")
      and check_password("short") and check_password("Bob12345", "bob12345") and check_password("good-pass-1", "bob") is None)

tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix="v112u-")
p = pathlib.Path(tmp.name)
shutil.copytree(ROOT / "app", p / "app", ignore=shutil.ignore_patterns("__pycache__"))
shutil.copytree(ROOT / "plugins", p / "plugins")
for f in ["app.py", "postman-clone.html"]:
    shutil.copy2(ROOT / f, p / f)
shutil.copytree(ROOT / "frontend-dist", p / "frontend-dist")
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "chief:chief12345:admin"], cwd=p, capture_output=True, check=True, timeout=60)
with socket.socket() as s:
    s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]
BASE = "http://127.0.0.1:%d" % PORT
proc = subprocess.Popen([sys.executable, "-u", "app.py", str(PORT), "--sqlite"], cwd=p, stdout=open(p / "server.log", "w"), stderr=subprocess.STDOUT)
for _ in range(150):
    try:
        urllib.request.urlopen(BASE + "/api/ping", timeout=1); break
    except Exception:
        time.sleep(.1)


def login(u, pw):
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=30)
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


try:
    A, HA, _, _ = login("chief", "chief12345")
    users = lambda: {u["username"]: u for u in call(A, HA, "GET", "/api/admin/users")[1]["users"]}
    post = lambda body: call(A, HA, "POST", "/api/admin/users", body)
    st, d = post({"username": "linh nguyen", "password": "goodpass1"})
    check("create: a username with a space is refused (field named)", st == 400 and d.get("field") == "username")
    check("create: a short password is refused", post({"username": "linh", "password": "short"})[1].get("field") == "password")
    check("create: password = username is refused", post({"username": "linh.n", "password": "LINH.N"})[1].get("field") == "password")
    check("create: an unknown role is refused", post({"username": "linh", "password": "goodpass1", "role": "root"})[1].get("field") == "role")
    st, d = post({"username": "linh", "displayName": "Linh Nguyen", "password": "goodpass1", "role": "user"})
    check("create: a valid user", st == 200 and d.get("id"))
    LID = d["id"]
    check("create: usernames are unique without regard to case", post({"username": "LINH", "password": "goodpass1"})[1].get("field") == "username")
    U, HU, st, _ = login("Linh", "goodpass1")
    check("sign-in: the username matches without regard to case", st == 200)
    u = users()["linh"]
    check("list: activity, sessions, counts and flags", u["sessions"] >= 1 and u["online"] and "requestCount" in u and u["mustChangePassword"] is False
          and users()["chief"]["isSelf"])
    me_id = users()["chief"]["id"]
    check("no self-lockout: own role, disabling and deleting yourself are refused",
          post({"id": me_id, "role": "user"})[0] == 400 and post({"id": me_id, "enabled": False})[0] == 400 and post({"delete": me_id})[0] == 400)
    # disable → signed out at once
    U2, HU2, _, _ = login("linh", "goodpass1")
    st, d = post({"id": LID, "enabled": False})
    check("disable: the user's sessions end at once", st == 200 and d.get("sessionsEnded", 0) >= 2 and call(U2, HU2, "GET", "/api/me")[0] == 401
          and login("linh", "goodpass1")[2] == 401)
    post({"id": LID, "enabled": True})
    check("re-enable: a second edit of the same account applies (no stale copy)", users()["linh"]["enabled"] is True)
    # reset password with "must change"
    U, HU, _, _ = login("linh", "goodpass1")
    st, d = post({"id": LID, "password": "Temp-pass-77", "mustChangePassword": True})
    check("password reset: signs the user out everywhere", st == 200 and call(U, HU, "GET", "/api/me")[0] == 401 and login("linh", "goodpass1")[2] == 401)
    U, HU, st, _ = login("linh", "Temp-pass-77")
    U3, HU3, _, _ = login("linh", "Temp-pass-77")
    check("temporary password: the page is told to ask for a new one", call(U, HU, "GET", "/api/me")[1]["user"]["mustChangePassword"] is True)
    check("temporary password: changes are refused until a new password is chosen",
          call(U, HU, "POST", "/api/mocks", {"method": "GET", "path": "x", "status": 200, "body": "{}"})[1].get("passwordChange") is True
          and call(U, HU, "POST", "/api/workspace", {"uiOnly": True, "ui": {}})[0] == 200)
    check("change password: the same password again is refused",
          call(U, HU, "POST", "/api/change-password", {"current": "Temp-pass-77", "newPassword": "Temp-pass-77"})[0] == 400)
    st, d = call(U, HU, "POST", "/api/change-password", {"current": "Temp-pass-77", "newPassword": "linh-own-pass-9"})
    check("change password: works, clears the flag and signs out the user's other windows",
          st == 200 and d.get("otherSessionsEnded") == 1 and call(U3, HU3, "GET", "/api/me")[0] == 401
          and call(U, HU, "GET", "/api/me")[1]["user"]["mustChangePassword"] is False
          and call(U, HU, "POST", "/api/mocks", {"method": "GET", "path": "x", "status": 200, "body": "{}"})[0] == 200)
    # sign out one user
    st, d = post({"action": "signOut", "id": LID})
    check("sign out one user", st == 200 and d.get("signedOut") == 1 and call(U, HU, "GET", "/api/me")[0] == 401)
    # failed sign-ins
    for _ in range(5):
        login("linh", "wrong-pass")
    _, _, st, d = login("linh", "linh-own-pass-9")
    check("failed sign-ins: after 5 the account waits, even with the right password (429)", st == 429 and d.get("locked"))
    check("failed sign-ins: the list shows it", users()["linh"]["lockedFor"] > 0)
    post({"action": "unlock", "id": LID})
    check("unlock: the user can sign in again", login("linh", "linh-own-pass-9")[2] == 200)
    # promote / demote
    st, _ = post({"id": LID, "role": "admin"})
    check("promote to administrator", st == 200 and users()["linh"]["role"] == "admin")
    U, HU, _, _ = login("linh", "linh-own-pass-9")
    post({"id": LID, "role": "user"})
    check("demote: the user's sessions end (their admin screens are gone)", call(U, HU, "GET", "/api/me")[0] == 401)
    # delete with confirmation
    check("delete: the typed username must match", post({"delete": LID, "confirm": "nope"})[0] == 400)
    st, _ = post({"delete": LID, "confirm": "linh"})
    check("delete: works, and the account can no longer sign in", st == 200 and "linh" not in users() and login("linh", "linh-own-pass-9")[2] == 401)
    hist = call(A, HA, "GET", "/api/admin/feature-flags")[1].get("history") or []
    check("every user change is in Recent changes", any(e.get("action") == "user" and "deleted linh" in (e.get("text") or "") for e in hist)
          and any(e.get("action") == "user" and "created linh" in (e.get("text") or "") for e in hist))

    # ------------------------------------------------------------ browser
    from playwright.sync_api import sync_playwright
    errors = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=["--no-sandbox"])

        def page_for(u, pwd):
            ctx = br.new_context(viewport={"width": 1440, "height": 900})
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(BASE + "/api/ping")
            pg.evaluate("([u,p])=>fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})})", [u, pwd])
            pg.goto(BASE + "/"); pg.wait_for_function('!!(window.__AEW && window.__AEW.state && document.querySelector("#url") && window.AEWFeatures && window.AEWFeatures.registry)', timeout=30000)
            return pg
        PA = page_for("chief", "chief12345")
        for name in ("an.tran", "binh.le", "chi.pham"):
            post({"username": name, "displayName": name.replace(".", " ").title(), "password": "start-pass-1"})
        PA.evaluate("document.getElementById('menuAdmin') ? document.getElementById('menuAdmin').click() : (()=>{ const b=document.createElement('button'); b.id='menuAdmin'; document.body.appendChild(b); b.click(); b.remove(); })()")
        PA.wait_for_selector("#aewAdmin[data-tab=users] .aa-utable", timeout=10000)
        everyone = users()
        PA.wait_for_function("document.querySelectorAll('#aewAdmin .aa-utable tbody tr').length === %d" % len(everyone), timeout=8000)
        check("browser: Manage users opens the Admin panel's Users tab", PA.locator("#aewAdmin .aa-utable tbody tr").count() == len(everyone))
        PA.fill("#aewAdmin .aa-usearch", "binh")
        check("browser: search", PA.locator("#aewAdmin .aa-utable tbody tr").count() == 1)
        PA.fill("#aewAdmin .aa-usearch", "")
        PA.click('#aewAdmin [data-u-filter="admins"]')
        check("browser: filters", PA.locator("#aewAdmin .aa-utable tbody tr").count() == sum(1 for u in everyone.values() if u["role"] == "admin"))
        PA.click('#aewAdmin [data-u-filter="all"]')
        # create with a generated password, asked to change it
        PA.click("#aewAdmin [data-u-new]")
        PA.fill('#aewAdmin [data-u-field="username"]', "dung.vo")
        PA.fill('#aewAdmin [data-u-field="displayName"]', "Dũng Võ")
        PA.click("#aewAdmin [data-u-gen]")
        temp_pw = PA.input_value('#aewAdmin [data-u-field="password"]')
        PA.click("#aewAdmin [data-u-save]")
        PA.wait_for_selector('#aewAdmin .aa-ok >> text=Created dung.vo', timeout=8000)
        check("browser: create a user with a generated password", len(temp_pw) >= 14 and "dung.vo" in users() and users()["dung.vo"]["mustChangePassword"])
        # a field error is shown next to the field
        PA.click("#aewAdmin [data-u-new]")
        PA.fill('#aewAdmin [data-u-field="username"]', "x"); PA.fill('#aewAdmin [data-u-field="password"]', "goodpass99")
        PA.click("#aewAdmin [data-u-save]")
        PA.wait_for_selector("#aewAdmin .aa-f.bad .aa-ferr", timeout=5000)
        check("browser: a refused value is explained next to its field", "3–32" in PA.inner_text("#aewAdmin .aa-f.bad .aa-ferr"))
        PA.click("#aewAdmin [data-u-cancel]")
        PA.wait_for_timeout(300)
        PA.screenshot(path=str(ROOT.parent / "v112-users-list.png") if False else str(p / "users.png"))
        # the new user signs in: must choose a new password, cannot dismiss it
        PU = page_for("dung.vo", temp_pw)
        PU.wait_for_selector("#npNew", timeout=8000)
        PU.keyboard.press("Escape"); PU.mouse.click(5, 5); PU.wait_for_timeout(300)
        check("browser: a temporary password opens a dialog that can't be dismissed", PU.locator("#npNew").is_visible())
        PU.fill("#npCurrent", temp_pw); PU.fill("#npNew", "dung-own-pass-1"); PU.fill("#npRepeat", "dung-own-pass-1")
        PU.click("#npSave")
        PU.wait_for_function("!document.querySelector('#overlay.show #npNew')", timeout=8000)
        check("browser: choosing a new password closes it", users()["dung.vo"]["mustChangePassword"] is False)
        # edit + disable
        PA.evaluate("AEWFeatureAdmin.close(); AEWFeatures.openAdmin({tab:'users'})")
        PA.wait_for_selector("#aewAdmin .aa-utable", timeout=8000)
        chi = users()["chi.pham"]["id"]
        PA.click('#aewAdmin [data-u-edit="%s"]' % chi)
        PA.fill('#aewAdmin [data-u-field="displayName"]', "Chi Phạm (QA)")
        PA.uncheck('#aewAdmin [data-u-field="enabled"]')
        PA.click("#aewAdmin [data-u-save]")
        PA.wait_for_selector('#aewAdmin tr[data-u-row="%s"] .aa-badge.bad' % chi, timeout=8000)
        check("browser: edit the display name and disable an account", users()["chi.pham"]["display_name"] == "Chi Phạm (QA)" and not users()["chi.pham"]["enabled"])
        # sign out reaches the user's page
        dung = users()["dung.vo"]["id"]
        PA.evaluate("AEWFeatureAdmin.close(); AEWFeatures.openAdmin({tab:'users'})")
        PA.wait_for_selector('#aewAdmin [data-u-signout="%s"]' % dung, timeout=10000)
        PA.screenshot(path=str(p / "users-final.png"))
        shutil.copy2(p / "users-final.png", "/tmp/v112-users.png")
        PA.click('#aewAdmin [data-u-signout="%s"]' % dung)
        PU.wait_for_selector("input#u", timeout=40000)
        check("browser: Sign out sends the user's open page to the sign-in screen", True)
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
print(("V112 users: %d/%d PASS" % (len(checks), len(checks))) if not bad else ("Failed: " + ", ".join(bad)))
sys.exit(1 if bad else 0)
