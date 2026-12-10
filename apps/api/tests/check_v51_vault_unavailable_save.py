#!/usr/bin/env python3
"""V51: an unavailable/failing OS credential vault must not block the workspace save.

Contract:
- collections/tabs/environments are still persisted;
- plaintext credentials never reach the persisted payload (marker only);
- the failure is reported as a warning, not an error;
- a vault that is only temporarily failing keeps its existing link (marker kept).
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import _legacy  # noqa: E402

MARKER = _legacy.REQUEST_SECRET_MARKER


def payload(token="SECRET-TOKEN-1"):
    return {"seq": 1, "collections": [{"id": "c1", "name": "C", "items": [
        {"id": "r1", "name": "R1", "req": {"method": "GET", "url": "https://x.test",
                                           "auth": {"type": "bearer", "token": token}}},
        {"id": "r2", "name": "R2", "req": {"method": "GET", "url": "https://y.test"}}]}],
        "ui": {"tabs": []}}


class FailingVault:
    def set_many(self, namespace, values): raise RuntimeError("keychain locked")
    def get_many(self, namespace, keys): return {}
    def delete_many(self, namespace, keys): raise RuntimeError("keychain locked")


def with_vault(factory, fn):
    old = _legacy._request_secret_vault
    _legacy._request_secret_vault = factory
    try:
        return fn()
    finally:
        _legacy._request_secret_vault = old


def check_no_vault_backend():
    def boom(): raise RuntimeError("OS credential storage is unavailable")
    warnings = []
    out = with_vault(boom, lambda: _legacy._secure_workspace_payload(payload(), "u1", warnings))
    text = json.dumps(out)
    assert "SECRET-TOKEN-1" not in text, "plaintext secret leaked into persisted payload"
    assert out["collections"][0]["items"][0]["req"]["auth"]["token"] == MARKER
    assert len(out["collections"][0]["items"]) == 2, "non-secret data must still be saved"
    assert warnings and warnings[0]["code"] == "SECRET_STORAGE_UNAVAILABLE" and warnings[0]["count"] == 1, warnings


def check_vault_write_fails():
    warnings = []
    out = with_vault(lambda: FailingVault(), lambda: _legacy._secure_workspace_payload(payload(), "u1", warnings))
    assert "SECRET-TOKEN-1" not in json.dumps(out)
    assert out["collections"][0]["items"][0]["req"]["auth"]["token"] == MARKER, "marker must be kept to preserve an existing vault link"
    assert warnings and warnings[0]["count"] == 1, warnings


def check_delete_failure_is_not_fatal():
    warnings = []
    out = with_vault(lambda: FailingVault(), lambda: _legacy._secure_workspace_payload(payload(token=""), "u1", warnings))
    assert out["collections"][0]["items"][0]["req"]["auth"]["token"] == ""
    assert not warnings, "deleting an orphaned vault entry is not a user-facing problem"


def check_route_reports_warnings():
    source = (__import__("sys").path.insert(0, str(Path(_legacy.__file__).resolve().parents[1] / "tests")) or __import__("_source").server_source(Path(_legacy.__file__).resolve().parents[1]))
    # V112 adds result= (the new workspace revision); V113 reads the body first (the 409 answer needs its baseRev)
    assert re.search(r"store\.save_workspace\((self\._read_json\(\)|body), warnings=warnings(, result=\w+)?\)", source)
    assert 'result["warnings"] = warnings' in source
    root = Path(__file__).resolve().parents[1]
    entry = re.search(r'/assets/(index-[^"]+[.]js)', (root / 'frontend-dist/index.html').read_text()).group(1)
    import sys as _s; _s.path.insert(0, str(root / "tests")); from _bundle import all_bundles_text
    for rel, text in [("frontend/src/runtime/workspaceRuntime.js", (root / "frontend/src/runtime/workspaceRuntime.js").read_text(encoding="utf-8")),
                      ("frontend-dist/assets/*.js", all_bundles_text(root))]:
        assert "SECRET_STORAGE_UNAVAILABLE" in text and "could not be stored in the OS credential vault" in text, rel


def main():
    checks = [check_no_vault_backend, check_vault_write_fails, check_delete_failure_is_not_fatal, check_route_reports_warnings]
    for fn in checks:
        fn(); print("PASS", fn.__name__)
    print(f"V51 vault-unavailable save: {len(checks)}/{len(checks)} PASS")


if __name__ == "__main__":
    main()
