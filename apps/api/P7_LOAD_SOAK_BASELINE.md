# P7 — Load, concurrency, soak and performance baseline

P7 makes the P0–P6 optimizations measurable and regression-testable.

## What was added

- `app/services/performance_baseline.py`
  - evaluates p95 runtime telemetry against configurable production gates;
  - checks request/persistence/AI rejection ratios;
  - recommends executor/pool sizing from CPU count and active storage engine.
- `tools/perf_baseline.py`
  - repeatable bounded-executor load test;
  - persistence saturation test;
  - SQLite WAL read/write contention test;
  - short or long soak test with thread and memory-leak indicators;
  - JSON report output and non-zero CI exit code when hard gates fail.
- `GET /api/performance/baseline`
  - current runtime gate status;
  - request/persistence/AI executor state;
  - DB concurrency state;
  - machine/storage-specific sizing recommendation.
- PostgreSQL pool telemetry:
  - `db.pool_wait_ms` p50/p95/p99;
  - `db.pool_exhausted` counter;
  - pool max/created/idle/in-use estimate in runtime health.

## Running the baseline

Quick local check:

```bash
python tools/perf_baseline.py --json performance-baseline.json
```

Longer soak:

```bash
python tools/perf_baseline.py \
  --workers 16 --queue 64 --tasks 200 --rounds 10 \
  --task-ms 20 --sqlite-seconds 10 --soak-seconds 300 \
  --json performance-soak.json
```

Windows PowerShell is equivalent with `py`:

```powershell
py .\tools\perf_baseline.py --json performance-baseline.json
```

`--no-gate` records a benchmark without failing the process.

## Default production gates

- request queue p95: <= 50 ms
- DB read p95: <= 50 ms
- DB write p95: <= 100 ms
- persistence queue p95: <= 250 ms
- AI queue p95: <= 1000 ms
- executor rejection ratio: <= 1%

Override with environment variables, for example:

```text
API_WORKSPACE_GATE_REQUEST_QUEUE_P95_MS=75
API_WORKSPACE_GATE_DB_READ_P95_MS=80
API_WORKSPACE_GATE_DB_WRITE_P95_MS=150
API_WORKSPACE_GATE_REJECTED_RATIO=0.02
```

The remote API's own latency is intentionally not treated as an application failure. The gate focuses on queueing, local processing, DB contention, saturation and leak signals that the application controls.

## Production interpretation

A healthy interactive workload should normally have near-zero request queue wait. Rising `request.queue_wait_ms` means the executor is saturated. PostgreSQL `db.pool_wait_ms` should normally remain near zero; sustained growth means the pool or DB server is undersized. SQLite is intentionally configured as one WAL writer plus thread-local readers, so write serialization alone is not considered a defect.

For a release candidate, run the tool on the same Windows/macOS class of machines you intend to support and keep the resulting JSON as the release baseline. Compare future builds against that file in CI or your release checklist.
