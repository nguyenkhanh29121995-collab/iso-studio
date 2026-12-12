# Iso Studio architecture

This is the target shape of the code and the rule that keeps it there. The rule is checked on every build
(`scripts/check-architecture.mjs`). What breaks it today is written down in `scripts/architecture-baseline.json`,
and that list may only get shorter.

## 1. The system

```
browser ── gateway (gateway/server.mjs, :8080) ──┬── shell            /            shell/dist (React)
                                                 ├── Draw app         /diagram/    apps/diagram/dist-studio (React + Three.js)
                                                 ├── Draw engine      /diagram/api apps/diagram/server (Node, :8787)
                                                 └── API engine + UI  /app/, /api  apps/api (Python, :8000)

Draw engine ── PostgreSQL schema isodraw ─┐
API engine  ── PostgreSQL schema apiclient ┴─ one database (STUDIO_DATABASE_URL), Redis for cache and pub/sub
```

- **Gateway**: one address, one sign-in. It serves the built files, forwards to the engines and tells them
  who is signed in (`STUDIO_SSO_SECRET`). It holds no product logic.
- **Shell**: the frame around the two modules. It handles routing, the command palette, theme and language,
  and the admin page. Each module runs in its own iframe. They talk only through the messages in
  `contracts/studio-messages.json`.
- **Modules**: Draw (app + engine) and API (engine + workspace UI). A module never reads the other
  module's database schema. What crosses between them goes through the shell's messages, or through the
  gateway's account calls.

## 2. Layers and the dependency rule

Every module uses the same four layers. Dependencies point inward only:

```
   interface ─────┐
                  ▼
   infrastructure ─► application ─► domain
                  ▲
   main ──────────┘ (wires everything)
```

| Layer | Holds | May import | Never |
|---|---|---|---|
| **domain** | The model and its rules: diagram geometry, routing, simulation, access rules, settings merge, request/variable resolution | domain | DOM, network, storage, framework, clock/random passed in |
| **application** | Use cases (open a project, share it, run a collection), stores, and the **ports**: the interfaces the use cases need (`Store`, `Cache`, `ProjectRepository`, `Renderer`) | application, domain, shared | an adapter, a route, a component |
| **infrastructure** | Adapters that implement ports: PostgreSQL/SQLite, Redis, HTTP clients, mail, LDAP/OIDC/SAML, the Three.js renderer, Yjs collaboration, browser storage | infrastructure, application, domain, shared | interface |
| **interface** | Delivery: HTTP routes, SSE/WebSocket, MCP, React/jQuery views. It parses input, calls a use case and renders the result | interface, application, domain, shared | infrastructure (it gets adapters through the application) |
| **shared** | Translations and tiny helpers that belong to no layer | shared, domain | everything else |
| **main** | The composition root (`main.ts`, `main.tsx`, `bootstrap.py`). It builds the adapters and hands them to the use cases | anything | business logic |
| **legacy** | Code from before the layers (`_legacy.py`, `runtime/workspaceRuntime.js`) | anything | being imported by new code |

**Ports and adapters.** When application code needs something from outside (a database, a renderer, the
network), it declares the interface itself, as a TypeScript `interface` or a Python `typing.Protocol`. An
adapter in infrastructure implements it, and `main` passes the adapter in. The Draw engine already works
this way for storage and cache: `store/types.ts` and `cache/types.ts` are ports, with two adapters each
(memory and PostgreSQL, memory and Redis), chosen in `main.ts`. That is the pattern to copy.

## 3. Each module today, and its target

Layer membership is defined by path in `MODULES` in `scripts/check-architecture.mjs`. Numbers are from
the baseline at the time of writing.

### Draw app — `apps/diagram/src` (58k lines)

| Layer | Folders |
|---|---|
| domain | `core/` (model, ops, routing, layout, simulation, `core/io` format conversion) |
| application | `state/` (Zustand store, actions, commands) |
| infrastructure | `collab/` (Yjs), `state/cloud*` (HTTP client), `workers/` |
| interface | `ui/`, `interaction/`, `render/` (the Three.js view), `core/io/video.ts` (recording it) |

This module is already mostly layered: `core` has almost no outward imports. The main breaks:

- **`state/cloud.ts` is used directly 26 times** by `state/` and `ui/`. Target: ports in
  `state/ports.ts` (`ProjectRepository`, `Session`, `AdminApi`) that `cloud.ts` implements, so the store and
  the views depend on the ports.
- **The 3D view is presentation, not infrastructure.** The components drawn over it (rulers, minimap,
  overlays) use it directly through `ui/view.ts`. `state/` sees it only through the narrow `Renderer` port
  in `state/ports.ts`, which `SceneRenderer` implements. This is done.
- `state → ui` (`canvasInset`, `escape`): move those helpers to `state/` or `shared`.
- `core/templates.ts` and `core/dbml/nosql-import.ts` use `core/io` parsers, which is fine since both are
  domain. `core/icons.ts` waits for `document.readyState` and should be passed a scheduler instead.
- `collab/textmerge.ts` is pure and counts as domain where it is: the engine keeps a verbatim copy that a
  test compares by path.

### Draw engine — `apps/diagram/server/src` (14k lines)

| Layer | Files |
|---|---|
| domain | `access`, `settings`, `shapeCatalog`, `shapeRules`, `shapeDefaults`, `textmerge`, `ymodel`, `chunks`, `sessionSecurity`, `shared/`, `mcp/executor`, `mcp/nodeFactory` |
| application | ports `store/types`, `cache/types`; `mcp/service`, `ops`, `personal`, `studio`, `backup`, `adminChanges`, `adminMonitor`, `auth`, `totp`, `blobs`, `secrets` |
| infrastructure | `store/*`, `cache/*`, `bus`, `mail`, `ldap`, `oidc`, `saml`, `oauth`, `ai`, `backupStore`, `events`, `instances`, `migrate` |
| interface | `routes/*`, `app.ts`, `http`, `presence`, `collab` |

The main breaks:

- **`app.ts` (1,965 lines) does three jobs**: wiring, use cases and routes, all in one `createApp` closure.
  The route files get their use cases as a bag of closures (`registerAdminRoutes({ r, store, cache, need,
  audit, settings, … })`), so what a route may do is whatever happens to be in scope. Target: `application/`
  modules per use case group (accounts and sign-in, projects and sharing, admin settings, SSO), each taking
  its ports as arguments. The routes then receive those use cases, and `app.ts` is left as wiring only.
- `ops.ts` imports `mail`, `ldap` and `backupStore` directly. Target: `Mailer`, `Directory` and
  `BackupTarget` ports.
- Entity types live in `store/types.ts` next to the `Store` port, so `access.ts` (domain) imports a port
  file. Target: `domain/model.ts` for the types, with `store/types.ts` keeping only the port.

### API engine — `apps/api/app` (25.6k lines)

| Layer | Folders |
|---|---|
| legacy | `_legacy.py` (12,233 lines: handler, SQL, runner, AI, everything) |
| application | `services/`, and the feature packages `runner/`, `flows/`, `ai/`, `knowledge/`, `monitors/`, … |
| infrastructure | `storage/` |
| interface | `server/` (`routes/*`, `handler`, `auth`) |
| main | `bootstrap.py`, `runtime.py`, `__init__.py` |

What is not visible in the imports: **the route modules run inside `_legacy.py`'s globals.**
`server/routes/__init__.py: bind()` rebuilds each route function with `_legacy`'s namespace. That is why
`routes/knowledge.py` can use `store` and `current_user_id` with no import and write SQL inline. The
feature packages are only re-exports of `_legacy` names.

Target, one feature at a time (a vertical slice per feature):

```
app/domain/<feature>.py              pure rules (variable resolution, assertions, flow graph checks)
app/application/<feature>/           use cases + ports (typing.Protocol: NotesRepository, HttpTransport, …)
app/infrastructure/<what>.py         the store, HTTP transport, file vault, cache — implementing the ports
app/interface/http/<feature>.py      parse → use case → JSON; no SQL
```

A feature is done when its route group has left `GROUPS` in `routes/__init__.py`, with its functions
importing what they use. Schema changes go only in a versioned `Migration(n)` in `services/migration.py`.

### API workspace UI — `apps/api/frontend` (26k lines in `src/`, 19k in `public/`)

| Layer | Folders |
|---|---|
| legacy | `src/runtime/` (`workspaceRuntime.js`, 19,604 lines of jQuery) |
| infrastructure | `src/desktop/`, `src/auth/` |
| interface | `src/components/`, `src/workspace/`, `src/studio/`, `src/App.tsx` |
| (outside the graph) | `public/*.js`: 57 scripts loaded globally by `index.html` |

The 57 global scripts are the main problem. They talk to each other by patching shared objects:

- 8 patch `$.ajax`,
- 29 watch the whole page for DOM changes,
- 29 reach into `window.__AEW`.

Their order in `index.html` is an invisible dependency graph. Target:

- New code goes in `src/` under `domain/`, `application/`, `infrastructure/` and `interface/`.
- The workspace exposes explicit extension points (request sent or answered, panel opened, workspace
  changed) instead of patchable globals.
- Each public script moves into `src/` as a module that uses those extension points, and leaves
  `index.html`.

The counters in the baseline (scripts, ajax patches, page watchers) record this, and they may only go down.

### Shell — `shell/src` (2k lines)

This module is small and already in the right shape: `components/` (interface), `store.ts` and `router.ts`
(application), and `bridge.ts`, `session.ts`, `api.ts`, `maps.ts`, `updates.ts` (infrastructure). The
components call `bridge`/`session` directly (17 imports). For something this size, that is accepted and
recorded. Use cases should be added to `store`/`router` instead of to components.

What the shell sends is typed by the contract: `scripts/gen-studio-messages.mjs` writes
`shell/src/studioMessages.ts` from `contracts/studio-messages.json`, and `send`/`ask` take only a type the
frame accepts, with its fields. The build and `npm test` fail when the file no longer matches the contract.

## 4. Contracts between modules

| Between | Contract | Where |
|---|---|---|
| shell ⇄ frames | postMessage types, fields, direction, replies | `contracts/studio-messages.json` (32 types) |
| gateway → engines | the signed-in person (signed with `STUDIO_SSO_SECRET`); the account calls | `gateway/server.mjs`, `apps/diagram/server/src/studio.ts` |
| engines → database | one schema each (`isodraw`, `apiclient`); never read the other's | `scripts/database.mjs` |
| engine → browsers | SSE `/api/events`, `/api/admin/live`; WebSocket `/presence`; long-poll `/api/feature-flags/watch` | each engine's routes |

A new message type is added to `contracts/studio-messages.json` first. The checker counts any type that
is used in code but missing from the contract.

## 5. How the rule is enforced

`node scripts/check-architecture.mjs`, also run first in `npm run build` (and so in the Docker build) and
in `npm test`:

1. Every source file must belong to a layer. A new file in no layer fails the check until it is placed.
2. Every relative import is checked against the table in section 2. A new import that breaks it fails the
   build and names the file and the layers.
3. The counters (`_legacy.py` lines, `workspaceRuntime.js` lines, `app.ts` lines, public scripts, ajax
   patches, page watchers, undeclared messages) may not grow.
4. After fixing violations, `--write` locks the smaller baseline in. `--report` groups what is left by
   layer pair.

`--write` is for recording a gain. Never use it to admit a new violation. If a new dependency seems to
need the wrong direction, the fix is a port: declare the interface in application and pass the
implementation in from main.

## 6. Order of the work (phases 3+)

Each step is a working build and its own commit. Behaviour stays the same, and only the structure moves
(strangler pattern).

1. **Draw engine.** Move entity types to `domain/model.ts`. Add the `Mailer`/`Directory`/`BackupTarget`
   ports for `ops.ts`. Split `createApp` into `application/*` use cases, one group at a time, leaving
   `app.ts` as wiring.
2. **API engine.** For each route group: write its use cases and ports, an infrastructure repository with
   the SQL, and a route that calls them, then remove it from `bind()`. Start with `knowledge` (small, its
   own tables), then `history`, `workspace` and `runs`. `_legacy.py` shrinks with every step.
3. **Draw app.** The `Renderer` port is done. Next: ports in `state/ports.ts` that `cloud.ts` implements
   (`ProjectRepository`, `Session`, `AdminApi`).
4. **API workspace UI.** Add the extension points, move the public scripts into `src/` one at a time, and
   take `workspaceRuntime.js` apart by panel.
5. **Shell.** The outgoing messages are typed from the contract (done). Next: type what the shell receives,
   and give the Draw app's `state/studio.ts` the same generated types.

**Done when:** the baseline's violation list is empty, `_legacy.py` and `public/*.js` are gone, and the
counters read zero where they can.
