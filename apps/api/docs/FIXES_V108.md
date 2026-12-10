# V108 — "View as" no longer overwrites the admin's own workspace

## Symptom
An admin opens another user's workspace (View as), clicks "Back to my own workspace", and finds their own open
tabs, environment or variables replaced by the viewed user's.

## Cause
V90 guarded only the full save (`POST /api/workspace`). The old page sends several other writes that can land
right after the server has switched back to the admin:
- The write-behind `POST /api/workspace/patch` (35 ms timer) and its `pagehide` **sendBeacon** at reload. These
  carry open tabs, UI state and the active environment.
- `/api/variables`, the recovery snapshot, and other `fetch` writes from helper scripts.

These writes named no workspace, so the server applied them to whoever the session was by then: the admin.

## Fix
- **Client:** every write to `/api/*` (jQuery and `fetch`) carries `X-AEW-Workspace-Owner`. The beacon has no
  headers, so it uses `?owner=`. While a switch is in progress, the page sends no writes at all, and the patch
  queue is dropped.
- **Server:** any POST/DELETE whose owner differs from the session's current workspace gets **409 stale**. The
  exceptions are view-as, login and logout. A write without an owner (scripts, CLI) is not checked.
- `DELETE /api/*` is now refused while viewing (it was only refused for POST).
- `DELETE` requests now go through the session check. Before, they never authenticated: the user was "nobody",
  or on a reused thread, the last user that thread served.
- CORS preflight allows `X-AEW-Workspace-Owner` (desktop mode).

Test: `tests/check_view_as_isolation.py`. It fails on the old code: the beacon from the viewed user's page
overwrote the admin's UI.

Note: a workspace that was already overwritten before this fix cannot be restored automatically. Use
Settings → Backups / recovery if you have a snapshot from before.
