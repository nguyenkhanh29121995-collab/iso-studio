/* Engineering Center — OperationsPanel (V69: split out of EngineeringCenter.tsx). */
import type { OperationView } from "./shared";
import { engOn, useFeatureFlags } from "../featureFlags";

import { Activity, HeartPulse, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FlowDebugger } from "../engineering/FlowDebugger";
import { TraceDetail } from "../engineering/TraceDetail";
import { PagedFooter, usePagedList } from "../engineering/paging";
import { CSelect, StatusBadge, statusTone } from "../engineering/controls";
import { type Json, api, message, SafeInput, Field, CodeEditor, uiConfirm } from "./shared";
/* V110: the Engineering Center feature behind each view (admin feature flags) */
const OP_FEATURE: Record<OperationView, string> = {
  health: "workspace-health", traces: "trace-explorer", errors: "error-knowledge", lineage: "variable-lineage",
  debugger: "workflow-debugger", profiler: "performance-profiler", plugins: "plugin-sdk",
};

export function OperationsPanel({
  initialView = "health",
  onViewChange,
}: {
  initialView?: OperationView;
  onViewChange?: (view: OperationView) => void;
}) {
  const [view, setView] = useState<OperationView>(initialView);
  const flags = useFeatureFlags();
  const [traceFilter, setTraceFilter] = useState<"all" | "error" | "ok">("all");
  // Trace explorer loads one page at a time (keyset cursor) and fetches the next page when the end
  // of the list scrolls into view; filters and totals are computed by the server.
  const [traceCursor, setTraceCursor] = useState<string | null>(null);
  const [traceHasMore, setTraceHasMore] = useState(false);
  const [traceCounts, setTraceCounts] = useState<{ all: number; error: number; ok: number } | null>(null);
  const [traceLoadingMore, setTraceLoadingMore] = useState(false);
  const [traceMoreError, setTraceMoreError] = useState("");
  const traceTicket = useRef(0);
  const [traceQ, setTraceQ] = useState("");
  const [traceMethod, setTraceMethod] = useState("");
  const [traceMinMs, setTraceMinMs] = useState("");
  const [traceRange, setTraceRange] = useState("");
  const [openTrace, setOpenTrace] = useState<string | null>(null);
  const [traceNote, setTraceNote] = useState("");
  const traceSentinel = useRef<HTMLDivElement>(null);
  const [health, setHealth] = useState<Json | null>(null);
  const [backup, setBackup] = useState<Json | null>(null);
  const [traces, setTraces] = useState<Json[]>([]);
  // Error knowledge: paged + searchable (also opened from a failed trace with its URL as the query).
  const [errorQuery, setErrorQuery] = useState("");
  const [errorState, setErrorState] = useState<"all" | "open" | "resolved">("all");
  const errorsList = usePagedList<Json>({
    url: (cursor) => {
      const q = new URLSearchParams({ limit: "50" });
      if (cursor) q.set("cursor", cursor);
      if (errorQuery.trim()) q.set("q", errorQuery.trim());
      if (errorState !== "all") q.set("state", errorState);
      return `/api/engineering/errors?${q}`;
    },
    pick: (page) => (page.errors as Json[]) || [],
    enabled: view === "errors",
    deps: [errorQuery, errorState],
  });
  const knownErrors = errorsList.items;
  const setKnownErrors = errorsList.setItems;
  const [plugins, setPlugins] = useState<Json[]>([]);
  const [lineage, setLineage] = useState<Json | null>(null);
  const [variable, setVariable] = useState("");
  const [workflowId, setWorkflowId] = useState("");
  const [runId, setRunId] = useState("");
  const [nodeId, setNodeId] = useState("");
  const [snapshots, setSnapshots] = useState<Json[]>([]);
  const [recoverable, setRecoverable] = useState<Json[]>([]);
  const [samples, setSamples] = useState("120, 135, 180, 240, 95");
  const [profile, setProfile] = useState<Json | null>(null);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<void>) => {
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    }
  };
  const loadHealth = () =>
    run(async () => setHealth(await api("/api/engineering/health")));
  const TRACE_PAGE = 50;
  const RANGES: Record<string, number> = { "15m": 15 * 60e3, "1h": 3600e3, "24h": 86400e3, "7d": 7 * 86400e3 };
  const traceUrl = (filter: "all" | "error" | "ok", cursor?: string | null) => {
    const q = new URLSearchParams({ limit: String(TRACE_PAGE) });
    if (filter !== "all") q.set("status", filter);
    if (cursor) q.set("cursor", cursor);
    if (traceQ.trim()) q.set("q", traceQ.trim());
    if (traceMethod) q.set("method", traceMethod);
    if (Number(traceMinMs) > 0) q.set("minMs", String(Number(traceMinMs)));
    if (RANGES[traceRange]) q.set("since", new Date(Date.now() - RANGES[traceRange]).toISOString());
    return `/api/engineering/traces?${q}`;
  };
  // Search fields reload page 1 (debounced while typing).
  useEffect(() => {
    if (view !== "traces") return;
    const timer = window.setTimeout(() => { setOpenTrace(null); void loadTraces(); }, 350);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [traceQ, traceMethod, traceMinMs, traceRange]);
  const pruneTraces = async (days: string) => {
    if (!days) return;
    const label = days === "all" ? "ALL traces" : `traces older than ${days} days`;
    if (!(await uiConfirm({ title: "Delete traces", message: `Delete ${label}? This cannot be undone.`, danger: true }))) return;
    try {
      const r = await api("/api/engineering/traces/prune", { olderThanDays: days });
      setTraceNote(`Deleted ${r.deleted} trace${r.deleted === 1 ? "" : "s"}.`);
      void loadTraces();
    } catch (e) { setTraceNote(message(e)); }
  };
  const loadTraces = (filter: "all" | "error" | "ok" = traceFilter) =>
    run(async () => {
      const ticket = ++traceTicket.current;          // a newer load (filter change / refresh) wins
      setTraceMoreError("");
      const page = await api(traceUrl(filter));
      if (ticket !== traceTicket.current) return;
      setTraces(page.traces || []);
      setTraceCursor(page.nextCursor || null);
      setTraceHasMore(!!page.hasMore);
      setTraceCounts(page.counts || null);
    });
  const loadMoreTraces = async () => {
    if (!traceCursor || traceLoadingMore) return;
    const ticket = traceTicket.current;
    setTraceLoadingMore(true);
    setTraceMoreError("");
    try {
      const page = await api(traceUrl(traceFilter, traceCursor));
      if (ticket !== traceTicket.current) return;   // filter changed while this page was in flight
      setTraces((current) => [...current, ...(page.traces || [])]);
      setTraceCursor(page.nextCursor || null);
      setTraceHasMore(!!page.hasMore);
      if (page.counts) setTraceCounts(page.counts);
    } catch (e) {
      setTraceMoreError(message(e));
    } finally {
      setTraceLoadingMore(false);
    }
  };
  useEffect(() => {
    const el = traceSentinel.current;
    if (view !== "traces" || !el || !traceHasMore || traceMoreError) return;
    const observer = new IntersectionObserver(
      (entries) => { if (entries.some((entry) => entry.isIntersecting)) void loadMoreTraces(); },
      { rootMargin: "240px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, traceHasMore, traceCursor, traceLoadingMore, traceMoreError, traceFilter]);
  const loadErrors = () => { void errorsList.reload(); };
  const loadLineage = () =>
    run(async () =>
      setLineage(
        await api(
          `/api/engineering/lineage${variable ? `?variable=${encodeURIComponent(variable)}` : ""}`,
        ),
      ),
    );
  const loadSnapshots = () =>
    run(async () =>
      setSnapshots(
        (
          await api(
            `/api/engineering/debug/snapshots?runId=${encodeURIComponent(runId)}`,
          )
        ).snapshots || [],
      ),
    );
  useEffect(() => {
    void loadHealth();
  }, []);
  useEffect(() => {                         // V110: the open view was switched off by an administrator
    if (engOn(OP_FEATURE[view])) return;
    const next = (Object.keys(OP_FEATURE) as OperationView[]).find((v) => engOn(OP_FEATURE[v]));
    if (next) switchView(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flags, view]);
  const switchView = (next: OperationView) => {
    setView(next);
    onViewChange?.(next);   // keeps the sidebar highlight on the tab you are actually looking at
    if (next === "health") void loadHealth();
    if (next === "traces") void loadTraces();
    if (next === "errors") void loadErrors();
    if (next === "lineage") void loadLineage();
    if (next === "plugins")
      void run(async () =>
        setPlugins((await api("/api/engineering/plugins")).plugins || []),
      );
  };
  const debugControl = (action: string) =>
    run(async () => {
      if (action === "replay" || action === "resume") {
        const result = await api(`/api/flows/debug/${action}`, {
          runId,
          nodeId,
        });
        setRunId(result.runId);
        setSnapshots([]);
        return;
      }
      const result = await api("/api/engineering/debug/control", {
        action,
        runId,
        nodeId,
      });
      if (result.snapshot) setSnapshots([result.snapshot]);
      else await loadSnapshots();
    });
  const analyze = () =>
    run(async () => {
      const values = samples
        .split(/[\s,;]+/)
        .filter(Boolean)
        .map(Number)
        .filter(Number.isFinite);
      setProfile(
        await api("/api/engineering/profiler/analyze", { samples: values }),
      );
    });
  return (
    <div className="eng-stack operations-panel">
      <div className="eng-segment">
        {(
          [
            "health",
            "traces",
            "errors",
            "lineage",
            "debugger",
            "profiler",
            "plugins",
          ] as OperationView[]
        ).filter((item) => engOn(OP_FEATURE[item])).map((item) => (
          <button
            data-eng-feature={OP_FEATURE[item]}
            className={view === item ? "active" : ""}
            onClick={() => switchView(item)}
            key={item}
          >
            {item}
          </button>
        ))}
      </div>
      {error && (
        <p className="eng-error" role="alert">
          {error}
        </p>
      )}
      {view === "health" && (
        <section>
          <div className="eng-section-title">
            <div>
              <h3>Workspace Health Center</h3>
              <p>
                Broken projects, dangling workflow edges, secret and
                configuration problems.
              </p>
            </div>
            <div className="eng-actions">
              <button
                className="btn"
                onClick={() =>
                  run(async () =>
                    setBackup(
                      (await api("/api/engineering/backups", {})).backup,
                    ),
                  )
                }
              >
                Create backup
              </button>
              <button className="btn primary" onClick={loadHealth}>
                Run health check
              </button>
            </div>
          </div>
          {backup && (
            <p className="eng-hint">
              Backup created: <code>{backup.path}</code> · encrypted secret
              payloads only.
            </p>
          )}
          {health && (
            <>
              <div className="eng-health-summary">
                <article
                  className={health.summary.healthy ? "healthy" : "error"}
                >
                  <b>
                    {health.summary.healthy
                      ? "Healthy"
                      : health.summary.errors + " errors"}
                  </b>
                  <span>{health.summary.warnings} warnings</span>
                </article>
              </div>
              <div className="eng-list">
                {health.issues.map((issue: Json) => (
                  <article
                    className={`severity-${issue.severity} ${issue.ignored ? "ignored" : ""}`}
                    data-tone={issue.ignored ? "neutral" : statusTone(issue.severity)}
                    key={issue.key}
                  >
                    <HeartPulse />
                    <div>
                      <b>{issue.title} <StatusBadge value={issue.ignored ? "ignored" : issue.severity} /></b>
                      <span>
                        {issue.category} · {issue.detail}
                      </span>
                    </div>
                    <button
                      onClick={() =>
                        run(async () => {
                          await api("/api/engineering/health/ignore", {
                            key: issue.key,
                            restore: issue.ignored,
                          });
                          await loadHealth();
                        })
                      }
                    >
                      {issue.ignored ? "Restore" : "Ignore"}
                    </button>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      )}
      {view === "traces" && (
        <section>
          <div className="eng-section-title">
            <div>
              <h3>Trace Explorer</h3>
              <p>
                One correlation ID across request, workflow, database and
                message spans.
              </p>
            </div>
            <button className="btn" onClick={() => loadTraces()}>
              Refresh
            </button>
          </div>
          <div className="trace-search" role="search">
            <input aria-label="Search traces" placeholder="Search URL, name or correlation ID…" value={traceQ}
              onChange={(e) => setTraceQ(e.target.value)} />
            <CSelect ariaLabel="Method" value={traceMethod} onChange={setTraceMethod} className="trace-search-method"
              options={[{ value: "", label: "Any method" }, ...["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => ({ value: m, label: m }))]} />
            <input aria-label="Slower than (ms)" inputMode="numeric" placeholder="Slower than ms" value={traceMinMs}
              onChange={(e) => setTraceMinMs(e.target.value.replace(/[^\d]/g, ""))} className="trace-search-ms" />
            <CSelect ariaLabel="Time range" value={traceRange} onChange={setTraceRange} className="trace-search-range"
              options={[{ value: "", label: "Any time" }, { value: "15m", label: "Last 15 min" }, { value: "1h", label: "Last hour" },
                { value: "24h", label: "Last 24 hours" }, { value: "7d", label: "Last 7 days" }]} />
            <CSelect ariaLabel="Clean up traces" value="" placeholder="Clean up…" onChange={(v) => void pruneTraces(v)} className="trace-search-prune"
              options={[{ value: "7", label: "Delete older than 7 days" }, { value: "30", label: "Delete older than 30 days" }, { value: "all", label: "Delete all traces" }]} />
          </div>
          {traceNote && <p className="eng-hint">{traceNote}</p>}
          <div className="eng-status-filter" role="group" aria-label="Filter traces by result">
            {(["all", "error", "ok"] as const).map((f) => (
              <button
                type="button"
                key={f}
                className={`eng-chip tone-${f === "all" ? "neutral" : f}${traceFilter === f ? " active" : ""}`}
                aria-pressed={traceFilter === f}
                onClick={() => { if (traceFilter !== f) { setTraceFilter(f); void loadTraces(f); } }}
              >
                {f === "all" ? "All" : f === "error" ? "Errors" : "Completed"}{" "}
                <b>{traceCounts ? traceCounts[f] : "…"}</b>
              </button>
            ))}
          </div>
          <div className="eng-list trace-list">
            {traces.map((trace) => (
              <article key={trace.id} data-tone={statusTone(trace.status)}
                className={`trace-row${openTrace === trace.id ? " open" : ""}`} tabIndex={0} role="button" aria-expanded={openTrace === trace.id}
                onClick={() => setOpenTrace(openTrace === trace.id ? null : trace.id)}
                onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) setOpenTrace(openTrace === trace.id ? null : trace.id); }}>
                <Activity />
                <div>
                  <b>{trace.name}</b>
                  <span className="eng-status-line">
                    <StatusBadge value={trace.status} />
                    {(() => { const code = (typeof trace.metadata === "string" ? (() => { try { return JSON.parse(trace.metadata); } catch { return {}; } })() : trace.metadata || {}).status;
                      return code !== undefined && code !== null && code !== "" ? <StatusBadge value={Number(code)} label={Number(code) ? `HTTP ${code}` : "No response"} /> : null; })()}
                    {trace.kind} · {trace.duration_ms} ms
                  </span>
                  <code>{trace.correlation_id}</code>
                  {openTrace === trace.id && (
                    <TraceDetail
                      id={trace.id}
                      onClose={() => setOpenTrace(null)}
                      onFindError={(q) => { setErrorQuery(q.replace(/^https?:\/\//, "").split("?")[0]); setErrorState("all"); switchView("errors"); }}
                    />
                  )}
                </div>
              </article>
            ))}
          </div>
          {traces.length > 0 && (
            <div className="eng-load-more" ref={traceSentinel} aria-live="polite">
              {traceLoadingMore ? (
                <span className="eng-load-more-spinner">Loading more traces…</span>
              ) : traceMoreError ? (
                <>
                  <span className="proto-error">{traceMoreError}</span>
                  <button className="btn" onClick={() => void loadMoreTraces()}>Retry</button>
                </>
              ) : traceHasMore ? (
                <button className="btn" onClick={() => void loadMoreTraces()}>Load more</button>
              ) : (
                <span>End of traces</span>
              )}
              <small>
                Showing {traces.length}
                {traceCounts ? ` of ${traceCounts[traceFilter]}` : ""}
              </small>
            </div>
          )}
          {!traces.length && (
            <p className="eng-empty">
              {traceFilter === "error"
                ? "No failed traces."
                : traceFilter === "ok"
                  ? "No completed traces."
                  : <>No unified traces yet. The API and CLI can post spans to{" "}<code>/api/engineering/traces</code>.</>}
            </p>
          )}
        </section>
      )}
      {view === "errors" && (
        <section>
          <div className="eng-section-title">
            <div>
              <h3>Error Knowledge Base</h3>
              <p>
                Failures are normalized into stable fingerprints and linked to
                an accepted resolution.
              </p>
            </div>
            <button className="btn" onClick={loadErrors}>
              Refresh
            </button>
          </div>
          <div className="trace-search" role="search">
            <input aria-label="Search errors" placeholder="Search error title or URL…" value={errorQuery} onChange={(e) => setErrorQuery(e.target.value)} />
          </div>
          <div className="eng-status-filter" role="group" aria-label="Filter errors">
            {(["all", "open", "resolved"] as const).map((f) => (
              <button type="button" key={f} aria-pressed={errorState === f}
                className={`eng-chip tone-${f === "all" ? "neutral" : f === "open" ? "error" : "ok"}${errorState === f ? " active" : ""}`}
                onClick={() => setErrorState(f)}>
                {f === "all" ? "All" : f === "open" ? "Open" : "Resolved"} <b>{errorsList.counts ? errorsList.counts[f] : "…"}</b>
              </button>
            ))}
          </div>
          <div className="eng-list">
            {knownErrors.map((item) => (
              <article
                className={item.resolved ? "ignored" : "severity-error"}
                data-tone={item.resolved ? "ok" : "error"}
                key={item.id}
              >
                <Activity />
                <div>
                  <b>{item.title} <StatusBadge tone={item.resolved ? "ok" : "error"} label={item.resolved ? "Resolved" : "Open"} /></b>
                  <span>
                    {item.error_type} · {item.occurrences} occurrences ·{" "}
                    {item.last_seen_at}
                  </span>
                  {item.resolution && <code>{item.resolution}</code>}
                </div>
                {!item.resolved && (
                  <button
                    onClick={() =>
                      run(async () => {
                        await api("/api/engineering/errors", {
                          resolve: item.id,
                          resolution: "Reviewed and resolved",
                        });
                        await loadErrors();
                      })
                    }
                  >
                    Resolve
                  </button>
                )}
              </article>
            ))}
          </div>
          <PagedFooter list={errorsList} noun="errors" total={errorsList.counts ? errorsList.counts[errorState] : null} />
          {!knownErrors.length && (
            <p className="eng-empty">
              HTTP and workflow failures will be grouped here automatically.
            </p>
          )}
        </section>
      )}
      {view === "lineage" && (
        <section>
          <div className="eng-section-title">
            <div>
              <h3>Variable Lineage</h3>
              <p>
                Locate definitions, usages, unresolved references and
                secret-like values.
              </p>
            </div>
          </div>
          <div className="eng-inline">
            <SafeInput
              field="lineageVariable"
              value={variable}
              onChange={(e) => setVariable(e.target.value)}
              placeholder="Variable name (empty = all)"
            />
            <button className="btn primary" onClick={loadLineage}>
              Inspect
            </button>
          </div>
          {lineage && (
            <>
              <div className="eng-health-summary">
                <article>
                  <b>{lineage.variables.length} variables</b>
                  <span>{lineage.unresolved.length} unresolved</span>
                </article>
              </div>
              <div className="eng-columns">
                <section>
                  <h3>Definitions</h3>
                  <div className="eng-list">
                    {lineage.definitions.map((item: Json, i: number) => (
                      <article key={`${item.name}-${i}`}>
                        <div>
                          <b>
                            {item.name}
                            {item.secret ? " · secret" : ""}
                          </b>
                          <span>
                            {item.scope} · {item.owner} · {String(item.value)}
                          </span>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
                <section>
                  <h3>Usages</h3>
                  <div className="eng-list">
                    {lineage.usages.map((item: Json, i: number) => (
                      <article key={`${item.name}-${i}`}>
                        <div>
                          <b>{item.name}</b>
                          <span>
                            {item.scope} · {item.owner}
                          </span>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}
        </section>
      )}
      {view === "debugger" && <FlowDebugger />}
      {view === "debugger" && (
        <section>
          <div className="eng-section-title">
            <div>
              <h3>Server runs · time-travel snapshots</h3>
              <p>
                Durable snapshots allow interrupted runs to be inspected and
                resumed after an app restart.
              </p>
            </div>
            <button
              className="btn"
              onClick={() =>
                run(async () =>
                  setRecoverable(
                    (await api("/api/engineering/debug/recoverable")).runs ||
                      [],
                  ),
                )
              }
            >
              Find interrupted runs
            </button>
          </div>
          {recoverable.length > 0 && (
            <div className="eng-list">
              {recoverable.map((item) => (
                <article key={item.id} data-tone={statusTone(item.last_status || "interrupted")}>
                  <Activity />
                  <div>
                    <b>{item.collection_name} <StatusBadge value={item.last_status || "interrupted"} /></b>
                    <span>
                      {item.started_at} · last node{" "}
                      {item.last_node_id || "unknown"}
                    </span>
                  </div>
                  <button
                    className="btn"
                    onClick={() => {
                      setRunId(item.id);
                      setNodeId(item.last_node_id || "");
                    }}
                  >
                    Select
                  </button>
                </article>
              ))}
            </div>
          )}
          <div className="eng-inline">
            <SafeInput
              field="debugWorkflowId"
              value={workflowId}
              onChange={(e) => setWorkflowId(e.target.value)}
              placeholder="Workflow ID"
            />
            <SafeInput
              field="debugRunId"
              value={runId}
              onChange={(e) => setRunId(e.target.value)}
              placeholder="Run ID"
            />
            <SafeInput
              field="debugNodeId"
              value={nodeId}
              onChange={(e) => setNodeId(e.target.value)}
              placeholder="Node ID"
            />
            <button className="btn" disabled={!runId} onClick={loadSnapshots}>
              Load timeline
            </button>
          </div>
          <div className="eng-actions">
            <button
              className="btn primary"
              disabled={!workflowId || !nodeId}
              onClick={() =>
                run(async () => {
                  await api("/api/engineering/debug/breakpoint", {
                    workflowId,
                    nodeId,
                    enabled: true,
                  });
                })
              }
            >
              Set breakpoint
            </button>
            <button
              className="btn"
              disabled={!workflowId || !nodeId}
              onClick={() =>
                run(async () => {
                  await api("/api/engineering/debug/breakpoint", {
                    workflowId,
                    nodeId,
                    delete: true,
                  });
                })
              }
            >
              Remove breakpoint
            </button>
            {[
              ["step-into", "Step Into"],
              ["step-over", "Step Over"],
              ["continue", "Continue"],
              ["stop", "Stop"],
              ["resume", "Resume"],
              ["replay", "Replay node"],
            ].map(([action, label]) => (
              <button
                className="btn"
                disabled={!runId}
                onClick={() => debugControl(action)}
                key={action}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="eng-debug-timeline">
            {snapshots.map((snapshot) => (
              <article key={snapshot.id} data-tone={statusTone(snapshot.status)}>
                <b>
                  #{snapshot.sequence_no} · {snapshot.node_id} <StatusBadge value={snapshot.status} />
                </b>
                <span>{snapshot.created_at}</span>
                <CodeEditor
                  value={JSON.stringify(
                    {
                      input: snapshot.input_data,
                      output: snapshot.output_data,
                      before: snapshot.variables_before,
                      after: snapshot.variables_after,
                    },
                    null,
                    2,
                  )}
                  readOnly
                  height={150}
                />
              </article>
            ))}
          </div>
        </section>
      )}
      {view === "profiler" && (
        <section>
          <div className="eng-section-title">
            <div>
              <h3>Performance Profiler</h3>
              <p>
                Analyze recorded latencies without generating unsafe production
                traffic.
              </p>
            </div>
          </div>
          <Field label="Latency samples in milliseconds" field="latencySamples">
            <textarea
              value={samples}
              onChange={(e) => setSamples(e.target.value)}
            />
          </Field>
          <button className="btn primary" onClick={analyze}>
            Analyze percentiles
          </button>
          {profile && (
            <div className="eng-profile-grid">
              {["count", "min", "mean", "p50", "p90", "p95", "p99", "max"].map(
                (key) => (
                  <article key={key}>
                    <span>{key.toUpperCase()}</span>
                    <b>
                      {profile[key]}
                      {key === "count" ? "" : " ms"}
                    </b>
                  </article>
                ),
              )}
            </div>
          )}
        </section>
      )}
      {view === "plugins" && (
        <section>
          <div className="eng-section-title">
            <div>
              <h3>Permission-gated Plugin SDK</h3>
              <p>
                Declarative panels, authentication, workflow nodes, snippets and
                import/export adapters. Arbitrary code is not loaded into the
                core process.
              </p>
            </div>
            <button className="btn" onClick={() => switchView("plugins")}>
              Reload
            </button>
          </div>
          <div className="eng-list">
            {plugins.map((item) => (
              <article
                className={item.valid ? "" : "severity-error"}
                key={item.manifest.id}
              >
                <ShieldCheck />
                <div>
                  <b>
                    {item.manifest.name} · {item.manifest.version}
                  </b>
                  <span>
                    {item.valid
                      ? "Valid declarative plugin"
                      : item.errors.join(" · ")}
                  </span>
                  <code>
                    {(item.manifest.permissions || []).join(", ") ||
                      "No permissions"}
                  </code>
                </div>
              </article>
            ))}
          </div>
          <p className="eng-hint">
            SDK documentation: <code>plugins/README.md</code>
          </p>
        </section>
      )}
    </div>
  );
}

