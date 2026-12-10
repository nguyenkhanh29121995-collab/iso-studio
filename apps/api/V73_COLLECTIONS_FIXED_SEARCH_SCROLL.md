# V73 — Collections sidebar fixed search + isolated scrolling

## Root cause

The left sidebar used `#sideBody` as the scroll container. The Collections title/actions, search input, collection nodes, and request rows all lived in the same scrolling element. After scrolling the tree, the search field moved out of view, and the sticky header could visually overlap/clip the collection area.

## Fix

- Added a fixed `side-fixed` region for the Collections header/actions and search input.
- Added `collection-tree-scroll` as the only vertical scroll container for collections, folders, and API/request rows.
- `#sideBody` switches to `collections-mode` only while Collections is active, so Environment, History, Flows, and Knowledge behavior is unchanged.
- Added min-width/ellipsis guards to prevent request names from pushing action controls or the scrollbar outside the sidebar.
- Kept event delegation, drag/drop, expand/collapse, import/export, run collection, delete request, and search behavior unchanged.
- Applied the same DOM change to both the classic page and React workspace runtime.
