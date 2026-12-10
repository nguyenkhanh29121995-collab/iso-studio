#!/usr/bin/env python3
"""Trace explorer paging (GET /api/engineering/traces): pages of `limit`, keyset cursor with no gaps or
duplicates even when new traces arrive between pages, server-side status filter, totals per status,
user isolation. Runs against a real SQLite store."""
import json, pathlib, sys, tempfile, os
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
checks = {}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    import sqlite3
    from app.engineering.service import EngineeringService

    class SQLiteStore:
        """Minimal store with the three methods the engineering services use (all / run / upsert)."""
        kind = "sqlite"
        def __init__(self, path):
            self.db = sqlite3.connect(path, check_same_thread=False); self.db.row_factory = sqlite3.Row
        def all(self, sql, params=()):
            return [dict(r) for r in self.db.execute(sql, params).fetchall()]
        def run(self, sql, params=(), **_):
            self.db.execute(sql, params); self.db.commit()
        def upsert(self, table, key, row):
            cols = list(row); ph = ",".join("?" * len(cols))
            upd = ",".join("%s=excluded.%s" % (c, c) for c in cols if c != key)
            self.run("INSERT INTO %s(%s) VALUES(%s) ON CONFLICT(%s) DO UPDATE SET %s" % (table, ",".join(cols), ph, key, upd),
                     tuple(row[c] for c in cols))
    store = SQLiteStore(os.path.join(tmp, "t.db"))
    from app.engineering.platform import EngineeringPlatform
    for ddl in EngineeringPlatform.schema() + EngineeringService.schema():
        store.run(ddl)
    svc = EngineeringService(store)
    for i in range(130):   # 130 traces, same second for pairs → exercises the id tie-breaker
        svc.platform.post("/api/engineering/traces", {"id": "t%03d" % i, "name": "GET /x/%d" % i,
            "status": "error" if i % 5 == 0 else "completed", "startedAt": "2026-09-30T10:%02d:%02d" % (i // 120, (i // 2) % 60)}, "u1")
    svc.platform.post("/api/engineering/traces", {"id": "other", "name": "GET /secret", "status": "completed"}, "u2")
    get = lambda **q: svc.get("/api/engineering/traces", {k: [str(v)] for k, v in q.items()}, "u1")[0]
    first = get(limit=50)
    checks["First page has 50 rows and a cursor"] = len(first["traces"]) == 50 and first["hasMore"] and first["nextCursor"]
    checks["Totals per status"] = first["counts"] == {"all": 130, "error": 26, "ok": 104}
    # a new trace arrives between pages: must not shift or duplicate the next page
    svc.platform.post("/api/engineering/traces", {"id": "zz-new", "name": "GET /new", "status": "completed", "startedAt": "2026-09-30T23:59:59"}, "u1")
    seen, cursor, pages = [r["id"] for r in first["traces"]], first["nextCursor"], 1
    while cursor:
        page = get(limit=50, cursor=cursor); pages += 1
        seen += [r["id"] for r in page["traces"]]; cursor = page["nextCursor"]
    checks["Paging walks every older trace exactly once"] = pages == 3 and len(seen) == 130 and len(set(seen)) == 130 and "zz-new" not in seen
    checks["Newest first"] = seen[0] == "t129" and seen[-1] in ("t000", "t001")
    errs = get(limit=10, status="error")
    checks["Server-side error filter"] = len(errs["traces"]) == 10 and all(r["status"] == "error" for r in errs["traces"]) and errs["hasMore"]
    ok_all, cur = [], None
    while True:
        p = get(limit=40, status="ok", **({"cursor": cur} if cur else {})); ok_all += p["traces"]; cur = p["nextCursor"]
        if not cur: break
    checks["Completed filter pages through all completed"] = len(ok_all) == 105 and all(r["status"] == "completed" for r in ok_all)
    checks["Other users' traces never included"] = all(r["id"] != "other" for r in ok_all) and get(limit=200)["counts"]["all"] == 131
    checks["Limit is clamped"] = len(get(limit=100000)["traces"]) == 131 and len(get(limit=0)["traces"]) == 1
for k, v in checks.items():
    print(("ok   " if v else "FAIL ") + k)
print(("OK" if all(checks.values()) else "FAIL") + ": %d/%d trace paging checks" % (sum(map(bool, checks.values())), len(checks)))
sys.exit(0 if all(checks.values()) else 1)
