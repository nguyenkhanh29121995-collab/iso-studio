"""Content-addressed cache for API Discovery uploads (V69).

A rescan used to upload every source file (and every library jar, as base64) again. Now the browser
sends a SHA-256 per file first (/api/engineering/discovery/cache/check); files the server already has
are then sent as {path, hash} only, and just the new / changed ones carry their content.

Stored under <data>/cache/discovery/<aa>/<hash> (deduplicated across projects and users), capped in
size (oldest first). Jar parsing results are cached by the jar's hash as well (jar_index.expand_libraries).
"""
from __future__ import annotations

import hashlib
import json
import os
import threading
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Tuple

_LOCK = threading.Lock()
MAX_BYTES = int(os.environ.get("AEW_DISCOVERY_CACHE_MB", "512")) * 1024 * 1024


def _root() -> Path:
    base = os.environ.get("API_WORKSPACE_DATA_DIR") or str(Path(__file__).resolve().parents[2])
    p = Path(base) / "cache" / "discovery"
    p.mkdir(parents=True, exist_ok=True)
    return p


def digest(item: Dict[str, Any]) -> str:
    """The hash the browser computes: SHA-256 of the text content, or of the base64 string for binaries."""
    raw = item.get("binary") if item.get("binary") else item.get("content") or ""
    return hashlib.sha256(str(raw).encode("utf-8")).hexdigest()


def _path(h: str) -> Path:
    return _root() / h[:2] / h


def has(h: str) -> bool:
    return len(h) == 64 and _path(h).is_file()


def put(item: Dict[str, Any]) -> str:
    h = digest(item)
    p = _path(h)
    if not p.exists():
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix(".tmp")
        tmp.write_text(json.dumps({"binary": bool(item.get("binary")), "data": item.get("binary") or item.get("content") or ""}), "utf-8")
        os.replace(tmp, p)
    else:
        try: os.utime(p, None)
        except OSError: pass
    return h


def get(h: str) -> Optional[Dict[str, Any]]:
    try:
        d = json.loads(_path(h).read_text("utf-8"))
        os.utime(_path(h), None)
    except (OSError, ValueError):
        return None
    return {"binary": d["data"]} if d.get("binary") else {"content": d["data"]}


def check(hashes: Iterable[str]) -> List[str]:
    return [h for h in hashes if isinstance(h, str) and has(h)]


def resolve(files: List[Dict[str, Any]]) -> Tuple[List[Dict[str, Any]], List[str], int]:
    """Fill in {path, hash} entries from the cache and store new contents.
    Returns (files, missing_hashes, bytes_received)."""
    out, missing, received = [], [], 0
    for item in files:
        if not isinstance(item, dict):
            continue
        h = str(item.get("hash") or "")
        if item.get("content") is not None and item.get("content") != "" or item.get("binary"):
            received += len(str(item.get("binary") or item.get("content") or ""))
            put(item)
            out.append(item)
            continue
        if h and has(h):
            cached = get(h)
            if cached is not None:
                out.append(dict(item, **cached))
                continue
        if h:
            missing.append(h)
        else:
            out.append(item)                     # an empty file
    prune()
    return out, missing, received


def prune() -> None:
    with _LOCK:
        files = []
        total = 0
        for p in _root().glob("*/*"):
            try:
                st = p.stat()
            except OSError:
                continue
            files.append((st.st_mtime, st.st_size, p)); total += st.st_size
        if total <= MAX_BYTES:
            return
        for _, size, p in sorted(files):
            try: p.unlink()
            except OSError: continue
            total -= size
            if total <= MAX_BYTES * 0.8:
                break
