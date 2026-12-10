from __future__ import annotations

import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from app.services.application_data import ApplicationDataPaths
from app.services.backup import BackupService
from app.services.diagnostics import DiagnosticsService, redact
from app.services.license import LicenseService
from app.services.recovery import RecoveryService


class CommercialServicesTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.paths = ApplicationDataPaths(Path(self.tmp.name)).ensure()

    def tearDown(self):
        self.tmp.cleanup()

    def seed_db(self):
        with sqlite3.connect(self.paths.database) as con:
            con.execute("CREATE TABLE example(id INTEGER PRIMARY KEY, value TEXT)")
            con.execute("INSERT INTO example(value) VALUES('safe')")

    def test_layout(self):
        for p in (self.paths.backups,self.paths.logs,self.paths.config,self.paths.cache,self.paths.recovery,self.paths.diagnostics,self.paths.sessions):
            self.assertTrue(p.is_dir())

    def test_backup_and_restore(self):
        self.seed_db(); service=BackupService(self.paths)
        backup=service.create("manual")
        with sqlite3.connect(self.paths.database) as con:
            con.execute("UPDATE example SET value='changed'")
        service.restore(backup["path"])
        with sqlite3.connect(self.paths.database) as con:
            self.assertEqual(con.execute("SELECT value FROM example").fetchone()[0], "safe")
        self.assertEqual(service.integrity_check()[0], True)

    def test_recovery_is_atomic_json(self):
        service=RecoveryService(self.paths)
        service.save_session("desktop", {"draft":"hello"})
        self.assertEqual(service.load_session("desktop")["payload"]["draft"], "hello")

    def test_trial_never_deletes_workspace(self):
        self.seed_db(); status=LicenseService(self.paths).status()
        self.assertEqual(status["mode"], "trial")
        self.assertTrue(self.paths.database.exists())

    def test_redaction(self):
        text="Authorization: Bearer abcdefghijklmnop password=hello api_key=sk-123456789"
        redacted=redact(text)
        self.assertNotIn("abcdefghijklmnop", redacted)
        self.assertNotIn("hello", redacted)
        self.assertNotIn("sk-123456789", redacted)

    def test_diagnostic_excludes_database_bytes(self):
        self.seed_db(); result=DiagnosticsService(self.paths).export()
        import zipfile
        with zipfile.ZipFile(result["path"]) as zf:
            self.assertNotIn("workspace.db", zf.namelist())
            self.assertIn("database.json", zf.namelist())


if __name__ == '__main__': unittest.main()
