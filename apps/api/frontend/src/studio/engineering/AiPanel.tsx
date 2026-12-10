/* Engineering Center — AiPanel (V69: split out of EngineeringCenter.tsx). */
import { useState } from "react";
import { api, message, CodeEditor } from "./shared";

export function AiPanel() {
  const [input, setInput] = useState(
    '{\n  "Authorization": "Bearer secret-token",\n  "customer": {"name": "Demo", "password": "secret"}\n}',
  );
  const [output, setOutput] = useState("");
  const [busy, setBusy] = useState(false);
  const ask = async (action: string) => {
    setBusy(true);
    try {
      const d = await api("/api/ai/chat", {
        feature: "engineering",
        messages: [
          {
            role: "user",
            content: `${action}. Return a concrete, reviewable proposal and do not invent unavailable APIs. Context:\n${input}`,
          },
        ],
      });
      setOutput(d.text || "The provider returned an empty message.");
    } catch (e) {
      setOutput(`Error: ${message(e)}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="eng-columns eng-ai-layout">
      <section className="eng-ai-card">
        <h3>Payload sent to AI</h3>
        <p className="eng-hint">
          Review and redact credentials before a request leaves your machine.
          Backend redaction is always applied.
        </p>
        <CodeEditor value={input} onChange={setInput} height={260} resizable />
        <div className="eng-actions">
          <button
            className="btn primary"
            disabled={busy}
            onClick={async () => {
              try {
                const d = await api("/api/ai/redact", {
                  payload: JSON.parse(input),
                });
                setOutput(JSON.stringify(d.redacted, null, 2));
              } catch (e) {
                setOutput(`Error: ${message(e)}`);
              }
            }}
          >
            Redact
          </button>
          <button
            className="btn"
            disabled={busy}
            onClick={() => ask("Diagnose this API failure")}
          >
            Diagnose
          </button>
          <button
            className="btn"
            disabled={busy}
            onClick={() => ask("Generate robust API assertions")}
          >
            Generate tests
          </button>
          <button
            className="btn"
            disabled={busy}
            onClick={() => ask("Design a workflow graph")}
          >
            Build workflow
          </button>
        </div>
      </section>
      <section className="eng-ai-card">
        <h3>{busy ? "Waiting for AI…" : "Reviewable AI proposal"}</h3>
        <CodeEditor
          value={output}
          readOnly
          language="markdown"
          height={260}
          resizable
        />
      </section>
    </div>
  );
}

