# V58 — JSON key/value contrast + Tree context-menu fix

## Fixed
- Request Body JSON: keys now use a distinct blue semantic color; strings, numbers, booleans and null each have distinct value colors.
- Response Body Pretty JSON: same semantic palette as the request editor.
- Response Tree: `.tkey` now uses the JSON-key color instead of generic white/foreground. Leaf values retain type-specific colors.
- Response Tree context menu now opens on **right-click only**. Normal left-click no longer triggers Copy JSONPath / Copy value menu.

## Performance
No new observer, animation, parser, or render loop was added. The JSON fix is CSS-variable/selector-only; the tree interaction fix narrows an existing event binding.
