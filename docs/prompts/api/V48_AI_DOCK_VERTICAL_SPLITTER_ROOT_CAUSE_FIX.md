# V48 — AI Dock / pane-res vertical splitter root-cause fix

## Root causes found

### 1. Drag direction had been inverted only when the AI dock was open
The V47 splitter used `directedDelta = aiDockOpen ? -delta : delta` and then resized `pane-req` first. That makes a downward drag increase `pane-res`, which is the opposite of the geometry of a horizontal splitter that forms the top edge of `pane-res`.

V48 uses response height as the drag source-of-truth:

```js
const deltaY = currentY - startY;
let newResponseHeight = startResponseHeight - deltaY;
```

`pane-req` is then derived from the remaining available height.

### 2. AI dock ResizeObserver was fighting the user's drag
`dockLayout()` automatically added `.aew-dock-max` whenever the dock became shorter than 240px. `.aew-dock-max` applies an `!important` 112px height/flex value to `.pane-req`.

During a drag, changing `pane-res` triggers the dock ResizeObserver, which could immediately re-add `.aew-dock-max`. That caused a second layout writer to overwrite the splitter's live geometry, producing jitter, jumps and release/reset behaviour.

V48 introduces two explicit states:

- `.aew-row-resizing`: active only during the vertical splitter drag.
- `.aew-dock-user-sized`: set once the user manually sizes the split for the current dock session.

`dockLayout()` is not allowed to auto-max while either state is active. The state is removed when the AI dock is closed.

### 3. Stored Responses was allowed to paint outside a shrinking pane
The previous CSS explicitly changed `.pane-res.dragging` to `overflow: visible`. Near the lower limit, `#resPanel` / `#savedResPanel` could therefore render outside the actual `pane-res` box and visually occupy a large part of the workspace.

V48 keeps `pane-res` as the clipping boundary during drag:

```css
.pane-res.dragging { overflow: hidden; }
```

The AI response stack already uses `min-height: 0`. `#savedResPanel` is additionally constrained with `flex-shrink`, `min-height:0`, internal scrolling, and a bounded percentage of the response stack.

### 4. The old mouse drag helper attached document listeners per drag
The request/response splitter previously used delegated `mousedown` plus document-level `mousemove` / `mouseup`. V48 gives this splitter a dedicated Pointer Events implementation using `setPointerCapture()` and a single cleanup path for `pointerup`, `pointercancel`, and lost capture.

The live resize remains throttled to `requestAnimationFrame`, but the final pointer position is applied before persistence so a fast release cannot lose the last few pixels.

## Resize model in V48

For the request/response splitter:

```text
availableHeight = startRequestHeight + startResponseHeight
newResponseHeight = clamp(
  startResponseHeight - deltaY,
  minResponseHeight,
  availableHeight - minRequestHeight
)
newRequestHeight = availableHeight - newResponseHeight
```

When an AI dock is open, `pane-res` has a hard minimum of 120px and is not collapsed by this drag. In normal response mode, the existing response-header collapse behaviour is preserved.

Only the persisted per-tab `requestPaneHeight` remains after pointerup. Temporary inline `height`, `flex`, and `min-height` values on both panes are cleared first, preventing competing layout authorities from surviving the drag.

## Files updated

- `postman-clone.html`
- `frontend/src/runtime/workspaceRuntime.js`
- `frontend/src/styles/workspace.css`
- `frontend/public/request-pro-next.js`
- `frontend-dist/request-pro-next.js`
- `frontend-dist/assets/index-v44.js`
- `frontend-dist/assets/index-CncdmADt.css`

## Regression protections

The patch does not remove or replace AI Debugger, AI Tests, Diff, Timing, Stored Responses, Tests Editor, response viewer, or Workspace Settings logic. It only changes splitter ownership, drag state, dock auto-max arbitration, and response overflow constraints.
