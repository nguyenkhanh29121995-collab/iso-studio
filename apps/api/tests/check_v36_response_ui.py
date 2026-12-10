from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
helper=(__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').shipped_script(ROOT, 'request-pro-next.js'))
index=(ROOT/'frontend-dist/index.html').read_text(encoding='utf-8')
checks={
    'AI Debug renders markdown': "innerHTML=renderMarkdown(text)" in helper and 'markdownFallback' in helper,
    'AI Test syntax editor': 'aew-generated-highlight' in helper and 'highlightCodeFallback' in helper,
    'AI Test editable overlay': 'id="aewGeneratedTests"' in helper and 'caret-color:var(--accent)' in helper,
    'Timing structured sections': 'timing-section-title' in helper and 'timing-kv-row' in helper,
    'Timing no sticky side-head': '<div class="side-head"' not in helper[helper.find('function renderTimingFallback'):helper.find('function bindTiming')],
    'Timing semantic colors': 'timing-string' in helper and 'timing-number' in helper and 'timing-bool' in helper,
    'Timing forced refresh': 'setTimeout(renderTimingFallback,40)' in helper,
    'Cache bust present': bool(__import__('re').search(r'request-pro-next\.js\?v=\S+"', index)),
}
failed=[name for name,ok in checks.items() if not ok]
for name,ok in checks.items(): print(('PASS' if ok else 'FAIL')+' '+name)
if failed: raise SystemExit('Failed: '+', '.join(failed))
print(f'v36 response UI regression: {len(checks)}/{len(checks)} PASS')
