# History fix v3

- Removed the 40-item frontend history cap.
- `/api/history` now returns up to 2000 recent items instead of 60.
- Raised the hard per-user safety ceiling from 200 to 5000 entries.
- Interactive Send waits for history persistence before the job is marked complete, preventing refresh races/lost entries.
- Normal Collection Runner calls are also inserted into request History (while remaining in run_items).
- Cache-busted the compiled frontend bundle to `index-v71.js`.
