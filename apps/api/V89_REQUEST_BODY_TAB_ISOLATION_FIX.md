# V89 — Request Body Tab Isolation Fix

## Fixed

When several request tabs were open, a body-editor event could resolve its target through the globally active tab. A late input/blur/paste/undo event from the previous editor could therefore update the request that had just become active.

## Changes

- Each raw body editor is tagged with its owning request tab (`data-tab-id`).
- Body input, paste, blur, undo/redo, fold/unfold and JSON normalization use the editor owner instead of blindly using the globally active tab.
- Repaint is blocked when the editor DOM belongs to a different tab.
- The current body editor is flushed before a tab-driven render/duplicate operation.
- Dirty state can be assigned to the actual owner tab.
- `frontend-dist/request-body-tab-isolation.js` protects the already-compiled v88 bundle from stale body-editor events, so the fix works without requiring the frontend to be rebuilt first.

## Regression target

Opening Request A and Request B must keep independent body values when typing, Ctrl+A/Ctrl+V, beautifying, undo/redo, folding, duplicating, and switching rapidly between tabs.
