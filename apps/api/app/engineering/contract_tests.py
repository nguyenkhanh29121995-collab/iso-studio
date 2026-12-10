"""Engineering 4: contract tests generated from discovered source (Spring DTOs etc.).

Source discovery already resolves each endpoint's response schema (types, nested DTOs, lists, enums,
@NotNull/@NotBlank/@NotEmpty -> required) but the generated requests had empty Post-response tests.
This turns that schema into a runnable pm.test script: status is 2xx, and the JSON body honours the
contract (required fields present and non-null, types, enums, nested objects, array items).

The validator is plain JavaScript embedded in the script — no library, works in the worker sandbox
and in the main-thread fallback. Values that are null are accepted unless the field is required
(Java DTO fields are nullable by default)."""
from __future__ import annotations

import json
from typing import Any, Dict, Optional

MAX_SCHEMA_CHARS = 24_000
MARKER = "// @generated contract-tests"

VALIDATOR = """function __contract(schema, value, path, out) {
  if (!schema || out.length > 20 || value === null || value === undefined) return;
  const t = Array.isArray(value) ? 'array' : typeof value;
  const want = schema.type;
  if (want) {
    const ok = want === 'integer' ? Number.isInteger(value) : want === 'number' ? t === 'number' : want === t;
    if (!ok) { out.push(path + ': expected ' + want + ', got ' + t); return; }
  }
  if (Array.isArray(schema.enum) && schema.enum.length && !schema.enum.includes(value)) out.push(path + ': ' + JSON.stringify(value) + ' is not one of ' + schema.enum.join(', '));
  if (t === 'object' && schema.properties) {
    (schema.required || []).forEach(k => { if (!(k in value) || value[k] === null) out.push(path + '.' + k + ': required field is missing'); });
    Object.keys(schema.properties).forEach(k => { if (k in value) __contract(schema.properties[k], value[k], path + '.' + k, out); });
  }
  if (t === 'array' && schema.items) value.slice(0, 50).forEach((v, i) => __contract(schema.items, v, path + '[' + i + ']', out));
}"""


def _trim(schema: Any, depth: int = 0) -> Any:
    """Keep only what the validator reads; bound depth so recursive DTOs stay small."""
    if not isinstance(schema, dict) or depth > 6:
        return None
    out: Dict[str, Any] = {}
    if isinstance(schema.get("type"), str):
        out["type"] = schema["type"]
    if isinstance(schema.get("enum"), list):
        out["enum"] = schema["enum"][:50]
    if isinstance(schema.get("properties"), dict):
        props = {k: _trim(v, depth + 1) for k, v in schema["properties"].items()}
        out["properties"] = {k: (v or {}) for k, v in props.items()}
        if schema.get("required"):
            out["required"] = [r for r in schema["required"] if r in schema["properties"]]
    if isinstance(schema.get("items"), dict):
        items = _trim(schema["items"], depth + 1)
        if items:
            out["items"] = items
    return out


def contract_test_script(method: str, path: str, response_schema: Optional[Dict[str, Any]],
                         response_type: Optional[str] = None, source: str = "") -> str:
    label = response_type or "response"
    origin = (" from %s" % source) if source else ""
    lines = [MARKER + " — %s %s%s. Regenerate from the collection menu; scripts you edit are kept." % (method, path, origin)]
    lines.append('pm.test("Status is 2xx", () => {\n  const code = pm.response.code || pm.response.status;\n'
                 '  if (code < 200 || code > 299) throw new Error("expected 2xx, got " + code);\n});')
    schema = _trim(response_schema) if response_schema else None
    # Void / Object / Map<?, ?> resolve to a bare {"type":"object"}: nothing specific to check, and an
    # empty or non-JSON body would fail a type check for no reason.
    if (response_type or "").rsplit(".", 1)[-1] in ("Void", "void", "Object") or (
            schema and schema.get("type") == "object" and not schema.get("properties")):
        schema = None
    body = json.dumps(schema, separators=(",", ":"), ensure_ascii=False) if schema else ""
    if schema and schema.get("type") and len(body) <= MAX_SCHEMA_CHARS:
        lines.insert(1, VALIDATOR)
        lines.append(
            'pm.test(%s, () => {\n'
            '  const code = pm.response.code || pm.response.status;\n'
            '  if (code === 204 || code < 200 || code > 299) return;   // no body to check\n'
            '  let body;\n'
            '  try { body = pm.response.json(); } catch (e) { throw new Error("response is not JSON"); }\n'
            '  const issues = [];\n'
            '  __contract(%s, body, "$", issues);\n'
            '  if (issues.length) throw new Error(issues.slice(0, 5).join("; ") + (issues.length > 5 ? " (+" + (issues.length - 5) + " more)" : ""));\n'
            '});' % (json.dumps("Body matches the %s contract" % label), body))
    return "\n".join(lines) + "\n"


def scripts_for(items: Any) -> Dict[str, str]:
    """Batch form used by POST /api/engineering/contracts/tests (collection menu: Generate contract tests)."""
    out: Dict[str, str] = {}
    for item in (items if isinstance(items, list) else [])[:2000]:
        if not isinstance(item, dict) or not item.get("id"):
            continue
        out[str(item["id"])] = contract_test_script(str(item.get("method") or "GET").upper(), str(item.get("path") or "/"),
                                                    item.get("schema") if isinstance(item.get("schema"), dict) else None,
                                                    str(item.get("type") or "") or None, str(item.get("source") or ""))
    return out
