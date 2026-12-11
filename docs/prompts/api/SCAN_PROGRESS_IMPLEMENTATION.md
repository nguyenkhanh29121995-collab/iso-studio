# API Discovery scan progress

The Source API Discovery flow now exposes real scan progress instead of a static `Scanning…` button.

## Flow

1. Browser reads the selected files and reports the first 0-10%.
2. `POST /api/engineering/discovery/scan/start` creates a background scan job.
3. The discovery scanner reports real phases and processed-file counts.
4. UI polls `GET /api/engineering/discovery/progress?jobId=...` every 180 ms.
5. The result is returned when the job reaches `complete`.

## Backend phases

- preparing
- indexing
- models
- base-path
- typescript
- parsing
- building
- finalizing
- complete

The existing synchronous `/api/engineering/discovery/scan` endpoint is kept for compatibility.

## UI

The progress panel is rendered immediately below the Collection name / file count / Scan source row and shows:

- current phase/message
- percentage
- progress bar
- processed files / total files
- error state when scanning fails

Both `frontend/src` and the currently shipped `frontend-dist` bundle are updated because the supplied dependency tree cannot currently rebuild Vite (`vite/client` is missing from the packaged node_modules).
