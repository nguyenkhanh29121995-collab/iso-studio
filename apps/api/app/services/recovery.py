from __future__ import annotations

import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .application_data import ApplicationDataPaths


class RecoveryService:
    def __init__(self, paths: ApplicationDataPaths):
        self.paths = paths.ensure()

    def _path(self, session_id: str) -> Path:
        safe = "".join(c for c in session_id if c.isalnum() or c in "-_" )[:96] or "default"
        return self.paths.sessions / f"{safe}.json"

    def save_session(self, session_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        target = self._path(session_id)
        document = {"sessionId": session_id, "savedAt": datetime.now(timezone.utc).isoformat(), "payload": payload}
        fd, name = tempfile.mkstemp(prefix="recovery-", suffix=".tmp", dir=self.paths.sessions)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                json.dump(document, fh, ensure_ascii=False)
                fh.flush(); os.fsync(fh.fileno())
            os.replace(name, target)
        finally:
            if os.path.exists(name): os.unlink(name)
        return document

    def load_session(self, session_id: str) -> dict[str, Any] | None:
        path = self._path(session_id)
        if not path.exists(): return None
        try: return json.loads(path.read_text("utf-8"))
        except Exception: return None

    def list_sessions(self) -> list[dict[str, Any]]:
        out = []
        for p in sorted(self.paths.sessions.glob("*.json"), key=lambda x: x.stat().st_mtime, reverse=True):
            try:
                doc = json.loads(p.read_text("utf-8"))
                out.append({"sessionId": doc.get("sessionId"), "savedAt": doc.get("savedAt"), "path": str(p)})
            except Exception: continue
        return out

    def clear_session(self, session_id: str) -> None:
        self._path(session_id).unlink(missing_ok=True)
