"""Build the Python API sidecar for Tauri.

Commercial macOS builds use PyInstaller --onedir so launch does not unpack a
large _MEI directory on every start. The Tauri external sidecar is a tiny
launcher script; the fixed runtime directory is bundled as a resource.

Windows/Linux remain development targets and keep the legacy one-file path in
this phase because the 1.0 commercial scope is macOS-only.
"""
from __future__ import annotations

import argparse
import os
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _mac_launcher(target: str, output: Path, runtime_name: str) -> Path:
    destination = output / f"api-workspace-engine-{target}"
    script = f'''#!/bin/sh
set -eu
HERE="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
for ENGINE in \\
  "$HERE/../Resources/resources/python-sidecar/{runtime_name}" \\
  "$HERE/../Resources/python-sidecar/{runtime_name}" \\
  "$HERE/../resources/python-sidecar/{runtime_name}"; do
  if [ -x "$ENGINE" ]; then exec "$ENGINE" "$@"; fi
done
echo "Bundled Python sidecar runtime was not found." >&2
exit 127
'''
    destination.write_text(script, encoding="utf-8")
    destination.chmod(0o755)
    return destination


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--target", required=True, help="Rust target triple used by tauri build")
    parser.add_argument("--clean", action="store_true")
    args = parser.parse_args()
    try:
        import PyInstaller.__main__  # type: ignore
    except ImportError:
        print("Install desktop dependencies: python -m pip install -r requirements-desktop.txt", file=sys.stderr)
        return 2

    output = ROOT / "src-tauri" / "binaries"
    output.mkdir(parents=True, exist_ok=True)
    is_macos = "apple-darwin" in args.target
    suffix = ".exe" if "windows" in args.target else ""
    destination = output / (f"api-workspace-engine-{args.target}{suffix}")
    runtime_target = ROOT / "src-tauri" / "resources" / "python-sidecar"
    if args.clean:
        destination.unlink(missing_ok=True)
        shutil.rmtree(runtime_target, ignore_errors=True)

    separator = ";" if os.name == "nt" else ":"
    with tempfile.TemporaryDirectory(prefix="api-workspace-sidecar-") as temporary:
        work = Path(temporary)
        mode = "--onedir" if is_macos else "--onefile"
        command = [
            str(ROOT / "app.py"), "--name", "api-workspace-engine", mode, "--noconfirm",
            "--distpath", str(work / "dist"), "--workpath", str(work / "build"),
            "--specpath", str(work / "spec"),
            # Browser/dev mode still serves these files. Tauri itself loads React
            # directly from frontendDist and does not use Python as an asset server.
            "--add-data", f"{ROOT / 'frontend-dist'}{separator}frontend-dist",
            "--add-data", f"{ROOT / 'postman-clone.html'}{separator}.",
            "--collect-submodules", "app.engineering",
            "--collect-submodules", "keyring.backends",
        ]
        PyInstaller.__main__.run(command)
        if is_macos:
            built_dir = work / "dist" / "api-workspace-engine"
            built = built_dir / "api-workspace-engine"
            if not built.exists():
                print("PyInstaller --onedir did not create the expected runtime.", file=sys.stderr)
                return 1
            shutil.copytree(built_dir, runtime_target, dirs_exist_ok=True)
            _mac_launcher(args.target, output, "api-workspace-engine")
        else:
            built = work / "dist" / ("api-workspace-engine" + suffix)
            if not built.exists():
                print("PyInstaller did not create the expected executable.", file=sys.stderr)
                return 1
            shutil.copy2(built, destination)
            destination.chmod(destination.stat().st_mode | 0o111)

    print(destination)
    if is_macos:
        print(f"runtime: {runtime_target}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
