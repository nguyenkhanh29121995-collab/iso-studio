/* Engineering 2 — live flow debugger panel for the Engineering Center.
   The debugger itself lives in the runtime next to the flow executor (breakpoints, step, skip, stop,
   editable variables, floating panel on the canvas). This panel mirrors it through
   window.__AEW.flowDebug so it can be driven from here too, and lists breakpoints per flow. */
import { useEffect, useState } from "react";

type Paused = {
  flowId: string; flowName: string; nodeId: string; name: string; method?: string; url?: string; env?: string;
  variables: { k: string; v: string; on: boolean }[];
  lastResponse: { status: number; time: number; error?: string | null; body: string } | null; since: number;
};
type Snapshot = { mode: string; breakpoints: Record<string, string[]>; paused: Paused | null };
type FlowDebugApi = {
  snapshot: () => Snapshot; control: (a: string) => boolean; start: () => void;
  toggleBreakpoint: (flowId: string, nodeId: string) => void; subscribe: (fn: (s: Snapshot) => void) => () => void;
  flows: () => { id: string; name: string }[];
};
const api = (): FlowDebugApi | null =>
  ((window as unknown as { __AEW?: { flowDebug?: FlowDebugApi } }).__AEW?.flowDebug) || null;

export function FlowDebugger() {
  const [snap, setSnap] = useState<Snapshot | null>(() => api()?.snapshot() || null);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const d = api(); if (!d) return;
    setSnap(d.snapshot());
    const off = d.subscribe(setSnap);
    const timer = window.setInterval(() => setElapsed(Date.now()), 1000);
    return () => { off(); window.clearInterval(timer); };
  }, []);
  const d = api();
  if (!d || !snap) {
    return <p className="eng-empty">The flow debugger needs the workspace runtime — reload the app.</p>;
  }
  const flows = d.flows();
  const name = (id: string) => flows.find((f) => String(f.id) === id)?.name || id;
  const bpFlows = Object.entries(snap.breakpoints).filter(([, list]) => list.length);
  const p = snap.paused;
  return (
    <section className="eng-stack flow-debugger">
      <div className="eng-section-title">
        <div>
          <h3>Flow debugger</h3>
          <p>
            Open a flow, press <b>F9</b> on a step (or use its ⋮ menu) to set a breakpoint, then press <b>Debug</b> in
            the flow toolbar to stop before every request. While paused you can inspect and edit variables,
            then Continue (F8), Step (F10), Skip or Stop (Shift+F5).
          </p>
        </div>
        <button type="button" className="btn primary" onClick={() => d.start()} disabled={!!p}>Debug the open flow</button>
      </div>
      {p ? (
        <article className="fdbg-card" aria-live="polite">
          <div className="fdbg-card-head">
            <span className="fdbg-dot" aria-hidden="true" />
            <div>
              <b>Paused before “{p.name}”</b> <span className="fdbg-meta">in {p.flowName} · {Math.max(0, Math.round(((elapsed || Date.now()) - p.since) / 1000))} s</span>
              <div className="mono fdbg-url">{p.method} {p.url}</div>
            </div>
          </div>
          <div className="eng-actions">
            <button type="button" className="btn primary" onClick={() => d.control("continue")}>▶ Continue</button>
            <button type="button" className="btn" onClick={() => d.control("step")}>⤼ Step</button>
            <button type="button" className="btn" onClick={() => d.control("skip")}>Skip</button>
            <button type="button" className="btn danger" onClick={() => d.control("stop")}>■ Stop</button>
          </div>
          <div className="eng-columns">
            <section>
              <h4>Variables · {p.env || "no environment"}</h4>
              {p.variables.length ? (
                <table className="fdbg-vars"><tbody>
                  {p.variables.map((v) => <tr key={v.k}><td className="mono">{v.k}</td><td className="mono">{v.v}</td></tr>)}
                </tbody></table>
              ) : <p className="fdbg-empty">No variables.</p>}
              <p className="fdbg-meta">Edit values in the debugger panel on the flow canvas.</p>
            </section>
            <section>
              <h4>Previous response</h4>
              {p.lastResponse ? (
                <>
                  <p className="fdbg-meta">HTTP {p.lastResponse.status} · {p.lastResponse.time} ms {p.lastResponse.error ? `· ${p.lastResponse.error}` : ""}</p>
                  <pre className="proto-result">{p.lastResponse.body.slice(0, 4000)}</pre>
                </>
              ) : <p className="fdbg-empty">First request of the run.</p>}
            </section>
          </div>
        </article>
      ) : (
        <p className="eng-empty">Not paused. {snap.mode === "step" ? "Step mode is armed for the current run." : ""}</p>
      )}
      <div>
        <h4>Breakpoints</h4>
        {bpFlows.length ? (
          <div className="eng-list">
            {bpFlows.map(([flowId, list]) => (
              <article key={flowId}>
                <div>
                  <b>{name(flowId)}</b>
                  <span>{list.length} breakpoint{list.length > 1 ? "s" : ""}</span>
                </div>
                <button type="button" className="btn" onClick={() => list.forEach((n) => d.toggleBreakpoint(flowId, n))}>Clear</button>
              </article>
            ))}
          </div>
        ) : <p className="fdbg-empty">No breakpoints yet.</p>}
      </div>
    </section>
  );
}
