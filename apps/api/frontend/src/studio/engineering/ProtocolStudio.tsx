/* Engineering Center 1 — Protocol Studio.
   WebSocket and SSE connections are opened by the app server (app/engineering/protocols.py) so they
   can carry Authorization / API-key / Cookie headers, which a browser WebSocket or EventSource cannot
   send. The browser follows each connection by long-polling its event log. {{variables}} resolve
   against the active environment through the runtime (window.__AEW.pmSpec), exactly like a request.
   First module split out of EngineeringCenter.tsx (Engineering item 6). */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CSelect } from "./controls";
import { uiPrompt } from "./shared";
import { engOn, useFeatureFlags } from "../featureFlags";

type Kind = "graphql" | "websocket" | "sse" | "grpc";
type HeaderRow = { key: string; value: string; on: boolean };
type LogEvent = {
  seq: number; t: number; dir: "in" | "out" | "sys"; type: string; data: string;
  size?: number; event?: string; id?: string; encoding?: string; truncated?: boolean;
};
type SessionInfo = {
  id: string; kind: string; url: string; state: string; error: string; protocol: string;
  status: number | null; stats: { in: number; out: number; bytesIn: number; bytesOut: number };
};
type Field = { name: string; type: string; description?: string; deprecated?: boolean; args?: { name: string; type: string }[] };
type Schema = { query: Field[]; mutation: Field[]; subscription: Field[]; types: { name: string; kind: string; fields: { name: string; type: string }[]; enum: string[] }[] };
type Preset = {
  name: string; kind: Kind; url: string; headers: HeaderRow[]; protocols: string; query: string;
  variables: string; method: string; body: string; insecure: boolean;
};

const PRESET_KEY = "aew.protocolPresets.v1";
const blankRow = (): HeaderRow => ({ key: "", value: "", on: true });

class ApiError extends Error {}
async function call(path: string, body?: unknown, signal?: AbortSignal) {
  const response = await fetch(path, body === undefined ? { signal } : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal,
  });
  const payload = await response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
  if (!response.ok || payload.ok === false) {
    const err = new ApiError(payload.error || `HTTP ${response.status}`) as ApiError & { gone?: boolean };
    err.gone = !!payload.gone;
    throw err;
  }
  return payload;
}
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/* ONE long-poll for every open connection (POST /api/proto/poll with a cursor per session). Browsers
   allow ~6 connections per origin; a long-poll per WebSocket/SSE session used them up and stalled Save,
   loading and every other call. Subscribing a new session restarts the single request so it is included
   at once; the wait is at most 10 s. */
type PollUpdate = { events?: unknown[]; session?: unknown; gone?: boolean; error?: string };
const POLLER = (() => {
  const subs = new Map<string, { after: number; fn: (d: PollUpdate) => void }>();
  let ctrl: AbortController | null = null;
  let running = false;
  const loop = async () => {
    if (running) return;
    running = true;
    let backoff = 0;
    while (subs.size) {
      ctrl = new AbortController();
      const cursors = Object.fromEntries([...subs].map(([id, s]) => [id, s.after]));
      try {
        const r = await fetch("/api/proto/poll", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cursors, wait: 10 }), signal: ctrl.signal, credentials: "same-origin" });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d.ok === false) throw new Error(d.error || `HTTP ${r.status}`);
        backoff = 0;
        for (const id of d.gone || []) subs.get(id)?.fn({ gone: true });
        for (const [id, u] of Object.entries((d.sessions || {}) as Record<string, { next?: number } & PollUpdate>)) {
          const sub = subs.get(id); if (!sub) continue;
          if (typeof u.next === "number") sub.after = u.next;
          sub.fn(u);
        }
      } catch (e) {
        if ((e as Error).name === "AbortError") continue;          // a subscription changed: re-poll now
        subs.forEach((s) => s.fn({ error: (e as Error).message }));
        backoff = Math.min(5000, backoff ? backoff * 2 : 800);
        await new Promise((res) => setTimeout(res, backoff));
      }
    }
    running = false;
  };
  return {
    subscribe(id: string, fn: (d: PollUpdate) => void) {
      subs.set(id, { after: 0, fn });
      ctrl?.abort();
      void loop();
      return () => { if (subs.get(id)?.fn === fn) { subs.delete(id); ctrl?.abort(); } };
    },
  };
})();

/** Resolve {{vars}} in URL + headers with the runtime's environment (falls back to raw values). */
function resolveRequest(url: string, rows: HeaderRow[]) {
  const live = rows.filter((r) => r.on && r.key.trim());
  const aew = (window as unknown as { __AEW?: { pmSpec?: (x: unknown) => { url: string; headers: Record<string, string> } } }).__AEW;
  if (aew && typeof aew.pmSpec === "function") {
    try {
      const spec = aew.pmSpec({ url, header: live.map((r) => ({ key: r.key, value: r.value })) });
      return { url: spec.url, headers: spec.headers };
    } catch { /* fall through */ }
  }
  return { url, headers: Object.fromEntries(live.map((r) => [r.key.trim(), r.value])) };
}
const unresolved = (text: string) => Array.from(new Set((text.match(/\{\{\s*[\w.$-]+\s*\}\}/g) || []).map((m) => m.replace(/[{}\s]/g, ""))));

const fmtBytes = (n?: number) => (n == null ? "" : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const fmtTime = (t: number) => { const d = new Date(t); return d.toLocaleTimeString([], { hour12: false }) + "." + String(d.getMilliseconds()).padStart(3, "0"); };
function pretty(data: string) {
  const s = data.trim();
  if (!/^[[{]/.test(s)) return data;
  try { return JSON.stringify(JSON.parse(s), null, 2); } catch { return data; }
}

function HeadersEditor({ rows, onChange }: { rows: HeaderRow[]; onChange: (rows: HeaderRow[]) => void }) {
  const set = (i: number, patch: Partial<HeaderRow>) => {
    const next = rows.map((r, n) => (n === i ? { ...r, ...patch } : r));
    if (i === rows.length - 1 && (patch.key || patch.value)) next.push(blankRow());
    onChange(next);
  };
  return (
    <div className="proto-headers">
      {rows.map((r, i) => (
        <div className="proto-header-row" key={i}>
          <input type="checkbox" aria-label={`Enable header ${i + 1}`} checked={r.on} onChange={(e) => set(i, { on: e.target.checked })} />
          <input aria-label={`Header name ${i + 1}`} placeholder="Header" value={r.key} spellCheck={false} onChange={(e) => set(i, { key: e.target.value })} />
          <input aria-label={`Header value ${i + 1}`} placeholder="Value — {{variables}} allowed" value={r.value} spellCheck={false} onChange={(e) => set(i, { value: e.target.value })} />
          <button type="button" className="iconbtn" aria-label={`Remove header ${i + 1}`} disabled={rows.length === 1}
            onClick={() => onChange(rows.filter((_, n) => n !== i))}>×</button>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- live connection (WS / SSE) */
function useConnection() {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [events, setEvents] = useState<LogEvent[]>([]);
  const [error, setError] = useState("");
  const idRef = useRef<string>("");
  const abortRef = useRef<AbortController | null>(null);

  const stopPolling = () => { abortRef.current?.abort(); abortRef.current = null; };

  const poll = useCallback((id: string) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const off = POLLER.subscribe(id, (d) => {
      if (idRef.current !== id) return;
      if (d.gone) { setSession((s) => (s ? { ...s, state: "closed" } : s)); off(); return; }
      if (d.events?.length) setEvents((prev) => [...prev, ...(d.events as LogEvent[])].slice(-2000));
      if (d.session) setSession(d.session as SessionInfo);
      if (d.error) setError(d.error);
      const st = (d.session as SessionInfo | undefined)?.state;
      if (st === "closed" || st === "error") off();   // nothing more will arrive: leave the shared poll
    });
    ctrl.signal.addEventListener("abort", off, { once: true });
  }, []);

  const connect = useCallback(async (spec: Record<string, unknown>) => {
    stopPolling();
    if (idRef.current) void call("/api/proto/close", { id: idRef.current, forget: true }).catch(() => undefined);
    setEvents([]); setError("");
    try {
      const d = await call("/api/proto/connect", spec);
      idRef.current = d.id;
      setSession(d.session);
      void poll(d.id);
    } catch (e) { setError(errText(e)); }
  }, [poll]);

  const disconnect = useCallback(async () => {
    if (!idRef.current) return;
    try { await call("/api/proto/close", { id: idRef.current }); } catch (e) { setError(errText(e)); }
  }, []);

  const send = useCallback(async (data: string, binary = false) => {
    if (!idRef.current) return;
    try { await call("/api/proto/send", { id: idRef.current, data, binary }); setError(""); } catch (e) { setError(errText(e)); }
  }, []);

  useEffect(() => () => {
    stopPolling();
    if (idRef.current) void call("/api/proto/close", { id: idRef.current, forget: true }).catch(() => undefined);
    idRef.current = "";
  }, []);

  return { session, events, error, connect, disconnect, send, clear: () => setEvents([]) };
}

function MessageLog({ events, kind }: { events: LogEvent[]; kind: Kind }) {
  const [filter, setFilter] = useState("");
  const [dir, setDir] = useState<"all" | "in" | "out" | "sys">("all");
  const [follow, setFollow] = useState(true);
  const [open, setOpen] = useState<number | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return events.filter((e) => (dir === "all" || e.dir === dir) && (!q || `${e.event || ""} ${e.data}`.toLowerCase().includes(q)));
  }, [events, filter, dir]);
  useEffect(() => { if (follow && box.current) box.current.scrollTop = box.current.scrollHeight; }, [shown, follow]);
  const copy = (text: string) => { void navigator.clipboard?.writeText(text).catch(() => undefined); };
  return (
    <section className="proto-log-wrap">
      <div className="proto-log-tools">
        <input aria-label="Filter messages" placeholder="Filter messages…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <div className="eng-segment proto-dir">
          {(["all", "in", "out", "sys"] as const).map((d) => (
            <button type="button" key={d} className={dir === d ? "active" : ""} onClick={() => setDir(d)}>
              {d === "all" ? "All" : d === "in" ? "↓ In" : d === "out" ? "↑ Out" : "System"}
            </button>
          ))}
        </div>
        <label className="proto-check"><input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> Follow</label>
      </div>
      <div className="proto-log" ref={box} role="log" aria-live="polite">
        {!shown.length && <p className="proto-empty">{events.length ? "No message matches the filter." : kind === "sse" ? "Events from the stream appear here." : "Messages appear here once connected."}</p>}
        {shown.map((e) => {
          const text = e.encoding === "base64" ? `[binary ${fmtBytes(e.size)}] ${e.data.slice(0, 120)}${e.data.length > 120 ? "…" : ""}` : e.data;
          const expanded = open === e.seq;
          return (
            <article key={e.seq} className={`proto-msg ${e.dir} t-${e.type}`}>
              <button type="button" className="proto-msg-head" onClick={() => setOpen(expanded ? null : e.seq)} aria-expanded={expanded}>
                <span className="proto-arrow" aria-hidden="true">{e.dir === "in" ? "↓" : e.dir === "out" ? "↑" : "•"}</span>
                <span className="proto-time">{fmtTime(e.t)}</span>
                {e.event && e.event !== "message" && <span className="proto-tag">{e.event}</span>}
                {e.id && <span className="proto-tag muted">id {e.id}</span>}
                <span className="proto-preview">{text.split("\n")[0]}</span>
                {e.size != null && <span className="proto-size">{fmtBytes(e.size)}{e.truncated ? " (truncated)" : ""}</span>}
              </button>
              {expanded && (
                <div className="proto-msg-body">
                  <pre>{e.encoding === "base64" ? e.data : pretty(e.data)}</pre>
                  <button type="button" className="btn" onClick={() => copy(e.data)}>Copy</button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- GraphQL */
function skeleton(f: Field, root: "query" | "mutation" | "subscription") {
  const args = (f.args || []).map((a) => `${a.name}: $${a.name}`).join(", ");
  const vars = (f.args || []).map((a) => `$${a.name}: ${a.type}`).join(", ");
  return `${root}${vars ? ` Op(${vars})` : ""} {\n  ${f.name}${args ? `(${args})` : ""} {\n    __typename\n  }\n}`;
}

function GraphQLPane({ url, rows, insecure, query, setQuery, variables, setVariables }: {
  url: string; rows: HeaderRow[]; insecure: boolean; query: string; setQuery: (v: string) => void;
  variables: string; setVariables: (v: string) => void;
}) {
  const [result, setResult] = useState("");
  const [meta, setMeta] = useState("");
  const [schema, setSchema] = useState<Schema | null>(null);
  const [schemaError, setSchemaError] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  const execute = async () => {
    let vars: unknown = {};
    try { vars = variables.trim() ? JSON.parse(variables) : {}; } catch (e) { setResult(`Variables are not valid JSON: ${errText(e)}`); return; }
    const req = resolveRequest(url, rows);
    setBusy(true); setResult(""); setMeta("");
    try {
      const d = await call("/api/send", {
        method: "POST", url: req.url, headers: { "Content-Type": "application/json", ...req.headers },
        raw: JSON.stringify({ query, variables: vars }), bodyMode: "raw", settings: { verifySsl: !insecure },
      });
      setMeta(`HTTP ${d.status} · ${d.time ?? "?"} ms · ${fmtBytes((d.body || "").length)}`);
      setResult(pretty(d.body || ""));
    } catch (e) { setResult(errText(e)); } finally { setBusy(false); }
  };
  const loadSchema = async () => {
    const req = resolveRequest(url, rows);
    setSchemaError(""); setBusy(true);
    try { setSchema((await call("/api/graphql/introspect", { url: req.url, headers: req.headers, insecure })).schema); }
    catch (e) { setSchema(null); setSchemaError(errText(e)); } finally { setBusy(false); }
  };
  const q = search.trim().toLowerCase();
  const match = (f: Field) => !q || f.name.toLowerCase().includes(q) || f.type.toLowerCase().includes(q);
  return (
    <div className="proto-graphql">
      <div className="proto-gql-main">
        <label className="proto-label">Query</label>
        <textarea className="proto-code" spellCheck={false} value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); void execute(); } }} rows={10} />
        <label className="proto-label">Variables (JSON)</label>
        <textarea className="proto-code" spellCheck={false} value={variables} onChange={(e) => setVariables(e.target.value)} rows={4} />
        <div className="eng-actions">
          <button type="button" className="btn primary" disabled={busy || !url} onClick={() => void execute()}>Execute <span className="kbd">Ctrl+Enter</span></button>
          <button type="button" className="btn" disabled={busy || !url} onClick={() => void loadSchema()}>Load schema</button>
          {meta && <span className="proto-meta">{meta}</span>}
        </div>
        <pre className="proto-result" aria-label="GraphQL response">{result || "Response appears here."}</pre>
      </div>
      <aside className="proto-schema" aria-label="Schema explorer">
        <input placeholder="Search fields…" value={search} onChange={(e) => setSearch(e.target.value)} disabled={!schema} />
        {schemaError && <p className="proto-error">{schemaError}</p>}
        {!schema && !schemaError && <p className="proto-empty">Load schema to browse queries and mutations. Click a field to insert it.</p>}
        {schema && (["query", "mutation", "subscription"] as const).map((root) => schema[root].filter(match).length > 0 && (
          <div key={root}>
            <h4>{root}</h4>
            {schema[root].filter(match).map((f) => (
              <button type="button" key={root + f.name} className={`proto-field${f.deprecated ? " deprecated" : ""}`}
                title={f.description || ""} onClick={() => setQuery(skeleton(f, root))}>
                <b>{f.name}</b>{f.args?.length ? <span>({f.args.map((a) => `${a.name}: ${a.type}`).join(", ")})</span> : null}<em>{f.type}</em>
              </button>
            ))}
          </div>
        ))}
      </aside>
    </div>
  );
}

/* ---------------------------------------------------------------- panel */
export function ProtocolPanel() {
  const [kind, setKind] = useState<Kind>("websocket");
  // V110: admin feature flags — each protocol is its own Engineering Center feature
  const flags = useFeatureFlags();
  useEffect(() => {
    if (engOn(kind)) return;
    const next = (["websocket", "sse", "graphql", "grpc"] as const).find((k) => engOn(k));
    if (next) setKind(next);
  }, [flags, kind]);
  const [url, setUrl] = useState("");
  const [rows, setRows] = useState<HeaderRow[]>([blankRow()]);
  const [protocols, setProtocols] = useState("");
  const [insecure, setInsecure] = useState(false);
  const [method, setMethod] = useState("GET");
  const [body, setBody] = useState("");
  const [reconnect, setReconnect] = useState(true);
  const [query, setQuery] = useState("query {\n  __typename\n}");
  const [variables, setVariables] = useState("{}");
  const [draft, setDraft] = useState("");
  const [presets, setPresets] = useState<Preset[]>(() => { try { return JSON.parse(localStorage.getItem(PRESET_KEY) || "[]"); } catch { return []; } });
  const [grpc, setGrpc] = useState("");
  const conn = useConnection();

  const live = conn.session && ["connecting", "open", "reconnecting"].includes(conn.session.state);
  const missing = unresolved(resolveRequest(url, rows).url + " " + JSON.stringify(resolveRequest(url, rows).headers));

  const savePresets = (next: Preset[]) => { setPresets(next); try { localStorage.setItem(PRESET_KEY, JSON.stringify(next)); } catch { /* quota */ } };
  const savePreset = async () => {
    const name = await uiPrompt({ title: "Save connection", message: "Save this connection as…", value: url.replace(/^\w+:\/\//, "").slice(0, 40), ok: "Save", placeholder: "Connection name" });
    if (!name) return;
    savePresets([...presets.filter((p) => p.name !== name), { name, kind, url, headers: rows, protocols, query, variables, method, body, insecure }]);
  };
  const loadPreset = (name: string) => {
    const p = presets.find((x) => x.name === name); if (!p) return;
    setKind(p.kind); setUrl(p.url); setRows(p.headers?.length ? p.headers : [blankRow()]); setProtocols(p.protocols || "");
    setQuery(p.query || query); setVariables(p.variables || "{}"); setMethod(p.method || "GET"); setBody(p.body || ""); setInsecure(!!p.insecure);
  };

  const connect = () => {
    const req = resolveRequest(url, rows);
    void conn.connect({
      kind, url: req.url, headers: req.headers, insecure, reconnect,
      protocols: protocols.split(",").map((s) => s.trim()).filter(Boolean),
      method: kind === "sse" ? method : undefined, body: kind === "sse" && method !== "GET" ? body : undefined,
    });
  };
  const sendDraft = () => { if (draft.trim()) void conn.send(draft); };

  return (
    <div className="eng-stack proto-studio">
      <div className="proto-top">
        <div className="eng-segment" role="tablist" aria-label="Protocol">
          {(["websocket", "sse", "graphql", "grpc"] as const).filter((x) => engOn(x)).map((x) => (
            <button type="button" role="tab" aria-selected={kind === x} className={kind === x ? "active" : ""} key={x} data-eng-feature={x}
              disabled={!!live && x !== kind} onClick={() => setKind(x)}>
              {x === "websocket" ? "WebSocket" : x === "sse" ? "SSE" : x === "graphql" ? "GraphQL" : "gRPC"}
            </button>
          ))}
        </div>
        <div className="proto-presets">
          <CSelect ariaLabel="Saved connections" value="" placeholder={`Saved connections (${presets.length})`}
            disabled={!presets.length} onChange={loadPreset}
            options={presets.map((p) => ({ value: p.name, label: `${p.name} · ${p.kind}` }))} />
          <button type="button" className="btn" onClick={savePreset} disabled={!url}>Save</button>
        </div>
      </div>

      {kind !== "grpc" && (
        <>
          <div className="proto-url">
            {kind === "sse" && (
              <CSelect ariaLabel="Method" value={method} onChange={setMethod} disabled={!!live} className="proto-method"
                options={["GET", "POST"].map((m) => ({ value: m, label: m }))} />
            )}
            <input aria-label="Endpoint URL" spellCheck={false} value={url} disabled={!!live}
              placeholder={kind === "websocket" ? "wss://api.example.com/socket — {{baseUrl}} allowed" : "https://api.example.com/… — {{baseUrl}} allowed"}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && kind !== "graphql" && url && !live) connect(); }} />
            {kind !== "graphql" && (live
              ? <button type="button" className="btn" onClick={() => void conn.disconnect()}>Disconnect</button>
              : <button type="button" className="btn primary" disabled={!url} onClick={connect}>Connect</button>)}
          </div>
          {missing.length > 0 && <p className="proto-warn">Not defined in the active environment: {missing.join(", ")}</p>}
          <details className="proto-options" open={rows.some((r) => r.key)}>
            <summary>Headers{rows.filter((r) => r.on && r.key).length ? ` (${rows.filter((r) => r.on && r.key).length})` : ""} & options</summary>
            <HeadersEditor rows={rows} onChange={setRows} />
            <div className="proto-opts">
              {kind === "websocket" && (
                <input aria-label="Subprotocols" placeholder="Subprotocols, comma separated (optional)" value={protocols}
                  onChange={(e) => setProtocols(e.target.value)} disabled={!!live} />
              )}
              {kind === "sse" && <label className="proto-check"><input type="checkbox" checked={reconnect} onChange={(e) => setReconnect(e.target.checked)} disabled={!!live} /> Auto-reconnect (Last-Event-ID)</label>}
              <label className="proto-check"><input type="checkbox" checked={insecure} onChange={(e) => setInsecure(e.target.checked)} disabled={!!live} /> Skip TLS verification</label>
            </div>
            {kind === "sse" && method !== "GET" && (
              <textarea className="proto-code" rows={3} placeholder="Request body" value={body} onChange={(e) => setBody(e.target.value)} disabled={!!live} />
            )}
          </details>
        </>
      )}

      {(kind === "websocket" || kind === "sse") && (
        <>
          <div className={`proto-status s-${conn.session?.state || "idle"}`}>
            <span className="proto-dot" aria-hidden="true" />
            <b>{conn.session ? conn.session.state : "not connected"}</b>
            {conn.session?.status ? <span>HTTP {conn.session.status}</span> : null}
            {conn.session?.protocol ? <span>subprotocol {conn.session.protocol}</span> : null}
            {conn.session && <span>↓ {conn.session.stats.in} · {fmtBytes(conn.session.stats.bytesIn)}</span>}
            {conn.session && kind === "websocket" && <span>↑ {conn.session.stats.out} · {fmtBytes(conn.session.stats.bytesOut)}</span>}
            <button type="button" className="btn" onClick={conn.clear} disabled={!conn.events.length}>Clear</button>
          </div>
          {(conn.error || conn.session?.error) && <p className="proto-error">{conn.error || conn.session?.error}</p>}
          <MessageLog events={conn.events} kind={kind} />
          {kind === "websocket" && (
            <div className="proto-composer">
              <textarea className="proto-code" rows={3} spellCheck={false} placeholder='Message — e.g. {"type":"subscribe"}   (Ctrl+Enter to send)'
                value={draft} onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); sendDraft(); } }} />
              <div className="proto-composer-actions">
                <button type="button" className="btn" onClick={() => setDraft(pretty(draft))} disabled={!draft.trim()}>Format JSON</button>
                <button type="button" className="btn primary" onClick={sendDraft} disabled={conn.session?.state !== "open" || !draft.trim()}>Send</button>
              </div>
            </div>
          )}
        </>
      )}

      {kind === "graphql" && (
        <GraphQLPane url={url} rows={rows} insecure={insecure} query={query} setQuery={setQuery} variables={variables} setVariables={setVariables} />
      )}

      {kind === "grpc" && (
        <div className="eng-stack">
          <p className="proto-empty">
            gRPC calls need the optional <code>grpcio</code> runtime on the app server and a <code>.proto</code> or server reflection
            to encode messages. Check whether this machine has it:
          </p>
          <div className="eng-actions">
            <button type="button" className="btn primary" onClick={async () => {
              try { setGrpc(JSON.stringify(await call("/api/grpc/inspect", {}), null, 2)); } catch (e) { setGrpc(errText(e)); }
            }}>Check runtime</button>
          </div>
          {grpc && <pre className="proto-result">{grpc}</pre>}
        </div>
      )}
    </div>
  );
}
