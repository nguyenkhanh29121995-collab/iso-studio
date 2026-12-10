"""Access log, console feed, and request-performance observability."""
from .._legacy import (
    perf_start, perf_add, perf_finish,
    record_access, flush_access_log,
    console_add, preview, console_since, console_entry,
)

__all__ = [
    "perf_start", "perf_add", "perf_finish", "record_access",
    "flush_access_log", "console_add", "preview", "console_since",
    "console_entry",
]
