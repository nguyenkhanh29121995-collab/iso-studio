"""V110 — every feature of the tool that an administrator can switch off (the feature registry).

One source of truth for both sides:
  * the server blocks a disabled feature's API routes (HTTP 403, see feature_flags.FeatureFlagService.blocked);
  * the browser hides and blocks its controls, closes its views and drops its commands / shortcuts
    (frontend/public/feature-flags.js reads this registry from GET /api/feature-flags).

Keys form a tree: "request" > "request.auth" > "request.auth.oauth2". Switching a node off switches off everything
under it. A top-level node is a group in the admin panel.

Per feature:
  ui     CSS selectors of its controls/containers. Hidden (display:none) and every click / key / drag on them is
         blocked while the feature is off.
  views  Named places the runtime knows how to close or skip. The browser turns most of them into selectors:
           left:<panel>   left rail panel          right:<panel> right rail panel     rt:<tab>  request section
           st:<tab>       response section         view:<mode>   response body view   tool:<t>  workspace tool
           wss:<tab>      workspace-settings tab   theme:<id>    theme                foot:<t>  footer tab
           ct:<tab>       collection-tab section   cfg:<tab>     runner config tab    script:<pre|post>
           auth:<type>    request auth type        bmode:<mode>  request body mode    rawlang:<lang>
           khome:<view>   knowledge home view      tab:<kind>    special tab kind (placeholder while off)
           eng:<id>       Engineering Center feature            engtab:<id> Engineering Center section
           cmd:<id>       command-palette command  key:<combo>[@scope]  keyboard shortcut (blocked while off)
  api    "METHOD /path" patterns. METHOD is GET/POST/DELETE/PUT/PATCH or *; a trailing * is a prefix match.
  locked Cannot be switched off (the admin panel itself, signing in/out).
"""

GROUP_ORDER = []          # filled below, in declaration order
REGISTRY = []


def F(key, label, desc="", ui=(), views=(), api=(), locked=False):
    entry = {"key": key, "label": label, "desc": desc, "ui": list(ui), "views": list(views), "api": list(api)}
    if locked:
        entry["locked"] = True
    REGISTRY.append(entry)
    if "." not in key:
        GROUP_ORDER.append(key)
    return entry


# --------------------------------------------------------------------------------------------- request builder
F("request", "Request builder", "The URL bar, request sections and everything used to build and send a request.",
  ui=[".urlbar", "#resolved", ".pane-req", "#splitter"], views=["tab:request"])
F("request.send", "Send requests", "Send button, Ctrl+Enter and cancelling an in-flight request.",
  ui=["#send", "#cancelSend", "#cancelInline"],
  views=["cmd:send-request", "cmd:cancel-request", "key:Ctrl+Enter"],
  api=["POST /api/send", "POST /api/send/start", "GET /api/send/job/*", "POST /api/cancel/*"])
F("request.save", "Save requests", "Save button, Ctrl+S and the save-to-collection dialog.",
  ui=["#save", "#doSave"], views=["cmd:save-request", "key:Ctrl+S"])
F("request.tabs", "Request tabs", "Open, duplicate and close tabs (New tab, tab menu, Ctrl+T / Ctrl+W, tab overflow).",
  ui=["#newTab", "[data-tab-action]", "#tabstrip [data-close]", "#tabOverflowButton", "[data-tab-overflow]"],
  views=["cmd:new-request-tab", "cmd:close-tab", "key:Ctrl+T", "key:Ctrl+W", "key:Ctrl+Alt+W"])
F("request.revert", "Revert to saved", "Throw away unsaved changes of a request tab (tab menu, Ctrl+Alt+Z).",
  ui=['[data-tab-action="revert-tab"]'], views=["key:Ctrl+Alt+Z"])
F("request.method", "HTTP method picker", "Change the request method (GET, POST, PUT…).",
  ui=["#methodButton", "#methodMenu"])
F("request.params", "Query params", "The Params section.", views=["rt:params", "key:Alt+Shift+1"])
F("request.auth", "Authorization", "The Authorization section and its auth types.", views=["rt:auth", "key:Alt+Shift+2"])
F("request.auth.inherit", "Inherit auth from parent", "Use the collection's / folder's authorization.", views=["auth:inherit"])
F("request.auth.bearer", "Bearer token", "", views=["auth:bearer"])
F("request.auth.basic", "Basic auth", "", views=["auth:basic"])
F("request.auth.apikey", "API key", "", views=["auth:apikey"])
F("request.auth.oauth2", "OAuth 2.0", "OAuth 2.0 auth type and fetching tokens.", ui=["#oauthFetchToken"],
  views=["auth:oauth2"], api=["POST /api/oauth/token"])
F("request.headers", "Headers", "The Headers section (including auto-generated headers).",
  ui=["#toggleAuto"], views=["rt:headers", "key:Alt+Shift+3"])
F("request.body", "Body", "The Body section and its body types.", views=["rt:body", "key:Alt+Shift+4"])
F("request.body.form", "form-data", "multipart/form-data bodies (text and file fields).", views=["bmode:form"])
F("request.body.urlenc", "x-www-form-urlencoded", "", views=["bmode:urlenc"])
F("request.body.raw", "Raw body", "JSON, text, XML and HTML bodies.", views=["bmode:raw"])
F("request.body.soap", "SOAP envelopes", "SOAP body type, envelope builder and WSDL operations.",
  ui=["#soapEnvelope", ".soap-bar"], views=["rawlang:soap"])
F("request.body.views", "Body table & preview views", "Show a raw body as a table or as rendered HTML/XML.",
  ui=['[data-bview="table"]', '[data-bview="preview"]'])
F("request.body.beautify", "Beautify & fold body", "Reformat JSON/XML bodies (Ctrl+B) and fold blocks.",
  ui=["#beautify", "#unfoldAll", "[data-fold]"], views=["key:Ctrl+B"])
F("request.scripts", "Scripts", "Pre-request and post-response (test) scripts.", views=["rt:scripts", "key:Alt+Shift+5"],
  api=["POST /api/run-scripts/*"])
F("request.scripts.pre", "Pre-request scripts", "Run a script before each request is sent.",
  ui=["#snipPre"], views=["script:pre"])
F("request.scripts.post", "Post-response scripts & tests", "Run tests after each response (pm.test / pm.expect).",
  ui=["#snipTests"], views=["script:post"])
F("request.schema", "Schema validation", "Response and request JSON-schema checks, schema ↔ body generation.",
  ui=["#snipSchema", "#saveSchema", "#checkSchema", "#aewSaveReqSchema", "#aewValidateReq", "#aewSchemaFromBody",
      "#aewApplySchemaExample"],
  views=["rt:schema", "key:Alt+Shift+6"], api=["* /api/schemas", "POST /api/validate"])
F("request.settings", "Request settings", "HTTP version, TLS, redirects, proxy, timeouts per request.",
  ui=["#resetSettings"], views=["rt:settings", "key:Alt+Shift+7"])
F("request.resolved", "Resolved URL preview", "The line under the URL that shows the URL with variables filled in.",
  ui=["#resolved"])
F("request.inlineVars", "Inline variable editing", "Edit a {{variable}}'s value right in the URL bar and its hover card.",
  ui=[".env-inline", ".var-tip"])
F("request.varSuggest", "Variable autocomplete", "Suggestions while typing {{ in the URL, headers and bodies.",
  ui=[".sugg", ".condition-suggest"])
F("request.curlPaste", "Paste cURL into the URL bar", "Pasting a cURL / fetch / PowerShell command fills the whole request.")
F("request.dynamicVars", "Dynamic variables", "{{$guid}}, {{$timestamp}}, {{$randomInt}}… in requests.")
F("request.code", "Code snippets", "Code button and the Code laboratory panel (cURL, JS, Python, Java…).",
  ui=["#code", "#codePane", "#codeSettings", "#saveCodeSettings", "#copyDrawerCurl"], views=["right:code"])
F("request.docs", "Request documentation", "Docs button: documentation for the open request.",
  ui=["#reqDocs"], api=["GET /api/docs/request/*", "GET /api/docs/spec/req/*"])
F("request.details", "Request details", "Description, tags and schema link of a request (Request details panel).",
  ui=["#detailsPane"], views=["right:details"])
F("request.offline", "Offline mode", "Return a simulated echo response instead of sending over the network.",
  ui=["#offlineWrap"])
F("request.proxy", "Browser proxy settings", "The proxy settings button in the top bar.", ui=["#setBtn", "#doProxy"])

# --------------------------------------------------------------------------------------------- response
F("response", "Response viewer", "The response pane and everything in it.",
  ui=[".pane-res"], api=["* /api/response", "* /api/response/*", "GET /api/responses", "POST /api/response-delete/*"])
F("response.views", "Response body views", "Pretty / Tree / Table / Raw / Preview views of a response body.")
F("response.views.pretty", "Pretty view", "", views=["view:pretty"])
F("response.views.tree", "Tree view", "", views=["view:tree"])
F("response.views.table", "Table view", "", views=["view:table"])
F("response.views.raw", "Raw view", "", views=["view:raw"])
F("response.views.preview", "Preview view", "Rendered HTML/XML preview.", views=["view:preview"])
F("response.cookies", "Response cookies", "The Cookies section of a response.", views=["st:cookies"])
F("response.headers", "Response headers", "The Headers section of a response.", views=["st:headers"])
F("response.tests", "Test results", "The Test Results section of a response.", views=["st:tests"])
F("response.timing", "Timing", "The Timing section (DNS, connect, TLS, TTFB…).", views=["st:timing"])
F("response.find", "Search in response", "Find text in a response (Ctrl+F).", ui=[".aew-find-btn", ".aew-find"],
  views=["key:Ctrl+F@#resPanel"])
F("response.filter", "JSONPath filter", "Filter a JSON response with JSONPath (Ctrl+Shift+F).",
  ui=[".aew-rf-btn", ".aew-rf-bar"], views=["key:Ctrl+Shift+F"])
F("response.copy", "Copy response", "Copy the body or the headers.", ui=["#copyRes", '[data-m="body"]', '[data-m="headers"]'])
F("response.download", "Save response to file", "Download a response body.",
  ui=["#dlRes", '[data-m="file"]', "#saveRes"])
F("response.examples", "Saved examples", "Save responses as examples and browse them.",
  ui=['[data-m="example"]', "#doExample", "#savedResPanel", "[data-sr-view]", "[data-sr-view-old]", "[data-sr-del]"])
F("response.history", "Earlier responses", "Earlier responses of the same request (History button).",
  ui=["#rhBtn", ".rh-menu", ".rh-pill"])
F("response.compare", "Compare responses", "Diff with the previous response, Compare… and history compare.",
  ui=["#aewDiffBtn", '[data-m="compare"]', "[data-hist-compare]", ".hist-compare-btn"])
F("response.wrap", "Line wrap", "Wrap long lines in the response viewer.", ui=["#wrapBtn"])
F("response.clear", "Clear response", "", ui=['[data-m="clear"]'])
F("response.menu", "Response menu", "The ⇩ menu and ⋯ more-actions menu of the response.", ui=["#resMenu", ".aew-more"])

# --------------------------------------------------------------------------------------------- collections
F("collections", "Collections", "The Collections sidebar and collection management.",
  ui=['[data-left-panel="collections"]'], views=["left:collections"])
F("collections.create", "Create collections, folders & requests", "New collection, Add request, Add folder.",
  ui=["#newCol", "[data-new]", "#doCol", "#doFolder", '[data-node-action="new-request"]', '[data-node-action="new-folder"]',
      '[data-node-action="folder-request"]', '[data-node-action="folder-folder"]', "#hxNewCol", "#hxNewColRow"])
F("collections.open", "Open saved requests", "Open a saved request from the sidebar or the command palette.",
  ui=['[data-node-action="open-req"]'])
F("collections.rename", "Rename", "Rename collections, folders and requests.",
  ui=['[data-node-action="rename-col"]', '[data-node-action="rename-req"]', '[data-node-action="folder-rename"]',
      "#doRenameCol", "#doRenameReq", "[data-ct-rename]"])
F("collections.duplicate", "Duplicate", "Duplicate collections, folders and requests.",
  ui=['[data-node-action="duplicate-col"]', '[data-node-action="duplicate-req"]', '[data-node-action="folder-duplicate"]',
      '[data-tab-action="duplicate-req"]'])
F("collections.delete", "Delete", "Delete collections, folders and requests.",
  ui=['[data-node-action="delete-col"]', '[data-node-action="delete-req"]', '[data-node-action="folder-delete"]', "[data-del]"])
F("collections.reorder", "Drag & drop", "Reorder and move items in the collection tree by dragging.",
  views=["drag:#sideBody [data-col]", "drag:#sideBody [data-open]", "drag:#sideBody [data-folder]"])
F("collections.search", "Search collections", "The search box above the collection tree.", ui=["#collectionSearch"])
F("collections.share", "Share collections", "", ui=['[data-node-action="share-col"]'])
F("collections.overview", "Collection tab", "The collection page: overview, docs, auth, scripts, variables, runs.",
  views=["tab:collection"], api=["GET /api/collections/*"])
F("collections.overview.docs", "Collection documentation section", "", views=["ct:docs"])
F("collections.overview.auth", "Collection authorization", "Auth set on a collection and inherited by its requests.",
  views=["ct:auth"])
F("collections.overview.scripts", "Collection scripts", "Scripts set on a collection.", views=["ct:scripts"])
F("collections.overview.runs", "Collection runs section", "", views=["ct:runs"])
F("collections.variables", "Collection & global variables", "Collection and global variable editors.",
  ui=["#saveVars", "[data-var-del]", "[data-ct-vars-save]"], views=["tool:vars", "ct:variables"])
# (no API block: sending resolves {{variables}} through /api/variables and scripts persist pm.*.set() through it)
F("collections.import", "Import", "Import collections (Postman, cURL, WSDL, OpenAPI files).",
  ui=["#importCol", "#chooseCollectionFile", "#chooseCollectionFileFooter", "#importDrop", "#importText", "#colFile"],
  views=["drop:#importDrop"], api=["POST /api/import"])
F("collections.import.openapi", "Import OpenAPI / Swagger", "OpenAPI import wizard.",
  ui=["#openOpenapiWizard", "#oapiChooseFile", "#oapiNext1", "#oapiNext3", "#oapiNext4"],
  api=["POST /api/openapi/import", "POST /api/openapi/parse"])
F("collections.import.wsdl", "Import WSDL (SOAP)", "Build a SOAP collection from a WSDL.",
  ui=["#openWsdlImport", "#wsdlChooseFile", "#wsdlGo"], api=["POST /api/import/wsdl"])
F("collections.import.curl", "Import cURL", "Paste a cURL command into the import box.")
F("collections.export", "Export", "Export collections as Postman collections.",
  ui=["[data-exp]", '[data-node-action="export-col"]', "[data-ct-export]"], api=["* /api/export"])
F("collections.export.openapi", "Export OpenAPI", "Export a collection as an OpenAPI document.",
  ui=['[data-node-action="export-openapi"]'], api=["POST /api/openapi/export"])
F("collections.versions", "Version history", "Snapshots of a collection, diff and restore.",
  ui=["#saveVersion", "[data-restore]"], views=["tool:versions"], api=["* /api/versions*"])
F("collections.docs", "Documentation generator", "Generate, edit and download API documentation.",
  ui=["#genDocs", "#dlDocsMd", "#dlDocsHtml", "#docsFull", "#dlDocsMdFull", "#dlDocsHtmlFull", "[data-swact]", "#docCopy",
      "#docDownload"],
  views=["tool:docs"], api=["GET /api/docs/*", "POST /api/docs/overlay/*"])
F("collections.contracts", "Contract tests", "Generate contract tests for a collection.",
  ui=['[data-node-action="contract-tests"]'], api=["* /api/engineering/contracts/tests"])

# --------------------------------------------------------------------------------------------- environments
F("environments", "Environments", "Environment picker, editor and the Environments sidebar.",
  ui=['[data-left-panel="environments"]', ".envbar"], views=["left:environments", "right:env", "cmd:open-environments"])
F("environments.switch", "Switch environment", "The environment picker in the top bar.", ui=["#envPicker", "#envMenu"])
F("environments.quickLook", "Quick Look", "Every variable in force, by scope (eye button).",
  ui=["#envQuickLook", "[data-ql-copy]", "[data-ql-edit]"])
F("environments.edit", "Edit environment variables", "Edit values, persist / reset current values.",
  ui=["#envEdit", "[data-env-edit]", '[data-kvsave="env"]', "#envResetAll", "#envPersistAll"])
F("environments.manage", "Create, rename & delete environments", "",
  ui=["#addEnv", "#envSidebarAdd", "#renameEnv", "#doRenameEnv", "#deleteEnv"])

# --------------------------------------------------------------------------------------------- history
F("history", "History", "The History sidebar: every request sent and every collection run.",
  ui=['[data-left-panel="history"]'], views=["left:history"],
  api=["GET /api/history", "GET /api/history/*", "DELETE /api/history", "DELETE /api/history/*", "POST /api/history/*"])
F("history.search", "Search & filter history", "", ui=["#hxSearch", "#hxFilterBtn", "#hxFilters", "#hxClearQ"],
  api=["GET /api/history/search"])
F("history.delete", "Delete & clear history", "Delete entries, bulk delete and Clear.",
  ui=["#hxClear", "#clearHist", "#doClearHist", "#hxSelDelete"], views=["key:Delete@.hx-root", "key:Backspace@.hx-root"],
  api=["DELETE /api/history", "DELETE /api/history/*", "POST /api/history/bulk-delete"])
F("history.save", "Save history to a collection", "Save selected history entries as requests.",
  ui=["#hxSelSave", "#hxDoSave", "#hxSaveTarget", "#hxSaveName"])
F("history.export", "Export history", "", api=["GET /api/history/export"])
F("history.runs", "Run history", "Collection-run entries in History.", ui=["[data-hist-run]"])

# --------------------------------------------------------------------------------------------- runner
F("runner", "Collection runner", "Run whole collections, see results and every past run.",
  ui=["[data-run]", '[data-node-action="run-col"]', "[data-ct-run]"],
  views=["tab:runner", "tab:run-results", "tab:all-runs", "cmd:run-collection"],
  api=["POST /api/run", "GET /api/run/*", "GET /api/runs", "GET /api/runs/*", "DELETE /api/runs/*", "POST /api/run-stop/*",
       "POST /api/run-stats/*", "GET /api/run-tasks/*", "POST /api/run-tasks/*"])
F("runner.performance", "Performance runs", "Load / performance mode of the runner.", views=["cfg:performance"])
F("runner.dataFiles", "Data files", "Iterate a run over a CSV / JSON data file.", ui=["#cfgDataPick", "#cfgDataClear"],
  api=["POST /api/data"])
F("runner.schedule", "Scheduled runs", "Run a collection on a schedule.",
  ui=['label:has(> input[data-how="schedule"])', 'input[data-how="schedule"]', "#schSave", "[data-sch-run]",
      "[data-sch-toggle]", "[data-sch-del]"])
F("runner.cli", "CLI command", "Copy the command that runs a collection from a terminal / CI.",
  ui=['label:has(> input[data-how="cli"])', 'input[data-how="cli"]', "#cliCopy"])
F("runner.advanced", "Advanced run settings", "Retries, parallel runs, stop on failure.", ui=["#advToggle"])
F("runner.export", "Export run results", "", ui=["#rvExport", "[data-rv-export]"], api=["GET /api/run-export/*"])
F("runner.allRuns", "All runs", "The View-all-runs page.", ui=["#rvViewAll"], views=["tab:all-runs"])
F("runner.comments", "Run comments", "", api=["POST /api/run-comment/*"])
F("runner.console", "Run console", "Per-request console of a run.", ui=["[data-rv-console]"])

# --------------------------------------------------------------------------------------------- flows
F("flows", "Flows (workflows)", "Visual multi-request workflows.",
  ui=['[data-left-panel="flows"]'], views=["left:flows", "tab:flow", "cmd:open-workflows", "cmd:run-workflow"],
  api=["* /api/flows", "* /api/flows/*"])
F("flows.create", "Create & duplicate flows", "", ui=["#flowSidebarAdd", "#flowDuplicateBtn"])
F("flows.edit", "Edit flows", "Add blocks, conditions and notes, connect and change steps.",
  ui=["#flowAddStep", "#flowAddCondition", "#flowAddNote", "[data-flow-node-del]", "[data-flow-node-menu]",
      "[data-flow-node-quickedit]", "[data-flow-generic-edit]", "#flowUndo", "#flowRedo", ".flow-title[data-flow-rename]"])
F("flows.delete", "Delete flows", "", ui=["#flowDeleteBtn"])
F("flows.import", "Import flows", "", ui=["#flowSidebarImport", "#flowImportFile"], api=["POST /api/flows/import"])
F("flows.run", "Run flows", "", ui=["#flowRunBtn", "#flowRunCaret", "[data-flow-run-opt]"], views=["cmd:run-workflow"],
  api=["POST /api/flows/run"])
F("flows.debug", "Flow debugger", "Step mode, breakpoints, replay.", ui=["#flowDebugBtn", "[data-flow-debug]", "[data-flow-bp]"],
  api=["POST /api/flows/debug/*"])
F("flows.studio", "Flow Studio", "Full-screen flow canvas.", ui=["#flowStudioBtn"])
F("flows.logs", "Flow run logs", "", ui=["#flowHistoryBtn"], api=["POST /api/flows/last-run"])

# --------------------------------------------------------------------------------------------- knowledge
F("knowledge", "Knowledge", "Notes linked to requests, the knowledge graph and the vault.",
  ui=['[data-left-panel="knowledge"]'],
  views=["left:knowledge", "tab:knowledge-note", "tab:knowledge-home", "rt:knowledge", "key:Alt+Shift+8",
         "cmd:open-knowledge-graph", "cmd:open-knowledge-vault", "cmd:new-knowledge-note"],
  api=["* /api/knowledge/*"])
F("knowledge.notes", "Create & edit notes", "",
  ui=["#knowledgeSidebarAdd", "#khomeNew", "[data-knowledge-create]", "#knDeleteBtn"], views=["cmd:new-knowledge-note"])
F("knowledge.graph", "Knowledge graph", "", ui=["#knowledgeSidebarGraph", "#knGraphFromNote"],
  views=["khome:graph", "cmd:open-knowledge-graph"], api=["GET /api/knowledge/graph"])
F("knowledge.vault", "Knowledge vault sync", "", ui=["#khomeSync"], views=["khome:vault", "cmd:open-knowledge-vault"],
  api=["* /api/knowledge/vault"])
F("knowledge.links", "Link notes & requests", "",
  ui=["#knAddLink", "#reqKnAddLink", "[data-kn-unlink]", "#knLinkConfirm"], views=["rt:knowledge", "key:Alt+Shift+8"],
  api=["* /api/knowledge/links"])

# --------------------------------------------------------------------------------------------- AI
F("ai", "AI", "Every AI feature: assistant, AI debug, AI tests, AI documentation.",
  ui=['[data-right-panel="ai"]'], views=["right:ai", "cmd:open-ai-assistant", "cmd:open-ai-activity"], api=["* /api/ai/*"])
F("ai.chat", "AI assistant chat", "", ui=["#aiSend", "#aiInput"], views=["cmd:open-ai-assistant"],
  api=["POST /api/ai/chat"])
F("ai.conversations", "Conversation history", "",
  ui=["#aiConvoList", "#aiNewChat", "#aiClearChat", ".ai-convo-item", "[data-convo-del]"],
  api=["* /api/ai/conversations", "* /api/ai/conversations/*"])
F("ai.settings", "AI providers & keys", "Providers, models, API keys and custom providers.",
  ui=["#aiOpenSettings", "#aiKeyEdit", "#cpAdd", "[data-cp-edit]", "[data-cp-del]"],
  api=["* /api/ai/settings", "* /api/ai/custom-providers", "GET /api/ai/providers"])
F("ai.activity", "AI activity log & undo", "", ui=["[data-ai-activity-undo]"], views=["cmd:open-ai-activity"],
  api=["* /api/ai/activity", "POST /api/ai/activity/undo"])
F("ai.automation", "AI automation settings", "", api=["* /api/ai/automation-settings"])
F("ai.debug", "AI Debug", "Analyze the current request and response with AI.", ui=["#aewAiDebug"])
F("ai.tests", "AI Tests", "Generate Postman-compatible tests with AI.", ui=["#aewAiTests"])
F("ai.docs", "AI documentation", "AI-written API documentation.",
  ui=["#docsApplyAi", "#docsSkipAi", "#docsAiProvider", "#docsAiModel"], api=["POST /api/docs/ai/*"])
F("ai.privacy", "AI privacy & redaction", "Redact secrets before they reach a provider.",
  views=["eng:ai-privacy", "engtab:ai"], api=["POST /api/ai/redact"])

# --------------------------------------------------------------------------------------------- workspace tools
F("tools", "Workspace tools", "The Workspace tools panel.", ui=['[data-right-panel="tools"]', "#toolsPane"],
  views=["right:tools", "cmd:open-workspace-tools"])
F("tools.search", "Workspace search", "Search requests by name, URL, method or tag.", ui=["#wsSearch", "[data-goto]"],
  views=["tool:search"], api=["GET /api/search"])
F("tools.metrics", "Metrics", "Request metrics dashboard.", views=["tool:metrics"], api=["GET /api/metrics"])
F("tools.mocks", "Mock server", "Mock endpoints served under /mock/.",
  ui=["#saveMock", "#mockFromResponse", "[data-mock-open]", "[data-mock-edit]", "[data-mock-del]"],
  views=["tool:mocks"], api=["* /api/mocks", "* /mock/*"])
F("tools.monitors", "Monitors", "Scheduled checks of requests and the Monitor log.",
  ui=["#saveMonitor", "[data-mon-toggle]", "[data-mon-run]", "[data-mon-del]", '[data-node-action="monitor-req"]',
      "#goMonitors", "#arGoMonitors"],
  views=["tool:monitors", "foot:monitors", "cmd:open-monitor"], api=["* /api/monitors", "GET /api/monitor-events"])

# --------------------------------------------------------------------------------------------- engineering center
F("eng", "Engineering Center", "API discovery, operations, protocols, contracts, team and debug tools.",
  ui=["#engineeringCenterButton"],
  views=["cmd:open-api-discovery", "cmd:open-workspace-health", "cmd:open-trace-explorer"],
  api=["* /api/engineering/*", "GET /api/engineering/capabilities"])
_ENG = [
    ("source-discovery", "discovery", "Source API discovery", "Scan Spring Boot, Node, Laravel and Python routes.",
     ["* /api/engineering/discovery/*", "* /api/engineering/fs/browse"], ["cmd:open-api-discovery"]),
    ("source-watch", "discovery", "Incremental source watch", "Watch source folders and rescan what changed.",
     ["* /api/engineering/projects", "* /api/engineering/projects/*"], []),
    ("workspace-health", "operations", "Workspace health", "Broken references, invalid workflow edges, unsafe config.",
     ["* /api/engineering/health", "* /api/engineering/health/*"], ["cmd:open-workspace-health"]),
    ("trace-explorer", "operations", "Trace explorer", "Follow one correlation ID across requests and runs.",
     ["* /api/engineering/traces", "* /api/engineering/traces/*"], ["cmd:open-trace-explorer"]),
    ("error-knowledge", "operations", "Error knowledge base", "Group repeated failures.", ["* /api/engineering/errors"], []),
    ("variable-lineage", "operations", "Variable lineage", "Where variables are defined, used and overridden.",
     ["* /api/engineering/lineage", "* /api/engineering/environment/resolve"], []),
    ("workflow-debugger", "operations", "Workflow debugger", "Pause, inspect, resume and replay workflows.",
     ["* /api/engineering/debug/*"], []),
    ("performance-profiler", "operations", "Performance profiler", "Latency percentiles from captured runs.",
     ["* /api/engineering/profiler/*"], []),
    ("plugin-sdk", "operations", "Plugin SDK", "Permission-gated plugin panels.", ["* /api/engineering/plugins",
                                                                                    "* /api/engineering/plugins/*"], []),
    ("desktop-bridge", "operations", "Desktop bridge", "Native file dialogs and secure app data.", [], []),
    ("git-sync", "integrations", "Git workspace sync", "Export redacted workspace files to Git.",
     ["* /api/engineering/git"], []),
    ("message-queues", "integrations", "Kafka & RabbitMQ", "Publish, peek, consume and replay messages.",
     ["* /api/engineering/message-queues", "* /api/engineering/message-queues/*"], []),
    ("network-security", "integrations", "Network & TLS", "DNS, TLS certificates, proxies.",
     ["* /api/engineering/network/*"], []),
    ("network-timeline", "debug", "Network timeline", "DNS, connect, TLS, TTFB and download phases.",
     ["* /api/debug/*"], []),
    ("oauth-pkce", "auth", "OAuth 2.0 + PKCE", "Authorization URLs and token exchange.", ["* /api/oauth/pkce"], []),
    ("cookie-jar", "auth", "Cookie Jar & secrets", "Scoped cookies and encrypted secrets.",
     ["* /api/cookies", "* /api/secrets"], []),
    ("graphql", "protocols", "GraphQL", "GraphQL operations and schema introspection.", ["* /api/graphql/*"], []),
    # /api/proto/* serves both: connect is checked against its {kind}, the rest only when both are off
    ("websocket", "protocols", "WebSocket", "Connect, send messages and review the session.", [], []),
    ("sse", "protocols", "Server-Sent Events", "Connect to an SSE endpoint.", [], []),
    ("grpc", "protocols", "gRPC runtime", "Inspect services and call methods.", ["* /api/grpc/*"], []),
    ("visual-tests", "tests", "Visual tests", "Compare rendered results.", [], []),
    ("data-runner", "tests", "Data runner", "Parameterized tests with reusable data.",
     ["* /api/runner/data/*", "* /api/testing/*"], []),
    ("cli-runner", "tests", "CLI/CI runner", "Run collections in automation.", [], []),
    ("contract-intelligence", "contracts", "Contract intelligence", "Compare API contracts, classify breaking changes.",
     ["* /api/contracts/*"], []),
    ("resource-rbac", "team", "Resource-level RBAC", "Owner/Admin/Editor/Runner/Viewer access per resource.",
     ["* /api/engineering/rbac", "* /api/engineering/rbac/*"], []),
    ("collaboration", "team", "Collaboration", "Members, comments and shared activity.", ["* /api/collaboration/*"], []),
    ("audit-log", "team", "Audit log", "Who changed workspace resources and when.", ["GET /api/audit"], []),
]
for _id, _tab, _label, _desc, _api, _views in _ENG:
    F("eng." + _id, _label, _desc, views=["eng:" + _id] + _views, api=_api)
F("eng.db-tools", "Database seeding tools", "Database connections and fake-data preview/insert (API).",
  api=["* /api/db/*"])
F("eng.backups", "Engineering backups & migrations", "Engineering-side backup and migration endpoints.",
  api=["* /api/engineering/backups", "* /api/engineering/migrations"])

# --------------------------------------------------------------------------------------------- workspace settings
F("workspace", "Workspace settings", "The Workspace settings dialog.", ui=["#openWorkspaceSettings"])
F("workspace.layout", "Sidebar sections", "Choose which sidebar sections are shown (per user).",
  ui=["[data-ws-toggle]", "#wsScriptVault"], views=["wss:workspace"])
F("workspace.storage", "Storage", "SQLite / PostgreSQL storage, test and migrate.",
  ui=["#storageTest", "#storageSaveRestart", "#migrateSqlitePg", "#migratePgSqlite"], views=["wss:storage"],
  api=["* /api/storage/*"])
F("workspace.dataSafety", "Data safety", "Backups and data retention.", views=["wss:data"])
F("workspace.dataSafety.backups", "Backups & restore", "",
  ui=["#backupWorkspace", "#refreshBackups", ".commercial-restore", "[data-backup-path]"],
  api=["GET /api/backups", "POST /api/backups/*"])
F("workspace.dataSafety.history", "Workspace history", "Restore points of collections, requests and environments; restore an earlier state.",
  ui=["#wsHistory", "[data-wsh-restore]", "#wshCreate"],
  api=["GET /api/workspace/history", "POST /api/workspace/history", "POST /api/workspace/history/restore"])
F("workspace.dataSafety.retention", "Data retention", "How long history and runs are kept; clean up now.",
  ui=["#retentionSave", "#retentionRunNow", "[data-retention]"], api=["* /api/maintenance/retention*"])
F("workspace.license", "License", "Activate, import or deactivate a license.",
  ui=["#activatePersonalLicense", "#deactivatePersonalLicense", "#refreshLicense", "#aewWsImportLicense",
      "#aewWsImportLicenseFile", "#aewWsCopyDevice"],
  views=["wss:license"], api=["POST /api/license/activate", "POST /api/license/import", "POST /api/license/deactivate"])
F("workspace.diagnostics", "Diagnostics", "Product health, diagnostic bundle, observability, performance baseline.",
  ui=["#exportDiagnosticBundle", "#refreshProductHealth"], views=["wss:diagnostics"],
  api=["POST /api/diagnostics/export", "GET /api/product/health", "GET /api/observability",
       "GET /api/performance/baseline"])

# --------------------------------------------------------------------------------------------- interface
F("ui", "Interface", "Command palette, search, notifications, console, themes, help.")
F("ui.commandPalette", "Command palette", "Quick actions (Ctrl+K).", ui=[".command-hint", ".cmdk"],
  views=["key:Ctrl+K"])
F("ui.globalSearch", "Global search", "Search everything (Ctrl+P).", ui=[".gsearch"], views=["key:Ctrl+P"],
  api=["GET /api/global-search"])
F("ui.notifications", "Notifications", "The bell and its notifications.", ui=[".bell-wrap"], api=["* /api/notifications"])
F("ui.console", "Console", "The request console (footer and side panel).",
  ui=['.foot-tabs [data-foot="console"]', "#footClear", "[data-centry]"], views=["right:console", "foot:console"],
  api=["GET /api/console", "GET /api/console/*"])
F("ui.footer", "Footer panel", "The bottom panel (console and monitor log).", ui=["#footbar"])
F("ui.help", "Help center", "Help & getting started (F1).", ui=["#aewHelpBtn"], views=["key:F1"])
F("ui.shortcuts", "Keyboard shortcut sheet", "The list of shortcuts (Ctrl+/).", views=["key:Ctrl+/"])
F("ui.railHide", "Hide the tools rail", "Hide / show the right tools rail (Alt+Shift+R).", ui=["#aewRailHide"],
  views=["key:Alt+Shift+R"])
F("ui.themes", "Themes", "The theme menu and every theme.", ui=[".theme-wrap"])
for _id, _label in [("studio", "Studio"), ("studio-ink", "Studio Ink"), ("dark", "Dark"), ("light", "Light"), ("nord", "Nord"), ("dracula", "Dracula"),
                    ("solarized", "Solarized Dark"), ("solarized-light", "Solarized Light"), ("paper", "Paper"),
                    ("monokai", "Monokai"), ("onedark", "One Dark"), ("gruvbox", "Gruvbox"),
                    ("catppuccin", "Catppuccin"), ("high-contrast", "High Contrast"), ("ghlight", "GitHub Light"),
                    ("webhero", "Web-Slinger"), ("holiday", "Holiday"), ("vigilante", "Vigilante"),
                    ("orbit", "Orbit 3D"), ("chibi", "Chibi 3D"), ("apple", "Apple"), ("apple-dark", "Apple Dark"),
                    ("isometric", "Isometric")]:
    F("ui.themes." + _id, _label + " theme", "", views=["theme:" + _id])

# --------------------------------------------------------------------------------------------- accounts
F("account", "Accounts", "Account menu actions.")
F("account.password", "Change password", "", ui=["#menuChangePw", "#pwSave"], api=["POST /api/change-password"])
F("account.users", "Manage users", "Create, edit and delete user accounts (admins).",
  ui=["#menuAdmin", "#wsManageUsers", "#aewAdminUsers"], api=["* /api/admin/users", "GET /api/invite/*", "POST /api/invite/accept"])
F("account.accessLog", "Access log", "Every request made to the server (admins).", ui=["#menuAccessLog", "#aewAdminAccessLog"],
  api=["GET /api/admin/access-log"])
F("account.viewAs", "View another user's workspace", "Admins can open a user's workspace read-only.",
  ui=["[data-admin-view]"])
F("account.signOut", "Sign in & sign out", "Always available.", ui=["#menuLogout"], locked=True)
F("account.admin", "Admin panel", "This panel. Always available to admins.", ui=["#menuFeatureAdmin"], locked=True)

# --------------------------------------------------------------------------------------------- dialogs
# A dialog belongs to a feature by its title (prefix): it does not open, and closes, while that feature is off.
_MODALS = {
    "account.users": ["Manage users", "Edit user"], "account.accessLog": ["Access log"],
    "account.password": ["Change password"], "flows.create": ["Extract to Workflow"],
    "flows.edit": ["Edit condition", "Add a block", "Additional settings"], "collections.versions": ["Compare versions"],
    "response.examples": ["Saved response", "Save response as example"], "request.save": ["Save request"],
    "collections.variables": ["Save from the response", "Create Variable"], "ai.docs": ["Review AI documentation proposal"],
    "collections.rename": ["Rename request", "Rename collection"], "environments.manage": ["Rename environment"],
    "collections.create": ["New folder", "New collection"], "knowledge.links": ["Link this"],
    "collections.import": ["Import your API"], "collections.import.wsdl": ["Import a SOAP service"],
    "collections.import.openapi": ["Import OpenAPI"], "collections.export.openapi": ['Export "'],
    "response.compare": ["Compare responses"], "request.code": ["Code settings"], "history.delete": ["Clear history?"],
    "request.scripts.post": ["Add Assertion"], "ui.commandPalette": ["command-palette"],
    "ui.globalSearch": ["global-search"],
}
for _key, _titles in _MODALS.items():
    _entry = next(e for e in REGISTRY if e["key"] == _key)
    _entry["views"].extend("modal:" + t for t in _titles)

# --------------------------------------------------------------------------------------------- never blocked
# Routes every page needs to start, stay signed in, keep its data safe and hear about flag changes.
CORE_API = [
    "GET /api/ping", "POST /api/login", "GET /api/login-help", "POST /api/logout", "GET /api/me", "GET /api/account/current",
    "GET /api/workspace", "GET /api/workspace/rev", "GET /api/workspace/changes", "POST /api/workspace", "POST /api/workspace/patch", "GET /api/license/status",
    "GET /api/features", "* /api/recovery/*", "GET /api/feature-flags", "GET /api/feature-flags/watch",
    "* /api/admin/feature-flags", "* /api/admin/system", "POST /api/admin/view-as",
    # variable values are part of sending (resolution, pm.*.set persistence); only their editors can be switched off
    "* /api/variables", "POST /api/variables/patch",
]
