# V35 Response Runtime Fix

This patch keeps the previous Ctrl+A/focus fix and restores response runtime behavior.

- Timing: native tab remains; direct fallback renderer guarantees visible timing content even if the React/runtime delegated handler is missed.
- AI Debug / AI Tests: resolves the active runtime tab robustly and can use the latest response snapshot if response state was remounted.
- Tests: expanded Chai-compatible fluent assertion chain for `.to.not.be.null`, `.to.not.throw()`, equal/eql/include/property/length/above/below/type/keys/members/etc.
- Production runtime: patched both script sandbox and production JS bundle fallback.
- Cache bust: new runtime asset name and v35 query strings prevent the browser from reusing the stale v34 scripts.
- Existing Ctrl+A editor selection behavior is unchanged.
