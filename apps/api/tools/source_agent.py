#!/usr/bin/env python3
"""Local event-driven source agent for API Engineering Workspace."""

from __future__ import annotations

import argparse
import os
import queue
import signal
import sys
import threading
import time
from pathlib import Path

from workspace_cli import Client


SUPPORTED = {".java", ".kt", ".js", ".jsx", ".ts", ".tsx", ".php", ".py", ".properties", ".yml", ".yaml"}
IGNORED = {".git", ".gradle", ".idea", ".venv", "build", "dist", "node_modules", "target", "vendor", "venv", "__pycache__"}


def eligible(path: str) -> bool:
    value = Path(path)
    return value.suffix.lower() in SUPPORTED and not any(part in IGNORED for part in value.parts)


def main() -> int:
    parser = argparse.ArgumentParser(description="Watch backend source and smart-sync Discovery metadata")
    parser.add_argument("path", type=Path)
    parser.add_argument("--name", default="")
    parser.add_argument("--url", default=os.getenv("API_WORKSPACE_URL", "http://127.0.0.1:8000"))
    parser.add_argument("--username", default=os.getenv("API_WORKSPACE_USER", ""))
    parser.add_argument("--password", default=os.getenv("API_WORKSPACE_PASSWORD", ""))
    parser.add_argument("--debounce", type=float, default=.8)
    args = parser.parse_args()
    root = args.path.expanduser().resolve()
    if not root.is_dir():
        parser.error("project directory does not exist")
    client = Client(args.url, args.username, args.password)
    registration = client.call("/api/engineering/projects", {"rootPath": str(root), "name": args.name or root.name,
                               "collectionName": args.name or root.name, "watch": True})
    project_id = registration["project"]["id"]
    client.call("/api/engineering/projects/scan", {"projectId": project_id, "force": True})
    events: "queue.Queue[str]" = queue.Queue(); stopped = threading.Event()
    try:
        from watchdog.events import FileSystemEventHandler  # type: ignore
        from watchdog.observers import Observer  # type: ignore
        class Handler(FileSystemEventHandler):
            def on_any_event(self, event):
                path = getattr(event, "src_path", "")
                if not getattr(event, "is_directory", False) and eligible(path): events.put(path)
        observer = Observer(); observer.schedule(Handler(), str(root), recursive=True); observer.start()
        mode = "filesystem-events"
    except ImportError:
        observer = None; mode = "polling-fallback"
    print("Source Agent connected: %s (%s)" % (root, mode))
    signal.signal(signal.SIGINT, lambda *_: stopped.set())
    signal.signal(signal.SIGTERM, lambda *_: stopped.set())
    last_poll = 0.0
    try:
        while not stopped.is_set():
            try:
                changed = events.get(timeout=.5)
                while True:
                    try: events.get(timeout=args.debounce)
                    except queue.Empty: break
                result = client.call("/api/engineering/projects/scan", {"projectId": project_id})
                print("Synced %s: %d endpoints" % (Path(changed).name, len(result.get("endpoints") or [])))
            except queue.Empty:
                if observer is None and time.monotonic() - last_poll >= 10:
                    result = client.call("/api/engineering/projects/scan", {"projectId": project_id})
                    if result.get("changed"):
                        print("Synced changes: %d endpoints" % len(result.get("endpoints") or []))
                    last_poll = time.monotonic()
    finally:
        if observer is not None:
            observer.stop(); observer.join(timeout=5)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

