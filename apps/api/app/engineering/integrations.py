"""Safe Git, resource RBAC and message-queue integrations.

Every Git operation is scoped to a source project already registered by API
Discovery.  No endpoint accepts a command line.  Message queue credentials are
transient or referenced through the encrypted vault; profiles never persist a
password.
"""

from __future__ import annotations

import base64
import json
from .paging import keyset_page
import os
import subprocess
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


ROLES: Dict[str, List[str]] = {
    "owner": ["manage", "read", "write", "run", "review", "secrets"],
    "admin": ["manage", "read", "write", "run", "review"],
    "editor": ["read", "write", "run", "review"],
    "runner": ["read", "run"],
    "viewer": ["read"],
}
RESOURCE_TYPES = {"workspace", "collection", "environment", "workflow"}
QUEUE_TYPES = {"kafka", "rabbitmq"}


def _now() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def _json(value: Any, fallback: Any) -> Any:
    if isinstance(value, (dict, list)):
        return value
    try:
        return json.loads(value or "")
    except (TypeError, ValueError):
        return fallback


class EngineeringIntegrations:
    def __init__(self, store: Any):
        self.store = store

    @staticmethod
    def schema() -> List[str]:
        return [
            """CREATE TABLE IF NOT EXISTS engineering_resource_grants(
                 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, member_id TEXT NOT NULL,
                 resource_type TEXT NOT NULL, resource_id TEXT NOT NULL,
                 role TEXT NOT NULL, created_at TEXT, updated_at TEXT)""",
            "CREATE UNIQUE INDEX IF NOT EXISTS ux_engineering_grant ON engineering_resource_grants(owner_id,member_id,resource_type,resource_id)",
            """CREATE TABLE IF NOT EXISTS message_queue_profiles(
                 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL,
                 queue_type TEXT NOT NULL, config TEXT DEFAULT '{}',
                 credential_secret_id TEXT, created_at TEXT, updated_at TEXT)""",
            "CREATE INDEX IF NOT EXISTS ix_message_queue_profile_user ON message_queue_profiles(user_id,updated_at)",
            """CREATE TABLE IF NOT EXISTS message_queue_events(
                 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, profile_id TEXT,
                 direction TEXT NOT NULL, destination TEXT, headers TEXT DEFAULT '{}',
                 payload_preview TEXT DEFAULT '', status TEXT, error TEXT, created_at TEXT)""",
            "CREATE INDEX IF NOT EXISTS ix_message_queue_event_user ON message_queue_events(user_id,created_at)",
        ]

    def _project_root(self, uid: str, project_id: str) -> Path:
        rows = self.store.all("SELECT root_path FROM engineering_projects WHERE id = ? AND user_id = ?", (project_id, uid))
        if not rows:
            raise ValueError("Select a registered API Discovery project.")
        root = Path(str(rows[0].get("root_path") or "")).resolve()
        if not root.is_dir() or root == Path(root.anchor):
            raise ValueError("The registered project directory is unavailable.")
        return root

    @staticmethod
    def _git(root: Path, args: List[str], timeout: int = 30) -> Dict[str, Any]:
        env = dict(os.environ, GIT_TERMINAL_PROMPT="0")
        proc = subprocess.run(["git", "-C", str(root), *args], capture_output=True, text=True,
                              timeout=timeout, env=env, check=False)
        output = (proc.stdout + proc.stderr).strip()
        return {"ok": proc.returncode == 0, "exitCode": proc.returncode,
                "output": output[:120000], "truncated": len(output) > 120000}

    def _git_status(self, root: Path) -> Dict[str, Any]:
        if not (root / ".git").exists():
            return {"ok": True, "initialized": False, "root": str(root), "branch": "", "changes": []}
        result = self._git(root, ["status", "--porcelain=v1", "--branch"])
        lines = result.get("output", "").splitlines()
        branch = lines[0][3:] if lines and lines[0].startswith("## ") else ""
        changes = [{"status": line[:2], "path": line[3:]} for line in lines[1:] if len(line) >= 4]
        return {**result, "initialized": True, "root": str(root), "branch": branch, "changes": changes}

    def _export_workspace(self, uid: str, root: Path) -> Dict[str, Any]:
        tables = ("collections", "folders", "requests", "environments", "flows", "docs")
        payload: Dict[str, Any] = {"format": "api-engineering-workspace", "version": 4,
                                  "exportedAt": _now(), "tables": {}}
        for table in tables:
            try:
                rows = self.store.all("SELECT * FROM %s WHERE user_id = ?" % table, (uid,))
            except Exception:
                rows = []
            if table == "environments":
                for row in rows:
                    for key in list(row):
                        if any(word in key.lower() for word in ("secret", "token", "password", "key")):
                            row[key] = "***"
            payload["tables"][table] = rows
        target_dir = root / ".api-workspace"
        target_dir.mkdir(parents=True, exist_ok=True)
        target = target_dir / "workspace.json"
        target.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        return {"path": str(target), "resources": sum(len(v) for v in payload["tables"].values())}

    @staticmethod
    def _queue_runtime() -> Dict[str, bool]:
        try:
            import kafka  # type: ignore  # noqa: F401
            kafka_ready = True
        except ImportError:
            kafka_ready = False
        try:
            import pika  # type: ignore  # noqa: F401
            rabbit_ready = True
        except ImportError:
            rabbit_ready = False
        return {"kafka": kafka_ready, "rabbitmq": rabbit_ready}

    def get(self, route: str, qs: Dict[str, List[str]], uid: str) -> Optional[Tuple[Dict[str, Any], int]]:
        if route == "/api/engineering/git":
            project_id = (qs.get("projectId") or [""])[0]
            try:
                return ({"ok": True, "repository": self._git_status(self._project_root(uid, project_id))}, 200)
            except (ValueError, OSError, subprocess.SubprocessError) as exc:
                return ({"ok": False, "error": str(exc)}, 400)
        if route == "/api/engineering/rbac":
            grants = self.store.all(
                "SELECT g.*,m.username FROM engineering_resource_grants g LEFT JOIN workspace_members m ON m.id = g.member_id "
                "WHERE g.owner_id = ? ORDER BY g.resource_type,g.resource_id,m.username", (uid,))
            return ({"ok": True, "roles": ROLES, "resourceTypes": sorted(RESOURCE_TYPES), "grants": grants}, 200)
        if route == "/api/engineering/message-queues/events":
            page = keyset_page(self.store, "message_queue_events", ["user_id = ?"], [uid], qs, "created_at",
                               decode=lambda row: row.__setitem__("headers", _json(row.get("headers"), {})))
            return ({"ok": True, "events": page["items"], "hasMore": page["hasMore"], "nextCursor": page["nextCursor"]}, 200)
        if route == "/api/engineering/message-queues":
            profiles = self.store.all("SELECT * FROM message_queue_profiles WHERE user_id = ? ORDER BY updated_at DESC", (uid,))
            for profile in profiles:
                profile["config"] = _json(profile.get("config"), {})
            events = self.store.all("SELECT * FROM message_queue_events WHERE user_id = ? ORDER BY created_at DESC LIMIT 100", (uid,))
            for event in events:
                event["headers"] = _json(event.get("headers"), {})
            return ({"ok": True, "profiles": profiles, "events": events, "runtime": self._queue_runtime()}, 200)
        return None

    def post(self, route: str, data: Dict[str, Any], uid: str) -> Optional[Tuple[Dict[str, Any], int]]:
        if route == "/api/engineering/git":
            action = str(data.get("action") or "status")
            try:
                root = self._project_root(uid, str(data.get("projectId") or ""))
                if action == "status":
                    return ({"ok": True, "repository": self._git_status(root)}, 200)
                if action == "init":
                    result = self._git(root, ["init"])
                elif action == "diff":
                    result = self._git(root, ["diff", "--no-ext-diff", "--minimal"])
                elif action == "export":
                    return ({"ok": True, "export": self._export_workspace(uid, root), "repository": self._git_status(root)}, 200)
                elif action == "commit":
                    message = str(data.get("message") or "").strip()
                    if not message:
                        return ({"ok": False, "error": "Commit message is required.", "fields": {"commitMessage": "Enter a commit message."}}, 400)
                    paths = data.get("paths") if isinstance(data.get("paths"), list) else [".api-workspace"]
                    clean = []
                    for raw in paths:
                        candidate = str(raw).replace("\\", "/").strip()
                        if not candidate or candidate.startswith("/") or ".." in Path(candidate).parts:
                            return ({"ok": False, "error": "Commit paths must stay inside the registered project."}, 400)
                        clean.append(candidate)
                    added = self._git(root, ["add", "--", *clean])
                    result = added if not added["ok"] else self._git(root, ["commit", "-m", message])
                elif action == "pull":
                    result = self._git(root, ["pull", "--ff-only"], timeout=90)
                elif action == "push":
                    result = self._git(root, ["push"], timeout=90)
                else:
                    return ({"ok": False, "error": "Unsupported Git action."}, 400)
                status = 200 if result.get("ok") else 409
                return ({"ok": bool(result.get("ok")), "result": result, "repository": self._git_status(root)}, status)
            except (ValueError, OSError, subprocess.SubprocessError) as exc:
                return ({"ok": False, "error": str(exc)}, 400)
        if route == "/api/engineering/rbac/grants":
            if data.get("delete"):
                self.store.run("DELETE FROM engineering_resource_grants WHERE id = ? AND owner_id = ?", (data["delete"], uid))
                return ({"ok": True}, 200)
            member_id = str(data.get("memberId") or "")
            resource_type = str(data.get("resourceType") or "")
            resource_id = str(data.get("resourceId") or "").strip()
            role = str(data.get("role") or "viewer")
            fields = {}
            if not self.store.all("SELECT id FROM workspace_members WHERE id = ? AND owner_id = ?", (member_id, uid)):
                fields["memberId"] = "Select a workspace member."
            if resource_type not in RESOURCE_TYPES:
                fields["resourceType"] = "Select a supported resource type."
            if not resource_id:
                fields["resourceId"] = "Resource ID is required."
            if role not in ROLES:
                fields["role"] = "Select a valid role."
            if fields:
                return ({"ok": False, "error": "Correct the highlighted access rule fields.", "fields": fields}, 400)
            existing = self.store.all("SELECT id,created_at FROM engineering_resource_grants WHERE owner_id = ? AND member_id = ? AND resource_type = ? AND resource_id = ?",
                                      (uid, member_id, resource_type, resource_id))
            grant_id = existing[0]["id"] if existing else uuid.uuid4().hex
            row = {"id": grant_id, "owner_id": uid, "member_id": member_id, "resource_type": resource_type,
                   "resource_id": resource_id, "role": role, "updated_at": _now()}
            if not existing:
                row["created_at"] = _now()
            self.store.upsert("engineering_resource_grants", "id", row)
            return ({"ok": True, "id": grant_id, "permissions": ROLES[role]}, 200)
        if route == "/api/engineering/message-queues":
            if data.get("delete"):
                self.store.run("DELETE FROM message_queue_profiles WHERE id = ? AND user_id = ?", (data["delete"], uid))
                return ({"ok": True}, 200)
            queue_type = str(data.get("type") or "")
            name = str(data.get("name") or "").strip()
            config = data.get("config") if isinstance(data.get("config"), dict) else {}
            fields = {}
            if queue_type not in QUEUE_TYPES:
                fields["queueType"] = "Select Kafka or RabbitMQ."
            if not name:
                fields["queueName"] = "Profile name is required."
            if not str(config.get("servers") if queue_type == "kafka" else config.get("host") or "").strip():
                fields["queueEndpoint"] = "Broker endpoint is required."
            if fields:
                return ({"ok": False, "error": "Correct the message queue profile.", "fields": fields}, 400)
            safe_config = {key: value for key, value in config.items()
                           if key.lower() not in {"password", "secret", "token", "sasl_password"}}
            profile_id = str(data.get("id") or uuid.uuid4().hex)
            existing = self.store.all("SELECT created_at FROM message_queue_profiles WHERE id = ? AND user_id = ?", (profile_id, uid))
            row = {"id": profile_id, "user_id": uid, "name": name, "queue_type": queue_type,
                   "config": json.dumps(safe_config), "credential_secret_id": data.get("credentialSecretId"), "updated_at": _now()}
            if not existing:
                row["created_at"] = _now()
            self.store.upsert("message_queue_profiles", "id", row)
            return ({"ok": True, "id": profile_id, "runtime": self._queue_runtime()}, 200)
        if route == "/api/engineering/message-queues/consume":
            profile_id = str(data.get("profileId") or "")
            destination = str(data.get("destination") or "").strip()
            profiles = self.store.all("SELECT * FROM message_queue_profiles WHERE id = ? AND user_id = ?", (profile_id, uid))
            fields = {}
            if not profiles: fields["profileId"] = "Select a saved broker profile."
            if not destination: fields["destination"] = "Topic or queue is required."
            if fields:
                return ({"ok": False, "error": "A broker profile and destination are required.", "fields": fields}, 400)
            profile, runtime = profiles[0], self._queue_runtime()
            kind = profile["queue_type"]
            if not runtime.get(kind):
                package = "kafka-python" if kind == "kafka" else "pika"
                return ({"ok": False, "available": False,
                         "error": "Install %s from requirements-optional.txt to consume from %s." % (package, kind)}, 424)
            config = _json(profile.get("config"), {})
            try:
                limit = max(1, min(int(data.get("limit") or 20), 200))
                timeout_ms = max(100, min(int(data.get("timeoutMs") or 3000), 30000))
            except (TypeError, ValueError):
                return ({"ok": False, "error": "Limit and timeout must be valid numbers."}, 400)
            messages: List[Dict[str, Any]] = []
            started = time.monotonic()
            try:
                if kind == "kafka":
                    from kafka import KafkaConsumer  # type: ignore
                    group_id = str(data.get("groupId") or "").strip() or None
                    consumer = KafkaConsumer(
                        destination,
                        bootstrap_servers=[x.strip() for x in str(config.get("servers") or "").split(",") if x.strip()],
                        group_id=group_id,
                        enable_auto_commit=False,
                        auto_offset_reset=str(data.get("offset") or "latest") if str(data.get("offset") or "latest") in ("earliest", "latest") else "latest",
                        consumer_timeout_ms=timeout_ms,
                        max_poll_records=limit,
                    )
                    try:
                        for item in consumer:
                            raw = bytes(item.value or b"")
                            try: text = raw.decode("utf-8")
                            except UnicodeDecodeError: text = "base64:" + base64.b64encode(raw).decode()
                            messages.append({"topic": item.topic, "partition": item.partition, "offset": item.offset,
                                "timestamp": item.timestamp, "key": base64.b64encode(item.key).decode() if item.key else None,
                                "headers": {str(k): (v.decode("utf-8", errors="replace") if v else "") for k, v in (item.headers or [])},
                                "payload": text, "bytes": len(raw), "committed": bool(data.get("commit"))})
                            if len(messages) >= limit: break
                        if data.get("commit") and group_id and messages:
                            consumer.commit()
                    finally:
                        consumer.close(autocommit=False)
                else:
                    import pika  # type: ignore
                    connection = pika.BlockingConnection(pika.ConnectionParameters(host=str(config.get("host") or "localhost"),
                        port=int(config.get("port") or 5672), virtual_host=str(config.get("vhost") or "/"),
                        socket_timeout=max(1, timeout_ms / 1000)))
                    try:
                        channel = connection.channel()
                        while len(messages) < limit and (time.monotonic() - started) * 1000 < timeout_ms:
                            method, properties, raw = channel.basic_get(queue=destination, auto_ack=bool(data.get("commit")))
                            if method is None: break
                            raw = bytes(raw or b"")
                            try: text = raw.decode("utf-8")
                            except UnicodeDecodeError: text = "base64:" + base64.b64encode(raw).decode()
                            messages.append({"exchange": method.exchange, "routingKey": method.routing_key,
                                "deliveryTag": method.delivery_tag, "redelivered": bool(method.redelivered),
                                "headers": dict(properties.headers or {}) if properties else {}, "payload": text,
                                "bytes": len(raw), "committed": bool(data.get("commit"))})
                            if not data.get("commit"):
                                channel.basic_nack(method.delivery_tag, requeue=True)
                    finally:
                        connection.close()
            except Exception as exc:
                return ({"ok": False, "error": str(exc)[:1000], "messages": messages}, 502)
            for item in messages:
                self.store.upsert("message_queue_events", "id", {"id": uuid.uuid4().hex, "user_id": uid,
                    "profile_id": profile_id, "direction": "consume", "destination": destination,
                    "headers": json.dumps(item.get("headers") or {}, default=str),
                    "payload_preview": str(item.get("payload") or "")[:4000], "status": "committed" if item.get("committed") else "peeked",
                    "error": "", "created_at": _now()})
            return ({"ok": True, "messages": messages, "count": len(messages),
                     "committed": bool(data.get("commit")), "elapsedMs": round((time.monotonic() - started) * 1000, 1)}, 200)
        if route == "/api/engineering/message-queues/replay":
            event_id = str(data.get("eventId") or "")
            events = self.store.all("SELECT * FROM message_queue_events WHERE id = ? AND user_id = ?", (event_id, uid))
            if not events:
                return ({"ok": False, "error": "Message history item was not found."}, 404)
            event = events[0]
            data = {"profileId": data.get("profileId") or event.get("profile_id"),
                    "destination": data.get("destination") or event.get("destination"),
                    "payload": event.get("payload_preview") or "", "headers": _json(event.get("headers"), {})}
            route = "/api/engineering/message-queues/publish"
        if route == "/api/engineering/message-queues/publish":
            profile_id = str(data.get("profileId") or "")
            destination = str(data.get("destination") or "").strip()
            rows = self.store.all("SELECT * FROM message_queue_profiles WHERE id = ? AND user_id = ?", (profile_id, uid))
            if not rows or not destination:
                fields = {}
                if not rows: fields["profileId"] = "Select a saved broker profile."
                if not destination: fields["destination"] = "Topic or queue is required."
                return ({"ok": False, "error": "A broker profile and destination are required.", "fields": fields}, 400)
            profile, runtime = rows[0], self._queue_runtime()
            kind = profile["queue_type"]
            if not runtime.get(kind):
                package = "kafka-python" if kind == "kafka" else "pika"
                return ({"ok": False, "available": False,
                         "error": "Install %s from requirements-optional.txt to publish to %s." % (package, kind)}, 424)
            config = _json(profile.get("config"), {})
            payload = str(data.get("payload") or "")
            headers = data.get("headers") if isinstance(data.get("headers"), dict) else {}
            event_id = uuid.uuid4().hex
            try:
                if kind == "kafka":
                    from kafka import KafkaProducer  # type: ignore
                    producer = KafkaProducer(bootstrap_servers=[x.strip() for x in str(config.get("servers") or "").split(",") if x.strip()])
                    producer.send(destination, payload.encode(), headers=[(str(k), str(v).encode()) for k, v in headers.items()]).get(timeout=30)
                    producer.close(timeout=10)
                else:
                    import pika  # type: ignore
                    connection = pika.BlockingConnection(pika.ConnectionParameters(host=str(config.get("host") or "localhost"), port=int(config.get("port") or 5672), virtual_host=str(config.get("vhost") or "/")))
                    channel = connection.channel()
                    channel.basic_publish(exchange=str(config.get("exchange") or ""), routing_key=destination,
                                          body=payload.encode(), properties=pika.BasicProperties(headers=headers))
                    connection.close()
                status, error = "published", ""
            except Exception as exc:  # broker/library errors are returned, not leaked as 500s
                status, error = "failed", str(exc)[:1000]
            self.store.upsert("message_queue_events", "id", {"id": event_id, "user_id": uid, "profile_id": profile_id,
                "direction": "publish", "destination": destination, "headers": json.dumps(headers),
                "payload_preview": payload[:4000], "status": status, "error": error, "created_at": _now()})
            return ({"ok": status == "published", "eventId": event_id, "status": status, "error": error}, 200 if status == "published" else 502)
        return None
