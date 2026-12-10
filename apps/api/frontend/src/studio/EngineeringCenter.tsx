import Editor, { loader as monacoLoader } from "@monaco-editor/react";
import { AnimatePresence, motion } from "motion/react";
import { Activity, Bot, Braces, Cookie, FlaskConical, GitCompareArrows, HeartPulse, KeyRound, Network, PanelLeftClose, PanelLeftOpen, ScanSearch, ShieldCheck, Users, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { desktopBridge } from "../desktop/bridge";
import { ProtocolPanel } from "./engineering/ProtocolStudio";
import { configureMonacoLoader } from "./monacoLoader";
configureMonacoLoader(monacoLoader);
import { DiscoveryPanel, ProjectRegistry, DiscoveryBaseUrl } from "./engineering/DiscoveryPanel";
import { OperationsPanel } from "./engineering/OperationsPanel";
import { IntegrationsPanel } from "./engineering/IntegrationsPanel";
import { AuthPanel } from "./engineering/AuthPanel";
import { TeamPanel } from "./engineering/TeamPanel";
import { TestsPanel } from "./engineering/TestsPanel";
import { ContractsPanel } from "./engineering/ContractsPanel";
import { DebugPanel } from "./engineering/DebugPanel";
import { AiPanel } from "./engineering/AiPanel";
import { type Json, api, message, rejectionMessage } from "./engineering/shared";
import type { OperationView, IntegrationView } from "./engineering/shared";
import { engCenterOn, engNotice, engOn, useFeatureFlags } from "./featureFlags";

type Tab =
  | "overview"
  | "discovery"
  | "operations"
  | "integrations"
  | "debug"
  | "auth"
  | "protocols"
  | "tests"
  | "contracts"
  | "team"
  | "ai";
const tabs: Array<[Tab, string, typeof Activity]> = [
  ["overview", "Overview", Activity],
  ["discovery", "API Discovery", ScanSearch],
  ["operations", "Operations", HeartPulse],
  ["integrations", "Git & Queues", GitCompareArrows],
  ["debug", "Debug", Activity],
  ["auth", "Auth & cookies", KeyRound],
  ["protocols", "Protocols", Network],
  ["tests", "Testing", FlaskConical],
  ["contracts", "Contracts", GitCompareArrows],
  ["team", "Team", Users],
  ["ai", "AI privacy", Bot],
];

type FeatureRoute = {
  id: string;
  capability: string;
  label: string;
  description: string;
  tab: Tab;
  view?: string;
};
const features: FeatureRoute[] = [
  {
    id: "source-discovery",
    capability: "sourceDiscovery",
    label: "Source API discovery",
    description:
      "Scan Spring Boot, Node, Laravel and Python routes into an editable collection.",
    tab: "discovery",
  },
  {
    id: "source-watch",
    capability: "projectRegistry",
    label: "Incremental source watch",
    description:
      "Watch registered source folders and rescan only files that changed.",
    tab: "discovery",
  },
  {
    id: "workspace-health",
    capability: "workspaceHealth",
    label: "Workspace health",
    description:
      "Find broken references, invalid workflow edges and unsafe configuration.",
    tab: "operations",
    view: "health",
  },
  {
    id: "trace-explorer",
    capability: "executionTrace",
    label: "Trace explorer",
    description:
      "Follow one correlation ID across HTTP, workflows, databases and queues.",
    tab: "operations",
    view: "traces",
  },
  {
    id: "error-knowledge",
    capability: "errorKnowledge",
    label: "Error knowledge base",
    description: "Group repeated failures and keep their reviewed resolutions.",
    tab: "operations",
    view: "errors",
  },
  {
    id: "variable-lineage",
    capability: "variableLineage",
    label: "Variable lineage",
    description:
      "Locate variable definitions, usages, secrets and unresolved references.",
    tab: "operations",
    view: "lineage",
  },
  {
    id: "workflow-debugger",
    capability: "workflowDebugger",
    label: "Workflow debugger",
    description:
      "Pause, inspect, resume and replay workflow nodes from snapshots.",
    tab: "operations",
    view: "debugger",
  },
  {
    id: "performance-profiler",
    capability: "performanceProfiler",
    label: "Performance profiler",
    description:
      "Calculate latency percentiles from captured samples without load generation.",
    tab: "operations",
    view: "profiler",
  },
  {
    id: "plugin-sdk",
    capability: "pluginSdk",
    label: "Plugin SDK",
    description:
      "Inspect permission-gated panels, auth adapters, nodes and snippets.",
    tab: "operations",
    view: "plugins",
  },
  {
    id: "desktop-bridge",
    capability: "desktopBridge",
    label: "Desktop bridge",
    description:
      "Use native file dialogs, secure app data and the local Python engine.",
    tab: "operations",
    view: "health",
  },
  {
    id: "git-sync",
    capability: "gitSync",
    label: "Git workspace sync",
    description:
      "Export redacted workspace files and review Git status, diffs and commits.",
    tab: "integrations",
    view: "git",
  },
  {
    id: "message-queues",
    capability: "messageQueues",
    label: "Kafka & RabbitMQ",
    description:
      "Publish, peek, consume and replay messages through saved broker profiles.",
    tab: "integrations",
    view: "queues",
  },
  {
    id: "network-security",
    capability: "networkSecurity",
    label: "Network & TLS",
    description:
      "Inspect DNS, TLS certificates, custom CAs and mutual TLS settings.",
    tab: "integrations",
    view: "network",
  },
  {
    id: "network-timeline",
    capability: "debugTimeline",
    label: "Network timeline",
    description:
      "Inspect DNS, connect, TLS, TTFB and download timing for requests.",
    tab: "debug",
  },
  {
    id: "oauth-pkce",
    capability: "oauthPkce",
    label: "OAuth 2.0 + PKCE",
    description:
      "Generate PKCE authorization URLs and exchange or refresh tokens.",
    tab: "auth",
  },
  {
    id: "cookie-jar",
    capability: "cookieJar",
    label: "Cookie Jar",
    description: "Store scoped cookies and encrypted secrets for API requests.",
    tab: "auth",
  },
  {
    id: "graphql",
    capability: "graphql",
    label: "GraphQL",
    description: "Execute GraphQL operations and inspect structured responses.",
    tab: "protocols",
  },
  {
    id: "websocket",
    capability: "websocket",
    label: "WebSocket",
    description: "Connect, send messages and review the live message stream.",
    tab: "protocols",
  },
  {
    id: "sse",
    capability: "sse",
    label: "Server-Sent Events",
    description: "Connect to an SSE endpoint and review incoming events.",
    tab: "protocols",
  },
  {
    id: "grpc",
    capability: "grpc",
    label: "gRPC runtime",
    description: "Inspect the optional gRPC runtime and service integration.",
    tab: "protocols",
  },
  {
    id: "visual-tests",
    capability: "visualTests",
    label: "Visual tests",
    description:
      "Compare rendered results and capture reviewable visual regressions.",
    tab: "tests",
  },
  {
    id: "data-runner",
    capability: "dataRunner",
    label: "Data runner",
    description:
      "Run parameterized tests with reusable datasets and environments.",
    tab: "tests",
  },
  {
    id: "cli-runner",
    capability: "cli",
    label: "CLI/CI runner",
    description:
      "Run collections in automation and export machine-readable reports.",
    tab: "tests",
  },
  {
    id: "contract-intelligence",
    capability: "contractDiff",
    label: "Contract intelligence",
    description:
      "Compare API contracts and classify breaking versus safe changes.",
    tab: "contracts",
  },
  {
    id: "resource-rbac",
    capability: "resourceRbac",
    label: "Resource-level RBAC",
    description:
      "Grant Owner, Admin, Editor, Runner or Viewer access per resource.",
    tab: "team",
  },
  {
    id: "collaboration",
    capability: "collaboration",
    label: "Collaboration",
    description:
      "Manage members, review comments and shared workspace activity.",
    tab: "team",
  },
  {
    id: "audit-log",
    capability: "audit",
    label: "Audit log",
    description: "Review who changed workspace resources and when it happened.",
    tab: "team",
  },
  {
    id: "ai-privacy",
    capability: "aiPrivacy",
    label: "AI privacy",
    description:
      "Control provider access, redaction and reviewable AI actions.",
    tab: "ai",
  },
];

function Overview({
  caps,
  onNavigate,
}: {
  caps: Json;
  onNavigate: (feature: FeatureRoute) => void;
}) {
  return (
    <div className="eng-grid">
      {features.filter((feature) => engOn(feature.id)).map((feature) => (
        <button
          type="button"
          key={feature.id}
          data-eng-feature={feature.id}
          className={caps[feature.capability] ? "ready" : "optional"}
          onClick={() => onNavigate(feature)}
          aria-label={`Open ${feature.label}`}
        >
          <ShieldCheck />
          <div>
            <b>{feature.label}</b>
            <span className="eng-feature-description">
              {feature.description}
            </span>
            <span className="eng-feature-status">
              {caps[feature.capability] ? "Ready" : "Optional runtime"}
            </span>
          </div>
          <span className="eng-card-arrow">›</span>
        </button>
      ))}
    </div>
  );
}

// Base-URL variable + environment for discovered requests. The values live in the DOM / localStorage and
// are handled by AEWDiscoveryBase (frontend/public/app-fixes.js), which also writes the variable into the
// chosen environment when the Discovery sync is applied.
/** Make `paths` (or the collection name) the project whose saved Discovery values are used. */
export function EngineeringCenter() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("overview");
  const [selectedFeature, setSelectedFeature] = useState("");
  // Sub-tab chosen INSIDE a panel (e.g. Operations → traces). Without it the sidebar kept highlighting
  // the entry you came from ("Workspace health") while the panel showed another view.
  const [liveView, setLiveView] = useState<{ tab: string; view: string } | null>(null);
  const [navNonce, setNavNonce] = useState(0);   // re-open the same entry after moving to another sub-tab
  useEffect(() => setLiveView(null), [selectedFeature, tab]);
  const isNavActive = (feature: { id: string; tab?: string; view?: string }) =>
    liveView && feature.tab === liveView.tab && feature.view
      ? feature.view === liveView.view
      : selectedFeature === feature.id;
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [caps, setCaps] = useState<Json>({});
  const [failure, setFailure] = useState("");
  const modal = useRef<HTMLElement>(null);
  // V110: admin feature flags — sections whose features are all off disappear, an open view moves away
  const flags = useFeatureFlags();
  const visibleFeatures = features.filter((feature) => engOn(feature.id));
  const visibleTabs = tabs.filter(([id]) => id === "overview" || visibleFeatures.some((f) => f.tab === id));
  useEffect(() => {
    if (!open) return;
    if (!engCenterOn()) { setOpen(false); return; }
    if (tab !== "overview" && !visibleFeatures.some((f) => f.tab === tab)) { setTab("overview"); setSelectedFeature(""); }
    else if (selectedFeature && !engOn(selectedFeature))
      setSelectedFeature(visibleFeatures.find((f) => f.tab === tab)?.id || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flags, open, tab, selectedFeature]);
  const openFeature = (feature: FeatureRoute) => {
    setFailure("");
    setSelectedFeature(feature.id);
    setTab(feature.tab);
  };
  const openTab = (next: Tab) => {
    setFailure("");
    setTab(next);
    setSelectedFeature(
      features.find((feature) => feature.tab === next)?.id || "",
    );
  };
  useEffect(() => {
    const button = document.getElementById("engineeringCenterButton");
    const show = () => {
      if (!engCenterOn()) { engNotice(); return; }
      setFailure("");
      setOpen(true);
      void api("/api/engineering/capabilities")
        .then((d) => setCaps(d.capabilities || {}))
        .catch((e) => setFailure(message(e)));
    };
    button?.addEventListener("click", show);
    return () => button?.removeEventListener("click", show);
  }, []);
  useEffect(() => {
    const navigate = (event: Event) => {
      const target = String((event as CustomEvent).detail?.tab || "") as Tab;
      if (!engCenterOn()) { engNotice(); return; }
      const targetFeatures = features.filter((f) => f.tab === target);
      if (target && targetFeatures.length && !targetFeatures.some((f) => engOn(f.id))) { engNotice(targetFeatures[0].id); return; }
      if (target && tabs.some(([id]) => id === target)) openTab(target);
      setOpen(true);
      void api("/api/engineering/capabilities")
        .then((d) => setCaps(d.capabilities || {}))
        .catch((e) => setFailure(message(e)));
    };
    window.addEventListener("engineering:navigate", navigate);
    return () => window.removeEventListener("engineering:navigate", navigate);
  }, []);
  useEffect(() => {
    if (!open) return;
    const rejected = (event: PromiseRejectionEvent) => {
      const text = rejectionMessage(event.reason);
      if (!text) return;
      event.preventDefault();
      setFailure(text);
    };
    window.addEventListener("unhandledrejection", rejected);
    return () => window.removeEventListener("unhandledrejection", rejected);
  }, [open]);
  // Resizing is the native corner grip (CSS resize: both), like a textarea — see workspace.css.
  const selected = features.find((feature) => feature.id === selectedFeature);
  const content = useMemo(
    () =>
      tab === "overview" ? (
        <Overview caps={caps} onNavigate={openFeature} />
      ) : tab === "discovery" ? (
        <DiscoveryPanel />
      ) : tab === "operations" ? (
        <OperationsPanel
          key={`${selectedFeature}:${navNonce}`}
          initialView={(selected?.view as OperationView) || "health"}
          onViewChange={(v) => setLiveView({ tab: "operations", view: v })}
        />
      ) : tab === "integrations" ? (
        <IntegrationsPanel
          key={`${selectedFeature}:${navNonce}`}
          initialView={(selected?.view as IntegrationView) || "git"}
          onViewChange={(v) => setLiveView({ tab: "integrations", view: v })}
        />
      ) : tab === "debug" ? (
        <DebugPanel />
      ) : tab === "auth" ? (
        <AuthPanel />
      ) : tab === "protocols" ? (
        <ProtocolPanel />
      ) : tab === "tests" ? (
        <TestsPanel />
      ) : tab === "contracts" ? (
        <ContractsPanel />
      ) : tab === "team" ? (
        <TeamPanel />
      ) : (
        <AiPanel />
      ),
    [tab, caps, selectedFeature, navNonce, flags],
  );
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="engineering-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.section
            ref={modal}
            initial={{ scale: 0.97, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.98, y: 12 }}
            transition={{ type: "spring", damping: 28, stiffness: 280 }}
          >
            <header>
              <div>
                <span>API INTELLIGENCE SUITE · v1.0.0</span>
                <h2>
                  <Braces /> Engineering Center
                </h2>
              </div>
              <button
                aria-label="Close Engineering Center"
                onClick={() => setOpen(false)}
              >
                <X />
              </button>
            </header>
            {failure && (
              <div className="engineering-error" role="alert">
                <span>{failure}</span>
                <button onClick={() => setFailure("")}>×</button>
              </div>
            )}
            <div
              className={`engineering-layout ${navCollapsed ? "nav-collapsed" : ""}`}
            >
              <nav aria-label="Engineering Center features">
                <button
                  className="eng-nav-collapse"
                  title={
                    navCollapsed
                      ? "Expand feature menu"
                      : "Collapse feature menu"
                  }
                  aria-label={
                    navCollapsed
                      ? "Expand feature menu"
                      : "Collapse feature menu"
                  }
                  onClick={() => setNavCollapsed((value) => !value)}
                >
                  {navCollapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
                  <span>{navCollapsed ? "Expand menu" : "Collapse menu"}</span>
                </button>
                {visibleTabs.map(([id, label, Icon]) => (
                  <div className="eng-nav-group" key={id}>
                    <button
                      title={navCollapsed ? label : undefined}
                      className={`eng-nav-parent ${tab === id ? "active" : ""}`}
                      onClick={() => openTab(id)}
                    >
                      <Icon />
                      <span>{label}</span>
                    </button>
                    {id !== "overview" && (
                      <div className="eng-nav-children">
                        {visibleFeatures
                          .filter((feature) => feature.tab === id)
                          .map((feature) => (
                            <button
                              key={feature.id}
                              data-eng-feature={feature.id}
                              title={feature.description}
                              className={`eng-nav-child ${isNavActive(feature) ? "active" : ""}`}
                              onClick={() => {
                                if (feature.id === selectedFeature && liveView) setNavNonce((n) => n + 1);
                                setLiveView(null);
                                openFeature(feature);
                              }}
                            >
                              <i />
                              <span>{feature.label}</span>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                ))}
              </nav>
              <main>{content}</main>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
