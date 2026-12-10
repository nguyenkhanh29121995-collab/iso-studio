/* Engineering 1 — trace detail: span waterfall, the captured request/response (stored with the trace,
   redacted and size-capped), and actions: open as a request tab, replay, copy as cURL, find the error. */
import { useEffect, useState } from "react";
import { StatusBadge } from "./controls";

type Span = { id: string; kind: string; name: string; status: string; started_at: string; duration_ms: number; output: Record<string, unknown>; error?: string };
type Exchange = {
  request: { method?: string; url?: string; headers?: Record<string, string>; body?: string; truncated?: boolean };
  response: { status?: number; headers?: Record<string, string>; body?: string; truncated?: boolean; error?: string };
} | null;
type Detail = { trace: Record<string, unknown> & { duration_ms?: number; name?: string; status?: string }; spans: Span[]; exchange: Exchange };

const aew = () => (window as unknown as { __AEW?: { openCapturedRequest?: (s: unknown, send: boolean) => { ok: boolean } } }).__AEW;
function pretty(text?: string) {
  const t = String(text || "");
  try { return t.trim() && /^[[{]/.test(t.trim()) ? JSON.stringify(JSON.parse(t), null, 2) : t; } catch { return t; }
}
const shellQuote = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;
type SharedCurl = { curlCommand: (spec: Record<string, unknown>) => string };
function toCurl(r: NonNullable<Exchange>["request"]) {
  // redacted headers ("••••") are left out: replaying them would send the mask
  const headers = Object.entries(r.headers || {}).filter(([, v]) => !/^\u2022+$/.test(String(v)));
  const shared = (window as unknown as { AEWShared?: SharedCurl }).AEWShared;
  if (shared) return shared.curlCommand({ method: r.method, url: r.url, headers, body: r.body || "", skipHeaders: [], cleanBody: false });
  const parts = [`curl --location --request ${r.method || "GET"} ${shellQuote(r.url || "")}`];
  headers.forEach(([k, v]) => parts.push(`  --header ${shellQuote(`${k}: ${v}`)}`));
  if (r.body) parts.push(`  ${r.body.startsWith("@") ? "--data-raw" : "--data"} ${shellQuote(r.body)}`);
  return parts.join(" \\\n");
}

function Headers({ map }: { map?: Record<string, string> }) {
  const rows = Object.entries(map || {});
  if (!rows.length) return <p className="fdbg-empty">No headers.</p>;
  return (
    <table className="trace-headers"><tbody>
      {rows.map(([k, v]) => <tr key={k}><td>{k}</td><td>{/^\u2022+$/.test(String(v)) ? <i title="Redacted when the trace was stored">redacted</i> : String(v)}</td></tr>)}
    </tbody></table>
  );
}

export function TraceDetail({ id, onFindError, onClose }: { id: string; onFindError: (q: string) => void; onClose: () => void }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"response" | "request" | "timing">("response");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(`/api/engineering/traces/detail?id=${encodeURIComponent(id)}`)
      .then((r) => r.json())
      .then((d) => { if (!live) return; if (d.ok === false) setError(d.error || "Could not load the trace."); else setDetail(d); })
      .catch((e) => live && setError(String(e)));
    return () => { live = false; };
  }, [id]);
  if (error) return <div className="trace-detail"><p className="proto-error">{error}</p></div>;
  if (!detail) return <div className="trace-detail"><span className="eng-load-more-spinner">Loading trace…</span></div>;
  const ex = detail.exchange;
  const total = Math.max(1, Number(detail.trace.duration_ms) || detail.spans.reduce((a, s) => a + (s.duration_ms || 0), 0));
  const failed = String(detail.trace.status || "") === "error";
  return (
    <div className="trace-detail" onClick={(e) => e.stopPropagation()}>
      <div className="trace-detail-actions">
        <button type="button" className="btn primary" disabled={!ex} onClick={() => ex && aew()?.openCapturedRequest?.(ex.request, false)}>Open as request</button>
        <button type="button" className="btn" disabled={!ex} onClick={() => ex && aew()?.openCapturedRequest?.(ex.request, true)}>Send again</button>
        <button type="button" className="btn" disabled={!ex} onClick={() => {
          if (!ex) return; void navigator.clipboard?.writeText(toCurl(ex.request)).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); });
        }}>{copied ? "Copied" : "Copy as cURL"}</button>
        {failed && <button type="button" className="btn" onClick={() => onFindError(String(ex?.request.url || detail.trace.name || ""))}>Find in Error knowledge</button>}
        <button type="button" className="btn trace-detail-close" onClick={onClose} aria-label="Close details">×</button>
      </div>
      {!ex && <p className="fdbg-empty">This trace was recorded before request details were stored with traces. New traces include them.</p>}
      {ex && (
        <>
          <nav className="fdbg-tabs" role="tablist">
            {(["response", "request", "timing"] as const).map((t) => (
              <button type="button" role="tab" aria-selected={tab === t} key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
                {t === "response" ? "Response" : t === "request" ? "Request" : "Timing"}
              </button>
            ))}
          </nav>
          {tab === "response" && (
            <div className="trace-pane">
              <div className="eng-status-line">
                <StatusBadge value={ex.response.error ? 0 : Number(ex.response.status) || 0} label={ex.response.status ? `HTTP ${ex.response.status}` : "No response"} />
                {ex.response.error && <span className="proto-error">{ex.response.error}</span>}
              </div>
              <Headers map={ex.response.headers} />
              <pre className="proto-result">{pretty(ex.response.body) || "(empty body)"}</pre>
              {ex.response.truncated && <p className="fdbg-meta">Body truncated to 64 KB when the trace was stored.</p>}
            </div>
          )}
          {tab === "request" && (
            <div className="trace-pane">
              <div className="mono fdbg-url">{ex.request.method} {ex.request.url}</div>
              <Headers map={ex.request.headers} />
              {ex.request.body ? <pre className="proto-result">{pretty(ex.request.body)}</pre> : <p className="fdbg-empty">No request body.</p>}
              {ex.request.truncated && <p className="fdbg-meta">Body truncated to 16 KB when the trace was stored.</p>}
            </div>
          )}
          {tab === "timing" && (
            <div className="trace-pane">
              {detail.spans.length ? detail.spans.map((s) => {
                const o = s.output || {};
                const parts = (["dnsMs", "connectMs", "ttfbMs", "downloadMs"] as const).map((k) => [k, Number(o[k]) || 0] as const).filter(([, v]) => v > 0);
                return (
                  <div className="trace-span" key={s.id}>
                    <div className="trace-span-head"><b>{s.name}</b> <span>{Math.round(s.duration_ms || 0)} ms</span></div>
                    <div className="trace-bar" style={{ width: `${Math.max(2, Math.min(100, ((s.duration_ms || 0) / total) * 100))}%` }}>
                      {parts.map(([k, v]) => <i key={k} className={`seg-${k}`} style={{ flexGrow: v }} title={`${k.replace("Ms", "")} ${Math.round(v)} ms`} />)}
                    </div>
                    {parts.length > 0 && <div className="trace-legend">{parts.map(([k, v]) => <span key={k} className={`seg-${k}`}>{k.replace("Ms", "").toUpperCase()} {Math.round(v)} ms</span>)}</div>}
                  </div>
                );
              }) : <p className="fdbg-empty">No timing breakdown for this request.</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
