# P0 Correctness Hardening

This release implements the P0 items from `FULL_SOURCE_AUDIT_OPTIMIZATION_PLAN.md` without starting the larger P1 executor/database-pool refactor.

## 1. PostgreSQL transaction correctness

The legacy store keeps PostgreSQL in autocommit mode for ordinary one-statement CRUD. Previously `Store.transaction()` called `commit()` / `rollback()` while autocommit was still enabled, so a multi-statement block was not guaranteed to be atomic.

`Store.transaction()` now:

1. acquires the existing store lock;
2. remembers the current PostgreSQL autocommit state;
3. disables autocommit before the first statement in the outer transaction;
4. commits once on success or rolls back once on failure;
5. compensates the RAM cache on rollback;
6. restores the original autocommit state after the transaction ends;
7. keeps nested `transaction()` calls inside the outer transaction.

SQLite behavior is unchanged.

## 2. Migration safety

Migration startup now validates that migration versions are ordered, unique, contiguous and start at version 1.

Existing migration rows with a non-`SUCCESS` execution status stop startup instead of being silently ignored.

The legacy v1 checksum compatibility behavior remains so databases created by historical builds still start, but explicit migrations v2+ keep strict checksum validation.

Additive `ALTER TABLE` migrations now ignore only a real duplicate-column error. Syntax errors, permission errors and other database failures are no longer swallowed and falsely recorded as successful migrations.

## 3. Request resource guard

The current app still uses one daemon worker per interactive `/api/send/start` request. P1 will replace this with a bounded executor. As a P0 safety guard, simultaneous outbound request execution is now capped.

Default:

```text
API_WORKSPACE_MAX_ACTIVE_REQUESTS=32
```

When all slots are occupied, new requests receive HTTP 429 with:

```json
{
  "code": "REQUEST_CAPACITY_EXCEEDED",
  "capacity": {
    "active": 32,
    "limit": 32,
    "available": 0
  }
}
```

The slot is always released on success, error, cancellation path completion, or thread-start failure. The synchronous `/api/send` endpoint uses the same admission guard.

## 4. Regression coverage

Added `tests/check_p0_correctness.py` covering:

- PostgreSQL commit atomicity;
- PostgreSQL rollback atomicity;
- nested transaction behavior;
- legacy migration checksum compatibility;
- migration-plan validation;
- bounded request capacity.

P1 is intentionally not included in this release. The next step is a bounded `RequestExecutor`, PostgreSQL connection pooling, and improved SQLite read/write concurrency.
