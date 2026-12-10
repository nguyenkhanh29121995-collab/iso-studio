"""HTTP request handler facade.

Phase 1 keeps the proven request handler intact while moving the public import
surface into the new server domain. The next extraction can split GET/POST
route groups without changing callers.
"""
from .._legacy import Handler, LOGIN_PAGE_HTML

__all__ = ["Handler", "LOGIN_PAGE_HTML"]
