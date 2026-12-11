# V54 — Editor contrast fix

## Root cause

The Orbit theme's generic input selector used `:is(...)` and contained ID selectors such as `#envButton`. Under CSS specificity rules, the entire `:is(...)` selector inherits the specificity of its most specific argument. This caused the generic semi-opaque input background to outrank the transparent textarea rules used by the syntax-overlay editors.

The native textarea is deliberately positioned above a syntax-highlighted mirror. Because the textarea received the Orbit field background, it acted as a dark translucent veil over the mirror. This affected:

- Scripts → Pre-request
- Scripts → Post-response
- AI Tests / `aewGeneratedTests`

## Fix

- Keep the overlay textareas fully transparent with narrowly scoped, higher-specificity selectors.
- Keep the syntax mirror at full opacity with a near-solid dark editor surface.
- Increase placeholder, gutter and muted token contrast without changing typography or layout.
- Explicitly disable `filter`/`mix-blend-mode` on the editor layers only.
- No new animation, blur, transition, MutationObserver, or repaint loop was added.
- Cache-bust `theme-orbit.js` from `v53` to `v54`.

## Preserved behavior

- Splitter and resize logic unchanged.
- Textarea remains the native editing layer, so selection/caret/keyboard behavior is unchanged.
- Existing V53 performance containment and reduced backdrop blur remain intact.
- AI Debug, Diff, Test Results, and request layout are unchanged.
