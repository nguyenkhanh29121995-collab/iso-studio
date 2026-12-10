#!/usr/bin/env python3
"""V112: a save never overwrites what another window, device or server-side action stored.

server: revisions (load / save / rev endpoint), a save on top of an older revision is refused with the current
workspace (409), unload saves on top of a newer revision keep both (nothing deleted), per-page seq (a slow save
from one window is no longer dropped because another window saved later), the write-behind patch: secrets to the
vault, one active environment, revisions, unchanged data does not make a revision.
merge (node): frontend/public/workspace-merge.js three-way cases.
browser: two windows and two devices of one user — additions, deletions, edits and moves made on each side all
survive, the other window follows within a moment, both-changed conflicts keep the visible version and say so,
an unsaved edit in a tab never reaches the saved request (also when the page closes), a token typed in a tab
does not replace the saved request's token, a closing page's last change survives a newer save elsewhere,
deleting everything stays deleted after F5.
"""
import http.client, json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
checks = {}


def check(name, ok):
    checks[name] = bool(ok)


# ---------------------------------------------------------------- merge unit cases (node)
NODE_CASES = r"""
const M=require(process.argv[2]); const clone=x=>JSON.parse(JSON.stringify(x));
const req=(id,name,url)=>({id,name,folder:false,req:{name,method:'GET',url:url||'http://x/'+id}});
const base={collections:[{id:'c1',name:'API',open:true,items:[req('r1','one'),req('r2','two'),{id:'f1',name:'F',folder:true,open:true,req:{name:'F'},items:[req('r3','three')]}]}],envs:{Dev:[{k:'a',v:'1'}]},env:'Dev'};
const out={};
let m=clone(base),t=clone(base); m.collections[0].items[0].req.url='M'; t.collections.push({id:'c2',name:'N',items:[req('r9','n')]});
let r=M.merge(base,m,t); out.addAndEdit=r.collections.length===2&&r.collections[0].items[0].req.url==='M'&&!r.conflicts.length;
m=clone(base);t=clone(base); t.collections[0].items.splice(1,1); m.collections[0].items[2].items[0].name='3!';
r=M.merge(base,m,t); out.deleteAndRename=!r.collections[0].items.some(i=>i.id==='r2')&&r.collections[0].items.find(i=>i.id==='f1').items[0].name==='3!';
m=clone(base);t=clone(base); m.collections[0].items[0].req.url='A'; t.collections[0].items[0].req.url='B';
r=M.merge(base,m,t); out.bothChanged=r.collections[0].items[0].req.url==='A'&&r.conflicts.length===1&&r.conflicts[0].type==='both-changed';
m=clone(base);t=clone(base); m.collections[0].items[2].items.push(req('r4','four')); t.collections[0].items.splice(2,1);
r=M.merge(base,m,t); const f=r.collections[0].items.find(i=>i.id==='f1'); out.parentRevived=!!f&&f.items.map(i=>i.id).join()==='r4';
m=clone(base);t=clone(base); m.collections[0].items.splice(0,1); t.collections[0].items[0].name='edited';
r=M.merge(base,m,t); out.editBeatsDelete=r.collections[0].items.some(i=>i.id==='r1'&&i.name==='edited');
m=clone(base);t=clone(base); const r2=t.collections[0].items.splice(1,1)[0]; t.collections[0].items[1].items.push(r2); m.collections[0].items.push(req('r5','five'));
r=M.merge(base,m,t); out.moveAndOrder=r.collections[0].items.find(i=>i.id==='f1').items.map(i=>i.id).join()==='r3,r2'&&r.collections[0].items.map(i=>i.id).join()==='r1,f1,r5';
m=clone(base);t=clone(base); m.collections[0].open=false; t.collections[0].items[0].lastResponse={id:'x'};
r=M.merge(base,m,t); out.viewStateIgnored=r.collections[0].open===false&&!r.conflicts.length;
m=clone(base);t=clone(base); t.envs.Prod=[]; t.env='Prod'; m.envs.Dev=[{k:'a',v:'9'}];
r=M.merge(base,m,t); out.environments=r.env==='Prod'&&r.envs.Dev[0].v==='9'&&'Prod' in r.envs;
console.log(JSON.stringify(out));
"""
tmpjs = tempfile.TemporaryDirectory(prefix="v112js-")
shutil.copy2(ROOT / "frontend/public/workspace-merge.js", pathlib.Path(tmpjs.name) / "wm.cjs")
(pathlib.Path(tmpjs.name) / "cases.cjs").write_text(NODE_CASES)
try:
    res = json.loads(subprocess.run(["node", str(pathlib.Path(tmpjs.name) / "cases.cjs"), str(pathlib.Path(tmpjs.name) / "wm.cjs")],
                                    capture_output=True, text=True, timeout=60).stdout.strip().splitlines()[-1])
except Exception as e:                                  # noqa: BLE001
    res = {"node": False}
    print("node cases could not run:", e)
for k, v in res.items():
    check("merge: " + k, v)

# ---------------------------------------------------------------- secrets of open tabs (in process, fake vault)
sys.path.insert(0, str(ROOT))
from app import _legacy  # noqa: E402


class FakeVault:
    def __init__(self): self.data = {}
    def set_many(self, ns, values): self.data.update({(ns, k): v for k, v in values.items()})
    def get_many(self, ns, keys): return {k: self.data.get((ns, k)) for k in keys if (ns, k) in self.data}
    def delete_many(self, ns, keys): [self.data.pop((ns, k), None) for k in keys]


_vault = FakeVault()
_legacy._request_secret_vault = lambda: _vault
_ws = {"collections": [{"id": "c1", "name": "A", "items": [{"id": "r1", "name": "x", "req": {"method": "GET", "url": "u", "auth": {"type": "bearer", "token": "SAVED-1"}}}]}],
       "ui": {"tabs": [{"id": "t1", "savedId": "r1", "req": {"method": "GET", "url": "u", "auth": {"type": "bearer", "token": "DRAFT-2"}}}]}}
_back = _legacy._hydrate_workspace_payload(_legacy._secure_workspace_payload(_ws, "u1"), "u1")
check("a token typed in a saved request's tab (not saved) does not replace the saved request's token",
      _back["collections"][0]["items"][0]["req"]["auth"]["token"] == "SAVED-1" and _back["ui"]["tabs"][0]["req"]["auth"]["token"] == "DRAFT-2")
_old = {"ui": {"tabs": [{"id": "t9", "savedId": "r1", "req": {"method": "GET", "url": "u", "auth": {"type": "bearer", "token": _legacy.REQUEST_SECRET_MARKER}}}]}}
check("a tab stored by an older version still finds its token (the saved request's entry)",
      _legacy._hydrate_workspace_payload(_old, "u1")["ui"]["tabs"][0]["req"]["auth"]["token"] == "SAVED-1")

# ---------------------------------------------------------------- server
tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix="v112-")
p = pathlib.Path(tmp.name)
shutil.copytree(ROOT / "app", p / "app", ignore=shutil.ignore_patterns("__pycache__"))
shutil.copytree(ROOT / "plugins", p / "plugins")
for f in ["app.py", "postman-clone.html"]:
    shutil.copy2(ROOT / f, p / f)
shutil.copytree(ROOT / "frontend-dist", p / "frontend-dist")
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "wsadmin:admin12345:admin"], cwd=p, capture_output=True, check=True, timeout=60)
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "wsuser:user12345"], cwd=p, capture_output=True, check=True, timeout=60)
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
    c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=60)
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
        return r.status, {}


def rq(rid, name, url="http://example.test/x", **extra):
    return {"id": rid, "name": name, "req": dict({"name": name, "method": "GET", "url": url}, **extra)}


def names(ws):
    out = []

    def walk(items):
        for it in items or []:
            out.append(it["name"]); walk(it.get("items"))
    for c in ws["collections"]:
        out.append(c["name"]); walk(c.get("items"))
    return out


try:
    U, HU = login("wsuser", "user12345")
    st, d = call(U, HU, "GET", "/api/workspace")
    check("load returns a revision (0 for a new user)", st == 200 and d.get("rev") == 0)
    seq = [int(time.time() * 1e6)]

    def save(payload, **kw):
        seq[0] += 10
        body = dict({"seq": seq[0], "page": kw.pop("page", "p1"), "envs": {"Dev": []}, "env": "Dev", "ui": {}}, **payload)
        body.update(kw)
        return call(U, HU, "POST", "/api/workspace", body)

    st, d = save({"collections": [{"id": "c1", "name": "API", "items": [rq("r1", "one"), rq("r2", "two")]}]}, baseRev=0)
    check("a save on the current revision is stored and makes a new one", st == 200 and d.get("rev") == 1)
    check("the revision endpoint follows", call(U, HU, "GET", "/api/workspace/rev")[1].get("rev") == 1)
    st, d = save({"collections": [{"id": "c1", "name": "API", "items": [rq("r1", "one")]}]}, baseRev=0)
    sent = d.get("data") or {"collections": (d.get("delta") or {}).get("collections") or []}
    check("a save on an older revision is refused (409) with what changed since (or everything)", st == 409 and d.get("conflict") and d.get("rev") == 1
          and "two" in names(sent))
    check("…and nothing was overwritten", "two" in names(call(U, HU, "GET", "/api/workspace")[1]["data"]))
    st, d = save({"collections": [{"id": "c1", "name": "API", "items": [rq("r1", "one!")]}, {"id": "c9", "name": "Late", "items": []}]},
                 baseRev=0, unload=True)
    ws = call(U, HU, "GET", "/api/workspace")[1]["data"]
    check("a closing page's save on an older revision keeps both (nothing deleted)", st == 200 and d.get("merged")
          and {"one!", "two", "Late"} <= set(names(ws)))
    rev = call(U, HU, "GET", "/api/workspace/rev")[1]["rev"]
    # per-page seq: a later save of another window no longer makes this window's slower save "stale"
    seq[0] += 1000
    hi = seq[0]
    st1, d1 = call(U, HU, "POST", "/api/workspace", {"seq": hi, "page": "pB", "uiOnly": True, "ui": {"side": "history"}})
    st2, d2 = call(U, HU, "POST", "/api/workspace", {"seq": hi - 500, "page": "pA", "baseRev": rev,
                                                     "collections": ws["collections"] + [{"id": "c7", "name": "From A", "items": []}],
                                                     "envs": {"Dev": []}, "env": "Dev", "ui": {}})
    check("a window's save is not dropped because another window saved later", st2 == 200 and not d2.get("stale")
          and "From A" in names(call(U, HU, "GET", "/api/workspace")[1]["data"]))
    # write-behind patch
    rev = call(U, HU, "GET", "/api/workspace/rev")[1]["rev"]
    st, d = call(U, HU, "POST", "/api/workspace/patch", {"baseRev": rev, "request": {"id": "r1", "name": "one!", "spec": {"name": "one!", "method": "GET", "url": "http://example.test/x"}}})
    check("a patch that changes nothing makes no revision", st == 200 and d.get("rev") == rev)
    st, d = call(U, HU, "POST", "/api/workspace/patch", {"baseRev": rev, "request": {"id": "r1", "name": "one!", "spec": {
        "name": "one!", "method": "GET", "url": "http://example.test/y", "auth": {"type": "bearer", "token": "patch-secret-123"}}}})
    check("a patch that changes data makes a revision, fast-forward for the page that was up to date",
          d.get("rev") == rev + 1 and d.get("fastForward") is True)
    import sqlite3
    dbs = sorted(p.glob("*.db")) + sorted(p.glob("**/workspace.db"))
    raw = ""
    if dbs:
        con = sqlite3.connect(str(dbs[0])); raw = con.execute("SELECT spec FROM requests WHERE id='r1'").fetchone()[0]; con.close()
    check("a patched request's token goes to the vault, not into the database", raw and "patch-secret-123" not in raw)
    call(U, HU, "POST", "/api/workspace/patch", {"environment": {"name": "Prod", "vars": [], "active": True}})
    call(U, HU, "POST", "/api/workspace/patch", {"environment": {"name": "Dev", "vars": [{"k": "a", "v": "1"}], "active": True}})
    check("a patch switching environments leaves one active", call(U, HU, "GET", "/api/workspace")[1]["data"]["env"] == "Dev"
          and (not dbs or sqlite3.connect(str(dbs[0])).execute("SELECT COUNT(*) FROM environments WHERE active = 1 AND user_id = (SELECT id FROM users WHERE username='wsuser')").fetchone()[0] == 1))

    # ------------------------------------------------------------ browser
    from playwright.sync_api import sync_playwright
    errors = []
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=["--no-sandbox"])
        READY = '!!(window.__AEW && window.__AEW.state && document.querySelector("#url") && window.__AEW.rev() !== null)'

        def device(u="wsuser", pwd="user12345"):
            ctx = br.new_context(viewport={"width": 1366, "height": 860})
            pg = ctx.new_page(); pg.goto(BASE + "/api/ping")
            pg.evaluate("([u,p])=>fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})})", [u, pwd])
            return ctx

        def window_(ctx):
            pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(BASE + "/"); pg.wait_for_function(READY, timeout=30000)
            return pg

        def server_names():
            return names(call(U, HU, "GET", "/api/workspace")[1]["data"])

        def settle(pg, ms=300):
            pg.wait_for_timeout(ms)
            pg.wait_for_function("()=>!document.hidden", timeout=2000)

        D1 = device(); W1 = window_(D1); W2 = window_(D1)
        # two windows: W2 adds a collection; W1 (behind) renames a request — both survive, W1 shows W2's collection
        W2.evaluate("()=>{ const s=__AEW.state; s.collections.push({id:'cw2',name:'Made in W2',open:true,items:[]}); __AEW.renderAll(); __AEW.saveNow(); }")
        W2.wait_for_function("()=>true"); time.sleep(0.8)
        W1.evaluate("()=>{ const s=__AEW.state; const c=s.collections.find(c=>c.id==='c1'); c.items.find(i=>i.id==='r2').name='two (W1)'; __AEW.renderAll(); __AEW.saveNow(); }")
        ok = False
        for _ in range(40):
            time.sleep(0.15)
            n = server_names()
            if "Made in W2" in n and "two (W1)" in n:
                ok = True; break
        check("two windows: one adds a collection, the other renames a request — both are saved", ok)
        W1.wait_for_function("__AEW.state.collections.some(c=>c.id==='cw2')", timeout=5000)
        W2.wait_for_function("JSON.stringify(__AEW.state.collections).includes('two (W1)')", timeout=5000)
        check("two windows: each window shows the other's change without a reload", True)

        # two devices: D2 deletes r2 and moves nothing; D1 edits r1's URL at the same time
        D2 = device(); X = window_(D2)
        X.evaluate("()=>{ const c=__AEW.state.collections.find(c=>c.id==='c1'); c.items=c.items.filter(i=>i.id!=='r2'); __AEW.renderAll(); __AEW.saveNow(); }")
        time.sleep(0.6)
        W1.evaluate("()=>{ const c=__AEW.state.collections.find(c=>c.id==='c1'); c.items.find(i=>i.id==='r1').req.url='http://edited.by/w1'; __AEW.saveNow(); }")
        ok = False
        for _ in range(40):
            time.sleep(0.15)
            ws = call(U, HU, "GET", "/api/workspace")[1]["data"]
            items = [i for c in ws["collections"] if c["id"] == "c1" for i in c["items"]]
            if not any(i["id"] == "r2" for i in items) and any(i["id"] == "r1" and i["req"]["url"] == "http://edited.by/w1" for i in items):
                ok = True; break
        check("two devices: a deletion on one and an edit on the other both stay", ok)

        # both changed the same request: the saving page keeps its version and says so
        X.wait_for_function("JSON.stringify(__AEW.state.collections).includes('edited.by/w1')", timeout=20000)
        # (both edit before either hears of the other: W1 has its change in hand when X's save reaches it —
        #  through the realtime channel or through a refused save, the merge is the same)
        W1.evaluate("()=>{ const c=__AEW.state.collections.find(c=>c.id==='c1'); c.items.find(i=>i.id==='r1').name='name from W1'; }")
        X.evaluate("()=>{ const c=__AEW.state.collections.find(c=>c.id==='c1'); c.items.find(i=>i.id==='r1').name='name from X'; __AEW.saveNow(); }")
        time.sleep(0.6)
        W1.evaluate("()=>__AEW.saveNow()")
        W1.wait_for_function("/changed in both places/.test(document.getElementById('toast').textContent)", timeout=8000)
        time.sleep(0.5)
        check("both changed one request: the saving window's version is kept and it is told",
              "name from W1" in server_names() and "name from X" not in server_names())

        # an unsaved edit in a saved request's tab never reaches the saved request
        W1.evaluate("()=>{ __AEW.state.side='collections'; __AEW.state.collections.forEach(c=>c.open=true); __AEW.renderAll(); }")
        W1.locator('[data-open="r1"]').first.click(); W1.wait_for_function("__AEW.T() && __AEW.T().savedId==='r1'", timeout=5000)
        W1.fill("#url", "http://draft.only/not-saved"); W1.wait_for_timeout(1600)
        spec = [i for c in call(U, HU, "GET", "/api/workspace")[1]["data"]["collections"] if c["id"] == "c1" for i in c["items"] if i["id"] == "r1"][0]["req"]
        check("an edit not saved with Ctrl+S stays out of the saved request", spec["url"] == "http://edited.by/w1")
        W1.keyboard.press("Control+s"); W1.wait_for_timeout(1600)
        spec = [i for c in call(U, HU, "GET", "/api/workspace")[1]["data"]["collections"] if c["id"] == "c1" for i in c["items"] if i["id"] == "r1"][0]["req"]
        check("…and Ctrl+S saves it", spec["url"] == "http://draft.only/not-saved")

        # a page that closes with a change on top of a newer save elsewhere: both stay
        X.wait_for_function("__AEW.rev() === %d" % call(U, HU, "GET", "/api/workspace/rev")[1]["rev"], timeout=20000)
        X.evaluate("()=>{ window.__AEWV7Mark=null; const s=__AEW.state; s.collections.push({id:'cx',name:'Closed with X',open:true,items:[]}); }")
        W2.evaluate("()=>{ const s=__AEW.state; s.collections.push({id:'cw2b',name:'Second from W2',open:true,items:[]}); __AEW.saveNow(); }")
        time.sleep(1.0)
        X.close(); time.sleep(1.2)
        n = server_names()
        check("closing a window right after a change keeps it, next to a newer change from another window",
              "Closed with X" in n and "Second from W2" in n)

        # deleting everything stays deleted after F5
        W2.wait_for_function("__AEW.rev() === %d" % call(U, HU, "GET", "/api/workspace/rev")[1]["rev"], timeout=20000)
        W2.evaluate("()=>{ const s=__AEW.state; s.collections=[]; __AEW.renderAll(); __AEW.saveNow(); }")
        time.sleep(1.0)
        W1.close()
        W2.reload(); W2.wait_for_function(READY, timeout=30000); W2.wait_for_timeout(1500)
        check("deleting every collection stays deleted after F5 (the demo collection does not come back)",
              W2.evaluate("__AEW.state.collections.length") == 0 and server_names() == [])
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
    tmp.cleanup(); tmpjs.cleanup()

for k, v in checks.items():
    print(("PASS " if v else "FAIL ") + k)
bad = [k for k, v in checks.items() if not v]
print(("V112 workspace sync: %d/%d PASS" % (len(checks), len(checks))) if not bad else ("Failed: " + ", ".join(bad)))
sys.exit(1 if bad else 0)
