/* Engineering Center — ContractsPanel (V69: split out of EngineeringCenter.tsx). */
import { useState } from "react";
import { CollectionContracts } from "../engineering/CollectionContracts";
import { api, message, CodeEditor } from "./shared";

export function ContractsPanel() {
  const sample =
    '{\n  "type": "object",\n  "properties": {"id": {"type": "string"}},\n  "required": ["id"]\n}';
  const [before, setBefore] = useState(sample);
  const [after, setAfter] = useState(sample);
  const [payload, setPayload] = useState('{\n  "id": "sample"\n}');
  const [result, setResult] = useState("");
  const compare = async () => {
    try {
      const left = JSON.parse(before),
        right = JSON.parse(after);
      const route =
        left.paths && right.paths
          ? "/api/contracts/openapi-diff"
          : "/api/contracts/diff";
      setResult(
        JSON.stringify(
          await api(route, { before: left, after: right }),
          null,
          2,
        ),
      );
    } catch (e) {
      setResult(`Error: ${message(e)}`);
    }
  };
  const validate = async () => {
    try {
      setResult(
        JSON.stringify(
          await api("/api/contracts/validate", {
            schema: JSON.parse(after),
            payload: JSON.parse(payload),
          }),
          null,
          2,
        ),
      );
    } catch (e) {
      setResult(`Error: ${message(e)}`);
    }
  };
  return (
    <div className="eng-stack">
      <CollectionContracts />
      <h3 className="eng-subhead">Compare two contract revisions</h3>
      <p className="eng-hint">
        Compare JSON Schema/OpenAPI revisions, then validate a real payload
        against the candidate schema.
      </p>
      <div className="eng-columns">
        <section>
          <h3>Baseline contract</h3>
          <CodeEditor value={before} onChange={setBefore} />
        </section>
        <section>
          <h3>Candidate contract</h3>
          <CodeEditor value={after} onChange={setAfter} />
        </section>
      </div>
      <div className="eng-actions">
        <button className="btn primary" onClick={compare}>
          Detect breaking changes
        </button>
        <button className="btn" onClick={validate}>
          Validate payload
        </button>
      </div>
      <section>
        <h3>Payload under test</h3>
        <CodeEditor value={payload} onChange={setPayload} height={150} />
      </section>
      <CodeEditor value={result} readOnly height={200} />
    </div>
  );
}

