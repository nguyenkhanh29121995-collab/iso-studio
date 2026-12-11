# V51 — Schema / Scripts editor resize fix

## Root causes

### Schema: resizing the editor did not move `.pane-res`
1. `#schemaText` / `#aewReqSchemaText` were pinned by `!important` heights in two layers
   (the V47 viewport fix in `request-pro-next.js`, and `height:150px!important` in the built CSS).
   The native `resize:vertical` grip writes a *plain* inline height, which loses to any
   `!important` rule: the inline style became `height:466px` while the editor stayed at 342px.
   The grip moved nothing.
2. Even with a working grip the two size systems were disconnected: `.pane-req` has a fixed
   height owned by the splitter and `#reqPanel` was `overflow:auto`, so a taller editor only
   increased the panel's inner scroll height. `.pane-res` could never follow.
3. At the default split the Schema panel content was ~808px inside a ~330px panel; the
   response-schema editor's grip sat *under* `.pane-res` (editor bottom 633 vs pane bottom 582).

### Pre-request / Post-response: scrollbar cut off in the middle
1. The script editor carried its own `height:clamp(...)`, `min-height:160px` and `max-height:75vh`
   (all `!important`). Whenever the request pane was shorter than tabs + hint + 160px + hint,
   the editor overflowed `#reqPanel`, whose `overflow:hidden` clipped it. The textarea's
   scrollbar, the grip and the footer hint were cut at the pane edge.
2. Latent second layer: the global `textarea.raw{min-height:150px}` also hits the transparent
   textarea inside `.editor`, so any editor shorter than 150px clipped its own textarea
   (and scrollbar) via `.editor{overflow:hidden}`.
3. The native grip on `.editor` was dead for the same `!important` reason as Schema.

## Changes (all in `request-pro-next.js`, public + dist identical)
- Scripts: editor is `flex:1 1 0; min-height:0`, no own clamp/grip; inner textarea and
  highlight layer are exactly the editor box (`min-height:0; height:100%`).
- `#reqPanel` is a size container: hints hide below 250px, the Pre/Post row below 110px,
  so the editor always fits — including at the runtime's 120px minimum request height.
- Linked editor grips (`.aew-edgrip`) replace the native grips:
  - Schema editors: the drag resizes the editor *and* `.pane-req` by the same delta, so
    `.pane-res` follows. When the response pane hits its minimum the editor keeps growing
    inside the panel scroll and the panel scrolls to keep the grip in view.
    Editor height persists per editor in `localStorage`; double-click resets.
  - Scripts: the grip moves the split (editor fills the panel).
  - Drag freezes geometry exactly like the main splitter (`dragging`, `aew-row-resizing`,
    `aew-dock-user-sized`, drops `aew-dock-max`) and writes `t.requestPaneHeight` /
    `t.responsePaneOpen`, so `renderAll()` and tab switches keep the split.
  - With the response pane collapsed, the script grip is hidden and schema grips resize the
    editor only.
- Heights for the grip are written as inline `!important` — the only layer above the
  stylesheet `!important` rules.
- Cache key bumped to `request-pro-next.js?v=v51` (React dev index, dist index, Classic UI).

## Known limits
- The new split is written to the tab state immediately but reaches the database on the
  next workspace save (the helper has no access to `queueWorkspaceSave`). The main splitter
  behaviour is unchanged.

## Verification
- New `tests/check_v51_editor_resize.py` (Chromium, real pointer drags): 9/9 PASS.
- Re-run: script editor viewport 7/7, V50 schema tools 11/11, V38 15/15, V39 16/16,
  P0–P7 32/32, V37 build integrity 18/18, V36 8/8, V42, V43, V44 large response, V40, V45,
  `check_server.py` — PASS.
- Pre-existing failures, identical on the unmodified V50 package: `check_v44_response_tools_splitter`
  (3 checks) and `check_v41_response_tools` (validation modal intercepts a click).
