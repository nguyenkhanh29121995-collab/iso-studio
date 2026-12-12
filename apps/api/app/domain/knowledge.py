"""Knowledge notes as data and rules: the Markdown form of a note, its content hash, the [[wiki links]] in its
body, and the graph of notes, requests and links. Pure: no database, no files, no clock."""
from __future__ import annotations

import hashlib
import json
import re

NOTE_TYPES_FOLDERS = {
    "document": "Documents", "concept": "Concepts", "idea": "Ideas",
    "business_rule": "Business-Rules", "incident": "Incidents", "project": "Projects",
}
WIKI_LINK = re.compile(r"\[\[([^\]|]+)(?:\|[^\]]*)?\]\]")


class InvalidNote(ValueError):
    """A note or link that cannot be saved as given."""


def folder_for(note_type: str | None) -> str:
    return NOTE_TYPES_FOLDERS.get(str(note_type or "document"), "Documents")


def file_suffix(note_id) -> str:
    """Every note's file name ends with this, whatever its title: how a note's file is found again."""
    return "--%s.md" % str(note_id)[:12]


def file_name(title, note_id) -> str:
    base = re.sub(r"[^A-Za-z0-9._-]+", "-", str(title or "note").strip()).strip("-._") or "note"
    return base[:100] + file_suffix(note_id)


def to_markdown(note: dict) -> str:
    tags = note.get("tags") or []
    lines = ["---", "id: %s" % note.get("id"), "type: %s" % str(note.get("type") or "document"),
             "title: %s" % str(note.get("title") or "").replace("\n", " "),
             "tags: [%s]" % ", ".join('"%s"' % str(x).replace('"', '\\"') for x in tags), "---", "", str(note.get("body") or "")]
    return "\n".join(lines)


def parse_markdown(raw: str) -> tuple[dict, str]:
    """(front matter, body) of a Markdown note; front matter only when the file starts with ---."""
    front, body = {}, raw
    if raw.startswith("---\n"):
        end = raw.find("\n---", 4)
        if end >= 0:
            body = raw[end + 4:].lstrip("\n")
            for line in raw[4:end].splitlines():
                if ":" not in line:
                    continue
                k, v = line.split(":", 1)
                k, v = k.strip(), v.strip()
                if k == "tags":
                    try:
                        front[k] = json.loads(v.replace("'", '"'))
                    except Exception:
                        front[k] = [x.strip().strip('"') for x in v.strip("[]").split(",") if x.strip()]
                else:
                    front[k] = v
    return front, body


def note_from_markdown(raw: str, rel_path: str, file_stem: str) -> dict:
    """The note a Markdown file describes. A file without an id (written outside the app) gets one derived
    from its path, so syncing it again finds the same note."""
    front, body = parse_markdown(raw)
    nid = str(front.get("id") or "").strip() or hashlib.sha256(rel_path.encode("utf-8")).hexdigest()[:32]
    tags = front.get("tags") or []
    if not isinstance(tags, list):
        tags = [str(tags)]
    return {"id": nid, "title": str(front.get("title") or file_stem).strip(),
            "type": str(front.get("type") or "document").strip(), "tags": tags, "body": body}


def content_hash(body, title, note_type, tags) -> str:
    payload = {"title": title or "", "type": note_type or "document", "body": body or "", "tags": tags or []}
    return hashlib.sha256(json.dumps(payload, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()


def tags_of(row: dict) -> list:
    try:
        return json.loads(row.get("tags") or "[]")
    except (TypeError, ValueError):
        return []


def check_note(title) -> str:
    title = (title or "").strip()
    if not title:
        raise InvalidNote("A note needs a title.")
    return title


def build_graph(notes: list[dict], requests: list[dict], links: list[dict], root_note_id: str | None) -> dict:
    """Nodes for notes and requests; edges for explicit links and [[wiki links]] (a title, any case). Scoped to
    one note: that note and what it is directly connected to, never the rest of the knowledge base."""
    links = list(links)
    node_map, nodes = {}, []
    for n in notes:
        key = "note:" + str(n["id"])
        node_map[key] = n
        nodes.append({"id": key, "kind": "note", "type": n["type"], "label": n["title"]})
        for title in WIKI_LINK.findall(n.get("body") or ""):
            title = title.strip().lower()
            target = next((x for x in notes if x["title"].strip().lower() == title), None)
            if target and target["id"] != n["id"]:
                links.append({"id": "wiki:%s:%s" % (n["id"], target["id"]), "from_kind": "note", "from_id": n["id"],
                              "to_kind": "note", "to_id": target["id"], "relation": "wiki_link"})
    for r in requests:
        node_map["request:" + str(r["id"])] = r
        nodes.append({"id": "request:" + str(r["id"]), "kind": "request", "type": "request",
                      "label": r["name"] or r["url"] or "Request", "method": r["method"], "url": r["url"]})
    edges = []
    for l in links:
        a, b = "%s:%s" % (l["from_kind"], l["from_id"]), "%s:%s" % (l["to_kind"], l["to_id"])
        if a in node_map and b in node_map:
            wiki = l["relation"] == "wiki_link"
            edges.append({"id": l["id"], "source": a, "target": b, "relation": l["relation"],
                          "relType": "WIKI_LINK" if wiki else "EXPLICIT_REFERENCE",
                          "strength": 0.8 if wiki else 1.0, "relSource": "markdown" if wiki else "manual"})
    if not root_note_id:
        return {"nodes": nodes, "edges": edges}
    root = "note:" + root_note_id
    if root not in node_map:
        return {"nodes": [], "edges": [], "rootId": root}
    scoped = [e for e in edges if e["source"] == root or e["target"] == root]
    keep = {root} | {e["source"] for e in scoped} | {e["target"] for e in scoped}
    return {"nodes": [n for n in nodes if n["id"] in keep], "edges": scoped, "rootId": root}
