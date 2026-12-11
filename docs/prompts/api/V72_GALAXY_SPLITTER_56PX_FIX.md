# V72 — Galaxy background + 56px response collapse fix

## Galaxy / Orbit 3D
- Increased galaxy/star visibility slightly without making the background overpower the workspace.
- Added three subtle CSS-rendered planets and a large orbital ring to make the scene read more clearly as a financial/orbital system.
- Increased autonomous motion speed for galaxy, stars and orbital layers.
- Removed cursor-driven galaxy parallax and cursor-to-constellation drawing. Pointer movement no longer mutates sky CSS variables or sends mouse redraw messages to the sky worker.
- Kept animation time-driven and GPU-friendly; the canvas constellation remains off-main-thread when OffscreenCanvas is available.

## Response splitter / collapsed 56px state
- Changed the collapsed response pane to an explicit 56px fixed height.
- Removed the previous early `header + 40px` snap threshold that could jump the layout before the pointer reached the real collapsed floor.
- Collapse now commits only at the real 56px header floor (2px tolerance).
- During collapse commit, the request pane keeps the exact final drag geometry for one frame before flex layout resumes, preventing the visible upward jump.
- Applied the same logic to both the standalone `postman-clone.html` runtime and the React-extracted `workspaceRuntime.js`.

## Validation
- `node --check` passed for `theme-orbit.js`, `theme-orbit-sky-worker.js`, and `workspaceRuntime.js`.
- Full frontend build could not be completed in this environment because the uploaded archive does not contain `node_modules`; dependency installation timed out. No dependency files were added to the package.
