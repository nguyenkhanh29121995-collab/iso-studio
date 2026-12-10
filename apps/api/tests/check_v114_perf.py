#!/usr/bin/env python3
"""V114: speed work for big workspaces — and that it changes nothing in what is stored.

server: the built workspace is reused until something it is made of changes (saves, UI patches, request patches,
responses, environments); a save writes only the rows that differ (untouched rows keep their updated_at) and
still removes what is gone (requests, folders, collections, scripts, metadata, environments); a save may carry
only the changed collections (colDelta) — refused with needFull when it cannot be applied, 409 on an old
revision; credentials still go to the vault on delta saves; a request patched in between is not undone by a
delta save of another collection.
browser: a big tree builds only what is near the view and fills the rest while scrolling; search reaches the
last collection; expanding a collection saves only the UI; Ctrl+S after an edit uploads only that collection.
"""
import glob, http.client, json, pathlib, shutil, socket, sqlite3, subprocess, sys, tempfile, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
checks = {}


def check(name, ok):
    checks[name] = bool(ok)


tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix="v114-")
p = pathlib.Path(tmp.name)
shutil.copytree(ROOT / "app", p / "app", ignore=shutil.ignore_patterns("__pycache__"))
shutil.copytree(ROOT / "plugins", p / "plugins")
for f in ["app.py", "postman-clone.html"]:
    shutil.copy2(ROOT / f, p / f)
shutil.copytree(ROOT / "frontend-dist", p / "frontend-dist")
for spec in ["perf:perf12345:admin", "big:big123456"]:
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
    r = c.getresponse(); r.read(); ck = r.getheader("Set-Cookie")
    return c, {"Cookie": ck.split(";")[0]}


def call(conn, H, method, path, body=None):
    h = dict(H)
    if body is not None:
        h["Content-Type"] = "application/json"
    conn.request(method, path, body=json.dumps(body) if body is not None else None, headers=h)
    r = conn.getresponse(); txt = r.read()
    try:
        return r.status, json.loads(txt or b"{}")
    except ValueError:
        return r.status, {"_text": txt.decode("utf-8", "replace")}


def db():
    f = [x for x in glob.glob(str(p / "**" / "*.db"), recursive=True) if "workspace" in x][0]
    return sqlite3.connect(f, timeout=10)


def rq(rid, name, **extra):
    spec = {"name": name, "method": "GET", "url": "http://example.test/" + rid}
    spec.update(extra)
    return {"id": rid, "name": name, "req": spec}


try:
    C, H = login("perf", "perf12345")
    uid = call(C, H, "GET", "/api/me")[1]
    uid = (uid.get("user") or uid).get("id")
    seq = [int(time.time() * 1e6)]

    def save(body, rev):
        seq[0] += 10
        b = dict({"seq": seq[0], "page": "p1", "envs": {"Dev": [{"k": "host", "v": "a", "on": True}]}, "env": "Dev", "ui": {}}, **body)
        if rev is not None:
            b["baseRev"] = rev
        return call(C, H, "POST", "/api/workspace", b)

    def ws():
        return call(C, H, "GET", "/api/workspace")[1]

    cols = [{"id": "A", "name": "Alpha", "items": [rq("a1", "a one", tests="pm.test('x',()=>{})"), rq("a2", "a two"),
                                                   {"id": "fa", "name": "Folder A", "folder": True, "items": [rq("a3", "a three")]}]},
            {"id": "B", "name": "Beta", "items": [rq("b1", "b one", auth={"type": "bearer", "token": "s3cret-token"})]},
            {"id": "Cc", "name": "Gamma", "items": [rq("c1", "c one")]}]
    st, d = save({"collections": cols}, 0); rev = d["rev"]
    w1 = ws(); w2 = ws()
    check("load: a second read gives the same workspace", w1["data"] == w2["data"] and w1["rev"] == rev)
    con = db()
    stamp = dict(con.execute("SELECT id, updated_at FROM requests WHERE user_id = ?", (uid,)).fetchall()); con.close()
    check("save: credentials are stored as a vault reference", "s3cret-token" not in json.dumps(dict(db().execute(
        "SELECT id, spec FROM requests WHERE user_id = ?", (uid,)).fetchall())))
    VAULT = not d.get("warnings")          # no OS credential store on some machines (Linux without a keyring)
    if VAULT:
        check("load: …and come back in the workspace", "s3cret-token" in json.dumps(w1["data"]))

    # one edit → only that row is written
    time.sleep(1.1)                                                          # updated_at has 1 s resolution
    cols[0]["items"][1]["name"] = "a two (renamed)"; cols[0]["items"][1]["req"]["name"] = "a two (renamed)"
    st, d = save({"collections": cols}, rev); rev = d["rev"]
    con = db(); after = dict(con.execute("SELECT id, updated_at FROM requests WHERE user_id = ?", (uid,)).fetchall()); con.close()
    check("save: the edited request is written, the others are left alone (same updated_at)",
          after["a2"] != stamp["a2"] and all(after[k] == stamp[k] for k in ("a1", "a3", "b1", "c1")))
    check("load: the cached workspace follows a save", "a two (renamed)" in json.dumps(ws()["data"]))

    # removals still happen
    cols[0]["items"][0]["req"].pop("tests")                                   # script removed
    cols[0]["items"][2]["items"] = []                                        # request in a folder removed
    cols = [c for c in cols if c["id"] != "Cc"]                              # collection removed
    st, d = save({"collections": cols, "envs": {"Prod": []}, "env": "Prod"}, rev); rev = d["rev"]
    con = db()
    reqs = {r[0] for r in con.execute("SELECT id FROM requests WHERE user_id = ?", (uid,))}
    scr = con.execute("SELECT COUNT(*) FROM scripts WHERE user_id = ?", (uid,)).fetchone()[0]
    colsdb = {r[0] for r in con.execute("SELECT id FROM collections WHERE user_id = ?", (uid,))}
    envs = {r[0] for r in con.execute("SELECT name FROM environments WHERE user_id = ?", (uid,))}
    con.close()
    check("save: removed requests, collections, scripts and environments are gone",
          reqs == {"a1", "a2", "b1"} and colsdb == {"A", "B"} and scr == 0 and envs == {uid + ":Prod"})
    w = ws()["data"]
    check("load: …and the workspace shows exactly that", [c["id"] for c in w["collections"]] == ["A", "B"] and list(w["envs"]) == ["Prod"])

    # UI patch and request patch invalidate the cached workspace
    call(C, H, "POST", "/api/workspace/patch", {"page": "p1", "ui": {"side": "history", "tabs": []}})
    check("load: a UI patch is seen at once", ws()["data"]["ui"].get("side") == "history")
    st, d = call(C, H, "POST", "/api/workspace/patch", {"page": "p1", "baseRev": rev,
                                                         "request": {"id": "a1", "name": "a one", "spec": {"name": "a one", "method": "POST", "url": "http://patched/"}}})
    rev = d.get("rev", rev)
    check("load: a request patch is seen at once", "http://patched/" in json.dumps(ws()["data"]))

    # colDelta saves
    b2 = {"id": "B", "name": "Beta", "items": [rq("b1", "b one", auth={"type": "bearer", "token": "s3cret-token"}), rq("b2", "b two")]}
    st, d = save({"colDelta": {"order": ["A", "B"], "changed": [b2]}}, rev)
    check("delta: only the changed collection is sent and stored", st == 200 and d.get("rev") == rev + 1 and not d.get("needFull"))
    rev = d.get("rev", rev)
    w = ws()["data"]
    check("delta: the other collection keeps its stored content — the request patch is not undone",
          "http://patched/" in json.dumps(w) and "b two" in json.dumps(w))
    check("delta: credentials of the unchanged collections are not written out in plain text",
          "s3cret-token" not in json.dumps(dict(db().execute("SELECT id, spec FROM requests WHERE user_id = ?", (uid,)).fetchall()))
          and ("s3cret-token" in json.dumps(w) or not VAULT))
    st, d = save({"colDelta": {"order": ["A", "B", "ghost"], "changed": []}}, rev)
    check("delta: a collection the server does not have → needFull, nothing stored", st == 200 and d.get("needFull") and "rev" not in d
          and [c["id"] for c in ws()["data"]["collections"]] == ["A", "B"])
    st, d = save({"colDelta": {"order": ["A", "B"], "changed": []}}, None)
    check("delta: without a revision → needFull", st == 200 and d.get("needFull"))
    st, d = save({"colDelta": {"order": ["A", "B"], "changed": []}}, rev - 1)
    check("delta: on an older revision → 409 like any save", st == 409 and d.get("conflict"))
    st, d = save({"colDelta": {"order": ["B", "A"], "changed": []}}, rev)
    check("delta: reordering only", st == 200 and [c["id"] for c in ws()["data"]["collections"]] == ["B", "A"])
    rev = d.get("rev", rev)
    st, d = call(C, H, "GET", "/api/workspace/changes?since=%d" % (rev - 1))
    check("changes: answered with a delta after a delta save", st == 200 and "delta" in d and d["delta"]["order"] == ["B", "A"])

    # ---- browser
    B_, HB = login("big", "big123456")
    N = 300

    def big_req(i, j):
        return {"id": "r%d_%d" % (i, j), "name": "Request %d.%d" % (i, j), "req": {"name": "Request %d.%d" % (i, j), "method": "GET",
                "url": "https://api.example.test/%d/%d" % (i, j), "body": "x" * 300}}
    big = [{"id": "c%d" % i, "name": "Collection %d" % i, "items": [{"id": "f%d" % i, "name": "Folder", "folder": True,
            "items": [big_req(i, j) for j in range(8)]}] + [big_req(i, 100 + j) for j in range(8)]} for i in range(N)]
    call(B_, HB, "POST", "/api/workspace", {"seq": int(time.time() * 1e6), "page": "seed", "baseRev": 0, "collections": big,
                                            "envs": {"Dev": []}, "env": "Dev", "ui": {}})            # every collection open
    from playwright.sync_api import sync_playwright
    errors = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=["--no-sandbox"])
        ctx = br.new_context(viewport={"width": 1366, "height": 860})
        ctx.add_cookies([{"name": HB["Cookie"].split("=")[0], "value": HB["Cookie"].split("=", 1)[1], "url": BASE}])
        pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
        posts = []
        pg.on("request", lambda r: posts.append((r.url.split("/api/")[-1], r.post_data or "")) if "/api/workspace" in r.url and r.method == "POST" else None)
        t0 = time.time(); pg.goto(BASE + "/")
        pg.wait_for_function("!!(window.__AEW && __AEW.state.collections.length===%d && document.querySelectorAll('#sideBody [data-open]').length)" % N, timeout=60000)
        ready = time.time() - t0
        pg.wait_for_timeout(1500)
        rows = pg.evaluate("document.querySelectorAll('#sideBody .node').length")
        lazy = pg.evaluate("document.querySelectorAll('#sideBody [data-tree-lazy]').length")
        check("tree: 300 open collections (5 100 rows) build only the rows near the view", rows < 1500 and lazy > 200)
        check("tree: the waiting blocks keep the full height (the scrollbar is right)", pg.evaluate(
            "document.querySelector('#sideBody .collection-tree-scroll').scrollHeight") > 5100 * 18)
        pg.evaluate("(()=>{const t=document.querySelector('#sideBody .collection-tree-scroll'); t.scrollTop=t.scrollHeight})()")
        pg.wait_for_function("!!document.querySelector('#sideBody [data-open=\"r299_107\"]')", timeout=5000)
        check("tree: scrolling to the end fills in the last collection", True)
        pg.evaluate("(()=>{const t=document.querySelector('#sideBody .collection-tree-scroll'); t.scrollTop=0})()")
        pg.fill("#collectionSearch", "Request 298.10")
        pg.wait_for_timeout(500)
        pg.evaluate("(()=>{const t=document.querySelector('#sideBody .collection-tree-scroll'); t.scrollTop=t.scrollHeight})()")
        pg.wait_for_timeout(400)
        check("search: finds a request in the last collections", pg.evaluate("!!document.querySelector('#sideBody [data-open=\"r298_100\"]')")
              and not pg.evaluate("!!document.querySelector('#sideBody [data-open=\"r5_100\"]')"))
        pg.fill("#collectionSearch", ""); pg.wait_for_timeout(500)
        # rename a request whose row is not built yet (context menu path uses inlineRename)
        ok = pg.evaluate("""()=>{ const t=document.querySelector('#sideBody .collection-tree-scroll'); t.scrollTop=0;
            return !document.querySelector('#sideBody [data-open="r250_3"]') }""")
        pg.evaluate("__AEW.state && 0")
        check("tree: rows far below are not built until needed", ok)
        n0 = len(posts)
        pg.click('#sideBody [data-col="c1"].node .caret')
        pg.wait_for_timeout(3000)
        new = posts[n0:]
        check("save: expanding / collapsing a collection saves only the UI",
              new and not any(u == "workspace" and '"uiOnly":true' not in b for u, b in new))
        pg.click('#sideBody [data-open="r0_100"]'); pg.wait_for_timeout(500)
        pg.click("#url"); pg.keyboard.press("End"); pg.keyboard.type("/v114")
        n0 = len(posts)
        pg.keyboard.press("Control+s"); pg.wait_for_timeout(2500)
        full = [b for u, b in posts[n0:] if u == "workspace" and '"uiOnly"' not in b]
        check("save: Ctrl+S after an edit sends only the changed collection (colDelta)",
              full and full[-1].startswith('{"colDelta"') and len(full[-1]) < 40000)
        stored = pg.evaluate("fetch('/api/workspace').then(r=>r.json()).then(d=>JSON.stringify(d.data.collections.find(c=>c.id==='c0')))")
        check("save: …and the server has the edit, nothing else changed",
              "https://api.example.test/0/100/v114" in stored and len(json.loads(pg.evaluate(
                  "fetch('/api/workspace').then(r=>r.text())"))["data"]["collections"]) == N)
        pg.reload(); pg.wait_for_function("!!(window.__AEW && __AEW.state.collections.length===%d)" % N, timeout=60000)
        check("reload: the edit is there after F5", "/v114" in pg.evaluate(
            "JSON.stringify(__AEW.state.collections[0])"))
        check("browser: no uncaught page errors", not errors)
        if errors:
            print("  page errors:", errors[:3])
        print("  (big workspace ready in %.1f s, %d rows built)" % (ready, rows))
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
print(("V114 perf: %d/%d PASS" % (len(checks), len(checks))) if not bad else ("Failed: " + ", ".join(bad)))
sys.exit(1 if bad else 0)
