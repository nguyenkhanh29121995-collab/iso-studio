#!/usr/bin/env python3
"""Iso Studio: one account for the whole studio.

With STUDIO_SSO_SECRET set the engine has no sign-in of its own: the gateway names the person (X-Studio-User, with
X-Studio-Secret). Checked: without the secret nobody is anybody; a studio account gets an account here on first use,
kept in step (name, email, admin role); a Draw-only account is refused with drawOnly; the account-move routes are
for the gateway only; moving an older account links it (and a newer empty account made before the move gives
way); this engine's sign-in, password and user-admin writes answer "managed by the studio"; admin "view as" works;
a workspace member is kept by account id.
"""
import base64, json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
SECRET = "studio-test-secret"
checks = {}


def check(name, ok):
    checks[name] = bool(ok)


tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix="studio-acc-")
p = pathlib.Path(tmp.name)
with socket.socket() as s:
    s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]
BASE = "http://127.0.0.1:%d" % PORT
env = dict(__import__("os").environ, STUDIO_SSO_SECRET=SECRET, STUDIO_ADMIN_PASSWORD="admin-pass-1", DATABASE_URL="", AEW_NO_BROWSER="1")
proc = subprocess.Popen([sys.executable, "-u", "app.py", str(PORT), "--sqlite", "--data-dir", str(p / "data"), "--no-browser"],
                        cwd=ROOT, env=env, stdout=open(p / "server.log", "w"), stderr=subprocess.STDOUT)


def call(path, body=None, who=None, secret=SECRET, method=None):
    headers = {"Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest"}
    if who is not None:
        headers["X-Studio-User"] = base64.urlsafe_b64encode(json.dumps(who).encode()).decode().rstrip("=")
    if secret:
        headers["X-Studio-Secret"] = secret
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method or ("POST" if data is not None else "GET"))
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"null")


try:
    for _ in range(150):
        try:
            urllib.request.urlopen(BASE + "/api/ping", timeout=1); break
        except Exception:
            time.sleep(0.2)
    lan = {"id": "u_lan", "email": "lan@studio.local", "name": "Lan", "admin": False, "studio": True}
    st, me = call("/api/me", who=lan, secret="wrong")
    check("a wrong secret names nobody", st == 401)
    st, me = call("/api/me", who=lan)
    check("a studio account gets an account here", st == 200 and me["user"]["username"] == "lan" and me["user"]["email"] == "lan@studio.local")
    lan_id = me["user"]["id"]
    st, me = call("/api/me", who=dict(lan, name="Lan Nguyen", admin=True))
    check("kept in step: same account, new name, admin role", me["user"]["id"] == lan_id and me["user"]["displayName"] == "Lan Nguyen" and me["user"]["role"] == "admin")
    st, body = call("/api/me", who={"id": "u_guest", "email": "g@example.com", "studio": False})
    check("a Draw-only account is refused with drawOnly", st == 403 and body.get("drawOnly"))
    # one kept-alive connection carries requests of different people (the gateway's): nothing carries over
    import http.client
    conn = http.client.HTTPConnection("127.0.0.1", PORT, timeout=20)
    def on_conn(who):
        h = {"X-Studio-Secret": SECRET}
        if who is not None:
            h["X-Studio-User"] = base64.urlsafe_b64encode(json.dumps(who).encode()).decode().rstrip("=")
        conn.request("GET", "/api/me", headers=h); r = conn.getresponse(); return r.status, json.loads(r.read() or b"null")
    a1, a2, a3 = on_conn({"id": "u_guest", "studio": False}), on_conn(None), on_conn(lan)
    conn.close()
    check("a kept-alive connection carries nothing from one request to the next", a1[0] == 403 and a2[0] == 401 and a3[0] == 200 and a3[1]["user"]["id"] == lan_id)

    check("the account list is for the gateway only", call("/api/studio/accounts", secret="")[0] == 403)
    st, body = call("/api/studio/accounts")
    olds = [a for a in body["accounts"] if a["username"] == "admin"]
    check("the .env admin is offered to move, with its password", st == 200 and len(olds) == 1 and "$" in olds[0]["passwordHash"])
    # the admin signed in through the studio before the move: a new, empty account appeared for them here
    adm = {"id": "u_adm", "email": "admin@studio.local", "name": "Admin", "admin": True, "studio": True}
    early = call("/api/me", who=adm)[1]["user"]["id"]
    check("link is for the gateway only", call("/api/studio/accounts/link", {"links": {}}, secret="")[0] == 403)
    st, body = call("/api/studio/accounts/link", {"links": {olds[0]["id"]: "u_adm"}})
    check("the move links the older account", st == 200 and body["linked"] == 1)
    now = call("/api/me", who=adm)[1]["user"]["id"]
    check("the person now gets the older account (its data)", now == olds[0]["id"] and now != early)
    left = [a["username"] for a in call("/api/studio/accounts")[1]["accounts"]]
    check("nothing left to move (the empty account is not offered)", "admin" not in left and not any(u.startswith("admin-") for u in left))

    st, body = call("/api/login", {"username": "admin", "password": "admin-pass-1"}, secret="")
    check("no sign-in of its own", st == 409 and body.get("studioManaged"))
    check("no password change here", call("/api/change-password", {"current": "x", "newPassword": "y"}, who=adm)[0] == 409)
    check("users are managed by the studio", call("/api/admin/users", {"create": {"username": "x"}}, who=adm)[0] == 409)
    check("the user list still answers", call("/api/admin/users", who=adm)[0] == 200)

    check("admin: view as", call("/api/admin/view-as", {"userId": lan_id}, who=adm)[0] == 200
          and call("/api/me", who=adm)[1].get("viewingAs", {}).get("id") == lan_id)
    call("/api/admin/view-as", {"userId": None}, who=adm)
    check("admin: back to own account", call("/api/me", who=adm)[1].get("viewingAs") is None)

    st, body = call("/api/collaboration/members", {"username": "lan@studio.local", "role": "viewer"}, who=adm)
    members = call("/api/collaboration/members", who=adm)[1].get("members") or []
    check("a member is kept by account id", st == 200 and any(m.get("user_id") == lan_id and m["username"] == "lan" for m in members))
finally:
    proc.terminate()
    try:
        proc.wait(10)
    except Exception:
        proc.kill()

failed = [k for k, v in checks.items() if not v]
for k, v in checks.items():
    print(("PASS " if v else "FAIL ") + k)
if failed:
    print((p / "server.log").read_text()[-3000:])
    raise SystemExit("Failed: " + ", ".join(failed))
print("studio accounts: %d/%d PASS" % (len(checks), len(checks)))
