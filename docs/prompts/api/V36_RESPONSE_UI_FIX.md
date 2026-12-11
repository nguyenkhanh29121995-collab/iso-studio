# V36 Response UI Fix

Scope is intentionally limited to response tooling and preserves prior Ctrl+A/editor, Chai-compatible assertions, response controls, and P0-P7 behavior.

## Changes

- AI Debug output is rendered as safe rich Markdown instead of a raw Markdown text block. Fenced code uses syntax colors.
- AI Test Generator remains editable but now uses a syntax-highlight mirror behind the textarea. Selection stays single-layered and does not regress the Ctrl+A fix.
- Timing view was redesigned into contained sections. It no longer uses the globally sticky `.side-head` inside the response scroller, which removed the Connection overlap/bleed issue.
- Timing connection metadata is flattened into key/value rows and uses semantic token colors for keys, strings, numbers, booleans, and null values.
- The response helper re-renders Timing after the legacy/runtime handler, so a stale production runtime cannot restore the old layout.

## Regression checks

- `tests/check_v36_response_ui.py`: 8/8 PASS
- `tests/check_p0_p7_consolidated.py`: 32/32 PASS
- `tests/check_response_controls_recovery.py`: 7/7 PASS
- `tests/check_script_editor_focus_selection.py`: 9/9 PASS
- `tests/check_script_editor_viewport.py`: 7/7 PASS
- `tests/check_v35_response_runtime.py`: PASS
