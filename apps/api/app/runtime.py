"""Shared runtime accessors for the compatibility phase."""
from . import _legacy


def store():
    """Return the live Store instance used by the application."""
    return getattr(_legacy, "store", None)


def current_user():
    return _legacy.current_user()


def current_user_id():
    return _legacy.current_user_id()
