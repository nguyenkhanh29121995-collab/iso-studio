#!/usr/bin/env python3
from __future__ import annotations

import json
import os
import sys
import tempfile
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import _legacy
from app.services.secrets import _WindowsDpapiStore


class BatchVault:
    def __init__(self):
        self.data = {}
        self.set_many_calls = 0
        self.get_many_calls = 0
        self.delete_many_calls = 0
    def set_many(self, namespace, values):
        self.set_many_calls += 1
        for k, v in values.items(): self.data[(namespace, k)] = v
    def get_many(self, namespace, keys):
        self.get_many_calls += 1
        return {k: self.data.get((namespace, k), "") for k in keys}
    def delete_many(self, namespace, keys):
        self.delete_many_calls += 1
        for k in keys: self.data.pop((namespace, k), None)


def payload(size=300):
    items = []
    for i in range(size):
        items.append({
            "id": f"r{i}", "name": f"Request {i}",
            "req": {
                "method": "GET", "url": f"https://example.test/{i}",
                "auth": {"type": "bearer", "token": f"token-{i}", "pass": "", "val": ""},
                "settings": {}, "headers": [], "params": [],
            },
        })
    return {"seq": 1, "collections": [{"id": "c1", "name": "C", "items": items}], "ui": {"tabs": []}}


def check_workspace_secret_batching():
    vault = BatchVault()
    old = _legacy._request_secret_vault
    _legacy._request_secret_vault = lambda: vault
    try:
        raw = payload(400)
        t0 = time.perf_counter()
        secured = _legacy._secure_workspace_payload(raw, "u1")
        secure_ms = (time.perf_counter() - t0) * 1000
        assert vault.set_many_calls == 1, vault.set_many_calls
        assert "token-1" not in json.dumps(secured)
        assert secure_ms < 1500, secure_ms
        hydrated = _legacy._hydrate_workspace_payload(secured, "u1")
        assert vault.get_many_calls == 1, vault.get_many_calls
        assert hydrated["collections"][0]["items"][399]["req"]["auth"]["token"] == "token-399"
    finally:
        _legacy._request_secret_vault = old


def check_dpapi_file_store_multi_instance_thread_safety():
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        old_dir = os.environ.get("API_WORKSPACE_DATA_DIR")
        os.environ["API_WORKSPACE_DATA_DIR"] = td
        try:
            stores = [_WindowsDpapiStore() for _ in range(8)]
            # Replace DPAPI itself so this regression can run on Linux CI while
            # still exercising multi-instance locking + atomic file replacement.
            for st in stores:
                st._protect = lambda value: "enc:" + value
                st._unprotect = lambda value: value[4:] if value.startswith("enc:") else value
            errors = []
            def worker(idx):
                try:
                    entries = {f"acct-{idx}-{j}": f"value-{idx}-{j}" for j in range(20)}
                    stores[idx % len(stores)].set_passwords("svc", entries)
                except Exception as exc:
                    errors.append(exc)
            threads = [threading.Thread(target=worker, args=(i,)) for i in range(16)]
            for t in threads: t.start()
            for t in threads: t.join()
            assert not errors, errors
            values = stores[0]._read()
            assert len(values) == 320, len(values)
            assert not list(Path(td, "config").glob("secure-secrets*.tmp"))
        finally:
            if old_dir is None: os.environ.pop("API_WORKSPACE_DATA_DIR", None)
            else: os.environ["API_WORKSPACE_DATA_DIR"] = old_dir


def check_stale_workspace_secure_ordering_source():
    source = (__import__("sys").path.insert(0, str(Path(_legacy.__file__).resolve().parents[1] / "tests")) or __import__("_source").server_source(Path(_legacy.__file__).resolve().parents[1]))
    block = source[source.index("    def save_workspace(self, data, user_id=None"):source.index("    # ---- responses", source.index("    def save_workspace(self, data, user_id=None"))]
    assert block.index("if seq is not None and seq <=") < block.index("data = _secure_workspace_payload")
    assert 'OBSERVABILITY.observe("workspace.save_ms"' in source
    assert 'OBSERVABILITY.observe("recovery.save_ms"' in source


def main():
    checks = [
        check_workspace_secret_batching,
        check_dpapi_file_store_multi_instance_thread_safety,
        check_stale_workspace_secure_ordering_source,
    ]
    for fn in checks:
        fn(); print("PASS", fn.__name__)
    print(f"Windows vault/workspace hotfix: {len(checks)}/{len(checks)} PASS")


if __name__ == "__main__":
    main()
