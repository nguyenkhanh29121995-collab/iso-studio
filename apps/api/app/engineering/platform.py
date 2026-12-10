"""Operational platform services shared by Discovery, Debugger and CI.

This module deliberately contains no HTTP-handler code.  It provides durable
project registrations, incremental local scans, execution traces, workflow
debug snapshots, workspace health checks, variable lineage and profiler
statistics.  The browser and the CLI therefore use the same contracts.
"""

from __future__ import annotations

import base64
import hashlib
import json
import math
import os
import re
import threading
import time
import uuid
import weakref
from datetime import datetime, timedelta, timezone
from .paging import arg, keyset_page, like, wants_page
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Tuple

from .discovery import CONFIG_PATTERN, SOURCE_EXTENSIONS, scan_sources
from .plugins import list_plugins, validate_manifest


IGNORED_DIRECTORIES = {
    ".git", ".gradle", ".idea", ".venv", "build", "dist", "node_modules",
    "target", "vendor", "venv", "__pycache__", "out", ".next", "coverage",
}
MAX_FILES = 5000
MAX_BYTES = 64 * 1024 * 1024
SECRET_NAME = re.compile(r"(?:password|passwd|secret|token|api[-_]?key|authorization|cookie)", re.I)
VARIABLE = re.compile(r"\{\{\s*([\w.-]+)\s*\}\}")
BACKUP_TABLES = ("collections", "folders", "requests", "environments", "flows", "docs",
                 "engineering_projects", "vault_secrets", "vault_secret_policies")
DEBUG_CONDITION = threading.Condition()
DEBUG_COMMANDS: Dict[str, str] = {}
DEBUG_MODES: Dict[str, str] = {}


def now() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def json_value(value: Any, fallback: Any) -> Any:
    if isinstance(value, (dict, list)):
        return value
    try:
        return json.loads(value or "")
    except (TypeError, ValueError):
        return fallback


def percentile(values: Iterable[float], value: float) -> float:
    ordered = sorted(float(item) for item in values)
    if not ordered:
        return 0.0
    position = (len(ordered) - 1) * value
    low, high = math.floor(position), math.ceil(position)
    if low == high:
        return round(ordered[low], 3)
    return round(ordered[low] + (ordered[high] - ordered[low]) * (position - low), 3)


def _safe_project_path(raw: str) -> Path:
    value = Path(os.path.expandvars(os.path.expanduser(raw or ""))).resolve()
    if not raw or not value.exists() or not value.is_dir():
        raise ValueError("Choose an existing backend project directory.")
    if value == Path(value.anchor):
        raise ValueError("A filesystem root cannot be registered as a project.")
    configured = [Path(item).expanduser().resolve() for item in os.getenv("API_WORKSPACE_SOURCE_ROOTS", "").split(os.pathsep) if item.strip()]
    if configured and not any(value == root or root in value.parents for root in configured):
        raise ValueError("Project is outside API_WORKSPACE_SOURCE_ROOTS.")
    return value


def _project_inventory(root: Path) -> Tuple[List[Tuple[Path, str]], str, int]:
    """Walk relevant files without reading their contents.

    The stat-based signature makes unchanged registered-project scans cheap:
    previously every Scan/Watch pass re-read and SHA256-hashed all source text
    before it could discover that nothing had changed.
    """
    entries: List[Tuple[Path, str]] = []
    digest = hashlib.sha256()
    total, ignored = 0, 0
    for current, directories, names in os.walk(root):
        directories[:] = sorted(name for name in directories if name not in IGNORED_DIRECTORIES and not name.startswith("."))
        for name in sorted(names):
            path = Path(current) / name
            if path.is_symlink():
                ignored += 1
                continue
            suffix = path.suffix.lower()
            # .jar: model / API libraries built by another service (read as class files, see jar_index)
            if suffix not in SOURCE_EXTENSIONS and suffix != ".jar" and not CONFIG_PATTERN.match(name.lower()):
                ignored += 1
                continue
            if len(entries) >= MAX_FILES:
                raise ValueError("Project contains more than %s relevant source/config files after build folders are ignored." % MAX_FILES)
            try:
                stat = path.stat()
            except OSError:
                ignored += 1
                continue
            if suffix != ".jar":                        # libraries do not count toward the source budget
                total += stat.st_size
            if total > MAX_BYTES:
                raise ValueError("Project source exceeds the %s MB scan limit." % (MAX_BYTES // (1024 * 1024)))
            relative = path.relative_to(root).as_posix()
            digest.update(relative.encode())
            digest.update(b"\0")
            digest.update(str(stat.st_size).encode())
            digest.update(b":")
            digest.update(str(stat.st_mtime_ns).encode())
            digest.update(b"\0")
            entries.append((path, relative))
    return entries, "stat-v1:" + digest.hexdigest(), ignored


def _read_project_files(entries: Iterable[Tuple[Path, str]]) -> Tuple[List[Dict[str, str]], int]:
    files: List[Dict[str, str]] = []
    ignored = 0
    for path, relative in entries:
        try:
            if path.suffix.lower() == ".jar":
                files.append({"path": relative, "content": "", "binary": base64.b64encode(path.read_bytes()).decode("ascii")})
                continue
            content = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            ignored += 1
            continue
        files.append({"path": relative, "content": content})
    return files, ignored


def _project_files(root: Path) -> Tuple[List[Dict[str, str]], str, int]:
    # Compatibility helper used by tests and callers that require file content.
    entries, source_hash, ignored = _project_inventory(root)
    files, read_ignored = _read_project_files(entries)
    return files, source_hash, ignored + read_ignored



_SCHEMA_RECORDED = weakref.WeakSet()      # V109: stores whose engineering schema version is already recorded
_SCHEMA_RECORDED_LOCK = threading.Lock()


class EngineeringPlatform:
    def __init__(self, store: Any):
        self.store = store
        # V109: EngineeringService (and with it this class) is constructed for every GET/POST that reaches
        # the engineering routes, for every outbound request and every trace. The version row only has to be
        # written once per store, so the SELECT (a network round trip on PostgreSQL) no longer runs each time.
        try:
            with _SCHEMA_RECORDED_LOCK:
                if store is None or store in _SCHEMA_RECORDED:
                    return
        except TypeError:                                   # a store type that cannot be weak-referenced
            pass
        try:
            rows = self.store.all("SELECT version FROM workspace_schema_versions WHERE component = ?", ("engineering",))
            if not rows:
                self.store.run("INSERT INTO workspace_schema_versions(component,version,applied_at,detail) VALUES (?,?,?,?)",
                               ("engineering", 5, now(), json.dumps({"release": "1.0.0"})))
            elif int(rows[0].get("version") or 0) < 5:
                self.store.run("UPDATE workspace_schema_versions SET version = ?, applied_at = ?, detail = ? WHERE component = ?",
                               (5, now(), json.dumps({"release": "1.0.0"}), "engineering"))
            try:
                with _SCHEMA_RECORDED_LOCK:
                    _SCHEMA_RECORDED.add(store)
            except TypeError:
                pass
        except Exception:
            # Store construction asks EngineeringPlatform for schema before the
            # version table exists; the first real service call records it.
            pass

    @staticmethod
    def schema() -> List[str]:
        return [
            """CREATE TABLE IF NOT EXISTS engineering_projects(
                 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL,
                 root_path TEXT NOT NULL, collection_name TEXT NOT NULL,
                 source_hash TEXT DEFAULT '', last_result TEXT DEFAULT '{}',
                 watch_enabled INTEGER DEFAULT 1, created_at TEXT, updated_at TEXT,
                 last_scan_at TEXT)""",
            "CREATE UNIQUE INDEX IF NOT EXISTS ux_engineering_project_path ON engineering_projects(user_id,root_path)",
            """CREATE TABLE IF NOT EXISTS execution_traces(
                 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL,
                 name TEXT, status TEXT, correlation_id TEXT, started_at TEXT,
                 finished_at TEXT, duration_ms REAL DEFAULT 0, metadata TEXT DEFAULT '{}')""",
            "CREATE INDEX IF NOT EXISTS ix_execution_trace_user ON execution_traces(user_id,started_at)",
            "CREATE INDEX IF NOT EXISTS ix_execution_trace_page ON execution_traces(user_id,started_at,id)",
            """CREATE TABLE IF NOT EXISTS execution_spans(
                 id TEXT PRIMARY KEY, trace_id TEXT NOT NULL, parent_id TEXT,
                 node_id TEXT, kind TEXT NOT NULL, name TEXT, status TEXT,
                 started_at TEXT, finished_at TEXT, duration_ms REAL DEFAULT 0,
                 input_data TEXT DEFAULT '{}', output_data TEXT DEFAULT '{}', error TEXT)""",
            "CREATE INDEX IF NOT EXISTS ix_execution_span_trace ON execution_spans(trace_id,started_at)",
            """CREATE TABLE IF NOT EXISTS workflow_debug_snapshots(
                 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, workflow_id TEXT NOT NULL,
                 run_id TEXT NOT NULL, node_id TEXT NOT NULL, sequence_no INTEGER,
                 status TEXT, input_data TEXT DEFAULT '{}', output_data TEXT DEFAULT '{}',
                 variables_before TEXT DEFAULT '{}', variables_after TEXT DEFAULT '{}',
                 breakpoint INTEGER DEFAULT 0, created_at TEXT)""",
            "CREATE INDEX IF NOT EXISTS ix_workflow_debug_run ON workflow_debug_snapshots(user_id,run_id,sequence_no)",
            """CREATE TABLE IF NOT EXISTS workflow_breakpoints(
                 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, workflow_id TEXT NOT NULL,
                 node_id TEXT NOT NULL, enabled INTEGER DEFAULT 1, condition_text TEXT DEFAULT '',
                 created_at TEXT, updated_at TEXT)""",
            "CREATE UNIQUE INDEX IF NOT EXISTS ux_workflow_breakpoint ON workflow_breakpoints(user_id,workflow_id,node_id)",
            """CREATE TABLE IF NOT EXISTS engineering_health_ignores(
                 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, issue_key TEXT NOT NULL,
                 reason TEXT, created_at TEXT)""",
            "CREATE UNIQUE INDEX IF NOT EXISTS ux_health_ignore ON engineering_health_ignores(user_id,issue_key)",
            """CREATE TABLE IF NOT EXISTS workspace_schema_versions(
                 component TEXT PRIMARY KEY, version INTEGER NOT NULL,
                 applied_at TEXT NOT NULL, detail TEXT DEFAULT '{}')""",
            """CREATE TABLE IF NOT EXISTS vault_secret_policies(
                 secret_id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
                 scope_type TEXT NOT NULL DEFAULT 'user', scope_id TEXT DEFAULT '',
                 share_mode TEXT NOT NULL DEFAULT 'private', expires_at TEXT,
                 last_used_at TEXT, updated_at TEXT)""",
            """CREATE TABLE IF NOT EXISTS engineering_error_knowledge(
                 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, fingerprint TEXT NOT NULL,
                 title TEXT NOT NULL, error_type TEXT, sample TEXT DEFAULT '{}',
                 occurrences INTEGER DEFAULT 1, resolved INTEGER DEFAULT 0,
                 resolution TEXT DEFAULT '', first_seen_at TEXT, last_seen_at TEXT)""",
            "CREATE UNIQUE INDEX IF NOT EXISTS ux_error_fingerprint ON engineering_error_knowledge(user_id,fingerprint)",
        ]

    def _project(self, uid: str, project_id: str) -> Optional[Dict[str, Any]]:
        rows = self.store.all("SELECT * FROM engineering_projects WHERE id = ? AND user_id = ? LIMIT 1", (project_id, uid))
        return rows[0] if rows else None

    def _create_backup(self, uid: str) -> Dict[str, Any]:
        root = Path(os.environ.get("API_WORKSPACE_DATA_DIR") or Path(__file__).resolve().parents[2]) / "backups"
        root.mkdir(mode=0o700, parents=True, exist_ok=True)
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        payload: Dict[str, Any] = {"format": "api-engineering-workspace-backup", "version": 3,
                                   "createdAt": now(), "tables": {}}
        for table in BACKUP_TABLES:
            try:
                rows = self.store.all("SELECT * FROM %s WHERE user_id = ?" % table, (uid,))
            except Exception:
                try:
                    rows = self.store.all("SELECT * FROM %s WHERE owner_id = ?" % table, (uid,))
                except Exception:
                    rows = []
            payload["tables"][table] = rows
        target = root / ("workspace-%s.json" % stamp)
        target.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        try:
            target.chmod(0o600)
        except OSError:
            pass
        return {"name": target.name, "path": str(target), "size": target.stat().st_size,
                "createdAt": payload["createdAt"], "encryptedSecretsOnly": True}

    def _scan_project(self, project: Dict[str, Any], force: bool = False) -> Dict[str, Any]:
        root = _safe_project_path(str(project.get("root_path") or ""))
        entries, source_hash, ignored = _project_inventory(root)
        previous = str(project.get("source_hash") or "")
        if not force and previous and previous == source_hash:
            result = json_value(project.get("last_result"), {})
            return {**result, "projectId": project["id"], "changed": False, "sourceHash": source_hash,
                    "message": "Source has not changed since the previous scan."}
        files, read_ignored = _read_project_files(entries)
        ignored += read_ignored
        result = scan_sources(files, str(project.get("collection_name") or project.get("name") or "Discovered APIs"))
        stamp = now()
        self.store.run(
            "UPDATE engineering_projects SET source_hash = ?, last_result = ?, last_scan_at = ?, updated_at = ? WHERE id = ?",
            (source_hash, json.dumps(result), stamp, stamp, project["id"]),
        )
        return {**result, "projectId": project["id"], "changed": source_hash != previous,
                "sourceHash": source_hash, "filesystemIgnored": ignored}

    # Trace explorer paging: keyset pagination (started_at DESC, id DESC) so "load more" never skips or
    # repeats rows while new traces keep arriving, plus server-side status filter and totals, so the
    # UI loads one page at a time instead of every trace.
    TRACE_ERROR_STATES = ("error", "errored", "failed", "failure", "fatal", "stopped", "interrupted", "timeout", "crashed")
    TRACE_OK_STATES = ("completed", "complete", "ok", "success", "succeeded", "passed", "done")

    @staticmethod
    def _trace_filters(uid: str, arg: Any) -> Tuple[List[str], List[Any]]:
        """Search filters shared by the page query and the per-status totals (totals follow the search)."""
        where, params = ["user_id = ?"], [uid]
        q = arg("q").strip().lower()
        if q:
            like = "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
            where.append("(LOWER(COALESCE(name,'')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(correlation_id,'')) LIKE ? ESCAPE '\\' OR id = ?)")
            params += [like, like, arg("q").strip()]
        method = arg("method").upper()
        if re.fullmatch(r"[A-Z]{3,7}", method or ""):
            where.append("name LIKE ?"); params.append(method + " %")
        try:
            min_ms = float(arg("minMs") or 0)
        except ValueError:
            min_ms = 0
        if min_ms > 0:
            where.append("duration_ms >= ?"); params.append(min_ms)
        since = arg("since")
        if since:
            # Stored stamps are local ISO with offset (now()); compare in the same form, whatever the client sent.
            try:
                parsed = datetime.fromisoformat(since.replace("Z", "+00:00"))
                if parsed.tzinfo is None:
                    parsed = parsed.replace(tzinfo=timezone.utc)
                where.append("started_at >= ?"); params.append(parsed.astimezone().isoformat(timespec="seconds"))
            except ValueError:
                pass
        return where, params

    def _trace_page(self, uid: str, qs: Dict[str, List[str]]) -> Dict[str, Any]:
        def arg(name: str, default: str = "") -> str:
            return str((qs.get(name) or [default])[0] or default)
        try:
            limit = max(1, min(200, int(arg("limit", "50"))))
        except ValueError:
            limit = 50
        status = arg("status").lower()
        err_in = ",".join("?" * len(self.TRACE_ERROR_STATES))
        ok_in = ",".join("?" * len(self.TRACE_OK_STATES))
        base, base_params = self._trace_filters(uid, arg)
        where, params = list(base), list(base_params)
        if status == "error":
            where.append("LOWER(COALESCE(status,'')) IN (%s)" % err_in); params += list(self.TRACE_ERROR_STATES)
        elif status in ("ok", "completed"):
            where.append("LOWER(COALESCE(status,'')) IN (%s)" % ok_in); params += list(self.TRACE_OK_STATES)
        cursor = arg("cursor")
        if "|" in cursor:
            started, trace_id = cursor.split("|", 1)
            where.append("(started_at < ? OR (started_at = ? AND id < ?))"); params += [started, started, trace_id]
        rows = self.store.all("SELECT * FROM execution_traces WHERE %s ORDER BY started_at DESC, id DESC LIMIT %d"
                              % (" AND ".join(where), limit + 1), tuple(params))
        has_more = len(rows) > limit
        rows = rows[:limit]
        for row in rows:
            row["metadata"] = json_value(row.get("metadata"), {})
        totals = self.store.all(
            "SELECT COUNT(*) AS total,"
            " SUM(CASE WHEN LOWER(COALESCE(status,'')) IN (%s) THEN 1 ELSE 0 END) AS errors,"
            " SUM(CASE WHEN LOWER(COALESCE(status,'')) IN (%s) THEN 1 ELSE 0 END) AS completed"
            " FROM execution_traces WHERE %s" % (err_in, ok_in, " AND ".join(base)),
            tuple(self.TRACE_ERROR_STATES) + tuple(self.TRACE_OK_STATES) + tuple(base_params))
        t = totals[0] if totals else {}
        last = rows[-1] if rows else None
        return {"ok": True, "traces": rows, "hasMore": has_more,
                "nextCursor": ("%s|%s" % (last.get("started_at") or "", last.get("id"))) if (last and has_more) else None,
                "counts": {"all": int(t.get("total") or 0), "error": int(t.get("errors") or 0), "ok": int(t.get("completed") or 0)}}

    def wait_for_debugger(self, uid: str, workflow_id: str, run_id: str, node_id: str,
                          timeout: float = 600.0) -> str:
        rows = self.store.all("SELECT enabled FROM workflow_breakpoints WHERE user_id = ? AND workflow_id = ? AND node_id = ? LIMIT 1",
                              (uid, workflow_id, node_id))
        should_pause = bool(rows and rows[0].get("enabled")) or DEBUG_MODES.get(run_id) == "step"
        if not should_pause:
            return "continue"
        deadline = time.monotonic() + timeout
        with DEBUG_CONDITION:
            DEBUG_COMMANDS.pop(run_id, None)
            while run_id not in DEBUG_COMMANDS and time.monotonic() < deadline:
                DEBUG_CONDITION.wait(timeout=min(1.0, max(0.0, deadline - time.monotonic())))
            action = DEBUG_COMMANDS.pop(run_id, "continue")
            DEBUG_MODES[run_id] = "step" if action in ("step-into", "step-over") else "continue"
            if action == "stop":
                DEBUG_MODES.pop(run_id, None)
            return action

    def health(self, uid: str) -> Dict[str, Any]:
        issues: List[Dict[str, Any]] = []
        projects = self.store.all("SELECT id,name,root_path,last_scan_at,source_hash FROM engineering_projects WHERE user_id = ?", (uid,))
        for project in projects:
            path = Path(str(project.get("root_path") or ""))
            if not path.is_dir():
                issues.append({"key": "project-missing:%s" % project["id"], "severity": "error", "category": "discovery",
                               "title": "Source project is unavailable", "detail": str(path), "action": "Open API Discovery"})
            elif not project.get("last_scan_at"):
                issues.append({"key": "project-unscanned:%s" % project["id"], "severity": "warning", "category": "discovery",
                               "title": "Source project has not been scanned", "detail": project["name"], "action": "Scan project"})
        secrets = self.store.all("SELECT id,name FROM vault_secrets WHERE user_id = ?", (uid,))
        duplicate_names = {row["name"] for row in secrets if sum(1 for item in secrets if item["name"] == row["name"]) > 1}
        for name in duplicate_names:
            issues.append({"key": "secret-duplicate:%s" % name, "severity": "warning", "category": "secrets",
                           "title": "Duplicate secret name", "detail": name, "action": "Open Secrets Vault"})
        try:
            flows = self.store.all("SELECT id,name,graph FROM flows WHERE user_id = ?", (uid,))
        except Exception:
            flows = []
        for flow in flows:
            graph = json_value(flow.get("graph"), {})
            nodes = {str(node.get("id")) for node in graph.get("nodes", []) if isinstance(node, dict)}
            broken = [edge for edge in graph.get("edges", []) if isinstance(edge, dict) and
                      (str(edge.get("from") or edge.get("source")) not in nodes or str(edge.get("to") or edge.get("target")) not in nodes)]
            if broken:
                issues.append({"key": "flow-dangling:%s" % flow["id"], "severity": "error", "category": "workflow",
                               "title": "Workflow contains dangling connections", "detail": "%s · %d edge(s)" % (flow["name"], len(broken)),
                               "action": "Open workflow"})
        ignored = {row["issue_key"] for row in self.store.all("SELECT issue_key FROM engineering_health_ignores WHERE user_id = ?", (uid,))}
        for issue in issues:
            issue["ignored"] = issue["key"] in ignored
        active = [issue for issue in issues if not issue["ignored"]]
        return {"issues": issues, "summary": {"errors": sum(i["severity"] == "error" for i in active),
                "warnings": sum(i["severity"] == "warning" for i in active), "healthy": not active}}

    def lineage(self, uid: str, variable: str = "") -> Dict[str, Any]:
        definitions: List[Dict[str, Any]] = []
        usages: List[Dict[str, Any]] = []
        try:
            environments = self.store.all("SELECT id,name,data FROM environments WHERE user_id = ?", (uid,))
        except Exception:
            environments = []
        for environment in environments:
            data = json_value(environment.get("data"), {})
            values = data.get("variables", data if isinstance(data, list) else [])
            if isinstance(values, dict):
                values = [{"k": key, "v": value} for key, value in values.items()]
            for item in values if isinstance(values, list) else []:
                if not isinstance(item, dict):
                    continue
                name = str(item.get("k") or item.get("key") or "")
                if variable and name != variable:
                    continue
                definitions.append({"name": name, "scope": "environment", "owner": environment.get("name"),
                                    "secret": bool(SECRET_NAME.search(name)), "value": "***" if SECRET_NAME.search(name) else item.get("v", item.get("value", ""))})
        try:
            requests = self.store.all("SELECT id,name,url,body FROM requests WHERE user_id = ?", (uid,))
        except Exception:
            requests = []
        for request in requests:
            text = "%s\n%s" % (request.get("url") or "", request.get("body") or "")
            for name in sorted(set(VARIABLE.findall(text))):
                if not variable or name == variable:
                    usages.append({"name": name, "scope": "request", "owner": request.get("name"), "resourceId": request.get("id")})
        names = sorted({item["name"] for item in definitions + usages if item["name"]})
        return {"variable": variable, "variables": names, "definitions": definitions, "usages": usages,
                "unresolved": sorted(name for name in {item["name"] for item in usages} if name not in {item["name"] for item in definitions})}

    def get(self, route: str, qs: Dict[str, List[str]], uid: str) -> Optional[Tuple[Dict[str, Any], int]]:
        if route == "/api/engineering/projects":
            rows = self.store.all("SELECT id,name,root_path,collection_name,watch_enabled,last_scan_at,created_at,updated_at FROM engineering_projects WHERE user_id = ? ORDER BY updated_at DESC", (uid,))
            return ({"ok": True, "projects": rows}, 200)
        if route == "/api/engineering/health":
            return ({"ok": True, **self.health(uid)}, 200)
        if route == "/api/engineering/lineage":
            variable = (qs.get("variable") or [""])[0]
            return ({"ok": True, **self.lineage(uid, variable)}, 200)
        if route == "/api/engineering/traces":
            return (self._trace_page(uid, qs), 200)
        if route == "/api/engineering/traces/detail":
            trace_id = str((qs.get("id") or [""])[0])
            rows = self.store.all("SELECT * FROM execution_traces WHERE id = ? AND user_id = ?", (trace_id, uid))
            if not rows:
                return ({"ok": False, "error": "Trace not found."}, 404)
            trace = rows[0]
            trace["metadata"] = json_value(trace.get("metadata"), {})
            spans = self.store.all("SELECT * FROM execution_spans WHERE trace_id = ? ORDER BY started_at, id", (trace_id,))
            for span in spans:
                span["input"] = json_value(span.pop("input_data", None), {})
                span["output"] = json_value(span.pop("output_data", None), {})
            exchange = next((sp for sp in spans if sp.get("kind") == "exchange"), None)
            return ({"ok": True, "trace": trace, "spans": [sp for sp in spans if sp.get("kind") != "exchange"],
                     "exchange": {"request": exchange["input"], "response": exchange["output"]} if exchange else None}, 200)
        if route == "/api/engineering/migrations":
            rows = self.store.all("SELECT component,version,applied_at,detail FROM workspace_schema_versions ORDER BY component")
            for row in rows:
                row["detail"] = json_value(row.get("detail"), {})
            return ({"ok": True, "currentVersion": 5, "migrations": rows}, 200)
        if route == "/api/engineering/debug/recoverable":
            rows = self.store.all(
                "SELECT r.id,r.collection_name,r.started_at,r.total,r.ok_count,r.fail_count,r.config,"
                "(SELECT node_id FROM workflow_debug_snapshots s WHERE s.run_id=r.id AND s.user_id=r.user_id ORDER BY sequence_no DESC LIMIT 1) AS last_node_id,"
                "(SELECT status FROM workflow_debug_snapshots s WHERE s.run_id=r.id AND s.user_id=r.user_id ORDER BY sequence_no DESC LIMIT 1) AS last_status "
                "FROM runs r WHERE r.user_id = ? AND r.finished_at IS NULL ORDER BY r.started_at DESC LIMIT 50", (uid,))
            for row in rows:
                row["config"] = json_value(row.get("config"), {})
            return ({"ok": True, "runs": rows}, 200)
        if route == "/api/engineering/errors" and wants_page(qs):
            # Paged + searchable (Error knowledge base list, "Find in Error knowledge" from a trace).
            where, params = ["user_id = ?"], [uid]
            q = arg(qs, "q").strip()
            if q:
                where.append("(LOWER(COALESCE(title,'')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(sample,'')) LIKE ? ESCAPE '\\')")
                params += [like(q), like(q)]
            base, base_params = list(where), list(params)
            state = arg(qs, "state")
            if state in ("open", "resolved"):
                where.append("resolved = ?"); params.append(1 if state == "resolved" else 0)
            page = keyset_page(self.store, "engineering_error_knowledge", where, params, qs, "last_seen_at",
                               decode=lambda row: row.__setitem__("sample", json_value(row.get("sample"), {})))
            totals = self.store.all("SELECT COUNT(*) AS total, SUM(CASE WHEN resolved = 1 THEN 1 ELSE 0 END) AS resolved"
                                    " FROM engineering_error_knowledge WHERE " + " AND ".join(base), tuple(base_params))
            t = totals[0] if totals else {}
            total, resolved = int(t.get("total") or 0), int(t.get("resolved") or 0)
            return ({"ok": True, "errors": page["items"], "hasMore": page["hasMore"], "nextCursor": page["nextCursor"],
                     "counts": {"all": total, "open": total - resolved, "resolved": resolved}}, 200)
        if route == "/api/engineering/errors":
            rows = self.store.all("SELECT * FROM engineering_error_knowledge WHERE user_id = ? ORDER BY resolved,last_seen_at DESC LIMIT 300", (uid,))
            for row in rows:
                row["sample"] = json_value(row.get("sample"), {})
            return ({"ok": True, "errors": rows}, 200)
        if route == "/api/engineering/plugins":
            root = Path(__file__).resolve().parents[2] / "plugins"
            return ({"ok": True, "plugins": list_plugins(root),
                     "extensionPoints": ["panels", "authTypes", "workflowNodes", "snippetGenerators", "importers", "exporters"],
                     "executionPolicy": "declarative-only"}, 200)
        if route == "/api/engineering/backups":
            root = Path(os.environ.get("API_WORKSPACE_DATA_DIR") or Path(__file__).resolve().parents[2]) / "backups"
            backups = [{"name": path.name, "path": str(path), "size": path.stat().st_size,
                        "modifiedAt": datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat()}
                       for path in sorted(root.glob("workspace-*.json"), reverse=True)[:50]] if root.exists() else []
            return ({"ok": True, "backups": backups}, 200)
        if route == "/api/engineering/debug/snapshots":
            run_id = (qs.get("runId") or [""])[0]
            rows = self.store.all("SELECT * FROM workflow_debug_snapshots WHERE user_id = ? AND run_id = ? ORDER BY sequence_no", (uid, run_id)) if run_id else []
            for row in rows:
                for key in ("input_data", "output_data", "variables_before", "variables_after"):
                    row[key] = json_value(row.get(key), {})
            return ({"ok": True, "snapshots": rows}, 200)
        if route == "/api/engineering/debug/breakpoints":
            workflow_id = (qs.get("workflowId") or [""])[0]
            rows = self.store.all("SELECT * FROM workflow_breakpoints WHERE user_id = ? AND workflow_id = ? ORDER BY node_id", (uid, workflow_id)) if workflow_id else []
            return ({"ok": True, "breakpoints": rows}, 200)
        return None

    def post(self, route: str, data: Dict[str, Any], uid: str) -> Optional[Tuple[Dict[str, Any], int]]:
        if route == "/api/engineering/projects":
            if data.get("delete"):
                self.store.run("DELETE FROM engineering_projects WHERE id = ? AND user_id = ?", (data["delete"], uid))
                return ({"ok": True}, 200)
            try:
                root = _safe_project_path(str(data.get("rootPath") or ""))
            except ValueError as exc:
                return ({"ok": False, "error": str(exc), "fields": {"rootPath": str(exc)}}, 400)
            project_id = str(data.get("id") or uuid.uuid4().hex)
            stamp = now()
            existing = self.store.all("SELECT id,created_at FROM engineering_projects WHERE user_id = ? AND root_path = ? LIMIT 1", (uid, str(root)))
            if existing:
                project_id = existing[0]["id"]
            row = {"id": project_id, "user_id": uid, "name": str(data.get("name") or root.name), "root_path": str(root),
                   "collection_name": str(data.get("collectionName") or data.get("name") or root.name),
                   "watch_enabled": 1 if data.get("watch", True) else 0, "updated_at": stamp}
            if not existing:
                row.update({"source_hash": "", "last_result": "{}", "created_at": stamp})
            self.store.upsert("engineering_projects", "id", row)
            return ({"ok": True, "project": {**row, "rootPath": str(root)}}, 200)
        if route == "/api/engineering/projects/scan":
            project = self._project(uid, str(data.get("projectId") or ""))
            if not project:
                return ({"ok": False, "error": "Registered source project was not found."}, 404)
            try:
                return ({"ok": True, **self._scan_project(project, bool(data.get("force")))}, 200)
            except (OSError, ValueError) as exc:
                return ({"ok": False, "error": str(exc)}, 400)
        if route == "/api/engineering/projects/watch":
            projects = self.store.all("SELECT * FROM engineering_projects WHERE user_id = ? AND watch_enabled = 1", (uid,))
            results = []
            for project in projects:
                try:
                    result = self._scan_project(project, False)
                    results.append({"projectId": project["id"], "name": project["name"], "changed": result.get("changed"),
                                    "endpoints": len(result.get("endpoints") or []), "result": result if result.get("changed") else None})
                except (OSError, ValueError) as exc:
                    results.append({"projectId": project["id"], "name": project["name"], "error": str(exc)})
            return ({"ok": True, "projects": results}, 200)
        if route == "/api/engineering/health/ignore":
            key = str(data.get("key") or "").strip()
            if not key:
                return ({"ok": False, "error": "Issue key is required."}, 400)
            if data.get("restore"):
                self.store.run("DELETE FROM engineering_health_ignores WHERE user_id = ? AND issue_key = ?", (uid, key))
            else:
                self.store.upsert("engineering_health_ignores", "id", {"id": hashlib.sha256((uid + key).encode()).hexdigest(),
                    "user_id": uid, "issue_key": key, "reason": str(data.get("reason") or "User ignored"), "created_at": now()})
            return ({"ok": True}, 200)
        if route == "/api/engineering/backups":
            try:
                backup = self._create_backup(uid)
            except OSError as exc:
                return ({"ok": False, "error": "Backup could not be written: %s" % exc}, 500)
            return ({"ok": True, "backup": backup}, 200)
        if route == "/api/engineering/traces/prune":
            # Every Send creates a trace; let the user cap the store. Spans go with their trace.
            days = data.get("olderThanDays")
            params: List[Any] = [uid]
            cond = "user_id = ?"
            if days not in (None, "", "all"):
                try:
                    days = max(0, int(days))
                except (TypeError, ValueError):
                    return ({"ok": False, "error": "olderThanDays must be a number of days or 'all'."}, 400)
                cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).astimezone().isoformat(timespec="seconds")
                cond += " AND started_at < ?"; params.append(cutoff)
            before = self.store.all("SELECT COUNT(*) AS n FROM execution_traces WHERE " + cond, tuple(params))
            self.store.run("DELETE FROM execution_spans WHERE trace_id IN (SELECT id FROM execution_traces WHERE %s)" % cond, tuple(params))
            self.store.run("DELETE FROM execution_traces WHERE " + cond, tuple(params))
            return ({"ok": True, "deleted": int((before[0] if before else {}).get("n") or 0)}, 200)
        if route == "/api/engineering/traces":
            trace_id = str(data.get("id") or uuid.uuid4().hex)
            spans = data.get("spans") if isinstance(data.get("spans"), list) else []
            stamp = now()
            durations = [float(span.get("durationMs") or 0) for span in spans if isinstance(span, dict)]
            self.store.upsert("execution_traces", "id", {"id": trace_id, "user_id": uid, "kind": str(data.get("kind") or "request"),
                "name": str(data.get("name") or "Execution"), "status": str(data.get("status") or "completed"),
                "correlation_id": str(data.get("correlationId") or trace_id), "started_at": str(data.get("startedAt") or stamp),
                "finished_at": str(data.get("finishedAt") or stamp), "duration_ms": float(data.get("durationMs") or sum(durations)),
                "metadata": json.dumps(data.get("metadata") if isinstance(data.get("metadata"), dict) else {})})
            for index, span in enumerate(spans):
                if not isinstance(span, dict):
                    continue
                self.store.upsert("execution_spans", "id", {"id": str(span.get("id") or uuid.uuid4().hex), "trace_id": trace_id,
                    "parent_id": span.get("parentId"), "node_id": span.get("nodeId"), "kind": str(span.get("kind") or "step"),
                    "name": str(span.get("name") or "Step %d" % (index + 1)), "status": str(span.get("status") or "completed"),
                    "started_at": str(span.get("startedAt") or stamp), "finished_at": str(span.get("finishedAt") or stamp),
                    "duration_ms": float(span.get("durationMs") or 0), "input_data": json.dumps(span.get("input") or {}),
                    "output_data": json.dumps(span.get("output") or {}), "error": str(span.get("error") or "")})
            return ({"ok": True, "traceId": trace_id}, 200)
        if route == "/api/engineering/errors":
            if data.get("resolve"):
                self.store.run("UPDATE engineering_error_knowledge SET resolved = 1, resolution = ?, last_seen_at = ? WHERE id = ? AND user_id = ?",
                               (str(data.get("resolution") or "Resolved"), now(), data["resolve"], uid))
                return ({"ok": True}, 200)
            title = str(data.get("title") or data.get("error") or "Unknown error").strip()[:500]
            normalized = re.sub(r"\b(?:[0-9a-f]{8,}|\d{3,})\b", "#", title.lower())
            fingerprint = hashlib.sha256((str(data.get("type") or "error") + ":" + normalized).encode()).hexdigest()
            existing = self.store.all("SELECT id,occurrences,first_seen_at FROM engineering_error_knowledge WHERE user_id = ? AND fingerprint = ? LIMIT 1", (uid, fingerprint))
            stamp = now(); error_id = existing[0]["id"] if existing else uuid.uuid4().hex
            row = {"id": error_id, "user_id": uid, "fingerprint": fingerprint, "title": title,
                   "error_type": str(data.get("type") or "runtime"),
                   "sample": json.dumps({key: value for key, value in (data.get("sample") or {}).items()
                                         if not SECRET_NAME.search(str(key))}),
                   "occurrences": int(existing[0].get("occurrences") or 0) + 1 if existing else 1,
                   "resolved": 0, "last_seen_at": stamp}
            if not existing:
                row["first_seen_at"] = stamp
            self.store.upsert("engineering_error_knowledge", "id", row)
            return ({"ok": True, "id": error_id, "fingerprint": fingerprint, "occurrences": row["occurrences"]}, 200)
        if route == "/api/engineering/plugins/validate":
            manifest = data.get("manifest")
            errors = validate_manifest(manifest)
            return ({"ok": not errors, "valid": not errors, "errors": errors,
                     "sandbox": "declarative", "permissions": (manifest or {}).get("permissions", [])}, 200 if not errors else 400)
        if route == "/api/engineering/debug/snapshot":
            required = [key for key in ("workflowId", "runId", "nodeId") if not str(data.get(key) or "").strip()]
            if required:
                return ({"ok": False, "error": "Workflow, run and node are required.", "fields": {key: "Required." for key in required}}, 400)
            snapshot_id = str(data.get("id") or uuid.uuid4().hex)
            sequence = int(data.get("sequence") or len(self.store.all("SELECT id FROM workflow_debug_snapshots WHERE user_id = ? AND run_id = ?", (uid, data["runId"]))) + 1)
            self.store.upsert("workflow_debug_snapshots", "id", {"id": snapshot_id, "user_id": uid,
                "workflow_id": str(data["workflowId"]), "run_id": str(data["runId"]), "node_id": str(data["nodeId"]),
                "sequence_no": sequence, "status": str(data.get("status") or "paused"), "input_data": json.dumps(data.get("input") or {}),
                "output_data": json.dumps(data.get("output") or {}), "variables_before": json.dumps(data.get("variablesBefore") or {}),
                "variables_after": json.dumps(data.get("variablesAfter") or {}), "breakpoint": 1 if data.get("breakpoint") else 0,
                "created_at": now()})
            return ({"ok": True, "snapshotId": snapshot_id, "sequence": sequence}, 200)
        if route == "/api/engineering/debug/control":
            action = str(data.get("action") or "")
            if action not in ("step-into", "step-over", "continue", "stop", "replay", "resume"):
                return ({"ok": False, "error": "Unsupported debugger action."}, 400)
            run_id, node_id = str(data.get("runId") or ""), str(data.get("nodeId") or "")
            rows = self.store.all("SELECT * FROM workflow_debug_snapshots WHERE user_id = ? AND run_id = ? AND (? = '' OR node_id = ?) ORDER BY sequence_no DESC LIMIT 1", (uid, run_id, node_id, node_id))
            if action in ("replay", "resume") and not rows:
                return ({"ok": False, "error": "No saved snapshot is available for this node."}, 404)
            snapshot = rows[0] if rows else None
            if snapshot:
                for key in ("input_data", "output_data", "variables_before", "variables_after"):
                    snapshot[key] = json_value(snapshot.get(key), {})
            with DEBUG_CONDITION:
                DEBUG_COMMANDS[run_id] = action
                DEBUG_CONDITION.notify_all()
            return ({"ok": True, "action": action, "runId": run_id, "nodeId": node_id,
                     "snapshot": snapshot, "instruction": "Execution engine accepted debugger control."}, 200)
        if route == "/api/engineering/debug/breakpoint":
            workflow_id, node_id = str(data.get("workflowId") or ""), str(data.get("nodeId") or "")
            if not workflow_id or not node_id:
                return ({"ok": False, "error": "Workflow ID and node ID are required."}, 400)
            if data.get("delete") or data.get("enabled") is False:
                self.store.run("DELETE FROM workflow_breakpoints WHERE user_id = ? AND workflow_id = ? AND node_id = ?", (uid, workflow_id, node_id))
                return ({"ok": True, "enabled": False}, 200)
            breakpoint_id = hashlib.sha256((uid + workflow_id + node_id).encode()).hexdigest()
            self.store.upsert("workflow_breakpoints", "id", {"id": breakpoint_id, "user_id": uid,
                "workflow_id": workflow_id, "node_id": node_id, "enabled": 1,
                "condition_text": str(data.get("condition") or ""), "created_at": now(), "updated_at": now()})
            return ({"ok": True, "enabled": True, "id": breakpoint_id}, 200)
        if route == "/api/engineering/profiler/analyze":
            samples = data.get("samples") if isinstance(data.get("samples"), list) else []
            numbers = [float(item.get("durationMs") if isinstance(item, dict) else item) for item in samples]
            statuses = [int(item.get("status") or 0) for item in samples if isinstance(item, dict)]
            if not numbers:
                return ({"ok": False, "error": "Add at least one latency sample."}, 400)
            return ({"ok": True, "count": len(numbers), "min": min(numbers), "max": max(numbers),
                     "mean": round(sum(numbers) / len(numbers), 3), "p50": percentile(numbers, .5),
                     "p90": percentile(numbers, .9), "p95": percentile(numbers, .95), "p99": percentile(numbers, .99),
                     "errors": sum(status >= 400 for status in statuses),
                     "safety": "Load generation is not performed by this endpoint; it only analyzes supplied samples."}, 200)
        if route == "/api/engineering/environment/resolve":
            environments = data.get("environments") if isinstance(data.get("environments"), dict) else {}
            active = str(data.get("active") or "")
            if not active or active not in environments:
                return ({"ok": False, "error": "Select an existing active environment."}, 400)
            resolved: Dict[str, Any] = {}
            chain, seen, current = [], set(), active
            while current:
                if current in seen:
                    return ({"ok": False, "error": "Environment inheritance contains a cycle: %s" % current}, 409)
                seen.add(current); chain.insert(0, current)
                item = environments.get(current)
                if isinstance(item, list):
                    values, parent = item, ""
                elif isinstance(item, dict):
                    values, parent = item.get("variables") or [], str(item.get("parent") or "")
                else:
                    values, parent = [], ""
                for variable in values:
                    if isinstance(variable, dict) and variable.get("on", True):
                        key = str(variable.get("k") or variable.get("key") or "")
                        if key:
                            value = variable.get("v", variable.get("value", ""))
                            resolved[key] = "***" if SECRET_NAME.search(key) and not data.get("includeSecrets") else value
                current = parent
            return ({"ok": True, "active": active, "chain": chain, "variables": resolved}, 200)
        return None
