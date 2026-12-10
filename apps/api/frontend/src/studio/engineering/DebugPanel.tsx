/* Engineering Center — DebugPanel (V69: split out of EngineeringCenter.tsx). */
import { useEffect, useState } from "react";
import { StatusBadge, statusTone } from "../engineering/controls";
import { type Json, api, message, CodeEditor } from "./shared";

export function DebugPanel() {
  const [entries, setEntries] = useState<Json[]>([]);
  const [error, setError] = useState("");
  const refresh = async () => {
    try {
      const d = await api("/api/console?after=0");
      setEntries(d.entries || d.items || []);
      setError("");
    } catch (e) {
      setError(message(e));
    }
  };
  useEffect(() => {
    void refresh();
  }, []);
  const latest = entries.at(-1);
  return (
    <div className="eng-stack">
      <div className="eng-actions">
        <button className="btn primary" onClick={refresh}>
          Refresh timeline
        </button>
        <span>{entries.length} captured requests</span>
      </div>
      {error && <p className="eng-error">{error}</p>}
      {latest ? (
        <>
          <div className="eng-summary" data-tone={latest.error ? "error" : statusTone(latest.status || 0)}>
            <b>
              {latest.method} {latest.url}
            </b>
            <span className="eng-status-line">
              <StatusBadge value={latest.error ? 0 : latest.status || 0} label={latest.status ? `HTTP ${latest.status}` : "ERR"} /> {latest.time || 0} ms
            </span>
          </div>
          <div className="timeline">
            {(latest.timeline || []).flatMap((hop: Json, i: number) =>
              [
                ["DNS", hop.dnsMs],
                ["Connect/TLS", hop.connectMs],
                ["TTFB", hop.ttfbMs],
                ["Download", hop.downloadMs],
              ].map(([label, value]) => (
                <div key={`${i}-${label}`}>
                  <span>{label}</span>
                  <i
                    style={{
                      width: `${Math.max(3, Math.min(100, Number(value) || 0))}%`,
                    }}
                  />
                  <b>{value} ms</b>
                </div>
              )),
            )}
          </div>
          <CodeEditor
            value={JSON.stringify(latest.network || {}, null, 2)}
            readOnly
            height={150}
          />
        </>
      ) : (
        <div className="eng-empty">
          Send a request to capture its network timeline.
        </div>
      )}
    </div>
  );
}

