# History Sidebar Fix V1

Implemented:

- Open a history item as the stored request/response snapshot without calling the target API again.
- Restore stored request headers/body and response status/time/headers/body.
- Persist collapsed history-day state across reloads.
- Clear history persistently in the database, including run history.
- Right-click context menu for request history and collection runs.
- Delete a single stored history item or run from the context menu.
- Added user-scoped DELETE endpoints for history and runs.
- Kept the lightweight history list + detail-on-demand design to avoid loading all response bodies at startup.
