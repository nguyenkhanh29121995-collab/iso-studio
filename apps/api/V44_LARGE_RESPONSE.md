# V44 Large Response Rendering

Base: V43. One area: the response body view stopped being proportional to payload size.

## What was wrong
`renderCode` built four DOM nodes for every line, every time the Body tab was rendered,
with no cap and no reuse. Measured before the change:

| Payload | Body render | Nodes in #resPanel |
|---|---|---|
| 20k-line JSON (4,000 objects) | 446 ms | 232,042 |
| 931 KB minified JS (long lines) | 510 ms | 8,841 |

## What changed
1. **Line budget** — 2,000 lines are rendered; a footer says "Showing 2,000 of 20,004
   lines" with **Show 5,000 more** and **Show all**. A new response resets the budget.
2. **Character budget** — rendering also stops after ~200,000 characters, so a few very
   long lines cannot blow up layout.
3. **Long-line cap** — a single line is laid out up to 2,000 characters, then marked
   `+N chars`. Copy, Download and Save response still use the full body.
4. **Render cache** — the built node is kept per tab and re-attached when you come back
   to Body, instead of being rebuilt (cache key: text, search, wrap, folds, budget).

Search, folding, wrap, Pretty/Raw/Tree/Table and the hit counter are unchanged: hits are
still counted across the whole body, including the part that is not rendered.

## After

| Payload | Body render | Nodes |
|---|---|---|
| 20k-line JSON | 446 → **61 ms** | 232,042 → **12,913** |
| Same body, switching tabs back | — | cached re-attach, **22 ms** |
| 931 KB minified JS | 510 → **303 ms** | 8,841 → **4,794** |

Single runs on an idle container — direction, not precision. The remaining ~300 ms on the
minified-JS case is layout of the lines that are shown, plus a fixed per-render cost that
also affects the Headers and Timing tabs (~200 ms on that payload); worth profiling next
if it matters to you.

## Tests
`tests/check_v44_large_response.py` — 12 checks: budget, footer, show more/all, budget
reset, long-line marker, search behaviour, and render time under 150 ms. All 33 scripts
pass; UI sweep at 1500×950 and 1280×720 is clean.
