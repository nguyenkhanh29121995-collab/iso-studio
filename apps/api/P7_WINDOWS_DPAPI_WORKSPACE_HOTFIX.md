# P7 Windows DPAPI + Workspace/Recovery performance hotfix

## Root cause

The P5 secret hardening moved long-lived request credentials into the OS vault. On Windows fallback mode, every `vault.set()` created its own `_WindowsDpapiStore` instance and each instance had its own lock. Large workspace/recovery saves therefore performed many concurrent read/protect/write/rename cycles against the same fixed `secure-secrets.dpapi.json.tmp` file.

This caused both:

- `WinError 32` during `os.replace(...tmp, secure-secrets.dpapi.json)`; and
- 5–10 second `/api/workspace` and `/api/recovery/session` calls for larger workspaces.

## Fixes

- one process-wide DPAPI lock shared by every store instance;
- a Windows inter-process lock file for two app processes using the same data directory;
- unique temporary files instead of one shared `.tmp` name;
- bounded retry for Windows sharing violations (`winerror` 5/32);
- `SecretStorageService` process singleton with a plaintext-in-memory cache (never persisted plaintext);
- sticky keyring failure state so an unavailable keyring backend is not retried once per secret;
- batch `set_many`, `get_many`, and `delete_many` APIs;
- one secret batch per entire workspace/recovery payload instead of one operation per field;
- deduplicated secret accounts shared by a saved request and its open tab;
- full-workspace batch hydration instead of one DPAPI file read per request/secret;
- `copy.deepcopy` for workspace/request cloning instead of JSON encode/decode cloning;
- stale workspace saves are rejected before secret-vault work;
- recovery saves are serialized per user/session and stale sequence numbers are rejected before DPAPI/file work;
- source runtime coalesces overlapping recovery snapshot requests.

## Operational timings

The endpoints now return server-side timing fields:

- `GET/POST /api/workspace`: `serverMs`
- `GET /api/recovery/session`: `serverMs`
- `POST /api/recovery/session`: `serverMs`, `secureMs`

P6 observability also records:

- `workspace.load_ms`
- `workspace.save_ms`
- `recovery.load_ms`
- `recovery.secure_ms`
- `recovery.save_ms`

## Synthetic secret-path benchmark

With 1,000 request definitions in the test payload and an in-memory batch vault:

- secure workspace: ~15 ms
- hydrate workspace: ~16 ms

The benchmark isolates payload traversal/batching from disk/database latency; Windows DPAPI itself will add platform-specific cost, but the old O(number-of-secrets) file rewrite pattern is removed.
