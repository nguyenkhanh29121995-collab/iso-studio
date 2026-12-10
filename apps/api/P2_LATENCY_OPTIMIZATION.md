# P2 — Latency Optimization

P2 builds on the P0 correctness and P1 concurrency work. Its goal is to remove avoidable latency from the interactive request path without weakening durability or cancellation semantics.

## HTTP keep-alive reuse

Direct HTTP/HTTPS calls now use a small per-request-worker LRU connection cache. `http.client` connections are not shared across threads. This gives TCP/TLS reuse without cross-thread socket ownership.

A connection is never returned to the cache when:

- the response preview is truncated and unread bytes remain;
- either side asks for `Connection: close`;
- the request uses a proxy tunnel;
- cancellation or a network exception occurs.

The response timing payload includes `connectionReused`, and reused connections report `dnsMs=0` and `connectMs=0` for that hop.

Configuration:

```text
API_WORKSPACE_HTTP_POOL_PER_THREAD=8
```

## Persistence off the interactive critical path

For `/api/send/start`, network completion + schema validation now produces the UI result first. History and `last response` persistence is queued on a bounded persistence executor afterwards.

Configuration:

```text
API_WORKSPACE_PERSIST_WORKERS=2
API_WORKSPACE_PERSIST_QUEUE=256
```

If the persistence queue is completely saturated, user-visible history falls back to synchronous persistence instead of being silently dropped. Engineering trace/error capture is best-effort and may be dropped under that extreme overload rather than extending API latency.

Synchronous runner/workflow callers keep their original immediate-persistence semantics.

## Large response preview guard

The backend reads at most `maxResponseBytes + 1` bytes into the interactive preview. A truncated response:

- is marked `truncated=true`;
- includes `contentLength` when supplied by the server;
- includes `wirePreviewSize` and `previewLimit`;
- closes the connection so unread bytes can never poison a keep-alive socket;
- does not attempt to decompress an incomplete gzip/deflate stream.

## Runtime telemetry

`/api/product/health` now exposes the request executor, persistence executor, and HTTP pool runtime snapshots. Interactive results include `performance.queueWaitMs`, `performance.resultReadyMs`, and persistence state.
