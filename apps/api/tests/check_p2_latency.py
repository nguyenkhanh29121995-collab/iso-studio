#!/usr/bin/env python3
"""P2 latency/streaming regression checks."""
from __future__ import annotations

import http.server
import socketserver
import sys
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import _legacy
from app.services.persistence_executor import BoundedPersistenceExecutor, PersistenceExecutorBusy


class _Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_GET(self):
        if self.path == "/large":
            body = b"x" * (256 * 1024)
        else:
            body = b'{"ok":true}'
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        self.wfile.write(body)
        self.wfile.flush()

    def log_message(self, *_args):
        pass


class _Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        # Truncated-preview tests intentionally close a keep-alive socket with
        # unread bytes; the server-side reset is expected and not a test failure.
        pass


def _start_server():
    server = _Server(("127.0.0.1", 0), _Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server


def check_http_keep_alive_reuse():
    server = _start_server()
    _legacy.HTTP_CONNECTION_POOL.clear_current_thread()
    try:
        port = server.server_address[1]
        spec = {"method": "GET", "url": f"http://127.0.0.1:{port}/small",
                "headers": {}, "settings": {"timeoutSeconds": 3}}
        first = _legacy.perform(spec, log=False)
        second = _legacy.perform(spec, log=False)
        assert first.get("status") == 200, first
        assert second.get("status") == 200, second
        assert first.get("net", {}).get("connectionReused") is False, first.get("net")
        assert second.get("net", {}).get("connectionReused") is True, second.get("net")
        assert second.get("timeline", [{}])[0].get("connectMs") == 0.0, second.get("timeline")
    finally:
        _legacy.HTTP_CONNECTION_POOL.clear_current_thread()
        server.shutdown(); server.server_close()


def check_large_response_preview_guard():
    server = _start_server()
    _legacy.HTTP_CONNECTION_POOL.clear_current_thread()
    try:
        port = server.server_address[1]
        spec = {"method": "GET", "url": f"http://127.0.0.1:{port}/large",
                "headers": {}, "settings": {"timeoutSeconds": 3, "maxResponseBytes": 65536}}
        result = _legacy.perform(spec, log=False)
        assert result.get("status") == 200, result
        assert result.get("truncated") is True, result
        assert result.get("previewLimit") == 65536, result
        assert result.get("contentLength") == 256 * 1024, result
        assert result.get("size") <= 65536, result.get("size")
        assert result.get("net", {}).get("connectionReused") is False
    finally:
        _legacy.HTTP_CONNECTION_POOL.clear_current_thread()
        server.shutdown(); server.server_close()


def check_persistence_executor_bound():
    ex = BoundedPersistenceExecutor(workers=1, queue_capacity=1)
    gate = threading.Event()
    futures = []
    try:
        futures.append(ex.submit(lambda: gate.wait(2)))
        futures.append(ex.submit(lambda: gate.wait(2)))
        try:
            ex.submit(lambda: None)
        except PersistenceExecutorBusy:
            pass
        else:
            raise AssertionError("persistence executor accepted work above configured capacity")
    finally:
        gate.set()
        for future in futures:
            future.result(timeout=2)
        ex.shutdown(wait=True)


def check_interactive_persistence_off_critical_path():
    original_perform = _legacy.perform
    original_persist = _legacy._persist_request_side_effects
    done = threading.Event()

    def fake_perform(_spec, log=True):
        return {"status": 200, "statusText": "OK", "time": 10, "size": 2,
                "headers": {}, "body": "{}", "net": {}, "timeline": []}

    def slow_persist(_spec, _res, _uid):
        time.sleep(0.25)
        done.set()
        return 250.0

    _legacy.perform = fake_perform
    _legacy._persist_request_side_effects = slow_persist
    try:
        started = time.perf_counter()
        result = _legacy._perform_and_record({"method": "GET", "url": "http://example.test",
                                              "headers": {}, "userId": "u1"},
                                             defer_persistence=True)
        elapsed = time.perf_counter() - started
        assert elapsed < 0.15, f"persistence stayed on request critical path: {elapsed:.3f}s"
        assert result.get("performance", {}).get("persistence") == "queued", result
        assert done.wait(2), "queued persistence did not execute"
    finally:
        _legacy.perform = original_perform
        _legacy._persist_request_side_effects = original_persist


def main():
    checks = [
        check_http_keep_alive_reuse,
        check_large_response_preview_guard,
        check_persistence_executor_bound,
        check_interactive_persistence_off_critical_path,
    ]
    for check in checks:
        check()
        print("PASS", check.__name__)
    print(f"P2 latency: {len(checks)}/{len(checks)} PASS")


if __name__ == "__main__":
    main()
