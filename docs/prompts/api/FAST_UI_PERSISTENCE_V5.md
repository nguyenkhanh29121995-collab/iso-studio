# Fast UI persistence — V5

This revision preserves the existing workspace/database save flow while adding a synchronous local UI mirror so F5 cannot race the 250 ms autosave debounce or a slow full-workspace POST.

## Behavior

- Every `queueWorkspaceSave(...)` writes lightweight UI state to `localStorage` immediately, before the network debounce.
- Every `saveWorkspaceNow()` does the same before the normal database save starts.
- The normal `/api/workspace` persistence logic is unchanged and remains the durable source of truth.
- A successful database save clears the local mirror only if no newer UI revision was created while that save was in flight.
- On reload, any pending local UI mirror is overlaid after the database workspace is reconstructed, preventing an older DB response from undoing the most recent collapse/resize/tab selection.
- `pagehide` writes one final local mirror to cover direct refresh/window close paths.

## Mirrored UI state

- active tab index and per-tab request/response pane presentation state
- left sidebar width/collapsed state
- request/response table and nested column widths
- code panel width/language/settings
- selected left-side section
- left rail state
- flow order
- theme
- History collapsed/expanded groups
- Collection collapsed/expanded groups

Request data, collections, environments, scripts, and other workspace/business data continue to use the existing database save path; this change does not replace or weaken that logic.
