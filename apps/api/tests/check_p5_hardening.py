#!/usr/bin/env python3
"""P5 AI/script/secret hardening regression checks."""
from __future__ import annotations

import json
import sys
import threading
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import _legacy
from app.services.ai_executor import BoundedAIExecutor, AICircuitOpen, AIExecutorBusy
import app.services.secrets as secrets_mod


class MemoryVault:
    data = {}
    def set(self, namespace, key, value):
        self.data[(namespace, key)] = value
    def get(self, namespace, key):
        return self.data.get((namespace, key), "")
    def delete(self, namespace, key):
        self.data.pop((namespace, key), None)


def check_request_secrets_leave_persistence():
    original = secrets_mod.SecretStorageService
    secrets_mod.SecretStorageService = MemoryVault
    MemoryVault.data.clear()
    try:
        spec = {
            "method": "POST", "url": "https://example.test",
            "auth": {"type": "oauth2", "token": "access-123", "clientSecret": "client-456",
                     "refreshToken": "refresh-789", "pass": "basic-pass", "val": "api-key", "code": "one-time-code"},
            "settings": {"proxyPassword": "proxy-pass", "clientKeyPassword": "mtls-pass"},
        }
        secured = _legacy._secure_request_spec(spec, "u1", "request:r1")
        encoded = json.dumps(secured)
        for secret in ("access-123", "client-456", "refresh-789", "basic-pass", "api-key", "one-time-code", "proxy-pass", "mtls-pass"):
            assert secret not in encoded, (secret, encoded)
        assert _legacy.REQUEST_SECRET_MARKER in encoded
        hydrated = _legacy._hydrate_request_spec(secured, "u1", "request:r1")
        assert hydrated["auth"]["clientSecret"] == "client-456"
        assert hydrated["auth"]["refreshToken"] == "refresh-789"
        assert hydrated["settings"]["proxyPassword"] == "proxy-pass"
    finally:
        secrets_mod.SecretStorageService = original


def check_workspace_and_recovery_secret_redaction():
    original = secrets_mod.SecretStorageService
    secrets_mod.SecretStorageService = MemoryVault
    MemoryVault.data.clear()
    try:
        data = {
            "collections": [{"id": "c1", "items": [{"id": "r1", "req": {
                "method": "GET", "url": "https://x", "auth": {"type": "bearer", "token": "tok-secret"}, "settings": {}
            }}]}],
            "ui": {"tabs": [{"id": "t1", "savedId": None, "req": {
                "method": "GET", "url": "https://draft", "auth": {"type": "basic", "pass": "draft-pass"}, "settings": {}
            }}]},
        }
        secured = _legacy._secure_workspace_payload(data, "u1")
        encoded = json.dumps(secured)
        assert "tok-secret" not in encoded and "draft-pass" not in encoded
        hydrated = _legacy._hydrate_workspace_payload(secured, "u1")
        assert hydrated["collections"][0]["items"][0]["req"]["auth"]["token"] == "tok-secret"
        assert hydrated["ui"]["tabs"][0]["req"]["auth"]["pass"] == "draft-pass"
    finally:
        secrets_mod.SecretStorageService = original


def check_ai_executor_is_bounded_and_separate():
    ex = BoundedAIExecutor(workers=1, queue_capacity=0)
    gate = threading.Event()
    try:
        f = ex.submit("provider-a", lambda: (gate.wait(2), None))
        try:
            ex.submit("provider-a", lambda: ("x", None))
        except AIExecutorBusy:
            pass
        else:
            raise AssertionError("AI executor accepted work beyond configured capacity")
        snap = ex.snapshot().as_dict()
        assert snap["active"] + snap["queued"] == 1, snap
    finally:
        gate.set()
        try: f.result(timeout=2)
        except Exception: pass
        ex.shutdown(wait=True)


def check_ai_retry_and_circuit_breaker():
    ex = BoundedAIExecutor(workers=1, queue_capacity=1)
    ex.max_retries = 1
    ex.failure_threshold = 2
    ex.cooldown_seconds = 60
    calls = {"n": 0}
    try:
        def flaky():
            calls["n"] += 1
            if calls["n"] == 1:
                return None, "503 Service unavailable"
            return "ok", None
        text, err = ex.execute("provider-b", flaky, timeout=2)
        assert text == "ok" and err is None and calls["n"] == 2
        ex.max_retries = 0
        assert ex.execute("provider-c", lambda: (None, "503 Service unavailable"), timeout=2)[1]
        assert ex.execute("provider-c", lambda: (None, "503 Service unavailable"), timeout=2)[1]
        try:
            ex.execute("provider-c", lambda: ("should-not-run", None), timeout=2)
        except AICircuitOpen:
            pass
        else:
            raise AssertionError("AI circuit did not open after repeated failures")
    finally:
        ex.shutdown(wait=True)


def check_script_worker_hardening_assets():
    root = Path(__file__).resolve().parents[1]
    src = (root / "frontend/public/script-sandbox.js").read_text(encoding="utf-8")
    dist = (__import__('sys').path.insert(0, str(root / 'tests')) or __import__('_source').shipped_script(root, 'script-sandbox.js'))
    for text in (src, dist):
        assert "new Worker" in text
        assert "w.terminate()" in text
        assert "pm.sendRequest" in text or "sendRequest" in text
        assert "XMLHttpRequest" in text and "WebSocket" in text and "importScripts" in text
        assert "Script exceeded" in text
    assert '"/script-sandbox.js"' in (__import__("sys").path.insert(0, str(root / "tests")) or __import__("_source").server_source(root))
    html = (root / "frontend-dist/index.html").read_text(encoding="utf-8")
    assert '/script-sandbox.js' in html


def check_saved_ai_keys_not_revealable():
    source = __import__("sys").path.insert(0, str(Path(_legacy.__file__).resolve().parents[1] / "tests")) or __import__("_source").server_source(Path(_legacy.__file__).resolve().parents[1])
    assert source.count("Saved secrets cannot be revealed. Replace the key instead.") >= 2
    assert 'return self._json({"ok": True, "apiKey": prov["apiKey"]})' not in source


def main():
    checks = [
        check_request_secrets_leave_persistence,
        check_workspace_and_recovery_secret_redaction,
        check_ai_executor_is_bounded_and_separate,
        check_ai_retry_and_circuit_breaker,
        check_script_worker_hardening_assets,
        check_saved_ai_keys_not_revealable,
    ]
    for check in checks:
        check()
        print("PASS", check.__name__)
    print(f"P5 hardening: {len(checks)}/{len(checks)} PASS")


if __name__ == "__main__":
    main()
