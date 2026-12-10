#!/usr/bin/env python3
"""Run the regression suite — in parallel, with flake detection and a clear report (V64).

    py tools/run_tests.py                 # everything, 4 at a time
    py tools/run_tests.py -j 2            # fewer workers (slower machine)
    py tools/run_tests.py response find   # only tests whose name contains one of the words
    py tools/run_tests.py --list

Every check_*.py starts its own server on a free port with its own temporary data, so they can run
side by side. A test that fails is run up to twice more on its own when the parallel run is over:
  PASS    passed            FLAKY  failed in parallel, passed alone (timing-sensitive — look at it)
  FAIL    failed twice      KNOWN  listed in tests/known_issues.txt (still run; not counted as a failure)
  SKIP    tests/requires_build.txt while frontend-dist is not a build (no aew-build.json)
The JavaScript unit tests (tests/js, node --test) run first. Writes test-report.md and test-report.xml
(JUnit) next to the project. Exit code 1 when anything is FAIL.
"""
from __future__ import annotations
import argparse, concurrent.futures as cf, html, os, re, shutil, subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TESTS = ROOT / "tests"


def listed(name):
    p = TESTS / name
    if not p.exists():
        return {}
    out = {}
    for line in p.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = [x.strip() for x in line.split("|")]
        out[parts[0]] = parts[1:] if len(parts) > 1 else []
    return out


def run_one(name, timeout):
    env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8", AEW_STALE_BANNER="0")  # V101: the stale-build banner is not part of UI tests
    started = time.time()
    try:
        proc = subprocess.run([sys.executable, str(TESTS / (name + ".py"))], cwd=ROOT, env=env, capture_output=True,
                              text=True, encoding="utf-8", errors="replace", timeout=timeout)
        out = (proc.stdout + proc.stderr).strip()
        ok = proc.returncode == 0
    except subprocess.TimeoutExpired as e:
        out = "timeout after %ds" % timeout + ("\n" + (e.stdout or "") if isinstance(e.stdout, str) else "")
        ok = False
    last = [l for l in out.splitlines() if l.strip()]
    summary = last[-1][:200] if last else ""
    if not ok:
        fails = [l for l in out.splitlines() if re.match(r"\s*(FAIL|AssertionError|Error|playwright\._impl)", l)]
        if fails:
            summary = fails[0].strip()[:200]
    return {"name": name, "ok": ok, "secs": time.time() - started, "summary": summary, "output": out[-4000:]}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("words", nargs="*")
    ap.add_argument("-j", "--jobs", type=int, default=4)
    ap.add_argument("--timeout", type=int, default=420)
    ap.add_argument("--no-retry", action="store_true")
    ap.add_argument("--retries", type=int, default=2, help="runs on its own for a test that failed in parallel")
    ap.add_argument("--no-js", action="store_true")
    ap.add_argument("--list", action="store_true")
    args = ap.parse_args()
    names = sorted(p.stem for p in TESTS.glob("check_*.py"))
    if args.words:
        names = [n for n in names if any(w.lower() in n.lower() for w in args.words)]
    if args.list:
        print("\n".join(names)); return
    known, needs_build = listed("known_issues.txt"), listed("requires_build.txt")
    built = (ROOT / "frontend-dist" / "aew-build.json").exists()
    results = {}
    if not args.no_js and not args.words:
        node = shutil.which("node"); js = sorted(str(p) for p in (TESTS / "js").glob("*.test.mjs"))
        if node and js:
            t0 = time.time(); proc = subprocess.run([node, "--test", *js], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
            m = re.search(r"# pass (\d+)[\s\S]*# fail (\d+)", proc.stdout)
            results["tests/js (node --test)"] = {"name": "tests/js (node --test)", "ok": proc.returncode == 0, "secs": time.time() - t0,
                                                 "summary": "%s passed, %s failed" % (m.group(1), m.group(2)) if m else proc.stdout[-200:], "output": proc.stdout[-4000:], "status": "PASS" if proc.returncode == 0 else "FAIL"}
            print("   %-44s %s" % ("tests/js (node --test)", results["tests/js (node --test)"]["status"]), flush=True)
    todo = []
    for n in names:
        if n in needs_build and not built:
            results[n] = {"name": n, "ok": True, "secs": 0, "summary": "frontend-dist is not a build (run tools/build_frontend.py)", "output": "", "status": "SKIP"}
        else:
            todo.append(n)
    started = time.time()
    with cf.ThreadPoolExecutor(max_workers=max(1, args.jobs)) as ex:
        for r in ex.map(lambda n: run_one(n, args.timeout), todo):
            r["status"] = "PASS" if r["ok"] else "FAIL?"
            results[r["name"]] = r
            print("   %-44s %-5s %4.0fs  %s" % (r["name"], r["status"], r["secs"], "" if r["ok"] else r["summary"][:90]), flush=True)
    retry = [n for n, r in results.items() if r.get("status") == "FAIL?"]
    if retry and not args.no_retry:
        print("\n== %d failed in parallel — running each again on its own" % len(retry), flush=True)
        for n in retry:
            # up to two more runs on its own: some UI tests are timing-sensitive even alone
            for attempt in range(args.retries):
                r = run_one(n, args.timeout)
                if r["ok"]:
                    break
            if r["ok"]:
                results[n].update(status="FLAKY", summary="passed when run alone (attempt %d) — timing-sensitive" % (attempt + 1))
            else:
                results[n].update(r); results[n]["status"] = "FAIL"
            print("   %-44s %s" % (n, results[n]["status"]), flush=True)
    for n, r in results.items():
        if r.get("status") == "FAIL?":
            r["status"] = "FAIL"
        if n in known:
            if r["status"] == "FAIL":
                r["status"] = "KNOWN"; r["summary"] = (known[n][0] if known[n] else r["summary"])
            elif r["status"] in ("PASS", "FLAKY"):
                r["summary"] = "listed in tests/known_issues.txt but passes now — remove it from the list"
    counts = {}
    for r in results.values():
        counts[r["status"]] = counts.get(r["status"], 0) + 1
    order = {"FAIL": 0, "KNOWN": 1, "FLAKY": 2, "SKIP": 3, "PASS": 4}
    rows = sorted(results.values(), key=lambda r: (order.get(r["status"], 9), r["name"]))
    total = time.time() - started
    md = ["# Test report — %s" % time.strftime("%Y-%m-%d %H:%M"), "",
          "frontend-dist: %s · %d tests · %.0f min" % ("build" if built else "not a build (hand-patched)", len(results), total / 60), "",
          " · ".join("**%s** %d" % (k, counts[k]) for k in sorted(counts, key=lambda k: order.get(k, 9))), "",
          "| status | test | time | note |", "|---|---|---|---|"]
    md += ["| %s | %s | %.0fs | %s |" % (r["status"], r["name"], r["secs"], r["summary"].replace("|", "/")) for r in rows]
    (ROOT / "test-report.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    xml = ['<?xml version="1.0" encoding="UTF-8"?>', '<testsuite name="aew" tests="%d" failures="%d" skipped="%d">' % (len(results), counts.get("FAIL", 0), counts.get("SKIP", 0) + counts.get("KNOWN", 0))]
    for r in rows:
        xml.append('  <testcase name="%s" time="%.1f">' % (html.escape(r["name"]), r["secs"]))
        if r["status"] == "FAIL":
            xml.append('    <failure message="%s">%s</failure>' % (html.escape(r["summary"]), html.escape(r["output"])))
        elif r["status"] in ("SKIP", "KNOWN"):
            xml.append('    <skipped message="%s"/>' % html.escape(r["status"] + ": " + r["summary"]))
        xml.append("  </testcase>")
    xml.append("</testsuite>")
    (ROOT / "test-report.xml").write_text("\n".join(xml) + "\n", encoding="utf-8")
    print("\n" + " · ".join("%s %d" % (k, counts[k]) for k in sorted(counts, key=lambda k: order.get(k, 9))) + "   (test-report.md)")
    sys.exit(1 if counts.get("FAIL") else 0)


if __name__ == "__main__":
    main()
