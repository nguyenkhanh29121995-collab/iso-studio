# V67 — Click "+N chars" to show the whole response line

The response viewer shows only the first 2,000 characters of a very long line (typical for JSON strings
that themselves contain escaped JSON, e.g. `pcb`, `pcbData`, `CBScoreResult`) and appends `+45,092 chars`,
to keep huge/minified payloads fast. Copy / Download always used the full body, but there was no way to read
the rest in the viewer.

Now the counter is a button (mouse or keyboard: Tab to it, Enter/Space): that line renders in full, in place,
with the same JSON colouring and search highlighting; the code box keeps its scroll position and the line
flashes briefly. Other long lines stay truncated until you open them. Expanded lines are remembered per
rendered text, so switching Pretty ↔ Raw ↔ Pretty keeps them; a new response starts collapsed again.

## Implementation
- Runtime `renderCode` (source, Classic UI and the built bundle `index-v44.js`): lines listed in the tab's
  `__codeExpanded` render in full; the set is part of the render-cache signature; the chip carries
  `data-expand-line`, `role="button"`, `tabindex="0"`, a tooltip.
- `ui-polish.js`: click / Enter handler marks the line and re-renders the body, restoring the scroll position.
  Fallback for a browser that still has the **old bundle cached** (assets are served `immutable` for a year):
  the helper takes the full line from the exact text the runtime rendered (`tab.__codeFor`), re-highlights it
  with the same token classes and patches the row in place — so it works even before the cache refreshes
  (expansion is then not remembered across view switches).

Test: `tests/check_v67_expand_long_line.py` 7/7. Cache key `ui-polish.js?v=v67`.
