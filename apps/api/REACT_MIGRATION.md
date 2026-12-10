# React migration architecture

## Runtime

The production route `/` now serves the Vite React build. React owns the complete,
stable application shell and the mount/unmount lifecycle. The Python service keeps
all existing API contracts and `/classic` serves the parity reference UI.

`frontend/src/runtime/workspaceRuntime.js` is generated from the proven feature
engine. It preserves behavior while React components replace the shell. This avoids
forking complex behavior such as workflow branching, request scripts, JSON eval,
nested tables, Docs exports and AI provider state during the framework migration.

## React-owned components

- `TopBar`: environment, offline mode, notifications, theme and account controls.
- `LeftSidebar`: collections, environments, history, workflows and knowledge.
- `RequestWorkspace`: tabs, request builder, response viewer and special screens.
- `InspectorPanels`: environment, code, details, Workspace tools and AI panels.
- `ConsoleAndOverlays`: console, monitor log, imports, modal and toast surfaces.
- `App`: runtime lifecycle, failure boundary and ready event.

## Studio design system

- Tailwind CSS and shadcn/ui: tokens, buttons and reusable primitives.
- Motion: shell entrance, ambient effects and modal graph transitions.
- Monaco: syntax-aware code snippets synchronized with the selected theme.
- React Flow: zoomable full-screen workflow overview beside the proven editor.
- TanStack Table: typed request-metrics data grid.
- ECharts: request latency and P95 visualization.
- Personal API Lab identity: derived from the signed-in account without changing account APIs.
- Stable scroll lanes: custom theme-aware scrollbars and reserved request-tab overflow space.
- Protected Monaco layout: responsive toolbar and isolated editor viewport at the panel minimum width.
- Lazy feature boundaries: Monaco, Metrics and React Flow are excluded from the initial interaction path.
- Frame-budgeted workflow gestures: camera and node movement update once per animation frame.
- Theme-native compact scrollbars: scrollbar colors come from each theme's accent variables.
- Classic resize parity: left/right sidebar and response pane keep the proven drag box model.
- Line-safe snippet bridge: Monaco preserves the runtime renderer's per-line output.

The view registry validates every required mount point before starting. The lifecycle
adapter tracks timers, animation frames, observers and native/global event listeners,
and clears delegated jQuery listeners and portaled elements during unmount.

## Feature parity

| Area | React route status |
|---|---|
| Collections, folders, request tabs, import/export | Preserved |
| Request params, auth, headers, body, scripts, schema, settings | Preserved |
| Response views, tests, cookies, stored responses | Preserved |
| Environments, variables and 16 themes | Preserved |
| Workspace Search, Metrics, Versions, Mocks, Monitors, Docs | Preserved |
| Code snippets and settings | Preserved |
| Workflows, conditions, edges, run logs, history, undo/redo | Preserved |
| Knowledge notes, graph, vault and sync | Preserved |
| AI providers, settings, conversations and activity | Preserved |
| Runner, performance, console, notifications and accounts | Preserved |

## Regeneration and checks

`npm run extract` regenerates the feature runtime and parity manifest from
`postman-clone.html`. It deliberately preserves the React shell and Studio CSS so a
runtime refresh cannot overwrite the modern interface. The manifest currently
records 573 named functions, 84 static control IDs, 62 API paths and 16 themes.

The extract command uses `tools/run_python.cjs` to locate Python 3 across platforms:
`py -3` on Windows, `python3` on macOS/Linux, and `python` as the final fallback.

Run:

```text
cd frontend
npm run extract
npm test
npm run build
cd ..
python tests/check_server.py
```
