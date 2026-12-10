#!/usr/bin/env python3
"""CI-friendly client for API Engineering Workspace.

Uses only the standard library so the same command works in Jenkins, Docker,
Windows, macOS and Linux. Credentials may be provided through environment
variables and are never printed.
"""

from __future__ import annotations

import argparse
import http.cookiejar
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, Optional


class Client:
    def __init__(self, base_url: str, username: str, password: str):
        self.base = base_url.rstrip("/")
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        if username:
            self.call("/api/login", {"username": username, "password": password})

    def call(self, path: str, body: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        request = urllib.request.Request(
            self.base + path,
            data=json.dumps(body).encode() if body is not None else None,
            headers={"Content-Type": "application/json", "Accept": "application/json"},
        )
        try:
            with self.opener.open(request, timeout=60) as response:
                result = json.loads(response.read().decode() or "{}")
        except urllib.error.HTTPError as exc:
            try:
                result = json.loads(exc.read().decode() or "{}")
            except ValueError:
                result = {"error": "HTTP %d" % exc.code}
            raise RuntimeError(result.get("error") or "HTTP %d" % exc.code) from exc
        if result.get("ok") is False:
            raise RuntimeError(result.get("error") or "Request failed")
        return result


def junit_report(path: Path, name: str, failures: int, detail: str) -> None:
    from xml.sax.saxutils import escape
    failure = '<failure message="Workspace check failed">%s</failure>' % escape(detail) if failures else ""
    path.write_text('<?xml version="1.0" encoding="UTF-8"?>\n<testsuite name="%s" tests="1" failures="%d"><testcase name="check">%s</testcase></testsuite>\n' %
                    (escape(name), failures, failure), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(prog="api-workspace", description="API Engineering Workspace CLI/CI runner")
    parser.add_argument("--url", default=os.getenv("API_WORKSPACE_URL", "http://127.0.0.1:8000"))
    parser.add_argument("--username", default=os.getenv("API_WORKSPACE_USER", ""))
    parser.add_argument("--password", default=os.getenv("API_WORKSPACE_PASSWORD", ""))
    parser.add_argument("--output", choices=("json", "pretty"), default="pretty")
    parser.add_argument("--junit", type=Path)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("health")
    lineage = sub.add_parser("lineage"); lineage.add_argument("variable", nargs="?", default="")
    discover = sub.add_parser("discover"); discover.add_argument("path"); discover.add_argument("--name", default="Discovered APIs")
    profiler = sub.add_parser("profile"); profiler.add_argument("samples", help="Comma-separated latency values in milliseconds")
    trace = sub.add_parser("trace"); trace.add_argument("--limit", type=int, default=20)
    run_collection = sub.add_parser("run"); run_collection.add_argument("collection"); run_collection.add_argument("--environment", default="")
    run_workflow = sub.add_parser("workflow"); run_workflow.add_argument("workflow_id")
    args = parser.parse_args()
    try:
        client = Client(args.url, args.username, args.password)
        if args.command == "health":
            result = client.call("/api/engineering/health")
            failed = int(result["summary"]["errors"] or 0)
        elif args.command == "lineage":
            result = client.call("/api/engineering/lineage?variable=" + urllib.parse.quote(args.variable))
            failed = len(result.get("unresolved") or [])
        elif args.command == "discover":
            registered = client.call("/api/engineering/projects", {"rootPath": str(Path(args.path).resolve()), "name": args.name,
                                                                     "collectionName": args.name, "watch": True})
            result = client.call("/api/engineering/projects/scan", {"projectId": registered["project"]["id"]})
            failed = 0 if result.get("endpoints") else 1
        elif args.command == "profile":
            samples = [float(item) for item in args.samples.replace(";", ",").split(",") if item.strip()]
            result = client.call("/api/engineering/profiler/analyze", {"samples": samples})
            failed = 0
        elif args.command == "run":
            workspace = client.call("/api/workspace").get("data") or {}
            collection = next((item for item in workspace.get("collections", []) if item.get("name") == args.collection or item.get("id") == args.collection), None)
            if not collection:
                raise RuntimeError("Collection was not found: %s" % args.collection)
            requests = []
            def collect(items):
                for item in items or []:
                    if item.get("folder"):
                        collect(item.get("items"))
                    elif item.get("req"):
                        requests.append({"name": item.get("name"), "requestId": item.get("id"), **item["req"]})
            collect(collection.get("items"))
            started = client.call("/api/run", {"name": collection.get("name"), "collectionId": collection.get("id"),
                                  "environmentName": args.environment, "requests": requests, "iterations": 1, "source": "cli"})
            for _ in range(1800):
                result = client.call("/api/run/" + started["runId"])
                if result.get("status") == "done":
                    break
                time.sleep(.2)
            failed = int(result.get("fail") or result.get("failed") or 0)
        elif args.command == "workflow":
            started = client.call("/api/flows/run", {"id": args.workflow_id})
            for _ in range(1800):
                result = client.call("/api/run/" + started["runId"])
                if result.get("status") == "done":
                    break
                time.sleep(.2)
            failed = int(result.get("fail") or result.get("failed") or 0)
        else:
            result = client.call("/api/engineering/traces")
            result["traces"] = (result.get("traces") or [])[:args.limit]
            failed = 0
        rendered = json.dumps(result, ensure_ascii=False, indent=2 if args.output == "pretty" else None)
        print(rendered)
        if args.junit:
            junit_report(args.junit, "api-workspace-%s" % args.command, failed, rendered)
        return 1 if failed else 0
    except Exception as exc:  # noqa: BLE001 - CLI error boundary
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False), file=sys.stderr)
        if args.junit:
            junit_report(args.junit, "api-workspace-%s" % args.command, 1, str(exc))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
