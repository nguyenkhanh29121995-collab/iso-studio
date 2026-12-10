
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
runtime=(ROOT/'frontend/src/runtime/workspaceRuntime.js').read_text(encoding='utf-8')
css=(ROOT/'frontend/src/styles/workspace.css').read_text(encoding='utf-8')
next_js=(ROOT/'frontend/public/request-pro-next.js').read_text(encoding='utf-8')
dist_next=(__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').shipped_script(ROOT, 'request-pro-next.js'))
checks={
 'focus ring belongs to stable editor container': '.editor:focus-within{outline-color:var(--accent)' in css,
 'selection does not hide syntax mirror': '.editor.has-text-selection .hl{visibility:hidden' not in css,
 'selection does not switch textarea presentation': '.editor.has-text-selection textarea.raw' not in css,
 'native selection highlight stays single-layered': 'textarea.raw::selection' in css and 'color:transparent;-webkit-text-fill-color:transparent' in css,
 'runtime selection handler is presentation-neutral': "editor.classList.remove('has-text-selection')" in runtime,
 'runtime does not bind focus/select/mouseup presentation handlers': "['select','keyup','mouseup','focus','input'].forEach" not in runtime,
 'production compatibility asset has stable focus': '.editor:focus-within{outline-color:var(--accent)!important' in next_js,
 'production asset does not hide mirror on selection': '.editor.has-text-selection .hl{visibility:hidden' not in next_js and '.editor.has-text-selection .hl{visibility:hidden' not in dist_next,
 'pre-request and post-response share same editor implementation': 'id="preScript"' in runtime and 'id="testScript"' in runtime and 'class="raw json-editor"' in runtime,
}
failed=[k for k,v in checks.items() if not v]
for k,v in checks.items(): print(('PASS' if v else 'FAIL'),k)
if failed: raise SystemExit('Failed: '+', '.join(failed))
print(f'Script editor focus/selection: {len(checks)}/{len(checks)} PASS')
