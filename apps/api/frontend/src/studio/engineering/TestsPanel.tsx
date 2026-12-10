/* Engineering Center — TestsPanel (V69: split out of EngineeringCenter.tsx). */
import { useState } from "react";
import { type Json, api, SafeInput, EngSelect, CodeEditor } from "./shared";

export function TestsPanel() {
  const [rows, setRows] = useState<Json[]>([
    { kind: "status", expected: 200, label: "Status is 200" },
  ]);
  const [code, setCode] = useState("");
  const [added, setAdded] = useState("");
  const [data, setData] = useState("name,id\nAlice,1");
  const [preview, setPreview] = useState("");
  return (
    <div className="eng-columns">
      <section data-eng-feature="visual-tests">
        <h3>Visual assertion builder</h3>
        {rows.map((r, i) => (
          <div className="eng-assertion" key={i}>
            <EngSelect
              ariaLabel={`Assertion type ${i + 1}`}
              value={r.kind}
              onChange={(value) =>
                setRows(
                  rows.map((x, n) => (n === i ? { ...x, kind: value } : x)),
                )
              }
              options={[
                { value: "status", label: "Status" },
                { value: "latency", label: "Latency" },
                { value: "header", label: "Header" },
                { value: "json-exists", label: "JSON path exists" },
                { value: "json-equals", label: "JSON path equals" },
              ]}
            />
            <SafeInput
              field={`path${i}`}
              placeholder="path"
              value={r.path || ""}
              onChange={(e) =>
                setRows(
                  rows.map((x, n) =>
                    n === i ? { ...x, path: e.target.value } : x,
                  ),
                )
              }
            />
            <SafeInput
              field={`expected${i}`}
              placeholder="expected"
              value={r.expected ?? ""}
              onChange={(e) =>
                setRows(
                  rows.map((x, n) =>
                    n === i ? { ...x, expected: e.target.value } : x,
                  ),
                )
              }
            />
          </div>
        ))}
        <button
          className="btn"
          onClick={() =>
            setRows([...rows, { kind: "json-exists", path: "data" }])
          }
        >
          Add assertion
        </button>
        <button
          className="btn primary"
          onClick={async () =>
            setCode(
              (await api("/api/testing/assertions", { assertions: rows }))
                .code || "",
            )
          }
        >
          Generate test code
        </button>
        <CodeEditor value={code} readOnly language="javascript" />
        <div className="eng-actions">
          <button
            className="btn"
            disabled={!code.trim()}
            onClick={() => {
              const aew = (window as { __AEW?: { appendToActiveTests?: (c: string) => { ok?: boolean; name?: string; error?: string } } }).__AEW;
              const r = aew?.appendToActiveTests?.(code) || { error: "Reload the app and try again." };
              setAdded(r.error ? r.error : `Added to the Post-response script of “${r.name}”. Save the request to keep it.`);
            }}
          >
            Add to active request
          </button>
          {added && <span className="eng-hint">{added}</span>}
        </div>
      </section>
      <section data-eng-feature="data-runner">
        <h3>Data-driven runner preview</h3>
        <CodeEditor value={data} onChange={setData} language="csv" />
        <button
          className="btn primary"
          onClick={async () =>
            setPreview(
              JSON.stringify(
                await api("/api/runner/data/preview", {
                  format: "csv",
                  text: data,
                }),
                null,
                2,
              ),
            )
          }
        >
          Parse dataset
        </button>
        <CodeEditor value={preview} readOnly height={180} />
      </section>
    </div>
  );
}
