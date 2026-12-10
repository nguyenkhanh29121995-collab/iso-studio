# P3 — Frontend Stability & React Ownership

P3 reduces the hybrid React/jQuery failure modes that caused hard-refresh regressions, disappearing Pro controls, duplicate event handlers, and unnecessary main-thread DOM work.

## Changes

- `Diff`, `AI Debug`, and `AI Tests` are React-owned controls in `RequestWorkspace.tsx`. The React source calls the stable `window.__AEW_PRO_ACTIONS__` bridge directly.
- The production compatibility helper binds directly to the static buttons only when the current prebuilt bundle does not yet contain the React-owned marker. This prevents double invocation after a future Vite rebuild.
- Removed the full-document `MutationObserver` and 1.2-second polling loop from `request-pro-next.js`.
- Schema/OAuth enhancement observes only `#reqPanel`; response snapshotting observes only `#resPanel` and `#resStat` and is microtask-coalesced.
- Added a duplicate-load guard so accidentally loading the helper twice cannot register duplicate listeners.
- Runtime lifecycle cleanup no longer calls blanket `$(document).off()` / `$(window).off()`. It snapshots pre-existing jQuery handlers at mount and removes only handlers introduced by that runtime instance.
- The shipped production bundle was hardened to remove its legacy blanket jQuery cleanup calls until the next normal frontend rebuild picks up the source lifecycle implementation.

## Why

The previous whole-document observer woke up for unrelated UI changes and the periodic observer repeated the work even when nothing changed. Blanket jQuery cleanup could also remove handlers owned by React integrations or independent runtime modules. Both patterns were major sources of F5/rerender regressions.

## Compatibility

The current prebuilt frontend still uses the compatibility bridge because a full Vite rebuild is not available in this environment. The source tree is now prepared so the next normal frontend build makes the Pro toolbar React-owned without duplicate helper bindings.
