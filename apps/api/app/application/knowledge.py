"""Knowledge use cases: a person's notes and links, the graph, and the Markdown vault kept in step with them.

The service needs two things from outside, declared here as ports: where notes and links are stored
(NotesRepository) and the folder of Markdown files (Vault). infrastructure/ implements them, and the
composition passes them in (today _legacy.py, at the end of the module)."""
from __future__ import annotations

import threading
import uuid
from typing import Callable, Iterable, Protocol

from ..domain import knowledge as K


class KnowledgeError(Exception):
    """A request the service turns down; `status` follows HTTP so the route answers with it as is."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


class NotesRepository(Protocol):
    def notes(self, user_id: str) -> list[dict]: ...
    def graph_rows(self, user_id: str) -> tuple[list[dict], list[dict], list[dict]]: ...
    def has_note(self, user_id: str, note_id: str) -> bool: ...
    def save_note(self, row: dict) -> None: ...
    def delete_note(self, user_id: str, note_id: str, at: str) -> None: ...
    def tombstones(self, user_id: str) -> set[str]: ...
    def links(self, user_id: str) -> list[dict]: ...
    def save_link(self, row: dict) -> None: ...
    def delete_link(self, user_id: str, link_id: str) -> None: ...


class Vault(Protocol):
    def root(self, user_id: str) -> str: ...
    def write(self, user_id: str, note: dict) -> None: ...
    def path_of(self, user_id: str, note_id: str) -> str | None: ...
    def remove(self, user_id: str, note_id: str) -> None: ...
    def files(self, user_id: str) -> list[dict]: ...
    def markdown(self, user_id: str) -> Iterable[tuple[str, str, str]]: ...


class KnowledgeService:
    def __init__(self, repo: NotesRepository, vault: Vault, clock: Callable[[], str],
                 new_id: Callable[[], str] = lambda: uuid.uuid4().hex):
        self.repo, self.vault, self.clock, self.new_id = repo, vault, clock, new_id
        # one vault import at a time per person (this process); repeated clicks are acknowledged, not run
        self._sync_lock = threading.RLock()
        self._syncing: set[str] = set()

    # ---------------------------------------------------------------- reading
    def list_notes(self, uid: str) -> list[dict]:
        """Newest first, tags decoded, with the note's file in the vault. Read-only: never writes Markdown,
        so a deleted note's file is not brought back by a reload."""
        rows = self.repo.notes(uid)
        for r in rows:
            r["tags"] = K.tags_of({"tags": r.pop("tags", None)})
            try:
                r["file_path"] = self.vault.path_of(uid, str(r["id"]))
            except Exception:
                r["file_path"] = None
        return rows

    def vault_files(self, uid: str) -> dict:
        return {"root": self.vault.root(uid), "files": sorted(self.vault.files(uid), key=lambda x: x["path"].lower())}

    def graph(self, uid: str, root_note_id: str | None) -> dict:
        notes, requests, links = self.repo.graph_rows(uid)
        return K.build_graph(notes, requests, links, root_note_id)

    def list_links(self, uid: str) -> list[dict]:
        return self.repo.links(uid)

    # ---------------------------------------------------------------- notes
    def save_note(self, uid: str, data: dict) -> str:
        is_update = bool(data.get("id"))
        nid = data.get("id") or self.new_id()
        if is_update and not self.repo.has_note(uid, nid):
            raise KnowledgeError(404, "No such note.")
        try:
            title = K.check_note(data.get("title"))
        except K.InvalidNote as e:
            raise KnowledgeError(400, str(e))
        tags = data.get("tags") or []
        row = {"id": nid, "user_id": uid, "type": data.get("type") or "document", "title": title,
               "body": data.get("body") or "", "tags": tags, "updated_at": self.clock()}
        if not is_update:
            row["created_at"] = self.clock()
        self.repo.save_note(row)
        try:
            self.vault.write(uid, {"id": nid, "type": row["type"], "title": title, "body": row["body"], "tags": tags})
        except Exception:
            pass   # the database is the record; the file follows at the next save
        return nid

    def delete_note(self, uid: str, nid: str) -> None:
        """The note, its links and its file go; a tombstone keeps a vault sync from bringing it back."""
        if not self.repo.has_note(uid, nid):
            raise KnowledgeError(404, "No such note.")
        self.repo.delete_note(uid, nid, self.clock())
        self.vault.remove(uid, nid)

    # ---------------------------------------------------------------- vault sync
    def sync_vault(self, uid: str) -> dict:
        with self._sync_lock:
            if uid in self._syncing:
                return {"syncing": True, "ignored": True, "imported": 0, "created": 0, "updated": 0, "unchanged": 0}
            self._syncing.add(uid)
        try:
            return self._import(uid)
        finally:
            with self._sync_lock:
                self._syncing.discard(uid)

    def _import(self, uid: str) -> dict:
        imported = created = updated = unchanged = skipped_deleted = 0
        existing = {str(r["id"]): r for r in self.repo.notes(uid)}
        tombstones = self.repo.tombstones(uid)
        seen: set[str] = set()
        for rel_path, stem, raw in self.vault.markdown(uid):
            note = K.note_from_markdown(raw, rel_path, stem)
            nid = note["id"]
            if nid in tombstones:
                skipped_deleted += 1
                continue
            if nid in seen:
                continue
            seen.add(nid)
            old = existing.get(nid)
            if old and K.content_hash(old.get("body"), old.get("title"), old.get("type"), K.tags_of(old)) == \
                    K.content_hash(note["body"], note["title"], note["type"], note["tags"]):
                unchanged += 1
                imported += 1
                continue
            row = {"id": nid, "user_id": uid, "type": note["type"], "title": note["title"], "body": note["body"],
                   "tags": note["tags"], "updated_at": self.clock()}
            if old:
                updated += 1
            else:
                row["created_at"] = self.clock()
                created += 1
            self.repo.save_note(row)
            imported += 1
        return {"syncing": False, "imported": imported, "created": created, "updated": updated,
                "unchanged": unchanged, "skipped_deleted": skipped_deleted}

    # ---------------------------------------------------------------- links
    def save_link(self, uid: str, data: dict) -> str:
        from_kind, from_id, to_kind, to_id = data.get("fromKind"), data.get("fromId"), data.get("toKind"), data.get("toId")
        if not (from_kind and from_id and to_kind and to_id):
            raise KnowledgeError(400, "A link needs both ends.")
        lid = self.new_id()
        self.repo.save_link({"id": lid, "user_id": uid, "from_kind": from_kind, "from_id": from_id,
                             "to_kind": to_kind, "to_id": to_id, "relation": data.get("relation") or "related_to",
                             "created_at": self.clock()})
        return lid

    def delete_link(self, uid: str, link_id) -> None:
        self.repo.delete_link(uid, link_id)
