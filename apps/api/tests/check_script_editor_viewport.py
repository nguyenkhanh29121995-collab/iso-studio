from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
source = (ROOT / 'frontend' / 'src' / 'runtime' / 'workspaceRuntime.js').read_text(encoding='utf-8')
css = (ROOT / 'frontend' / 'src' / 'styles' / 'workspace.css').read_text(encoding='utf-8')
prod = (__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').shipped_script(ROOT, 'request-pro-next.js'))
sandbox = (__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').shipped_script(ROOT, 'script-sandbox.js'))

checks = {
    'direct textarea scroll binding': "ta.addEventListener('scroll',()=>syncScroll(ta),{passive:true})" in source,
    'capture fallback for non-bubbling scroll': "document.addEventListener('scroll',e=>aewEditorSyncScroll(e.target),true)" in prod,
    'selection never swaps editor layers': '.editor.has-text-selection textarea.raw' not in css and '.editor.has-text-selection .hl' not in css,
    'focus ring is stable container state': '.editor:focus-within' in css,
    'scripts panel uses one inner scroller': ('#reqPanel:has(#preScript),#reqPanel:has(#testScript)' in prod or '#reqPanel.aew-rp-script' in prod) and 'overflow:hidden!important' in prod,   # V68: state class instead of :has()
    'postman not/null matcher': "Object.defineProperty(api,'null'" in sandbox and "Object.defineProperty(api,'not'" in sandbox,
    'postman throw matcher': 'api.throw=api.throws' in sandbox and "api.throw=api.throws=(expected)" in sandbox,
}
failed = [name for name, ok in checks.items() if not ok]
for name, ok in checks.items():
    print(('PASS' if ok else 'FAIL'), name)
if failed:
    raise SystemExit('Script editor viewport regression failed: ' + ', '.join(failed))
print(f'Script editor viewport: {len(checks)}/{len(checks)} PASS')
