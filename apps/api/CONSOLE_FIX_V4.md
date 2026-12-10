# Console Fix V4

- Console entries are rendered newest-first, so a newly sent request appears at the top instead of below older traffic.
- Expanding/collapsing a console request preserves the clicked row position and no longer jumps the footer scroll position.
- Async loading of the full console body preserves the same row anchor.
- Pre-request and post-response script output is mirrored into the workspace Console.
- Supports `console.log/info/warn/error/debug` and `pm.console.log/info/warn/error/debug` in the script sandbox.
- Script errors are also shown as Console entries.
- Keeps the V3 history retention fixes intact.
