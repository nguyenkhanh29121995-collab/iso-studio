// Engineering 2 — flow debugger gate, extracted from workspaceRuntime.js and run with light stubs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../../frontend/src/runtime/workspaceRuntime.js', import.meta.url), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('marker ' + a); return src.slice(i, j); };
const declStart = src.indexOf("const FLOW_BP_KEY=");
const decl = src.slice(declStart, src.indexOf('let FLOW_HOVER_NODE=null;', declStart));
const fns = cut('function flowBpMap(', "$(document).on('click','#flowDebugBtn'");

function load() {
  const store = {};
  const jq = () => ({ remove() {}, addClass() {}, removeClass() {}, append() {}, scrollTop() { return 0; }, find() { return jq(); }, val() { return ''; } });
  const ctx = {
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    $: jq, toast() {}, esc: x => String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'), renderSpecialTab() {}, T: () => null, queueWorkspaceSave() {},
    flowNodeEl: () => null, newRequest: r => r, buildRequest: (r, env) => ({ method: r.method, url: r.url.replace('{{id}}', (ctx.state.envs[env] || []).find(v => v.k === 'id')?.v), headers: {}, data: '' }),
    state: { envs: { dev: [{ on: true, k: 'id', v: '1' }] } }, FLOW_RUN_TOKEN: 1, FLOW_PAUSED_AT: null,
    document: { getElementById: () => null, body: { classList: { add() {}, remove() {}, toggle() {} } } }, window: { innerWidth: 1200, innerHeight: 800 },
  };
  const body = `let FLOW_RUN_TOKEN=ctx.FLOW_RUN_TOKEN, FLOW_PAUSED_AT=null;
    const {localStorage,$,toast,esc,renderSpecialTab,T,queueWorkspaceSave,flowNodeEl,newRequest,buildRequest,state,document,window}=ctx;
    ${decl}${fns}
    return {FLOW_DEBUG,flowDebugGate,flowDebugAfter,flowDebugControl,flowToggleBp,flowSetBp,flowHasBp,flowDebugSnapshot,flowJsonHtml,setToken:v=>{FLOW_RUN_TOKEN=v;}};`;
  return new Function('ctx', body)(ctx);
}
const item = { name: 'Get order', req: { method: 'GET', url: 'https://api/o/{{id}}' } };
const gate = (d, nodeId, token = 1) => d.flowDebugGate({ flowId: 'f1', flowName: 'F', nodeId, item, requestEnv: 'dev', lastRes: null, token });
const tick = () => new Promise(r => setTimeout(r, 5));

test('no breakpoint, run mode: never pauses', async () => {
  const d = load();
  assert.equal(await gate(d, 'n1'), 'continue');
  assert.equal(d.FLOW_DEBUG.paused, null);
});

test('breakpoint pauses with the resolved request; Continue releases', async () => {
  const d = load(); d.flowToggleBp('f1', 'n2');
  const p = gate(d, 'n2'); await tick();
  const snap = d.flowDebugSnapshot().paused;
  assert.equal(snap.nodeId, 'n2'); assert.equal(snap.url, 'https://api/o/1');
  assert.deepEqual(snap.variables, [{ k: 'id', v: '1', on: true }]);
  d.flowDebugControl('continue'); assert.equal(await p, 'continue');
  assert.equal(d.FLOW_DEBUG.mode, 'run');
});

test('Step keeps stopping at the next request; Continue leaves step mode', async () => {
  const d = load(); d.flowToggleBp('f1', 'a');
  let p = gate(d, 'a'); await tick(); d.flowDebugControl('step'); await p;
  p = gate(d, 'b'); await tick();
  assert.equal(d.flowDebugSnapshot().paused.nodeId, 'b', 'step mode stops at a node without breakpoint');
  d.flowDebugControl('continue'); await p;
  assert.equal(await gate(d, 'c'), 'continue');
});

test('parallel branches queue behind one pause; Stop releases all as stop', async () => {
  const d = load(); d.flowToggleBp('f1', 'x'); d.flowToggleBp('f1', 'y');
  const px = gate(d, 'x'); const py = gate(d, 'y'); await tick();
  assert.equal(d.flowDebugSnapshot().paused.nodeId, 'x');
  d.flowDebugControl('stop'); d.setToken(2);   // runtime bumps the run token on stop
  assert.equal(await px, 'stop'); assert.equal(await py, 'stop');
});

test('breakpoints persist per flow and toggle off', () => {
  const d = load(); d.flowToggleBp('f1', 'n'); assert.ok(d.flowHasBp('f1', 'n')); assert.ok(!d.flowHasBp('f2', 'n'));
  d.flowToggleBp('f1', 'n'); assert.ok(!d.flowHasBp('f1', 'n'));
});

test('conditional breakpoint stops only when the expression is true', async () => {
  const d = load(); d.flowSetBp('f1', 'n', { cond: 'status >= 400' });
  const call = (status) => d.flowDebugGate({ flowId: 'f1', flowName: 'F', nodeId: 'n', item, requestEnv: 'dev', lastRes: { status, body: '{}' }, token: 1 });
  assert.equal(await call(200), 'continue');
  const p = call(500); await tick();
  assert.match(d.flowDebugSnapshot().paused.reason, /Condition met/);
  d.flowDebugControl('continue'); assert.equal(await p, 'continue');
});

test('logpoint logs with {{vars}} and ${expr} and never stops', async () => {
  const d = load(); d.flowSetBp('f1', 'n', { log: 'id={{id}} st=${status} name=${json.name}' });
  const r = await d.flowDebugGate({ flowId: 'f1', flowName: 'F', nodeId: 'n', item, requestEnv: 'dev', lastRes: { status: 201, body: '{"name":"x"}' }, token: 1 });
  assert.equal(r, 'continue');
  assert.equal(d.FLOW_DEBUG.logs.at(-1).msg, 'id=1 st=201 name=x');
});

test('break on error pauses AFTER a failing response; mock needs mock data', async () => {
  const d = load(); d.FLOW_DEBUG.breakOnError = true;
  const ctx = { flowId: 'f1', flowName: 'F', nodeId: 'n', item, requestEnv: 'dev', lastRes: null, token: 1 };
  assert.equal(await d.flowDebugAfter(Object.assign({}, ctx), { status: 200, body: '' }, false), 'continue');
  const p = d.flowDebugAfter(ctx, { status: 500, body: '{"e":1}' }, true); await tick();
  const snap = d.flowDebugSnapshot().paused;
  assert.equal(snap.phase, 'after'); assert.equal(snap.response.status, 500); assert.match(snap.reason, /Break on error/);
  assert.equal(d.flowDebugControl('mock'), false, 'no mock data → refused');
  d.flowDebugControl('continue'); assert.equal(await p, 'continue');
});

test('JSON in the panel is pretty-printed with key / string / number / literal classes', () => {
  const d = load();
  const html = d.flowJsonHtml('{"id":42,"name":"a","ok":true,"x":null}');
  assert.match(html, /<span class="j-k">&quot;id&quot;<\/span>: <span class="j-n">42<\/span>/);
  assert.match(html, /<span class="j-s">&quot;a&quot;<\/span>/); assert.match(html, /<span class="j-b">true<\/span>/); assert.match(html, /<span class="j-null">null<\/span>/);
  assert.match(html, /\n  /, 'indented');
});
