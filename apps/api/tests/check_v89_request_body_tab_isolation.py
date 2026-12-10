from pathlib import Path

root = Path(__file__).resolve().parents[1]
src = (root / 'frontend/src/runtime/workspaceRuntime.js').read_text(encoding='utf-8')
dist_index = (root / 'frontend-dist/index.html').read_text(encoding='utf-8')
# V95: the dist-only hotfix protected the hand-patched v70 bundle. A real build (aew-build.json present)
# compiles the source fix above into the bundle, so the hotfix and its script tag are no longer needed.
rebuilt = (root / 'frontend-dist/aew-build.json').is_file()
hotfix_path = root / 'frontend-dist/request-body-tab-isolation.js'
hotfix = hotfix_path.read_text(encoding='utf-8') if hotfix_path.is_file() else ''
import sys; sys.path.insert(0, str(root / 'tests')); from _bundle import entry_bundle
bundle_path = entry_bundle(root)
bundle = bundle_path.read_text(encoding='utf-8') if bundle_path.is_file() else ''

checks = {
    'source body editor owns tab': 'data-tab-id="${esc(t.id)}"' in src,
    'source owner lookup exists': 'function bodyEditorOwner(el)' in src,
    'source stale repaint guard': "area.getAttribute('data-tab-id')!==t.id" in src,
    'source flush before render': 'function renderAll(){\n  flushBodyEditorOwner();' in src,
    'source input uses owner': "const t=bodyEditorOwner(area);" in src,
    'source blur uses owner': "const t=bodyEditorOwner(this);" in src,
    'source paste uses owner': 'pasteIntoBodyEditor(text,this);' in src,
    'source dirty can target owner': 'function markTabDirty(tab,opts)' in src,
    'duplicate flushes active editor': 'function duplicateTab(id){\n  flushBodyEditorOwner();' in src,
}
if not rebuilt:
    checks.update({
        'dist loads isolation hotfix': '/request-body-tab-isolation.js?v=' in dist_index,
        'dist editor markup has owner': 'id="bodyEditor" data-tab-id="${b(t.id)}"' in bundle,
        'dist hotfix guards stale events': "owner===s.active" in hotfix and 'stopImmediatePropagation' in hotfix,
    })

failed = [name for name, ok in checks.items() if not ok]
for name, ok in checks.items():
    print(('PASS' if ok else 'FAIL'), '-', name)
if failed:
    raise SystemExit('Failed checks: ' + ', '.join(failed))
print(f'All {len(checks)} v89 request-body isolation checks passed.')
