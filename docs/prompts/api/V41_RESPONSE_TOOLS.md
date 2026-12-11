# V41 Consistent Response Tools

Base: V40. Scope: the "consistent experience" items (AI Debug / Diff in the dock,
Engineering Center editor theme) plus three existing defects found while doing them.

## 1. One dock for AI Tests, AI Debug and Diff
- The three response-toolbar buttons open the same split dock beside the response,
  each as a tab. Another tool's button switches tabs; the active tool's button closes
  the dock. Arrow keys move between tabs, Esc closes. The V36 modal is no longer used
  for these tools.
- **AI Debug**: rendered Markdown; result cached per request, so switching tools does
  not call the AI again; **Re-analyze**, **Copy**; notice when the response changed.
- **Diff**: summary (status change, counts per kind, time of the previous response)
  and a colour-coded table (changed / added / removed / type), sticky header, empty
  states for "no earlier response" and "identical body".

## 2. Helper observers never attached (existing defect, fixed)
`request-pro-next.js` loads before React renders the shell and attached its observers
only at boot, when `#send`, `#reqPanel`, `#resPanel`… did not exist yet. Silently dead
since at least V35:
- response history was never recorded, so **Diff always said there was no earlier response**;
- the **Request schema** box in the Schema tab never appeared;
- **schema validation and OAuth token refresh before Send** never ran.
They now attach whenever the DOM changes (idempotent). History also records a response
per response object, not per timing signature (two identical 3 ms responses were merged).

**Behaviour change:** Send now validates the JSON body against a saved request schema
and blocks invalid bodies with a message. If the schema or OAuth service itself fails,
Send proceeds (fail open). Each send is still issued exactly once (verified by counting
`/api/send/start`, click and Ctrl+Enter, identical to V40). Ctrl+Enter bypasses the
pre-send check, as before.

## 3. SQLite stayed locked after one failed write (existing defect, fixed)
`Store.run()`/`run_many()` did not roll back a failed write. sqlite3 opens an implicit
transaction before INSERT/UPDATE/DELETE, so one constraint error (observed:
"could not store history: FOREIGN KEY constraint failed") kept the database
write-locked for all other threads until restart ("database is locked" on every save).
Failed writes outside `Store.transaction()` are now rolled back. PostgreSQL unaffected.

## 4. Engineering Center editor theme
Only GitHub Light was treated as light; Light, Paper and Solarized Light got a dark
editor. Now uses the same light-theme set as Code Laboratory and follows live theme
switches. Verified with a Monaco stub: Paper → `light` (V40: `vs-dark`), switch to
Dracula → `vs-dark`.

## Tests
- `tests/check_v41_response_tools.py` (Playwright, 12 checks).
- `tests/check_v41_sqlite_failed_write.py` (backend, 4 checks; fails on V40).
- Older browser tests updated to close tools with Esc instead of the modal button.
All 30 scripts pass; UI sweep at 1500×950 and 1280×720 finds no layout issues.
