"""External database connection and fake-data helpers."""
from .._legacy import (
    UserDBError, user_db_connect, user_db_list_tables, user_db_quote_ident,
    user_db_list_columns, db_connection_public,
    _fake_rand_from, _fake_words, fake_generate_value, fake_auto_detect_generator,
)

__all__ = [
    "UserDBError", "user_db_connect", "user_db_list_tables",
    "user_db_quote_ident", "user_db_list_columns", "db_connection_public",
    "_fake_rand_from", "_fake_words", "fake_generate_value",
    "fake_auto_detect_generator",
]
