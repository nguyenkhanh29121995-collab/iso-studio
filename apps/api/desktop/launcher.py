#!/usr/bin/env python3
"""Native desktop shell with file picker and OS credential storage."""

from __future__ import annotations

import argparse
import json
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


class NativeBridge:
    def choose_project(self):
        import webview  # type: ignore
        result = webview.windows[0].create_file_dialog(webview.FOLDER_DIALOG)
        return result[0] if result else None

    def save_credential(self, service: str, account: str, value: str):
        import keyring  # type: ignore
        keyring.set_password("api-engineering-workspace:" + service, account, value)
        return {"ok": True}

    def get_credential(self, service: str, account: str):
        import keyring  # type: ignore
        return {"ok": True, "value": keyring.get_password("api-engineering-workspace:" + service, account)}

    def app_info(self):
        return {"version": "1.0.0", "root": str(ROOT), "native": True}


def wait_ready(url: str) -> None:
    for _ in range(100):
        try:
            urllib.request.urlopen(url + "/api/ping", timeout=.5).read()
            return
        except Exception:
            time.sleep(.1)
    raise RuntimeError("The local API server did not start.")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--open", dest="deep_link", default="", help="Deep link resource, e.g. api-workspace://workflow/123")
    args = parser.parse_args()
    try:
        import webview  # type: ignore
    except ImportError:
        print("Install desktop dependencies: python -m pip install -r requirements-desktop.txt", file=sys.stderr)
        return 2
    port = free_port(); base = "http://127.0.0.1:%d" % port
    process = subprocess.Popen([sys.executable, str(ROOT / "app.py"), str(port), "--sqlite"], cwd=str(ROOT))
    try:
        wait_ready(base)
        query = "?desktop=1"
        if args.deep_link:
            from urllib.parse import quote
            query += "&open=" + quote(args.deep_link)
        window = webview.create_window("API Engineering Workspace", base + "/" + query,
                                       js_api=NativeBridge(), width=1440, height=920, min_size=(960, 640))
        webview.start(debug=False, private_mode=False)
        return 0
    finally:
        process.terminate()
        try:
            process.wait(timeout=8)
        except subprocess.TimeoutExpired:
            process.kill()


if __name__ == "__main__":
    raise SystemExit(main())
