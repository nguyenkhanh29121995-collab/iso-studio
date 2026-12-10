# V59 — Request tabs scrollbar fix

- Hid the unnecessary visible scrollbar under the request tab strip (`Params`, `Authorization`, `Headers`, `Body`, `Scripts`, `Schema`, `Settings`, `Knowledge`).
- Horizontal scrolling remains functional on narrow layouts; only the scrollbar chrome is hidden.
- Scoped to `#reqTabs` to avoid changing response tabs, splitters, or other scroll containers.
- Bumped `theme-orbit.js` cache version to `v59`.
