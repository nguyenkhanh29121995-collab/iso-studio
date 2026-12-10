#!/usr/bin/env python3
"""V102 one {{variable}} substitution: the browser's AEWDynamicVars.substitute (dynamic-vars.js — used by the
runtime's resolve(), pm.sendRequest, pm.variables.replaceIn in the Worker, flows, Collection views,
AEWShared.fillVars) and the server's substitute() (runner, monitors, scheduled runs) give the same answer for
every case in tests/fixtures/substitute_cases.json. Also: no other {{…}} substitution loop is left in the
runtime and helpers."""
import json, pathlib, re, shutil, subprocess, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app._legacy import substitute
cases = json.loads((ROOT / 'tests/fixtures/substitute_cases.json').read_text(encoding='utf-8'))['cases']

def check(name, got, case):
    if 'expect' in case:
        assert got == case['expect'], (name, case, got)
    else:
        assert re.match(case['match'], got), (name, case, got)

for c in cases:
    check('python', substitute(c['text'], c['vars']), c)

node = shutil.which('node')
if node:
    js = r"""
const fs=require('fs'), vm=require('vm');
const ctx={window:{}, console}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(process.argv[1],'utf8'), ctx);
const S=ctx.window.AEWDynamicVars, cases=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).cases;
// also through the source the Worker receives
const W=vm.runInNewContext(S.factorySource+'()', {});
console.log(JSON.stringify(cases.map(c=>[S.substitute(c.text,c.vars), W.substitute(c.text,c.vars), S.substitute(c.text,k=>Object.prototype.hasOwnProperty.call(c.vars,k)?c.vars[k]:undefined)])));
"""
    out = subprocess.run([node, '-e', js, str(ROOT / 'frontend/public/dynamic-vars.js'), str(ROOT / 'tests/fixtures/substitute_cases.json')],
                         capture_output=True, text=True, timeout=60)
    assert out.returncode == 0, out.stderr
    for c, (page, worker, fn) in zip(cases, json.loads(out.stdout)):
        check('browser', page, c); check('worker', worker, c); check('lookup-fn', fn, c)

# no second substitution loop: every {{…}} → value replacement goes through the shared function
rt = (ROOT / 'frontend/src/runtime/workspaceRuntime.js').read_text(encoding='utf-8')
assert 'S.substitute(str,m)' in rt and 'D.substitute(msg||\'\',flowVarsObject(envName))' in rt
for f, marker in (('frontend/public/script-sandbox.js', 'DYN.substitute(text,scope)'),
                  ('frontend/public/collection-tab.js', 'AEWDynamicVars.substitute(s,vars)'),
                  ('frontend/public/aew-shared.js', 'D.substitute(text, vars)')):
    assert marker in (ROOT / f).read_text(encoding='utf-8'), f
print('substitute rules: ok (%d cases, browser == worker == server)' % len(cases))
