# P1 — Concurrency & DB Throughput

This release implements the P1 items from `FULL_SOURCE_AUDIT_OPTIMIZATION_PLAN.md` while preserving P0 correctness hardening.

## Request execution

Interactive API calls now use one process-wide bounded executor instead of one new thread per request.

Environment controls:

- `API_WORKSPACE_REQUEST_WORKERS` — worker count (default: `min(16, max(4, CPU*2))`)
- `API_WORKSPACE_REQUEST_QUEUE` — pending queue capacity (default: `64`)

When the executor is full, `/api/send/start` returns HTTP 429 with `REQUEST_CAPACITY_EXCEEDED` instead of creating unbounded threads.

Each request job transitions:

`queued -> running -> complete|error`

Requests from different tabs can execute concurrently and do not wait for previous requests to finish.

## PostgreSQL concurrency

Runtime CRUD no longer shares one PostgreSQL connection guarded by a global lock.

A lightweight bounded connection pool is used for runtime work. Transactions checkout one connection for their complete lifetime and transaction state is thread-local.

Environment controls:

- `API_WORKSPACE_PG_POOL_MAX` — maximum runtime PostgreSQL connections (default: `12`)
- `API_WORKSPACE_PG_POOL_TIMEOUT` — wait for an available pooled connection in seconds (default: `5`)

The startup/control connection remains reserved for schema migration and explicit storage migration operations.

## SQLite concurrency

SQLite remains a single-writer database, but P1 removes unnecessary read serialization:

- one SQLite connection per worker thread
- WAL mode enabled on each runtime connection
- concurrent readers do not wait behind a writer
- only mutations use the SQLite write lock
- compound transactions use `BEGIN IMMEDIATE`

Workspace tree load/save has its own narrow workspace lock so unrelated request history, response persistence and other reads are not serialized behind workspace saves.

## Transaction state

Transaction state and cache rollback state are now thread-local. Two request workers can hold independent PostgreSQL transactions concurrently without sharing `_in_tx` or `_tx_undo` globals.

## Regression coverage

`tests/check_p1_concurrency.py` verifies:

1. multiple request jobs execute in parallel
2. executor capacity is bounded
3. SQLite WAL readers continue while a writer transaction is open
4. PostgreSQL transactions use independent pooled connections per thread

P0 transaction/migration tests remain enabled.
