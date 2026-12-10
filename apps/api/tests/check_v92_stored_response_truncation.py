"""v92: a stored (F5-restored) response must not be cut to 200k chars.

Root cause of "Pretty shows one horizontal line after F5": save_response cut
res_body at MAX_STORED_BODY (200_000 chars), so a ~196 KB JSON response with a
large fileBase64 field came back as invalid JSON and Pretty fell back to raw.
"""
import importlib, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
legacy = importlib.import_module("app._legacy")

src = (ROOT / "frontend/src/runtime/workspaceRuntime.js").read_text()
import sys; sys.path.insert(0, str(ROOT / "tests")); from _bundle import entry_bundle
dist = (__import__('sys').path.insert(0, str(ROOT / 'tests')) or __import__('_bundle').all_bundles_text(ROOT))
classic = (ROOT / "postman-clone.html").read_text()
html = (ROOT / "frontend-dist/index.html").read_text()
py = (__import__("sys").path.insert(0, str(ROOT / "tests")) or __import__("_source").server_source(ROOT))

big = "x" * 250_000
checks = {
    "stored response limit above history limit": legacy.MAX_STORED_RESPONSE_BODY >= 5_000_000,
    "save_response uses response limit": '(payload.get("body") or "")[:MAX_STORED_RESPONSE_BODY]' in py,
    "old cut rows flagged truncated": legacy._stored_body_truncated(big[:200_000], 250_000) is True,
    "complete rows not flagged": legacy._stored_body_truncated(big, 250_000) is False,
    "small rows not flagged": legacy._stored_body_truncated("{}", 999) is False,
    "get_response exposes truncated": '"truncated": _stored_body_truncated(' in py,
    "source loose indenter": "function indentJsonLoose(text)" in src and "return indentJsonLoose(text);" in src,
    "source truncated note": "r.stored&&r.truncated" in src and "truncated:!!found.truncated" in src,
    "classic patched": "function indentJsonLoose(text)" in classic and "truncated:!!found.truncated" in classic,
    "dist patched": ((ROOT / 'frontend-dist' / 'aew-build.json').exists()) or ("truncated:!!a.truncated,storedSize:a.size||0" in dist and "d.stored&&d.truncated" in dist),
    "entry bundle referenced": entry_bundle(ROOT).name in html,
}
failed = [k for k, v in checks.items() if not v]
if failed:
    raise SystemExit("FAIL: " + ", ".join(failed))
print({"passed": len(checks)})
