# V10 History infinite scroll

- Removed the visible `Load older history` button.
- History still uses cursor pagination internally to avoid rendering thousands of requests at once.
- The sidebar automatically loads enough pages to fill the visible History panel, then stops.
- Scrolling within ~240 px of the bottom transparently loads the next page.
- Scroll position is preserved after appending rows.
- Auto-fill is capped per pass to prevent runaway loads when many date groups are collapsed.
- Only the first page refreshes collection-run metadata; older request pages no longer repeat that call.
- History snapshot large-response protection from v9 remains unchanged.
