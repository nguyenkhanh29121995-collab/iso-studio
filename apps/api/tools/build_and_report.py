#!/usr/bin/env python3
"""One command for "build from source and send me the result" (V80).

    py tools\\build_and_report.py            (or double-click tools\\build_and_report.cmd)
    python3 tools/build_and_report.py      (macOS / Linux)

1. keeps a copy of the current frontend-dist as frontend-dist.bak (once; an existing backup is kept),
2. installs the test tools if they are missing (Playwright + its Chromium, Pillow). When this Python does not
   allow installing packages (Homebrew / system Python on macOS and Linux: "externally-managed-environment",
   PEP 668) they go into a private environment in the project folder, .venv-tests, which the tests then use —
   nothing is installed into the system Python,
3. runs tools/build_frontend.py (npm ci when needed, npm run build, dist checks, the whole test suite),
4. writes everything — console log, test-report.md / .xml, build-report.txt, versions — into
   build-result.zip in the project folder. Send that one file back.

If the build fails, the app still runs from frontend-dist.bak:  py tools\\build_and_report.py --restore
"""
from __future__ import annotations
import argparse, datetime, os, platform, shutil, subprocess, sys, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST, BAK = ROOT / "frontend-dist", ROOT / "frontend-dist.bak"
LOG = ROOT / "build-log.txt"


def log(fh, text):
    print(text, flush=True); fh.write(text + "\n"); fh.flush()


def run(fh, cmd, cwd=ROOT, timeout=None):
    log(fh, "\n$ " + " ".join(map(str, cmd)))
    try:
        p = subprocess.Popen(cmd, cwd=cwd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                             encoding="utf-8", errors="replace", env=dict(os.environ, PYTHONUTF8="1"))
    except FileNotFoundError as exc:
        log(fh, "   not found: %s" % exc); return 127
    for line in p.stdout:
        fh.write(line); print(line, end="", flush=True)
    rc = p.wait(timeout=timeout)
    log(fh, "   -> exit %d" % rc)
    return rc


def versions(fh):
    log(fh, "date: %s" % datetime.datetime.now().isoformat(timespec="seconds"))
    log(fh, "os: %s %s · python %s" % (platform.system(), platform.release(), sys.version.split()[0]))
    for tool in ("node", "npm.cmd" if os.name == "nt" else "npm", "git", "java"):
        exe = shutil.which(tool)
        try:
            out = subprocess.run([exe, "--version"], capture_output=True, text=True, timeout=20).stdout.strip().splitlines()[0] if exe else "not installed"
        except Exception as exc:                            # noqa: BLE001
            out = "error: %s" % exc
        log(fh, "%s: %s" % (tool, out))


VENV = ROOT / ".venv-tests"
REQUIREMENTS = ROOT / "tests" / "requirements.txt"


def venv_python():
    return VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def has_test_tools(python):
    """Playwright and Pillow importable by *python* (checked in a fresh process, so a pip install just done counts)."""
    try:
        return subprocess.run([str(python), "-c", "import playwright, PIL"], capture_output=True, timeout=60).returncode == 0
    except Exception:                                       # noqa: BLE001
        return False


def ensure_test_tools(fh):
    """V115: returns the Python that runs the build and the tests — this one, or .venv-tests when this one cannot
    take packages (PEP 668: Homebrew / Linux system Python refuse `pip install` with "externally-managed-environment")."""
    python = Path(sys.executable)
    if not has_test_tools(python):
        if venv_python().exists() and has_test_tools(venv_python()):
            python = venv_python()
            log(fh, "test tools: using %s" % VENV.name)
        else:
            run(fh, [sys.executable, "-m", "pip", "install", "-r", str(REQUIREMENTS)])
            if not has_test_tools(python):
                log(fh, "test tools: this Python does not take packages — creating a private environment, %s" % VENV.name)
                if not venv_python().exists():
                    run(fh, [sys.executable, "-m", "venv", str(VENV)])
                if venv_python().exists():
                    run(fh, [str(venv_python()), "-m", "pip", "install", "--upgrade", "pip"])
                    run(fh, [str(venv_python()), "-m", "pip", "install", "-r", str(REQUIREMENTS)])
                    if has_test_tools(venv_python()):
                        python = venv_python()
    if has_test_tools(python):
        run(fh, [str(python), "-m", "playwright", "install", "chromium"])
    else:
        log(fh, "test tools: could not be installed — the build still runs; the regression tests will be skipped")
    return python


TESTS_NOT_RUN = 3        # tools/build_frontend.py: the build is fine, the regression tests could not run


def pack(fh, rc):
    out = ROOT / "build-result.zip"
    log(fh, "\nresult: %s" % ("OK" if rc == 0 else
                               "BUILD OK — regression tests NOT run (test tools missing, see above)" if rc == TESTS_NOT_RUN else
                               "PROBLEMS (exit %d)" % rc))
    fh.flush()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for name in ("build-log.txt", "test-report.md", "test-report.xml", "build-report.txt"):
            if (ROOT / name).exists():
                z.write(ROOT / name, name)
        manifest = DIST / "aew-build.json"
        if manifest.exists():
            z.write(manifest, "aew-build.json")
    print("\n==> Send this file back: %s" % out)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--restore", action="store_true", help="put frontend-dist.bak back (undo the build)")
    ap.add_argument("--quick", action="store_true", help="smoke tests only (a few minutes)")
    args = ap.parse_args()
    if args.restore:
        if not BAK.exists():
            raise SystemExit("frontend-dist.bak does not exist — nothing to restore")
        if DIST.exists():
            shutil.rmtree(DIST)
        shutil.copytree(BAK, DIST)
        print("frontend-dist restored from frontend-dist.bak — restart py app.py"); return
    for old in ("test-report.md", "test-report.xml", "build-report.txt", "build-result.zip"):
        try: (ROOT / old).unlink()                  # never send a report from an earlier run
        except FileNotFoundError: pass
    with open(LOG, "w", encoding="utf-8") as fh:
        versions(fh)
        if DIST.exists() and not BAK.exists():
            shutil.copytree(DIST, BAK); log(fh, "backup: frontend-dist -> frontend-dist.bak")
        elif BAK.exists():
            log(fh, "backup: frontend-dist.bak already exists (kept as it is)")
        python = ensure_test_tools(fh)
        cmd = [str(python), str(ROOT / "tools" / "build_frontend.py")] + (["--quick"] if args.quick else [])
        rc = run(fh, cmd)
        pack(fh, rc)
    sys.exit(rc)


if __name__ == "__main__":
    main()
