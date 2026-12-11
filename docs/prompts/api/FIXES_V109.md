# V109 — tree guides in the collections sidebar

The collections sidebar now has Postman-style vertical lines. Each row draws a line under the caret of each
collection or folder that contains it. A line ends after the last child of its folder. The lines are pure CSS
(`::before` / `::after` on the row, behind the content, no clicks), so they need no extra DOM and stay correct
while dragging, searching and lazy rendering.

The colour follows the theme (`--fg3` at 32%). Override it with `--tree-guide` in a theme.

Test: `tests/check_tree_guides.py`. It checks that each line sits under its parent's caret, with one line per
ancestor.
