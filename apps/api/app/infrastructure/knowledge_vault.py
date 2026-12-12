"""Vault (application/knowledge.py) as a folder of Markdown files, one sub-folder per person:
<root>/<user>/<Type folder>/<Title>--<id>.md"""
from __future__ import annotations

import os
import re
from datetime import datetime, tzinfo
from pathlib import Path

from ..domain import knowledge as K


class FileVault:
    def __init__(self, root: str, tz: tzinfo):
        self._root, self._tz = root, tz

    def root(self, user_id):
        safe = re.sub(r"[^A-Za-z0-9_.-]+", "_", str(user_id or "unknown"))
        path = os.path.join(self._root, safe)
        os.makedirs(path, exist_ok=True)
        return path

    def _walk(self, user_id):
        root = self.root(user_id)
        for base, _dirs, names in os.walk(root):
            for name in names:
                yield root, base, name

    def _paths_of(self, user_id, note_id):
        suffix = K.file_suffix(note_id).lower()
        return [os.path.join(base, name) for _root, base, name in self._walk(user_id) if name.lower().endswith(suffix)]

    def write(self, user_id, note):
        nid = str(note.get("id") or "")
        # a rename or a type change must not leave the old file behind
        if nid:
            suffix = K.file_suffix(nid)
            for _root, base, name in list(self._walk(user_id)):
                if name.endswith(suffix):
                    try:
                        os.remove(os.path.join(base, name))
                    except OSError:
                        pass
        folder = os.path.join(self.root(user_id), K.folder_for(note.get("type")))
        os.makedirs(folder, exist_ok=True)
        Path(folder, K.file_name(note.get("title"), nid)).write_text(K.to_markdown(note), encoding="utf-8")

    def path_of(self, user_id, note_id):
        found = self._paths_of(user_id, note_id)
        return os.path.relpath(found[0], self.root(user_id)).replace(os.sep, "/") if found else None

    def remove(self, user_id, note_id):
        for path in self._paths_of(user_id, note_id):
            try:
                os.remove(path)
            except OSError:
                pass

    def files(self, user_id):
        out = []
        for root, base, name in self._walk(user_id):
            if name.lower().endswith(".md"):
                full = os.path.join(base, name)
                out.append({"path": os.path.relpath(full, root).replace(os.sep, "/"), "size": os.path.getsize(full),
                            "updated_at": datetime.fromtimestamp(os.path.getmtime(full), self._tz).isoformat(timespec="seconds")})
        return out

    def markdown(self, user_id):
        """(path inside the vault, file name without .md, text) of every Markdown file; unreadable ones skipped"""
        for root, base, name in self._walk(user_id):
            if not name.lower().endswith(".md"):
                continue
            full = os.path.join(base, name)
            try:
                raw = Path(full).read_text(encoding="utf-8")
            except Exception:
                continue
            yield os.path.relpath(full, root).replace(os.sep, "/"), os.path.splitext(name)[0], raw
