"""Backend services for the Engineering Center.

The legacy HTTP handler delegates the new feature family here.  Keeping the
logic independent of BaseHTTPRequestHandler makes it testable and is also a
small, deliberate step toward removing the compatibility monolith.
"""

from __future__ import annotations

import base64
import csv
import hashlib
import io
import json
import os
import re
import secrets
import socket
import ssl
import threading
import uuid
from datetime import datetime, timezone
from http.cookies import SimpleCookie
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Tuple
from urllib.parse import urlencode
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

from .discovery import scan_sources
from . import protocols
from .paging import keyset_page, wants_page
from .contract_tests import scripts_for as contract_scripts_for
from .integrations import EngineeringIntegrations
from .platform import EngineeringPlatform



_SCAN_JOBS: Dict[str, Dict[str, Any]] = {}
_SCAN_JOBS_LOCK = threading.Lock()

def _scan_job_snapshot(job_id: str, uid: str) -> Optional[Dict[str, Any]]:
    with _SCAN_JOBS_LOCK:
        job = _SCAN_JOBS.get(job_id)
        if not job or job.get("uid") != uid:
            return None
        return dict(job)

SENSITIVE = re.compile(
    r"(authorization|api[-_]?key|token|secret|password|passwd|cookie|session|client[-_]?secret)",
    re.I,
)


def _now() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def validate_json_schema(schema: Dict[str, Any], value: Any, path: str = "$") -> List[Dict[str, str]]:
    """Small dependency-free JSON Schema validator for live contract checks.

    It intentionally covers the structural keywords used by generated API
    schemas; teams needing the complete 2020-12 vocabulary can still install
    jsonschema without changing the HTTP contract.
    """
    errors: List[Dict[str, str]] = []
    expected = schema.get("type")
    kinds = {
        "object": lambda item: isinstance(item, dict),
        "array": lambda item: isinstance(item, list),
        "string": lambda item: isinstance(item, str),
        "integer": lambda item: isinstance(item, int) and not isinstance(item, bool),
        "number": lambda item: isinstance(item, (int, float)) and not isinstance(item, bool),
        "boolean": lambda item: isinstance(item, bool),
        "null": lambda item: item is None,
    }
    allowed = expected if isinstance(expected, list) else [expected] if expected else []
    if allowed and not any(kind in kinds and kinds[kind](value) for kind in allowed):
        errors.append({"path": path, "keyword": "type", "message": "Expected %s." % " or ".join(map(str, allowed))})
        return errors
    if "enum" in schema and value not in schema.get("enum", []):
        errors.append({"path": path, "keyword": "enum", "message": "Value is not in the allowed set."})
    if isinstance(value, dict):
        required = schema.get("required") if isinstance(schema.get("required"), list) else []
        for key in required:
            if key not in value:
                errors.append({"path": "%s.%s" % (path, key), "keyword": "required", "message": "Required property is missing."})
        properties = schema.get("properties") if isinstance(schema.get("properties"), dict) else {}
        for key, item in value.items():
            child = properties.get(key)
            if isinstance(child, dict):
                errors.extend(validate_json_schema(child, item, "%s.%s" % (path, key)))
            elif schema.get("additionalProperties") is False:
                errors.append({"path": "%s.%s" % (path, key), "keyword": "additionalProperties", "message": "Unexpected property."})
    if isinstance(value, list) and isinstance(schema.get("items"), dict):
        for index, item in enumerate(value):
            errors.extend(validate_json_schema(schema["items"], item, "%s[%d]" % (path, index)))
    if isinstance(value, str):
        if isinstance(schema.get("minLength"), int) and len(value) < schema["minLength"]:
            errors.append({"path": path, "keyword": "minLength", "message": "String is too short."})
        if isinstance(schema.get("maxLength"), int) and len(value) > schema["maxLength"]:
            errors.append({"path": path, "keyword": "maxLength", "message": "String is too long."})
        if schema.get("pattern"):
            try:
                if not re.search(str(schema["pattern"]), value):
                    errors.append({"path": path, "keyword": "pattern", "message": "String does not match the required pattern."})
            except re.error:
                errors.append({"path": path, "keyword": "pattern", "message": "Schema contains an invalid regular expression."})
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if isinstance(schema.get("minimum"), (int, float)) and value < schema["minimum"]:
            errors.append({"path": path, "keyword": "minimum", "message": "Number is below the minimum."})
        if isinstance(schema.get("maximum"), (int, float)) and value > schema["maximum"]:
            errors.append({"path": path, "keyword": "maximum", "message": "Number exceeds the maximum."})
    return errors


def _json(value: Any, fallback: Any) -> Any:
    if isinstance(value, (dict, list)):
        return value
    try:
        return json.loads(value or "")
    except (TypeError, ValueError):
        return fallback


def redact(value: Any, key: str = "") -> Any:
    """Recursively mask credentials before content is sent to an AI provider."""
    if SENSITIVE.search(str(key)):
        text = "" if value is None else str(value)
        return "***REDACTED***" if text else text
    if isinstance(value, dict):
        return {k: redact(v, str(k)) for k, v in value.items()}
    if isinstance(value, list):
        return [redact(v, key) for v in value]
    if isinstance(value, str):
        value = re.sub(r"(?i)bearer\s+[A-Za-z0-9._~+/-]+=*", "Bearer ***REDACTED***", value)
        value = re.sub(r"(?i)(password|token|secret|api[_-]?key)\s*[:=]\s*([^\s,&;]+)", r"\1=***REDACTED***", value)
    return value


def structural_diff(before: Any, after: Any, path: str = "$") -> List[Dict[str, Any]]:
    changes: List[Dict[str, Any]] = []
    if type(before) is not type(after):
        return [{"path": path, "kind": "type", "before": type(before).__name__, "after": type(after).__name__, "breaking": True}]
    if isinstance(before, dict):
        for key in sorted(set(before) | set(after)):
            child = "%s.%s" % (path, key)
            if key not in after:
                changes.append({"path": child, "kind": "removed", "before": before[key], "breaking": True})
            elif key not in before:
                changes.append({"path": child, "kind": "added", "after": after[key], "breaking": False})
            else:
                changes.extend(structural_diff(before[key], after[key], child))
    elif isinstance(before, list):
        for index in range(max(len(before), len(after))):
            child = "%s[%d]" % (path, index)
            if index >= len(after):
                changes.append({"path": child, "kind": "removed", "before": before[index], "breaking": True})
            elif index >= len(before):
                changes.append({"path": child, "kind": "added", "after": after[index], "breaking": False})
            else:
                changes.extend(structural_diff(before[index], after[index], child))
    elif before != after:
        changes.append({"path": path, "kind": "changed", "before": before, "after": after, "breaking": False})
    return changes


def schema_diff(before: Dict[str, Any], after: Dict[str, Any]) -> List[Dict[str, Any]]:
    """OpenAPI/JSON-Schema aware compatibility diff."""
    changes = structural_diff(before, after)
    # V73: a changed "type" breaks clients (string -> integer, object -> array…); widening to a list of types
    # that still contains the old one does not. The element-by-element "required[n]" noise is replaced by
    # the required-added / required-removed entries below.
    for change in changes:
        if change.get("kind") in ("changed", "type") and str(change.get("path", "")).endswith(".type"):
            def at(doc, path):
                for key in str(path).lstrip("$.").split("."):
                    doc = doc.get(key) if isinstance(doc, dict) else None
                return doc
            old, new = at(before, change["path"]), at(after, change["path"])
            change["before"], change["after"] = old, new
            change["kind"] = "type-changed"
            change["breaking"] = not (isinstance(new, list) and old in new)
    changes = [c for c in changes if not str(c.get("path", "")).startswith("$.required[")]
    old_required = set(before.get("required") or [])
    new_required = set(after.get("required") or [])
    for name in sorted(new_required - old_required):
        changes.append({"path": "$.required", "kind": "required-added", "field": name, "breaking": True})
    for name in sorted(old_required - new_required):
        changes.append({"path": "$.required", "kind": "required-removed", "field": name, "breaking": False})
    old_props = before.get("properties") or {}
    new_props = after.get("properties") or {}
    for name in sorted(set(old_props) & set(new_props)):
        old_enum = set(old_props[name].get("enum") or []) if isinstance(old_props[name], dict) else set()
        new_enum = set(new_props[name].get("enum") or []) if isinstance(new_props[name], dict) else set()
        if old_enum and new_enum and not old_enum.issubset(new_enum):
            changes.append({"path": "$.properties.%s.enum" % name, "kind": "enum-narrowed", "breaking": True})
    return changes


def openapi_diff(before: Dict[str, Any], after: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Classify endpoint and component changes without reducing OpenAPI to raw JSON diff."""
    changes: List[Dict[str, Any]] = []
    old_paths, new_paths = before.get("paths") or {}, after.get("paths") or {}
    methods = {"get", "post", "put", "patch", "delete", "head", "options", "trace"}
    for path in sorted(set(old_paths) | set(new_paths)):
        if path not in new_paths:
            changes.append({"path": path, "kind": "endpoint-removed", "breaking": True})
            continue
        if path not in old_paths:
            changes.append({"path": path, "kind": "endpoint-added", "breaking": False})
            continue
        old_ops, new_ops = old_paths[path] or {}, new_paths[path] or {}
        for method in sorted((set(old_ops) | set(new_ops)) & methods):
            location = "%s %s" % (method.upper(), path)
            if method not in new_ops:
                changes.append({"path": location, "kind": "operation-removed", "breaking": True})
            elif method not in old_ops:
                changes.append({"path": location, "kind": "operation-added", "breaking": False})
            else:
                old_parameters = {(p.get("in"), p.get("name")): p for p in old_ops[method].get("parameters", []) if isinstance(p, dict)}
                new_parameters = {(p.get("in"), p.get("name")): p for p in new_ops[method].get("parameters", []) if isinstance(p, dict)}
                for key in sorted(set(old_parameters) - set(new_parameters), key=str):
                    changes.append({"path": location, "kind": "parameter-removed", "parameter": key[1], "in": key[0], "breaking": True})
                for key in sorted(set(new_parameters) - set(old_parameters), key=str):
                    changes.append({"path": location, "kind": "required-parameter-added" if new_parameters[key].get("required") else "parameter-added",
                                    "parameter": key[1], "in": key[0], "breaking": bool(new_parameters[key].get("required"))})
                old_responses, new_responses = old_ops[method].get("responses") or {}, new_ops[method].get("responses") or {}
                for status in sorted(set(old_responses) - set(new_responses)):
                    changes.append({"path": location, "kind": "response-removed", "status": status, "breaking": True})
    old_schemas = ((before.get("components") or {}).get("schemas") or {})
    new_schemas = ((after.get("components") or {}).get("schemas") or {})
    for name in sorted(set(old_schemas) | set(new_schemas)):
        if name not in new_schemas:
            changes.append({"path": "#/components/schemas/%s" % name, "kind": "schema-removed", "breaking": True})
        elif name not in old_schemas:
            changes.append({"path": "#/components/schemas/%s" % name, "kind": "schema-added", "breaking": False})
        else:
            changes.extend({**item, "path": "#/components/schemas/%s%s" % (name, item["path"][1:])}
                           for item in schema_diff(old_schemas[name], new_schemas[name]))
    return changes


def assertion_code(assertions: Iterable[Dict[str, Any]]) -> str:
    lines: List[str] = []
    for item in assertions:
        kind = item.get("kind")
        expected = item.get("expected")
        path = str(item.get("path") or "").strip()
        label = str(item.get("label") or kind or "Assertion").replace("'", "\\'")
        if kind == "status":
            expr = "pm.response.to.have.status(%d);" % int(expected or 200)
        elif kind == "latency":
            expr = "pm.expect(pm.response.responseTime).to.be.below(%d);" % int(expected or 1000)
        elif kind == "header":
            expr = "pm.expect(pm.response.headers.get(%s)).to.eql(%s);" % (json.dumps(path), json.dumps(str(expected)))
        elif kind == "json-exists":
            expr = "pm.expect(pm.response.json()).to.have.nested.property(%s);" % json.dumps(path)
        else:
            expr = "pm.expect(pm.response.json()).to.have.nested.property(%s, %s);" % (json.dumps(path), json.dumps(expected))
        lines.append("pm.test('%s', function () { %s });" % (label, expr))
    return "\n".join(lines)


def parse_runner_data(text: str, fmt: str) -> List[Dict[str, Any]]:
    if fmt == "json":
        data = json.loads(text or "[]")
        if isinstance(data, dict):
            data = [data]
        if not isinstance(data, list) or any(not isinstance(row, dict) for row in data):
            raise ValueError("Runner JSON must be an object or an array of objects.")
        return data[:5000]
    delimiter = "\t" if fmt == "tsv" else ","
    return [dict(row) for _, row in zip(range(5000), csv.DictReader(io.StringIO(text or ""), delimiter=delimiter))]


class EngineeringService:
    def __init__(self, store: Any):
        self.store = store
        self.platform = EngineeringPlatform(store)
        self.integrations = EngineeringIntegrations(store)

    @staticmethod
    def schema() -> List[str]:
        return [
            """CREATE TABLE IF NOT EXISTS vault_secrets(
                 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL,
                 cipher_text TEXT NOT NULL, created_at TEXT, updated_at TEXT)""",
            "CREATE UNIQUE INDEX IF NOT EXISTS ux_vault_secret_name ON vault_secrets(user_id, name)",
            """CREATE TABLE IF NOT EXISTS cookie_jar(
                 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, domain TEXT NOT NULL,
                 path TEXT DEFAULT '/', name TEXT NOT NULL, value TEXT DEFAULT '',
                 secure INTEGER DEFAULT 0, http_only INTEGER DEFAULT 0,
                 expires_at TEXT, created_at TEXT, updated_at TEXT)""",
            "CREATE INDEX IF NOT EXISTS ix_cookie_jar_user_domain ON cookie_jar(user_id, domain, path)",
            """CREATE TABLE IF NOT EXISTS workspace_members(
                 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, username TEXT NOT NULL,
                 role TEXT NOT NULL DEFAULT 'viewer', status TEXT NOT NULL DEFAULT 'invited',
                 created_at TEXT, updated_at TEXT)""",
            "CREATE UNIQUE INDEX IF NOT EXISTS ux_workspace_member ON workspace_members(owner_id, username)",
            """CREATE TABLE IF NOT EXISTS workspace_comments(
                 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, resource_type TEXT NOT NULL,
                 resource_id TEXT NOT NULL, body TEXT NOT NULL, resolved INTEGER DEFAULT 0,
                 created_at TEXT, updated_at TEXT)""",
            "CREATE INDEX IF NOT EXISTS ix_workspace_comment_resource ON workspace_comments(user_id, resource_type, resource_id)",
            """CREATE TABLE IF NOT EXISTS engineering_audit(
                 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, action TEXT NOT NULL,
                 resource_type TEXT, resource_id TEXT, detail TEXT DEFAULT '{}', created_at TEXT)""",
            "CREATE INDEX IF NOT EXISTS ix_engineering_audit_user ON engineering_audit(user_id, created_at)",
        ] + EngineeringPlatform.schema() + EngineeringIntegrations.schema()

    @staticmethod
    def _fernet():
        try:
            from cryptography.fernet import Fernet  # type: ignore
        except ImportError as exc:
            raise RuntimeError("Install cryptography to enable the encrypted Secrets Vault.") from exc
        key_path = Path(os.environ.get("API_WORKSPACE_DATA_DIR") or Path(__file__).resolve().parents[2]) / ".workspace-secrets.key"
        if not key_path.exists():
            key_path.write_bytes(Fernet.generate_key())
            try:
                key_path.chmod(0o600)
            except OSError:
                pass
        return Fernet(key_path.read_bytes().strip())

    def audit(self, uid: str, action: str, resource_type: str = "", resource_id: str = "", detail: Optional[Dict[str, Any]] = None) -> None:
        self.store.run(
            "INSERT INTO engineering_audit (id,user_id,action,resource_type,resource_id,detail,created_at) VALUES (?,?,?,?,?,?,?)",
            (uuid.uuid4().hex, uid, action, resource_type, resource_id, json.dumps(redact(detail or {})), _now()),
        )

    def cookie_header(self, uid: Optional[str], url: str) -> str:
        if not uid:
            return ""
        parts = urlsplit(url)
        host = (parts.hostname or "").lower()
        req_path = parts.path or "/"
        secure = parts.scheme == "https"
        rows = self.store.all(
            "SELECT name,value,domain,path,secure,expires_at FROM cookie_jar WHERE user_id = ? ORDER BY LENGTH(path) DESC",
            (uid,),
        )
        pairs = []
        now = datetime.now(timezone.utc).astimezone()
        for row in rows:
            domain = str(row.get("domain") or "").lstrip(".").lower()
            path = str(row.get("path") or "/")
            if host != domain and not host.endswith("." + domain):
                continue
            if not req_path.startswith(path) or (row.get("secure") and not secure):
                continue
            expiry = row.get("expires_at")
            if expiry:
                try:
                    if datetime.fromisoformat(str(expiry)).astimezone() <= now:
                        continue
                except ValueError:
                    pass
            pairs.append("%s=%s" % (row.get("name"), row.get("value") or ""))
        return "; ".join(pairs)

    def capture_cookies(self, uid: Optional[str], url: str, raw_values: Iterable[str]) -> None:
        if not uid:
            return
        parts = urlsplit(url)
        host = (parts.hostname or "").lower()
        for raw in raw_values:
            jar = SimpleCookie()
            try:
                jar.load(raw)
            except Exception:
                continue
            for name, morsel in jar.items():
                domain = (morsel["domain"] or host).lstrip(".").lower()
                path = morsel["path"] or "/"
                existing = self.store.all(
                    "SELECT id,created_at FROM cookie_jar WHERE user_id = ? AND domain = ? AND path = ? AND name = ? LIMIT 1",
                    (uid, domain, path, name),
                )
                cid = existing[0]["id"] if existing else uuid.uuid4().hex
                row = {"id": cid, "user_id": uid, "domain": domain, "path": path, "name": name,
                       "value": morsel.value, "secure": 1 if morsel["secure"] else 0,
                       "http_only": 1 if morsel["httponly"] else 0, "expires_at": morsel["expires"] or None,
                       "updated_at": _now()}
                if not existing:
                    row["created_at"] = _now()
                self.store.upsert("cookie_jar", "id", row)

    def get(self, route: str, qs: Dict[str, List[str]], uid: str) -> Optional[Tuple[Dict[str, Any], int]]:
        proto_response = protocols.handle_get(route, qs, uid)   # Protocol Studio proxy (WS / SSE)
        if proto_response is not None:
            return proto_response
        integration_response = self.integrations.get(route, qs, uid)
        if integration_response is not None:
            return integration_response
        platform_response = self.platform.get(route, qs, uid)
        if platform_response is not None:
            return platform_response
        if route == "/api/engineering/discovery/progress":
            job_id = str((qs.get("jobId") or [""])[0])
            job = _scan_job_snapshot(job_id, uid)
            if not job:
                return ({"ok": False, "error": "Scan job not found."}, 404)
            payload = {k: v for k, v in job.items() if k not in ("uid",)}
            return ({"ok": True, **payload}, 200)
        if route == "/api/engineering/capabilities":
            try:
                import grpc  # type: ignore  # noqa: F401
                grpc_ready = True
            except ImportError:
                grpc_ready = False
            return ({"ok": True, "uiVersion": "1.0.0", "capabilities": {
                "debugTimeline": True, "oauthPkce": True, "cookieJar": True,
                "graphql": True, "websocket": True, "sse": True,
                "grpc": grpc_ready, "visualTests": True, "contractDiff": True,
                "dataRunner": True, "cli": True, "aiPrivacy": True,
                "collaboration": True, "audit": True,
                "sourceDiscovery": True, "projectRegistry": True,
                "incrementalWatch": True, "workspaceHealth": True,
                "variableLineage": True, "executionTrace": True,
                "workflowDebugger": True, "performanceProfiler": True,
                "pluginSdk": True, "desktopBridge": True, "errorKnowledge": True,
                "gitSync": True, "resourceRbac": True, "messageQueues": True,
                "messageQueueConsume": True, "networkSecurity": True,
                "contractValidation": True, "desktopNative": True,
            }}, 200)
        if route == "/api/cookies":
            rows = self.store.all("SELECT id,domain,path,name,value,secure,http_only,expires_at,created_at,updated_at FROM cookie_jar WHERE user_id = ? ORDER BY domain,path,name", (uid,))
            return ({"ok": True, "cookies": rows}, 200)
        if route == "/api/secrets":
            rows = self.store.all("SELECT s.id,s.name,s.created_at,s.updated_at,p.scope_type,p.scope_id,p.share_mode,p.expires_at,p.last_used_at FROM vault_secrets s LEFT JOIN vault_secret_policies p ON p.secret_id = s.id WHERE s.user_id = ? ORDER BY s.name", (uid,))
            return ({"ok": True, "secrets": rows}, 200)
        if route == "/api/collaboration/members":
            # the account's current name and email (it may have been renamed since it was added)
            rows = self.store.all("SELECT m.id, COALESCE(u.username, m.username) AS username, u.display_name AS display_name,"
                                  " u.email AS email, m.member_user_id AS user_id, m.role, m.status, m.created_at, m.updated_at"
                                  " FROM workspace_members m LEFT JOIN users u ON u.id = m.member_user_id"
                                  " WHERE m.owner_id = ? ORDER BY 2", (uid,))
            return ({"ok": True, "members": rows}, 200)
        if route == "/api/collaboration/comments":
            kind = (qs.get("resourceType") or [""])[0]
            rid = (qs.get("resourceId") or [""])[0]
            rows = self.store.all("SELECT * FROM workspace_comments WHERE user_id = ? AND resource_type = ? AND resource_id = ? ORDER BY created_at", (uid, kind, rid))
            return ({"ok": True, "comments": rows}, 200)
        if route == "/api/audit" and wants_page(qs):
            page = keyset_page(self.store, "engineering_audit", ["user_id = ?"], [uid], qs, "created_at",
                               decode=lambda row: row.__setitem__("detail", _json(row.get("detail"), {})))
            return ({"ok": True, "events": page["items"], "hasMore": page["hasMore"], "nextCursor": page["nextCursor"]}, 200)
        if route == "/api/audit":
            rows = self.store.all("SELECT * FROM engineering_audit WHERE user_id = ? ORDER BY created_at DESC LIMIT 300", (uid,))
            for row in rows:
                row["detail"] = _json(row.get("detail"), {})
            return ({"ok": True, "events": rows}, 200)
        return None

    def post(self, route: str, data: Dict[str, Any], uid: str) -> Optional[Tuple[Dict[str, Any], int]]:
        if route == "/api/engineering/contracts/tests":            # Engineering 4: regenerate contract tests
            scripts = contract_scripts_for(data.get("items"))
            return ({"ok": True, "scripts": scripts, "count": len(scripts)}, 200)
        proto_response = protocols.handle_post(route, data, uid)   # Protocol Studio proxy (WS / SSE / GraphQL)
        if proto_response is not None:
            if route in ("/api/proto/connect", "/api/graphql/introspect"):
                self.audit(uid, "protocol.%s" % route.rsplit("/", 1)[-1], "engineering",
                           detail={"kind": data.get("kind") or "graphql", "url": str(data.get("url") or "")[:200]})
            return proto_response
        integration_response = self.integrations.post(route, data, uid)
        if integration_response is not None:
            self.audit(uid, "integration.%s" % route.rsplit("/", 1)[-1], "engineering", detail={"route": route})
            return integration_response
        platform_response = self.platform.post(route, data, uid)
        if platform_response is not None:
            self.audit(uid, "platform.%s" % route.rsplit("/", 1)[-1], "engineering", detail={"route": route})
            return platform_response
        if route == "/api/engineering/fs/browse":
            # V79: choose a local folder (repository) from the web version
            from .fs_browse import browse as _browse
            try:
                return ({"ok": True, **_browse(str(data.get("path") or ""))}, 200)
            except PermissionError as exc:
                return ({"ok": False, "error": str(exc)}, 403)
            except (FileNotFoundError, OSError) as exc:
                return ({"ok": False, "error": str(exc)}, 404)

        if route == "/api/engineering/discovery/cache/check":
            # V69: which of these files (SHA-256 of their content) does the server already have?
            from .scan_cache import check as _cache_check
            hashes = data.get("hashes") if isinstance(data.get("hashes"), list) else []
            return ({"ok": True, "known": _cache_check(hashes[:20000])}, 200)

        if route == "/api/engineering/discovery/scan/start":
            files = data.get("files") if isinstance(data.get("files"), list) else []
            collection_name = str(data.get("collectionName") or "Discovered APIs")
            if not files:
                return ({"ok": False, "error": "Select at least one source file or backend folder."}, 400)
            # V69: files sent as {path, hash} come from the cache; new contents are stored for next time
            from .scan_cache import resolve as _cache_resolve
            files, missing, received = _cache_resolve(files)
            if missing:
                return ({"ok": False, "error": "Some files are no longer cached — sending them again.", "missing": missing}, 409)
            job_id = "scan_" + uuid.uuid4().hex
            with _SCAN_JOBS_LOCK:
                _SCAN_JOBS[job_id] = {"jobId": job_id, "uid": uid, "status": "running", "percent": 0,
                                      "phase": "queued", "message": "Queued source scan…",
                                      "processedFiles": 0, "totalFiles": len(files), "result": None, "error": "",
                                      "uploadedBytes": received}

            def update_progress(payload: Dict[str, Any]) -> None:
                with _SCAN_JOBS_LOCK:
                    job = _SCAN_JOBS.get(job_id)
                    if job:
                        job.update(payload)

            def run_scan() -> None:
                try:
                    result = scan_sources(files, collection_name, update_progress,
                                          data.get("constants") if isinstance(data.get("constants"), dict) else None,
                                          data.get("baseUrl") if isinstance(data.get("baseUrl"), dict) else None)
                    with _SCAN_JOBS_LOCK:
                        job = _SCAN_JOBS.get(job_id)
                        if job:
                            job.update({"status": "complete", "percent": 100, "phase": "complete",
                                        "message": "Scan complete.", "result": result})
                except Exception as exc:
                    with _SCAN_JOBS_LOCK:
                        job = _SCAN_JOBS.get(job_id)
                        if job:
                            job.update({"status": "error", "phase": "error", "message": "Scan failed.",
                                        "error": str(exc)})

            threading.Thread(target=run_scan, name="api-discovery-%s" % job_id[-8:], daemon=True).start()
            return ({"ok": True, "jobId": job_id}, 202)
        if route == "/api/engineering/discovery/scan":
            files = data.get("files") if isinstance(data.get("files"), list) else []
            try:
                result = scan_sources(files, str(data.get("collectionName") or "Discovered APIs"))
            except ValueError as exc:
                return ({"ok": False, "error": str(exc), "fields": {"files": str(exc)}}, 400)
            self.audit(uid, "discovery.scan", "source", detail={"files": result["filesScanned"], "endpoints": len(result["endpoints"])})
            return ({"ok": True, **result}, 200)
        if route == "/api/oauth/pkce":
            fields = {}
            for key, label in (("authorizationUrl", "Authorization URL"), ("clientId", "Client ID"), ("redirectUri", "Redirect URI")):
                if not str(data.get(key) or "").strip():
                    fields[key] = "%s is required." % label
            for key in ("authorizationUrl", "redirectUri"):
                value = str(data.get(key) or "").strip()
                if value and urlsplit(value).scheme not in ("http", "https"):
                    fields[key] = "Enter a valid HTTP or HTTPS URL."
            if fields:
                return ({"ok": False, "error": "Please correct the highlighted fields.", "fields": fields}, 400)
            verifier = secrets.token_urlsafe(64)[:96]
            challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
            state = secrets.token_urlsafe(24)
            params = {
                "response_type": "code", "client_id": data.get("clientId", ""),
                "redirect_uri": data.get("redirectUri", ""), "scope": data.get("scope", ""),
                "state": state, "code_challenge": challenge, "code_challenge_method": "S256",
            }
            extra = data.get("extra") if isinstance(data.get("extra"), dict) else {}
            params.update(extra)
            url = str(data.get("authorizationUrl") or "")
            auth_url = url + (("&" if "?" in url else "?") + urlencode(params) if url else "")
            self.audit(uid, "oauth.pkce.generated", "oauth")
            return ({"ok": True, "verifier": verifier, "challenge": challenge, "state": state, "authorizationUrl": auth_url}, 200)
        if route == "/api/oauth/token":
            token_url = str(data.get("tokenUrl") or "").strip()
            if not token_url:
                return ({"ok": False, "error": "Token URL is required.", "fields": {"tokenUrl": "Token URL is required."}}, 400)
            if urlsplit(token_url).scheme not in ("http", "https"):
                return ({"ok": False, "error": "Enter a valid token URL.", "fields": {"tokenUrl": "Enter a valid HTTP or HTTPS URL."}}, 400)
            grant = str(data.get("grantType") or "authorization_code")
            form = {"grant_type": grant, "client_id": data.get("clientId") or ""}
            mapping = {"clientSecret":"client_secret", "code":"code", "redirectUri":"redirect_uri",
                       "codeVerifier":"code_verifier", "refreshToken":"refresh_token", "scope":"scope"}
            for source, target in mapping.items():
                if data.get(source):
                    form[target] = data[source]
            request = Request(token_url, data=urlencode(form).encode(), headers={"Content-Type":"application/x-www-form-urlencoded", "Accept":"application/json"})
            try:
                with urlopen(request, timeout=30) as response:
                    result = json.loads(response.read().decode() or "{}")
            except HTTPError as exc:
                return ({"ok": False, "error": exc.read().decode(errors="replace")[:1000]}, exc.code)
            except (URLError, ValueError) as exc:
                return ({"ok": False, "error": str(exc)}, 502)
            self.audit(uid, "oauth.token.exchanged", "oauth", detail={"grantType": grant, "tokenUrl": token_url})
            return ({"ok": True, "token": result}, 200)
        if route == "/api/cookies":
            if data.get("clear"):
                self.store.run("DELETE FROM cookie_jar WHERE user_id = ?", (uid,))
                self.audit(uid, "cookie.clear", "cookie")
                return ({"ok": True}, 200)
            if data.get("delete"):
                self.store.run("DELETE FROM cookie_jar WHERE id = ? AND user_id = ?", (data["delete"], uid))
                self.audit(uid, "cookie.delete", "cookie", str(data["delete"]))
                return ({"ok": True}, 200)
            cid = str(data.get("id") or uuid.uuid4().hex)
            domain = str(data.get("domain") or "").strip().lower().lstrip(".")
            name = str(data.get("name") or "").strip()
            if not domain or not name:
                fields = {}
                if not domain: fields["domain"] = "Domain is required."
                if not name: fields["name"] = "Cookie name is required."
                return ({"ok": False, "error": "Domain and cookie name are required.", "fields": fields}, 400)
            row = {"id": cid, "user_id": uid, "domain": domain, "path": data.get("path") or "/",
                   "name": name, "value": str(data.get("value") or ""), "secure": 1 if data.get("secure") else 0,
                   "http_only": 1 if data.get("httpOnly") else 0, "expires_at": data.get("expiresAt"),
                   "updated_at": _now()}
            if not data.get("id"):
                row["created_at"] = _now()
            self.store.upsert("cookie_jar", "id", row)
            self.audit(uid, "cookie.save", "cookie", cid, {"domain": domain, "name": name})
            return ({"ok": True, "id": cid}, 200)
        if route == "/api/secrets":
            if data.get("delete"):
                self.store.run("DELETE FROM vault_secrets WHERE id = ? AND user_id = ?", (data["delete"], uid))
                self.store.run("DELETE FROM vault_secret_policies WHERE secret_id = ? AND user_id = ?", (data["delete"], uid))
                self.audit(uid, "secret.delete", "secret", str(data["delete"]))
                return ({"ok": True}, 200)
            if data.get("reveal"):
                rows = self.store.all("SELECT cipher_text FROM vault_secrets WHERE id = ? AND user_id = ?", (data["reveal"], uid))
                if not rows:
                    return ({"ok": False, "error": "Secret not found."}, 404)
                try:
                    value = self._fernet().decrypt(rows[0]["cipher_text"].encode()).decode()
                except Exception:
                    return ({"ok": False, "error": "Secret cannot be decrypted with this workspace key."}, 409)
                self.store.run("UPDATE vault_secret_policies SET last_used_at = ?, updated_at = ? WHERE secret_id = ? AND user_id = ?",
                               (_now(), _now(), data["reveal"], uid))
                self.audit(uid, "secret.reveal", "secret", str(data["reveal"]))
                return ({"ok": True, "value": value}, 200)
            name = str(data.get("name") or "").strip()
            value = str(data.get("value") or "")
            if not name or not value:
                fields = {}
                if not name: fields["secretName"] = "Secret name is required."
                if not value: fields["secretValue"] = "Secret value is required."
                return ({"ok": False, "error": "Secret name and value are required.", "fields": fields}, 400)
            existing = self.store.all("SELECT id,created_at FROM vault_secrets WHERE user_id = ? AND name = ? LIMIT 1", (uid, name))
            sid = existing[0]["id"] if existing else uuid.uuid4().hex
            cipher = self._fernet().encrypt(value.encode()).decode()
            row = {"id": sid, "user_id": uid, "name": name, "cipher_text": cipher, "updated_at": _now()}
            if not existing:
                row["created_at"] = _now()
            self.store.upsert("vault_secrets", "id", row)
            scope_type = str(data.get("scopeType") or "user")
            if scope_type not in ("user", "workspace", "collection", "environment", "workflow"):
                scope_type = "user"
            share_mode = str(data.get("shareMode") or "private")
            if share_mode not in ("private", "members", "runners"):
                share_mode = "private"
            self.store.upsert("vault_secret_policies", "secret_id", {"secret_id": sid, "user_id": uid,
                "scope_type": scope_type, "scope_id": str(data.get("scopeId") or ""),
                "share_mode": share_mode, "expires_at": data.get("expiresAt"), "updated_at": _now()})
            self.audit(uid, "secret.save", "secret", sid, {"name": name})
            return ({"ok": True, "id": sid}, 200)
        if route == "/api/engineering/network/diagnose":
            target = str(data.get("url") or "").strip()
            parts = urlsplit(target)
            if parts.scheme not in ("http", "https") or not parts.hostname:
                return ({"ok": False, "error": "Enter a valid HTTP or HTTPS target URL.",
                         "fields": {"url": "A complete URL is required."}}, 400)
            host, port = parts.hostname, parts.port or (443 if parts.scheme == "https" else 80)
            ca_path = str(data.get("customCaPath") or "").strip()
            cert_path = str(data.get("clientCertPath") or "").strip()
            key_path = str(data.get("clientKeyPath") or "").strip()
            for field, value in (("customCaPath", ca_path), ("clientCertPath", cert_path), ("clientKeyPath", key_path)):
                if value and not Path(value).is_file():
                    return ({"ok": False, "error": "Certificate file was not found.", "fields": {field: "Choose an existing file."}}, 400)
            started = datetime.now(timezone.utc)
            try:
                addresses = sorted({item[4][0] for item in socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)})
                raw = socket.create_connection((host, port), timeout=min(max(float(data.get("timeoutSeconds") or 10), 1), 30))
                local, remote = raw.getsockname(), raw.getpeername()
                certificate: Dict[str, Any] = {}
                protocol = cipher = None
                try:
                    if parts.scheme == "https":
                        context = ssl.create_default_context(cafile=ca_path or None)
                        if cert_path:
                            context.load_cert_chain(cert_path, keyfile=key_path or None)
                        wrapped = context.wrap_socket(raw, server_hostname=host)
                        protocol = wrapped.version()
                        negotiated = wrapped.cipher()
                        cipher = negotiated[0] if negotiated else None
                        peer = wrapped.getpeercert()
                        flatten = lambda values: {str(k): str(v) for group in values or [] for k, v in group}
                        not_after = peer.get("notAfter")
                        expires = datetime.fromtimestamp(ssl.cert_time_to_seconds(not_after), timezone.utc) if not_after else None
                        certificate = {"subject": flatten(peer.get("subject")), "issuer": flatten(peer.get("issuer")),
                                       "serialNumber": peer.get("serialNumber"), "notBefore": peer.get("notBefore"),
                                       "notAfter": not_after, "daysRemaining": (expires - started).days if expires else None,
                                       "subjectAltNames": [value for kind, value in peer.get("subjectAltName", []) if kind in ("DNS", "IP Address")]}
                        wrapped.close()
                    else:
                        raw.close()
                finally:
                    try:
                        raw.close()
                    except OSError:
                        pass
                elapsed = round((datetime.now(timezone.utc) - started).total_seconds() * 1000, 2)
                self.audit(uid, "network.diagnose", "network", detail={"host": host, "port": port, "scheme": parts.scheme})
                return ({"ok": True, "target": {"scheme": parts.scheme, "host": host, "port": port},
                         "dns": addresses, "localAddress": local[0], "remoteAddress": remote[0],
                         "tls": {"protocol": protocol, "cipher": cipher, "certificate": certificate}, "elapsedMs": elapsed}, 200)
            except (OSError, ssl.SSLError, ValueError) as exc:
                return ({"ok": False, "error": str(exc), "target": {"host": host, "port": port}}, 502)
        if route == "/api/contracts/validate":
            schema = data.get("schema")
            payload = data.get("payload")
            if not isinstance(schema, dict):
                return ({"ok": False, "error": "Schema must be a JSON object.", "fields": {"schema": "Use a JSON object."}}, 400)
            errors = validate_json_schema(schema, payload)
            return ({"ok": True, "valid": not errors, "errorCount": len(errors), "errors": errors}, 200)
        if route == "/api/contracts/diff":
            fields = {}
            try:
                before = data.get("before") if isinstance(data.get("before"), dict) else json.loads(str(data.get("before") or ""))
            except (TypeError, ValueError, json.JSONDecodeError):
                before = {}
                fields["before"] = "Baseline must be valid JSON."
            try:
                after = data.get("after") if isinstance(data.get("after"), dict) else json.loads(str(data.get("after") or ""))
            except (TypeError, ValueError, json.JSONDecodeError):
                after = {}
                fields["after"] = "Candidate must be valid JSON."
            if fields:
                return ({"ok": False, "error": "Correct the invalid schema JSON.", "fields": fields}, 400)
            if not isinstance(before, dict) or not isinstance(after, dict):
                return ({"ok": False, "error": "Schemas must be JSON objects.", "fields": {"before": "Use a JSON object.", "after": "Use a JSON object."}}, 400)
            changes = schema_diff(before, after)
            return ({"ok": True, "compatible": not any(c.get("breaking") for c in changes), "changes": changes}, 200)
        if route == "/api/contracts/openapi-diff":
            try:
                before = data.get("before") if isinstance(data.get("before"), dict) else json.loads(str(data.get("before") or ""))
                after = data.get("after") if isinstance(data.get("after"), dict) else json.loads(str(data.get("after") or ""))
            except (TypeError, ValueError, json.JSONDecodeError):
                return ({"ok": False, "error": "Both OpenAPI documents must be valid JSON."}, 400)
            if not isinstance(before, dict) or not isinstance(after, dict) or not before.get("paths") or not after.get("paths"):
                return ({"ok": False, "error": "Both documents must contain an OpenAPI paths object."}, 400)
            changes = openapi_diff(before, after)
            breaking = [item for item in changes if item.get("breaking")]
            return ({"ok": True, "compatible": not breaking, "summary": {"breaking": len(breaking),
                    "nonBreaking": len(changes) - len(breaking)}, "changes": changes}, 200)
        if route == "/api/testing/assertions":
            assertions = data.get("assertions") if isinstance(data.get("assertions"), list) else []
            if not assertions:
                return ({"ok": False, "error": "Add at least one assertion.", "fields": {"assertions": "At least one assertion is required."}}, 400)
            return ({"ok": True, "code": assertion_code(assertions)}, 200)
        if route == "/api/runner/data/preview":
            if not str(data.get("text") or "").strip():
                return ({"ok": False, "error": "Dataset cannot be empty.", "fields": {"dataset": "Paste CSV, TSV, or JSON data."}}, 400)
            try:
                rows = parse_runner_data(str(data.get("text") or ""), str(data.get("format") or "csv").lower())
                return ({"ok": True, "rows": rows[:100], "total": len(rows)}, 200)
            except (ValueError, json.JSONDecodeError) as exc:
                return ({"ok": False, "error": str(exc)}, 400)
        if route == "/api/ai/redact":
            return ({"ok": True, "redacted": redact(data.get("payload"))}, 200)
        if route == "/api/debug/compare":
            changes = structural_diff(data.get("before"), data.get("after"))
            return ({"ok": True, "changes": changes, "count": len(changes)}, 200)
        if route == "/api/grpc/inspect":
            try:
                import grpc  # type: ignore  # noqa: F401
            except ImportError:
                return ({"ok": False, "available": False, "error": "Install grpcio and grpcio-tools to enable gRPC calls."}, 424)
            return ({"ok": True, "available": True, "message": "gRPC runtime is ready. Import a .proto file in Protocol Studio."}, 200)
        if route == "/api/grpc/call":
            try:
                import grpc  # type: ignore
            except ImportError:
                return ({"ok": False, "available": False, "error": "Install grpcio and grpcio-tools to enable gRPC calls."}, 424)
            target, method = str(data.get("target") or ""), str(data.get("method") or "")
            if not target or not method.startswith("/"):
                return ({"ok": False, "error": "Target and full method path (/package.Service/Method) are required."}, 400)
            raw = base64.b64decode(str(data.get("requestBase64") or ""))
            channel = grpc.secure_channel(target, grpc.ssl_channel_credentials()) if data.get("tls") else grpc.insecure_channel(target)
            try:
                response = channel.unary_unary(method, request_serializer=lambda value:value, response_deserializer=lambda value:value)(raw, timeout=float(data.get("timeout") or 30))
                return ({"ok": True, "responseBase64": base64.b64encode(response).decode(), "bytes": len(response)}, 200)
            except grpc.RpcError as exc:
                return ({"ok": False, "error": exc.details() or str(exc), "code": str(exc.code())}, 502)
            finally:
                channel.close()
        if route == "/api/collaboration/members":
            username = str(data.get("username") or "").strip()
            role = str(data.get("role") or "viewer")
            if role not in ("viewer", "runner", "editor", "admin", "owner") or not username:
                return ({"ok": False, "error": "A username and valid role are required.", "fields": {"username": "Username is required."} if not username else {"role": "Select a valid role."}}, 400)
            mid = str(data.get("id") or uuid.uuid4().hex)
            # the account by user name or email (studio accounts: as the API module knows them)
            found = self.store.all("SELECT id, username FROM users WHERE LOWER(username) = ? OR LOWER(COALESCE(email, '')) = ?",
                                   (username.lower(), username.lower()))
            member = found[0] if len(found) == 1 else None
            self.store.upsert("workspace_members", "id", {"id": mid, "owner_id": uid, "username": member["username"] if member else username,
                "member_user_id": member["id"] if member else None,
                "role": role, "status": "invited", "created_at": _now(), "updated_at": _now()})
            self.audit(uid, "member.invite", "workspace-member", mid, {"username": username, "role": role})
            return ({"ok": True, "id": mid}, 200)
        if route == "/api/collaboration/comments":
            cid = str(data.get("id") or uuid.uuid4().hex)
            if data.get("resolve"):
                self.store.run("UPDATE workspace_comments SET resolved = 1, updated_at = ? WHERE id = ? AND user_id = ?", (_now(), data["resolve"], uid))
                self.audit(uid, "comment.resolve", "comment", str(data["resolve"]))
                return ({"ok": True}, 200)
            body = str(data.get("body") or "").strip()
            if not body:
                return ({"ok": False, "error": "Comment cannot be empty.", "fields": {"comment": "Enter a comment before adding it."}}, 400)
            self.store.upsert("workspace_comments", "id", {"id": cid, "user_id": uid,
                "resource_type": data.get("resourceType") or "request", "resource_id": data.get("resourceId") or "",
                "body": body, "resolved": 0, "created_at": _now(), "updated_at": _now()})
            self.audit(uid, "comment.create", "comment", cid)
            return ({"ok": True, "id": cid}, 200)
        return None
