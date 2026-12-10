"""Shared keyset paging for Engineering Center lists (errors, audit, queue events; traces use the same rules).

`ORDER BY <order_col> DESC, id DESC` with a cursor "<order value>|<id>": stable while new rows arrive (no
duplicates or gaps between pages), uses the (user_id, order_col) indexes, and needs no OFFSET scans."""
from __future__ import annotations

from typing import Any, Callable, Dict, List, Optional, Sequence


def wants_page(qs: Dict[str, List[str]]) -> bool:
    """Old callers (no limit/cursor) keep their previous full response."""
    return "limit" in qs or "cursor" in qs


def arg(qs: Dict[str, List[str]], name: str, default: str = "") -> str:
    return str((qs.get(name) or [default])[0] or default)


def keyset_page(store: Any, table: str, where: Sequence[str], params: Sequence[Any], qs: Dict[str, List[str]],
                order_col: str, decode: Optional[Callable[[Dict[str, Any]], None]] = None,
                default_limit: int = 50, max_limit: int = 200) -> Dict[str, Any]:
    try:
        limit = max(1, min(max_limit, int(arg(qs, "limit", str(default_limit)))))
    except ValueError:
        limit = default_limit
    clauses, values = list(where), list(params)
    cursor = arg(qs, "cursor")
    if "|" in cursor:
        value, row_id = cursor.split("|", 1)
        clauses.append("(%s < ? OR (%s = ? AND id < ?))" % (order_col, order_col))
        values += [value, value, row_id]
    rows = store.all("SELECT * FROM %s WHERE %s ORDER BY %s DESC, id DESC LIMIT %d"
                     % (table, " AND ".join(clauses), order_col, limit + 1), tuple(values))
    has_more = len(rows) > limit
    rows = rows[:limit]
    if decode:
        for row in rows:
            decode(row)
    last = rows[-1] if (rows and has_more) else None
    return {"items": rows, "hasMore": has_more,
            "nextCursor": ("%s|%s" % (last.get(order_col) or "", last.get("id"))) if last else None}


def like(text: str) -> str:
    return "%" + text.lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
