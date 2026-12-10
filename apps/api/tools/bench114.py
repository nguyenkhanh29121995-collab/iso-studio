"""V114 benchmark: a big workspace (300 collections, 6 000 requests) and the server timings of the hot endpoints.
Usage: python3 tools/bench114.py <app folder> [label] [--nodelta]   (--nodelta for versions before V114)"""
import http.client, json, pathlib, shutil, socket, subprocess, sys, tempfile, time, statistics
SRC = pathlib.Path(sys.argv[1]); LABEL = sys.argv[2] if len(sys.argv) > 2 else ""
tmp = pathlib.Path(tempfile.mkdtemp(prefix="b114-"))
for d in ("app", "plugins", "frontend-dist"):
    shutil.copytree(SRC / d, tmp / d, ignore=shutil.ignore_patterns("__pycache__"))
for f in ("app.py", "postman-clone.html"):
    shutil.copy2(SRC / f, tmp / f)
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "b:bench12345:admin"], cwd=tmp, capture_output=True, check=True)
with socket.socket() as s:
    s.bind(("127.0.0.1", 0)); PORT = s.getsockname()[1]
proc = subprocess.Popen([sys.executable, "app.py", str(PORT), "--sqlite"], cwd=tmp, stdout=open(tmp / "log", "w"), stderr=subprocess.STDOUT)
for _ in range(100):
    try:
        c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=2); c.request("GET", "/api/ping"); c.getresponse().read(); break
    except Exception:
        time.sleep(.1)
c = http.client.HTTPConnection("127.0.0.1", PORT, timeout=120)
c.request("POST", "/api/login", json.dumps({"username": "b", "password": "bench12345"}), {"Content-Type": "application/json"})
r = c.getresponse(); r.read(); H = {"Cookie": r.getheader("Set-Cookie").split(";")[0]}

def call(m, p, body=None, extra=None):
    h = dict(H); h.update(extra or {})
    if body is not None: h["Content-Type"] = "application/json"
    t = time.perf_counter(); c.request(m, p, json.dumps(body) if body is not None else None, h); r = c.getresponse(); raw = r.read()
    return (time.perf_counter() - t) * 1000, r.status, raw

def req(i, j):
    return {"id": "r%d_%d" % (i, j), "name": "Request %d.%d" % (i, j), "req": {"name": "Request %d.%d" % (i, j), "method": "POST",
            "url": "https://api.example.test/v1/items/%d/%d?x=1" % (i, j), "headers": [{"k": "Content-Type", "v": "application/json", "on": True}],
            "body": json.dumps({"id": j, "name": "x" * 200, "tags": list(range(20))}), "bodyMode": "raw", "tests": "pm.test('ok',()=>{});"}}
cols = [{"id": "c%d" % i, "name": "Collection %d" % i, "items": [{"id": "f%d" % i, "name": "Folder", "folder": True, "items": [req(i, j) for j in range(10)]}] + [req(i, 100 + j) for j in range(10)]} for i in range(300)]
envs = {"Env%d" % k: [{"k": "v%d" % n, "v": "val", "on": True} for n in range(30)] for k in range(5)}
seq = [int(time.time() * 1e6)]
def save(collections, base):
    seq[0] += 10
    return call("POST", "/api/workspace", {"seq": seq[0], "page": "p", "baseRev": base, "collections": collections, "envs": envs, "env": "Env0", "ui": {}})
res = {}
ms, st, raw = save(cols, 0); res["save_full_first"] = ms; rev = json.loads(raw)["rev"]
def med(fn, n=7):
    v = [fn() for _ in range(n)]; return statistics.median(v)
ms, st, raw = call("GET", "/api/workspace"); res["load_cold"] = ms; res["load_size_kb"] = len(raw) / 1024
res["load_warm"] = med(lambda: call("GET", "/api/workspace")[0])
res["load_gzip"] = med(lambda: call("GET", "/api/workspace", extra={"Accept-Encoding": "gzip"})[0])
res["load_gzip_kb"] = len(call("GET", "/api/workspace", extra={"Accept-Encoding": "gzip"})[2]) / 1024
def one_edit():
    global rev
    time.sleep(0.4)                        # a page saves ~0.4 s after the last keystroke at the earliest
    cols[7]["items"][1]["name"] = "Edited %d" % seq[0]
    ms, st, raw = save(cols, rev); rev = json.loads(raw).get("rev", rev); return ms
res["save_one_edit"] = med(one_edit)
res["load_after_save"] = med(lambda: (one_edit(), call("GET", "/api/workspace")[0])[1], 5)
res["load_after_save_200ms"] = med(lambda: (one_edit(), time.sleep(0.2), call("GET", "/api/workspace")[0])[2], 5)
def delta_edit():
    global rev
    time.sleep(0.4)
    cols[9]["items"][2]["name"] = "Delta %d" % seq[0]
    seq[0] += 10
    ms, st, raw = call("POST", "/api/workspace", {"seq": seq[0], "page": "p", "baseRev": rev, "colDelta": {"order": [c["id"] for c in cols], "changed": [cols[9]]}, "envs": envs, "env": "Env0", "ui": {}})
    j = json.loads(raw); assert st == 200 and not j.get("needFull"), (st, j); rev = j.get("rev", rev); return ms
if "--nodelta" not in sys.argv:
    res["save_delta_one_edit"] = med(delta_edit)
    ms, st, raw = call("GET", "/api/workspace"); assert "Delta" in raw.decode()
res["rev"] = med(lambda: call("GET", "/api/workspace/rev")[0])
res["changes_small"] = med(lambda: (time.sleep(0.4), call("GET", "/api/workspace/changes?since=%d" % (rev - 1))[0])[1])
def edit_then_changes():
    one_edit(); return call("GET", "/api/workspace/changes?since=%d" % (rev - 1))[0]
res["changes_right_after_save"] = med(edit_then_changes, 5)
res["patch_ui"] = med(lambda: call("POST", "/api/workspace/patch", {"page": "p", "ui": {"tabs": [{"id": "t", "kind": "request"}]}})[0])
res["me"] = med(lambda: call("GET", "/api/me")[0])
res["flags"] = med(lambda: call("GET", "/api/feature-flags")[0])
res["history_list"] = med(lambda: call("GET", "/api/workspace/history")[0])
res["index"] = med(lambda: call("GET", "/", extra={"Accept-Encoding": "gzip"})[0])
proc.terminate(); proc.wait(5); shutil.rmtree(tmp, ignore_errors=True)
print(LABEL, json.dumps({k: round(v, 1) for k, v in res.items()}, indent=1))
