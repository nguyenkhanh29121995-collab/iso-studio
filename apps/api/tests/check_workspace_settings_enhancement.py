from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
index=(ROOT/'frontend-dist/index.html').read_text(encoding='utf-8')
helper=(__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').shipped_script(ROOT, 'workspace-settings-enhancement.js'))
legacy=(__import__('sys').path.insert(0, str(ROOT/'tests')) or __import__('_source').server_source(ROOT))
runtime=(ROOT/'frontend/src/runtime/workspaceRuntime.js').read_text(encoding='utf-8')
commercial=(__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').shipped_script(ROOT, 'commercial-1.0.js'))
checks={
 'enhancement loaded':'/workspace-settings-enhancement.js?v=' in index,
 'duplicate commercial injector not loaded':'commercial-1.0.js' not in index,
 'static server serves enhancement':'/workspace-settings-enhancement.js' in legacy or 'def is_frontend_root_asset' in legacy,  # V95: generic build-output serving
 'preserves native workspace panel':"original.dataset.aewWsPanel='workspace'" in helper,
 'adds storage':'Storage Engine' in helper and '/api/storage/config' in helper,
 'adds data safety':'Workspace Data Safety' in helper and '/api/backups' in helper,
 'adds license':'Personal license key' in helper and '/api/license/status' in helper,
 'adds diagnostics':'P0–P7 runtime active' in helper and '/api/observability?hours=24' in helper and '/api/performance/baseline' in helper,
 'future builds skip compatibility enhancement':'__AEW_NATIVE_WORKSPACE_SETTINGS_V2__=true' in runtime,
 'commercialProductSettings remains legacy-only':'commercialProductSettings' in commercial,
}
failed=[]
for n,ok in checks.items():
 print(('PASS' if ok else 'FAIL'),n)
 if not ok: failed.append(n)
if failed: raise SystemExit('Failed: '+', '.join(failed))
print(f'Workspace settings enhancement: {len(checks)}/{len(checks)} PASS')
