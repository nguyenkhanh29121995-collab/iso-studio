"""Folder browser for the web version (V79): pick a local folder (a service repository) by browsing the
machine the API Studio server runs on — the browser alone cannot reveal absolute paths.

Lists DIRECTORIES only (never file contents), marks Git repositories and source trees, and offers the
roots to start from (home folder, drives on Windows, /). Disable with AEW_FS_BROWSE=0 (e.g. a shared
team server where users must not see the server's disk).
"""
from __future__ import annotations

import os
import string
from pathlib import Path
from typing import Any, Dict, List

SOURCE_MARKERS = ("pom.xml", "build.gradle", "build.gradle.kts", "package.json", "composer.json", "pyproject.toml",
                  "requirements.txt", "go.mod", "settings.gradle", "manage.py")


def enabled() -> bool:
    return os.environ.get("AEW_FS_BROWSE", "1") not in ("0", "false", "no", "off")


def roots() -> List[Dict[str, str]]:
    out = [{"name": "Home", "path": str(Path.home())}]
    if os.name == "nt":
        for letter in string.ascii_uppercase:
            drive = "%s:\\" % letter
            if os.path.exists(drive):
                out.append({"name": drive, "path": drive})
    else:
        out.append({"name": "/", "path": "/"})
    for name in ("Desktop", "Documents", "source", "repos", "workspace", "projects", "IdeaProjects", "git"):
        p = Path.home() / name
        if p.is_dir():
            out.append({"name": name, "path": str(p)})
    return out


def browse(path: str = "") -> Dict[str, Any]:
    if not enabled():
        raise PermissionError("Folder browsing is turned off on this server (AEW_FS_BROWSE=0).")
    target = Path(os.path.expanduser(path or str(Path.home())))
    try:
        target = target.resolve()
    except OSError:
        pass
    if not target.is_dir():
        raise FileNotFoundError("Not a folder: %s" % target)
    entries = []
    try:
        with os.scandir(target) as it:
            for e in it:
                try:
                    if not e.is_dir(follow_symlinks=False) or e.name.startswith((".", "$")) or e.name in ("node_modules", "__pycache__"):
                        continue
                    p = Path(e.path)
                    git = (p / ".git").exists()
                    source = git or any((p / m).exists() for m in SOURCE_MARKERS)
                    entries.append({"name": e.name, "path": str(p), "git": git, "source": source})
                except OSError:
                    continue
    except PermissionError:
        raise PermissionError("No permission to open %s" % target)
    entries.sort(key=lambda x: (not x["git"], not x["source"], x["name"].lower()))
    parent = str(target.parent) if target.parent != target else ""
    return {"path": str(target), "parent": parent, "entries": entries[:2000], "roots": roots(),
            "git": (target / ".git").exists(), "source": (target / ".git").exists() or any((target / m).exists() for m in SOURCE_MARKERS),
            "separator": os.sep}
