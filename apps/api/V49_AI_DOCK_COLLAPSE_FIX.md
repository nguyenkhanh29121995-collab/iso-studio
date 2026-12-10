# V49 — true AI Dock collapse from the request/response splitter

## Root cause

V48 fixed splitter direction and drag ownership, but it intentionally used a hard response-pane minimum while an AI dock was open:

```js
MIN_RESPONSE_HEIGHT = Math.max(120, resHeadH)
```

That made the normal header-only response state unreachable whenever `#aewTestDock` existed. The drag could shrink to the minimum, but it could never cross into the existing `.pane-res.collapsed` / `.main.res-collapsed` state. Because the AI dock lives inside `.pane-res`, its own header/content therefore remained visible in the residual height.

The issue was not a missing CSS height override. It was a state-machine problem: OPEN resize and COLLAPSED were treated as one continuous minimum-clamped state.

## Fix

V49 keeps the V48 pointer-event and direction logic and adds a separate collapse transition:

1. Resize remains linear from the current response height.
2. A 40px threshold above the response header is used only as a snap zone.
3. Entering the snap zone sets the live response height to the real header height.
4. On pointer release, the AI dock shell is torn down and the response pane enters the same `.collapsed` state used when no AI tool is open.
5. The request-pane height from before the collapse is retained as `_aiDockRestoreRequestPaneHeight`.
6. Clicking AI Tests / AI Debug / Diff after collapse reopens the response pane first, restores that split, then recreates the selected dock tool.

This separates:

- **dock collapse by splitter** — preserve the selected tool context for reopening;
- **dock close with X / Escape** — clear the collapsed selection and focus the toolbar button.

## Stored Responses / overflow

The React compatibility CSS contained a later duplicate rule that reintroduced:

```css
.pane-res.dragging { overflow: visible; }
```

That contradicted the V48 root fix. V49 changes the later rule to `overflow:hidden` as well, so Stored Responses cannot paint outside the response pane during the collapse gesture.

## Preserved behavior

- Downward drag still decreases `pane-res`.
- Upward drag still increases `pane-res`.
- Pointer capture and single cleanup lifecycle are unchanged.
- No fixed AI-dock height is introduced.
- The 120px minimum for the request pane is preserved on upward expansion.
- Timing, response viewer, Stored Responses, AI Tests, AI Debug and Diff implementations are unchanged apart from dock lifecycle.
