# V46 — Response splitter / AI dock layout fix

## Symptom
When **AI Debug**, **AI Tests**, or **Diff** was open, dragging the horizontal splitter between the request and response panes could shrink only the response pane while the request pane stayed pinned. This left a large blank area in the workspace and made the response/tool layout appear detached from the splitter.

## Root cause
The AI dock can temporarily add `.main.aew-dock-max`, whose CSS pins `.pane-req` to `112px` using `!important` for `height`, `min-height`, and `flex`.

The horizontal splitter runtime simultaneously tried to resize `.pane-req` with ordinary inline styles. The `!important` dock rule won, so only `.pane-res` followed the drag. The two pane heights no longer consumed the same fixed workspace height, producing the blank region.

## Fix
When a real horizontal splitter drag starts while `aew-dock-max` is active:

1. Snapshot the current request/response pixel heights.
2. Pin both panes to those exact pixels so there is no visual jump.
3. Release `aew-dock-max` and reset the dock expand control state.
4. Re-anchor the drag at the current pointer position.
5. Continue the normal splitter algorithm so request and response panes resize as a coupled pair.

The forced dock expansion is not removed on plain `mousedown`; it is released only after the drag threshold is crossed, so clicking the splitter without dragging does not alter the layout.

## Files changed
- `frontend/src/runtime/workspaceRuntime.js`
- `frontend-dist/assets/index-v44.js` (runtime bundle patched so the packaged app works immediately without requiring a rebuild)
