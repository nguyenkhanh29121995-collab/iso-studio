# V98 Runtime scalability (items 6–12)

This release extends the V97 performance foundation while preserving existing UI/UX behavior.

6. Unified execution lifecycle
   - Interactive sends now get a stable `executionId` and lifecycle metadata (`tabId`, `requestId`, start/finish timestamps).
   - Collection Runner creates an `executionRootId`; every attempt is tagged with a deterministic child execution id.
   - Console entries carry execution/run/request identity so Send, Runner, History and diagnostics can be correlated.

7. Cancellation
   - Interactive Send uses an `AbortController` as the owner of cancellation while retaining the existing jqXHR + backend `/api/cancel` path.
   - Runner results show **Stop run** while running and call the existing `/api/run-stop/{id}` backend endpoint.

8. Execution tracing
   - `window.__AEW_RUNTIME_V8__` maintains a bounded execution registry and emits `aew:execution:begin|finish|cancel` events.
   - Console detail shows the execution id / run id when available.

9. History pagination + detail LRU
   - `/api/history` supports `limit` and `before` cursor pagination (100 initial, max 500/page).
   - Sidebar automatically loads older history near the bottom and also exposes a Load older history action.
   - Full history snapshots are cached in a 40-entry LRU so reopening a recent response does not refetch it.

10. Query/index tuning
   - Keeps the existing per-user created-at index and adds user+URL+created-at and user+method+created-at indexes.
   - Pagination uses `created_at < cursor` instead of growing OFFSET scans.

11. Console retention
   - Backend already bounds live console memory by both 200 entries and 60 MB.
   - Frontend now uses a bounded 300-row view and prunes detached full-body cache objects as rows age out.

12. Lazy Monaco / editor policy
   - Code Laboratory was already lazy-mounted; V98 keeps Monaco out of startup and adds intent-only idle prewarm signaling.
   - Hidden editor surfaces use browser containment/content-visibility so they do not participate in layout/paint.
   - React remains the owner of Monaco model/editor disposal to avoid corrupting active models.
