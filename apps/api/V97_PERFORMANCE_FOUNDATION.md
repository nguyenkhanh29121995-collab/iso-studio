# V97 Performance Foundation

Implemented the first five runtime optimizations without removing the existing persistence path.

1. Per-tab editor isolation
   - Body, pre-request, post-response/tests and schema editors are tagged with the owning tab.
   - Stale DOM events from an editor being removed during a tab switch are stopped before they can mutate the new active tab.

2. Dirty-object incremental persistence
   - `/api/workspace/patch` updates UI state, the currently edited saved request, and the active environment without pruning unrelated workspace data.
   - UI changes enqueue a patch after 35 ms.
   - The original full `/api/workspace` save remains as a canonical fallback, delayed to at least 1.2 s so it is no longer on the critical path of every UI gesture.
   - Fast localStorage persistence from V95/V5 remains unchanged.

3. Render virtualization
   - History, collection/sidebar nodes, console rows and response-tree rows use browser-native `content-visibility:auto` and containment.
   - Off-screen rows are skipped by layout/paint while preserving existing DOM/event behavior.

4. Large response protection
   - Automatic synchronous JSON pretty formatting is disabled above 1 MB.
   - Responses above 5 MB are switched to Raw mode on first render to avoid blocking the main thread.
   - Users can still request Pretty explicitly.

5. Web Worker heavy operations
   - New `/aew-heavy-worker-v7.js` handles JSON pretty/parse, structural diff, schema generation and schema validation off the main thread.
   - Explicit Beautify for request JSON above 100 KB is worker-backed.

Compatibility: the legacy full-save path, current UI state model, History fixes, Console fixes and cURL beautify behavior remain in place.
