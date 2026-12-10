// Engineering 3 — live contract drift. Same rules as the generated "Body matches the … contract" test
// (app/engineering/contract_tests.py): required fields present and non-null, types, enums, nested
// objects, array items; null accepted for non-required fields. Pure; tests in tests/js/contract.test.mjs.

export function validateContract(schema, value, path = '$', out = [], limit = 50) {
  if (!schema || typeof schema !== 'object' || out.length >= limit || value === null || value === undefined) return out;
  const t = Array.isArray(value) ? 'array' : typeof value;
  const want = schema.type;
  if (typeof want === 'string') {
    const ok = want === 'integer' ? Number.isInteger(value) : want === 'number' ? t === 'number' : want === t;
    if (!ok) { out.push({ path, kind: 'type', message: `${path}: expected ${want}, got ${t}` }); return out; }
  }
  if (Array.isArray(schema.enum) && schema.enum.length && !schema.enum.includes(value)) {
    out.push({ path, kind: 'enum', message: `${path}: ${JSON.stringify(value)} is not one of ${schema.enum.join(', ')}` });
  }
  if (t === 'object' && schema.properties && typeof schema.properties === 'object') {
    (schema.required || []).forEach(k => {
      if (!(k in value) || value[k] === null) out.push({ path: `${path}.${k}`, kind: 'required', message: `${path}.${k}: required field is missing` });
    });
    Object.keys(schema.properties).forEach(k => { if (k in value) validateContract(schema.properties[k], value[k], `${path}.${k}`, out, limit); });
    // Fields the source does not declare: often a deploy ahead of the code you scanned — reported, not failed.
    Object.keys(value).forEach(k => {
      if (!(k in schema.properties) && out.length < limit) out.push({ path: `${path}.${k}`, kind: 'extra', message: `${path}.${k}: not in the discovered contract` });
    });
  }
  if (t === 'array' && schema.items) value.slice(0, 50).forEach((v, i) => validateContract(schema.items, v, `${path}[${i}]`, out, limit));
  return out;
}

/** Contract check of a response body text. Returns null when there is nothing to check. */
export function contractReport(schema, bodyText) {
  if (!schema || typeof schema !== 'object' || !schema.type) return null;
  if (schema.type === 'object' && !schema.properties) return null;           // Void / Object / Map
  let value;
  try { value = JSON.parse(bodyText); } catch { return { ok: false, errors: 1, extras: 0, issues: [{ path: '$', kind: 'json', message: 'response is not JSON' }] }; }
  const issues = validateContract(schema, value);
  const errors = issues.filter(i => i.kind !== 'extra').length;
  return { ok: errors === 0, errors, extras: issues.length - errors, issues };
}
