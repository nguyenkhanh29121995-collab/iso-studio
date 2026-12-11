import re
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
checks={}

# Milestone artifacts / backend services
checks['P0 correctness docs']=(ROOT.parents[1]/'docs/prompts/api/P0_CORRECTNESS_HARDENING.md').exists()
checks['P1 concurrency service']=(ROOT/'app/services/request_executor.py').exists()
checks['P2 HTTP pool']=(ROOT/'app/services/http_pool.py').exists()
checks['P3 frontend lifecycle']=(ROOT/'frontend/src/runtime/lifecycle.js').exists()
checks['P4 discovery 2']=(ROOT.parents[1]/'docs/prompts/api/P4_DISCOVERY_2_IMPLEMENTATION.md').exists()
checks['P5 AI executor']=(ROOT/'app/services/ai_executor.py').exists()
checks['P6 observability']=(ROOT/'app/services/observability_runtime.py').exists() and (ROOT/'app/services/retention.py').exists()
checks['P7 performance baseline']=(ROOT/'app/services/performance_baseline.py').exists() and (ROOT/'tools/perf_baseline.py').exists()

legacy=(__import__('sys').path.insert(0, str(ROOT/'tests')) or __import__('_source').server_source(ROOT))
checks['P6 observability endpoint']='/api/observability' in legacy
checks['P7 performance endpoint']='/api/performance/baseline' in legacy
checks['Retention endpoint']='/api/maintenance/retention/run' in legacy
checks['Request executor wiring']='REQUEST_EXECUTOR' in legacy or 'RequestExecutor' in legacy

src=(ROOT/'frontend/src/workspace/RequestWorkspace.tsx').read_text(encoding='utf-8')
runtime=(ROOT/'frontend/src/runtime/workspaceRuntime.js').read_text(encoding='utf-8')
helper=(__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').shipped_script(ROOT, 'request-pro-next.js'))
sandbox=(__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').shipped_script(ROOT, 'script-sandbox.js'))
index=(ROOT/'frontend-dist/index.html').read_text(encoding='utf-8')
bundle_path=(ROOT/'frontend-dist/assets'/__import__('re').search(r'/assets/(index-[^"]+\.js)',(ROOT/'frontend-dist/index.html').read_text(encoding='utf-8')).group(1))
bundle=__import__('sys').path.insert(0, str(ROOT/'tests')) or __import__('_bundle').all_bundles_text(ROOT)   # (runtime is its own chunk in a Vite build)

checks['React Timing tab']='data-st={"timing"}' in src and '{"Timing"}' in src
checks['React AI Debug button']='id={"aewAiDebug"}' in src and 'AI Debug' in src
checks['React AI Tests button']='id={"aewAiTests"}' in src and 'AI Tests' in src
checks['Runtime Timing renderer']="if(t.st==='timing')" in runtime and 'TTFB' in runtime and 'Download' in runtime
checks['AI Debug helper']='async function aiDebug()' in helper and '/api/ai/chat' in helper
checks['AI Test helper']='async function aiTests()' in helper
checks['Production bundle Timing']='children:"Timing"' in bundle and bool(re.search(r'\w+\.st===?["\']timing["\']', bundle))
checks['Production bundle AI Debug']='id:"aewAiDebug"' in bundle and 'AI Debug' in bundle
checks['Production bundle AI Tests']='id:"aewAiTests"' in bundle and 'AI Tests' in bundle
checks['Workspace settings native']='id={"openWorkspaceSettings"}' in (ROOT/'frontend/src/workspace/LeftSidebar.tsx').read_text(encoding='utf-8') and 'openWorkspaceSettingsModal' in runtime
checks['No duplicate commercial injector']='commercial-1.0.js' not in index
checks['Sandbox cache bust']=bool(re.search(r'script-sandbox\.js\?v=\S+"', index))
checks['Pro helper cache bust']=bool(re.search(r'request-pro-next\.js\?v=\S+"', index))
checks['Sandbox not matcher']="Object.defineProperty(api,'not'" in sandbox
checks['Sandbox null matcher']="Object.defineProperty(api,'null'" in sandbox
checks['Sandbox throw matcher']="api.throw=api.throws=(expected)" in sandbox
checks['Editor focus stable']='.editor:focus-within' in (ROOT/'frontend/src/styles/workspace.css').read_text(encoding='utf-8')
checks['Editor scroll sync']='aewEditorSyncScroll' in helper
settings=(__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').shipped_script(ROOT, 'workspace-settings-enhancement.js'))
checks['Production workspace settings enhancement']='Storage Engine' in settings and 'Workspace Data Safety' in settings and 'P0–P7 runtime active' in settings
checks['Response controls recovery']='ensureResponseTabs' in helper and "if(!$q('#aewAiDebug',wrap))" in helper

failed=[]
for name,ok in checks.items():
    print(('PASS' if ok else 'FAIL'), name)
    if not ok: failed.append(name)
if failed:
    raise SystemExit('Failed: '+', '.join(failed))
print(f'P0-P7 consolidated contract: {len(checks)}/{len(checks)} PASS')
