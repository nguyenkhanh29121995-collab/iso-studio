# V107 — tabs, rename, collection order, body variables on PostgreSQL

## 1. Tab menu: Duplicate Request
Right-click a tab of a saved request and choose **Duplicate Request**. A copy (`<name> copy`) is saved in the same
collection or folder, right under the original, and opens in a new tab. **Duplicate Tab** still exists. It
copies only the tab and saves nothing. *Duplicate* in the sidebar now also puts the copy right under the
original instead of at the end.

## 2. Middle-click closes through the save prompt
A middle-click on a tab now uses the same Save / Don't save / Cancel dialog as × and Ctrl+W. Before, unsaved
edits were dropped without asking.

## 3. Rename (right-click > Rename, double-click a collection)
Clicks inside the rename box used to reach the row underneath. That opened the request or toggled the
collection, re-rendered the sidebar, and destroyed the box. On a draggable row, click-drag also started a row
drag. Now the box keeps its own mouse events, and the row is not draggable while it is being renamed.

## 4. Drag collections to reorder
Drag a collection header onto another one. Dropping on the upper half puts it above that collection, the lower
half below. A line shows where it will land. The order is saved (`collections.position`). Dragging is off while
the sidebar search is filtering.

## 5. Global / collection variables in the body (PostgreSQL)
The real cause: since V103, `POST /api/variables` (Save in Globals / collection Variables) ran
`DELETE` + `INSERT … initial_value`. On PostgreSQL without that column, the INSERT failed after the DELETE had
already run. **Every save emptied the scope**, so `{{var}}` had nothing to resolve to. With nothing to list,
the `{{` suggestions and the highlighting showed nothing either.
- Migration 8 (V106) adds the column.
- The save is now one transaction, so the old rows are removed only if the new ones are written.
- Before inserting, the server checks once whether the column exists. On PostgreSQL a failed statement aborts
  the transaction, so "retry without the column" cannot work there.

**After updating:** restart, then re-enter the global / collection variables that were lost, and Save. Resolving,
`{{` suggestions and highlighting in XML / JSON / text bodies were checked against a SOAP request.

Tests: `tests/check_sidebar_tabs_v107.py`, `tests/check_variables_initial_value_migration.py`,
`tests/check_sidebar_vars_v105.py`.
