"""Application composition root."""
from ._legacy import main, cli_run, lan_address
from .server.handler import Handler
from .storage.store import Store

__all__ = ["main", "cli_run", "lan_address", "Handler", "Store"]
