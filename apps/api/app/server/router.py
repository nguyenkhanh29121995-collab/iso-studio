"""HTTP routing metadata and route-level helpers.

The concrete Handler is still exported from :mod:`server.handler` so the
existing route contract remains unchanged during migration.
"""
from .._legacy import PUBLIC_ROUTES, route_is_public

__all__ = ["PUBLIC_ROUTES", "route_is_public"]
