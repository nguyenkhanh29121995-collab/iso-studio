from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
classic = (ROOT / "postman-clone.html").read_text(encoding="utf-8")
helper = (ROOT / "frontend" / "public" / "request-pro-next.js").read_text(encoding="utf-8")
dist_helper = (__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_source').shipped_script(ROOT, 'request-pro-next.js'))

checks = {
    "classic timing tab": 'data-st="timing">Timing</button>' in classic,
    "classic AI Debug button": 'id="aewAiDebug"' in classic and '>AI Debug</button>' in classic,
    "classic AI Tests button": 'id="aewAiTests"' in classic and '>AI Tests</button>' in classic,
    "classic Diff button": 'id="aewDiffBtn"' in classic and '>Diff</button>' in classic,
    "classic timing renderer": "if(t.st==='timing')" in classic and 'TTFB' in classic and 'Redirect chain' in classic,
    "late mount observer source": "aewResponseControlsWatch" in helper and "new MutationObserver" in helper,
    "late mount observer dist": "aewResponseControlsWatch" in dist_helper and "new MutationObserver" in dist_helper,
}

failed = [name for name, ok in checks.items() if not ok]
for name, ok in checks.items():
    print(("PASS" if ok else "FAIL") + " - " + name)
if failed:
    raise SystemExit("Failed: " + ", ".join(failed))
print(f"Response controls recovery: {len(checks)}/{len(checks)} PASS")
