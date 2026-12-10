#!/usr/bin/env python3
"""V115.1: a new version unzipped into a new folder starts with an EMPTY database — say so.

The first admin password is kept in admin-initial-password.txt (private file) until it is changed; the console and
the sign-in page say the database is new and point at the data of an earlier copy found in a folder next to this
one; paths are only shown to someone on this computer; it all goes away after the first sign-in / password change;
the invitation page is not affected.
"""
import http.client, json, os, pathlib, shutil, socket, stat, subprocess, sys, tempfile, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
checks = {}


def check(name, ok):
    checks[name] = bool(ok)


base = pathlib.Path(tempfile.mkdtemp(prefix="v1151-"))
old = base / "aew-old" / "api-engineering-workspace"
new = base / "aew-new" / "api-engineering-workspace"
for d in (old, new):
    d.mkdir(parents=True)
    for item in ("app", "plugins", "frontend-dist"):
        shutil.copytree(ROOT / item, d / item, ignore=shutil.ignore_patterns("__pycache__"))
    for f in ("app.py", "postman-clone.html"):
        shutil.copy2(ROOT / f, d / f)
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "boss:OldPassword-123:admin"], cwd=old, capture_output=True, check=True, timeout=60)

with socket.socket() as s:
    s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]
log = open(new / "run.log", "w")
proc = subprocess.Popen([sys.executable, "-u", "app.py", str(PORT), "--sqlite"], cwd=new, stdout=log, stderr=subprocess.STDOUT)
for _ in range(150):
    try:
        urllib.request.urlopen("http://127.0.0.1:%d/api/ping" % PORT, timeout=1); break
    except Exception:
        time.sleep(.1)


def get(path):
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=30); c.request("GET", path); r = c.getresponse()
    return r.status, json.loads(r.read() or b"{}")


try:
    out = (new / "run.log").read_text()
    pwfile = new / "admin-initial-password.txt"
    text = pwfile.read_text() if pwfile.exists() else ""
    console_pw = next((l.split("password:")[1].strip() for l in out.splitlines() if l.strip().startswith("password:")), None)
    check("first run: the admin password is also kept in admin-initial-password.txt", console_pw and ("password: %s" % console_pw) in text)
    if os.name != "nt":
        check("first run: …readable by this user only (600)", stat.S_IMODE(pwfile.stat().st_mode) == 0o600)
    check("console: says the database is new and where the earlier data is, with the --data-dir to use",
          "NEW, EMPTY DATABASE" in out and str(old) in out and "--data-dir" in out)
    st, d = get("/api/login-help")
    check("login-help (this computer): new database, password file, the earlier copy with its accounts",
          st == 200 and d.get("newDatabase") and d.get("passwordFile") == str(pwfile)
          and d.get("otherData") and d["otherData"][0]["path"] == str(old) and d["otherData"][0]["users"] >= 1)

    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=["--no-sandbox"])
        pg = br.new_page(viewport={"width": 930, "height": 660})
        errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto("http://127.0.0.1:%d/" % PORT)
        pg.wait_for_selector("#help:not([hidden])", timeout=8000)
        note = pg.inner_text("#help")
        check("sign-in page: tells it is a new, empty database and where the earlier data is",
              "new, empty database" in note and str(old) in note and "admin-initial-password.txt" in note)
        check("sign-in page: the notice does not push the form over the logo",
              not pg.evaluate("(()=>{const a=document.querySelector('.brand').getBoundingClientRect(),b=document.querySelector('.eyebrow').getBoundingClientRect();return b.top<a.bottom})()"))
        pg.goto("http://127.0.0.1:%d/invite/nope" % PORT); pg.wait_for_timeout(800)
        check("invitation page: no first-run notice there", pg.evaluate("(()=>{const h=document.querySelector('#help');return !h||h.hidden})()"))
        pg.goto("http://127.0.0.1:%d/" % PORT); pg.wait_for_selector("#help:not([hidden])", timeout=8000)
        pg.fill("#u", "admin"); pg.fill("#p", console_pw or ""); pg.click("#go")
        pg.wait_for_function("!document.querySelector('#f')", timeout=20000)
        check("sign-in: the first-run password works", True)
        r = pg.evaluate("""p=>fetch('/api/change-password',{method:'POST',headers:{'Content-Type':'application/json'},
                           body:JSON.stringify({current:p,newPassword:'Chosen-Pass-115'})}).then(r=>r.json())""", console_pw)
        check("password change: the password file is deleted", r.get("ok") and not pwfile.exists())
        check("browser: no uncaught page errors", not errors)
        br.close()
    st, d = get("/api/login-help")
    check("after the first sign-in: no more first-run notice", st == 200 and d == {"ok": True, "newDatabase": False})
finally:
    proc.terminate()
    try:
        proc.wait(timeout=5)
    except Exception:
        proc.kill()
    log.close()
    shutil.rmtree(base, ignore_errors=True)

for k, v in checks.items():
    print(("PASS " if v else "FAIL ") + k)
bad = [k for k, v in checks.items() if not v]
print(("V115.1 first run: %d/%d PASS" % (len(checks), len(checks))) if not bad else ("Failed: " + ", ".join(bad)))
sys.exit(1 if bad else 0)
