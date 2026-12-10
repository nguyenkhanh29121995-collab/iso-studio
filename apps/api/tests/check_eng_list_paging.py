#!/usr/bin/env python3
"""Shared keyset paging (app/engineering/paging.py) on Error knowledge, audit log and queue events, plus
trace search filters, trace detail (stored request/response) and trace cleanup. Real SQLite."""
import json, os, pathlib, sqlite3, sys, tempfile, time
import datetime as _dt
_now = _dt.datetime.now(_dt.timezone(_dt.timedelta(hours=7))).replace(microsecond=0)
# traces that must survive "prune older than 30 days": dated now, not on a fixed day that ages out
RECENT0, RECENT1 = (_now - _dt.timedelta(seconds=1)).isoformat(), _now.isoformat()

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.engineering.service import EngineeringService
from app.engineering.platform import EngineeringPlatform

class SQLiteStore:
    kind = "sqlite"
    def __init__(self, path):
        self.db = sqlite3.connect(path, check_same_thread=False); self.db.row_factory = sqlite3.Row
    def all(self, sql, params=()):
        return [dict(r) for r in self.db.execute(sql, params).fetchall()]
    def run(self, sql, params=(), **_):
        self.db.execute(sql, params); self.db.commit()
    def upsert(self, table, key, row):
        cols = list(row); upd = ",".join("%s=excluded.%s" % (c, c) for c in cols if c != key)
        self.run("INSERT INTO %s(%s) VALUES(%s) ON CONFLICT(%s) DO UPDATE SET %s" % (table, ",".join(cols), ",".join("?" * len(cols)), key, upd), tuple(row[c] for c in cols))

checks = {}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    store = SQLiteStore(os.path.join(tmp, "t.db"))
    for ddl in EngineeringPlatform.schema() + EngineeringService.schema():
        store.run(ddl)
    try:
        from app.engineering.integrations import EngineeringIntegrations as I
    except ImportError:
        import app.engineering.integrations as im
        I = next(v for k, v in vars(im).items() if isinstance(v, type) and hasattr(v, "schema") and "Integration" in k)
    for ddl in I.schema():
        store.run(ddl)
    svc = EngineeringService(store)
    get = lambda route, uid="u1", **q: svc.get(route, {k: [str(v)] for k, v in q.items()}, uid)[0]
    def walk(route, **q):
        out, cur = [], None
        while True:
            page = get(route, **q, **({"cursor": cur} if cur else {}))
            key = "errors" if "errors" in page else "events"
            out += page[key]; cur = page.get("nextCursor")
            if not cur: return out, page

    # Error knowledge: 75 errors, 15 resolved, searchable
    for i in range(75):
        store.run("INSERT INTO engineering_error_knowledge(id,user_id,fingerprint,title,sample,resolved,last_seen_at) VALUES(?,?,?,?,?,?,?)",
                  ("e%03d" % i, "u1", "fp%d" % i, ("SVAS timeout %d" if i % 3 == 0 else "LOS 500 %d") % i, json.dumps({"url": "https://uat/x/%d" % i}),
                   1 if i % 5 == 0 else 0, "2026-09-30T10:%02d:%02d+07:00" % (i // 60, i % 60)))
    first = get("/api/engineering/errors", limit=30)
    checks["Errors: page of 30 + totals"] = len(first["errors"]) == 30 and first["hasMore"] and first["counts"] == {"all": 75, "open": 60, "resolved": 15}
    allrows, _ = walk("/api/engineering/errors", limit=30)
    checks["Errors: all pages, no duplicates, newest first"] = len(allrows) == 75 and len({r["id"] for r in allrows}) == 75 and allrows[0]["id"] == "e074"
    checks["Errors: sample decoded"] = isinstance(allrows[0]["sample"], dict)
    res, _ = walk("/api/engineering/errors", limit=7, state="resolved")
    checks["Errors: resolved filter"] = len(res) == 15 and all(r["resolved"] == 1 for r in res)
    svas = get("/api/engineering/errors", limit=200, q="svas")
    checks["Errors: search + totals follow search"] = len(svas["errors"]) == 25 and svas["counts"]["all"] == 25
    checks["Errors: legacy full response without limit"] = "counts" not in get("/api/engineering/errors") and len(get("/api/engineering/errors")["errors"]) == 75

    # Audit + queue events
    for i in range(65):
        store.run("INSERT INTO engineering_audit(id,user_id,action,resource_type,resource_id,detail,created_at) VALUES(?,?,?,?,?,?,?)",
                  ("a%03d" % i, "u1", "act", "x", "y", "{}", "2026-09-30T11:%02d:%02d+07:00" % (i // 60, i % 60)))
    audit, last = walk("/api/audit", limit=25)
    checks["Audit: paged, complete, decoded"] = len(audit) == 65 and len({r["id"] for r in audit}) == 65 and isinstance(audit[0]["detail"], dict)
    info = store.all("PRAGMA table_info(message_queue_events)")
    for i in range(42):
        row = {c["name"]: ("x" if c["notnull"] else None) for c in info}; row.update({"id": "q%03d" % i, "user_id": "u1", "created_at": "2026-09-30T12:00:%02d+07:00" % i, "headers": "{}"})
        store.run("INSERT INTO message_queue_events(%s) VALUES(%s)" % (",".join(row), ",".join("?" * len(row))), tuple(row.values()))
    qe, _ = walk("/api/engineering/message-queues/events", limit=20)
    checks["Queue events: paged, complete"] = len(qe) == 42 and qe[0]["id"] == "q041"
    checks["Other users see nothing"] = get("/api/engineering/errors", "u2", limit=50)["counts"]["all"] == 0 and not get("/api/audit", "u2", limit=5)["events"]

    # Traces: search filters, detail with exchange, prune
    post = lambda d: svc.platform.post("/api/engineering/traces", d, "u1")
    post({"id": "slow", "name": "POST https://uat-svas/insurance-loan/get", "status": "completed", "durationMs": 2777, "startedAt": RECENT0,
          "spans": [{"kind": "exchange", "name": "HTTP exchange", "input": {"method": "POST", "url": "https://uat-svas/insurance-loan/get", "headers": {"Authorization": "••••••"}, "body": "{\"a\":1}"},
                     "output": {"status": 200, "headers": {"Content-Type": "application/json"}, "body": "{\"ok\":true}"}},
                    {"kind": "network", "name": "Hop 1", "durationMs": 2700, "output": {"dnsMs": 5, "ttfbMs": 2600}}]})
    post({"id": "fast", "name": "GET https://los-product/api/products", "status": "completed", "durationMs": 120, "startedAt": RECENT1})
    post({"id": "old", "name": "GET https://old/api", "status": "error", "durationMs": 50, "startedAt": "2020-01-01T00:00:00+07:00"})
    t = lambda **q: get("/api/engineering/traces", limit=50, **q)
    checks["Trace search by URL text"] = [r["id"] for r in t(q="insurance")["traces"]] == ["slow"]
    checks["Trace filter by method"] = [r["id"] for r in t(method="GET")["traces"]] == ["fast", "old"]
    checks["Trace filter slower than"] = [r["id"] for r in t(minMs=1000)["traces"]] == ["slow"]
    checks["Trace filter since (UTC input vs local stamps)"] = "old" not in [r["id"] for r in t(since="2026-01-01T00:00:00Z")["traces"]]
    checks["Trace totals follow the search"] = t(method="GET")["counts"] == {"all": 2, "error": 1, "ok": 1}
    d = get("/api/engineering/traces/detail", id="slow")
    checks["Trace detail: stored request/response + timing spans"] = (d["exchange"]["request"]["body"] == "{\"a\":1}" and d["exchange"]["response"]["status"] == 200
        and [s["name"] for s in d["spans"]] == ["Hop 1"] and d["spans"][0]["output"]["ttfbMs"] == 2600)
    checks["Trace detail is per user"] = svc.get("/api/engineering/traces/detail", {"id": ["slow"]}, "u2")[1] == 404
    r = svc.platform.post("/api/engineering/traces/prune", {"olderThanDays": 30}, "u1")[0]
    checks["Prune older than 30 days removes only the old trace (and its spans)"] = r["deleted"] == 1 and [x["id"] for x in t()["traces"]] == ["fast", "slow"]
    r = svc.platform.post("/api/engineering/traces/prune", {"olderThanDays": "all"}, "u1")[0]
    checks["Prune all"] = r["deleted"] == 2 and not t()["traces"] and not store.all("SELECT * FROM execution_spans")
for k, v in checks.items():
    print(("ok   " if v else "FAIL ") + k)
print(("OK" if all(checks.values()) else "FAIL") + ": %d/%d list paging checks" % (sum(map(bool, checks.values())), len(checks)))
sys.exit(0 if all(checks.values()) else 1)
