# V43 Startup & Storage

Base: V42. Order as agreed: response-history quota, deferred scripts, on-demand
Engineering Center, runtime code-split (source only), build/migration preparation.

## 1. Response history can no longer throw
`snapshotCurrent` wrote the whole body into `localStorage` (5 entries per request) with
no guard. One large response filled the ~5 MB origin quota, `setItem` threw
`QuotaExceededError` out of a microtask, and Diff stopped recording. Now: bodies are
capped at 256 KB (flagged `truncated`, and the Diff header shows a "body truncated"
badge), and on a quota error the writer drops older entries first, then history of other
requests, and finally gives up quietly.
Measured with a full localStorage and a 931 KB response: V42 raised an uncaught quota
error and stored nothing; V43 stores one truncated entry and raises nothing.

## 2. Helper scripts are deferred
All seven classic scripts now use `defer`, so they no longer block HTML parsing. Their
relative order is unchanged (deferred scripts run in document order), and since V41 their
observers attach lazily, so running later is safe.

## 3. Engineering Center loads on demand
It used to be mounted (and its chunk downloaded) on every startup even though most
sessions never open it. It is now mounted on the first click of the button or on an
`engineering:navigate` event, and the wrapper replays that event so the panel opens
straight away. Reopening does not download it again.

## Startup, measured on the same machine

| | V42 | V43 |
|---|---|---|
| JS requests at startup | 10 | 5 |
| JS transferred | 350 KB | 320 KB |
| DOMContentLoaded | 483 ms | 291 ms |
| First Contentful Paint | 964 ms | 652 ms |

(Single runs on an idle container; treat them as direction, not precision.)

## 4. Runtime code-split — source only
`App.tsx` now imports `runtime/workspaceRuntime` dynamically, so the ~960 KB runtime
leaves the entry chunk and the shell can paint before it arrives. **This only takes
effect after `npm run build`**; the shipped `frontend-dist` is still the hand-patched
single-entry bundle.

## 5. Build and migration preparation
- `tools/run_checks.py` — runs every `tests/check_*.py`, one line per script, non-zero
  exit on failure. `--fast` skips the browser scripts (~10 s); full run ~2 min.
- `BUILD_AND_MIGRATION.md` — exact rebuild steps, what the build changes on purpose,
  what to verify afterwards, and a script-by-script plan (with sizes and target modules)
  for folding the seven helper scripts into React.

## Tests
`tests/check_v43_startup.py` — 11 checks. `check_v40_error_boundary.py` updated: the
Engineering Center chunk is now fetched on click, so the failure is injected there.
All 32 scripts pass; UI sweep at 1500×950 and 1280×720 is clean.
