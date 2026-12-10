"""Flow (visual workflow) row helpers.

Moved out of app/_legacy.py (V113). These functions read the server's globals (store, now_iso, FEATURE_FLAGS, …):
app.server.helpers.bind() re-creates them with the _legacy namespace as their globals and puts them there, so
route modules and the Handler call them exactly as before.
"""
import calendar, hashlib, json, re, secrets, threading, time, uuid  # noqa: F401  (used through the bound globals too)


def flow_decode_row(row):
    """Return one DB flow row in the same JSON shape used by GET /api/flows."""
    out = dict(row)
    try:
        out["requestIds"] = json.loads(out.pop("request_ids") or "[]")
    except (TypeError, ValueError):
        out["requestIds"] = []
    try:
        out["settings"] = json.loads(out.pop("settings") or "{}")
    except (TypeError, ValueError):
        out["settings"] = {}
    try:
        out["graph"] = json.loads(out.pop("graph") or "{}")
    except (TypeError, ValueError):
        out["graph"] = {}
    return out


def flow_owned_row(fid, uid):
    rows = store.all("SELECT * FROM flows WHERE id = ? AND user_id = ?", (fid, uid))
    return rows[0] if rows else None


def flow_graph_from_row(row):
    try:
        graph = json.loads(row.get("graph") or "{}")
    except (TypeError, ValueError):
        graph = {}
    if not isinstance(graph, dict):
        graph = {}
    graph.setdefault("nodes", [])
    graph.setdefault("edges", [])
    graph.setdefault("notes", [])
    return graph


def flow_store_graph(row, graph, uid):
    # Store.upsert uses SQLite REPLACE semantics, so preserve every NOT NULL /
    # existing column when changing only the graph.
    store.upsert("flows", "id", {
        "id": row["id"],
        "user_id": uid,
        "name": row.get("name") or "Flow",
        "request_ids": row.get("request_ids") or "[]",
        "settings": row.get("settings") or "{}",
        "graph": json.dumps(graph, ensure_ascii=False),
        "created_at": row.get("created_at") or now_iso(),
        "updated_at": now_iso(),
    })


def flow_duplicate_row(row, uid):
    """Deep-copy a workflow and remap its internal graph node ids/edges."""
    graph = flow_graph_from_row(row)
    old_to_new = {}
    new_nodes = []
    for node in graph.get("nodes") or []:
        if not isinstance(node, dict):
            continue
        clone = json.loads(json.dumps(node, ensure_ascii=False))
        old_id = clone.get("id")
        new_node_id = "n" + uuid.uuid4().hex[:12]
        if old_id:
            old_to_new[str(old_id)] = new_node_id
        clone["id"] = new_node_id
        new_nodes.append(clone)
    new_edges = []
    for edge in graph.get("edges") or []:
        if not isinstance(edge, dict):
            continue
        clone = json.loads(json.dumps(edge, ensure_ascii=False))
        if clone.get("from") in old_to_new:
            clone["from"] = old_to_new[clone["from"]]
        if clone.get("to") in old_to_new:
            clone["to"] = old_to_new[clone["to"]]
        new_edges.append(clone)
    new_graph = json.loads(json.dumps(graph, ensure_ascii=False))
    new_graph["nodes"] = new_nodes
    new_graph["edges"] = new_edges
    new_id = uuid.uuid4().hex
    name = (row.get("name") or "Flow").strip() or "Flow"
    store.upsert("flows", "id", {
        "id": new_id, "user_id": uid, "name": name + " copy",
        "request_ids": row.get("request_ids") or "[]",
        "settings": row.get("settings") or "{}",
        "graph": json.dumps(new_graph, ensure_ascii=False),
        "created_at": now_iso(), "updated_at": now_iso(),
    })
    return flow_owned_row(new_id, uid)


# =====================================================================
# Fake-data database module
#
# Connects to a database the USER supplies (their own app's Postgres,
# MySQL, or SQLite instance) to seed it with generated data for testing
# against in the Request tab — entirely separate from `store` above,
# which is this app's own storage and is never touched by anything here.
# =====================================================================
