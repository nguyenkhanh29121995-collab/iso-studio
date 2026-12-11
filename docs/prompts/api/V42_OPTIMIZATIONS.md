# V42 Optimizations

Base: V41. Four items, in the order agreed: database write safety, one Send path,
gzipped static assets, cached schema lookups.

## 1. Database write audit
Audited every direct `execute` / `executemany` outside `Store.run()` (migration copy,
user-database seeding, health checks, introspection): all of them already roll back or
are read-only. One gap remained: a failing **commit** left sqlite3's implicit transaction
open, which is the same "database is locked for every thread until restart" failure V41
fixed for failing statements. `run()` and `run_many()` now commit through
`Store._commit_or_rollback()`, which rolls back and re-raises.

## 2. Ctrl/Cmd+Enter behaves like clicking Send
It used to reach the runtime directly and skip the pre-send checks, so an invalid body
was sent by keyboard but blocked by mouse. The shortcut is now routed through the Send
button (ignored while typing in the tools dock, a modal or the Engineering Center).
Verified: invalid body blocked on both paths, valid body issues exactly one
`/api/send/start` on both paths.

## 3. Static assets are gzipped
The server sent everything uncompressed. Compressible types above 1 KB are now gzipped
when the client accepts it, with `Vary: Accept-Encoding` and a per (path, mtime, size)
cache so each file is compressed once.

| Asset | Before | After |
|---|---|---|
| main bundle | 930 KB | 279 KB |
| vendor chunk | 98 KB | 34 KB |
| request-pro-next.js | 73 KB | 21 KB |

Repeat requests are served from the compression cache (~1–2 ms). Barely noticeable on
localhost; it matters when the workspace is served to a team over a network.

## 4. Request schema lookups cached
Since V41 every Send of a saved request fetched `/api/schemas`. Results are now cached
per saved request for 30 s and dropped when the schema is saved; the Schema panel still
reads fresh. Three consecutive sends now make one lookup instead of three.

## Tests
`tests/check_v42_optimizations.py` — 12 checks (rollback helper, both Send paths,
gzip + cache headers and sizes, schema lookup count). All 31 scripts pass; UI sweep at
1500×950 and 1280×720 is clean.

## Still open
Build from source and fold the helper scripts into React; git + CI; bundle Monaco and
fonts for offline use; keyring fallback (without it the workspace is not persisted, and
history/last-response writes then fail with a foreign-key error); lazy-load the
Engineering Center; remove dead `commercial-1.0.js`; consolidate the 30+ patch notes.
