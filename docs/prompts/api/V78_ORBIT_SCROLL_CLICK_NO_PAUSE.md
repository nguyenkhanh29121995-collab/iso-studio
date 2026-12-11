# V78 — Orbit background no longer pauses on click or wheel

- Removed the wheel listener that marked the page busy.
- Normal click / blank-area click no longer pauses the orbit background.
- Kept pausing only for true heavy interactions: dragging, native drag-drop, modal-open, and resize.
- Reduced the post-drag pause tail from 300 ms to 140 ms so the sky resumes faster after splitter drags.
- Bumped asset cache to v78.
