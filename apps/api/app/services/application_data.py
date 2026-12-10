from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class ApplicationDataPaths:
    """Canonical mutable-data layout.

    Desktop builds pass --data-dir from Tauri's app_data_dir, which resolves on
    macOS to ~/Library/Application Support/com.apiengineering.workspace.
    """

    root: Path

    @classmethod
    def from_env(cls, root: str | os.PathLike[str] | None = None) -> "ApplicationDataPaths":
        raw = root or os.environ.get("API_WORKSPACE_DATA_DIR")
        if raw:
            base = Path(raw).expanduser().resolve()
        elif os.name == "nt":
            base = Path(os.environ.get("LOCALAPPDATA") or (Path.home() / "AppData" / "Local")) / "com.apiengineering.workspace"
        elif hasattr(os, "uname") and os.uname().sysname == "Darwin":
            base = Path.home() / "Library" / "Application Support" / "com.apiengineering.workspace"
        else:
            base = Path(os.environ.get("XDG_DATA_HOME") or (Path.home() / ".local" / "share")) / "com.apiengineering.workspace"
        return cls(base)

    @property
    def database(self) -> Path: return self.root / "workspace.db"
    @property
    def backups(self) -> Path: return self.root / "backups"
    @property
    def logs(self) -> Path: return self.root / "logs"
    @property
    def config(self) -> Path: return self.root / "config"
    @property
    def cache(self) -> Path: return self.root / "cache"
    @property
    def recovery(self) -> Path: return self.root / "recovery"
    @property
    def diagnostics(self) -> Path: return self.root / "diagnostics"
    @property
    def sessions(self) -> Path: return self.recovery / "sessions"

    def ensure(self) -> "ApplicationDataPaths":
        self.root.mkdir(parents=True, exist_ok=True, mode=0o700)
        for directory in (self.backups, self.logs, self.config, self.cache,
                          self.recovery, self.diagnostics, self.sessions):
            directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        return self
