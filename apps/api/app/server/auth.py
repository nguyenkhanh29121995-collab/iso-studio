"""Authentication/session facade."""
from .._legacy import (
    hash_password,
    verify_password,
    current_user,
    current_user_id,
    is_admin,
    is_viewing_as,
    new_session,
    session_for,
)

__all__ = [
    "hash_password", "verify_password", "current_user", "current_user_id",
    "is_admin", "is_viewing_as", "new_session", "session_for",
]
