from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
helper = (ROOT/'frontend/public/request-pro-next.js').read_text(encoding='utf-8')
dist_helper = (__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').shipped_script(ROOT, 'request-pro-next.js'))
lifecycle = (ROOT/'frontend/src/runtime/lifecycle.js').read_text(encoding='utf-8')
workspace = (ROOT/'frontend/src/workspace/RequestWorkspace.tsx').read_text(encoding='utf-8')
bundle = (ROOT/'frontend-dist/assets'/__import__('re').search(r'/assets/(index-[^"]+\.js)',(ROOT/'frontend-dist/index.html').read_text(encoding='utf-8')).group(1)).read_text(encoding='utf-8')

checks = []
def ok(name, cond):
    if not cond:
        raise AssertionError(name)
    checks.append(name)

ok('request enhancement has duplicate-load guard', 'if(window.__AEW_REQUEST_NEXT_LOADED__)return;' in helper)
ok('no whole-document mutation observer', 'observe(document.documentElement' not in helper and 'observe(document.documentElement' not in dist_helper)
ok('no polling interval for request enhancement', 'setInterval(observer' not in helper and 'setInterval(observer' not in dist_helper)
ok('request panel observer is scoped', "observe(reqPanel,{subtree:true,childList:true})" in helper)
ok('response observers are scoped', 'observe(resPanel' in helper and 'observe(resStat' in helper)
ok('static pro actions bind directly', "bindStaticAction('#aewAiDebug'" in helper and "bindStaticAction('#aewAiTests'" in helper)
ok('React owns pro action controls in source', 'data-aew-react-action={"aiDebug"}' in workspace and '__AEW_PRO_ACTIONS__?.aiDebug' in workspace)
ok('lifecycle does not blanket-off document/window', '$(document).off();' not in lifecycle and '$(window).off();' not in lifecycle)
ok('lifecycle removes only runtime-added jquery handlers', 'removeRuntimeJqueryHandlers(document,baselineDoc)' in lifecycle and 'baselineWin' in lifecycle)
ok('production bundle no longer blanket-off document/window', 'c(document).off(),c(window).off()' not in bundle)
ok('production enhancement exposes action API', 'window.__AEW_PRO_ACTIONS__' in dist_helper)
print(f'P3 frontend stability: {len(checks)}/{len(checks)} PASS')
for c in checks:
    print('PASS', c)
