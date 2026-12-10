# V45 — follow-ups on the splitter / markdown / header-API build

Base: your `aew-v44-ai-tools-splitter-fixed`. Your changes were verified first: 34/34
scripts passed, the UI sweep was clean, and in the browser the splitter, the markdown
tables/blockquotes/italics, the escaping of inline code (`<img onerror>` stays text) and
the new response-header API all behaved correctly. This release only fixes the four gaps
found around them.

## 1. Classic UI had the old header shim
`pmHeadersCompat` was added to `frontend/src/runtime/workspaceRuntime.js` but not to
`postman-clone.html`, which runs scripts in-page (the `/classic` UI) instead of in the
worker sandbox. Both of its `pm` objects (`pm.sendRequest` result and `pm.response`) now
use the same helper.

Correction to my earlier note: the shipped bundle does **not** need this change — it has
no in-page script runner at all (`pmSendRequestSync` is absent from
`frontend-dist/assets/index-v44.js`), it always delegates to `script-sandbox.js`. Worth
knowing: the source runtime contains *both* paths, so after a rebuild the in-page code
ships too; keeping the two in sync matters.

## 2. `pm.request.headers` now has the same API
It only had `add` and `get`. It now also has `has / all / toObject / each / count / one`,
reading the live header array each call, so headers added by the script are visible. Only
enabled headers are exposed, matching what is actually sent.

## 3. One cache-bust tag
`index.html` had `script-sandbox.js?v=v38-v44-pm1` and
`request-pro-next.js?v=v43-v44-layout2`, while `postman-clone.html` embedded
`request-pro-next.js?v=v43-v44-pm1` — two URLs for one file. All helper scripts in both
`index.html` files and in the classic UI are now `?v=v45`.

## 4. Tests no longer pin a version, and check behaviour
- `tests/check_v44_response_tools_splitter.py` rewritten: reads the cache-bust tag from
  `index.html` (and asserts every helper shares one tag, including the classic UI), then
  drives a browser — open a tool, confirm both panels moved into `#aewResponseStack`,
  drag the splitter and check both sides resize with no overlap, close and confirm the
  original DOM order is restored, reopen repeatedly. 13 checks.
- `tests/check_v45_header_api.py` (new, 8 checks): static parity across sandbox, classic
  UI and runtime source, plus a real post-response script exercising both header APIs.
- `check_v36_response_ui.py` and `check_p0_p7_consolidated.py` had the same hard-coded
  version problem; they now just assert a tag exists.

All 35 scripts pass; UI sweep at 1500×950 and 1280×720 is clean.

## Not addressed here (from the same review)
- CSS for `<h5>`/`<h6>` in AI answers (only h3/h4 are styled).
- Markdown edges: `2 * 3` becomes italic; a table swallows a following `|` line when no
  blank line separates them; consecutive `>` lines become separate blockquotes.
- The long-standing items: rebuild from source, git + CI, offline Monaco/fonts, keyring
  fallback, dead `commercial-1.0.js`, and the 30+ patch notes.
