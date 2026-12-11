# P6 — Observability, Retention & Diagnostics

P6 adds bounded operational telemetry and lifecycle maintenance without placing
metrics persistence on the interactive request critical path.

## Runtime telemetry

`app/services/observability_runtime.py` keeps bounded in-memory metric windows and
reports `count`, `avg`, `min`, `max`, `p50`, `p95`, and `p99`.

Current measurements include:

- `request.queue_wait_ms`
- `request.worker_ms`
- `request.remote_ms`
- `network.dns_ms`
- `network.connect_ms`
- `network.ttfb_ms`
- `network.download_ms`
- `db.read_ms`
- `db.write_ms`
- `db.write_many_ms`
- `persistence.queue_wait_ms`
- `persistence.worker_ms`
- `persistence.side_effect_ms`
- `ai.queue_wait_ms`
- `ai.worker_ms`
- `retention.run_ms`

Recent runtime events are bounded and reject known sensitive fields rather than
recording request bodies, authorization headers, cookies, tokens, or passwords.

Configuration:

```text
API_WORKSPACE_OBS_SAMPLES=5000
API_WORKSPACE_OBS_EVENTS=500
```

## APIs

### GET `/api/observability?hours=24`

Returns:

- current-process percentile telemetry;
- recent sanitized request events;
- persisted workspace request metrics for the selected time window;
- p50/p95/p99 per request;
- retention status.

The endpoint requires a normal authenticated session.

### POST `/api/maintenance/retention/run`

Admin-only manual retention run. The automatic worker also performs cleanup in
the background.

## Retention

Default operational retention:

| Data | Default |
|---|---:|
| Request history | 30 days |
| Metrics samples | 14 days |
| Access log | 7 days |
| Execution traces/spans | 14 days |
| Workflow debug snapshots | 14 days |
| Engineering audit | 30 days |
| Monitor events | 30 days |
| Diagnostic ZIP files | newest 10 / max 30 days |
| Recovery files | newest 20 / max 14 days |

The worker starts after startup settles and then runs every 30 minutes by default.
Cleanup failures are non-fatal.

```text
API_WORKSPACE_RETENTION_INTERVAL_SECONDS=1800
API_WORKSPACE_RETENTION_HISTORY_DAYS=30
API_WORKSPACE_RETENTION_METRICS_SAMPLES_DAYS=14
API_WORKSPACE_RETENTION_ACCESS_LOG_DAYS=7
API_WORKSPACE_RETENTION_EXECUTION_TRACES_DAYS=14
API_WORKSPACE_RETENTION_WORKFLOW_DEBUG_SNAPSHOTS_DAYS=14
```

Execution spans are deleted before their expired parent traces so cleanup does
not create orphan spans.

## Diagnostic bundle v2

`/api/diagnostics/export` now contains:

```text
manifest.json
system.json
application.json
database.json
runtime.json
observability.json
retention.json
logs/*.log
```

The bundle includes database integrity, migration state, selected row counts,
executor saturation, current percentile telemetry and retention status.

Log files are tail-bounded (1 MiB per file by default) and redacted before being
written to the ZIP.

```text
API_WORKSPACE_DIAGNOSTIC_LOG_BYTES=1048576
```

No request bodies or secret-vault values are intentionally added to runtime
observability.

## SLA analysis

The new metrics make it possible to separate latency into:

```text
queue wait
  + DNS
  + TCP/TLS connection
  + TTFB
  + response download
  + request worker overhead
  + async persistence
```

This allows P7 soak/load tests to establish p50/p95/p99 baselines and identify
whether future regressions come from the target API, local DB, worker saturation,
AI providers, or UI-side delivery.
