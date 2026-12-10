/* Engineering — contracts from your collections (Source discovery → collection → contract).
   Lists every request that carries a discovered response contract, checks its latest response (or a
   pasted body) against it, and regenerates contract tests per collection. Backed by the runtime
   (window.__AEW.contracts) so it works on the live workspace, not on pasted schemas only. */
import { useEffect, useMemo, useState } from "react";

type Target = { id: string; name: string; collection: string; method: string; type: string; hasResponse: boolean; status: number | null };
type Issue = { path: string; kind: string; message: string };
type Report = { ok: boolean; errors: number; extras: number; issues: Issue[] } | { error: string };
type ContractsApi = {
  targets: () => Target[]; check: (id: string, body?: string) => Report; generate: (colId: string) => void;
  collections: () => { id: string; name: string; discovered: number }[];
};
const api = (): ContractsApi | null =>
  ((window as unknown as { __AEW?: { contracts?: ContractsApi } }).__AEW?.contracts) || null;

export function CollectionContracts() {
  const [targets, setTargets] = useState<Target[]>([]);
  const [collections, setCollections] = useState<{ id: string; name: string; discovered: number }[]>([]);
  const [selected, setSelected] = useState("");
  const [pasted, setPasted] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [filter, setFilter] = useState("");
  const refresh = () => {
    const a = api(); if (!a) return;
    setTargets(a.targets()); setCollections(a.collections().filter((c) => c.discovered > 0));
  };
  useEffect(refresh, []);
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return targets.filter((t) => !q || `${t.name} ${t.collection} ${t.type}`.toLowerCase().includes(q));
  }, [targets, filter]);
  const a = api();
  if (!a) return <p className="eng-empty">Contract checks need the workspace runtime — reload the app.</p>;
  const run = (id: string, body?: string) => { setSelected(id); setReport(a.check(id, body)); };
  const current = targets.find((t) => t.id === selected);
  return (
    <section className="eng-stack coll-contracts">
      <div className="eng-section-title">
        <div>
          <h3>Contracts from your collections</h3>
          <p>Requests created by Source discovery keep the response contract of their DTO. Check the latest
            response of any of them, or paste a body; drift also shows as a Contract badge whenever you Send.</p>
        </div>
        <button type="button" className="btn" onClick={refresh}>Refresh</button>
      </div>
      {collections.length > 0 && (
        <div className="eng-actions">
          {collections.map((c) => (
            <button type="button" key={c.id} className="btn" title="Write contract tests into Post-response; edited scripts are kept"
              onClick={() => { a.generate(c.id); window.setTimeout(refresh, 800); }}>
              Generate tests · {c.name} ({c.discovered})
            </button>
          ))}
        </div>
      )}
      {!targets.length ? (
        <p className="eng-empty">No request with a discovered contract yet. Scan a project in Source discovery and import the collection.</p>
      ) : (
        <div className="eng-columns">
          <section>
            <input placeholder="Filter requests…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter requests" />
            <div className="coll-contract-list">
              {shown.map((t) => (
                <button type="button" key={t.id} className={`coll-contract-item${selected === t.id ? " active" : ""}`} onClick={() => run(t.id)}>
                  <code>{t.method}</code><b>{t.name}</b>
                  <span>{t.type || "response"} · {t.collection}</span>
                  <em>{t.hasResponse ? `last HTTP ${t.status}` : "not sent yet"}</em>
                </button>
              ))}
            </div>
          </section>
          <section>
            <h4>{current ? `${current.method} ${current.name}` : "Pick a request"}</h4>
            {report && ("error" in report ? (
              <p className="proto-warn">{report.error}</p>
            ) : (
              <div className={`coll-contract-report ${report.ok ? "ok" : "bad"}`} role="status">
                <b>{report.ok ? "Matches the contract" : `${report.errors} contract issue${report.errors > 1 ? "s" : ""}`}</b>
                {report.extras > 0 && <span> · {report.extras} field(s) not in the DTO</span>}
                <ul>{report.issues.slice(0, 40).map((i, n) => <li key={n} className={i.kind}><code>{i.message}</code></li>)}</ul>
              </div>
            ))}
            {current && (
              <>
                <label className="proto-label" htmlFor="contractPaste">Or check a pasted response body</label>
                <textarea id="contractPaste" className="proto-code" rows={6} spellCheck={false} value={pasted}
                  onChange={(e) => setPasted(e.target.value)} placeholder='{"code": "00", …}' />
                <div className="eng-actions">
                  <button type="button" className="btn primary" disabled={!pasted.trim()} onClick={() => run(current.id, pasted)}>Check pasted body</button>
                  <button type="button" className="btn" disabled={!current.hasResponse} onClick={() => run(current.id)}>Check latest response</button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
