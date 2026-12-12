"""Knowledge's domain rules and use cases without a server, a database or files: the service runs on
in-memory stand-ins for its two ports (application/knowledge.py)."""
import pathlib, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from app.application.knowledge import KnowledgeError, KnowledgeService  # noqa: E402
from app.domain import knowledge as K  # noqa: E402


class MemoryRepo:
    def __init__(self):
        self.rows, self.links_, self.dead = {}, {}, set()

    def notes(self, uid):
        return sorted(({**r} for r in self.rows.values() if r["user_id"] == uid), key=lambda r: r["updated_at"], reverse=True)

    def graph_rows(self, uid):
        return self.notes(uid), [], [l for l in self.links_.values() if l["user_id"] == uid]

    def has_note(self, uid, nid):
        return nid in self.rows and self.rows[nid]["user_id"] == uid

    def save_note(self, row):
        import json
        self.rows[row["id"]] = {**self.rows.get(row["id"], {}), **row, "tags": json.dumps(row["tags"])}

    def delete_note(self, uid, nid, at):
        self.dead.add(nid); self.rows.pop(nid, None)
        self.links_ = {k: l for k, l in self.links_.items() if nid not in (l["from_id"], l["to_id"])}

    def tombstones(self, uid):
        return set(self.dead)

    def links(self, uid):
        return list(self.links_.values())

    def save_link(self, row):
        self.links_[row["id"]] = row

    def delete_link(self, uid, lid):
        self.links_.pop(lid, None)


class MemoryVault:
    def __init__(self):
        self.files_ = {}

    def root(self, uid):
        return "/vault/" + uid

    def write(self, uid, note):
        self.remove(uid, note["id"])
        self.files_["%s/%s" % (K.folder_for(note["type"]), K.file_name(note["title"], note["id"]))] = K.to_markdown(note)

    def path_of(self, uid, nid):
        return next((p for p in self.files_ if p.endswith(K.file_suffix(nid))), None)

    def remove(self, uid, nid):
        for p in [p for p in self.files_ if p.endswith(K.file_suffix(nid))]:
            del self.files_[p]

    def files(self, uid):
        return [{"path": p, "size": len(t), "updated_at": ""} for p, t in self.files_.items()]

    def markdown(self, uid):
        return [(p, p.rsplit("/", 1)[-1][:-3], t) for p, t in list(self.files_.items())]


ticks = iter(range(10**6))
svc = KnowledgeService(MemoryRepo(), MemoryVault(), clock=lambda: "t%06d" % next(ticks))

# validation and ownership
for bad, status in [({"title": " "}, 400), ({"id": "nope", "title": "x"}, 404)]:
    try:
        svc.save_note("u", bad); raise AssertionError("accepted %r" % bad)
    except KnowledgeError as e:
        assert e.status == status, (bad, e.status)

a = svc.save_note("u", {"title": "Alpha", "type": "concept", "body": "see [[beta]]", "tags": ["t"]})
b = svc.save_note("u", {"title": "Beta"})
notes = svc.list_notes("u")
assert [n["id"] for n in notes] == [b, a] and notes[1]["tags"] == ["t"] and notes[1]["file_path"].startswith("Concepts/")

# the Markdown round trip keeps what a note is
front, body = K.parse_markdown(K.to_markdown({"id": a, "type": "idea", "title": "T", "tags": ["x", "y"], "body": "B"}))
assert front == {"id": a, "type": "idea", "title": "T", "tags": ["x", "y"]} and body == "B"

# graph: the [[wiki link]] is found by title, any case; scoped graphs keep only neighbours
c = svc.save_note("u", {"title": "Gamma"})
g = svc.graph("u", None)
assert [(e["source"], e["target"], e["relType"]) for e in g["edges"]] == [("note:" + a, "note:" + b, "WIKI_LINK")]
assert {n["id"] for n in svc.graph("u", b)["nodes"]} == {"note:" + a, "note:" + b}
assert svc.graph("u", c)["edges"] == []

# sync: unchanged notes stay; a deleted note is not brought back by its file
assert svc.sync_vault("u")["unchanged"] == 3
svc.delete_note("u", a)
assert svc.vault.path_of("u", a) is None, "the note's file goes with it"
svc.vault.files_["Concepts/" + K.file_name("Alpha", a)] = K.to_markdown({"id": a, "title": "Alpha"})   # an old copy comes back
assert svc.sync_vault("u")["skipped_deleted"] == 1 and not svc.repo.has_note("u", a)

# links need both ends
try:
    svc.save_link("u", {"fromKind": "note"}); raise AssertionError("half a link accepted")
except KnowledgeError as e:
    assert e.status == 400
lid = svc.save_link("u", {"fromKind": "note", "fromId": b, "toKind": "note", "toId": c})
assert svc.list_links("u")[0]["relation"] == "related_to"
svc.delete_link("u", lid)
assert svc.list_links("u") == []
print("check_knowledge_layers: OK")
