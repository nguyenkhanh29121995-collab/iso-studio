#!/usr/bin/env python3
"""V41 regression: a failed SQLite write must not leave the database locked.

Before V41, Store.run() did not roll back when a write failed. Python's sqlite3 opens an
implicit transaction before INSERT/UPDATE/DELETE, so a constraint error (seen in practice:
"could not store history: FOREIGN KEY constraint failed") left that transaction open on the
worker thread's connection. Every later write from any other thread then failed with
"database is locked" until the app was restarted.
"""
import sqlite3, sys, tempfile, threading, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import _legacy


def make_store():
    store = _legacy.Store.__new__(_legacy.Store)
    store.kind = "sqlite"
    store.lock = threading.RLock()
    store._sqlite_write_lock = threading.RLock()
    store._workspace_lock = threading.RLock()
    store._db_local = threading.local()
    store._bump = lambda table: None
    return store


def main():
    old = _legacy.SQLITE_FILE
    checks = {}
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        db = str(Path(td) / "workspace.db")
        _legacy.SQLITE_FILE = db
        seed = sqlite3.connect(db)
        seed.executescript("""PRAGMA journal_mode=WAL;
            CREATE TABLE parent(id TEXT PRIMARY KEY);
            CREATE TABLE child(id TEXT PRIMARY KEY, parent_id TEXT REFERENCES parent(id));""")
        seed.commit(); seed.close()
        store = make_store()
        try:
            failed = {}

            def worker():  # plays the persistence thread: FK violation on its own connection
                try:
                    store.run("PRAGMA foreign_keys=ON", (), cache_managed=True)
                    store.run("INSERT INTO child(id, parent_id) VALUES(?, ?)", ("c1", "missing"), cache_managed=True)
                except Exception as exc:  # expected
                    failed["error"] = str(exc)
                done.set(); stay.wait(5)   # keep the thread (and its connection) alive like a pool worker

            done, stay = threading.Event(), threading.Event()
            t = threading.Thread(target=worker, daemon=True); t.start(); done.wait(5)
            checks["the bad write fails with a constraint error"] = "FOREIGN KEY" in failed.get("error", "")

            other = make_store()   # a different request thread / connection
            started = time.perf_counter()
            try:
                other.run("INSERT INTO parent(id) VALUES(?)", ("p1",), cache_managed=True)
                ok = True
            except Exception as exc:
                ok = False; print("second write failed:", exc)
            elapsed = time.perf_counter() - started
            checks["another thread can still write immediately (no 'database is locked')"] = ok and elapsed < 1.0
            stay.set(); t.join(2)

            with sqlite3.connect(db) as c:
                checks["the good write is committed"] = c.execute("SELECT count(*) FROM parent").fetchone()[0] == 1
                checks["the failed write left nothing behind"] = c.execute("SELECT count(*) FROM child").fetchone()[0] == 0
        finally:
            _legacy.SQLITE_FILE = old
    for k, v in checks.items():
        print(("PASS " if v else "FAIL ") + k)
    if not all(checks.values()):
        raise SystemExit("Failed")
    print(f"V41 SQLite failed-write recovery: {len(checks)}/{len(checks)} PASS")


if __name__ == "__main__":
    main()
