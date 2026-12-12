"""NotesRepository (application/knowledge.py) over the engine's Store: the SQL of the Knowledge tables.

The Store is created when the engine starts, after this module is imported, so the repository is given a
function that returns it."""
from __future__ import annotations

import json
from typing import Callable


class SqlKnowledgeRepository:
    def __init__(self, store: Callable[[], object]):
        self._store = store

    @property
    def db(self):
        return self._store()

    def notes(self, user_id):
        return self.db.all("SELECT id, type, title, body, tags, created_at, updated_at"
                           " FROM knowledge_notes WHERE user_id = ? ORDER BY updated_at DESC", (user_id,))

    def graph_rows(self, user_id):
        db = self.db
        return (db.all("SELECT id, type, title, body FROM knowledge_notes WHERE user_id = ?", (user_id,)),
                db.all("SELECT id, name, method, url FROM requests WHERE user_id = ?", (user_id,)),
                db.all("SELECT id, from_kind, from_id, to_kind, to_id, relation FROM knowledge_links WHERE user_id = ?", (user_id,)))

    def has_note(self, user_id, note_id):
        return bool(self.db.all("SELECT id FROM knowledge_notes WHERE id = ? AND user_id = ?", (note_id, user_id)))

    def save_note(self, row):
        self.db.upsert("knowledge_notes", "id", {**row, "tags": json.dumps(row.get("tags") or [])})

    def delete_note(self, user_id, note_id, at):
        db = self.db
        with db.transaction():
            # tombstone first: even if an old .md file is still there, the next sync must not recreate the note
            db.run("INSERT INTO knowledge_tombstones (user_id, note_id, deleted_at) VALUES (?,?,?) "
                   "ON CONFLICT (user_id, note_id) DO UPDATE SET deleted_at = ?", (user_id, note_id, at, at))
            db.run("DELETE FROM knowledge_notes WHERE id = ? AND user_id = ?", (note_id, user_id))
            db.run("DELETE FROM knowledge_links WHERE user_id = ? AND "
                   "((from_kind='note' AND from_id=?) OR (to_kind='note' AND to_id=?))", (user_id, note_id, note_id))

    def tombstones(self, user_id):
        return {str(r["note_id"]) for r in self.db.all("SELECT note_id FROM knowledge_tombstones WHERE user_id = ?", (user_id,))}

    def links(self, user_id):
        return self.db.all("SELECT id, from_kind, from_id, to_kind, to_id, relation, created_at"
                           " FROM knowledge_links WHERE user_id = ? ORDER BY created_at", (user_id,))

    def save_link(self, row):
        self.db.upsert("knowledge_links", "id", row)

    def delete_link(self, user_id, link_id):
        self.db.run("DELETE FROM knowledge_links WHERE id = ? AND user_id = ?", (link_id, user_id))
