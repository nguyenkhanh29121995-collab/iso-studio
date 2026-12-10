#!/usr/bin/env python3
"""Build frontend-dist from source and verify it — the one supported way to produce frontend-dist.

    py tools/build_frontend.py              # npm ci (when needed) + build + checks + regression tests
    py tools/build_frontend.py --quick      # build + checks + a short smoke set of tests
    py tools/build_frontend.py --no-tests   # build + checks only
    py tools/build_frontend.py --no-tsc     # skip the TypeScript type-check (vite build only)

What it checks after the build:
  • index.html loads exactly one module entry (/assets/index-<hash>.js) and it exists;
  • every lazy chunk imports that same entry file (never a second copy of the runtime);
  • every helper script referenced by index.html exists and carries the content hash written by
    the V95 build plugin (aew-build.json), no hand-written ?v= keys;
  • no leftovers of hand-patched builds (index-v70.js, *-v7x.js).
Then it runs the regression tests against the fresh build and writes build-report.txt.
Keep the previous frontend-dist (or the last release zip) until the report is all PASS.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "frontend"
DIST = ROOT / "frontend-dist"

SMOKE = ["check_p0_p7_consolidated", "check_p3_frontend_stability", "check_app_fixes", "check_collection_tab",
         "check_v89_request_body_tab_isolation", "check_v35_response_runtime"]
FULL = SMOKE + [
    "check_p0_correctness", "check_p5_hardening", "check_p6_observability", "check_v41_sqlite_failed_write",
    "check_v37_build_integrity", "check_v95_build_pipeline", "check_v91_response_pretty_reload",
    "check_v92_stored_response_truncation", "check_v95_script_sandbox", "check_v95_theme_contrast",
    "check_help_center", "check_toast_burst", "check_dblclick_select", "check_ct_tabs_scroll",
    "check_collection_export", "check_collection_oauth2", "check_license_offline",
    "check_runner_advanced", "check_runner_console", "check_history_pro_api", "check_history_pro_ui",
    "check_response_history", "check_response_compare", "check_resolved_url",
    "check_body_paste", "check_body_enter_color", "check_jsonc_body", "check_json_lint", "check_code_comments",
    "check_curl_snippet", "check_snippet_live", "check_docs_export_html", "check_tab_buttons_hover",
    "check_discovery", "check_discovery_jar", "check_discovery_ui", "check_discovery_baseurl",
    "check_discovery_spring_constants", "check_p4_discovery_semantics", "check_eng_form_parity",
    "check_eng_status_colors", "check_eng_list_paging", "check_eng_trace_paging", "check_theme_lazy", "check_response_find", "check_tree_long_values", "check_response_big_views", "check_markup_colors", "check_xml_comments", "check_filter_and_xml_lint", "check_discovery_per_project", "check_discovery_results", "check_discovery_upload", "check_discovery_spring_advanced", "check_discovery_spring_params", "check_eng_actions", "check_contracts_view", "check_debugger_view", "check_run_results_no_duplicates", "check_find_bar_layering", "check_keyboard_send_tabs", "check_discovery_long_scroll", "check_sidebar_alignment", "check_flow_request_editor", "check_find_bar_follows_panel", "check_dynamic_vars", "check_body_var_suggest", "check_prerequest_replacein", "check_save_location", "check_variables_initial_value_migration", "check_sidebar_tabs_v107", "check_view_as_isolation", "check_tree_guides", "check_sidebar_vars_v105", "check_soap_v104", "check_narrow_layout", "check_variables_v103", "check_script_apis_v103", "check_data_retention", "check_themed_dialogs", "check_theme_geometry", "check_dom_hub", "check_var_suggest_everywhere", "check_substitute_rules", "check_pm_parity", "check_collection_vars_scripts", "check_stale_build_warning", "check_git_folder_picker", "check_project_watch", "check_collection_auth_vault", "check_eng_api_smoke", "check_popup_keys",
    "check_v109_performance", "check_no_ui_stall", "check_v110_feature_flags", "check_v111_system_controls", "check_v112_workspace_sync", "check_v112_users", "check_v113_round", "check_v114_perf", "check_v115_responses", "check_v1151_first_run", "check_v1151_tab_dots", "check_v1152_sidebar_no_jump", "check_v1153_scrollbars", "check_v1154_iso_admin", "check_v1154_iso_loading",
]


def npm() -> str:
    exe = shutil.which("npm.cmd") or shutil.which("npm")
    if not exe:
        raise SystemExit("npm was not found — install Node.js 20+ (https://nodejs.org) and open a new terminal")
    return exe


def run(cmd, cwd, title):
    print("\n== %s\n   %s" % (title, " ".join(cmd)), flush=True)
    started = time.time()
    rc = subprocess.call(cmd, cwd=cwd)
    print("   -> exit %d in %.0fs" % (rc, time.time() - started), flush=True)
    return rc


def needs_install() -> bool:
    marker = FRONTEND / "node_modules" / ".package-lock.json"
    lock = FRONTEND / "package-lock.json"
    return not marker.exists() or (lock.exists() and lock.stat().st_mtime > marker.stat().st_mtime)


def verify_dist() -> list[str]:
    problems = []
    index = DIST / "index.html"
    if not index.exists():
        return ["frontend-dist/index.html is missing"]
    html = index.read_text(encoding="utf-8")
    entries = re.findall(r'<script[^>]+type="module"[^>]+src="/(assets/[^"]+\.js)"', html)
    if len(entries) != 1:
        problems.append("expected exactly one module entry script, found %r" % entries)
    else:
        entry = entries[0]
        if "?" in entry:
            problems.append("the entry bundle must be loaded without a query string (%s)" % entry)
        if not (DIST / entry).exists():
            problems.append("entry bundle %s does not exist" % entry)
        name = Path(entry).name
        for chunk in (DIST / "assets").glob("*.js"):
            text = chunk.read_text(encoding="utf-8", errors="replace")
            for imported in set(re.findall(r'"\./(index-[A-Za-z0-9_-]+\.js)"', text)):
                if imported != name and (DIST / "assets" / imported).exists() and chunk.name != imported:
                    # a chunk importing a DIFFERENT index-* file would start a second runtime
                    if "Workspace" in (DIST / "assets" / imported).read_text(encoding="utf-8", errors="replace")[:4000]:
                        problems.append("%s imports %s instead of %s" % (chunk.name, imported, name))
    manifest = DIST / "aew-build.json"
    hashes = {}
    if manifest.exists():
        try:
            data = json.loads(manifest.read_text(encoding="utf-8"))
            hashes = data.get("files") or data
        except ValueError:
            problems.append("aew-build.json is not valid JSON")
    else:
        problems.append("aew-build.json is missing (the V95 build plugin did not run)")
    for script, key in re.findall(r'src="/([A-Za-z0-9_.-]+\.js)(?:\?v=([^"]*))?"', html):
        if not (DIST / script).exists():
            problems.append("index.html references /%s but it is not in frontend-dist" % script)
        elif not key or not re.fullmatch(r"[0-9a-f]{10}", key):
            problems.append("/%s has no content-hash cache key (got %r)" % (script, key))
    leftovers = [p.name for p in (DIST / "assets").glob("*-v7[0-9].js")] + [p.name for p in DIST.glob("assets/index-v70.js")]
    if leftovers:
        problems.append("leftovers from hand-patched builds: %s" % ", ".join(sorted(set(leftovers))))
    return problems


PY = "py" if os.name == "nt" else "python3"     # V115: the command people type on this system
TESTS_NOT_RUN = 3                                # exit code: the build is fine, only the test tools are missing


def test_prerequisites() -> list[str]:
    """The regression tests drive a real browser: Playwright + its Chromium, and Pillow for the
    screenshot checks. Report what is missing instead of 40 confusing failures."""
    missing = []
    try:
        import playwright  # noqa: F401
    except ImportError:
        missing.append("Playwright for Python:   %s -m pip install playwright" % PY)
    try:
        import PIL  # noqa: F401
    except ImportError:
        missing.append("Pillow (screenshots):    %s -m pip install pillow" % PY)
    if not missing:
        probe = subprocess.run([sys.executable, "-c", "from playwright.sync_api import sync_playwright\n"
                                "with sync_playwright() as p: p.chromium.launch().close()"],
                               capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120)
        if probe.returncode != 0:
            missing.append("Chromium for Playwright: %s -m playwright install chromium" % PY)
    return missing


def run_tests(names) -> list[tuple[str, bool, str]]:
    results = []
    env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8", AEW_STALE_BANNER="0")  # V101: the stale-build banner is not part of UI tests
    for name in names:
        path = ROOT / "tests" / (name + ".py")
        if not path.exists():
            results.append((name, False, "missing test file"))
            continue
        started = time.time()
        try:
            proc = subprocess.run([sys.executable, str(path)], cwd=ROOT, env=env, capture_output=True, text=True,
                                  encoding="utf-8", errors="replace", timeout=600)
            out = (proc.stdout + proc.stderr).strip().splitlines()
            last = out[-1] if out else ""
            ok = proc.returncode == 0 and not re.search(r"\bFAIL|Traceback|AssertionError", "\n".join(out[-5:]))
        except subprocess.TimeoutExpired:
            ok, last = False, "timeout"
        results.append((name, ok, last[:160]))
        print("   %-40s %s  (%.0fs)  %s" % (name, "PASS" if ok else "FAIL", time.time() - started, "" if ok else last[:120]), flush=True)
    return results


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--skip-install", action="store_true")
    ap.add_argument("--no-tsc", action="store_true", help="vite build only (skip tsc -b)")
    ap.add_argument("--no-tests", action="store_true")
    ap.add_argument("--quick", action="store_true", help="smoke tests only")
    args = ap.parse_args()
    exe = npm()
    if not args.skip_install and needs_install():
        if run([exe, "ci"], FRONTEND, "Installing dependencies (npm ci)") != 0:
            raise SystemExit("npm ci failed — check the Node.js version (20+) and your network / npm registry")
    build_cmd = [exe, "exec", "--", "vite", "build"] if args.no_tsc else [exe, "run", "build"]
    if run(build_cmd, FRONTEND, "Building frontend-dist") != 0:
        raise SystemExit("build failed — TypeScript errors are listed above (try --no-tsc to see whether the bundle itself builds)")
    print("\n== Verifying frontend-dist")
    problems = verify_dist()
    for p in problems:
        print("   PROBLEM: " + p)
    if not problems:
        print("   ok: single entry, chunks share it, helper scripts hashed, no leftovers")
    results = []
    prereq_missing = []
    if not args.no_tests:
        print("\n== JavaScript unit tests (tests/js)")
        js_tests = sorted(str(p) for p in (ROOT / "tests" / "js").glob("*.test.mjs"))
        node = shutil.which("node")
        if node and js_tests:
            rc = subprocess.call([node, "--test", *js_tests], cwd=ROOT)
            results.append(("tests/js (node --test)", rc == 0, "" if rc == 0 else "see output above"))
        missing = test_prerequisites()
        if missing:
            print("\n== Regression tests skipped — install the test tools first:")
            for m in missing:
                print("   " + m)
            print("   (or: %s -m pip install -r tests/requirements.txt && %s -m playwright install chromium)" % (PY, PY))
            if os.name != "nt":
                print("   If pip says \"externally-managed-environment\" (Homebrew / system Python), run\n"
                      "   python3 tools/build_and_report.py — it puts the test tools in a private .venv-tests folder.")
            prereq_missing = missing
        elif args.quick:
            print("\n== Smoke tests against the new build")
            results += run_tests(SMOKE)
        else:
            # V64: the whole suite, in parallel, with flake detection (tools/run_tests.py → test-report.md)
            print("\n== Full regression suite (tools/run_tests.py, 4 at a time)")
            rc = subprocess.call([sys.executable, str(ROOT / "tools" / "run_tests.py"), "-j", "4", "--no-js"], cwd=ROOT)
            results.append(("full suite — see test-report.md", rc == 0, "" if rc == 0 else "FAIL entries in test-report.md"))
    report = ROOT / "build-report.txt"
    lines = ["frontend build report — %s" % time.strftime("%Y-%m-%d %H:%M:%S"), ""]
    lines += ["dist check: " + ("OK" if not problems else "PROBLEMS")] + ["  - " + p for p in problems]
    if prereq_missing:
        lines += ["", "regression tests: NOT RUN — test tools missing:"] + ["  - " + m for m in prereq_missing]
    if results:
        failed = [r for r in results if not r[1]]
        lines += ["", "tests: %d passed, %d failed" % (len(results) - len(failed), len(failed))]
        lines += ["  %-40s %s  %s" % (n, "PASS" if ok else "FAIL", "" if ok else msg) for n, ok, msg in results]
    report.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\nReport written to %s" % report)
    if problems or any(not ok for _, ok, _ in results):
        raise SystemExit(1)
    if prereq_missing:
        raise SystemExit(TESTS_NOT_RUN)     # V115: not a build failure — reported as "build OK, tests not run"


if __name__ == "__main__":
    main()
