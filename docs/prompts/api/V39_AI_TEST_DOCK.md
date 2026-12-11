# V39 AI Test Dock

Base: V38. Scope: AI Test Generator (reported as covering the UI and not separating
syntax from values), plus the defects found while analysing it.

## Layout: split view inside the response pane
- The full-screen modal (900×567 px with a dimmed backdrop) is replaced by a dock on the
  right of the response pane. The response body stays visible on the left for comparison.
- Drag the divider to resize (saved), double-click it to reset.
- `⤢` gives the response area more height (shrinks the request editor while the dock is
  open; never saved). Applied automatically if the dock would be shorter than 240 px.
- Narrow panes (< 720 px, e.g. 1280 px screen with a right drawer): dock and response share
  the area; **Response** shows the response, **AI Tests** brings the tests back.
- **AI Tests** toggles the dock; **Esc** closes it. Drafts are kept per request tab, so
  reopening or switching back does not call the AI again (**Regenerate** does).

## Highlighting: syntax vs values
Token groups, all from theme variables (works in all 16 themes):

| Group | Examples | Look |
|---|---|---|
| Value | `"sqlite"`, `200`, `true`, `null` | string/number colour on a faint pill |
| Field under test | `jsonData.storage` | bright text, dotted underline |
| Assertion | `eql`, `include`, `below`, `status`, `empty` | accent blue, underlined |
| Chai chain | `to`, `be`, `have`, `that` | dimmed |
| `not` | `.not.` | warning colour highlight |
| Test title | `"Status code is 200"` | secondary text, no pill |
| pm API | `pm.response`, `pm.expect`, `json()` | code-key colour |
| Syntax | `const`, `function`, `=>` | keyword colour |

A legend is shown in the dock footer. No font-weight/style changes inside the editor,
so the overlay stays aligned with the textarea (verified: identical 19.2 px line steps).
The same tokenizer colours JavaScript blocks in AI Debug answers.

## Behaviour
- **Run** (also automatic after generation and after each new response; Ctrl+Enter):
  executes the draft in the existing script sandbox against the current response with
  `maxRequests: 0` and no side effects. Failures listed with their messages.
- **Append**: validates brackets (with line number, gutter marked), blocked APIs and JS
  syntax; skips tests whose title already exists and top-level `const/let/var` already
  declared; validates the merged script; marks the request dirty; opens
  Scripts → Post-response.
- **Replace**: requires a second click within 4 s.
- **Copy**, **Regenerate**; Tab / Shift+Tab indent, Enter keeps indentation.
- AI Debug / Diff modals: `role="dialog"`, Escape and backdrop click close, focus restored.

## Tests
- `tests/check_v39_test_dock.py` (new, Playwright): 16 checks covering all of the above.
- Existing tests adapted: token class names in V38 UI test, cache-bust `v39`.
