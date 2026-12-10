#!/usr/bin/env python3
"""V115: big responses and clicks.

unit: the console's secret masking gives exactly the result of the two original patterns (fuzzed, Unicode included)
and no longer scans 5 MB with a regex.
server: a 5 MB send is no longer held ~0.4 s by that masking; the console still masks a token inside a big body;
POST /api/response {bodyFromJob} stores the body the server still has (the browser does not upload it again),
answers needBody for an unknown job or another user's job.
browser: jQuery keeps all compiled selectors; a big send stores the last response without uploading the body;
size and Pretty view are right after switching tabs, and follow a changed body.
"""
import http.client, json, pathlib, random, re, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
import http.server, socketserver

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
checks = {}


def check(name, ok):
    checks[name] = bool(ok)


# ---- unit: masking is the same as before, and fast
import app._legacy as L  # noqa: E402

OLD = [(r'(?i)(\"?(?:password|token|access_token|refresh_token|client_secret|api[_-]?key)\"?\s*[:=]\s*\")([^\"]+)(\")', r'\1••••••\3'),
       (r'(?i)(Bearer\s+)[A-Za-z0-9._~+\-/=]+', r'\1••••••')]


def old_mask(text):
    text = str(text or "")
    for p, r in OLD:
        text = re.sub(p, r, text)
    return text


random.seed(115)
alpha = 'pPaAsSwWoOrRdDtTkKeEnN"\':= \t_-bBeErRaAcClLiIyYfF0123./+ſKİıßẞệ'
same = True
for _ in range(20000):
    parts = []
    for _ in range(random.randint(1, 6)):
        parts.append("".join(random.choice(alpha) for _ in range(random.randint(0, 20))))
        parts.append(random.choice(['"password": "x"', 'TOKEN="y"', 'Bearer abc', 'api-key = "z"', '"access_token":"q"',
                                    'refresh_TOKEN = "r"', 'CLIENT_SECRET:"s"', 'apikey:"k"', '""token":"v"', '"', '']))
    s = "".join(parts)
    if old_mask(s) != L._redact_body_text(s):
        same = False; print("  differs:", repr(s)); break
check("mask: exactly the same result as the original patterns (20 000 random strings, Unicode included)", same)
big = json.dumps({"items": [{"id": i, "name": "Item %d" % i, "email": "u%d@example.com" % i} for i in range(90000)]})
big_tok = big[:len(big) // 2] + ', "access_token": "abc.def", "auth": "Bearer xyz.987"' + big[len(big) // 2:]
t0 = time.perf_counter(); masked = L._redact_body_text(big_tok); ms = (time.perf_counter() - t0) * 1000
check("mask: a 5 MB body with a token is masked in well under the old ~350 ms (%.0f ms)" % ms,
      ms < 200 and "abc.def" not in masked and "xyz.987" not in masked and masked == old_mask(big_tok))

# ---- server
BODY = json.dumps({"items": [{"id": i, "name": "row %d" % i, "note": "x" * 60} for i in range(30000)],
                   "access_token": "s3cret-in-body"}).encode()


class Target(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def do_GET(self):
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(BODY)))
        self.end_headers(); self.wfile.write(BODY)


class TS(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


tsrv = TS(("127.0.0.1", 0), Target); threading.Thread(target=tsrv.serve_forever, daemon=True).start()
TARGET = "http://127.0.0.1:%d/big" % tsrv.server_address[1]

tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix="v115-")
p = pathlib.Path(tmp.name)
shutil.copytree(ROOT / "app", p / "app", ignore=shutil.ignore_patterns("__pycache__"))
shutil.copytree(ROOT / "plugins", p / "plugins")
for f in ["app.py", "postman-clone.html"]:
    shutil.copy2(ROOT / f, p / f)
shutil.copytree(ROOT / "frontend-dist", p / "frontend-dist")
for spec in ["resp:resp12345:admin", "other:other1234"]:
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


def login(u, pw):
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=120)
    c.request("POST", "/api/login", body=json.dumps({"username": u, "password": pw}), headers={"Content-Type": "application/json"})
    r = c.getresponse(); r.read()
    return c, {"Cookie": r.getheader("Set-Cookie").split(";")[0]}


def call(conn, H, method, path, body=None):
    h = dict(H)
    if body is not None:
        h["Content-Type"] = "application/json"
    conn.request(method, path, body=json.dumps(body) if body is not None else None, headers=h)
    r = conn.getresponse(); txt = r.read()
    return r.status, json.loads(txt or b"{}")


try:
    C, H = login("resp", "resp12345")
    O, HO = login("other", "other1234")
    call(C, H, "POST", "/api/workspace", {"seq": int(time.time() * 1e6), "page": "seed", "baseRev": 0, "envs": {}, "env": None, "ui": {},
                                          "collections": [{"id": "col1", "name": "Big", "items": [
                                              {"id": "rq1", "name": "big one", "req": {"name": "big one", "method": "GET", "url": TARGET}},
                                              {"id": "rq9", "name": "for the browser", "req": {"name": "for the browser", "method": "GET", "url": TARGET}}]}]})
    st, d = call(C, H, "POST", "/api/send/start", {"method": "GET", "url": TARGET, "headers": {}, "requestId": "rq1"})
    job = d.get("jobId")
    t0 = time.time()
    st, j = call(C, H, "GET", "/api/send/job/%s?wait=20000" % job)
    took = (time.time() - t0) * 1000
    body = (j.get("result") or {}).get("body") or ""
    check("send: a %d KB response comes back whole" % (len(BODY) // 1024), st == 200 and j.get("status") == "complete" and len(body) == len(BODY))
    check("send: …without the masking delay (%.0f ms on this machine)" % took, took < 1500)
    st, feed = call(C, H, "GET", "/api/console?after=0")
    last = (feed.get("entries") or [{}])[-1]
    st, full = call(C, H, "GET", "/api/console/%s" % last.get("id"))
    rb = (full.get("entry") or {}).get("responseBody") or ""
    check("console: the token inside the big body is still masked", "s3cret-in-body" not in rb and "••••••" in rb and len(rb) > 1_000_000)

    st, d = call(C, H, "POST", "/api/response", {"requestId": "rq1", "kind": "last", "method": "GET", "url": TARGET, "status": 200,
                                                 "statusText": "OK", "time": 5, "headers": {"content-type": "application/json"},
                                                 "reqHeaders": {}, "reqBody": "", "bodyFromJob": job})
    st2, got = call(C, H, "GET", "/api/response/last-rq1")
    stored = (got.get("response") or {})
    check("store: bodyFromJob stores the body the server still has", st == 200 and d.get("ok") and stored.get("body") == body
          and int(stored.get("size") or 0) == len(BODY))
    st, d = call(C, H, "POST", "/api/response", {"requestId": "rq2", "kind": "last", "status": 200, "bodyFromJob": "req_nope"})
    check("store: an unknown job → needBody (the page then sends the body)", st == 200 and d.get("needBody") and not d.get("ok"))
    st, d = call(O, HO, "POST", "/api/response", {"requestId": "rq3", "kind": "last", "status": 200, "bodyFromJob": job})
    check("store: another user's job → needBody, nothing of theirs is copied", st == 200 and d.get("needBody")
          and not (call(O, HO, "GET", "/api/response/last-rq3")[1].get("response")))

    # ---- browser
    from playwright.sync_api import sync_playwright
    errors = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=["--no-sandbox"])
        ctx = br.new_context(viewport={"width": 1366, "height": 860})
        ctx.add_cookies([{"name": H["Cookie"].split("=")[0], "value": H["Cookie"].split("=", 1)[1], "url": BASE}])
        pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e) + " @ " + str(getattr(e, "stack", ""))[:600]))
        posts = []
        pg.on("request", lambda r: posts.append(len(r.post_data or "")) if r.url.endswith("/api/response") and r.method == "POST" else None)
        pg.goto(BASE + "/"); pg.wait_for_function("!!(window.__AEW && document.querySelector('#url'))", timeout=60000)
        pg.wait_for_timeout(1500)
        check("jQuery keeps every compiled selector (no re-parsing on each click)", pg.evaluate("jQuery.expr.cacheLength") >= 4000)
        pg.wait_for_function("!!document.querySelector('#sideBody [data-open=\"rq9\"]')", timeout=20000)
        pg.click('#sideBody [data-open="rq9"]'); pg.wait_for_timeout(500); pg.click("#send")
        pg.wait_for_function("(()=>{const t=__AEW.T(); return t.res && t.res.status===200 && !t.loading})()", timeout=30000)
        pg.wait_for_timeout(1500)
        check("browser: the last response is stored without uploading the body again",
              posts and max(posts) < 20000)
        stored = pg.evaluate("(()=>fetch('/api/response/last-'+encodeURIComponent(__AEW.T().savedId)).then(r=>r.json()).then(d=>d.response&&d.response.body.length))()")
        check("browser: …and the server has the whole body", stored == len(BODY))
        size1 = pg.inner_text("#resStat")
        first = pg.evaluate("document.querySelector('#resPanel').innerText.slice(0,200)")
        pg.evaluate("document.querySelector('#newTab, [data-new-tab], .tab-new, #tabAdd') && document.querySelector('#newTab, [data-new-tab], .tab-new, #tabAdd').click()")
        pg.wait_for_timeout(500)
        ids = pg.evaluate("__AEW.state.tabs.map(t=>t.id)")
        big_tab = pg.evaluate("__AEW.state.tabs.find(t=>t.savedId==='rq9').id")
        pg.click('[data-tab="%s"]' % big_tab); pg.wait_for_timeout(500)
        check("tabs: back on the big response, size and Pretty view are the same", pg.inner_text("#resStat") == size1
              and pg.evaluate("document.querySelector('#resPanel').innerText.slice(0,200)") == first and "\n" in first)
        pg.evaluate("(()=>{const t=__AEW.T(); t.res=Object.assign({},t.res,{text:JSON.stringify({changed:true,list:[1,2,3]})});})()")
        pg.click('[data-tab="%s"]' % ids[-1]); pg.wait_for_timeout(300); pg.click('[data-tab="%s"]' % big_tab); pg.wait_for_timeout(500)
        txt = pg.evaluate("document.querySelector('#resPanel').innerText")
        check("tabs: a changed body is shown and sized anew (nothing stale from the caches)",
              '"changed": true' in txt and pg.inner_text("#resStat") != size1)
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
    tmp.cleanup(); tsrv.shutdown()

for k, v in checks.items():
    print(("PASS " if v else "FAIL ") + k)
bad = [k for k, v in checks.items() if not v]
print(("V115 responses: %d/%d PASS" % (len(checks), len(checks))) if not bad else ("Failed: " + ", ".join(bad)))
sys.exit(1 if bad else 0)
