# P7 Consolidated Recovery Build

This build repairs regressions introduced by incremental UI hotfixes while preserving the complete P0-P7 backend/runtime optimization chain.

## Strategy

- Baseline: `p7-windows-vault-performance-fixed`.
- The production React bundle (`frontend-dist/assets/index-B1sbqm3G.js`) is kept byte-identical to the P7 Windows baseline.
- New fixes are layered through explicit compatibility assets instead of patching the minified main bundle.
- `commercial-1.0.js` is no longer loaded, so the duplicate `commercialProductSettings` button is not created.
- Native Workspace Settings remains the entry point.

## Restored / protected UI

- Response Timing tab and timing renderer.
- Diff, AI Debug, AI Tests.
- Workspace Settings.
- Storage / Data Safety / License / Diagnostics settings.
- Script sandbox Postman matchers including `.to.not.be.null` and `.to.not.throw()`.
- Pre-request/Post-response editor scroll, selection and stable focus behavior.

## P0-P7 preservation

P0 correctness, P1 concurrency, P2 latency, P3 lifecycle stability, P4 Discovery 2, P5 hardening, P6 observability/retention and P7 performance baseline are retained and regression-tested.

## Important

After replacing the source directory, stop all old Python processes, start the app again, then hard refresh the browser (`Ctrl+F5`) so old cached helper assets cannot remain active.
