# API Engineering Workspace — modularized structure

This package is a **compatibility-first Phase 1 refactor** of the supplied
`app.py` + `postman-clone.html` application.

## Run

```text
python app.py
python app.py 8080
python app.py --db postgresql://user:pw@host:5432/apiclient
python app.py --insecure
```

## React interface with full workspace behavior

`/` and `/index.html` serve the React + TypeScript application after sign-in.
`/classic` keeps the original single-file interface as a parity reference.

React owns the stable application shell, layout lifecycle, mounting and cleanup.
The complete feature engine is extracted into `frontend/src/runtime/workspaceRuntime.js`,
so existing behavior continues while feature modules are progressively rewritten as
idiomatic hooks and components. The React shell is split into top bar, sidebar,
request workspace, inspector panels, console and overlays.

The migration includes:

- 16 themes, environments and variable editing.
- Request builder, authorization, headers, body, scripts, schema, settings and knowledge.
- Response body/tree/table/preview, cookies, headers, tests and stored responses.
- Workspace Search, Variables, Metrics, Versions, Mock server, Monitors and Docs.
- Request and collection documentation, rendered/Markdown views and exports.
- Code snippets, AI assistant/providers/conversations, Knowledge graph and vault.
- Workflow node/edge editing, conditions, parallel branches, Run, Run Logs, undo/redo and menus.
- Collection Runner, performance runs, history, import/export, console and account administration.

### Engineering Center

Open the circuit-board icon on the right rail for the Phase 2 engineering tools:

- **API Discovery** scans a project folder, selected source files, or dropped files
  containing Spring Boot, Express, NestJS,
  Laravel, FastAPI, Flask or Django source and builds a collection plus Local
  environment. Re-scanning updates untouched generated requests while preserving
  manual edits and removed endpoints in a `Preserved` folder. Spring scanning
  understands multiline mappings, `path`/`value`, path arrays, common static route
  constants, `server.servlet.context-path`, nested DTOs, enums, `@JsonProperty`,
  `@JsonIgnore` and common validation annotations; build/output folders are ignored
  before the 1,500-source-file safety limit is applied. Smart Sync shows an
  endpoint-level review, creates a backup, preserves manual fields and supports
  rollback;
- per-hop DNS/connect/TTFB/download diagnostics and redirect timelines;
- OAuth 2.0 Authorization Code + PKCE, token exchange and refresh;
- a server-side Cookie Jar and encrypted Secrets Vault;
- GraphQL, WebSocket and SSE workbenches, plus optional generic gRPC calls;
- visual assertion generation, CSV/JSON data previews and contract breaking-change detection;
- workspace members, review comments, audit history and server-side AI redaction;
- AI actions for diagnosis, test generation and workflow design.

For Spring Boot, select the project root or the controller/interface source files.
Discovery intentionally reports a class containing only `@Service` as having no
HTTP route: an endpoint must be exposed by `@RestController`, `@Controller`, or a
mapped controller interface. Recognized files without resolvable routes are listed
under diagnostics instead of silently returning an empty collection.

Custom AI providers accept either an API root (for example `/v1`) or a complete
upstream endpoint. Select **OpenAI Chat Completions** for `/chat/completions`,
**OpenAI Responses API** for `/responses`, or **Anthropic Messages** for
`/messages`; the application will not append that endpoint twice. Connection tests
use the key and URL currently entered even before the preset is saved, and errors
now distinguish an empty response, HTML/non-JSON content, and a valid but
unsupported JSON response shape.

AI routing can be configured independently for Chat, Generate Docs and Engineering
Center, so a custom TokenRouter is no longer forced onto every AI feature. Safe
same-origin 301/302/303/307/308 redirects preserve the POST request, while keys
are stripped before any cross-origin redirect. Generate Docs first presents a
reviewable proposal, only fills missing descriptions, records an audit entry and
can restore the previous documentation overlays from AI Activity.

### Engineering Platform 2.4

The **Operations** tab now exposes durable services rather than status-only
cards:

- Local Source Agent project registry with 10-second incremental change checks;
- Spring DTO inference for request bodies, query parameters and Bean Validation;
- endpoint inspector with source, confidence, auth, header and schema details;
- Workspace Health Center, versioned engineering migrations and encrypted-secret backup;
- unified request/workflow traces with correlation IDs;
- an Error Knowledge Base that fingerprints repeated HTTP failures;
- variable lineage with unresolved-reference and secret-name detection;
- workflow breakpoints, before/after snapshots, Step Into, Step Over, Continue,
  Stop, Resume and Replay controls;
- safe percentile analysis (P50/P90/P95/P99) over captured latency samples;
- semantic OpenAPI comparison for removed endpoints/operations/responses,
  required parameters and component schemas;
- a declarative, permission-gated Plugin SDK.

Version 2.4 adds compiler/AST-backed route extraction (Python AST,
TypeScript Compiler API, and optional `javalang`), field-level three-way Smart
Sync with preview/rollback, real workflow node replay/resume, and a new **Git &
Queues** workspace:

- Git status/diff/init/export/commit/pull/push are restricted to registered
  Discovery projects; the export under `.api-workspace/workspace.json` masks
  secret-like environment fields before it can be committed;
- workspace roles now include Owner, Admin, Editor, Runner and Viewer, with
  collection/environment/workflow-specific grants and an explicit permission
  matrix;
- Kafka and RabbitMQ profiles never persist passwords. Live publishing is
  enabled only when `kafka-python` or `pika` is installed and every attempt is
  recorded with a bounded payload preview;
- `tools/source_agent.py` uses filesystem events when `watchdog` is installed,
  with a safe polling fallback.

To register server-visible source, paste the absolute project path in
**Engineering Center → API Discovery → Local Source Agent**. The Desktop shell
also provides a native **Browse** button. On a shared server, restrict readable
projects explicitly:

```text
API_WORKSPACE_SOURCE_ROOTS=/srv/projects:/opt/backend python app.py
```

Use `;` instead of `:` between allowed roots on Windows. Symlinked source files,
build output and hidden dependency directories are ignored.

### CLI and CI

The standard-library CLI uses the same authenticated APIs as the UI:

```text
python tools/workspace_cli.py --username admin --password SECRET health
python tools/workspace_cli.py --username admin --password SECRET discover /srv/service --name Service
python tools/workspace_cli.py --username admin --password SECRET run "LOS APIs" --environment UAT --junit reports/los.xml
python tools/workspace_cli.py --username admin --password SECRET workflow WORKFLOW_ID --junit reports/flow.xml
python tools/workspace_cli.py --username admin --password SECRET lineage baseUrl
python tools/workspace_cli.py --username admin --password SECRET profile "95,110,160,420"
```

Prefer `API_WORKSPACE_USER` and `API_WORKSPACE_PASSWORD` environment variables in
Jenkins so credentials do not appear in the process list.

### Tauri 2 desktop shell and Plugin SDK

The production desktop shell in `src-tauri/` keeps the current React interface,
starts the Python API as an authenticated loopback sidecar, provides a native
folder picker, single-instance behavior, deep links, notifications, window-state
persistence and updater-ready MSI/DMG/AppImage configuration.

```text
python -m pip install pyinstaller
python3 desktop/build_sidecar.py --target aarch64-apple-darwin
cargo tauri build --target aarch64-apple-darwin
```

Run these commands from the `api-engineering-workspace` root. Intel Macs use
`x86_64-apple-darwin` instead. Keeping the root as the working directory ensures
Tauri resolves `frontend/package.json` correctly. On a fresh extraction, the
Tauri pre-build script installs locked frontend devDependencies automatically.

Local builds create the normal application and installer bundles with
`bundle.createUpdaterArtifacts` disabled and do not initialize the updater
plugin. Add the updater dependency and runtime plugin only in a release pipeline
that also supplies a real `plugins.updater.pubkey`, HTTPS update endpoint and
`TAURI_SIGNING_PRIVATE_KEY`; an incomplete updater configuration must never be
shipped because it prevents the desktop runtime from starting.

On macOS, `./tools/build_macos_app.sh` is the recommended final build command.
It separates creation of the `.app` from creation of the `.dmg`; when Tauri's
Finder-based DMG decoration fails, it retains the working app and creates a
fallback DMG through `hdiutil`. Detailed output is written to
`src-tauri/target/<target>/release/bundle/dmg-build.log`.

The prior pywebview shell remains available through `python desktop/launcher.py`.
Desktop packaging instructions are in `desktop/README.md`. Plugin manifests and
the supported permissions/extension points are documented in `plugins/README.md`;
the core currently accepts declarative contributions only and never imports
arbitrary plugin code.

Engineering Center forms validate required fields before sending, map structured
backend errors to the corresponding input, opt out of browser/password-manager
autofill, and keep the active theme's input colors. Drag its bottom-right handle
to resize the modal; content reflows instead of creating a horizontal scrollbar.

Flow Studio is now editable: nodes can be moved, connections can be created or
removed, and the graph is saved back to the same workflow. Headless collection
runs can emit JSON, JUnit XML or HTML reports:

```text
python app.py --run "My collection" --user admin --report reports/api.xml
```

REST, GraphQL, WebSocket and SSE need no extra Python dependency. To enable the
encrypted vault, gRPC, Kafka and RabbitMQ runtimes on a clean machine:

```text
python -m pip install -r requirements-optional.txt
```

`requirements-optional.txt` is a pip requirements file, so use `pip` or
`python -m pip`; `pipx install -r ...` is not valid for installing a dependency
set into this application environment.

Engineering Center v2.5 adds bounded Kafka/RabbitMQ consume, non-destructive
peek, commit and replay; JSON Schema payload validation; DNS/TCP/TLS certificate
diagnostics; custom CA/client-certificate request settings; and discovery of
durable workflow runs that can be resumed or replayed after interruption.

### Studio interface

The default React route now uses a modern glass-and-gradient design system while
preserving every runtime contract and stable DOM identifier. Tailwind and shadcn/ui
provide the component foundation, Motion handles transitions, Monaco powers the
code-snippet viewer, React Flow provides the full-screen **Flow Studio** view,
TanStack Table renders the metrics grid, and ECharts draws the latency profile.

Open **Code** to use Monaco, **Workspace → Metrics** for analytics, or open a
workflow and choose **Flow Studio** for the React Flow overview. The original
editable workflow canvas remains available underneath with Run, Run Logs,
conditions, branches, undo/redo and context menus.

The top bar reads the signed-in account to label the personal API Lab. Request
tabs use floating capsules and move overflowed requests into the adjacent dropdown,
so adding many tabs never changes the workspace height. Every scrollable surface uses the
theme-aware Studio scrollbar rather than the browser default. The Code Laboratory
uses a two-row responsive header and a flex-isolated Monaco viewport, preventing
the language/actions toolbar from covering the snippet at narrow panel widths.

Performance-sensitive modules are loaded on demand: Monaco only loads when Code
Laboratory opens, ECharts/TanStack only load on Metrics, and React Flow only loads
for workflows. Sidebar resizing disables transitions while the pointer is down;
workflow camera and node movement are capped at one update per animation frame.
Snippet generation also pretty-prints valid JSON bodies without modifying the
saved request or bytes sent to the API.

Left/right sidebar and response-pane resizing retain the classic application's
exact flex boxes, collapsed widths, splitter hit areas and drag transitions. The
modern visual layer stays inside those boxes. Monaco reconstructs the generated
snippet from its per-line source nodes, preserving line breaks and indentation.

The extraction manifest tracks 573 named functions, 84 static controls, 62 API paths
and 16 themes from the parity baseline. `npm run extract` regenerates the feature
runtime and parity manifest from `postman-clone.html`. The React shell and Studio
design system are preserved so extraction cannot revert the interface.

### Run

The production frontend is included:

```text
python app.py
```

To rebuild it:

```text
cd frontend
npm ci
npm run extract
npm run build
```

`npm run extract` tự tìm Python 3 theo hệ điều hành: `py -3` trên Windows,
`python3` trên macOS/Linux, rồi mới thử `python`. Không cần sửa `package.json`
theo từng máy.

### Verification

```text
cd frontend
npm test
npm run build
cd ..
python tests/check_server.py
python tests/check_discovery.py
```

The UI suite mounts the React app with the complete runtime and verifies theme,
environment, Docs, code snippets, AI and workflow editing controls. The server suite
uses an isolated temporary database and verifies routing, persistence, Docs APIs and
a complete workflow run. It does not send paid AI requests.

### Performance switches (V109)

See `V109_PERFORMANCE.md` for what changed and the before/after measurements.

```text
API_PERF_LOG=1                        # per-request [PERF] console breakdown (off by default)
API_WORKSPACE_HTTP_KEEPALIVE=0        # fall back to HTTP/1.0 (one connection per request)
API_WORKSPACE_HTTP_IDLE_TIMEOUT=75    # seconds an idle kept-alive connection stays open
```

### Admin panel: feature switches (V110)

Admins open **Account menu › Admin panel…** (or Ctrl+K › *Open Admin Panel*, or `/#admin`) to switch any of the
207 features off or on for everyone. Every open page follows within a fraction of a second (long-poll
`/api/feature-flags/watch`); the server answers a switched-off feature's routes with `403 {"featureDisabled": …}`.
The features, their controls and their API routes are declared once in `app/services/feature_registry.py`.
See `V110_ADMIN_FEATURES.md`.

### Admin panel: System tab and the Isometric theme (V111)

The **System** tab next to *Features* holds workspace-wide controls. They reach every open page live and are
stored with the feature switches:

- **Maintenance mode**: now, or in a scheduled window with an advance notice. Regular users get a maintenance screen
  and `503`; admins keep working.
- **Announcement banner**: Info / Warning / Critical.
- **Read-only mode** (`423`), **paused sign-ins**, **idle sign-out** (applies to admins too) and **sign out all users**.
- **Network rules**: block private networks, allowed hosts.
- **Per-user request rate limit**: Send gets `429`; runs slow down to the limit.
- **Response-size and timeout caps**.
- **Access-log and performance-log switches**.
- **Forcing one theme** on everyone.

Admins are never limited by these, except idle sign-out. API: `POST /api/admin/system`.
The new **Isometric** theme (cream paper, pastel extruded blocks) loads only when picked.
See `V111_ISOMETRIC_SYSTEM.md`.

### Users and safe saving across windows (V112)

- **Admin panel › Users** (also *Manage users…* in the account menu):
  - Search and filters; who is online.
  - Create users with a generated password, with an optional forced password change at the first sign-in.
  - Edit, disable (signs them out at once), sign out, unlock, delete (type the username to confirm).
  - Admins cannot lock themselves out.
  - Failed sign-ins are limited: 5 per username, 30 per address, 5-minute wait.
- **Workspace revisions**: a save made on top of an older revision (another window, device or server-side
  action saved meanwhile) is refused with `409`, and the page merges both versions three-way instead of
  overwriting them. Windows follow each other's changes.

See `V112_USERS_WORKSPACE_SYNC.md`.

### Restore points, invitations, faster sync (V113)

- **Workspace settings › Data safety › Restore points:** automatic every 10 minutes (and right before a save that removes a collection or more than 5 requests), or by hand. Restore takes a "before restore" point first, so it can be undone.
- **Admin panel › Users:** invitation links (one-time, hashed in the database), bulk Sign out / Disable / Enable / Unlock / Delete, Export CSV, recent sign-ins per user, delete with the user's workspace data.
- Other windows and devices receive a saved change in about a second (the feature-flag long-poll also wakes on workspace saves). A refused save (409) answers with only the collections that changed.
- Each window keeps its own open tabs; closing one window no longer drops another window's tabs.
- Five helper scripts load after the workspace is usable (`idle-loader.js`).

See `V113_OPTIMIZE_ALL.md`.

### Big workspaces (V114)

- The server keeps the built workspace in memory until something it is made of changes, rebuilds it in the background after a save, and answers "what changed?" from per-collection fingerprints: reading a 6 000-request workspace takes a few ms instead of ~100 ms.
- A save writes only the rows that differ, and the page sends only the collections that changed (`colDelta`) — one edit no longer uploads megabytes.
- The collection tree is built as one piece of HTML, closed collections are not built, and in a big tree only the part near the view is built (the rest fills in while scrolling): search, expand and opening a request are 3–5× faster.
- Expanding or collapsing a collection saves only the UI.

See `V114_PERFORMANCE_BIG_WORKSPACES.md`.

### Big responses (V115)

- The console's password / token masking no longer regex-scans whole bodies: a 5 MB response is ready on the server in ~0.1 s instead of ~0.4 s (same masking result).
- The "last response" of a saved request is stored from the job the server still holds — the page no longer uploads the body back.
- Size, "is it JSON?" and the Pretty view are worked out once per response: switching back to a tab with a 5 MB response takes ~40 ms instead of ~120 ms.
- jQuery keeps all ~470 compiled selectors, so clicks no longer re-parse them.

See `V115_RESPONSES_AND_CLICKS.md`.

### Updating an existing installation

Stop Python, back up the current directory, replace the application source, and keep
your existing `workspace.db` and database configuration. Start `python app.py` and
use Ctrl+F5 once if the browser still has old assets cached.

## Target backend structure

```text
app/
├── server/
│   ├── handler.py
│   ├── auth.py
│   ├── router.py
│   └── observability.py
│
├── storage/
│   ├── store.py
│   ├── cache.py
│   └── migrations.py
│
├── api_client/
│   ├── transport.py
│   ├── request_builder.py
│   └── response.py
│
├── runner/
│   ├── runner.py
│   ├── performance.py
│   └── assertions.py
│
├── flows/
├── monitors/
├── knowledge/
├── docs/
├── imports/
├── mocks/
├── ai/
└── db_tools/
```

## Why `_legacy.py` still exists

The original backend is a tightly coupled single-file application. Splitting every
function physically in one pass would create high regression risk because many
runtime globals (`store`, sessions, RUNS, metrics, console buffers, monitor state)
and cross-domain calls are shared.

Phase 1 therefore establishes **real import boundaries and domain ownership names**
while preserving the existing implementation as `_legacy.py`. The next phase can
move implementations into their target modules one domain at a time and replace
facades with direct implementations.

## Safe extraction order

1. `storage/cache.py` + `storage/store.py`
2. `api_client/*`
3. `runner/*`
4. `imports/*`
5. `docs/*`
6. `monitors/*` + `flows/*`
7. `knowledge/*`
8. `ai/*`
9. `server/handler.py` route groups
10. delete `_legacy.py` after all tests pass

## Verification

The current compatibility package intentionally keeps the original behavior as the
source of truth. Run `python -m compileall .` from the project root before using it.

## Commercial macOS 1.0 foundation

See `COMMERCIAL_PHASE1_IMPLEMENTATION.md` and `docs/ARCHITECTURE_1_0.md`.

For a clean frontend build, do not reuse a partial `frontend/node_modules` directory:

```bash
rm -rf frontend/node_modules
npm --prefix frontend ci --include=dev
npm --prefix frontend run build
```

For a production macOS build, install Python build dependencies, build the target sidecar, build the Tauri app, then sign/notarize with your Developer ID credentials. `scripts/release_macos.sh` and `scripts/sign_notarize_macos.sh` enforce the intended sequence.
