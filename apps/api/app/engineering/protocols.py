"""Protocol Studio backend: WebSocket and Server-Sent Events through the app server.

Why a proxy: a browser WebSocket / EventSource cannot send custom headers, so any API that needs
``Authorization``, ``X-API-KEY`` or a session cookie could not be reached from the old in-browser
Protocol panel. Here the connection is opened by this process (stdlib only, like /api/send), with
whatever headers the user configured, and the browser follows it by long-polling an event log.

Routes (all per signed-in user):
  POST /api/proto/connect   {kind:'websocket'|'sse', url, headers:{}, protocols:[], method, body,
                             insecure, reconnect}                       -> {id, session}
  POST /api/proto/send      {id, data, binary:false}                    -> {ok}
  POST /api/proto/close     {id}                                        -> {ok}
  GET  /api/proto/events    ?id=&after=<seq>&wait=<seconds, max 25>     -> {events, session, next}
  GET  /api/proto/sessions                                              -> {sessions}
  POST /api/graphql/introspect {url, headers, insecure}                 -> {schema summary}
"""

from __future__ import annotations

import base64
import hashlib
import http.client
import json
import os
import socket
import ssl
import struct
import sys
import threading
import time
import uuid
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlsplit

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_EVENTS = 2000                 # per session, oldest dropped first
MAX_LOGGED_BYTES = 256 * 1024     # a single message is truncated in the log beyond this
MAX_FRAME_BYTES = 16 * 1024 * 1024
MAX_SESSIONS_PER_USER = 20
IDLE_CLOSE_SECONDS = 15 * 60      # nobody polled for this long -> close the upstream connection
RESERVED_WS_HEADERS = {"host", "upgrade", "connection", "sec-websocket-key", "sec-websocket-version",
                       "sec-websocket-extensions", "sec-websocket-protocol", "content-length"}


def _now_ms() -> int:
    return int(time.time() * 1000)


def _ssl_context(insecure: bool) -> ssl.SSLContext:
    ctx = ssl.create_default_context()
    if insecure or "--insecure" in sys.argv:         # same switch as /api/send (python app.py --insecure)
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
    return ctx


def _clean_headers(headers: Any) -> Dict[str, str]:
    out: Dict[str, str] = {}
    if isinstance(headers, dict):
        items = headers.items()
    elif isinstance(headers, list):
        items = [(h.get("key") or h.get("k"), h.get("value", h.get("v"))) for h in headers
                 if isinstance(h, dict) and h.get("disabled") is not True and h.get("on") is not False]
    else:
        items = []
    for k, v in items:
        k = str(k or "").strip()
        if not k or "\r" in k or "\n" in k or ":" in k:
            continue
        out[k] = str("" if v is None else v).replace("\r", " ").replace("\n", " ")
    return out


# --------------------------------------------------------------------------- #
#  Session + event log                                                         #
# --------------------------------------------------------------------------- #
class Session:
    def __init__(self, uid: str, kind: str, url: str):
        self.id = uuid.uuid4().hex[:16]
        self.uid, self.kind, self.url = uid, kind, url
        self.state = "connecting"          # connecting | open | reconnecting | closed | error
        self.error = ""
        self.protocol = ""
        self.status: Optional[int] = None
        self.response_headers: Dict[str, str] = {}
        self.created = _now_ms()
        self.last_poll = time.time()
        self.events: List[Dict[str, Any]] = []
        self.seq = 0
        self.stats = {"in": 0, "out": 0, "bytesIn": 0, "bytesOut": 0}
        self.cond = threading.Condition()
        self.closing = threading.Event()
        self.sock: Optional[socket.socket] = None
        self.sock_lock = threading.Lock()
        self.stream: Any = None

    def emit(self, direction: str, type_: str, data: Any = "", **extra: Any) -> None:
        with self.cond:
            self.seq += 1
            size = extra.pop("size", None)
            if isinstance(data, (bytes, bytearray)):
                size = len(data) if size is None else size
                data = base64.b64encode(bytes(data[:MAX_LOGGED_BYTES])).decode()
                extra["encoding"] = "base64"
            elif isinstance(data, str):
                raw_len = len(data.encode("utf-8", "replace"))
                size = raw_len if size is None else size
                if raw_len > MAX_LOGGED_BYTES:
                    data = data.encode("utf-8", "replace")[:MAX_LOGGED_BYTES].decode("utf-8", "ignore")
                    extra["truncated"] = True
            event = {"seq": self.seq, "t": _now_ms(), "dir": direction, "type": type_, "data": data}
            if size is not None:
                event["size"] = size
            event.update({k: v for k, v in extra.items() if v not in (None, "")})
            self.events.append(event)
            if len(self.events) > MAX_EVENTS:
                del self.events[: len(self.events) - MAX_EVENTS]
            if direction == "in" and type_ in ("text", "binary", "event"):
                self.stats["in"] += 1
                self.stats["bytesIn"] += size or 0
            elif direction == "out":
                self.stats["out"] += 1
                self.stats["bytesOut"] += size or 0
            self.cond.notify_all()
        _signal_change()

    def set_state(self, state: str, error: str = "") -> None:
        with self.cond:
            self.state = state
            if error:
                self.error = error
            self.cond.notify_all()
        _signal_change()

    def snapshot(self) -> Dict[str, Any]:
        return {"id": self.id, "kind": self.kind, "url": self.url, "state": self.state, "error": self.error,
                "protocol": self.protocol, "status": self.status, "responseHeaders": self.response_headers,
                "created": self.created, "stats": dict(self.stats), "lastSeq": self.seq}

    def wait_events(self, after: int, wait: float) -> List[Dict[str, Any]]:
        self.last_poll = time.time()
        deadline = time.time() + max(0.0, min(wait, MAX_POLL_WAIT))
        with self.cond:
            while self.seq <= after and self.state not in ("closed", "error") and time.time() < deadline:
                self.cond.wait(timeout=max(0.05, deadline - time.time()))
            return [e for e in self.events if e["seq"] > after]


_SESSIONS: Dict[str, Session] = {}
_LOCK = threading.Lock()
# One change signal for ALL sessions, so a single request (POST /api/proto/poll) can wait on every open
# connection at once. Browsers allow ~6 connections per origin; one long-poll per WebSocket/SSE session
# used them up quickly and stalled the rest of the UI. Lock order: a session's cond is never held while
# acquiring _CHANGED's waiters' side for long (notify only), and poll() releases _CHANGED before reading.
_CHANGED = threading.Condition()
_VERSION = [0]
MAX_POLL_WAIT = 10.0


def _signal_change() -> None:
    with _CHANGED:
        _VERSION[0] += 1
        _CHANGED.notify_all()


def _reap_idle() -> None:
    cutoff = time.time() - IDLE_CLOSE_SECONDS
    with _LOCK:
        stale = [s for s in _SESSIONS.values() if s.last_poll < cutoff]
        for s in stale:
            _SESSIONS.pop(s.id, None)
    for s in stale:
        _close_session(s, "idle: nobody watched this connection for 15 minutes")


def _get(uid: str, sid: str) -> Optional[Session]:
    with _LOCK:
        s = _SESSIONS.get(sid)
    return s if s and s.uid == uid else None


def _close_session(s: Session, reason: str = "closed by user") -> None:
    if s.closing.is_set():
        return
    s.closing.set()
    if s.kind == "websocket" and s.sock and s.state == "open":
        try:
            _ws_send_frame(s, 0x8, struct.pack("!H", 1000) + reason.encode()[:120])
        except OSError:
            pass
    for obj in (s.sock, s.stream):
        try:
            if obj is not None:
                obj.close()
        except Exception:
            pass
    if s.state not in ("closed", "error"):
        s.emit("sys", "close", reason)
        s.set_state("closed")


# --------------------------------------------------------------------------- #
#  WebSocket client (RFC 6455, stdlib)                                         #
# --------------------------------------------------------------------------- #
def _ws_send_frame(s: Session, opcode: int, payload: bytes) -> None:
    header = bytearray([0x80 | opcode])
    n = len(payload)
    if n < 126:
        header.append(0x80 | n)
    elif n < 65536:
        header.append(0x80 | 126)
        header += struct.pack("!H", n)
    else:
        header.append(0x80 | 127)
        header += struct.pack("!Q", n)
    mask = os.urandom(4)
    header += mask
    masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
    with s.sock_lock:
        if s.sock is None:
            raise OSError("not connected")
        s.sock.sendall(bytes(header) + masked)


class _Reader:
    def __init__(self, sock: socket.socket, buffered: bytes = b""):
        self.sock, self.buf = sock, bytearray(buffered)

    def exact(self, n: int) -> bytes:
        while len(self.buf) < n:
            chunk = self.sock.recv(max(65536, n - len(self.buf)))
            if not chunk:
                raise ConnectionError("connection closed by server")
            self.buf += chunk
        out = bytes(self.buf[:n])
        del self.buf[:n]
        return out


def _ws_open(s: Session, spec: Dict[str, Any]) -> None:
    url = s.url
    if url.startswith("http://"):
        url = "ws://" + url[7:]
    elif url.startswith("https://"):
        url = "wss://" + url[8:]
    parts = urlsplit(url)
    if parts.scheme not in ("ws", "wss") or not parts.hostname:
        raise ValueError("WebSocket URL must start with ws:// or wss://")
    secure = parts.scheme == "wss"
    port = parts.port or (443 if secure else 80)
    raw = socket.create_connection((parts.hostname, port), timeout=15)
    sock: socket.socket = _ssl_context(bool(spec.get("insecure"))).wrap_socket(raw, server_hostname=parts.hostname) if secure else raw
    key = base64.b64encode(os.urandom(16)).decode()
    path = (parts.path or "/") + ("?" + parts.query if parts.query else "")
    host = parts.hostname if parts.port in (None, 80, 443) else "%s:%d" % (parts.hostname, parts.port)
    lines = ["GET %s HTTP/1.1" % path, "Host: %s" % host, "Upgrade: websocket", "Connection: Upgrade",
             "Sec-WebSocket-Key: %s" % key, "Sec-WebSocket-Version: 13"]
    protocols = [str(p).strip() for p in (spec.get("protocols") or []) if str(p).strip()]
    if protocols:
        lines.append("Sec-WebSocket-Protocol: %s" % ", ".join(protocols))
    for k, v in _clean_headers(spec.get("headers")).items():
        if k.lower() not in RESERVED_WS_HEADERS:
            lines.append("%s: %s" % (k, v))
    sock.sendall(("\r\n".join(lines) + "\r\n\r\n").encode("utf-8"))
    buf = b""
    while b"\r\n\r\n" not in buf:
        chunk = sock.recv(4096)
        if not chunk:
            raise ConnectionError("server closed the connection during the handshake")
        buf += chunk
        if len(buf) > 64 * 1024:
            raise ConnectionError("handshake response too large")
    head, rest = buf.split(b"\r\n\r\n", 1)
    status_line, *header_lines = head.decode("iso-8859-1").split("\r\n")
    try:
        status = int(status_line.split(" ", 2)[1])
    except (IndexError, ValueError):
        raise ConnectionError("not an HTTP response: %s" % status_line[:80])
    headers = {}
    for line in header_lines:
        if ":" in line:
            k, v = line.split(":", 1)
            headers[k.strip()] = v.strip()
    s.status, s.response_headers = status, headers
    if status != 101:
        body = rest[:300].decode("utf-8", "replace").strip()
        raise ConnectionError("handshake rejected: HTTP %d%s" % (status, (" — " + body) if body else ""))
    lower = {k.lower(): v for k, v in headers.items()}
    expected = base64.b64encode(hashlib.sha1((key + WS_GUID).encode()).digest()).decode()
    if lower.get("sec-websocket-accept") != expected:
        raise ConnectionError("handshake failed: bad Sec-WebSocket-Accept")
    s.protocol = lower.get("sec-websocket-protocol", "")
    sock.settimeout(None)
    s.sock = sock
    s.set_state("open")
    s.emit("sys", "open", "Connected (HTTP 101)" + (" · subprotocol " + s.protocol if s.protocol else ""))
    reader = _Reader(sock, rest)
    fragments: List[bytes] = []
    frag_opcode = 0
    while not s.closing.is_set():
        b1, b2 = reader.exact(2)
        fin, opcode = b1 & 0x80, b1 & 0x0F
        n = b2 & 0x7F
        if n == 126:
            n = struct.unpack("!H", reader.exact(2))[0]
        elif n == 127:
            n = struct.unpack("!Q", reader.exact(8))[0]
        if n > MAX_FRAME_BYTES:
            raise ConnectionError("frame larger than %d MB" % (MAX_FRAME_BYTES // (1024 * 1024)))
        mask = reader.exact(4) if b2 & 0x80 else b""
        payload = reader.exact(n)
        if mask:
            payload = bytes(c ^ mask[i % 4] for i, c in enumerate(payload))
        if opcode == 0x9:                                  # ping -> pong
            _ws_send_frame(s, 0xA, payload)
            s.emit("sys", "ping", payload.decode("utf-8", "replace"))
            continue
        if opcode == 0xA:
            s.emit("sys", "pong", payload.decode("utf-8", "replace"))
            continue
        if opcode == 0x8:
            code = struct.unpack("!H", payload[:2])[0] if len(payload) >= 2 else 1005
            reason = payload[2:].decode("utf-8", "replace")
            try:
                _ws_send_frame(s, 0x8, payload[:2])
            except OSError:
                pass
            s.emit("sys", "close", "Server closed: %d%s" % (code, (" " + reason) if reason else ""), code=code)
            s.set_state("closed")
            return
        if opcode in (0x1, 0x2):
            frag_opcode, fragments = opcode, [payload]
        elif opcode == 0x0:
            fragments.append(payload)
        if not fin:
            continue
        message = b"".join(fragments)
        fragments = []
        if frag_opcode == 0x1:
            s.emit("in", "text", message.decode("utf-8", "replace"), size=len(message))
        else:
            s.emit("in", "binary", message)


# --------------------------------------------------------------------------- #
#  Server-Sent Events client                                                   #
# --------------------------------------------------------------------------- #
def _sse_open(s: Session, spec: Dict[str, Any]) -> None:
    parts = urlsplit(s.url)
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise ValueError("SSE URL must start with http:// or https://")
    method = str(spec.get("method") or "GET").upper()
    body = spec.get("body")
    body_bytes = body.encode("utf-8") if isinstance(body, str) and body and method != "GET" else None
    reconnect = spec.get("reconnect", True) is not False
    last_id, retry_ms, attempts = "", 3000, 0
    while not s.closing.is_set():
        conn_cls = http.client.HTTPSConnection if parts.scheme == "https" else http.client.HTTPConnection
        kwargs: Dict[str, Any] = {"timeout": 60}
        if parts.scheme == "https":
            kwargs["context"] = _ssl_context(bool(spec.get("insecure")))
        conn = conn_cls(parts.hostname, parts.port, **kwargs)
        s.stream = conn
        headers = {"Accept": "text/event-stream", "Cache-Control": "no-cache"}
        headers.update(_clean_headers(spec.get("headers")))
        if last_id:
            headers["Last-Event-ID"] = last_id
        path = (parts.path or "/") + ("?" + parts.query if parts.query else "")
        try:
            conn.request(method, path, body=body_bytes, headers=headers)
            resp = conn.getresponse()
            s.status, s.response_headers = resp.status, dict(resp.getheaders())
            ctype = resp.getheader("Content-Type", "")
            if resp.status != 200:
                text = resp.read(300).decode("utf-8", "replace").strip()
                raise ConnectionError("HTTP %d%s" % (resp.status, (" — " + text) if text else ""))
            if "text/event-stream" not in ctype:
                s.emit("sys", "warning", "Content-Type is %r, not text/event-stream" % ctype)
            s.set_state("open")
            s.emit("sys", "open", "Connected (HTTP 200)" + (" · resumed after %s" % last_id if last_id and attempts else ""))
            attempts = 0
            event_name, data_lines, event_id = "", [], None
            while not s.closing.is_set():
                raw = resp.fp.readline(MAX_LOGGED_BYTES + 2)
                if not raw:
                    break
                line = raw.decode("utf-8", "replace").rstrip("\r\n")
                if line == "":
                    if data_lines:
                        if event_id is not None:
                            last_id = event_id
                        s.emit("in", "event", "\n".join(data_lines), event=event_name or "message", id=event_id)
                    event_name, data_lines, event_id = "", [], None
                    continue
                if line.startswith(":"):
                    continue                                   # comment / keep-alive
                field, _, value = line.partition(":")
                value = value[1:] if value.startswith(" ") else value
                if field == "data":
                    data_lines.append(value)
                elif field == "event":
                    event_name = value
                elif field == "id" and "\x00" not in value:
                    event_id = value
                elif field == "retry" and value.isdigit():
                    retry_ms = int(value)
            if s.closing.is_set():
                return
            s.emit("sys", "close", "Server ended the stream")
        except (OSError, http.client.HTTPException, ConnectionError) as exc:
            if s.closing.is_set():
                return
            if s.state == "connecting" or not reconnect:
                raise
            s.emit("sys", "error", str(exc) or exc.__class__.__name__)
        finally:
            try:
                conn.close()
            except Exception:
                pass
        attempts += 1
        if not reconnect or attempts > 20:
            s.set_state("closed")
            return
        s.set_state("reconnecting")
        s.emit("sys", "reconnect", "Reconnecting in %.1fs (attempt %d)" % (retry_ms / 1000, attempts))
        if s.closing.wait(retry_ms / 1000):
            return


def _run(s: Session, spec: Dict[str, Any]) -> None:
    try:
        (_ws_open if s.kind == "websocket" else _sse_open)(s, spec)
        if s.state not in ("closed", "error"):
            s.set_state("closed")
    except Exception as exc:  # noqa: BLE001 — every failure must reach the UI, never the thread's void
        if s.closing.is_set():
            return
        s.emit("sys", "error", str(exc) or exc.__class__.__name__)
        s.set_state("error", str(exc) or exc.__class__.__name__)
    finally:
        try:
            if s.sock:
                s.sock.close()
        except Exception:
            pass


# --------------------------------------------------------------------------- #
#  GraphQL introspection                                                       #
# --------------------------------------------------------------------------- #
INTROSPECTION = """query IntrospectionQuery { __schema { queryType { name } mutationType { name } subscriptionType { name }
 types { kind name description fields(includeDeprecated: true) { name description isDeprecated
   args { name type { ...T } defaultValue } type { ...T } }
   inputFields { name type { ...T } } enumValues(includeDeprecated: true) { name } } } }
fragment T on __Type { kind name ofType { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }"""


def _type_ref(t: Optional[Dict[str, Any]]) -> str:
    if not t:
        return ""
    if t.get("kind") == "NON_NULL":
        return _type_ref(t.get("ofType")) + "!"
    if t.get("kind") == "LIST":
        return "[" + _type_ref(t.get("ofType")) + "]"
    return t.get("name") or ""


def summarize_schema(schema: Dict[str, Any]) -> Dict[str, Any]:
    """Compact, UI-friendly view of an introspection result (pure; unit-tested)."""
    types = [t for t in schema.get("types") or [] if not str(t.get("name", "")).startswith("__")]
    by_name = {t["name"]: t for t in types if t.get("name")}

    def fields_of(name: Optional[str]) -> List[Dict[str, Any]]:
        t = by_name.get(name or "") or {}
        return [{"name": f["name"], "type": _type_ref(f.get("type")), "description": f.get("description") or "",
                 "deprecated": bool(f.get("isDeprecated")),
                 "args": [{"name": a["name"], "type": _type_ref(a.get("type")), "default": a.get("defaultValue")}
                          for a in f.get("args") or []]}
                for f in t.get("fields") or []]

    roots = {k: (schema.get(k) or {}).get("name") for k in ("queryType", "mutationType", "subscriptionType")}
    return {
        "query": fields_of(roots["queryType"]),
        "mutation": fields_of(roots["mutationType"]),
        "subscription": fields_of(roots["subscriptionType"]),
        "types": [{"name": t["name"], "kind": t.get("kind"),
                   "fields": [{"name": f["name"], "type": _type_ref(f.get("type"))} for f in (t.get("fields") or t.get("inputFields") or [])],
                   "enum": [e["name"] for e in t.get("enumValues") or []]}
                  for t in types if t.get("kind") in ("OBJECT", "INPUT_OBJECT", "ENUM", "INTERFACE", "UNION")],
    }


def _introspect(data: Dict[str, Any]) -> Tuple[Dict[str, Any], int]:
    url = str(data.get("url") or "")
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.hostname:
        return {"ok": False, "error": "GraphQL endpoint must be an http(s) URL."}, 400
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    headers.update(_clean_headers(data.get("headers")))
    conn_cls = http.client.HTTPSConnection if parts.scheme == "https" else http.client.HTTPConnection
    kwargs: Dict[str, Any] = {"timeout": 30}
    if parts.scheme == "https":
        kwargs["context"] = _ssl_context(bool(data.get("insecure")))
    conn = conn_cls(parts.hostname, parts.port, **kwargs)
    try:
        conn.request("POST", (parts.path or "/") + ("?" + parts.query if parts.query else ""),
                     body=json.dumps({"query": INTROSPECTION}).encode(), headers=headers)
        resp = conn.getresponse()
        text = resp.read(32 * 1024 * 1024).decode("utf-8", "replace")
    except (OSError, http.client.HTTPException) as exc:
        return {"ok": False, "error": "Could not reach the endpoint: %s" % exc}, 502
    finally:
        conn.close()
    try:
        payload = json.loads(text)
    except ValueError:
        return {"ok": False, "error": "HTTP %d — response is not JSON" % resp.status}, 502
    schema = ((payload or {}).get("data") or {}).get("__schema")
    if not schema:
        errors = (payload or {}).get("errors") or []
        msg = "; ".join(str(e.get("message", e)) for e in errors[:3]) if errors else "no __schema in response"
        return {"ok": False, "error": "Introspection failed (HTTP %d): %s" % (resp.status, msg)}, 502
    return {"ok": True, "status": resp.status, "schema": summarize_schema(schema)}, 200


# --------------------------------------------------------------------------- #
#  Route entry points (called from EngineeringService)                        #
# --------------------------------------------------------------------------- #
def handle_get(route: str, qs: Dict[str, List[str]], uid: str) -> Optional[Tuple[Dict[str, Any], int]]:
    if route == "/api/proto/events":
        _reap_idle()
        s = _get(uid, (qs.get("id") or [""])[0])
        if not s:
            return {"ok": False, "error": "Unknown or expired connection.", "gone": True}, 404
        try:
            after = int((qs.get("after") or ["0"])[0])
            wait = float((qs.get("wait") or ["20"])[0])
        except ValueError:
            after, wait = 0, 20.0
        events = s.wait_events(after, wait)
        return {"ok": True, "events": events, "session": s.snapshot(),
                "next": events[-1]["seq"] if events else after}, 200
    if route == "/api/proto/sessions":
        _reap_idle()
        with _LOCK:
            mine = [s.snapshot() for s in _SESSIONS.values() if s.uid == uid]
        return {"ok": True, "sessions": mine}, 200
    return None


def poll_many(uid: str, cursors: Dict[str, Any], wait: float) -> Dict[str, Any]:
    """Wait (<= MAX_POLL_WAIT s) until ANY of the given sessions has news, then return all of them."""
    _reap_idle()
    wait = max(0.0, min(float(wait or 0), MAX_POLL_WAIT))
    deadline = time.time() + wait
    ids = [str(k) for k in (cursors or {})][:50]

    def collect() -> Tuple[Dict[str, Any], List[str], bool]:
        out, gone, news = {}, [], False
        for sid in ids:
            s = _get(uid, sid)
            if not s:
                gone.append(sid)
                continue
            s.last_poll = time.time()
            try:
                after = int(cursors.get(sid) or 0)
            except (TypeError, ValueError):
                after = 0
            with s.cond:
                events = [e for e in s.events if e["seq"] > after]
            snap = s.snapshot()
            if events:      # closing always emits a "close"/"error" event, so final states arrive as news too
                news = True
            out[sid] = {"events": events, "session": snap, "next": events[-1]["seq"] if events else after}
        return out, gone, news or bool(gone)

    while True:
        with _CHANGED:
            version = _VERSION[0]
        out, gone, news = collect()
        remaining = deadline - time.time()
        if news or remaining <= 0 or not ids:
            return {"ok": True, "sessions": out, "gone": gone}
        with _CHANGED:
            if _VERSION[0] == version:
                _CHANGED.wait(timeout=remaining)


def handle_post(route: str, data: Dict[str, Any], uid: str) -> Optional[Tuple[Dict[str, Any], int]]:
    if route == "/api/proto/poll":
        cursors = data.get("cursors") if isinstance(data.get("cursors"), dict) else {}
        return poll_many(uid, cursors, data.get("wait", MAX_POLL_WAIT)), 200
    if route == "/api/proto/connect":
        _reap_idle()
        kind = str(data.get("kind") or "")
        url = str(data.get("url") or "").strip()
        if kind not in ("websocket", "sse"):
            return {"ok": False, "error": "kind must be websocket or sse"}, 400
        if not url:
            return {"ok": False, "error": "URL is required.", "fields": {"url": "Required"}}, 400
        with _LOCK:
            if sum(1 for s in _SESSIONS.values() if s.uid == uid and s.state not in ("closed", "error")) >= MAX_SESSIONS_PER_USER:
                return {"ok": False, "error": "Too many open connections — close some first."}, 429
            s = Session(uid, kind, url)
            _SESSIONS[s.id] = s
        threading.Thread(target=_run, args=(s, data), name="proto-%s" % s.id, daemon=True).start()
        return {"ok": True, "id": s.id, "session": s.snapshot()}, 200
    if route == "/api/proto/send":
        s = _get(uid, str(data.get("id") or ""))
        if not s:
            return {"ok": False, "error": "Unknown or expired connection.", "gone": True}, 404
        if s.kind != "websocket":
            return {"ok": False, "error": "Only WebSocket connections accept messages."}, 400
        if s.state != "open":
            return {"ok": False, "error": "Connection is %s." % s.state}, 409
        text = str(data.get("data") or "")
        try:
            if data.get("binary"):
                payload = base64.b64decode(text)
                _ws_send_frame(s, 0x2, payload)
                s.emit("out", "binary", payload)
            else:
                _ws_send_frame(s, 0x1, text.encode("utf-8"))
                s.emit("out", "text", text)
        except (OSError, ValueError) as exc:
            return {"ok": False, "error": "Send failed: %s" % exc}, 502
        return {"ok": True, "session": s.snapshot()}, 200
    if route == "/api/proto/close":
        s = _get(uid, str(data.get("id") or ""))
        if s:
            _close_session(s)
            with _LOCK:
                _SESSIONS.pop(s.id, None) if data.get("forget") else None
        return {"ok": True}, 200
    if route == "/api/graphql/introspect":
        return _introspect(data)
    return None
