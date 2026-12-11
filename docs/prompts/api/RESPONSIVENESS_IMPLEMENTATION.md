# Non-blocking long-running operations

## Problem

An outbound HTTP request could remain open for a long time. The interactive request tab kept one `/api/send` browser request open for the full lifetime of that remote call. This made the desktop application feel serialized/unresponsive when a target API stalled.

## Changes

### Interactive Send API

Interactive sends now use a background-job protocol:

1. `POST /api/send/start` validates the authenticated session, stores a short-lived job record, starts a daemon worker, and returns `202` + `jobId` immediately.
2. The worker performs the existing `perform()` call and preserves the same validation, metrics, history, last-response and cookie semantics.
3. The UI polls `GET /api/send/job/{jobId}` every 250 ms while the job is running.
4. Cancel closes the outbound socket via the existing cancel token. A cancellation tombstone also handles the race where Cancel is clicked before the worker has registered its socket.
5. Finished request jobs expire after 15 minutes.

The existing `POST /api/send` endpoint remains available for workflow/runner compatibility.

### HTTP server concurrency

The embedded server now uses a `ResponsiveHTTPServer` subclass with:

- `daemon_threads = True`
- `block_on_close = False`
- `request_queue_size = 64`
- shorter `serve_forever()` poll interval

Long-running handler threads therefore do not block application shutdown or consume the entire accept backlog.

## Verification

A local test endpoint was made to sleep for six seconds. During that stalled outbound call:

- `/api/send/start` returned in ~2 ms.
- `/api/me` returned in ~1–3 ms while the remote request was still running.
- request-job polling returned immediately with `status=running`.
- cancelling before socket registration still completed the job with `Cancelled`.
