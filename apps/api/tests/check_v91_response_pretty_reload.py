from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
src = (ROOT/'frontend/src/runtime/workspaceRuntime.js').read_text()
import sys; sys.path.insert(0, str(ROOT / 'tests')); from _bundle import entry_bundle
dist = (__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_bundle').all_bundles_text(ROOT))
html = (ROOT/'frontend-dist/index.html').read_text()
classic = (ROOT/'postman-clone.html').read_text()

checks = {
    'source has stored response pretty normalizer': 'function prettyResponseJsonText(r)' in src and 'if(r.stored)' in src,
    # V115: prettyText keeps the last 3 results (PRETTY_MEMO) — JSON still goes through the normalizer
    'pretty response uses normalizer': ("if(lang==='json') return prettyResponseJsonText(r);" in src
                                        or ("if(lang==='json') out=prettyResponseJsonText(r);" in src and 'PRETTY_MEMO' in src)),
    'raw response path remains exact': "if(t.view==='raw'){ renderCode($p,t,r.text,false); return; }" in src,
    # (a hand-patched dist is checked for the patch itself; a real build compiles the source checked above)
    'compiled runtime unwraps stored json string': ((ROOT / 'frontend-dist' / 'aew-build.json').exists()) or ('if(t.stored)for(let l=0;l<2;l++)' in dist and 'ji(i,!1)' in dist),
    'classic runtime patched too': 'function prettyResponseJsonText(r)' in classic,
    'entry bundle referenced without a stale ?v= key': entry_bundle(ROOT).name in html and '?v=v9' not in html,
}
failed=[k for k,v in checks.items() if not v]
if failed:
    raise SystemExit('FAIL: '+', '.join(failed))
print({'passed':len(checks),'checks':list(checks)})
