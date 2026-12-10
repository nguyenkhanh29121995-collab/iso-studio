# Collection Overview UI V15

Reworked the Collection Overview layout to remove the large empty canvas and make the page denser and easier to scan.

Changes:
- Added a compact collection summary card with request/folder/run counts.
- Made empty description state compact and actionable instead of occupying a large blank area.
- Wrapped request list into a dedicated content card.
- Added request URL as a secondary line for faster identification.
- Converted the right rail into separate Details, Pinned Environments, Recent Changes, and Monitor/Mock cards.
- Increased maximum usable content width and reduced dead whitespace.
- Added responsive behavior for narrow windows.
- Preserved V14 lazy variable loading and render de-duplication.

Validation:
- `node --check frontend/public/collection-tab.js` passed.
- `node --check frontend-dist/collection-tab.js` passed.
- Browser UI test could not run because the Playwright Chromium binary is not installed in the execution environment.
