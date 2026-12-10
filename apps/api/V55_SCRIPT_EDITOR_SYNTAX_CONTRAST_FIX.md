# V55 Script Editor Syntax Contrast Fix

## Root cause

V54 targeted `.editor.req-script-editor`, but the current rendered Pre-request/Post-response markup still used only `.editor`. Those V54 selectors therefore did not match the live script editors. The generic Orbit input rule could still win and place a dark field background on the transparent textarea that sits above the syntax-highlight mirror.

## Fix

- Bind transparency/readability rules directly to the real `#preScript` and `#testScript` IDs.
- Bind the mirror background/token colors with `.editor:has(#preScript)` / `.editor:has(#testScript)` so the correct sibling `<pre class="hl">` is targeted without touching other editors.
- Add `req-script-editor` to the source runtime markup for future builds.
- Increase semantic separation of JavaScript tokens while preserving identical font metrics between textarea and mirror:
  - identifiers: bright neutral
  - properties: blue
  - functions: cyan
  - keywords: violet
  - strings: orange
  - numbers: green
  - comments: muted slate
  - operators: bright neutral
- No opacity/filter/transform animation added to editors.
- Cache-bust Orbit theme to `v55`.

## Validation

- `node --check` passes for source and dist Orbit theme files.
- Existing Python commercial-service tests: 6/6 passed.
- Playwright dock test could not start because the environment does not contain the expected Chromium binary; this is an environment limitation, not a source failure.
