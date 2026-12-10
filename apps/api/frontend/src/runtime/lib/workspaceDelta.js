// V113: rebuild the server's workspace from the copy this page started from plus "what changed since"
// (GET /api/workspace/changes and 409 answers send only changed collections). Pure; tests/js/workspaceDelta.test.mjs.
export function applyWorkspaceDelta(baseCoreJson, answer) {
  if (answer && answer.data) return answer.data;
  if (!answer || !answer.delta || !baseCoreJson) return null;
  let base;
  try { base = typeof baseCoreJson === 'string' ? JSON.parse(baseCoreJson) : JSON.parse(JSON.stringify(baseCoreJson)); } catch (_) { return null; }
  const d = answer.delta, byId = new Map((base.collections || []).map(c => [c && c.id, c]));
  (d.collections || []).forEach(c => { if (c && c.id) byId.set(c.id, c); });
  const cols = (d.order || []).map(id => byId.get(id));
  if (cols.some(c => !c)) return null;               // something this page never had: ask for everything
  const envs = Object.assign({}, base.envs || {}, d.envs || {});
  (d.removedEnvs || []).forEach(n => { delete envs[n]; });
  return { collections: cols, envs, env: d.env };
}
