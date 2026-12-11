"""
Local API client — Python backend with PostgreSQL storage.

    python app.py                                  # http://localhost:8000
    python app.py 8080                             # custom port
    python app.py --db postgresql://user:pw@host:5432/apiclient
    python app.py --insecure                       # skip TLS verification

Database
--------
Set the connection string with --db, or the DATABASE_URL environment variable.
Default: postgresql://postgres:postgres@localhost:5432/apiclient
Needs one driver: pip install "psycopg[binary]"   (or psycopg2-binary)
If neither the driver nor the server is available the app falls back to a local
SQLite file (workspace.db) so it always starts — the console says which one is live.

Excel
-----
.xlsx is read with openpyxl when installed, otherwise by a small built-in reader.
.csv works with no dependency at all.

Everything the client does goes through this process, so CORS never applies and
every header is sent exactly as configured.
"""

import ast
import base64
import collections
import copy
import contextlib
import csv
import difflib
import gzip
import hashlib
import http.client
import io
import json
import os
from pathlib import Path
import random
import re
import secrets
import socket
import ssl
import sys
import threading
import queue
import traceback
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import webbrowser
import xml.etree.ElementTree as ET
import zipfile
import zlib
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UI_FILE = os.path.join(HERE, "postman-clone.html")


def _early_arg(flag, default=None):
    """Read bootstrap arguments before the service modules are imported."""
    if flag in sys.argv:
        index = sys.argv.index(flag)
        if index + 1 < len(sys.argv):
            return sys.argv[index + 1]
    return default


DATA_DIR = os.path.abspath(os.path.expanduser(_early_arg("--data-dir", HERE)))
os.makedirs(DATA_DIR, mode=0o700, exist_ok=True)
os.environ.setdefault("API_WORKSPACE_DATA_DIR", DATA_DIR)
SQLITE_FILE = os.path.join(DATA_DIR, "workspace.db")

from .engineering import EngineeringService
from .services.application_data import ApplicationDataPaths
from .services.observability_runtime import OBSERVABILITY
from .services.retention import RetentionService

APP_PATHS = ApplicationDataPaths.from_env(DATA_DIR).ensure()

_STORAGE_DEFAULTS = {
    "engine": "sqlite", "host": "localhost", "port": 5432,
    "database": "apiclient", "username": "postgres",
    "sslMode": "prefer", "caCertificate": "",
}

def _storage_config_path():
    return APP_PATHS.config / "storage.json"


def _load_storage_config():
    config = dict(_STORAGE_DEFAULTS)
    try:
        raw = json.loads(_storage_config_path().read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            # Rust uses camelCase when crossing IPC but serde stores the struct's
            # snake_case field names in JSON. Accept both so Python/browser and
            # Tauri desktop always see the same config file.
            config.update({
                "engine": raw.get("engine", config["engine"]),
                "host": raw.get("host", config["host"]),
                "port": raw.get("port", config["port"]),
                "database": raw.get("database", config["database"]),
                "username": raw.get("username", config["username"]),
                "sslMode": raw.get("sslMode", raw.get("ssl_mode", config["sslMode"])),
                "caCertificate": raw.get("caCertificate", raw.get("ca_certificate", config["caCertificate"])),
            })
    except Exception:
        pass
    try: config["port"] = int(config.get("port") or 5432)
    except (TypeError, ValueError): config["port"] = 5432
    config["engine"] = "postgres" if str(config.get("engine") or "").lower() == "postgres" else "sqlite"
    return config


def _save_storage_config(config):
    clean = dict(_STORAGE_DEFAULTS)
    clean.update({k: config.get(k, clean[k]) for k in clean})
    clean["engine"] = "postgres" if str(clean.get("engine") or "").lower() == "postgres" else "sqlite"
    clean["port"] = int(clean.get("port") or 5432)
    if clean["engine"] == "postgres" and not all(str(clean.get(k) or "").strip() for k in ("host", "database", "username")):
        raise ValueError("Host, database and username are required for PostgreSQL.")
    payload = {
        "engine": clean["engine"], "host": str(clean["host"]), "port": clean["port"],
        "database": str(clean["database"]), "username": str(clean["username"]),
        "ssl_mode": str(clean.get("sslMode") or "prefer"),
        "ca_certificate": str(clean.get("caCertificate") or ""),
    }
    path = _storage_config_path(); path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(temp, path)
    return clean


def _storage_secret_service():
    from .services.secrets import SecretStorageService
    return SecretStorageService()


def _storage_password():
    try: return _storage_secret_service().get("postgres", "default")
    except Exception: return ""


def _storage_view():
    config = _load_storage_config()
    return {**config, "hasPassword": bool(_storage_password())}


def _postgres_connect_from_config(config, password=None, timeout=5):
    driver = None
    try:
        import psycopg as driver  # type: ignore[import-not-found]
    except ImportError:
        try: import psycopg2 as driver  # type: ignore[import-not-found]  # noqa: F811
        except ImportError as exc: raise RuntimeError('No PostgreSQL driver found. Install "psycopg[binary]".') from exc
    kwargs = {
        "host": str(config.get("host") or "localhost"), "port": int(config.get("port") or 5432),
        "dbname": str(config.get("database") or ""), "user": str(config.get("username") or ""),
        "password": password if password is not None else _storage_password(),
        "connect_timeout": int(timeout), "sslmode": str(config.get("sslMode") or "prefer"),
    }
    ca = str(config.get("caCertificate") or "").strip()
    if ca: kwargs["sslrootcert"] = ca
    return driver.connect(**kwargs)


def _postgres_dsn_from_config(config, password):
    from urllib.parse import quote
    user = quote(str(config.get("username") or ""), safe="")
    secret = quote(str(password or ""), safe="")
    host = str(config.get("host") or "localhost")
    port = int(config.get("port") or 5432)
    database = quote(str(config.get("database") or ""), safe="")
    query = "sslmode=" + quote(str(config.get("sslMode") or "prefer"), safe="")
    ca = str(config.get("caCertificate") or "").strip()
    if ca: query += "&sslrootcert=" + quote(ca, safe="")
    return "postgresql://%s:%s@%s:%s/%s?%s" % (user, secret, host, port, database, query)

MAX_STORED_BODY = 200_000          # characters kept per response in the database
# Collection tab (V12): collection-level fields stored in collections.meta (JSON).
COLLECTION_META_KEYS = ("description", "auth", "preRequest", "tests", "pinnedEnvs", "defaultEnv", "createdAt", "folderDocs")

# Runner item fields kept in run_items.details (JSON) for the Run Results console.
RUN_ITEM_DETAIL_KEYS = ("statusText", "sentHeaders", "redirects", "finalUrl", "executionId", "at",
                        "bodyTruncated", "contentType", "timeline", "network", "preRequest",
                        "scriptResults", "scriptLogs", "scriptError", "logsDisabled", "responseNotPersisted")
# Saved/last responses are what the UI reloads after F5, so they need the whole
# body — cutting a JSON payload mid-way (e.g. a large fileBase64 field) turns it
# into invalid JSON and Pretty/Tree/Table can no longer parse it. History and run
# items keep the smaller MAX_STORED_BODY cap above.
try:
    MAX_STORED_RESPONSE_BODY = max(MAX_STORED_BODY,
                                   int(os.environ.get("AEW_MAX_STORED_RESPONSE_CHARS", "10000000")))
except ValueError:
    MAX_STORED_RESPONSE_BODY = 10_000_000
DB_SLOW_QUERY_MS = max(0.0, float(os.environ.get("DB_SLOW_QUERY_MS", "50")))
HISTORY_WRITES = [0]
NOTE_WRITES = [0]
DEFAULT_DSN = "postgresql://postgres:postgres@localhost:5432/apiclient"

# --------------------------------------------------------------------------- #
#  Accounts                                                                    #
# --------------------------------------------------------------------------- #
# Sessions live in memory only, never in the database: that is what makes
# restarting the process ("bật python") force everyone to log in again, while
# closing the browser tab (server left running) does not — the browser keeps the
# cookie, and the in-memory session it points at is still good.
SESSIONS = {}                       # token -> {"user_id": ..., "created_at": ...}
SESSIONS_LOCK = threading.RLock()
RESTART_REQUIRED = False
SESSION_COOKIE = "session"
SESSION_MAX_AGE = 60 * 60 * 24 * 30   # the cookie itself lasts 30 days in the browser

# --------------------------------------------------------------------------- #
# Request performance tracing                                                  #
# --------------------------------------------------------------------------- #
# V109: opt-in. Every request used to print 13 [PERF] lines; on a Windows console (cmd / PowerShell)
# each print is a slow, serialised write, so a page load (~70 requests) and every Send poll paid for
# ~900 console lines. Set API_PERF_LOG=1 to get the per-request breakdown back while diagnosing.
PERF_LOG_ENABLED = os.environ.get("API_PERF_LOG", "0").strip().lower() not in ("0", "false", "no", "off", "")
PERF_STATE = threading.local()


def perf_start(method, path):
    if not PERF_LOG_ENABLED:
        return
    PERF_STATE.data = {"method": method, "path": path, "started": time.perf_counter(), "parts": collections.defaultdict(float), "counts": collections.defaultdict(int)}
    print("[PERF] Request start method=%s path=%s" % (method, path))


def perf_add(name, elapsed_ms, count=1):
    if not PERF_LOG_ENABLED:
        return
    data = getattr(PERF_STATE, "data", None)
    if data is not None:
        data["parts"][name] += elapsed_ms
        data["counts"][name] += count


def perf_finish():
    if not PERF_LOG_ENABLED:
        return
    data = getattr(PERF_STATE, "data", None)
    if not data:
        return
    total = (time.perf_counter() - data["started"]) * 1000.0
    parts = data["parts"]
    counts = data["counts"]
    print("[PERF] Cache GET      : %.2f ms (%d)" % (parts["cache_get_ms"], counts["cache_get"]))
    print("[PERF] Cache connect  : %.2f ms (%d)" % (parts["cache_connect_ms"], counts["cache_connect"]))
    print("[PERF] Cache HIT/MISS : %d/%d (unavailable=%d)" % (counts["cache_hit"], counts["cache_miss"], counts["cache_unavailable"]))
    print("[PERF] Cache SET      : %.2f ms (%d)" % (parts["cache_set_ms"], counts["cache_set"]))
    print("[PERF] Cache DELETE   : %.2f ms (%d)" % (parts["cache_delete_ms"], counts["cache_delete"]))
    print("[PERF] Cache HIT      : %s" % (parts.get("cache_hit_last") == 1.0))
    print("[PERF] Database       : %.2f ms (%d)" % (parts["db_ms"], counts["db_query"]))
    print("[PERF] Deserialization: %.2f ms" % parts["cache_deserialize_ms"])
    print("[PERF] Serialization  : %.2f ms" % parts["response_serialize_ms"])
    known = sum(parts[k] for k in ("cache_get_ms", "cache_set_ms", "cache_delete_ms", "db_ms", "cache_deserialize_ms", "response_serialize_ms"))
    print("[PERF] Other/Business : %.2f ms" % max(0.0, total - known))
    print("[PERF] Total          : %.2f ms" % total)
    PERF_STATE.data = None


def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 200_000)
    return "%s$%s" % (salt, digest.hex())


def verify_password(password, stored):
    if not stored or "$" not in stored:
        return False
    salt, _ = stored.split("$", 1)
    return secrets.compare_digest(hash_password(password, salt), stored)


def arg(flag, default=None):
    if flag in sys.argv:
        i = sys.argv.index(flag)
        if i + 1 < len(sys.argv):
            return sys.argv[i + 1]
    return default


PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 8000)
INSECURE = "--insecure" in sys.argv
DESKTOP_MODE = "--desktop" in sys.argv
DESKTOP_TOKEN = arg("--desktop-token", "") or ""
_EXPLICIT_DSN = arg("--db") or os.environ.get("DATABASE_URL")
_SAVED_STORAGE = _load_storage_config()
_SAVED_STORAGE_PASSWORD = _storage_password()
_STORAGE_CONFIG_EXISTS = _storage_config_path().exists()

# Default storage policy: PostgreSQL-first, SQLite fallback.
#
# Precedence:
#   1. --sqlite explicitly forces SQLite for this process/session.
#   2. --db / DATABASE_URL is the PostgreSQL candidate when supplied.
#   3. A saved Storage configuration is the PostgreSQL candidate when present.
#   4. Otherwise probe the historical local default.
#
# A failed/missing PostgreSQL driver or failed connection falls back to SQLite
# unless API_WORKSPACE_REQUIRE_POSTGRES explicitly requests strict PostgreSQL.
if _EXPLICIT_DSN:
    DSN = _EXPLICIT_DSN
elif _STORAGE_CONFIG_EXISTS or _SAVED_STORAGE_PASSWORD:
    DSN = _postgres_dsn_from_config(_SAVED_STORAGE, _SAVED_STORAGE_PASSWORD)
else:
    DSN = DEFAULT_DSN

FORCE_SQLITE = "--sqlite" in sys.argv
REQUIRE_POSTGRES = os.environ.get("API_WORKSPACE_REQUIRE_POSTGRES", "").strip().lower() in ("1", "true", "yes", "on")
# Everything the app writes and compares is Ho Chi Minh time. Vietnam has no DST,
# so the offset is a constant +07:00; zoneinfo is used when it is available purely
# so the name shows up in logs.
try:
    from zoneinfo import ZoneInfo
    LOCAL_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
    TZ_NAME = "Asia/Ho_Chi_Minh"
except Exception:                                              # noqa: BLE001
    LOCAL_TZ = timezone(timedelta(hours=7), "Asia/Ho_Chi_Minh")
    TZ_NAME = "GMT+7"

now_local = lambda: datetime.now(LOCAL_TZ)
now_iso = lambda: now_local().isoformat(timespec="seconds")
# Runs need sub-second stamps: most collection runs finish well inside one second.
run_clock = lambda: now_local().isoformat(timespec="milliseconds")


def run_duration_ms(started, finished, items_ms=None):
    """Wall-clock duration of a run in ms, or None while it is still running."""
    if not started or not finished:
        return None
    try:
        diff = int(round((datetime.fromisoformat(str(finished)) - datetime.fromisoformat(str(started))).total_seconds() * 1000))
    except (TypeError, ValueError):
        return items_ms
    precise = "." in str(started)[:26] and "." in str(finished)[:26]
    if not precise and items_ms is not None and diff < 1000:
        # Same whole second (pre-V12 stamps): the request times are the best figure we have.
        return max(diff, items_ms)
    return max(0, diff)


# --------------------------------------------------------------------------- #
#  The signed-in user for the current request                                  #
# --------------------------------------------------------------------------- #
# One Store, shared by every thread the server spawns — REQUEST_USER carries who
# is asking, set once at the top of do_GET/do_POST after checking the session
# cookie, and read from wherever a query needs to be scoped to "my data". An
# admin who has chosen to view someone else's workspace gets VIEWING_AS instead:
# current_user_id() returns the account being viewed so every existing query
# scopes to it automatically, and is_viewing_as() lets write routes refuse to
# mutate what is, from this thread's point of view, someone else's data.
REQUEST_USER = threading.local()


def current_user():
    return getattr(REQUEST_USER, "user", None)


def current_user_id():
    u = current_user()
    if not u:
        return None
    return getattr(REQUEST_USER, "viewing_as", None) or u["id"]


def stale_workspace_write(handler, route):
    """V108: True when a write was sent by a page showing a DIFFERENT workspace than the session's current one.

    The page names its workspace on every write (X-AEW-Workspace-Owner, or ?owner= for a sendBeacon, which can't
    set headers). When an admin goes back from "View as <user>", the old page's last writes — the write-behind
    patch, its pagehide beacon, variables, recovery — reached the server after the switch and were applied to
    the admin's workspace (open tabs, environment, variables replaced with the viewed user's). A write without
    an owner (scripts, the CLI, old clients) is not checked."""
    if route in ("/api/admin/view-as", "/api/logout", "/api/login"):
        return False
    owner = handler.headers.get("X-AEW-Workspace-Owner")
    if not owner:
        try:
            owner = (urllib.parse.parse_qs(urllib.parse.urlparse(handler.path).query).get("owner") or [""])[0]
        except Exception:                                # noqa: BLE001
            owner = ""
    return bool(owner) and str(owner) != str(current_user_id())


def is_viewing_as():
    return bool(getattr(REQUEST_USER, "viewing_as", None))


def is_admin():
    u = current_user()
    return bool(u and u.get("role") == "admin")


def new_session(user_id):
    token = secrets.token_urlsafe(32)
    with SESSIONS_LOCK:
        SESSIONS[token] = {"user_id": user_id, "created_at": time.time(), "viewing_as": None}
    return token


def session_for(token):
    with SESSIONS_LOCK:
        return SESSIONS.get(token)


# --------------------------------------------------------------------------- #
#  Iso Studio: one account for the whole studio                                #
# --------------------------------------------------------------------------- #
# With STUDIO_SSO_SECRET set, this engine runs behind the studio gateway and keeps no sign-in of its own: the
# studio's accounts live in the Diagram engine. The gateway checks the Diagram session and sends who it is in
# X-Studio-User (base64url JSON: id, email, name, admin, studio) with X-Studio-Secret. Each studio account has
# an account here (users.external_id = its id): made on first use, kept in step (name, email, admin role), and
# never renumbered — rows, the knowledge vault and the OS-vault secrets are keyed by this engine's user id.
# Accounts that existed here before are moved to the Diagram engine once (GET/POST /api/studio/accounts…).
STUDIO_SSO_SECRET = os.environ.get("STUDIO_SSO_SECRET", "")
STUDIO_SESSIONS = {}                 # this engine's user id -> {"user_id", "viewing_as", "created_at", "last_seen"}
_STUDIO_USERNAME_RE = re.compile(r"[^A-Za-z0-9._-]+")


def studio_mode():
    return bool(STUDIO_SSO_SECRET)


def studio_from_gateway(headers):
    """True when the request carries the gateway's shared secret."""
    given = (headers.get("X-Studio-Secret") or "") if headers is not None else ""
    return bool(STUDIO_SSO_SECRET and given) and secrets.compare_digest(
        hashlib.sha256(given.encode("utf-8")).digest(), hashlib.sha256(STUDIO_SSO_SECRET.encode("utf-8")).digest())


def studio_identity(headers):
    """The studio account the gateway vouches for, or None (no header, or not from the gateway)."""
    if not studio_mode() or not headers.get("X-Studio-User") or not studio_from_gateway(headers):
        return None
    raw = headers.get("X-Studio-User") or ""
    try:
        who = json.loads(base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)).decode("utf-8"))
    except Exception:                                      # noqa: BLE001
        return None
    return who if isinstance(who, dict) and str(who.get("id") or "").strip() else None


def _studio_username(email, name):
    local = (email or "").split("@", 1)[0] or name or "user"
    base = _STUDIO_USERNAME_RE.sub("-", local).strip("-._")[:28] or "user"
    if len(base) < 3:
        base = (base + "-user")[:28]
    if not base[0].isalnum():
        base = "u" + base
    taken = {r["username"].lower() for r in store.all(
        "SELECT username FROM users WHERE LOWER(username) LIKE ?", (base.lower() + "%",))}
    if base.lower() not in taken:
        return base
    n = 2
    while ("%s-%d" % (base, n)).lower() in taken:
        n += 1
    return "%s-%d" % (base, n)


def studio_user(who):
    """This engine's account for a studio account: made on first use, then kept in step with it."""
    ext = str(who.get("id")).strip()
    role = "admin" if who.get("admin") else "user"
    email = str(who.get("email") or "").strip().lower()[:200] or None
    name = str(who.get("name") or "").strip()[:60]
    rows = store.all("SELECT * FROM users WHERE external_id = ?", (ext,))
    if rows:
        u = rows[0]
        want = {"role": role, "enabled": 1, "email": email, "display_name": name or u.get("display_name") or u["username"]}
        if any(u.get(k) != v for k, v in want.items()):
            store.run("UPDATE users SET role = ?, enabled = 1, email = ?, display_name = ? WHERE id = ?",
                      (role, email, want["display_name"], u["id"]))
            u = dict(u, **want)
        return u
    uid = uuid.uuid4().hex
    username = _studio_username(email, name)
    store.run("INSERT INTO users (id, username, password_hash, display_name, role, enabled, created_at,"
              " last_login_at, external_id, email) VALUES (?,?,?,?,?,?,?,?,?,?)",
              (uid, username, hash_password(secrets.token_urlsafe(24)), name or username, role, 1, now_iso(),
               now_iso(), ext, email))
    try:
        FEATURE_FLAGS.note_action("user", {"username": username, "id": uid, "role": role},
                                  text="%s started using the API module" % (name or username))
    except Exception:                                      # noqa: BLE001
        pass
    return store.all("SELECT * FROM users WHERE id = ?", (uid,))[0]


def studio_session(user_id):
    """The per-account state a cookie session kept (admin "view as", activity), for studio accounts."""
    with SESSIONS_LOCK:
        sess = STUDIO_SESSIONS.get(user_id)
        if sess is None:
            sess = STUDIO_SESSIONS[user_id] = {"user_id": user_id, "created_at": time.time(), "viewing_as": None,
                                               "last_seen": time.time()}
        return sess


# --------------------------------------------------------------------------- #
#  Storage                                                                     #
# --------------------------------------------------------------------------- #
SCHEMA = [
    # ---- accounts ----------------------------------------------------------- #
    """CREATE TABLE IF NOT EXISTS users(
         id TEXT PRIMARY KEY,
         username TEXT NOT NULL,
         password_hash TEXT NOT NULL,
         display_name TEXT,
         role TEXT NOT NULL DEFAULT 'user',        -- 'user' or 'admin'
         enabled INTEGER DEFAULT 1,
         created_at TEXT,
         last_login_at TEXT)""",
    "CREATE UNIQUE INDEX IF NOT EXISTS ux_users_username ON users(username)",

    # A workspace is three related tables:
    #   collections 1-n folders   (folders nest through folders.parent_id)
    #   collections 1-n requests
    #   folders     1-n requests
    # A request belongs to exactly one collection and optionally to one folder
    # inside it; folder_id NULL means it sits directly under the collection.
    """CREATE TABLE IF NOT EXISTS collections(
         id TEXT PRIMARY KEY,
         name TEXT NOT NULL,
         position INTEGER DEFAULT 0,
         updated_at TEXT)""",
    """CREATE TABLE IF NOT EXISTS folders(
         id TEXT PRIMARY KEY,
         collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
         parent_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
         name TEXT NOT NULL,
         position INTEGER DEFAULT 0,
         is_open INTEGER DEFAULT 1,
         updated_at TEXT)""",
    """CREATE TABLE IF NOT EXISTS requests(
         id TEXT PRIMARY KEY,
         collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
         folder_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
         name TEXT,
         position INTEGER DEFAULT 0,
         method TEXT,
         url TEXT,
         spec TEXT NOT NULL,
         updated_at TEXT)""",
    # ---- variables at every scope --------------------------------------- #
    # environment variables stay in `environments`; these are the other scopes.
    """CREATE TABLE IF NOT EXISTS variables(
         id TEXT PRIMARY KEY,
         scope TEXT NOT NULL,                      -- 'global' or 'collection'
         scope_id TEXT,                            -- collection id, NULL for global
         name TEXT NOT NULL,
         value TEXT,
         enabled INTEGER DEFAULT 1,
         secret INTEGER DEFAULT 0,
         updated_at TEXT)""",

    # ---- versioning and changelog ---------------------------------------- #
    """CREATE TABLE IF NOT EXISTS collection_versions(
         id TEXT PRIMARY KEY,
         collection_id TEXT NOT NULL,
         version INTEGER NOT NULL,
         label TEXT,
         snapshot TEXT NOT NULL,                   -- the whole collection as JSON
         request_count INTEGER,
         created_at TEXT)""",
    """CREATE TABLE IF NOT EXISTS changelog(
         id TEXT PRIMARY KEY,
         collection_id TEXT,
         version_id TEXT,
         action TEXT,                              -- added / changed / removed / restored
         target_type TEXT,                         -- request / folder / collection
         target_id TEXT,
         target_name TEXT,
         detail TEXT,
         created_at TEXT)""",

    # ---- mock server ------------------------------------------------------ #
    """CREATE TABLE IF NOT EXISTS mocks(
         id TEXT PRIMARY KEY,
         name TEXT,
         collection_id TEXT,
         request_id TEXT,
         method TEXT DEFAULT 'GET',
         path TEXT NOT NULL,                       -- served under /mock/<path>
         status INTEGER DEFAULT 200,
         headers TEXT,
         body TEXT,
         delay_ms INTEGER DEFAULT 0,
         enabled INTEGER DEFAULT 1,
         hits INTEGER DEFAULT 0,
         created_at TEXT)""",

    # ---- schema validation ------------------------------------------------ #
    """CREATE TABLE IF NOT EXISTS schemas(
         id TEXT PRIMARY KEY,
         request_id TEXT NOT NULL,
         kind TEXT NOT NULL,                       -- 'request' or 'response'
         spec TEXT NOT NULL,                       -- a JSON Schema document
         enabled INTEGER DEFAULT 1,
         updated_at TEXT)""",

    # ---- performance metrics ---------------------------------------------- #
    # Written on every call so the numbers survive history being pruned.
    """CREATE TABLE IF NOT EXISTS metrics_samples(
         id TEXT PRIMARY KEY,
         request_id TEXT,
         name TEXT,
         method TEXT,
         url TEXT,
         status INTEGER,
         time_ms INTEGER,
         size_bytes INTEGER,
         ok INTEGER,
         source TEXT,                              -- send / run / monitor
         run_id TEXT,
         created_at TEXT)""",

    # ---- flows: a named, ordered list of saved requests you can run in one
    # click — request_ids references rows in `requests`, resolved at run time
    # (via runSpec-equivalent server side) rather than duplicated here, so a
    # request edited later is what actually runs, not a stale copy of it. ---- #
    """CREATE TABLE IF NOT EXISTS flows(
         id TEXT PRIMARY KEY,
         user_id TEXT,
         name TEXT NOT NULL,
         request_ids TEXT,                         -- legacy flat step list, kept only so an
                                                     -- old flow saved before branching existed
                                                     -- still opens; graph (below) is what every
                                                     -- flow actually runs from once it's been
                                                     -- opened even once under the new editor
         created_at TEXT,
         updated_at TEXT)""",
    "CREATE INDEX IF NOT EXISTS ix_flows_user ON flows(user_id)",
    # delayMs between steps, stopOnFailure — kept as one JSON blob rather than a
    # column per setting since this is exactly the kind of small, growable bag of
    # per-flow preferences that never needs to be queried or indexed on its own.
    "ALTER TABLE flows ADD COLUMN settings TEXT DEFAULT '{}'",
    # {nodes:[...], edges:[...], layout:'vertical'|'horizontal'} — request steps,
    # if/else condition steps, which variable (if any) each request step saves
    # part of its response into, and how the nodes connect (a condition node has
    # two outgoing edges, branch:'true'/'false'; everything else has one). This
    # is a graph rather than the flat request_ids list above specifically to
    # let a condition node route to two different next steps.
    "ALTER TABLE flows ADD COLUMN graph TEXT DEFAULT '{}'",

    # ---- knowledge: free-form notes (documents/concepts/ideas/business rules/
    # incidents/projects) plus a generic link table connecting them to each
    # other AND to requests — a deliberately separate feature from `docs`
    # above (docs is one auto-generated write-up per collection; this is a
    # person's own, freely-typed, freely-linked notes, closer in spirit to
    # an Obsidian vault than to generated documentation). --------------- #
    """CREATE TABLE IF NOT EXISTS knowledge_notes(
         id TEXT PRIMARY KEY,
         user_id TEXT NOT NULL,
         type TEXT NOT NULL DEFAULT 'document',   -- document/concept/idea/business_rule/incident/project
         title TEXT NOT NULL,
         body TEXT DEFAULT '',                    -- markdown; [[Other Note Title]] is a wiki-link,
                                                    -- resolved by title match at read time rather
                                                    -- than stored as its own row — the same way
                                                    -- Obsidian derives backlinks from note text
                                                    -- instead of a separate link table, so a
                                                    -- rename or a retyped link never goes stale.
         tags TEXT DEFAULT '[]',                  -- JSON array of strings
         created_at TEXT,
         updated_at TEXT)""",
    "CREATE INDEX IF NOT EXISTS ix_knowledge_notes_user ON knowledge_notes(user_id, type)",
    # Explicit, typed relationships (uses/implements/documented_by/calls/...) —
    # separate from the [[wiki-link]] backlinks above because a relationship
    # here always has a specific kind and can point at a REQUEST, not just
    # another note, which a plain [[title]] mention in markdown can't express.
    # from/to are (kind, id) pairs rather than two dedicated columns each so
    # the same table covers note<->note and note<->request without a second,
    # near-identical table or a nullable id-of-two-possible-kinds column.
    """CREATE TABLE IF NOT EXISTS knowledge_links(
         id TEXT PRIMARY KEY,
         user_id TEXT NOT NULL,
         from_kind TEXT NOT NULL,                 -- 'note' or 'request'
         from_id TEXT NOT NULL,
         to_kind TEXT NOT NULL,
         to_id TEXT NOT NULL,
         relation TEXT DEFAULT 'related_to',
         created_at TEXT)""",
    "CREATE INDEX IF NOT EXISTS ix_knowledge_links_from ON knowledge_links(user_id, from_kind, from_id)",
    "CREATE INDEX IF NOT EXISTS ix_knowledge_links_to ON knowledge_links(user_id, to_kind, to_id)",
    # Tombstones prevent a deliberate user deletion from being resurrected by
    # the Markdown importer. A new note gets a new stable id, so this does not
    # block intentional creation of a new note with the same title.
    """CREATE TABLE IF NOT EXISTS knowledge_tombstones(
         user_id TEXT NOT NULL,
         note_id TEXT NOT NULL,
         deleted_at TEXT NOT NULL,
         PRIMARY KEY(user_id, note_id))""",
    "CREATE INDEX IF NOT EXISTS ix_knowledge_tombstones_user ON knowledge_tombstones(user_id)",

    # ---- monitors --------------------------------------------------------- #
    """CREATE TABLE IF NOT EXISTS monitors(
         id TEXT PRIMARY KEY,
         name TEXT NOT NULL,
         collection_id TEXT,
         request_ids TEXT,                         -- JSON array, empty = whole collection
         environment TEXT,
         interval_seconds INTEGER DEFAULT 3600,
         delay_ms INTEGER DEFAULT 0,
         retries INTEGER DEFAULT 0,
         enabled INTEGER DEFAULT 1,
         last_run_at TEXT,
         next_run_at TEXT,
         last_status TEXT,
         created_at TEXT)""",
    """CREATE TABLE IF NOT EXISTS monitor_runs(
         id TEXT PRIMARY KEY,
         monitor_id TEXT NOT NULL,
         run_id TEXT,
         started_at TEXT,
         finished_at TEXT,
         total INTEGER, ok_count INTEGER, fail_count INTEGER,
         avg_ms INTEGER)""",

    # ---- generated documentation ------------------------------------------ #
    # ---- monitor activity log ---------------------------------------------- #
    # One row per thing a monitor did. The page tails this by `seq`, so a run that
    # happens while nobody is looking is still there afterwards.
    """CREATE TABLE IF NOT EXISTS monitor_events(
         id TEXT PRIMARY KEY,
         seq INTEGER,
         monitor_id TEXT,
         monitor_name TEXT,
         run_id TEXT,
         level TEXT,                               -- info / success / error
         phase TEXT,                               -- started / call / finished
         message TEXT,
         method TEXT, url TEXT, status INTEGER, time_ms INTEGER,
         created_at TEXT)""",

    # ---- notifications ----------------------------------------------------- #
    """CREATE TABLE IF NOT EXISTS notifications(
         id TEXT PRIMARY KEY,
         kind TEXT,                                -- monitor / run / system
         level TEXT,                               -- info / success / warning / error
         title TEXT,
         message TEXT,
         monitor_id TEXT,
         run_id TEXT,
         seen INTEGER DEFAULT 0,
         created_at TEXT)""",
    # Search and the sidebar sort on these; history and the runner filter on them.
    # The metrics rollup groups by these and reads time_ms in order.
    # The scheduler asks for due monitors every few seconds.
    # Columns added to monitors created by an earlier version.
    # A snapshot keeps the responses of the moment as well, so a diff can show what
    # the API actually returned then, not only how the request was configured.
    "ALTER TABLE collection_versions ADD COLUMN responses TEXT",
    # The variables in force when the snapshot was taken, so {{placeholders}} can be
    # resolved back to the values they had then rather than shown as bare names.
    "ALTER TABLE collection_versions ADD COLUMN environment TEXT",
    "ALTER TABLE monitors ADD COLUMN running INTEGER DEFAULT 0",
    "ALTER TABLE monitors ADD COLUMN last_error TEXT",
    "ALTER TABLE monitors ADD COLUMN total_runs INTEGER DEFAULT 0",
    "ALTER TABLE monitors ADD COLUMN failing_streak INTEGER DEFAULT 0",
    # Columns for the full Run Results screen: which collection and environment a
    # run belongs to (so "Run Again" and "View all runs" have somewhere to look),
    # and per-item fields needed to recompute test results and request detail
    # without the run still being in memory.

    """CREATE TABLE IF NOT EXISTS docs(
         id TEXT PRIMARY KEY,
         collection_id TEXT NOT NULL,
         format TEXT,                              -- markdown / html
         content TEXT,
         generated_at TEXT)""",
    # ---- AI assistant conversations ---------------------------------------- #
    # One row per conversation instead of the single per-user JSON blob the chat
    # used to keep: rows are what make the conversation list able to list, open
    # and delete individual chats. provider/model are frozen in at creation so
    # chats started on different models stay separable in the list no matter
    # which provider is active later.
    """CREATE TABLE IF NOT EXISTS ai_conversations(
         id TEXT PRIMARY KEY,
         user_id TEXT NOT NULL,
         title TEXT DEFAULT '',
         provider TEXT,
         model TEXT,
         messages TEXT DEFAULT '[]',
         created_at TEXT,
         updated_at TEXT)""",

    # ---- AI Layer (Phase 1): activity log + automation mode -------------- #
    # Deliberately separate from knowledge_links (a person's own, manually-
    # made connections): an AI-suggested relationship always carries a
    # confidence and a reason and starts life as a 'suggestion', never
    # silently becoming an accepted knowledge_links row on its own — a
    # person (or, later, Auto mode with its own logged decision) has to
    # move it to 'accepted' before it's promoted into knowledge_links.
    # Never overwrites or deletes a knowledge_links/knowledge_notes row —
    # every feature built on this table only ever proposes.
    """CREATE TABLE IF NOT EXISTS ai_relationships(
         id TEXT PRIMARY KEY,
         user_id TEXT NOT NULL,
         from_kind TEXT NOT NULL,
         from_id TEXT NOT NULL,
         to_kind TEXT NOT NULL,
         to_id TEXT NOT NULL,
         relation TEXT NOT NULL,
         confidence REAL NOT NULL,
         reason TEXT DEFAULT '',
         status TEXT NOT NULL DEFAULT 'suggestion',
         created_at TEXT)""",
    "CREATE INDEX IF NOT EXISTS ix_ai_rel_user ON ai_relationships(user_id, status)",

    # Embeddings for the semantic-search/RAG phase — chunk_text kept
    # alongside the vector (not just a pointer back to the source) so a
    # search result can be shown/cited without a second lookup, and so a
    # source that's since changed doesn't silently reinterpret an old
    # embedding under new text.
    """CREATE TABLE IF NOT EXISTS ai_embeddings(
         id TEXT PRIMARY KEY,
         user_id TEXT NOT NULL,
         source_kind TEXT NOT NULL,
         source_id TEXT NOT NULL,
         chunk_index INTEGER DEFAULT 0,
         chunk_text TEXT NOT NULL,
         vector TEXT NOT NULL,
         updated_at TEXT)""",
    "CREATE INDEX IF NOT EXISTS ix_ai_emb_source ON ai_embeddings(user_id, source_kind, source_id)",

    # Every AI-initiated action, regardless of which feature produced it —
    # the single audit trail acceptance criteria (spec section 10) asks
    # for. undoable/undone track whether THIS row's own change can still be
    # reversed; changes is a JSON snapshot of whatever was touched, kept
    # even after undone=1 so the history stays legible rather than
    # disappearing the moment something is reverted.
    """CREATE TABLE IF NOT EXISTS ai_activity_log(
         id TEXT PRIMARY KEY,
         user_id TEXT NOT NULL,
         action TEXT NOT NULL,
         source TEXT NOT NULL,
         reason TEXT DEFAULT '',
         confidence REAL,
         changes TEXT DEFAULT '{}',
         undoable INTEGER DEFAULT 0,
         undone INTEGER DEFAULT 0,
         created_at TEXT)""",
    "CREATE INDEX IF NOT EXISTS ix_ai_activity_user ON ai_activity_log(user_id, created_at)",

    # One row per user: which of Manual / Assisted / Auto the AI layer runs
    # in, plus optional per-feature overrides (e.g. "Assisted overall, but
    # Auto for documentation generation specifically"). Absence of a row
    # means Manual — the safest default a person who's never touched this
    # setting should get.
    """CREATE TABLE IF NOT EXISTS ai_automation_settings(
         user_id TEXT PRIMARY KEY,
         mode TEXT NOT NULL DEFAULT 'manual',
         overrides TEXT DEFAULT '{}',
         updated_at TEXT)""",
    """CREATE TABLE IF NOT EXISTS request_metadata(
         request_id TEXT PRIMARY KEY REFERENCES requests(id) ON DELETE CASCADE,
         description TEXT DEFAULT '',
         tags TEXT DEFAULT '[]',
         schema_url TEXT DEFAULT '',
         updated_at TEXT)""",
        """CREATE TABLE IF NOT EXISTS request_contracts(
            request_id TEXT PRIMARY KEY REFERENCES requests(id) ON DELETE CASCADE,
            request_schema TEXT DEFAULT '', response_schema TEXT DEFAULT '',
            validation_enabled INTEGER DEFAULT 0, updated_at TEXT)""",
        """CREATE TABLE IF NOT EXISTS scripts(
            id TEXT PRIMARY KEY, request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
            kind TEXT NOT NULL, code TEXT DEFAULT '', enabled INTEGER DEFAULT 1, updated_at TEXT)""",
    # Per-request transport settings, mirrored out of the request JSON so they can be
    # inspected and reported on without unpacking `spec`.
    """CREATE TABLE IF NOT EXISTS request_settings(
         request_id TEXT PRIMARY KEY,
         http_version TEXT DEFAULT 'auto',
         verify_ssl INTEGER DEFAULT 1,
         follow_redirects INTEGER DEFAULT 1,
         follow_original_method INTEGER DEFAULT 0,
         follow_authorization INTEGER DEFAULT 0,
         remove_referer INTEGER DEFAULT 0,
         encode_url INTEGER DEFAULT 1,
         max_redirects INTEGER DEFAULT 10,
         disabled_protocols TEXT DEFAULT '',
         cipher_suites TEXT DEFAULT '',
         timeout_seconds INTEGER DEFAULT 60,
         updated_at TEXT)""",
    "CREATE UNIQUE INDEX IF NOT EXISTS ux_scripts ON scripts(request_id, kind)",
    # Columns added to databases created by earlier versions.
    "ALTER TABLE requests ADD COLUMN folder_id TEXT",
    "ALTER TABLE requests ADD COLUMN method TEXT",
    "ALTER TABLE requests ADD COLUMN url TEXT",
    # Responses belong to a request. kind='last' is the automatic one kept for the
    # most recent send (id is derived from the request id so it overwrites itself);
    # kind='example' is one the user chose to keep, with a name.
    """CREATE TABLE IF NOT EXISTS responses(
         id TEXT PRIMARY KEY,
         request_id TEXT REFERENCES requests(id) ON DELETE CASCADE,
         collection_id TEXT,
         kind TEXT DEFAULT 'last',
         name TEXT,
         method TEXT, url TEXT,
         status INTEGER, status_text TEXT, time_ms INTEGER, size_bytes INTEGER,
         req_headers TEXT, req_body TEXT,
         res_headers TEXT, res_body TEXT,
         error TEXT, created_at TEXT)""",
    """CREATE TABLE IF NOT EXISTS environments(
         name TEXT PRIMARY KEY, vars TEXT, active INTEGER DEFAULT 0)""",
    """CREATE TABLE IF NOT EXISTS workspace_settings(
         name TEXT PRIMARY KEY, value TEXT, updated_at TEXT)""",
    """CREATE TABLE IF NOT EXISTS history(
         id TEXT PRIMARY KEY, method TEXT, url TEXT, status INTEGER, time_ms INTEGER,
         req_headers TEXT, req_body TEXT, res_headers TEXT, res_body TEXT, created_at TEXT)""",
    """CREATE TABLE IF NOT EXISTS runs(
         id TEXT PRIMARY KEY, collection_name TEXT, started_at TEXT, finished_at TEXT,
         iterations INTEGER, delay_ms INTEGER, total INTEGER,
         ok_count INTEGER, fail_count INTEGER, config TEXT)""",
    """CREATE TABLE IF NOT EXISTS run_items(
         id TEXT PRIMARY KEY, run_id TEXT, iteration INTEGER, seq INTEGER,
         name TEXT, method TEXT, url TEXT, status INTEGER, time_ms INTEGER, size_bytes INTEGER,
         req_headers TEXT, req_body TEXT, res_headers TEXT, res_body TEXT,
         error TEXT, created_at TEXT)""",
    "ALTER TABLE runs ADD COLUMN environment TEXT",
    "ALTER TABLE runs ADD COLUMN collection_id TEXT",
    "ALTER TABLE runs ADD COLUMN source TEXT DEFAULT 'Runner'",
    # Test scripts are JavaScript, so only the browser can evaluate them — these are
    # filled in once by the client after it has scored a run's items, so the "View
    # all runs" table can show real numbers without recomputing every row's tests.
    "ALTER TABLE runs ADD COLUMN all_tests INTEGER",
    "ALTER TABLE runs ADD COLUMN passed_tests INTEGER",
    "ALTER TABLE runs ADD COLUMN failed_tests INTEGER",
    "ALTER TABLE runs ADD COLUMN avg_time_ms INTEGER",
    "ALTER TABLE run_items ADD COLUMN req_form TEXT DEFAULT ''",
    "ALTER TABLE run_items ADD COLUMN tests TEXT DEFAULT ''",
    "ALTER TABLE run_items ADD COLUMN data_row TEXT DEFAULT ''",
    "ALTER TABLE run_items ADD COLUMN attempts INTEGER DEFAULT 1",
    "ALTER TABLE run_items ADD COLUMN hint TEXT",
    "ALTER TABLE run_items ADD COLUMN validation TEXT DEFAULT ''",
    # Ordering the tree: load_workspace reads these two in position order.
    # The runner and the metrics panel group by these.
    # due_monitors runs every five seconds.
    # The bell asks for these two on a timer.
    # Mock lookups happen on the request path of every mocked call.

    # Indexes come last: a CREATE INDEX naming a table declared further down the
    # list would fail on a fresh database.
    # Dropped and recreated further down with user_id included — two different
    # users both naming a global variable "token" used to collide on this index.
    "DROP INDEX IF EXISTS ux_variables",
    "CREATE INDEX IF NOT EXISTS ix_versions_col ON collection_versions(collection_id, version)",
    "CREATE INDEX IF NOT EXISTS ix_changelog_col ON changelog(collection_id, created_at)",
    "CREATE INDEX IF NOT EXISTS ix_mocks_path ON mocks(method, path)",
    "CREATE UNIQUE INDEX IF NOT EXISTS ux_schemas ON schemas(request_id, kind)",
    "CREATE INDEX IF NOT EXISTS ix_metrics_time ON metrics_samples(created_at)",
    "CREATE INDEX IF NOT EXISTS ix_metrics_req ON metrics_samples(request_id)",
    "CREATE INDEX IF NOT EXISTS ix_monitor_runs ON monitor_runs(monitor_id, started_at)",
    "CREATE INDEX IF NOT EXISTS ix_monitor_events_seq ON monitor_events(seq)",
    "CREATE INDEX IF NOT EXISTS ix_notifications_time ON notifications(created_at)",
    "CREATE INDEX IF NOT EXISTS ix_notifications_seen ON notifications(seen)",
    "CREATE INDEX IF NOT EXISTS ix_requests_name ON requests(name)",
    "CREATE INDEX IF NOT EXISTS ix_requests_url ON requests(url)",
    "CREATE INDEX IF NOT EXISTS ix_requests_col_pos ON requests(collection_id, position)",
    "CREATE INDEX IF NOT EXISTS ix_folders_col_parent ON folders(collection_id, parent_id)",
    "CREATE INDEX IF NOT EXISTS ix_history_method ON history(method)",
    "CREATE INDEX IF NOT EXISTS ix_history_status ON history(status)",
    "CREATE INDEX IF NOT EXISTS ix_run_items_iter ON run_items(run_id, iteration, seq)",
    "CREATE INDEX IF NOT EXISTS ix_runs_started ON runs(started_at)",
    "CREATE INDEX IF NOT EXISTS ix_metrics_group ON metrics_samples(name, method, time_ms)",
    "CREATE INDEX IF NOT EXISTS ix_metrics_run ON metrics_samples(run_id)",
    "CREATE INDEX IF NOT EXISTS ix_monitors_due ON monitors(enabled, next_run_at)",
    "CREATE INDEX IF NOT EXISTS ix_monitor_events_monitor ON monitor_events(monitor_id, seq)",
    "CREATE INDEX IF NOT EXISTS ix_mocks_enabled ON mocks(enabled, method, path)",
    "CREATE INDEX IF NOT EXISTS ix_docs_collection ON docs(collection_id, generated_at)",
    "CREATE INDEX IF NOT EXISTS ix_request_metadata_req ON request_metadata(request_id)",
    "CREATE INDEX IF NOT EXISTS ix_folders_col ON folders(collection_id)",
    "CREATE INDEX IF NOT EXISTS ix_folders_parent ON folders(parent_id)",
    "CREATE INDEX IF NOT EXISTS ix_requests_col ON requests(collection_id)",
    "CREATE INDEX IF NOT EXISTS ix_requests_folder ON requests(folder_id)",
    "CREATE INDEX IF NOT EXISTS ix_responses_request ON responses(request_id, kind)",
    "CREATE INDEX IF NOT EXISTS ix_run_items_run ON run_items(run_id)",
    "CREATE INDEX IF NOT EXISTS ix_history_time ON history(created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_history_method ON history(method, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_history_status ON history(status, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_folders_col_pos ON folders(collection_id, position)",
    "CREATE INDEX IF NOT EXISTS ix_run_items_order ON run_items(run_id, iteration, seq)",
    "CREATE INDEX IF NOT EXISTS ix_runs_started ON runs(started_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_monitor_runs_time ON monitor_runs(monitor_id, started_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_notifications_recent ON notifications(created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_mocks_lookup ON mocks(enabled, method, path)",
    "CREATE INDEX IF NOT EXISTS ix_variables_lookup ON variables(scope, scope_id, enabled)",
    "CREATE INDEX IF NOT EXISTS ix_schemas_request ON schemas(request_id, enabled)",
    "CREATE INDEX IF NOT EXISTS ix_versions_recent ON collection_versions(collection_id, version DESC)",
    "CREATE INDEX IF NOT EXISTS ix_docs_collection ON docs(collection_id, generated_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_ai_convos_user ON ai_conversations(user_id, updated_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_mocks_request ON mocks(request_id)",
    "CREATE INDEX IF NOT EXISTS ix_monitors_collection ON monitors(collection_id)",

    # ---- per-user data ownership --------------------------------------------- #
    # Added after every table above (a column can only be added once its table
    # exists) so that every user's workspace is completely separate — collections,
    # requests, environments, history, runs, monitors, mocks, everything a person
    # can create lives under their own user_id.  Rows written before accounts
    # existed have user_id = NULL; migrate_ownership() assigns those to the first
    # admin account once one exists, so nothing already in the database is lost.
    "ALTER TABLE collections ADD COLUMN user_id TEXT",
    "ALTER TABLE folders ADD COLUMN user_id TEXT",
    "ALTER TABLE requests ADD COLUMN user_id TEXT",
    "ALTER TABLE request_metadata ADD COLUMN user_id TEXT",
    "ALTER TABLE responses ADD COLUMN user_id TEXT",
    "ALTER TABLE environments ADD COLUMN user_id TEXT",
    "ALTER TABLE workspace_settings ADD COLUMN user_id TEXT",
    "ALTER TABLE history ADD COLUMN user_id TEXT",
    "ALTER TABLE runs ADD COLUMN user_id TEXT",
    "ALTER TABLE run_items ADD COLUMN user_id TEXT",
    "ALTER TABLE scripts ADD COLUMN user_id TEXT",
    "ALTER TABLE request_settings ADD COLUMN user_id TEXT",
    "ALTER TABLE request_settings ADD COLUMN minimum_tls_version TEXT DEFAULT ''",
    "ALTER TABLE request_settings ADD COLUMN custom_ca_path TEXT DEFAULT ''",
    "ALTER TABLE request_settings ADD COLUMN client_cert_path TEXT DEFAULT ''",
    "ALTER TABLE request_settings ADD COLUMN client_key_path TEXT DEFAULT ''",
    "ALTER TABLE request_settings ADD COLUMN proxy_url TEXT DEFAULT ''",
    "ALTER TABLE request_settings ADD COLUMN max_response_bytes INTEGER DEFAULT 5242880",
    "ALTER TABLE variables ADD COLUMN user_id TEXT",
    "ALTER TABLE schemas ADD COLUMN user_id TEXT",
    "ALTER TABLE collection_versions ADD COLUMN user_id TEXT",
    "ALTER TABLE changelog ADD COLUMN user_id TEXT",
    "ALTER TABLE mocks ADD COLUMN user_id TEXT",
    "ALTER TABLE metrics_samples ADD COLUMN user_id TEXT",
    "ALTER TABLE monitors ADD COLUMN user_id TEXT",
    "ALTER TABLE monitor_runs ADD COLUMN user_id TEXT",
    "ALTER TABLE monitor_events ADD COLUMN user_id TEXT",
    "ALTER TABLE docs ADD COLUMN user_id TEXT",
    "ALTER TABLE docs ADD COLUMN request_id TEXT",
    "ALTER TABLE notifications ADD COLUMN user_id TEXT",

    # The real replacement for ux_variables, dropped above — now unique per user.
    "CREATE UNIQUE INDEX IF NOT EXISTS ux_variables_user"
    " ON variables(user_id, scope, scope_id, name)",

    # Composite ownership indexes mirror the application's dominant WHERE/ORDER BY
    # patterns.  They also subsume the old user_id-only indexes through the
    # left-most column, avoiding duplicate write amplification.
    "CREATE INDEX IF NOT EXISTS ix_collections_user_pos ON collections(user_id, position, name)",
    "CREATE INDEX IF NOT EXISTS ix_folders_user_col_pos ON folders(user_id, collection_id, position, name)",
    "CREATE INDEX IF NOT EXISTS ix_requests_user_col_pos ON requests(user_id, collection_id, position, name)",
    "CREATE INDEX IF NOT EXISTS ix_request_metadata_user_req ON request_metadata(user_id, request_id)",
    "CREATE INDEX IF NOT EXISTS ix_responses_user_req_kind ON responses(user_id, request_id, kind)",
    "CREATE INDEX IF NOT EXISTS ix_environments_user_name ON environments(user_id, name)",
    "CREATE INDEX IF NOT EXISTS ix_workspace_settings_user_name ON workspace_settings(user_id, name)",
    "CREATE INDEX IF NOT EXISTS ix_history_user_created ON history(user_id, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_history_user_url_created ON history(user_id, url, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_history_user_method_created ON history(user_id, method, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_runs_user_started ON runs(user_id, started_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_run_items_user_run_order ON run_items(user_id, run_id, iteration, seq)",
    "CREATE INDEX IF NOT EXISTS ix_scripts_user_req_kind ON scripts(user_id, request_id, kind)",
    "CREATE INDEX IF NOT EXISTS ix_request_settings_user_req ON request_settings(user_id, request_id)",
    "CREATE INDEX IF NOT EXISTS ix_variables_user_scope ON variables(user_id, scope, scope_id, enabled)",
    "CREATE INDEX IF NOT EXISTS ix_schemas_user_req_enabled ON schemas(user_id, request_id, enabled)",
    "CREATE INDEX IF NOT EXISTS ix_collection_versions_user_col_ver ON collection_versions(user_id, collection_id, version DESC)",
    "CREATE INDEX IF NOT EXISTS ix_changelog_user_col_time ON changelog(user_id, collection_id, created_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_mocks_user_lookup ON mocks(user_id, enabled, method, path)",
    "CREATE INDEX IF NOT EXISTS ix_metrics_user_run_time ON metrics_samples(user_id, run_id, created_at)",
    "CREATE INDEX IF NOT EXISTS ix_monitors_user_due ON monitors(user_id, enabled, next_run_at)",
    "CREATE INDEX IF NOT EXISTS ix_monitor_runs_user_time ON monitor_runs(user_id, monitor_id, started_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_monitor_events_user_seq ON monitor_events(user_id, monitor_id, seq)",
    "CREATE INDEX IF NOT EXISTS ix_docs_user_col_time ON docs(user_id, collection_id, generated_at DESC)",
    "CREATE INDEX IF NOT EXISTS ix_notifications_user_seen_time ON notifications(user_id, seen, created_at DESC)",

    # ---- access log ---------------------------------------------------------- #
    # Global, not per-user: it exists so an admin can see who is reaching this
    # process at all, which is a different question from any one user's own data.
    """CREATE TABLE IF NOT EXISTS access_log(
         id TEXT PRIMARY KEY,
         ip TEXT,
         method TEXT,
         route TEXT,
         username TEXT,
         created_at TEXT)""",
    "CREATE INDEX IF NOT EXISTS ix_access_log_created ON access_log(created_at)",

    # ---- fake-data database connections --------------------------------------- #
    # A user's OWN target database they want seeded with fake data — entirely
    # separate from this app's own storage (the Store class above, which is
    # what users/collections/flows/etc. live in). config holds everything
    # engine-specific as one JSON blob (file path for sqlite; host/port/
    # database/user/password for postgres/mysql) rather than a column per
    # possible field, the same reasoning flows.settings/graph already use
    # this app for a small bag of fields that differs by row and is never
    # queried or indexed on its own — here it differs by ENGINE instead.
    # Password sits in that JSON as-is (matching how every other credential-
    # shaped value already stored by this app — environment variables,
    # auth tokens — is kept: plaintext in a local, single-operator SQLite
    # file, not a multi-tenant secret store); it is masked before ever being
    # sent back to the browser (see db_connection_public below) and is never
    # written to any log line.
    """CREATE TABLE IF NOT EXISTS user_db_connections(
         id TEXT PRIMARY KEY,
         user_id TEXT,
         name TEXT NOT NULL,
         engine TEXT NOT NULL,
         config TEXT NOT NULL DEFAULT '{}',
         created_at TEXT,
         updated_at TEXT)""",
    "CREATE INDEX IF NOT EXISTS ix_user_db_connections_user ON user_db_connections(user_id)",
]

# Phase-2 features own their schema beside their implementation.  Extending the
# migration list here keeps the existing Store migration transaction and its
# SQLite/PostgreSQL compatibility without moving domain code back into this file.
SCHEMA.extend(EngineeringService.schema())


class _CacheUnavailable:
    pass


CACHE_UNAVAILABLE = _CacheUnavailable()


# --------------------------------------------------------------------------- #
#  V109 fast copies of JSON-shaped data                                        #
# --------------------------------------------------------------------------- #
# The workspace tree (collections → requests → specs) is copied on every load, save and recovery
# snapshot, and every cached DB row is copied on the way in and out of CacheService. copy.deepcopy
# and json.loads(json.dumps(x)) were most of the cost of GET/POST /api/workspace with a real
# workspace (≈1 MB, 200 requests). These walkers only handle the JSON value types and give anything
# else to the original routine, so the result is exactly what the original produced.

def _json_clone(value):
    """Deep copy of dict / list / str / int / float / bool / None data — same result as copy.deepcopy
    for that data (other types are passed to copy.deepcopy)."""
    t = type(value)
    if t is dict:
        out = {}
        for k, v in value.items():
            tv = type(v)
            out[k] = v if (tv is str or tv is int or tv is float or tv is bool or v is None) else _json_clone(v)
        return out
    if t is list:
        return [v if (type(v) is str or type(v) is int or type(v) is float or type(v) is bool or v is None)
                else _json_clone(v) for v in value]
    if t is str or t is int or t is float or t is bool or value is None:
        return value
    return copy.deepcopy(value)


def _json_roundtrip(value):
    return json.loads(json.dumps(value, ensure_ascii=False, default=str))


def _json_roundtrip_fast(value):
    """Same result as json.loads(json.dumps(value, default=str)): non-JSON types become what the json
    module makes of them (tuples → lists, unknown objects → str(), non-str keys → strings)."""
    t = type(value)
    if t is dict:
        out = {}
        for k, v in value.items():
            if type(k) is not str:
                return _json_roundtrip(value)
            tv = type(v)
            out[k] = v if (tv is str or tv is int or tv is float or tv is bool or v is None) else _json_roundtrip_fast(v)
        return out
    if t is list:
        return [v if (type(v) is str or type(v) is int or type(v) is float or type(v) is bool or v is None)
                else _json_roundtrip_fast(v) for v in value]
    if t is str or t is int or t is float or t is bool or value is None:
        return value
    return _json_roundtrip(value)


class CacheService:
    """Thread-safe in-process RAM cache with TTL and bounded LRU eviction.

    This is intentionally backend-agnostic to callers: Store is the only layer
    that knows a cache exists.  The cache is best-effort and never becomes a
    prerequisite for database integrity.  Cache values are deep-copied on the
    way in and out so callers cannot mutate the cached object accidentally.
    """
    NAMESPACE = "api-client:v3"

    def __init__(self, ttl=None, max_entries=None):
        self.ttl = max(0, int(ttl if ttl is not None else os.environ.get("CACHE_TTL", "3600")))
        self.max_entries = max(1, int(max_entries if max_entries is not None else os.environ.get("CACHE_MAX_ENTRIES", "10000")))
        self._lock = threading.RLock()
        self._rows = collections.OrderedDict()   # key -> (expires_at, value)
        self._versions = collections.defaultdict(int)
        self._version_loaded = set()
        self._last_expiry_sweep = 0.0

    def _key(self, *parts):
        raw = ":".join(str(p) for p in parts)
        if len(raw) <= 220:
            return self.NAMESPACE + ":" + raw
        return self.NAMESPACE + ":h:" + hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def row_key(self, table, row_id, user_id=None):
        # V113: one key per row (table + primary key). It used to include the user — the READER's id when a row
        # was cached by "SELECT * … WHERE id = ?", the ROW's user_id (or none) when a write refreshed it — so for
        # tables without a user_id column (users…) and for admins reading someone else's row the two never met
        # and a later read returned the row as it was before the change. The lookup itself was never filtered
        # by user (the query returns the row whoever asks), so the user in the key isolated nothing.
        return self._key("row", table, row_id)

    def query_key(self, table, sql, params, user_id=None, version=0):
        digest = hashlib.sha256(json.dumps([sql, list(params)], default=str,
                                           ensure_ascii=False, separators=(",", ":")).encode("utf-8")).hexdigest()
        return self._key("query", table or "unknown", user_id or "_", version, digest)

    def version_key(self, table):
        # Kept as a logical key for diagnostics/API compatibility; versions live
        # in the same RAM cache service rather than a separate backend.
        return self._key("version", table)

    def _clone(self, value):
        try:
            return _json_roundtrip_fast(value)
        except Exception:
            try:
                return _json_roundtrip(value)
            except Exception:
                return value

    def _sweep_expired_locked(self, now=None):
        now = time.time() if now is None else now
        # Avoid O(n) expiry scanning on every GET; do a bounded sweep roughly once/sec.
        if now - self._last_expiry_sweep < 1.0:
            return
        self._last_expiry_sweep = now
        expired = [k for k, (exp, _) in self._rows.items() if exp and exp <= now]
        for key in expired:
            self._rows.pop(key, None)

    def _store_locked(self, key, value, ttl=None, cloned=False):
        exp_seconds = self.ttl if ttl is None else max(0, int(ttl))
        expires_at = 0.0 if exp_seconds == 0 else time.time() + exp_seconds
        self._rows[key] = (expires_at, value if cloned else self._clone(value))
        self._rows.move_to_end(key)
        while len(self._rows) > self.max_entries:
            self._rows.popitem(last=False)

    def get(self, key):
        started = time.perf_counter()
        with self._lock:
            self._sweep_expired_locked()
            entry = self._rows.get(key)
            if entry is None:
                perf_add("cache_get_ms", (time.perf_counter() - started) * 1000.0, 1)
                perf_add("cache_miss", 0.0, 1)
                perf_add("cache_hit_last", 0.0)
                return False, None
            expires_at, value = entry
            if expires_at and expires_at <= time.time():
                self._rows.pop(key, None)
                perf_add("cache_get_ms", (time.perf_counter() - started) * 1000.0, 1)
                perf_add("cache_miss", 0.0, 1)
                perf_add("cache_hit_last", 0.0)
                return False, None
            self._rows.move_to_end(key)
        # V109: copy outside the lock. Cached values are never mutated in place (set() stores a fresh
        # copy and get() hands out copies), so the entry can be read after the lock is released; a
        # large row set no longer blocks every other thread's cache access while it is being copied.
        value = self._clone(value)
        perf_add("cache_get_ms", (time.perf_counter() - started) * 1000.0, 1)
        perf_add("cache_hit", 0.0, 1)
        perf_add("cache_hit_last", 1.0)
        return True, value

    def set(self, key, value, ttl=None):
        started = time.perf_counter()
        copy_ = self._clone(value)                     # V109: copied before taking the lock
        with self._lock:
            self._store_locked(key, copy_, ttl, cloned=True)
        perf_add("cache_set_ms", (time.perf_counter() - started) * 1000.0, 1)
        return True

    def delete(self, key):
        started = time.perf_counter()
        with self._lock:
            existed = key in self._rows
            self._rows.pop(key, None)
        perf_add("cache_delete_ms", (time.perf_counter() - started) * 1000.0, 1)
        return existed

    def exists(self, key):
        hit, _ = self.get(key)
        return hit

    def get_version(self, table):
        with self._lock:
            return self._versions[table]

    def bump_version(self, table):
        with self._lock:
            self._versions[table] += 1
            value = self._versions[table]
        # Logical version key mirrors local version for diagnostics and future
        # backend swaps, but it is still just another RAM entry.
        self.set(self.version_key(table), value, ttl=0)
        return value

    def clear_by_prefix(self, prefix):
        with self._lock:
            keys = [k for k in self._rows if k.startswith(prefix)]
            for k in keys:
                self._rows.pop(k, None)
            return len(keys)

    def clear(self):
        with self._lock:
            count = len(self._rows)
            self._rows.clear()
            self._versions.clear()
            self._version_loaded.clear()
            self.epoch = getattr(self, "epoch", 0) + 1     # V114: versions restart from 0 — keys built on them must not match
        return count

    @property
    def size(self):
        with self._lock:
            self._sweep_expired_locked()
            return len(self._rows)



REQUEST_SECRET_MARKER = "__AEW_SECRET_VAULT__"
REQUEST_SECRET_PATHS = (
    ("auth", "token"),
    ("auth", "pass"),
    ("auth", "val"),
    ("auth", "clientSecret"),
    ("auth", "refreshToken"),
    ("auth", "code"),
    ("settings", "proxyPassword"),
    ("settings", "clientKeyPassword"),
)


def _request_secret_account(uid, identity, path):
    return "%s:%s:%s" % (uid, identity, ".".join(path))


def _secret_node(spec, path):
    node = spec
    for part in path[:-1]:
        if not isinstance(node, dict) or part not in node:
            return None
        node = node.get(part)
    return node if isinstance(node, dict) else None


def _request_secret_vault():
    from .services.secrets import get_secret_storage_service
    return get_secret_storage_service()


VAULT_GENERATION = [0]          # V114: moves on every vault write / delete — part of the workspace cache key


def _vault_set_many(vault, namespace, values):
    VAULT_GENERATION[0] += 1
    if hasattr(vault, "set_many"):
        return vault.set_many(namespace, values)
    for key, value in values.items():
        vault.set(namespace, key, value)


def _vault_get_many(vault, namespace, keys):
    if hasattr(vault, "get_many"):
        return vault.get_many(namespace, keys)
    return {key: vault.get(namespace, key) for key in keys}


def _vault_delete_many(vault, namespace, keys):
    VAULT_GENERATION[0] += 1
    if hasattr(vault, "delete_many"):
        return vault.delete_many(namespace, keys)
    for key in keys:
        vault.delete(namespace, key)


def _secure_request_spec(spec, uid, identity, batch=None, copy_spec=True):
    """Move long-lived request credentials to the OS vault before persistence.

    When *batch* is supplied, mutations are only collected; the caller flushes
    them once for the whole workspace. This avoids one DPAPI file rewrite per
    credential and is critical for large workspaces on Windows.

    V109: *copy_spec=False* when the caller already owns a private copy (the
    workspace-level helper below copies the whole payload once).
    """
    if not isinstance(spec, dict):
        return spec
    clean = _json_clone(spec) if copy_spec else spec
    own_batch = batch is None
    if batch is None:
        batch = {"set": {}, "delete": set()}
    for path in REQUEST_SECRET_PATHS:
        node = _secret_node(clean, path)
        if not isinstance(node, dict) or path[-1] not in node:
            continue
        value = node.get(path[-1])
        if value == REQUEST_SECRET_MARKER:
            continue
        account = _request_secret_account(uid, identity, path)
        if isinstance(value, str) and re.fullmatch(r"\s*(?:\{\{[^{}]+\}\}\s*)+", value):
            # V80: only a {{variable}} reference (the secret lives in the environment) — nothing to protect,
            # and it must survive even where no OS vault is available
            batch["set"].pop(account, None)
            batch["delete"].add(account)
            continue
        if value not in (None, ""):
            batch["set"][account] = str(value)
            batch["delete"].discard(account)
            node[path[-1]] = REQUEST_SECRET_MARKER
        else:
            batch["set"].pop(account, None)
            batch["delete"].add(account)
            node[path[-1]] = ""
    if own_batch and (batch["set"] or batch["delete"]):
        try:
            vault = _request_secret_vault()
            if batch["set"]:
                _vault_set_many(vault, "request-secret", batch["set"])
            if batch["delete"]:
                _vault_delete_many(vault, "request-secret", list(batch["delete"]))
        except Exception:
            # Preserve the original safety contract: non-empty secrets must not
            # fall through to persistence if the secure vault failed.
            if batch["set"]:
                raise
    return clean


def _hydrate_request_spec(spec, uid, identity, values=None, copy_spec=True):
    if not isinstance(spec, dict):
        return spec
    clean = _json_clone(spec) if copy_spec else spec
    accounts = []
    locations = []
    for path in REQUEST_SECRET_PATHS:
        node = _secret_node(clean, path)
        if not isinstance(node, dict) or node.get(path[-1]) != REQUEST_SECRET_MARKER:
            continue
        account = _request_secret_account(uid, identity, path)
        accounts.append(account)
        locations.append((node, path[-1], account))
    if values is None and accounts:
        try:
            values = _vault_get_many(_request_secret_vault(), "request-secret", accounts)
        except Exception:
            values = {}
    values = values or {}
    for node, key, account in locations:
        node[key] = values.get(account, "") or ""
    return clean


class _CollectionAuthHolder(dict):
    """V80: a collection's Authorization (Bearer token, Basic password, API-key value, OAuth client secret /
    refresh token…) goes to the OS vault exactly like a request's. The secure / hydrate loops read
    holder["req"] and assign holder["req"] = …; this holder maps that onto collection["auth"]."""
    def __init__(self, col):
        super().__init__(req={"auth": col.get("auth")})
        self._col = col

    def __setitem__(self, key, value):
        super().__setitem__(key, value)
        if key == "req" and isinstance(value, dict):
            self._col["auth"] = value.get("auth")


def _workspace_request_entries(clean, uid):
    """Yield (request-dict container, identity) across collections and open tabs."""
    def walk(items):
        for item in items or []:
            if item.get("folder") or isinstance(item.get("items"), list):
                yield from walk(item.get("items") or [])
                continue
            if isinstance(item.get("req"), dict):
                yield item, "request:" + str(item.get("id") or "unknown")
    for col in clean.get("collections") or []:
        yield from walk(col.get("items") or [])
        if isinstance(col.get("auth"), dict):
            yield _CollectionAuthHolder(col), "collection:" + str(col.get("id") or "unknown")
    ui = clean.get("ui")
    if isinstance(ui, dict):
        for tab in ui.get("tabs") or []:
            if not isinstance(tab, dict) or not isinstance(tab.get("req"), dict):
                continue
            # V112: a tab's copy is a draft with its own vault entry. It used to share the saved request's entry
            # ("request:<id>"), so a token typed into a saved request's tab — never saved with Ctrl+S — replaced
            # the saved request's token. Reading falls back to the request's entry (see _hydrate_workspace_payload).
            yield tab, "tab:" + str(tab.get("id") or "unknown")


def _changed_rows(rows, before, fields=None, key="id"):
    """V114: the rows of *rows* that differ from the stored copy in *before* ({key: row}) — every row when
    *before* is unknown. *fields* limits the comparison; by default every column but updated_at."""
    if before is None:
        return list(rows)
    out = []
    for r in rows:
        old = before.get(r[key])
        if old is None:
            out.append(r); continue
        if old is r:
            continue
        names = fields or [k for k in r if k not in ("updated_at", key)]
        for f in names:
            a, b = r.get(f), old.get(f)
            if a != b and not (a in (None, "") and b in (None, "")) and str(a) != str(b):
                out.append(r); break
    return out


def _same_json(a, b):
    try:
        return json.dumps(a, sort_keys=True, ensure_ascii=False) == json.dumps(b, sort_keys=True, ensure_ascii=False)
    except (TypeError, ValueError):
        return False


def _clone_keep_requests(value):
    """V114: deep copy of a workspace payload in which every request spec ("req") is NOT copied — the secure
    step below replaces each of them (with its own copy, or with the remembered result), so copying them first
    was a second copy of almost all the data."""
    t = type(value)
    if t is dict:
        return {k: (v if (k == "req" and type(v) is dict) else _clone_keep_requests(v)) for k, v in value.items()}
    if t is list:
        return [_clone_keep_requests(v) for v in value]
    return _json_clone(value)


def _secure_workspace_payload(data, uid, report=None, memo=None):
    """Return a copy safe for DB/recovery persistence; secrets go to OS vault.

    P7 hotfix: collect every request secret first, then perform at most one vault
    batch write and one batch delete for the entire payload. Repeated recovery
    snapshots become effectively no-op vault writes thanks to the shared cache.

    V51: a vault failure no longer fails the whole save. Every secret has
    already been replaced by REQUEST_SECRET_MARKER in *clean*, so plaintext can
    never reach the DB either way; only the secret values that could not be
    stored are at risk, and collections/tabs/environments are still persisted.
    Keeping the marker (instead of blanking it) also preserves the link to a
    value the vault may already hold — e.g. a macOS Keychain that is only
    temporarily locked. Failures are reported through *report* so the caller
    can warn the user instead of silently losing credentials.
    """
    batch = {"set": {}, "delete": set()}
    if memo is None:
        clean = _json_clone(data or {})
        for holder, identity in _workspace_request_entries(clean, uid):
            # V109: *clean* is already a private copy — the per-request copy was a second deep copy of everything
            holder["req"] = _secure_request_spec(holder["req"], uid, identity, batch, copy_spec=False)
    else:
        # V114 (*memo*: {identity: (json sent, secured spec, secured json)} of this user's last saves): a request
        # sent exactly as it was last saved gets last time's result — no copy, no vault work (its credentials
        # are already in the vault). Only new or edited requests are secured.
        clean = _clone_keep_requests(data or {})
        fresh = {}
        for holder, identity in _workspace_request_entries(clean, uid):
            req = holder["req"]
            if identity.startswith("request:"):
                raw = json.dumps(req, sort_keys=True, default=str)
                hit = memo.get(identity)
                if hit is not None and hit[0] == raw:
                    holder["req"] = hit[1]
                    fresh[identity] = hit
                    continue
                secured = _secure_request_spec(req, uid, identity, batch, copy_spec=True)
                holder["req"] = secured
                fresh[identity] = (raw, secured, [None])
            else:
                holder["req"] = _secure_request_spec(req, uid, identity, batch, copy_spec=True)
    if batch["set"] or batch["delete"]:
        try:
            vault = _request_secret_vault()
        except Exception as exc:                         # noqa: BLE001
            vault = None
            vault_error = str(exc)
        if vault is not None and batch["set"]:
            try:
                _vault_set_many(vault, "request-secret", batch["set"])
            except Exception as exc:                     # noqa: BLE001
                vault_error = str(exc)
                vault = vault if batch["delete"] else None
                batch["_failed"] = len(batch["set"])
        elif vault is None and batch["set"]:
            batch["_failed"] = len(batch["set"])
        if vault is not None and batch["delete"]:
            try:
                _vault_delete_many(vault, "request-secret", list(batch["delete"]))
            except Exception:                            # noqa: BLE001
                # An orphaned vault entry is harmless: nothing references it.
                pass
        if batch.get("_failed"):
            print(f"[secrets] {batch['_failed']} request credential(s) not stored: {vault_error}")
            if report is not None:
                report.append({"code": "SECRET_STORAGE_UNAVAILABLE",
                               "count": batch["_failed"],
                               "error": vault_error})
    if memo is not None:
        memo.clear()
        if not batch.get("_failed"):                    # remembered only when the vault really has the values
            memo.update(fresh)
        memo["__vault__"] = VAULT_GENERATION[0]
    return clean


def _hydrate_workspace_payload(data, uid, copy_input=True, status=None):
    """Hydrate all request secrets with one vault batch read.

    V109: *copy_input=False* for a payload the caller has just built and owns (load_workspace): the
    whole-tree deep copy is skipped, and only requests that actually hold a vault marker are copied and
    filled in — the others are returned untouched instead of being deep-copied a second time."""
    clean = _json_clone(data or {}) if copy_input else (data if data is not None else {})
    entries = list(_workspace_request_entries(clean, uid))
    accounts = []
    marked = []
    for holder, identity in entries:
        req = holder.get("req") or {}
        has_marker = False
        for path in REQUEST_SECRET_PATHS:
            node = _secret_node(req, path)
            if isinstance(node, dict) and node.get(path[-1]) == REQUEST_SECRET_MARKER:
                accounts.append(_request_secret_account(uid, identity, path))
                has_marker = True
        if has_marker:
            marked.append((holder, identity))
    fallback = {}                                       # V112: tab entry -> the saved request's entry (older data)
    for holder, identity in marked:
        if identity.startswith("tab:") and holder.get("savedId"):
            for path in REQUEST_SECRET_PATHS:
                fallback[_request_secret_account(uid, identity, path)] = \
                    _request_secret_account(uid, "request:" + str(holder.get("savedId")), path)
    accounts.extend(v for k, v in fallback.items() if k in accounts)
    values = {}
    if accounts:
        # Deduplicate saved request + open-tab references before touching the OS vault.
        accounts = list(dict.fromkeys(accounts))
        try:
            values = _vault_get_many(_request_secret_vault(), "request-secret", accounts)
        except Exception:
            values = {}
            if status is not None:
                status["vaultError"] = True           # V114: never cache a workspace whose secrets could not be read
    for tab_acct, req_acct in fallback.items():
        if tab_acct not in values and req_acct in values:
            values[tab_acct] = values[req_acct]
    for holder, identity in marked:
        # Without copy_input the request object may be shared with a cache (collection auth comes from
        # collection_meta), so it is copied before the secret is written into it.
        holder["req"] = _hydrate_request_spec(holder["req"], uid, identity, values, copy_spec=not copy_input)
    return clean


def _stored_body_truncated(body, size_bytes):
    """True when the stored body is shorter than the response that was received.

    Rows written before MAX_STORED_RESPONSE_BODY existed were cut at
    MAX_STORED_BODY characters; the UI uses this flag to explain why such a
    body cannot be parsed as JSON instead of calling it "not strict JSON".
    """
    body = body or ""
    try:
        size = int(size_bytes or 0)
    except (TypeError, ValueError):
        size = 0
    if size <= 0 or len(body) < MAX_STORED_BODY:
        return False
    return len(body.encode("utf-8", "replace")) < size


class Store:
    """One tiny wrapper over psycopg / psycopg2 / sqlite3.

    SQL is written with '?' placeholders and rewritten to '%s' for PostgreSQL,
    so the same statements run on either engine.

    Every read and write passes through the centralized in-process RAM cache layer.
    Reads are served from cache whenever possible and reach the database only
    on a cache miss. Writes stage the cache state first and persist to the
    database second; database failure compensates the cache from its pre-write
    snapshot, including all writes made earlier in one transaction() block.
    Cache failures are fail-open: the database remains authoritative and the
    next read repopulates cache.
    """

    def __init__(self):
        self.kind = None
        self.conn = None
        # P1: keep a narrow compatibility lock for legacy compound operations only.
        # Normal reads no longer serialize behind one process-wide RLock.
        self.lock = threading.RLock()
        self._sqlite_write_lock = threading.RLock()
        self._workspace_lock = threading.RLock()
        self._db_local = threading.local()
        self._pg_pool = None
        self._pg_pool_created = 0
        self._pg_pool_lock = threading.Lock()
        self._pg_pool_max = max(2, int(os.environ.get("API_WORKSPACE_PG_POOL_MAX", "12")))
        self._pg_pool_timeout = max(0.1, float(os.environ.get("API_WORKSPACE_PG_POOL_TIMEOUT", "5")))
        self.note = ""
        self.last_saved_seq = {}                          # user_id (+ page) -> highest seq applied
        self._ws_rev = {}                                 # V112: user_id -> workspace revision
        from .services.workspace_merge import RevisionCache
        self.rev_cache = RevisionCache()
        self._ws_built = collections.OrderedDict()       # V114: uid -> built workspace (see load_workspace)
        self._ws_built_lock = threading.Lock()
        self._ws_warming = set()                  # V113: recent versions, to answer with differences
        # Centralized cache boundary. CRUD never embeds cache implementation details;
        # Store is the single cache boundary for reads, writes and rollback.
        self.cache = CacheService()
        self._connect()
        self._init_concurrency()
        self._migrate()
        # Storage changes are explicit in the desktop product. Never copy data
        # merely because a different engine happened to be reachable at startup.
        # The Settings → Storage migration actions call migrate_between_engines(force=True).
        try:
            self.migrate_tree()
        except Exception as e:                                # noqa: BLE001
            print("folder migration skipped:", e)
        try:
            self.migrate_timezone()
        except Exception as e:                                # noqa: BLE001
            print("timezone migration skipped:", e)
        try:
            self.bootstrap_admin()
        except Exception as e:                                # noqa: BLE001
            print("admin bootstrap skipped:", e)
        try:
            self.migrate_ownership()
        except Exception as e:                                # noqa: BLE001
            print("ownership migration skipped:", e)

    def _connect(self):
        driver = None
        if not FORCE_SQLITE:
            try:
                import psycopg  # type: ignore[import-not-found]  # psycopg 3
                driver = ("psycopg", psycopg)
            except ImportError:
                try:
                    import psycopg2  # type: ignore[import-not-found]  # psycopg 2
                    driver = ("psycopg2", psycopg2)
                except ImportError:
                    self.note = ('No PostgreSQL driver found. Install one with:  '
                                 'pip install "psycopg[binary]"')
        else:
            self.note = "SQLite explicitly forced with --sqlite"
        if driver:
            name, mod = driver
            try:
                self.conn = mod.connect(DSN)
                self.conn.autocommit = True
                self._pg = mod
                self.kind = "postgres"
                self.note = "%s → %s" % (name, re.sub(r"//[^@]*@", "//***@", DSN))
                return
            except Exception as e:                            # noqa: BLE001
                self.note = "PostgreSQL unavailable (%s)" % str(e).strip().splitlines()[0]
                if REQUIRE_POSTGRES:
                    raise RuntimeError(self.note) from e
        elif REQUIRE_POSTGRES and not FORCE_SQLITE:
            raise RuntimeError(self.note or "PostgreSQL driver is unavailable")
        import sqlite3
        self.conn = sqlite3.connect(SQLITE_FILE, check_same_thread=False)
        # WAL lets reads continue during a write; NORMAL skips an fsync per commit,
        # which is what makes the per-keystroke workspace save feel instant.
        for pragma in ("journal_mode=WAL", "synchronous=NORMAL", "temp_store=MEMORY",
                       "cache_size=-16000", "mmap_size=134217728", "foreign_keys=ON",
                       "busy_timeout=5000"):
            try:
                self.conn.execute("PRAGMA " + pragma)
            except Exception:                                  # noqa: BLE001
                pass
        self.kind = "sqlite"

    def _init_concurrency(self):
        """Initialize P1 DB concurrency primitives after the bootstrap connection exists.

        `self.conn` remains a reserved control/startup connection for migrations and
        explicit storage-copy operations. Runtime CRUD uses either a PostgreSQL pool
        or one SQLite connection per worker thread.
        """
        if self.kind == "postgres":
            self._pg_pool = queue.LifoQueue(maxsize=self._pg_pool_max)

    def _new_postgres_connection(self):
        conn = self._pg.connect(DSN)
        conn.autocommit = True
        return conn

    def _borrow_postgres(self):
        # Lightweight/fake Store instances used by tests and a few maintenance
        # helpers may not initialize the runtime pool; fall back to their control
        # connection rather than changing historical behavior.
        if getattr(self, "_pg_pool", None) is None:
            return self.conn
        wait_started = time.perf_counter()
        try:
            conn = self._pg_pool.get_nowait()
            OBSERVABILITY.observe("db.pool_wait_ms", (time.perf_counter() - wait_started) * 1000.0)
            return conn
        except queue.Empty:
            pass
        with self._pg_pool_lock:
            if self._pg_pool_created < self._pg_pool_max:
                conn = self._new_postgres_connection()
                self._pg_pool_created += 1
                OBSERVABILITY.observe("db.pool_wait_ms", (time.perf_counter() - wait_started) * 1000.0)
                return conn
        try:
            conn = self._pg_pool.get(timeout=self._pg_pool_timeout)
            OBSERVABILITY.observe("db.pool_wait_ms", (time.perf_counter() - wait_started) * 1000.0)
            return conn
        except queue.Empty as exc:
            OBSERVABILITY.increment("db.pool_exhausted")
            OBSERVABILITY.observe("db.pool_wait_ms", (time.perf_counter() - wait_started) * 1000.0)
            raise RuntimeError("PostgreSQL connection pool exhausted") from exc

    def concurrency_snapshot(self):
        if self.kind == "postgres":
            available = 0
            pool = getattr(self, "_pg_pool", None)
            if pool is not None:
                try:
                    available = pool.qsize()
                except Exception:
                    available = 0
            with self._pg_pool_lock:
                created = int(self._pg_pool_created)
            return {
                "engine": "postgres",
                "poolMax": self._pg_pool_max,
                "poolCreated": created,
                "poolIdle": available,
                "poolInUseEstimate": max(0, created - available),
                "poolTimeoutSeconds": self._pg_pool_timeout,
            }
        return {
            "engine": "sqlite",
            "journalMode": "WAL",
            "readConnections": "thread-local",
            "writers": 1,
            "busyTimeoutMs": 5000,
        }

    def _return_postgres(self, conn):
        if conn is None:
            return
        if getattr(self, "_pg_pool", None) is None:
            return
        try:
            # Never return a broken/in-transaction connection to another worker.
            if getattr(conn, "closed", False):
                with self._pg_pool_lock:
                    self._pg_pool_created = max(0, self._pg_pool_created - 1)
                return
            try:
                conn.rollback()
            except Exception:
                pass
            conn.autocommit = True
            self._pg_pool.put_nowait(conn)
        except Exception:
            try:
                conn.close()
            except Exception:
                pass
            with self._pg_pool_lock:
                self._pg_pool_created = max(0, self._pg_pool_created - 1)

    def _ensure_db_local(self):
        local = getattr(self, "_db_local", None)
        if local is None:
            local = threading.local()
            self._db_local = local
        return local

    def _sqlite_thread_connection(self):
        local = self._ensure_db_local()
        conn = getattr(local, "sqlite_conn", None)
        if conn is not None:
            return conn
        import sqlite3
        conn = sqlite3.connect(SQLITE_FILE, check_same_thread=False, timeout=5.0)
        for pragma in ("journal_mode=WAL", "synchronous=NORMAL", "temp_store=MEMORY",
                       "cache_size=-16000", "mmap_size=134217728", "foreign_keys=ON",
                       "busy_timeout=5000"):
            try:
                conn.execute("PRAGMA " + pragma)
            except Exception:
                pass
        local.sqlite_conn = conn
        return conn

    def _tx_conn(self):
        return getattr(self._ensure_db_local(), "tx_conn", None)

    def _in_transaction(self):
        return int(getattr(self._ensure_db_local(), "tx_depth", 0) or 0) > 0

    def _tx_undo_list(self):
        return getattr(self._ensure_db_local(), "tx_undo", None)

    @contextlib.contextmanager
    def _connection(self):
        tx = self._tx_conn()
        if tx is not None:
            yield tx
            return
        if self.kind == "postgres":
            conn = self._borrow_postgres()
            try:
                yield conn
            finally:
                self._return_postgres(conn)
        else:
            yield self._sqlite_thread_connection()

    def migrate_between_engines(self, force=False):
        """Whichever engine the app just came up on may be brand new and empty
        while the other side still holds the whole workspace — the classic case
        being the first run after installing the Postgres driver on an app that
        has lived in the SQLite file for months. Copy everything across once so
        switching storage never looks like data loss.

        Deliberately conservative: it runs ONLY when the active engine has no
        users yet (i.e. it is genuinely fresh), and it only ever READS the other
        side — a live database is never overwritten by this. Practically that
        means SQLite→Postgres on the first Postgres run, and Postgres→SQLite
        when coming back via --sqlite onto an empty file. When Postgres is
        simply DOWN, there is nothing to read — the startup banner then warns
        that the SQLite fallback starts from the old file's state.
        """
        try:
            if not force and self.all("SELECT id FROM users LIMIT 1"):
                return                                   # active engine in use
        except Exception:
            return
        try:
            if self.kind == "postgres":
                if not os.path.exists(SQLITE_FILE):
                    return
                import sqlite3 as _sqlite3
                scon = _sqlite3.connect(SQLITE_FILE)
                skind = "sqlite"
            else:
                mod = None
                try:
                    import psycopg as mod  # type: ignore[import-not-found]  # noqa: F811
                except ImportError:
                    try:
                        import psycopg2 as mod  # type: ignore[import-not-found]  # noqa: F811
                    except ImportError:
                        if force:
                            raise RuntimeError("PostgreSQL driver is unavailable")
                        return                           # no way to read Postgres
                try:
                    pg = mod.connect(DSN)
                except Exception as exc:
                    if force:
                        raise RuntimeError("PostgreSQL source is unavailable: %s" % str(exc).strip().splitlines()[0]) from exc
                    return                               # Postgres not reachable
                scon, skind = pg, "postgres"
        except Exception:
            return

        try:
            if skind == "sqlite":
                names = [r[0] for r in scon.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                    " AND name NOT LIKE 'sqlite_%' ORDER BY name").fetchall()]
            else:
                cur = scon.cursor()
                cur.execute("SELECT tablename FROM pg_tables"
                            " WHERE schemaname=current_schema() ORDER BY tablename")
                names = [r[0] for r in cur.fetchall()]
                cur.close()

            # Read everything first, close the source, then write — keeps the
            # copy a single clean phase and can never hold both write locks.
            table_rows = []
            for t in names:
                scur = scon.cursor()
                try:
                    scur.execute('SELECT * FROM "%s"' % t)
                    cols = [d[0] for d in scur.description]
                    rows = scur.fetchall()
                finally:
                    scur.close()
                if rows:
                    table_rows.append((t, cols, rows))
            scon.close()

            copied_tables = copied_rows = 0
            if self.kind == "postgres":
                self.conn.autocommit = False          # the whole copy is one unit
            self._in_tx = True                        # and never per-row commits
            try:
                for t, cols, rows in table_rows:
                    collist = ",".join('"%s"' % c for c in cols)
                    mark = "%s" if self.kind == "postgres" else "?"
                    marks = ",".join([mark] * len(cols))
                    if self.kind == "postgres":
                        q = ('INSERT INTO "%s" (%s) VALUES (%s) ON CONFLICT DO NOTHING'
                             % (t, collist, marks))
                    else:
                        q = 'INSERT OR IGNORE INTO "%s" (%s) VALUES (%s)' % (t, collist, marks)
                    cur = self.conn.cursor()
                    cur.executemany(q, rows)
                    cur.close()
                    copied_tables += 1
                    copied_rows += len(rows)
                self.conn.commit()
            except Exception as e:
                try:
                    self.conn.rollback()
                except Exception:
                    pass
                print("=" * 70)
                print("  Data migration FAILED — %s" % str(e).strip().splitlines()[0])
                print("  The source database was left untouched; nothing was lost.")
                print("=" * 70)
                if force:
                    raise
                return
            finally:
                self._in_tx = False
                if self.kind == "postgres":
                    self.conn.autocommit = True
            src_label = os.path.basename(SQLITE_FILE) if skind == "sqlite" \
                else re.sub(r"//[^@]*@", "//***@", DSN)
            dst_label = "PostgreSQL" if self.kind == "postgres" else "workspace.db"
            print("Automatic migration: %d table(s), %d row(s) copied %s → %s"
                  % (copied_tables, copied_rows, src_label, dst_label))
        except Exception as e:
            if force:
                raise
            print("Automatic migration skipped: %s" % str(e).strip().splitlines()[0])

    def _sql(self, sql):
        # V115.1: psycopg reads every "%" as the start of a placeholder, so a literal one (LIKE 'invite:%') failed
        # with "only '%s', '%b', '%t' are allowed as placeholders" on PostgreSQL while SQLite was fine. Literal
        # percent signs are doubled first; the app's own placeholders are always "?".
        return sql.replace("%", "%%").replace("?", "%s") if self.kind == "postgres" else sql

    # ---- cache helpers ----------------------------------------------------- #
    # Best-effort table-name extraction from a raw SQL string, used only to
    # decide which cache entries a statement can affect — this never touches
    # how the SQL itself runs, so a statement this can't confidently parse
    # just misses the cache (falls straight through to the db) rather than
    # risking a wrong guess.
    _TABLE_RE = re.compile(r"\b(?:FROM|INTO|UPDATE)\s+([A-Za-z_][A-Za-z0-9_]*)", re.I)
    # Deliberately matches ONLY the literal column "id" — not "user_id",
    # "request_id", or any other column that happens to end in "id". Those
    # filter to MANY rows sharing one value (a foreign key), not the one row
    # a primary key names. The cache key therefore remains explicitly scoped
    # to the table, user and primary-key value.
    _SIMPLE_ID_RE = re.compile(
        r"^SELECT\s+\*\s+FROM\s+([A-Za-z_]\w*)\s+WHERE\s+id\s*=\s*\?\s*$", re.I)

    def _table_from_sql(self, sql):
        m = self._TABLE_RE.search(sql)
        return m.group(1) if m else None

    def _bump(self, table):
        if table:
            self.cache.bump_version(table)

    def _cache_snapshot(self, table, row_id, user_id=None):
        key = self.cache.row_key(table, row_id, user_id)
        hit, old = self.cache.get(key)
        if old is CACHE_UNAVAILABLE:
            return key, False, None, False
        return key, hit, old, True

    def _cache_set_row(self, table, row, user_id=None):
        row_id = row.get("id")
        if row_id is None:
            return None, False, None
        key, had, old, available = self._cache_snapshot(table, row_id, user_id)
        ok = self.cache.set(key, dict(row))
        tx_undo = self._tx_undo_list()
        if ok and tx_undo is not None:
            tx_undo.append((key, had, old))
        return key, had, old

    def _cache_delete_row(self, table, row_id, user_id=None):
        key, had, old, available = self._cache_snapshot(table, row_id, user_id)
        ok = self.cache.delete(key)
        tx_undo = self._tx_undo_list()
        if ok and tx_undo is not None:
            tx_undo.append((key, had, old))
        return key, had, old

    def _cache_restore(self, key, had, old):
        if had:
            self.cache.set(key, old)
        else:
            self.cache.delete(key)

    def _affected_rows(self, sql, params):
        """Best-effort preimage lookup for raw UPDATE/DELETE statements.

        All application mutations use a conventional `... WHERE ...` shape. If a
        statement is not safely decomposable, return [] and let the table version
        invalidate query caches; the database remains authoritative.
        """
        table = self._table_from_sql(sql)
        if not table:
            return table, []
        m = re.match(r"\s*(UPDATE|DELETE)\s+([A-Za-z_][A-Za-z0-9_]*)\b.*?\bWHERE\s+(.+)$", sql, re.I | re.S)
        if not m:
            return table, []
        where = m.group(3).strip().rstrip(";")
        try:
            rows = self.all("SELECT * FROM %s WHERE %s" % (table, where), params)
            return table, rows
        except Exception:
            return table, []

    def _apply_update_to_row(self, row, sql, params):
        m = re.match(r"\s*UPDATE\s+[A-Za-z_][A-Za-z0-9_]*\s+SET\s+(.+?)\s+WHERE\s+", sql, re.I | re.S)
        if not m:
            return None
        set_text = m.group(1)
        # Split comma-separated assignments while tolerating parentheses.
        parts, buf, depth = [], [], 0
        for ch in set_text:
            if ch == "(" : depth += 1
            elif ch == ")": depth = max(0, depth - 1)
            if ch == "," and depth == 0:
                parts.append("".join(buf)); buf=[]
            else:
                buf.append(ch)
        if buf: parts.append("".join(buf))
        out = dict(row)
        pi = 0
        for part in parts:
            mm = re.match(r"\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+?)\s*$", part, re.S)
            if not mm:
                return None
            col, expr = mm.group(1), mm.group(2).strip()
            qn = expr.count("?")
            if expr == "?" and qn == 1:
                out[col] = params[pi]; pi += 1; continue
            ar = re.match(r"^([A-Za-z_][A-Za-z0-9_]*)\s*([+-])\s*\?\s*$", expr)
            if ar:
                base = out.get(ar.group(1))
                val = params[pi]; pi += 1
                try: out[col] = base + val if ar.group(2) == "+" else base - val
                except Exception: return None
                continue
            if qn:
                return None
            if re.fullmatch(r"NULL", expr, re.I): out[col] = None
            elif re.fullmatch(r"-?\d+(?:\.\d+)?", expr): out[col] = float(expr) if "." in expr else int(expr)
            elif (expr.startswith("'") and expr.endswith("'")): out[col] = expr[1:-1].replace("''", "'")
            else: return None
        return out

    def _stage_raw_mutation_cache(self, sql, params):
        """Stage cache state before a raw SQL mutation.

        INSERT values are materialized directly. UPDATE rows are projected from
        their preimage for the simple expressions used by this application.
        DELETE removes the affected rows from cache. Unsupported forms are left
        as a safe cache invalidation path rather than guessing data.
        """
        low = sql.lstrip().lower()
        table = self._table_from_sql(sql)
        if not table or not low.startswith(("insert", "update", "delete")):
            return []
        undo = []
        if low.startswith("delete") or low.startswith("update"):
            where_params = params
            if low.startswith("update"):
                set_match = re.match(r"\s*UPDATE\s+[A-Za-z_][A-Za-z0-9_]*\s+SET\s+(.+?)\s+WHERE\s+", sql, re.I | re.S)
                if set_match:
                    # Parameters belonging to SET expressions precede parameters
                    # belonging to WHERE predicates.  Only the latter belong in
                    # the preimage SELECT used for cache compensation.
                    set_param_count = set_match.group(1).count("?")
                    where_params = params[set_param_count:]
            _, rows = self._affected_rows(sql, where_params)
            for old in rows:
                uid = old.get("user_id")
                key, had, prev, _ = self._cache_snapshot(table, old.get("id"), uid)
                if low.startswith("delete"):
                    if self.cache.delete(key):
                        undo.append((key, had, prev))
                else:
                    new = self._apply_update_to_row(old, sql, params)
                    if new is not None and self.cache.set(key, new):
                        undo.append((key, had, prev))
                    elif self.cache.delete(key):
                        undo.append((key, had, prev))
            return undo
        # INSERT INTO table (a,b,...) VALUES (?, ?, ...)
        m = re.match(r"\s*INSERT(?:\s+OR\s+\w+)?\s+INTO\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)\s*VALUES\s*\(([^)]*)\)", sql, re.I | re.S)
        if not m:
            return undo
        cols = [c.strip().strip('"') for c in m.group(2).split(",")]
        if len(cols) != len(params):
            return undo
        row = dict(zip(cols, params))
        if "id" in row:
            key, had, prev, _ = self._cache_snapshot(table, row["id"], row.get("user_id"))
            if self.cache.set(key, row):
                undo.append((key, had, prev))
        return undo

    @staticmethod
    def _commit_or_rollback(conn):
        """Commit, or roll back if the commit itself fails.

        A failed commit leaves sqlite3's implicit transaction open on this thread-local
        connection, which keeps the database write-locked for every other thread.
        """
        try:
            conn.commit()
        except Exception:
            try:
                conn.rollback()
            except Exception:
                pass
            raise

    def run(self, sql, params=(), cache_managed=False):
        observed_started = time.perf_counter()
        table = self._table_from_sql(sql)
        low = sql.lstrip().lower()
        # SQLite permits concurrent WAL readers but still has one writer. Hold the
        # write lock only for mutation/commit; PostgreSQL relies on its pool.
        write_guard = getattr(self, "_sqlite_write_lock", self.lock) if self.kind == "sqlite" else contextlib.nullcontext()
        with write_guard:
            undo = []
            if not cache_managed and low.startswith(("insert", "update", "delete")):
                undo = self._stage_raw_mutation_cache(sql, params)
                tx_undo = self._tx_undo_list()
                if tx_undo is not None:
                    tx_undo.extend(undo)
            try:
                with self._connection() as conn:
                    cur = conn.cursor()
                    try:
                        cur.execute(self._sql(sql), params)
                    except Exception:
                        # sqlite3 opens an implicit transaction before a write. If the
                        # statement then fails (e.g. FOREIGN KEY), that transaction stays
                        # open on this thread-local connection and keeps the database
                        # write-locked for every other thread until restart. Roll back
                        # unless an explicit Store.transaction() owns the connection.
                        if self.kind == "sqlite" and not self._in_transaction():
                            try:
                                conn.rollback()
                            except Exception:
                                pass
                        raise
                    if self.kind == "sqlite" and not self._in_transaction():
                        self._commit_or_rollback(conn)
                    cur.close()
            except Exception:
                for key, had, old in reversed(undo):
                    self._cache_restore(key, had, old)
                raise
        self._bump(table)
        OBSERVABILITY.observe("db.write_ms", (time.perf_counter() - observed_started) * 1000.0)
        OBSERVABILITY.increment("db.write_calls")
        return None

    def run_many(self, sql, rows, cache_managed=False):
        observed_started = time.perf_counter()
        rows = list(rows)
        if not rows:
            return
        table = self._table_from_sql(sql)
        write_guard = getattr(self, "_sqlite_write_lock", self.lock) if self.kind == "sqlite" else contextlib.nullcontext()
        with write_guard:
            undo = []
            if not cache_managed:
                for params in rows:
                    undo.extend(self._stage_raw_mutation_cache(sql, params))
                tx_undo = self._tx_undo_list()
                if tx_undo is not None:
                    tx_undo.extend(undo)
            try:
                with self._connection() as conn:
                    cur = conn.cursor()
                    try:
                        cur.executemany(self._sql(sql), rows)
                    except Exception:
                        # Same as run(): never leave a failed implicit transaction open.
                        if self.kind == "sqlite" and not self._in_transaction():
                            try:
                                conn.rollback()
                            except Exception:
                                pass
                        raise
                    if self.kind == "sqlite" and not self._in_transaction():
                        self._commit_or_rollback(conn)
                    cur.close()
            except Exception:
                for key, had, old in reversed(undo):
                    self._cache_restore(key, had, old)
                raise
        self._bump(table)
        OBSERVABILITY.observe("db.write_many_ms", (time.perf_counter() - observed_started) * 1000.0)
        OBSERVABILITY.increment("db.write_calls")

    @contextlib.contextmanager
    def transaction(self):
        """Thread-local transaction boundary.

        P1 removes transaction state from Store globals so two request workers can
        transact independently. PostgreSQL checks out one pooled connection for the
        whole block; SQLite holds only the single-writer lock while WAL readers keep
        running on their own thread-local connections.
        """
        local = self._ensure_db_local()
        depth = int(getattr(local, "tx_depth", 0) or 0)
        if depth:
            local.tx_depth = depth + 1
            try:
                yield
            finally:
                local.tx_depth = depth
            return

        conn = None
        write_guard = getattr(self, "_sqlite_write_lock", self.lock) if self.kind == "sqlite" else contextlib.nullcontext()
        with write_guard:
            if self.kind == "postgres":
                conn = self._borrow_postgres()
            else:
                conn = self._sqlite_thread_connection()
            previous_autocommit = None
            local.tx_conn = conn
            local.tx_depth = 1
            local.tx_undo = []
            try:
                if self.kind == "postgres":
                    previous_autocommit = bool(getattr(conn, "autocommit", False))
                    if previous_autocommit:
                        conn.autocommit = False
                else:
                    # Acquire the SQLite write reservation up-front so a compound
                    # transaction cannot partially run before discovering contention.
                    conn.execute("BEGIN IMMEDIATE")
                yield
                conn.commit()
            except Exception:
                try:
                    conn.rollback()
                except Exception:
                    pass
                for key, had, old in reversed(self._tx_undo_list() or []):
                    self._cache_restore(key, had, old)
                raise
            finally:
                # V114: table versions move with each statement, i.e. BEFORE the commit; a reader that copied the
                # tables in between would remember pre-commit data under the new versions. This counter moves
                # after the commit (or rollback) and is part of every whole-workspace cache key.
                self.tx_commits = getattr(self, "tx_commits", 0) + 1
                local.tx_conn = None
                local.tx_depth = 0
                local.tx_undo = None
                if self.kind == "postgres":
                    if previous_autocommit is not None:
                        try:
                            conn.autocommit = previous_autocommit
                        except Exception:
                            try:
                                conn.close()
                            except Exception:
                                pass
                    self._return_postgres(conn)

    def many(self, sql, rows):
        return self.run_many(sql, rows)

    def all_fresh(self, sql, params=()):
        """V114: straight from the database, past the RAM cache — for the "everything this user has" reads a save
        compares against: through the cache each one copied 6 000 rows on the way in and again on the way out."""
        with self._connection() as conn:
            cur = conn.cursor()
            cur.execute(self._sql(sql), params)
            cols = [d[0] for d in cur.description]
            rows = [dict(zip(cols, r)) for r in cur.fetchall()]
            cur.close()
        return rows

    def all(self, sql, params=()):
        sql_stripped = sql.strip()
        id_match = self._SIMPLE_ID_RE.match(sql_stripped)
        uid = current_user_id()
        if id_match and len(params) == 1:
            key = self.cache.row_key(id_match.group(1), params[0], uid)
            hit, cached = self.cache.get(key)
            if hit and cached is not CACHE_UNAVAILABLE:
                return [dict(cached)]

        table = self._table_from_sql(sql)
        version = self.cache.get_version(table) if table else 0
        cache_key = self.cache.query_key(table, sql, params, uid, version) if table else None
        if cache_key:
            hit, cached = self.cache.get(cache_key)
            if hit and cached is not CACHE_UNAVAILABLE:
                return [dict(r) for r in cached]

        db_started = time.perf_counter()
        with self._connection() as conn:
            cur = conn.cursor()
            cur.execute(self._sql(sql), params)
            cols = [d[0] for d in cur.description]
            rows = [dict(zip(cols, r)) for r in cur.fetchall()]
            cur.close()
        perf_add("db_ms", (time.perf_counter() - db_started) * 1000.0)
        if PERF_LOG_ENABLED:
            perf_add("db_query", 0.0, 1)

        if cache_key:
            self.cache.set(cache_key, rows)
        elapsed_ms = (time.perf_counter() - db_started) * 1000.0
        OBSERVABILITY.observe("db.read_ms", elapsed_ms)
        OBSERVABILITY.increment("db.read_calls")
        if DB_SLOW_QUERY_MS and elapsed_ms >= DB_SLOW_QUERY_MS:
            shape = re.sub(r"\s+", " ", sql.strip())
            print("[DB][SLOW] %.2f ms rows=%d engine=%s sql=%s" %
                  (elapsed_ms, len(rows), self.kind, shape[:240]))
        if id_match and len(params) == 1 and rows:
            self.cache.set(self.cache.row_key(id_match.group(1), params[0], uid), rows[0])
        return [dict(r) for r in rows]

    def _migrate(self):
        # Commercial 1.x migration boundary. The legacy schema is registered as
        # migration 1 with a checksum; future schema changes must be added as
        # explicit versioned migrations instead of silently mutating startup.
        from .services.migration import MigrationService
        MigrationService(self, SCHEMA, APP_PATHS).apply()

    # ---- workspace ------------------------------------------------------- #
    # Every timestamp column the app writes, so a database made before the switch
    # can be converted in one pass.
    TIME_COLUMNS = [
        ("collections", ["updated_at"]),
        ("folders", ["updated_at"]),
        ("requests", ["updated_at"]),
        ("request_metadata", ["updated_at"]),
        ("variables", ["updated_at"]),
        ("schemas", ["updated_at"]),
        ("workspace_settings", ["updated_at"]),
        ("responses", ["created_at"]),
        ("history", ["created_at"]),
        ("runs", ["started_at", "finished_at"]),
        ("run_items", ["created_at"]),
        ("metrics_samples", ["created_at"]),
        ("collection_versions", ["created_at"]),
        ("changelog", ["created_at"]),
        ("mocks", ["created_at"]),
        ("docs", ["generated_at"]),
        ("monitors", ["created_at", "last_run_at", "next_run_at"]),
        ("monitor_runs", ["started_at", "finished_at"]),
        ("monitor_events", ["created_at"]),
        ("notifications", ["created_at"]),
        ("cookie_jar", ["created_at", "updated_at", "expires_at"]),
        ("workspace_members", ["created_at", "updated_at"]),
        ("workspace_comments", ["created_at", "updated_at"]),
        ("engineering_audit", ["created_at"]),
        ("vault_secrets", ["created_at", "updated_at"]),
    ]

    OWNED_TABLES = ["collections", "folders", "requests", "request_metadata",
                    "responses", "environments", "workspace_settings", "history",
                    "runs", "run_items", "scripts", "request_settings", "variables",
                    "schemas", "collection_versions", "changelog", "mocks",
                    "metrics_samples", "monitors", "monitor_runs", "monitor_events",
                    "docs", "notifications", "cookie_jar", "workspace_members",
                    "workspace_comments", "engineering_audit"]
    OWNED_TABLES.append("vault_secrets")

    def bootstrap_admin(self):
        """The very first account. Printed once, in the clear, because there is no
        other way for a person to learn a password nobody chose — the alternative
        (a fixed default password) would be a real vulnerability, not a convenience.
        """
        if self.admin_from_env():
            return
        if self.all("SELECT id FROM users LIMIT 1"):
            return
        password = secrets.token_urlsafe(9)
        uid = uuid.uuid4().hex
        self.run("INSERT INTO users (id, username, password_hash, display_name, role,"
                 " enabled, created_at) VALUES (?,?,?,?,?,?,?)",
                 (uid, "admin", hash_password(password), "Admin", "admin", 1, now_iso()))
        self.created_fresh = True                          # V115.1: this start made a new, empty database
        written = write_initial_password(uid, "admin", password)
        print("=" * 70)
        print("  No accounts existed yet, so one was created:")
        print("    username: admin")
        print("    password: %s" % password)
        if written:
            print("  (also kept in %s until the password is changed)" % written)
        print("  Sign in once, then change this from the account menu.")
        print("=" * 70)

    def admin_from_env(self):
        """Iso Studio: the admin account can be set in .env (STUDIO_ADMIN_USERNAME / STUDIO_ADMIN_PASSWORD /
        STUDIO_ADMIN_NAME). When a password is set there, .env is the source of truth at every start: the account
        is created if it is missing, and made an enabled admin with that password if it exists. Returns True when
        it handled the admin (so no random first-run password is made)."""
        password = os.environ.get("STUDIO_ADMIN_PASSWORD", "")
        if not password:
            return False
        username = (os.environ.get("STUDIO_ADMIN_USERNAME") or "admin").strip()
        name = (os.environ.get("STUDIO_ADMIN_NAME") or "").strip()
        if len(password) < 8:
            print("STUDIO_ADMIN_PASSWORD is shorter than 8 characters: ignored (a random first-run password is used).")
            return False
        row = self.all("SELECT id, password_hash, role, enabled, display_name FROM users WHERE username = ?", (username,))
        if not row:
            fresh = not self.all("SELECT id FROM users LIMIT 1")
            self.run("INSERT INTO users (id, username, password_hash, display_name, role,"
                     " enabled, created_at) VALUES (?,?,?,?,?,?,?)",
                     (uuid.uuid4().hex, username, hash_password(password), name or username.title(), "admin", 1, now_iso()))
            if fresh:
                self.created_fresh = True
            print("Admin account '%s' created from .env (STUDIO_ADMIN_USERNAME / STUDIO_ADMIN_PASSWORD)." % username)
            return True
        u = row[0]
        changes = []
        if not verify_password(password, u["password_hash"]):
            self.run("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(password), u["id"]))
            changes.append("password")
        if u["role"] != "admin" or not u["enabled"]:
            self.run("UPDATE users SET role = 'admin', enabled = 1 WHERE id = ?", (u["id"],))
            changes.append("admin role")
        if name and name != u["display_name"]:
            self.run("UPDATE users SET display_name = ? WHERE id = ?", (name, u["id"]))
            changes.append("name")
        if changes:
            forget_initial_password(u["id"])
            print("Admin account '%s' updated from .env: %s." % (username, ", ".join(changes)))
        return True

    def migrate_ownership(self):
        """Rows written before accounts existed belong to nobody (user_id IS NULL).
        Rather than orphan them, they become the first admin's data — the same
        person who could see everything before login existed at all."""
        admin = self.all("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at LIMIT 1")
        if not admin:
            return
        uid = admin[0]["id"]
        moved = 0
        for table in self.OWNED_TABLES:
            try:
                self.run("UPDATE %s SET user_id = ? WHERE user_id IS NULL" % table, (uid,))
                moved += 1
            except Exception:                                  # noqa: BLE001
                pass
        if moved:
            print("Ownership migration: unassigned rows in %d table(s) given to the first admin."
                  % moved)

    def migrate_timezone(self):
        """Rewrite UTC timestamps as Ho Chi Minh time.

        The app compares timestamps as strings — `next_run_at <= now`, `created_at >
        after` — which only holds while every row carries the same offset. Leaving old
        `+00:00` rows next to new `+07:00` ones would make those comparisons wrong, so
        they are converted once, in place.
        """
        moved = 0
        for table, columns in self.TIME_COLUMNS:
            for column in columns:
                try:
                    rows = self.all("SELECT id, %s AS ts FROM %s WHERE %s LIKE ?"
                                    % (column, table, column), ("%+00:00",))
                except Exception:                              # noqa: BLE001
                    continue                                   # table not there yet
                updates = []
                for row in rows:
                    try:
                        local = datetime.fromisoformat(row["ts"]).astimezone(LOCAL_TZ)
                    except (TypeError, ValueError):
                        continue
                    updates.append((local.isoformat(timespec="seconds"), row["id"]))
                if updates:
                    self.many("UPDATE %s SET %s = ? WHERE id = ?" % (table, column), updates)
                    moved += len(updates)
        if moved:
            print("Converted %d timestamp%s to %s." % (moved, "" if moved == 1 else "s", TZ_NAME))

    def migrate_tree(self):
        """Move folders out of the old single `requests` table into `folders`.

        Earlier versions stored folders and requests in one table, telling them
        apart by a `kind` column (and before that by a `_folder` flag buried in the
        JSON). That made every query awkward and let the two kinds collide. This
        runs once: anything in `requests` that is really a folder becomes a row in
        `folders`, and the requests under it get folder_id set.
        """
        try:
            old = self.all("SELECT id, collection_id, parent_id, kind, name, position, spec "
                           "FROM requests ORDER BY position")
        except Exception:                                      # noqa: BLE001
            try:
                # Databases from before folders existed have neither column.
                old = self.all("SELECT id, collection_id, name, position, spec "
                               "FROM requests ORDER BY position")
            except Exception:                                  # noqa: BLE001
                return
        if not old:
            return

        def looks_like_folder(row):
            spec = json.loads(row["spec"])
            return (row.get("kind") == "folder" or spec.get("_folder") or
                    ("method" not in spec and "url" not in spec))

        if not any(looks_like_folder(r) for r in old):
            return                                             # nothing left to move

        folders, requests_ = [], []

        def expand(node, col_id, parent_id, pos):
            """Very old rows kept their subtree as JSON in the parent's spec."""
            spec = dict(node.get("req") or {})
            is_folder = bool(node.get("folder") or spec.pop("_folder", False) or
                             ("method" not in spec and "url" not in spec))
            nid = node.get("id") or ("f" if is_folder else "r") + uuid.uuid4().hex[:10]
            if is_folder:
                folders.append({"id": nid, "collection_id": col_id, "parent_id": parent_id,
                                "name": node.get("name", "Folder"), "position": pos,
                                "is_open": 0 if node.get("open") is False else 1,
                                "updated_at": now_iso()})
                for i, kid in enumerate(node.get("items") or spec.pop("_items", []) or []):
                    expand(kid, col_id, nid, i)
            else:
                requests_.append({"id": nid, "collection_id": col_id, "folder_id": parent_id,
                                  "name": node.get("name", ""), "position": pos,
                                  "method": spec.get("method"), "url": spec.get("url"),
                                  "spec": json.dumps(spec), "updated_at": now_iso()})

        folder_ids = set()
        for r in old:
            spec = json.loads(r["spec"])
            legacy_items = spec.pop("_items", [])
            if (r.get("kind") == "folder" or spec.pop("_folder", False) or
                    ("method" not in spec and "url" not in spec)):
                folder_ids.add(r["id"])
                folders.append({"id": r["id"], "collection_id": r["collection_id"],
                                "parent_id": r.get("parent_id"),
                                "name": r["name"] or "Folder", "position": r["position"],
                                "is_open": 0 if spec.get("_open") is False else 1,
                                "updated_at": now_iso()})
                for i, kid in enumerate(legacy_items or []):
                    expand(kid, r["collection_id"], r["id"], i)
            else:
                requests_.append({"id": r["id"], "collection_id": r["collection_id"],
                                  "folder_id": r.get("parent_id"),
                                  "name": r["name"], "position": r["position"],
                                  "method": spec.get("method"), "url": spec.get("url"),
                                  "spec": json.dumps(spec), "updated_at": now_iso()})

        # A request's old parent_id only means a folder if that parent really was one.
        known = {f["id"] for f in folders}
        for r in requests_:
            if r["folder_id"] not in known:
                r["folder_id"] = None
        for f in folders:
            if f["parent_id"] not in known:
                f["parent_id"] = None

        for f in sorted(folders, key=lambda x: (x["parent_id"] is not None)):
            self.upsert("folders", "id", f)
        for rid in folder_ids:
            self.run("DELETE FROM requests WHERE id = ?", (rid,))
        for r in requests_:
            self.upsert("requests", "id", r)
        if folders:
            print("Migrated %d folder(s) out of the requests table." % len(folders))

    def load_collection(self, collection_id, user_id=None):
        """Just one collection, for callers that do not need the whole workspace —
        the monitor scheduler used to load every collection on every tick.
        user_id defaults to the signed-in request's own id; the monitor scheduler
        (no HTTP request behind it) passes the monitor's owner explicitly."""
        uid = user_id if user_id is not None else current_user_id()
        with self._workspace_lock:
            cols = self.all("SELECT id, name FROM collections WHERE id = ? AND user_id = ?",
                            (collection_id, uid))
            if not cols:
                return None
            folders = self.all("SELECT id, collection_id, parent_id, name, position, is_open"
                               " FROM folders WHERE collection_id = ? AND user_id = ?"
                               " ORDER BY position, name", (collection_id, uid))
            reqs = self.all("SELECT id, collection_id, folder_id, name, position, spec"
                            " FROM requests WHERE collection_id = ? AND user_id = ?"
                            " ORDER BY position, name", (collection_id, uid))
        tree = self._build_tree(cols[0], folders, reqs)
        tree.update(self.collection_meta(uid).get(collection_id, {}))
        return tree

    def _build_tree(self, col, folders, reqs):
        nodes = {f["id"]: {"id": f["id"], "name": f["name"], "folder": True,
                           "open": bool(f["is_open"]), "req": {"name": f["name"]},
                           "items": []} for f in folders}
        roots = []
        for f in folders:
            node = nodes[f["id"]]
            parent = nodes.get(f["parent_id"]) if f["parent_id"] else None
            (parent["items"] if parent is not None and parent is not node else roots).append(node)
        for r in reqs:
            node = {"id": r["id"], "name": r["name"], "folder": False,
                    "req": _hydrate_request_spec(json.loads(r["spec"]), str(r.get("user_id") or current_user_id()), "request:" + str(r["id"]))}
            parent = nodes.get(r["folder_id"]) if r["folder_id"] else None
            (parent["items"] if parent is not None else roots).append(node)
        return {"id": col["id"], "name": col["name"], "open": True, "items": roots}

    def collection_meta(self, uid):
        """{collection id: {description, auth, preRequest, tests, pinnedEnvs, …}} (empty if not migrated)."""
        out = {}
        try:
            for row in self.all("SELECT id, meta FROM collections WHERE user_id = ?", (uid,)):
                try:
                    meta = json.loads(row.get("meta") or "{}") or {}
                except (TypeError, ValueError):
                    meta = {}
                out[row["id"]] = {k: v for k, v in meta.items() if k in COLLECTION_META_KEYS}
        except Exception:                                      # noqa: BLE001
            pass
        return out

    # ---- V112: workspace revisions ------------------------------------------------------------- #
    # Every change to a user's collections / folders / requests / environments makes a new revision. A page
    # names the revision its data came from (baseRev); a full save on top of a newer revision is refused with
    # the current workspace (409), and the page merges both versions instead of overwriting what another
    # window, device or server-side action stored in the meantime.
    def workspace_rev(self, uid=None):
        uid = uid if uid is not None else current_user_id()
        with self._workspace_lock:
            rev = self._ws_rev.get(uid)
            if rev is None:
                rows = self.all("SELECT value FROM workspace_settings WHERE name = ?", ("wsrev:%s" % uid,))
                try:
                    rev = int(rows[0]["value"]) if rows else 0
                except (TypeError, ValueError):
                    rev = 0
                if not rows and (self.all("SELECT name FROM workspace_settings WHERE name = ?", ("ui:%s" % uid,))
                                 or self.all("SELECT id FROM collections WHERE user_id = ? LIMIT 1", (uid,))):
                    rev = 1                               # saved before revisions existed
                self._ws_rev[uid] = rev
            return rev

    def _maybe_restore_point(self, uid, incoming):
        """V113: a restore point of the workspace as it is now — every 10 minutes of work, and always before a save
        that removes a collection or more than 5 requests. Never lets a failure stop the save itself."""
        try:
            from .services import workspace_history as WH
            hist = WH.WorkspaceHistory(self)
            due = time.time() - hist.last_time(uid) >= WH.EVERY_SECONDS
            cols = {r["id"] for r in self.all("SELECT id FROM collections WHERE user_id = ?", (uid,))}
            if not cols:
                return                                    # nothing stored yet
            new_cols = {c.get("id") for c in incoming.get("collections") or [] if isinstance(c, dict)}
            n_req = self.all("SELECT COUNT(*) AS n FROM requests WHERE user_id = ?", (uid,))[0]["n"] or 0
            n_new = WH.counts(incoming)["requests"]
            big = bool(cols - new_cols) or n_req - n_new > WH.BIG_REMOVAL
            if not (due or big):
                return
            current = self.load_workspace(hydrate=False)
            if due and not big and self.workspace_rev(uid) == getattr(self, "_history_rev", {}).get(uid):
                return                                    # nothing changed since the last restore point
            hist.take(uid, current, self.workspace_rev(uid), "before-removal" if big else "auto")
            self.__dict__.setdefault("_history_rev", {})[uid] = self.workspace_rev(uid)
        except Exception as e:                            # noqa: BLE001
            print("[history] restore point skipped:", e)

    def _bump_workspace_rev(self, uid):
        with self._workspace_lock:
            rev = self.workspace_rev(uid) + 1
            stamp = now_iso()
            self.run("INSERT INTO workspace_settings (name, value, updated_at) VALUES (?, ?, ?)"
                     " ON CONFLICT (name) DO UPDATE SET value = ?, updated_at = ?",
                     ("wsrev:%s" % uid, str(rev), stamp, str(rev), stamp))
            self._ws_rev[uid] = rev
        try:
            FEATURE_FLAGS.poke()                          # V113: other windows / devices hear it now
        except Exception:                                 # noqa: BLE001
            pass
        return rev

    # ---- V114: the hydrated workspace of each user, kept until anything it is built from changes ---------- #
    # Building it means 7 queries, a JSON parse per request and a vault lookup — ~85 ms for 6 000 requests, on
    # every page load and every "what changed?" from another window. The key holds the revision, the version of
    # every table the workspace is read from (they move on each write), a counter that moves after every
    # transaction commit, and the vault's write counter; any write anywhere makes the next read rebuild it.
    WORKSPACE_TABLES = ("collections", "folders", "requests", "request_metadata", "responses",
                        "environments", "workspace_settings")

    def _workspace_state(self, uid):
        return (self.workspace_rev(uid), tuple(self.cache.get_version(t) for t in self.WORKSPACE_TABLES),
                getattr(self, "tx_commits", 0), VAULT_GENERATION[0], getattr(self.cache, "epoch", 0))

    # ---- V114: the rows a save compares against, remembered from the previous save ---------------------- #
    # A save reads everything the user has in seven tables to find what changed (~40 ms for 6 000 requests).
    # Right after a save those rows are exactly what that save wrote, so they are kept, and used as long as
    # nothing at all has been written to those tables since (same table versions, commits and cache epoch).
    SAVE_TABLES = ("requests", "folders", "collections", "request_metadata", "scripts", "request_settings",
                   "environments")

    def _save_rows_state(self):
        return (tuple(self.cache.get_version(t) for t in self.SAVE_TABLES), getattr(self, "tx_commits", 0),
                getattr(self.cache, "epoch", 0))

    def _saved_rows(self, uid):
        snap = self.__dict__.get("_save_snap", {}).get(uid)
        return snap["rows"] if snap and snap["state"] == self._save_rows_state() else {}

    def _remember_saved_rows(self, uid, rows):
        with self._ws_built_lock:
            snaps = self.__dict__.setdefault("_save_snap", collections.OrderedDict())
            snaps[uid] = {"state": self._save_rows_state(), "rows": rows}
            snaps.move_to_end(uid)
            while len(snaps) > self.WORKSPACE_CACHE_USERS:
                snaps.popitem(last=False)

    WORKSPACE_CACHE_USERS = 6          # the most recently used workspaces only — each is the size of the data in RAM

    def _workspace_cached(self, uid):
        entry = getattr(self, "_ws_built", {}).get(uid)
        if entry and entry["state"] == self._workspace_state(uid):
            return entry
        return None

    def _remember_workspace(self, uid, state, data):
        with self._ws_built_lock:
            self._ws_built[uid] = {"state": state, "data": data, "json": None}
            self._ws_built.move_to_end(uid)
            while len(self._ws_built) > self.WORKSPACE_CACHE_USERS:
                self._ws_built.popitem(last=False)

    def flush_pending_revisions(self, uid):
        """V114: pack now the revisions the warm-up has not got to yet (a "what changed?" right after a save)."""
        with self._ws_built_lock:
            items = self.__dict__.get("_rev_pending", {}).pop(uid, [])
        for r, o in items:
            try:
                self.rev_cache.put(uid, r, o)
            except Exception:                                  # noqa: BLE001
                pass

    def _warm_workspace_later(self, uid, rev=None, original=None):
        """V114: after a save, in the background: remember that revision for other windows' "what changed?"
        (RevisionCache — *rev*/*original*), then rebuild the workspace so the next read is instant. Returns False
        when nothing could be scheduled (no signed-in user on this thread) — the caller then does it itself."""
        user, viewing = getattr(REQUEST_USER, "user", None), getattr(REQUEST_USER, "viewing_as", None)
        if not user or uid != current_user_id():
            return False
        with self._ws_built_lock:
            if rev is not None:
                self.__dict__.setdefault("_rev_pending", {}).setdefault(uid, []).append((rev, original))
            if uid in self._ws_warming:
                return True                                    # the running warm-up picks it up
            self._ws_warming.add(uid)

        def run():
            REQUEST_USER.user, REQUEST_USER.viewing_as = user, viewing
            try:
                while True:
                    time.sleep(0.02)                           # let a burst of saves settle
                    with self._ws_built_lock:
                        items = self.__dict__.get("_rev_pending", {}).pop(uid, [])
                    for r, o in items:
                        try:
                            self.rev_cache.put(uid, r, o)
                        except Exception:                      # noqa: BLE001
                            pass
                    try:
                        self.load_workspace_json()             # built and serialised, ready for GET /api/workspace
                        data = self.load_workspace(shared=True)
                        self.rev_cache.signatures(uid, data.get("rev"), data)   # what other windows' "changes?" compares
                    except Exception:                          # noqa: BLE001 — only a warm-up
                        pass
                    with self._ws_built_lock:
                        if not self.__dict__.get("_rev_pending", {}).get(uid):
                            self._ws_warming.discard(uid)
                            break
            finally:
                with self._ws_built_lock:
                    self._ws_warming.discard(uid)
                REQUEST_USER.user = REQUEST_USER.viewing_as = None
        threading.Thread(target=run, name="aew-warm-workspace", daemon=True).start()
        return True

    def load_workspace_json(self):
        """The hydrated workspace as JSON bytes — serialised once per state (GET /api/workspace)."""
        uid = current_user_id()
        entry = self._workspace_cached(uid)
        if entry is None:
            data = self.load_workspace(shared=True)
            entry = self._workspace_cached(uid)
            if entry is None:                                  # not cacheable (vault unavailable) or raced a write
                return json.dumps(data, default=str).encode("utf-8"), data.get("rev", 0)
        if entry.get("json") is None:
            entry["json"] = json.dumps(entry["data"], default=str).encode("utf-8")
        return entry["json"], entry["data"].get("rev", 0)

    def load_workspace(self, hydrate=True, shared=False):
        """*shared=True*: the cached object itself — the caller only reads it (no copy, ~35 ms saved)."""
        uid = current_user_id()
        if hydrate:
            entry = self._workspace_cached(uid)
            if entry is not None:
                return entry["data"] if shared else _json_clone(entry["data"])
        # Same lock as save_workspace: without it a load can interleave with an
        # in-progress save and read the three tables at different points in time.
        with self._workspace_lock:
            if hydrate:
                entry = self._workspace_cached(uid)            # built by another thread while this one waited
                if entry is not None:
                    return entry["data"] if shared else _json_clone(entry["data"])
            state = self._workspace_state(uid)
            cols = self.all("SELECT id, name, position FROM collections "
                            "WHERE user_id = ? ORDER BY position, name", (uid,))
            folders = self.all("SELECT id, collection_id, parent_id, name, position, is_open "
                               "FROM folders WHERE user_id = ? ORDER BY position, name", (uid,))
            reqs = self.all("SELECT id, collection_id, folder_id, name, position, spec "
                            "FROM requests WHERE user_id = ? ORDER BY position, name", (uid,))
            metadata = {}
            for m in self.all("SELECT request_id, description, tags, schema_url"
                              " FROM request_metadata WHERE user_id = ?", (uid,)):
                try:
                    tags = json.loads(m["tags"] or "[]")
                except (TypeError, ValueError):
                    tags = []
                metadata[m["request_id"]] = {
                    "description": m["description"] or "",
                    "tags": tags if isinstance(tags, list) else [],
                    "schemaUrl": m["schema_url"] or ""}

            nodes = {f["id"]: {"id": f["id"], "name": f["name"], "folder": True,
                               "open": bool(f["is_open"]), "req": {"name": f["name"]},
                               "items": []} for f in folders}
            roots = {}
            for f in folders:                                  # hang folders off their parent
                node = nodes[f["id"]]
                parent = nodes.get(f["parent_id"]) if f["parent_id"] else None
                if parent is not None and parent is not node:
                    parent["items"].append(node)
                else:
                    roots.setdefault(f["collection_id"], []).append(node)
            saved = self.response_index(uid)
            for r in reqs:
                node = {"id": r["id"], "name": r["name"], "folder": False,
                    "req": json.loads(r["spec"]),
                    "metadata": metadata.get(r["id"], {})}
                marks = saved.get(r["id"])
                if marks:
                    node["examples"] = marks["examples"]
                    node["lastResponse"] = marks["last"]
                parent = nodes.get(r["folder_id"]) if r["folder_id"] else None
                if parent is not None:
                    parent["items"].append(node)
                else:
                    roots.setdefault(r["collection_id"], []).append(node)

            envs, active = {}, None
            for e in self.all("SELECT name, vars, active FROM environments"
                              " WHERE user_id = ? ORDER BY name", (uid,)):
                real_name = e["name"].split(":", 1)[1] if ":" in e["name"] else e["name"]
                envs[real_name] = json.loads(e["vars"] or "[]")
                if e["active"]:
                    active = real_name
            settings = {}
            for row in self.all("SELECT name, value FROM workspace_settings WHERE user_id = ?", (uid,)):
                key = row["name"].split(":", 1)[0] if ":" in row["name"] else row["name"]
                try:
                    settings[key] = json.loads(row["value"])
                except (TypeError, ValueError):
                    settings[key] = row["value"]
            col_meta = self.collection_meta(uid)
            payload = {
                "collections": [dict({"id": c["id"], "name": c["name"], "open": True,
                                      "items": roots.get(c["id"], [])}, **col_meta.get(c["id"], {}))
                                for c in cols],
                "envs": envs or None,
                "env": active,
                "ui": settings.get("ui", {}),
                "rev": self.workspace_rev(uid),           # V112
            }
            if not hydrate:
                return payload                            # V113: credentials stay vault references (restore points)
            status = {}
            out = _hydrate_workspace_payload(payload, uid, copy_input=False, status=status)
            self.rev_cache.put(uid, out["rev"], out)      # V113: the version this page starts from
            if not status.get("vaultError") and state == self._workspace_state(uid):
                self._remember_workspace(uid, state, out)
                return out if shared else _json_clone(out)
            return out

    # ---- changelog (V16: field-level details, like Postman's collection changelog) ---------- #
    CHANGE_TEXT_MAX = 6000
    SECRET_AUTH_KEYS = ("token", "pass", "val", "clientSecret", "refreshToken", "code", "codeVerifier")

    @classmethod
    def _clip(cls, v):
        v = "" if v is None else (v if isinstance(v, str) else json.dumps(v, ensure_ascii=False, indent=2, sort_keys=True))
        return v if len(v) <= cls.CHANGE_TEXT_MAX else v[:cls.CHANGE_TEXT_MAX] + "\n…"

    @classmethod
    def _auth_view(cls, auth):
        if not isinstance(auth, dict):
            return ""
        out = {"type": auth.get("type") or "none"}
        defaults = {"addTo": "header", "grantType": "client_credentials", "expiresAt": 0}
        for k, v in auth.items():
            if k == "type" or v in (None, "", 0, [], {}) or defaults.get(k) == v:
                continue
            out[k] = "••••••" if k in cls.SECRET_AUTH_KEYS else v
        return json.dumps(out, ensure_ascii=False, indent=2, sort_keys=True)

    @staticmethod
    def _kv_view(rows):
        if isinstance(rows, dict):
            rows = [{"k": k, "v": v, "on": True} for k, v in rows.items()]
        lines = []
        for r in rows or []:
            if not isinstance(r, dict) or not str(r.get("k") or "").strip():
                continue
            lines.append("%s%s: %s" % ("" if r.get("on", True) is not False else "// ", r.get("k"), r.get("v", "")))
        return "\n".join(lines)

    @classmethod
    def _body_view(cls, body):
        if not isinstance(body, dict):
            return ""
        mode = body.get("mode") or "none"
        if mode == "raw":
            return "[raw · %s]\n%s" % (body.get("lang") or "text", body.get("raw") or "")
        if mode in ("form", "urlenc"):
            return "[%s]\n%s" % ("form-data" if mode == "form" else "x-www-form-urlencoded",
                                  cls._kv_view(body.get(mode)))
        return "[%s]" % mode

    @classmethod
    def request_diff(cls, old_json, new_json):
        """Which parts of a request changed, with before/after text (secrets masked)."""
        try:
            a, b = json.loads(old_json or "{}") or {}, json.loads(new_json or "{}") or {}
        except (TypeError, ValueError):
            return []
        views = (
            ("name", "Name", lambda x: x.get("name") or ""),
            ("method", "Method", lambda x: x.get("method") or ""),
            ("url", "URL", lambda x: x.get("url") or ""),
            ("params", "Params", lambda x: cls._kv_view(x.get("params"))),
            ("headers", "Headers", lambda x: cls._kv_view(x.get("headers"))),
            ("body", "Body", lambda x: cls._body_view(x.get("body"))),
            ("auth", "Authorization", lambda x: cls._auth_view(x.get("auth"))),
            ("preRequest", "Pre-request script", lambda x: x.get("preRequest") or ""),
            ("tests", "Post-response script", lambda x: x.get("tests") or ""),
            ("description", "Documentation", lambda x: x.get("description") or ""),
        )
        out = []
        # Settings: only keys the request already had (the app back-fills defaults into older
        # requests on load, which is not an edit anyone made).
        sa, sb = a.get("settings") or {}, b.get("settings") or {}
        changed = {k: (sa.get(k), sb.get(k)) for k in sa if k in sb and sa.get(k) != sb.get(k)}
        if changed:
            out.append({"field": "settings", "label": "Settings",
                        "before": cls._clip("\n".join("%s: %s" % (k, json.dumps(v[0])) for k, v in sorted(changed.items()))),
                        "after": cls._clip("\n".join("%s: %s" % (k, json.dumps(v[1])) for k, v in sorted(changed.items())))})
        for key, label, view in views:
            before, after = view(a), view(b)
            if before != after:
                out.append({"field": key, "label": label, "before": cls._clip(before), "after": cls._clip(after)})
        return out

    @classmethod
    def meta_diff(cls, old, new, old_name=None, new_name=None):
        old, new = old or {}, new or {}
        views = (
            ("description", "Documentation", lambda m: m.get("description") or ""),
            ("auth", "Authorization", lambda m: cls._auth_view(m.get("auth"))),
            ("preRequest", "Pre-request script", lambda m: m.get("preRequest") or ""),
            ("tests", "Post-response script", lambda m: m.get("tests") or ""),
            ("pinnedEnvs", "Pinned environments", lambda m: "\n".join(m.get("pinnedEnvs") or [])),
            ("defaultEnv", "Default environment", lambda m: m.get("defaultEnv") or ""),
            ("folderDocs", "Folder documentation", lambda m: json.dumps(m.get("folderDocs") or {}, ensure_ascii=False, indent=2, sort_keys=True)),
        )
        out = []
        for key, label, view in views:
            before, after = view(old), view(new)
            if before != after:
                out.append({"field": key, "label": label, "before": cls._clip(before), "after": cls._clip(after)})
        return out

    @staticmethod
    def _detail(fields=None, **extra):
        d = dict(extra)
        if fields is not None:
            d["fields"] = fields
        return json.dumps(d, ensure_ascii=False)

    def _log_collection_changes(self, uid, cols, request_rows, before_reqs, before_cols, before_meta=None):
        """Changelog rows for what a save added / edited / renamed / moved / deleted.
        Edits arrive as many autosaves while someone types, so a 'changed' entry for the same target
        within 10 minutes is merged (first 'before', latest 'after') instead of duplicated."""
        now = now_iso()
        edge = (now_local() - timedelta(minutes=10)).isoformat(timespec="seconds")
        col_ids = {c["id"] for c in cols}
        before_meta = before_meta or {}
        events = []

        def sig(spec_json):
            try:
                x = json.loads(spec_json or "{}") or {}
            except (TypeError, ValueError):
                x = {}
            return {"method": x.get("method") or "", "url": x.get("url") or ""}

        for r in request_rows:
            old = before_reqs.get(r["id"])
            if old is None:
                if r["collection_id"] in before_cols:      # a brand-new collection/import is one event below
                    events.append((r["collection_id"], "added", "request", r["id"], r["name"], self._detail(**sig(r.get("spec")))))
            elif old["collection_id"] != r["collection_id"]:
                events.append((r["collection_id"], "added", "request", r["id"], r["name"],
                               self._detail(note="moved in", **sig(r.get("spec")))))
                events.append((old["collection_id"], "removed", "request", r["id"], old["name"],
                               self._detail(note="moved out", **sig(old.get("spec")))))
            elif (old.get("spec") or "") != (r.get("spec") or "") or old["name"] != r["name"]:
                fields = self.request_diff(old.get("spec"), r.get("spec"))
                if old["name"] != r["name"] and not any(f["field"] == "name" for f in fields):
                    fields.insert(0, {"field": "name", "label": "Name", "before": old["name"], "after": r["name"]})
                if not fields:
                    continue
                only_name = len(fields) == 1 and fields[0]["field"] == "name"
                events.append((r["collection_id"], "renamed" if only_name else "changed", "request", r["id"], r["name"],
                               self._detail(fields, **sig(r.get("spec")))))
        kept = {r["id"] for r in request_rows}
        for rid, old in before_reqs.items():
            if rid not in kept and old["collection_id"] in col_ids:
                events.append((old["collection_id"], "removed", "request", rid, old["name"], self._detail(**sig(old.get("spec")))))
        for c in cols:
            meta_now = {k: c.get(k) for k in COLLECTION_META_KEYS if c.get(k) not in (None, "", [], {})}
            if c["id"] not in before_cols:
                n = sum(1 for r in request_rows if r["collection_id"] == c["id"])
                events.append((c["id"], "created", "collection", c["id"], c.get("name") or "",
                               self._detail(requests=n)))
                continue
            if before_cols.get(c["id"]) != c.get("name"):
                events.append((c["id"], "renamed", "collection", c["id"], c.get("name") or "",
                               self._detail([{"field": "name", "label": "Name", "before": before_cols.get(c["id"]) or "",
                                              "after": c.get("name") or ""}])))
            fields = self.meta_diff(before_meta.get(c["id"]), meta_now)
            if fields:
                events.append((c["id"], "changed", "collection", c["id"], c.get("name") or "", self._detail(fields)))
        for cid, action, ttype, target, name, detail in events[:500]:
            if action in ("changed", "renamed"):
                recent = self.all("SELECT id, detail FROM changelog WHERE user_id = ? AND collection_id = ? AND target_id = ?"
                                  " AND action IN ('changed','renamed') AND created_at >= ? ORDER BY created_at DESC LIMIT 1",
                                  (uid, cid, target, edge))
                if recent:
                    merged = self._merge_detail(recent[0].get("detail"), detail)
                    if merged is None:                      # edited back to how it was: drop the entry
                        self.run("DELETE FROM changelog WHERE id = ?", (recent[0]["id"],))
                        continue
                    fields = json.loads(merged).get("fields") or []
                    act = "renamed" if len(fields) == 1 and fields[0]["field"] == "name" else "changed"
                    self.run("UPDATE changelog SET created_at = ?, target_name = ?, detail = ?, action = ? WHERE id = ?",
                             (now, name, merged, act, recent[0]["id"]))
                    continue
            self.run("INSERT INTO changelog (id, collection_id, version_id, action, target_type, target_id, target_name,"
                     " detail, user_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
                     (uuid.uuid4().hex, cid, None, action, ttype, target, name, detail, uid, now))

    @staticmethod
    def _merge_detail(old_detail, new_detail):
        try:
            old = json.loads(old_detail or "{}") or {}
        except (TypeError, ValueError):
            old = {}
        new = json.loads(new_detail or "{}") or {}
        by = {f["field"]: dict(f) for f in old.get("fields") or [] if isinstance(f, dict)}
        for f in new.get("fields") or []:
            if f["field"] in by:
                by[f["field"]]["after"] = f["after"]
            else:
                by[f["field"]] = dict(f)
        order = [f["field"] for f in old.get("fields") or [] if isinstance(f, dict)] + \
                [f["field"] for f in new.get("fields") or [] if f["field"] not in {x.get("field") for x in old.get("fields") or []}]
        fields = [by[k] for k in order if k in by and by[k].get("before") != by[k].get("after")]
        if not fields:
            return None
        merged = dict(new)
        merged["fields"] = fields
        return json.dumps(merged, ensure_ascii=False)

    @staticmethod
    def _parse_detail(detail):
        if not detail:
            return {}
        try:
            d = json.loads(detail)
            return d if isinstance(d, dict) else {"note": str(detail)}
        except (TypeError, ValueError):
            return {"note": str(detail)}

    def collection_changelog(self, cid, uid, limit=50, before=None, action=None, q=None):
        limit = max(1, min(int(limit or 50), 200))
        where, args = ["collection_id = ?", "user_id = ?"], [cid, uid]
        if before:
            where.append("created_at < ?"); args.append(before)
        if action and action != "all":
            acts = {"edited": ("changed",), "added": ("added", "created"), "deleted": ("removed",),
                    "renamed": ("renamed",)}.get(action, (action,))
            where.append("action IN (%s)" % ",".join("?" * len(acts))); args += list(acts)
        if q:
            where.append("lower(target_name) LIKE ? ESCAPE '!'")
            args.append("%" + str(q).lower().replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%")
        rows = self.all("SELECT id, action, target_type, target_id, target_name, detail, user_id, created_at FROM changelog"
                        " WHERE " + " AND ".join(where) + " ORDER BY created_at DESC LIMIT ?", tuple(args) + (limit + 1,))
        users = {u["id"]: (u.get("display_name") or u.get("username") or "") for u in
                 self.all("SELECT id, username, display_name FROM users")}
        has_more = len(rows) > limit
        rows = rows[:limit]
        for ch in rows:
            ch["user"] = users.get(ch.pop("user_id", None), "")
            ch["detail"] = self._parse_detail(ch.get("detail"))
        total = self.all("SELECT COUNT(*) AS n FROM changelog WHERE collection_id = ? AND user_id = ?", (cid, uid))
        counts = {"edited": 0, "added": 0, "renamed": 0, "deleted": 0, "other": 0}
        for r in self.all("SELECT action, COUNT(*) AS n FROM changelog WHERE collection_id = ? AND user_id = ? GROUP BY action",
                          (cid, uid)):
            key = {"changed": "edited", "added": "added", "created": "added", "renamed": "renamed",
                   "removed": "deleted"}.get(r.get("action"), "other")
            counts[key] += int(r.get("n") or 0)
        people = sorted({ch.get("user") for ch in rows if ch.get("user")})
        return {"changes": rows, "hasMore": has_more, "next": rows[-1]["created_at"] if has_more and rows else None,
                "total": int(total[0]["n"] or 0) if total else 0, "counts": counts, "people": people}

    def collection_overview(self, cid, uid):
        def count(sql, args):
            rows = self.all(sql, args)
            return int(rows[0]["n"] or 0) if rows else 0
        users = {u["id"]: (u.get("display_name") or u.get("username") or "") for u in
                 self.all("SELECT id, username, display_name FROM users")}
        changes = self.all("SELECT id, action, target_type, target_id, target_name, detail, user_id, created_at FROM changelog"
                           " WHERE collection_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 12", (cid, uid))
        for ch in changes:
            ch["user"] = users.get(ch.pop("user_id", None), "")
            ch["detail"] = self._parse_detail(ch.get("detail"))
        updated = self.all("SELECT updated_at FROM collections WHERE id = ? AND user_id = ?", (cid, uid))
        first = self.all("SELECT MIN(created_at) AS t FROM changelog WHERE collection_id = ? AND user_id = ?", (cid, uid))
        return {
            "requests": count("SELECT COUNT(*) AS n FROM requests WHERE collection_id = ? AND user_id = ?", (cid, uid)),
            "folders": count("SELECT COUNT(*) AS n FROM folders WHERE collection_id = ? AND user_id = ?", (cid, uid)),
            "runs": count("SELECT COUNT(*) AS n FROM runs WHERE collection_id = ? AND user_id = ?", (cid, uid)),
            "updatedAt": updated[0]["updated_at"] if updated else None,
            "firstSeen": first[0]["t"] if first else None,
            "changes": changes,
            "monitors": self.all("SELECT id, name, interval_seconds, enabled, last_run_at, next_run_at, last_status"
                                 " FROM monitors WHERE collection_id = ? AND user_id = ? ORDER BY name", (cid, uid)),
            "mocks": self.all("SELECT id, name, method, path, status FROM mocks WHERE collection_id = ? AND user_id = ?"
                              " ORDER BY path", (cid, uid)),
            "owner": users.get(uid, ""),
        }

    def save_workspace(self, data, user_id=None, warnings=None, result=None):
        # The whole save is one atomic unit, and a save whose seq is not newer than
        # the last one applied is a stale write that must not overwrite newer data.
        # *warnings* (optional list) collects non-fatal problems such as request
        # credentials the OS vault could not store; the rest is still saved.
        uid = user_id if user_id is not None else current_user_id()
        seq = data.get("seq") if isinstance(data, dict) else None
        # V112: seq orders the saves of ONE page. Two windows of the same user are told apart by their page id —
        # shared, a slow save from one window was refused ("stale") because the other had saved later, and its
        # changes were simply dropped. Windows are kept apart by the workspace revision (baseRev) instead.
        page = str(data.get("page") or "")[:64] if isinstance(data, dict) else ""
        seq_key = "%s|%s" % (uid, page) if page else uid
        merged = False
        original = data
        with self._workspace_lock:
            # Every user's client counts its own sequence from 1, so this guard has
            # to be per user too — shared as a single number, Bob's very first save
            # (seq=1) looked "stale" the moment Alice had already reached seq=1 and
            # was silently dropped.
            if seq is not None and seq <= self.last_saved_seq.get(seq_key, -1):
                return "stale"
            if isinstance(data, dict) and data.get("uiOnly"):
                # V109: the page sends only its UI state when its collections / environments are exactly what
                # its previous successful save stored (opening a request, switching tabs, resizing, typing in an
                # unsaved tab…). Same result as a full save of unchanged data, without re-securing, diffing and
                # re-writing every request row.
                ui = data.get("ui")
                if ui is not None:
                    ui = self._merge_window_tabs(uid, ui, page)                # V113
                    secured = _secure_workspace_payload({"ui": ui}, uid, warnings)
                    raw = json.dumps(secured.get("ui"))
                    stamp = now_iso()
                    self.run("INSERT INTO workspace_settings (name, value, user_id, updated_at)"
                             " VALUES (?, ?, ?, ?)"
                             " ON CONFLICT (name) DO UPDATE SET value = ?, updated_at = ?",
                             ("ui:" + uid, raw, uid, stamp, raw, stamp))
                if seq is not None:
                    self.last_saved_seq[seq_key] = seq
                return "ui"
            base = data.get("baseRev") if isinstance(data, dict) else None
            if base is not None:
                current = self.workspace_rev(uid)
                try:
                    base = int(base)
                except (TypeError, ValueError):
                    base = -1
                if base != current:
                    if data.get("unload") and uid == current_user_id():
                        # V112: the last save of a page that is closing — nobody will read a refusal, so keep
                        # both: everything stored stays, the page's items are written on top (never deletes)
                        from .services.workspace_merge import union_merge
                        data = union_merge(data, self.load_workspace())
                        merged = True
                    else:
                        if result is not None:
                            result["rev"] = current
                        return "conflict"
            if isinstance(data, dict) and isinstance(data.get("colDelta"), dict):
                # V114: the page sent only the collections that changed since revision baseRev (= the current one,
                # checked just above); the others are taken from the stored workspace, then the save goes on as a
                # full one. Anything that does not fit (no revision, an unknown collection) → the page sends all.
                data = self._expand_collection_delta(uid, data, base, merged)
                if data is None:
                    return "needFull"
            original = data                                   # V113: the page's own version (before the vault step)
            if isinstance(data, dict) and not data.get("_noHistory") and uid == current_user_id():
                self._maybe_restore_point(uid, data)
            # Secure only after stale-write rejection. On Windows this prevents an
            # older concurrent save from performing expensive DPAPI work that can
            # never be committed. The workspace lock also guarantees one secret
            # batch + DB transaction per user-save path at a time.
            memo = self._secure_memo(uid)
            data = _secure_workspace_payload(data, uid, warnings, memo=memo)
            cols = data.get("collections") or []
            stamp = now_iso()                                        # V114: one clock read per save, not per row

            folder_rows, request_rows = [], []

            def walk(items, col_id, folder_id):
                for pos, it in enumerate(items or []):
                    spec = dict(it.get("req") or {})
                    is_folder = bool(it.get("folder") or
                                     ("method" not in spec and "url" not in spec))
                    if is_folder:
                        folder_rows.append({
                            "id": it["id"], "collection_id": col_id, "parent_id": folder_id,
                            "name": it.get("name", "Folder"), "position": pos,
                            "is_open": 0 if it.get("open") is False else 1,
                            "user_id": uid, "updated_at": stamp})
                        walk(it.get("items"), col_id, it["id"])
                    else:
                        hit = memo.get("request:" + str(it["id"]))
                        if hit is not None and hit[1] is it.get("req"):
                            if hit[2][0] is None:
                                hit[2][0] = json.dumps(spec)
                            spec_json = hit[2][0]                  # V114: serialised once per version
                        else:
                            spec_json = json.dumps(spec)
                        request_rows.append({
                            "id": it["id"], "collection_id": col_id, "folder_id": folder_id,
                            "name": it.get("name", ""), "position": pos,
                            "method": spec.get("method"), "url": spec.get("url"),
                            "spec": spec_json, "user_id": uid, "updated_at": stamp})

            for c in cols:
                walk(c.get("items"), c["id"], None)

            keep_cols = [c["id"] for c in cols]
            keep_folders = [f["id"] for f in folder_rows]
            keep_requests = [r["id"] for r in request_rows]
            # V12 "Recent changes": what this save adds/changes/removes, per collection.
            prev = self._saved_rows(uid)                       # V114: rows of the previous save, when still exact
            try:
                before_reqs = prev["reqs"] if "reqs" in prev else {r["id"]: r for r in self.all_fresh(
                    "SELECT id, collection_id, folder_id, name, position, method, url, spec FROM requests"
                    " WHERE user_id = ?", (uid,))}
                if "cols" in prev:
                    col_rows = prev["cols"]
                else:
                    try:
                        col_rows = self.all("SELECT id, name, position, meta FROM collections WHERE user_id = ?", (uid,))
                    except Exception:                          # noqa: BLE001 — not migrated yet
                        col_rows = self.all("SELECT id, name, position FROM collections WHERE user_id = ?", (uid,))
                before_cols = {r["id"]: r["name"] for r in col_rows}
                before_meta = {}
                for r in col_rows:
                    try:
                        before_meta[r["id"]] = json.loads(r.get("meta") or "{}") or {}
                    except (TypeError, ValueError):
                        before_meta[r["id"]] = {}
            except Exception:                                  # noqa: BLE001
                before_reqs, before_cols, before_meta = None, None, None
                col_rows = None
            try:
                before_folders = prev["folders"] if "folders" in prev else {r["id"]: r for r in self.all_fresh(
                    "SELECT id, collection_id, parent_id, name, position, is_open FROM folders WHERE user_id = ?",
                    (uid,))}
            except Exception:                                  # noqa: BLE001
                before_folders = None

            # Parents must exist before their children, so folders are written one
            # depth at a time; within a level a single batch is enough.
            depth = {}
            by_id = {f["id"]: f for f in folder_rows}

            def folder_depth(fid):
                if fid in depth:
                    return depth[fid]
                row = by_id.get(fid)
                depth[fid] = 0 if not row or not row["parent_id"] else folder_depth(row["parent_id"]) + 1
                return depth[fid]

            by_depth = {}
            for f in folder_rows:
                by_depth.setdefault(folder_depth(f["id"]), []).append(f)

            # Delete children first, then parents: a folder that lost its last child
            # still has to survive, and cascades must not remove rows we are about to
            # write back. One transaction, so a half-written tree is never visible.
            # Every delete and every prune is scoped to `uid` — otherwise one user
            # saving their workspace would also strip everyone else's collections,
            # environments and responses out from under them.
            # V114: a save rewrote every row of the workspace — 6 000 requests for a one-letter rename, ~0.5 s and
            # a cache copy per row. Rows identical to what is stored are left alone now, and the "delete what is
            # gone" statements run only when something is gone. The result in the database is the same.
            col_rows_new = [{"id": c["id"], "name": c.get("name", ""), "position": i, "user_id": uid, "updated_at": stamp}
                            for i, c in enumerate(cols)]
            before_col_rows = {r["id"]: r for r in col_rows} if col_rows is not None else None
            col_changed = _changed_rows(col_rows_new, before_col_rows, ("name", "position"))
            req_changed = _changed_rows(request_rows, before_reqs,
                                        ("collection_id", "folder_id", "name", "position", "method", "url", "spec"))
            changed_folder_ids = {f["id"] for f in _changed_rows(folder_rows, before_folders,
                                  ("collection_id", "parent_id", "name", "position", "is_open"))}
            gone_reqs = before_reqs is None or bool(set(before_reqs) - set(keep_requests))
            gone_folders = before_folders is None or bool(set(before_folders) - set(keep_folders))
            gone_cols = before_col_rows is None or bool(set(before_col_rows) - set(keep_cols))
            with self.transaction():
                if gone_reqs:
                    if keep_requests:
                        marks = ",".join("?" * len(keep_requests))
                        self.run("DELETE FROM responses WHERE user_id = ? AND request_id IS NOT NULL "
                                 "AND request_id NOT IN (%s)" % marks, [uid] + keep_requests)
                    else:
                        self.run("DELETE FROM responses WHERE user_id = ? AND request_id IS NOT NULL",
                                 (uid,))
                    self.prune("requests", keep_requests, uid)
                if gone_folders:
                    self.prune("folders", keep_folders, uid)
                if gone_cols:
                    self.prune("collections", keep_cols, uid)

                self.upsert_many("collections", "id", col_changed)
                for level in sorted(by_depth):
                    self.upsert_many("folders", "id", [f for f in by_depth[level] if f["id"] in changed_folder_ids])
                self.upsert_many("requests", "id", req_changed)
            col_changed_ids = {r["id"] for r in col_changed}
            new_meta, meta_ok = {}, True
            for c in cols:
                meta = {k: c.get(k) for k in COLLECTION_META_KEYS if c.get(k) not in (None, "", [], {})}
                new_meta[c["id"]] = json.dumps(meta, ensure_ascii=False)
                if before_meta is not None and c["id"] in before_meta and c["id"] not in col_changed_ids \
                        and _same_json(before_meta.get(c["id"]) or {}, meta):
                    continue                                   # V114: unchanged collection settings
                try:
                    self.run("UPDATE collections SET meta = ? WHERE id = ? AND user_id = ?",
                             (new_meta[c["id"]], c["id"], uid))
                except Exception:                              # noqa: BLE001 — not migrated yet
                    meta_ok = False
                    break
            if before_reqs is not None:
                try:
                    self._log_collection_changes(uid, cols, request_rows, before_reqs, before_cols, before_meta)
                except Exception as exc:                       # noqa: BLE001
                    print("could not record collection changes:", exc)

            keep_metadata, metadata_rows = [], []
            script_rows, setting_rows, keep_scripts = [], [], []

            def metadata_walk(items):
                for it in items or []:
                    spec = it.get("req") or {}
                    is_folder = bool(it.get("folder") or
                                     ("method" not in spec and "url" not in spec))
                    if is_folder:
                        metadata_walk(it.get("items"))
                        continue
                    # Scripts and settings live in the request JSON, and are mirrored
                    # into their own tables so they can be queried and reported on.
                    for kind, code in (("pre-request", spec.get("preRequest") or ""),
                                       ("post-response", spec.get("tests") or "")):
                        if code.strip():
                            keep_scripts.append(it["id"])
                            script_rows.append({"id": "%s-%s" % (it["id"], kind),
                                                "request_id": it["id"], "kind": kind,
                                                "code": code, "enabled": 1,
                                                "user_id": uid, "updated_at": stamp})
                    cfg = spec.get("settings") or {}
                    if cfg:
                        setting_rows.append({
                            "request_id": it["id"],
                            "http_version": str(cfg.get("httpVersion") or "auto"),
                            "verify_ssl": 0 if cfg.get("verifySsl") is False else 1,
                            "follow_redirects": 0 if cfg.get("followRedirects") is False else 1,
                            "follow_original_method": 1 if cfg.get("followOriginalMethod") else 0,
                            "follow_authorization": 1 if cfg.get("followAuthorization") else 0,
                            "remove_referer": 1 if cfg.get("removeReferer") else 0,
                            "encode_url": 0 if cfg.get("encodeUrl") is False else 1,
                            "max_redirects": int(cfg.get("maxRedirects") or 10),
                            "disabled_protocols": str(cfg.get("disabledProtocols") or ""),
                            "cipher_suites": str(cfg.get("cipherSuites") or ""),
                            "timeout_seconds": int(cfg.get("timeoutSeconds") or 60),
                            "minimum_tls_version": str(cfg.get("minimumTlsVersion") or ""),
                            "custom_ca_path": str(cfg.get("customCaPath") or ""),
                            "client_cert_path": str(cfg.get("clientCertPath") or ""),
                            "client_key_path": str(cfg.get("clientKeyPath") or ""),
                            "proxy_url": str(cfg.get("proxyUrl") or ""),
                            "max_response_bytes": int(cfg.get("maxResponseBytes") or 5242880),
                            "user_id": uid, "updated_at": stamp})
                    if True:
                        meta = it.get("metadata") or {}
                        if not meta:
                            continue
                        keep_metadata.append(it["id"])
                        tags = meta.get("tags") or []
                        if isinstance(tags, str):
                            tags = [x.strip() for x in tags.split(",") if x.strip()]
                        tags = [str(x).strip() for x in tags if str(x).strip()]
                        metadata_rows.append({
                            "request_id": it["id"],
                            "description": str(meta.get("description") or ""),
                            "tags": json.dumps(tags),
                            "schema_url": str(meta.get("schemaUrl") or ""),
                            "user_id": uid, "updated_at": stamp})

            # The metadata, environment and UI writes below were indented into
            # metadata_walk, which nothing outside itself ever called — so open tabs,
            # environments and panel state were never written at all.
            for c in cols:
                metadata_walk(c.get("items"))
            # V114: the mirror tables get the same treatment — only rows that differ are written, and the
            # "delete the rest" statements run only when a row really has to go
            before_md = prev["md"] if "md" in prev else self._user_rows("request_metadata", "request_id", uid)
            before_sc = prev["sc"] if "sc" in prev else self._user_rows("scripts", "id", uid)
            before_st = prev["st"] if "st" in prev else self._user_rows("request_settings", "request_id", uid)
            self.upsert_many("request_metadata", "request_id", _changed_rows(metadata_rows, before_md, key="request_id"))
            self.upsert_many("scripts", "id", _changed_rows(script_rows, before_sc))
            self.upsert_many("request_settings", "request_id", _changed_rows(setting_rows, before_st, key="request_id"))
            keep_script_set = set(keep_scripts)
            if before_sc is None or any(r.get("request_id") not in keep_script_set for r in before_sc.values()):
                if keep_scripts:
                    marks = ",".join("?" * len(keep_scripts))
                    self.run("DELETE FROM scripts WHERE user_id = ? AND request_id NOT IN (%s)" % marks,
                             [uid] + keep_scripts)
                else:
                    self.run("DELETE FROM scripts WHERE user_id = ?", (uid,))
            if before_md is None or set(before_md) - set(keep_metadata):
                if keep_metadata:
                    marks = ",".join("?" * len(keep_metadata))
                    self.run("DELETE FROM request_metadata WHERE user_id = ? AND request_id NOT IN (%s)"
                             % marks, [uid] + keep_metadata)
                else:
                    self.run("DELETE FROM request_metadata WHERE user_id = ?", (uid,))

            envs = data.get("envs")
            if envs is not None:
                # `name` is the table's primary key, same story as workspace_settings
                # above: composing the user in avoids two users who both have an
                # environment called "UAT" fighting over one row.
                env_rows = [{"name": uid + ":" + name, "vars": json.dumps(vars_),
                             "active": 1 if name == data.get("env") else 0, "user_id": uid}
                            for name, vars_ in envs.items()]
                before_env = prev["env"] if "env" in prev else self._user_rows("environments", "name", uid)
                if before_env is None or set(before_env) != {r["name"] for r in env_rows} \
                        or _changed_rows(env_rows, before_env, key="name"):    # V114: untouched → nothing to write
                    self.run("DELETE FROM environments WHERE user_id = ?", (uid,))
                    self.upsert_many("environments", "name", env_rows)
            ui = data.get("ui")
            if ui is not None:
                ui = self._merge_window_tabs(uid, ui, page)                    # V113: other windows' tabs stay
                # `name` is the table's primary key, so each user's row needs a key
                # of its own — composing it with their id avoids having to migrate
                # the primary key to a composite one on a table that may already
                # exist with rows in it.
                raw_ui = json.dumps(ui)
                if raw_ui != self._stored_ui_raw(uid):                         # V114: same UI → no write
                    self.run("INSERT INTO workspace_settings (name, value, user_id, updated_at)"
                             " VALUES (?, ?, ?, ?)"
                             " ON CONFLICT (name) DO UPDATE SET value = ?, updated_at = ?",
                             ("ui:" + uid, raw_ui, uid, stamp, raw_ui, stamp))
            if seq is not None:
                self.last_saved_seq[seq_key] = seq
            rev = self._bump_workspace_rev(uid)
            if result is not None:
                result["rev"] = rev
            # V114: what the database now holds for this user, for the next save to compare against
            snap = {"reqs": {r["id"]: r for r in request_rows}, "folders": {f["id"]: f for f in folder_rows},
                    "md": {r["request_id"]: r for r in metadata_rows}, "sc": {r["id"]: r for r in script_rows},
                    "st": {r["request_id"]: r for r in setting_rows}}
            if meta_ok and col_rows is not None:
                snap["cols"] = [dict(r, meta=new_meta.get(r["id"], "{}")) for r in col_rows_new]
            if envs is not None:
                snap["env"] = {r["name"]: r for r in env_rows}
            elif "env" in prev:
                snap["env"] = prev["env"]
            self._remember_saved_rows(uid, snap)
            # V113: the version other windows compare with — packed by the background warm-up (V114) when there
            # is one, here otherwise
            keep = not merged and base is not None
            if not self._warm_workspace_later(uid, rev if keep else None, original if keep else None) and keep:
                self.rev_cache.put(uid, rev, original)
            return "merged" if merged else None


    # ---- V113: open tabs of several windows ------------------------------------------------------- #
    WINDOW_TAB_DAYS = 14
    WINDOW_TAB_KEEP = 40

    def _secure_memo(self, uid):
        """V114: per-user memory of the secure step (see _secure_workspace_payload); forgotten when anything
        else wrote to or deleted from the vault, and kept for the 6 most recent users only."""
        with self._ws_built_lock:
            memos = self.__dict__.setdefault("_secure_memos", collections.OrderedDict())
            memo = memos.get(uid)
            if memo is None or memo.get("__vault__") != VAULT_GENERATION[0]:
                memo = memos[uid] = {}
            memos.move_to_end(uid)
            while len(memos) > self.WORKSPACE_CACHE_USERS:
                memos.popitem(last=False)
            return memo

    def _expand_collection_delta(self, uid, data, base, merged):
        delta_ = data.get("colDelta") or {}
        order, changed = delta_.get("order"), delta_.get("changed")
        if base is None or merged or not isinstance(order, list) or not isinstance(changed, list) or uid != current_user_id():
            return None
        stored = {c.get("id"): c for c in (self.load_workspace(shared=True).get("collections") or []) if isinstance(c, dict)}
        sent = {c.get("id"): c for c in changed if isinstance(c, dict)}
        cols = []
        for cid in order:
            c = sent.get(cid) if cid in sent else stored.get(cid)
            if c is None:
                return None
            cols.append(c)
        out = {k: v for k, v in data.items() if k != "colDelta"}
        out["collections"] = cols
        return out

    def _user_rows(self, table, key, uid):
        """{key: row} of everything *uid* has in *table*; None when the table cannot be read (not migrated)."""
        try:
            return {r[key]: r for r in self.all_fresh("SELECT * FROM %s WHERE user_id = ?" % table, (uid,))}
        except Exception:                                      # noqa: BLE001
            return None

    def _stored_ui_raw(self, uid):
        try:
            rows = self.all("SELECT value FROM workspace_settings WHERE name = ?", ("ui:" + uid,))
            return rows[0]["value"] if rows else None
        except Exception:                                      # noqa: BLE001
            return None

    def _stored_ui(self, uid):
        try:
            rows = self.all("SELECT value FROM workspace_settings WHERE name = ?", ("ui:" + uid,))
            old = json.loads(rows[0]["value"]) if rows and rows[0].get("value") else {}
        except Exception:                                      # noqa: BLE001
            old = {}
        return old if isinstance(old, dict) else {}

    def _merge_window_tabs(self, uid, ui, page, old=None):
        """Each window saves its own open tabs. Replacing the stored list with one window's tabs dropped the
        tabs — unsaved drafts included — of every other window, so after closing one window and pressing F5 in
        another they were gone. Now a window replaces only the tabs it owns (tagged with its page id); the
        others stay, for 14 days at most, and a newly opened window restores all of them."""
        if not page or not isinstance(ui, dict) or not isinstance(ui.get("tabs"), list):
            return ui
        old = self._stored_ui(uid) if old is None else old
        now = time.time()
        mine, ids = [], set()
        for t in ui["tabs"]:
            if isinstance(t, dict):
                t = dict(t); t["_page"] = page; t["_seen"] = now
                mine.append(t); ids.add(t.get("id"))
        others = []
        for t in old.get("tabs") or []:
            if not isinstance(t, dict):
                continue
            owner = t.get("_page")
            if not owner or owner == page or t.get("id") in ids:
                continue                                  # this window's own (closed here), or untagged (older)
            try:
                if now - float(t.get("_seen") or 0) > self.WINDOW_TAB_DAYS * 86400:
                    continue
            except (TypeError, ValueError):
                continue
            others.append(t)
        out = dict(ui)
        out["tabs"] = mine + others[-self.WINDOW_TAB_KEEP:]
        return out

    def _merge_fast_ui(self, uid, ui, page=None):
        """The write-behind patch sends a *compact* tab list (id, kind, view state). Writing it as-is
        replaced the stored tabs and dropped everything else — a collection / flow / runner tab lost its
        collectionId / flowId / runId and an unsaved request tab lost its request — so F5 brought back
        empty tabs. Merge each compact tab onto the stored tab with the same id instead."""
        old = self._stored_ui(uid)
        merged = dict(old)
        merged.update({k: v for k, v in ui.items() if k != "tabs"})
        if isinstance(ui.get("tabs"), list):
            by_id = {t.get("id"): t for t in (old.get("tabs") or []) if isinstance(t, dict) and t.get("id")}
            tabs = []
            for t in ui["tabs"]:
                if not isinstance(t, dict):
                    continue
                prev = by_id.get(t.get("id")) or {}
                tab = dict(prev)
                if t.get("savedId") and "req" not in t:
                    # a saved request tab is restored from its request row, which the same patch keeps
                    # current — a stale copy of the tab's request must not win over it
                    tab.pop("req", None); tab.pop("metadata", None)
                tab.update({k: v for k, v in t.items() if v is not None})
                tabs.append(tab)
            merged["tabs"] = tabs
            merged = self._merge_window_tabs(uid, merged, page, old)      # V113: other windows' tabs stay
        return merged

    def patch_workspace_fast(self, payload, user_id=None):
        """Fast, non-destructive workspace patch path used by the UI write-behind queue.

        It intentionally updates only rows named by the client and never prunes collections,
        folders, requests or environments. Full save_workspace() remains the canonical fallback.
        """
        uid = user_id if user_id is not None else current_user_id()
        if not isinstance(payload, dict):
            return {"ok": False, "error": "Invalid patch payload"}
        updated = []
        data_changed = False
        with self._workspace_lock:
            rev_before = self.workspace_rev(uid)
            with self.transaction():
                if isinstance(payload.get("ui"), dict):
                    ui = self._merge_fast_ui(uid, payload["ui"], str(payload.get("page") or "")[:64])
                    # V112: an unsaved tab's credentials go to the vault here too (they were written as plain text)
                    ui = _secure_workspace_payload({"ui": ui}, uid).get("ui") or ui
                    now = now_iso()
                    raw = json.dumps(ui)
                    self.run("INSERT INTO workspace_settings (name, value, user_id, updated_at)"
                             " VALUES (?, ?, ?, ?)"
                             " ON CONFLICT (name) DO UPDATE SET value = ?, updated_at = ?",
                             ("ui:" + uid, raw, uid, now, raw, now))
                    updated.append("ui")

                req = payload.get("request")
                if isinstance(req, dict) and req.get("id") and isinstance(req.get("spec"), dict):
                    rid = str(req["id"])
                    rows = self.all("SELECT id, spec FROM requests WHERE id = ? AND user_id = ?", (rid, uid))
                    if rows:
                        # V112: secrets to the vault (were stored as plain text by this path)
                        holder = {"collections": [{"id": "patch", "items": [{"id": rid, "req": req["spec"]}]}]}
                        spec = _secure_workspace_payload(holder, uid)["collections"][0]["items"][0]["req"]
                        if json.dumps(spec, sort_keys=True) != json.dumps(json.loads(rows[0]["spec"] or "{}"), sort_keys=True):
                            data_changed = True
                        now = now_iso()
                        self.run("UPDATE requests SET name = ?, method = ?, url = ?, spec = ?, updated_at = ?"
                                 " WHERE id = ? AND user_id = ?",
                                 (str(req.get("name") or spec.get("name") or ""),
                                  spec.get("method"), spec.get("url"), json.dumps(spec), now, rid, uid))
                        updated.append("request:" + rid)

                env = payload.get("environment")
                if isinstance(env, dict) and env.get("name") and isinstance(env.get("vars"), list):
                    name = str(env["name"])
                    key = uid + ":" + name
                    old = self.all("SELECT vars, active FROM environments WHERE name = ?", (key,))
                    if not old or old[0]["vars"] != json.dumps(env["vars"]) or bool(old[0]["active"]) != bool(env.get("active")):
                        data_changed = True
                    self.run("INSERT INTO environments (name, vars, active, user_id) VALUES (?, ?, ?, ?)"
                             " ON CONFLICT (name) DO UPDATE SET vars = ?, active = ?",
                             (key, json.dumps(env["vars"]), 1 if env.get("active") else 0, uid,
                              json.dumps(env["vars"]), 1 if env.get("active") else 0))
                    if env.get("active"):
                        # V112: one active environment — the others used to stay active as well, and which one
                        # came back after F5 depended on their names
                        self.run("UPDATE environments SET active = 0 WHERE user_id = ? AND name <> ?", (uid, key))
                    updated.append("environment:" + name)
            out = {"ok": True, "updated": updated, "rev": rev_before}
            if data_changed:
                # V112: other windows must see it, and a page whose own patch this was may simply move on
                out["rev"] = self._bump_workspace_rev(uid)
                try:
                    out["fastForward"] = int(payload.get("baseRev")) == rev_before
                except (TypeError, ValueError):
                    out["fastForward"] = False
        return out

    # ---- responses -------------------------------------------------------- #
    def save_response(self, payload, user_id=None):
        """Store one response. 'last' overwrites itself, 'example' adds a new row."""
        uid = user_id if user_id is not None else current_user_id()
        request_id = payload.get("requestId") or None
        kind = "example" if payload.get("kind") == "example" else "last"
        rid = ("last-" + request_id) if (kind == "last" and request_id) else uuid.uuid4().hex
        row = {
            "id": rid, "request_id": request_id, "user_id": uid,
            "collection_id": payload.get("collectionId"),
            "kind": kind, "name": payload.get("name") or ("Last response" if kind == "last"
                                                          else "Example"),
            "method": payload.get("method"), "url": payload.get("url"),
            "status": payload.get("status") or 0,
            "status_text": payload.get("statusText") or "",
            "time_ms": payload.get("time") or 0,
            "size_bytes": payload.get("size") or len((payload.get("body") or "").encode()),
            "req_headers": json.dumps(payload.get("reqHeaders") or {}),
            "req_body": (payload.get("reqBody") or "")[:MAX_STORED_BODY],
            "res_headers": json.dumps(payload.get("headers") or {}),
            "res_body": (payload.get("body") or "")[:MAX_STORED_RESPONSE_BODY],
            "error": payload.get("error"), "created_at": now_iso(),
        }
        self.upsert("responses", "id", row)
        return {"id": rid, "kind": kind, "name": row["name"], "status": row["status"],
                "time_ms": row["time_ms"], "created_at": row["created_at"]}

    def get_response(self, rid, user_id=None):
        uid = user_id if user_id is not None else current_user_id()
        rows = self.all("SELECT id, request_id, collection_id, kind, name, method, url, status, status_text, time_ms, size_bytes, req_headers, req_body, res_headers, res_body, error, created_at FROM responses WHERE id = ? AND user_id = ?", (rid, uid))
        if not rows:
            return None
        r = rows[0]
        return {"id": r["id"], "requestId": r["request_id"], "kind": r["kind"],
                "name": r["name"], "method": r["method"], "url": r["url"],
                "status": r["status"], "statusText": r["status_text"] or "",
                "time": r["time_ms"], "size": r["size_bytes"],
                "reqHeaders": json.loads(r["req_headers"] or "{}"),
                "reqBody": r["req_body"] or "",
                "headers": json.loads(r["res_headers"] or "{}"),
                "body": r["res_body"] or "", "error": r["error"],
                "truncated": _stored_body_truncated(r["res_body"], r["size_bytes"]),
                "createdAt": r["created_at"]}

    def response_index(self, user_id=None):
        """Metadata only — enough for the sidebar, without dragging bodies around."""
        uid = user_id if user_id is not None else current_user_id()
        out = {}
        for r in self.all("SELECT id, request_id, kind, name, status, time_ms, created_at "
                          "FROM responses WHERE user_id = ? ORDER BY created_at", (uid,)):
            if not r["request_id"]:
                continue
            slot = out.setdefault(r["request_id"], {"last": None, "examples": []})
            entry = {"id": r["id"], "name": r["name"], "status": r["status"],
                     "time": r["time_ms"], "createdAt": r["created_at"]}
            if r["kind"] == "example":
                slot["examples"].append(entry)
            else:
                slot["last"] = entry
        return out

    def delete_response(self, rid, user_id=None):
        uid = user_id if user_id is not None else current_user_id()
        self.run("DELETE FROM responses WHERE id = ? AND user_id = ?", (rid, uid))

    def prune(self, table, keep, user_id=None):
        """Delete everything THIS USER owns in `table` except the ids just sent.
        Without the user filter this would also delete every other account's rows
        whose id simply was not in this one user's keep-list — on every save."""
        uid = user_id if user_id is not None else current_user_id()
        if keep:
            marks = ",".join("?" * len(keep))
            self.run("DELETE FROM %s WHERE user_id = ? AND id NOT IN (%s)" % (table, marks),
                     [uid] + list(keep))
        else:
            self.run("DELETE FROM %s WHERE user_id = ?" % table, (uid,))

    def upsert(self, table, key, row):
        cache_key, had, old, _ = self._cache_snapshot(table, row[key], row.get("user_id"))
        cache_ok = self.cache.set(cache_key, dict(row))
        tx_undo = self._tx_undo_list()
        if cache_ok and tx_undo is not None:
            tx_undo.append((cache_key, had, old))
        sql, params = self._upsert_sql(table, key, row)
        try:
            self.run(sql, params, cache_managed=True)
        except Exception:
            if cache_ok:
                self._cache_restore(cache_key, had, old)
            raise

    def _upsert_sql(self, table, key, row):
        cols = list(row)
        marks = ",".join("?" * len(cols))
        sets = ",".join("%s = ?" % c for c in cols if c != key)
        sql = ("INSERT INTO %s (%s) VALUES (%s) ON CONFLICT (%s) DO UPDATE SET %s"
               % (table, ",".join(cols), marks, key, sets))
        params = [row[c] for c in cols] + [row[c] for c in cols if c != key]
        return sql, params

    def upsert_many(self, table, key, rows):
        """Every row shares one prepared statement, so a big collection saves in
        one round trip per table instead of one per node."""
        rows = list(rows)
        if not rows:
            return
        undo = []
        for r in rows:
            cache_key, had, old, _ = self._cache_snapshot(table, r[key], r.get("user_id"))
            if self.cache.set(cache_key, dict(r)):
                undo.append((cache_key, had, old))
                tx_undo = self._tx_undo_list()
                if tx_undo is not None:
                    tx_undo.append((cache_key, had, old))
        cols = list(rows[0])
        sql, _ = self._upsert_sql(table, key, rows[0])
        try:
            self.run_many(sql, [[r[c] for c in cols] + [r[c] for c in cols if c != key]
                                for r in rows], cache_managed=True)
        except Exception:
            for cache_key, had, old in reversed(undo):
                self._cache_restore(cache_key, had, old)
            raise

    # ---- history and runs ------------------------------------------------ #
    def add_history(self, spec, res, user_id=None):
        uid = user_id if user_id is not None else current_user_id()
        hid = uuid.uuid4().hex
        self.run("INSERT INTO history (id, method, url, status, time_ms, req_headers, req_body,"
                 " res_headers, res_body, user_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                 (hid, spec.get("method"), spec.get("url"),
                  res.get("status", 0), res.get("time", 0),
                  json.dumps(spec.get("headers") or {}), (spec.get("raw") or "")[:MAX_STORED_BODY],
                  json.dumps(res.get("headers") or {}), (res.get("body") or "")[:MAX_STORED_BODY],
                  uid, now_local().isoformat(timespec="microseconds")))
        key = str(spec.get("requestKey") or "")[:200]
        if key:
            try:
                self.run("UPDATE history SET request_key = ? WHERE id = ?", (key, hid))
            except Exception as exc:                           # noqa: BLE001 — not migrated yet
                print("could not tag history row:", exc)
        # Keep a generous per-user safety ceiling. The old 200-row ceiling made
        # previous days disappear as soon as a busy day produced enough requests.
        # Normal age-based retention still applies elsewhere; this is only a hard
        # guard against unbounded growth.
        HISTORY_WRITES[0] += 1
        if HISTORY_WRITES[0] % 100 == 0:
            edge = self.all("SELECT created_at FROM history WHERE user_id = ?"
                            " ORDER BY created_at DESC LIMIT 1 OFFSET 5000", (uid,))
            if edge:
                self.run("DELETE FROM history WHERE user_id = ? AND created_at < ?",
                         (uid, edge[0]["created_at"]))

    def history(self, limit=100, user_id=None, before=None):
        uid = user_id if user_id is not None else current_user_id()
        limit = max(1, min(int(limit or 100), 500))
        if before:
            return self.all("SELECT id, method, url, status, time_ms, created_at FROM history "
                            "WHERE user_id = ? AND created_at < ? ORDER BY created_at DESC LIMIT ?",
                            (uid, before, limit))
        return self.all("SELECT id, method, url, status, time_ms, created_at FROM history "
                        "WHERE user_id = ? ORDER BY created_at DESC LIMIT ?", (uid, limit))

    # ---- History V12 (Postman-style sidebar) ------------------------------ #
    # One timeline of single requests + collection runs, grouped by day, filtered
    # server-side and paged with a compound (created_at, id) keyset cursor. A bare
    # created_at cursor skipped rows: created_at used to have 1-second precision and a
    # Runner burst writes many rows in the same second, so `created_at < cursor`
    # silently dropped every sibling on the page boundary.
    HISTORY_PAGE_MAX = 200

    @staticmethod
    def _history_like(q):
        q = str(q or "").strip().lower()
        if not q:
            return None
        return "%" + q.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%"

    def _history_filters(self, flt, uid):
        """(send_where, send_args, run_where, run_args); run_where None = runs excluded."""
        flt = flt or {}
        kind = str(flt.get("kind") or "all").lower()
        method = str(flt.get("method") or "").strip().upper()
        status = str(flt.get("status") or "").strip().lower()
        like = self._history_like(flt.get("q"))
        sw, sa = ["user_id = ?"], [uid]
        rw, ra = ["user_id = ?"], [uid]
        if like:
            sw.append("(lower(url) LIKE ? ESCAPE '!' OR lower(method) LIKE ? ESCAPE '!')"); sa += [like, like]
            rw.append("lower(collection_name) LIKE ? ESCAPE '!'"); ra.append(like)
        if method:
            sw.append("upper(method) = ?"); sa.append(method)
        if status in ("2xx", "3xx", "4xx", "5xx"):
            lo = int(status[0]) * 100
            sw.append("status >= ? AND status < ?"); sa += [lo, lo + 100]
        elif status == "failed":
            sw.append("(status IS NULL OR status = 0 OR status >= 400)")
            rw.append("fail_count > 0")
        elif status == "ok":
            sw.append("status > 0 AND status < 400")
            rw.append("COALESCE(fail_count, 0) = 0")
        runs_on = kind in ("all", "run") and not method and status not in ("2xx", "3xx", "4xx", "5xx")
        sends_on = kind in ("all", "send")
        return ((" AND ".join(sw), sa) if sends_on else (None, None),
                (" AND ".join(rw), ra) if runs_on else (None, None))

    @staticmethod
    def _day_bounds(day):
        """created_at is ISO text in Ho Chi Minh time, so a day is a string range."""
        day = str(day or "")
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", day):
            return None
        nxt = (datetime.strptime(day, "%Y-%m-%d") + timedelta(days=1)).strftime("%Y-%m-%d")
        return day, nxt

    def history_days(self, flt=None, user_id=None, max_days=400):
        uid = user_id if user_id is not None else current_user_id()
        (sw, sa), (rw, ra) = self._history_filters(flt, uid)
        days = {}
        if sw:
            for r in self.all("SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n,"
                              " SUM(CASE WHEN status IS NULL OR status = 0 OR status >= 400 THEN 1 ELSE 0 END) AS bad"
                              " FROM history WHERE " + sw + " GROUP BY substr(created_at, 1, 10)", tuple(sa)):
                d = days.setdefault(r["day"], {"day": r["day"], "total": 0, "failed": 0, "requests": 0, "runs": 0})
                d["total"] += int(r["n"] or 0); d["failed"] += int(r["bad"] or 0); d["requests"] += int(r["n"] or 0)
        if rw:
            for r in self.all("SELECT substr(started_at, 1, 10) AS day, COUNT(*) AS n,"
                              " SUM(CASE WHEN fail_count > 0 THEN 1 ELSE 0 END) AS bad"
                              " FROM runs WHERE " + rw + " GROUP BY substr(started_at, 1, 10)", tuple(ra)):
                d = days.setdefault(r["day"], {"day": r["day"], "total": 0, "failed": 0, "requests": 0, "runs": 0})
                d["total"] += int(r["n"] or 0); d["failed"] += int(r["bad"] or 0); d["runs"] += int(r["n"] or 0)
        out = sorted((d for d in days.values() if d["day"]), key=lambda d: d["day"], reverse=True)
        return out[:max_days]

    @staticmethod
    def encode_history_cursor(at, rid):
        raw = json.dumps([at or "", rid or ""], separators=(",", ":")).encode("utf-8")
        return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")

    @staticmethod
    def decode_history_cursor(cursor):
        if not cursor:
            return None
        try:
            pad = "=" * (-len(cursor) % 4)
            at, rid = json.loads(base64.urlsafe_b64decode(str(cursor) + pad).decode("utf-8"))
            return str(at), str(rid)
        except Exception:                                      # noqa: BLE001
            return None

    def history_timeline(self, flt=None, limit=50, cursor=None, day=None, user_id=None):
        uid = user_id if user_id is not None else current_user_id()
        limit = max(1, min(int(limit or 50), self.HISTORY_PAGE_MAX))
        (sw, sa), (rw, ra) = self._history_filters(flt, uid)
        cur = self.decode_history_cursor(cursor)
        bounds = self._day_bounds(day) if day else None
        if day and not bounds:
            return {"items": [], "hasMore": False, "nextCursor": None}
        rows = []

        def scoped(where, args, col):
            where, args = where, list(args)
            if bounds:
                where += " AND %s >= ? AND %s < ?" % (col, col); args += [bounds[0], bounds[1]]
            if cur:
                where += " AND (%s < ? OR (%s = ? AND id < ?))" % (col, col); args += [cur[0], cur[0], cur[1]]
            return where, tuple(args)

        if sw:
            w, a = scoped(sw, sa, "created_at")
            for r in self.all("SELECT id, method, url, status, time_ms, created_at FROM history WHERE " + w +
                              " ORDER BY created_at DESC, id DESC LIMIT ?", a + (limit + 1,)):
                rows.append({"kind": "send", "id": r["id"], "method": r.get("method") or "GET",
                             "url": r.get("url") or "", "status": r.get("status") or 0,
                             "time": r.get("time_ms") or 0, "at": r.get("created_at") or ""})
        if rw:
            w, a = scoped(rw, ra, "started_at")
            for r in self.all("SELECT id, collection_name, started_at, finished_at, iterations, total,"
                              " ok_count, fail_count FROM runs WHERE " + w +
                              " ORDER BY started_at DESC, id DESC LIMIT ?", a + (limit + 1,)):
                rows.append({"kind": "run", "id": r["id"], "name": r.get("collection_name") or "Run",
                             "at": r.get("started_at") or "", "finished": r.get("finished_at"),
                             "iterations": r.get("iterations") or 1, "total": r.get("total") or 0,
                             "ok": r.get("ok_count") or 0, "fail": r.get("fail_count") or 0})
        rows.sort(key=lambda x: (x["at"], x["id"]), reverse=True)
        has_more = len(rows) > limit
        rows = rows[:limit]
        nxt = self.encode_history_cursor(rows[-1]["at"], rows[-1]["id"]) if has_more and rows else None
        return {"items": rows, "hasMore": has_more, "nextCursor": nxt}

    def request_history(self, key=None, method=None, url=None, limit=30, cursor=None, user_id=None, tagged=True):
        """Earlier responses of ONE request (Postman's Response › History): rows tagged with its
        request key, plus untagged rows sent before V12 to the same method + URL."""
        uid = user_id if user_id is not None else current_user_id()
        limit = max(1, min(int(limit or 30), 100))
        conds, args = [], []
        if key:
            conds.append("request_key = ?"); args.append(str(key))
        if method and url:
            conds.append("((request_key IS NULL OR request_key = '') AND upper(method) = ? AND url = ?)" if tagged
                         else "(upper(method) = ? AND url = ?)")
            args += [str(method).upper(), str(url)]
        if not conds:
            return {"items": [], "hasMore": False, "nextCursor": None}
        where = "user_id = ? AND (" + " OR ".join(conds) + ")"
        args = [uid] + args
        cur = self.decode_history_cursor(cursor)
        if cur:
            where += " AND (created_at < ? OR (created_at = ? AND id < ?))"; args += [cur[0], cur[0], cur[1]]
        rows = self.all("SELECT id, method, url, status, time_ms, created_at, length(res_body) AS size FROM history WHERE "
                        + where + " ORDER BY created_at DESC, id DESC LIMIT ?", tuple(args) + (limit + 1,))
        has_more = len(rows) > limit
        rows = rows[:limit]
        items = [{"id": r["id"], "method": r.get("method") or "", "url": r.get("url") or "", "status": r.get("status") or 0,
                  "time": r.get("time_ms") or 0, "at": r.get("created_at") or "", "size": r.get("size") or 0} for r in rows]
        nxt = self.encode_history_cursor(rows[-1]["created_at"], rows[-1]["id"]) if has_more and rows else None
        return {"items": items, "hasMore": has_more, "nextCursor": nxt}

    def history_bulk_delete(self, ids=None, run_ids=None, day=None, flt=None, user_id=None):
        """Delete explicit ids, or every row of one day that matches the current filter."""
        uid = user_id if user_id is not None else current_user_id()
        removed = {"requests": 0, "runs": 0}
        ids = [str(x) for x in (ids or []) if x][:5000]
        run_ids = [str(x) for x in (run_ids or []) if x][:5000]
        if day:
            bounds = self._day_bounds(day)
            if not bounds:
                raise ValueError("Invalid day")
            (sw, sa), (rw, ra) = self._history_filters(flt, uid)
            if sw:
                ids += [r["id"] for r in self.all("SELECT id FROM history WHERE " + sw +
                                                  " AND created_at >= ? AND created_at < ?",
                                                  tuple(sa) + bounds)]
            if rw:
                run_ids += [r["id"] for r in self.all("SELECT id FROM runs WHERE " + rw +
                                                      " AND started_at >= ? AND started_at < ?",
                                                      tuple(ra) + bounds)]
        for i in range(0, len(ids), 200):
            chunk = ids[i:i + 200]
            marks = ",".join("?" * len(chunk))
            n = self.all("SELECT COUNT(*) AS n FROM history WHERE user_id = ? AND id IN (%s)" % marks,
                         (uid, *chunk))
            removed["requests"] += int(n[0]["n"] or 0) if n else 0
            self.run("DELETE FROM history WHERE user_id = ? AND id IN (%s)" % marks, (uid, *chunk))
        for i in range(0, len(run_ids), 200):
            chunk = run_ids[i:i + 200]
            marks = ",".join("?" * len(chunk))
            n = self.all("SELECT COUNT(*) AS n FROM runs WHERE user_id = ? AND id IN (%s)" % marks,
                         (uid, *chunk))
            removed["runs"] += int(n[0]["n"] or 0) if n else 0
            self.run("DELETE FROM run_items WHERE user_id = ? AND run_id IN (%s)" % marks, (uid, *chunk))
            self.run("DELETE FROM runs WHERE user_id = ? AND id IN (%s)" % marks, (uid, *chunk))
        return removed

    def start_run(self, run_id, cfg, total):
        uid = cfg.get("userId") if cfg.get("userId") is not None else current_user_id()
        self.run("INSERT INTO runs (id, collection_name, started_at, iterations, delay_ms,"
                 " total, ok_count, fail_count, config, environment, collection_id, source,"
                 " user_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                 (run_id, cfg.get("name", "Run"), run_clock(), cfg.get("iterations", 1),
                  cfg.get("delayMs", 0), total, 0, 0,
                  json.dumps({k: v for k, v in cfg.items() if k != "data"}),
                  cfg.get("environmentName") or "", cfg.get("collectionId") or "",
                  cfg.get("source") or "Runner", uid))

    def add_run_item(self, run_id, item, spec, user_id=None):
        uid = user_id if user_id is not None else current_user_id()
        self.run("INSERT INTO run_items (id, run_id, iteration, seq, name, method, url, status,"
                 " time_ms, size_bytes, req_headers, req_body, res_headers, res_body, error,"
                 " created_at, req_form, tests, data_row, attempts, hint, validation, user_id)"
                 " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                 (uuid.uuid4().hex, run_id, item["iteration"], item["seq"], item["name"],
                  item["method"], item["url"], item.get("status", 0), item.get("time", 0),
                  item.get("size", 0), json.dumps(spec.get("headers") or {}),
                  (spec.get("raw") or "")[:MAX_STORED_BODY],
                  json.dumps(item.get("headers") or {}),
                  (item.get("body") or "")[:MAX_STORED_BODY],
                  item.get("error"), now_iso(),
                  json.dumps(spec.get("form") or []),
                  item.get("tests") or "",
                  json.dumps(item.get("row") or {}, ensure_ascii=False),
                  item.get("attempts", 1), item.get("hint"),
                  json.dumps(item.get("validation")) if item.get("validation") else "", uid))
        # Console details live in their own column (migration 4) and are written separately so a
        # database that has not been migrated yet still stores the core row.
        details = {k: item.get(k) for k in RUN_ITEM_DETAIL_KEYS if item.get(k) not in (None, "", [], {})}
        if details:
            try:
                self.run("UPDATE run_items SET details = ? WHERE run_id = ? AND iteration = ? AND seq = ? AND user_id = ?",
                         (json.dumps(details, ensure_ascii=False, default=str)[:400_000], run_id,
                          item["iteration"], item["seq"], uid))
            except Exception as exc:                           # noqa: BLE001
                print("could not store run item details:", exc)

    def save_run_scripts(self, run_id, results, user_id=None):
        """Test results + console output computed by the browser, stored once per item so reopening
        a run from History shows them without re-executing scripts (and their side effects)."""
        uid = user_id if user_id is not None else current_user_id()
        saved = 0
        for r in (results or [])[:5000]:
            try:
                it, sq = int(r.get("iteration")), int(r.get("seq"))
            except (TypeError, ValueError):
                continue
            rows = self.all("SELECT details FROM run_items WHERE run_id = ? AND iteration = ? AND seq = ? AND user_id = ?",
                            (run_id, it, sq, uid))
            if not rows:
                continue
            try:
                details = json.loads(rows[0].get("details") or "{}") or {}
            except (TypeError, ValueError):
                details = {}
            details["scriptResults"] = [{"name": str(x.get("name") or "")[:500], "ok": bool(x.get("ok")),
                                         "msg": str(x.get("msg") or "")[:2000]} for x in (r.get("results") or [])[:500]
                                        if isinstance(x, dict)]
            details["scriptLogs"] = [{"level": str(x.get("level") or "log")[:10],
                                      "text": str(x.get("text") or "")[:4000]} for x in (r.get("logs") or [])[:500]
                                     if isinstance(x, dict)]
            if r.get("error"):
                details["scriptError"] = str(r.get("error"))[:2000]
            self.run("UPDATE run_items SET details = ? WHERE run_id = ? AND iteration = ? AND seq = ? AND user_id = ?",
                     (json.dumps(details, ensure_ascii=False, default=str)[:400_000], run_id, it, sq, uid))
            saved += 1
        return saved

    def finish_run(self, run_id, ok, fail, total=None, status=None):
        if status:
            try:
                self.run("UPDATE runs SET status = ? WHERE id = ?", (status, run_id))
            except Exception:                                  # noqa: BLE001 — not migrated yet
                pass
        if total is None:
            self.run("UPDATE runs SET finished_at = ?, ok_count = ?, fail_count = ? WHERE id = ?",
                     (run_clock(), ok, fail, run_id))
        else:
            self.run("UPDATE runs SET finished_at = ?, ok_count = ?, fail_count = ?, total = ?"
                     " WHERE id = ?", (run_clock(), ok, fail, total, run_id))

    def collection_runs_view(self, rows, uid):
        """Runs of one collection for Collection › Runs: lean rows (no request config) plus the
        derived mode / status / run-by / skipped fields the Functional / Scheduled / Performance views
        filter on."""
        users = {u["id"]: (u.get("display_name") or u.get("username") or "") for u in
                 self.all("SELECT id, username, display_name FROM users")}
        out = []
        for r in self.with_run_durations(rows, uid):
            try:
                cfg = json.loads(r.get("config") or "{}") or {}
            except (TypeError, ValueError):
                cfg = {}
            live = RUNS.get(r["id"]) or {}
            mode = "performance" if cfg.get("mode") == "performance" or live.get("mode") == "performance" else "functional"
            source = (r.get("source") or "Runner")
            planned = int(r.get("total") or 0)
            done = int(r.get("ok_count") or 0) + int(r.get("fail_count") or 0)
            stored = (r.get("status") or "").lower()
            if not r.get("finished_at"):
                status = "running" if live.get("status") == "running" else "stopped"
            elif stored == "stopped" or (not stored and live.get("status") == "stopped"):
                status = "stopped"
            elif int(r.get("fail_count") or 0) or int(r.get("failed_tests") or 0):
                status = "failed"
            else:
                status = "passed"
            row = {k: r.get(k) for k in ("id", "collection_name", "started_at", "finished_at", "iterations", "total",
                                         "ok_count", "fail_count", "environment", "all_tests", "passed_tests",
                                         "failed_tests", "avg_time_ms", "duration_ms")}
            row.update({"source": source, "sourceKind": source.lower(), "mode": mode, "status": status,
                        "runBy": users.get(r.get("user_id"), ""), "comment": r.get("comment") or "",
                        "skipped": max(0, planned - done) if status == "stopped" and mode == "functional" else 0,
                        "monitorId": cfg.get("monitorId"),
                        "vus": cfg.get("vus") or cfg.get("virtualUsers"),
                        "perfDuration": cfg.get("duration") or cfg.get("durationSeconds")})
            if mode == "performance" and row["avg_time_ms"] is None and r.get("finished_at"):
                try:
                    agg = self.all("SELECT AVG(time_ms) AS a FROM metrics_samples WHERE run_id = ?", (r["id"],))
                    if agg and agg[0].get("a") is not None:
                        row["avg_time_ms"] = int(round(float(agg[0]["a"])))
                except Exception:                              # noqa: BLE001
                    pass
            out.append(row)
        return out

    def with_run_durations(self, rows, user_id=None):
        """Add duration_ms to run rows. Runs used to store whole-second timestamps, so a run that
        finished within the same second showed "0ms" (and every run was ±1 s off). New runs store
        milliseconds; for an older run whose stamps round to 0 the request times are used instead."""
        rows = [dict(r) for r in rows or []]
        need = [r["id"] for r in rows if r.get("finished_at") and r.get("started_at")
                and "." not in str(r["started_at"])[:26]]
        sums = {}
        uid = user_id if user_id is not None else current_user_id()
        for i in range(0, len(need), 200):
            chunk = need[i:i + 200]
            for x in self.all("SELECT run_id, SUM(time_ms) AS t FROM run_items WHERE user_id = ? AND run_id IN (%s)"
                              " GROUP BY run_id" % ",".join("?" * len(chunk)), (uid, *chunk)):
                sums[x["run_id"]] = int(x["t"] or 0)
        for r in rows:
            r["duration_ms"] = run_duration_ms(r.get("started_at"), r.get("finished_at"), sums.get(r["id"]))
        return rows

    def runs(self, limit=25, user_id=None):
        uid = user_id if user_id is not None else current_user_id()
        return self.all("SELECT id, collection_name, started_at, finished_at, iterations,"
                        " delay_ms, total, ok_count, fail_count FROM runs"
                        " WHERE user_id = ? ORDER BY started_at DESC LIMIT ?", (uid, limit))

    def run_items(self, run_id, user_id=None):
        """Every stored field, reshaped into exactly the object a live run item has —
        so the Run Results screen renders a finished run the same way it renders one
        still in progress, and can recompute test pass/fail identically."""
        uid = user_id if user_id is not None else current_user_id()
        cols = "iteration, seq, name, method, url, status, time_ms, size_bytes, error, hint, attempts, tests, req_headers, req_body, req_form, res_headers, res_body, data_row, validation, created_at"
        try:
            rows = self.all("SELECT " + cols + ", details FROM run_items WHERE run_id = ? AND user_id = ?"
                            " ORDER BY iteration, seq", (run_id, uid))
        except Exception:                                      # noqa: BLE001 — not migrated yet
            rows = self.all("SELECT " + cols + " FROM run_items WHERE run_id = ? AND user_id = ?"
                            " ORDER BY iteration, seq", (run_id, uid))
        out = []
        for r in rows:
            try:
                validation = json.loads(r["validation"]) if r.get("validation") else None
            except (TypeError, ValueError):
                validation = None
            out.append({
                "iteration": r["iteration"], "seq": r["seq"], "name": r["name"],
                "method": r["method"], "url": r["url"], "status": r["status"],
                "time": r["time_ms"], "size": r["size_bytes"], "error": r["error"],
                "hint": r.get("hint"), "attempts": r.get("attempts") or 1,
                "tests": r.get("tests") or "",
                "reqHeaders": json.loads(r["req_headers"] or "{}"),
                "reqBody": r["req_body"] or "",
                "reqForm": json.loads(r.get("req_form") or "[]"),
                "headers": json.loads(r["res_headers"] or "{}"),
                "body": r["res_body"] or "",
                "row": json.loads(r.get("data_row") or "{}"),
                "validation": validation,
                "at": r.get("created_at") or "",
            })
            try:
                details = json.loads(r.get("details") or "{}") or {}
            except (TypeError, ValueError):
                details = {}
            for key, value in details.items():
                if key in RUN_ITEM_DETAIL_KEYS or key in ("scriptResults", "scriptLogs", "scriptError"):
                    out[-1][key] = value
            stored = out[-1]["body"]
            if len(stored) >= MAX_STORED_BODY or (out[-1]["size"] or 0) > len(stored.encode("utf-8")) + 16:
                out[-1]["storedBodyTruncated"] = True
        return out

    def run_meta(self, run_id, user_id=None):
        uid = user_id if user_id is not None else current_user_id()
        rows = self.all("SELECT id, collection_name, started_at, finished_at, iterations, delay_ms, total, ok_count, fail_count, config, environment, collection_id, source, all_tests, passed_tests, failed_tests, avg_time_ms, user_id FROM runs WHERE id = ? AND user_id = ?", (run_id, uid))
        return self.with_run_durations(rows, uid)[0] if rows else None


# --------------------------------------------------------------------------- #
#  HTTP call                                                                   #
# --------------------------------------------------------------------------- #
DROP_HEADERS = {"content-length"}


def build_body(spec):
    mode = spec.get("bodyMode", "none")
    if mode == "form":
        boundary = "----PyClient" + uuid.uuid4().hex
        boundary_line = ("--" + boundary).encode("ascii")
        chunks = []
        for f in spec.get("form") or []:
            # A quoted-string header parameter (name="..." / filename="...")
            # cannot itself contain an unescaped double quote without
            # corrupting where that value ends — escaped per the same rule
            # a real multipart implementation would follow (RFC 2183),
            # rather than trusting the field/file name never contains one.
            name = str(f.get("k", "")).replace('"', '\\"')
            file_data = f.get("fileData")
            if file_data:
                # Built directly as bytes throughout, never as one big text
                # string later .encode()'d — file content decoded from a
                # data: URL is arbitrary binary (an image, a zip, ...), and
                # even one byte in it that isn't valid UTF-8 would make
                # encoding the whole assembled string raise outright, taking
                # every other field in the same request down with it.
                file_name = str(f.get("fileName") or "file").replace('"', '\\"')
                mime = str(f.get("fileMime") or "application/octet-stream")
                b64 = file_data.split(",", 1)[1] if "," in file_data else file_data
                try:
                    content = base64.b64decode(b64)
                except (ValueError, TypeError):
                    content = b""
                chunks.append(boundary_line)
                chunks.append(('Content-Disposition: form-data; name="%s"; filename="%s"'
                                % (name, file_name)).encode("utf-8"))
                chunks.append(("Content-Type: %s" % mime).encode("utf-8"))
                chunks.append(b"")
                chunks.append(content)
            else:
                chunks.append(boundary_line)
                chunks.append(('Content-Disposition: form-data; name="%s"' % name).encode("utf-8"))
                chunks.append(b"")
                chunks.append(str(f.get("v", "")).encode("utf-8"))
        chunks.append(("--" + boundary + "--").encode("ascii"))
        return b"\r\n".join(chunks), "multipart/form-data; boundary=" + boundary
    raw = spec.get("raw")
    if raw:
        return raw.encode("utf-8"), spec.get("contentType")
    return None, None


def decode(raw, encoding):
    enc = (encoding or "").lower()
    try:
        if "gzip" in enc:
            return gzip.decompress(raw)
        if "deflate" in enc:
            return zlib.decompress(raw, -zlib.MAX_WBITS)
    except Exception:                                          # noqa: BLE001
        pass
    return raw


def hint_for(reason):
    text = str(reason).upper()
    if "CERTIFICATE" in text or "SSL" in text:
        return "Internal certificate. Restart with: python app.py %d --insecure" % PORT
    if "GETADDRINFO" in text or "NAME OR SERVICE" in text:
        return "Host not resolvable from this machine. Check DNS or your VPN."
    if "REFUSED" in text:
        return "Nothing is listening on that host and port."
    if "TIMED OUT" in text:
        return "No answer in time. Check the VPN or firewall."
    return "Check that the host is reachable from this machine."


RDN_NAMES = {"countryName": "country", "stateOrProvinceName": "stateOrProvince",
             "localityName": "locality", "organizationName": "organization",
             "organizationalUnitName": "organizationalUnit", "commonName": "commonName"}


def rdn(seq):
    """Flatten the nested tuples OpenSSL hands back into the names Postman shows."""
    out = {v: None for v in RDN_NAMES.values()}
    for part in seq or ():
        for key, value in part:
            if key in RDN_NAMES:
                out[RDN_NAMES[key]] = value
    return out


def socket_details(sock, verified):
    """Addresses and TLS facts for the console — read before the socket closes."""
    info = {}
    try:
        local, remote = sock.getsockname(), sock.getpeername()
        fam = lambda a: "IPv6" if ":" in str(a) else "IPv4"
        info["addresses"] = {
            "local": {"address": local[0], "family": fam(local[0]), "port": local[1]},
            "remote": {"address": remote[0], "family": fam(remote[0]), "port": remote[1]}}
    except Exception:                                          # noqa: BLE001
        pass
    if isinstance(sock, ssl.SSLSocket):
        name, proto, bits = (sock.cipher() or ("", "", 0))
        cert, der = {}, None
        try:
            der = sock.getpeercert(True)
            peer = sock.getpeercert() or {}
            if peer:
                alt = ", ".join("DNS:" + v for k, v in peer.get("subjectAltName", ()) if k == "DNS")
                cert = {"subject": rdn(peer.get("subject")), "issuer": rdn(peer.get("issuer")),
                        "validFrom": peer.get("notBefore"), "validTo": peer.get("notAfter"),
                        "serialNumber": peer.get("serialNumber"),
                        "alternativeNames": alt or None}
        except Exception:                                      # noqa: BLE001
            pass
        if der:
            digest = hashlib.sha1(der).hexdigest().upper()
            cert["fingerprint"] = ":".join(digest[i:i + 2] for i in range(0, len(digest), 2))
        info["tls"] = {
            "reused": False, "authorized": bool(verified),
            "authorizationError": None if verified else "verification disabled (--insecure)",
            "protocol": sock.version(),
            "cipher": {"name": name, "standardName": name, "version": proto, "bits": bits},
            "peerCertificate": cert or None}
    return info


# Sockets for calls currently in flight, keyed by a token the browser makes up and
# sends along with the request — Cancel looks a token up here and closes the raw
# socket out from under whichever thread is blocked reading it, which is what makes
# cancelling actually stop the outbound call rather than just the browser's wait.
IN_FLIGHT = {}
IN_FLIGHT_LOCK = threading.Lock()
CANCELLED_TOKENS = set()

# Long outbound requests must never monopolize the request/response lifecycle of
# the desktop UI.  /api/send/start stores the work here and returns immediately;
# a daemon worker performs the remote call while the browser polls a tiny status
# endpoint.  This keeps the rest of the application responsive even if the
# target API never answers.
REQUEST_JOBS = {}
REQUEST_JOBS_LOCK = threading.RLock()
# V109: notified whenever a job reaches complete/error, so GET /api/send/job/<id>?wait=<ms> can answer the
# moment the response is ready instead of the browser polling on a 250 ms timer (the floor of every Send).
REQUEST_JOBS_COND = threading.Condition(REQUEST_JOBS_LOCK)
REQUEST_JOB_MAX_WAIT_MS = 1500
# Recovery snapshots are debounced by the modern UI, but older bundles can still
# overlap POSTs. Serialize only the same user/session and reject stale sequence
# numbers before DPAPI/file work, without blocking normal API requests.
RECOVERY_SAVE_LOCK = threading.RLock()
RECOVERY_SESSION_LOCKS = {}
RECOVERY_LAST_SEQ = {}

def _recovery_session_lock(uid, session_id):
    key = (str(uid), str(session_id))
    with RECOVERY_SAVE_LOCK:
        lock = RECOVERY_SESSION_LOCKS.get(key)
        if lock is None:
            lock = threading.RLock()
            RECOVERY_SESSION_LOCKS[key] = lock
        return key, lock
REQUEST_JOB_TTL_SECONDS = 15 * 60
# P0 resource guard: cap simultaneously executing interactive/synchronous API calls.
# P1 replaces this admission guard with a bounded executor/queue, but even before
# that refactor the application must never create an unbounded number of outbound
# worker threads/sockets when a target service stalls.
# P1: bounded process-wide request executor. Unlike thread-per-request this has
# a fixed worker count and a bounded queue, so slow APIs cannot exhaust the process.
from .services.request_executor import BoundedRequestExecutor, RequestExecutorBusy
from .services.persistence_executor import BoundedPersistenceExecutor, PersistenceExecutorBusy
from .services.http_pool import ThreadLocalHttpConnectionPool
from .services.ai_executor import (
    BoundedAIExecutor, AIExecutorBusy, AICircuitOpen, AIExecutionTimeout
)
REQUEST_EXECUTOR = BoundedRequestExecutor()
PERSISTENCE_EXECUTOR = BoundedPersistenceExecutor()
HTTP_CONNECTION_POOL = ThreadLocalHttpConnectionPool()
AI_EXECUTOR = BoundedAIExecutor()
RETENTION_SERVICE = None

def _request_capacity_snapshot():
    snap = REQUEST_EXECUTOR.snapshot().as_dict()
    snap["limit"] = snap["workers"] + snap["queueCapacity"]
    snap["available"] = max(0, snap["limit"] - snap["active"] - snap["queued"])
    snap["persistence"] = PERSISTENCE_EXECUTOR.snapshot().as_dict()
    snap["httpPool"] = HTTP_CONNECTION_POOL.snapshot().as_dict()
    snap["ai"] = AI_EXECUTOR.snapshot().as_dict()
    try:
        snap["databaseConcurrency"] = store.concurrency_snapshot()
    except Exception:
        snap["databaseConcurrency"] = {"engine": getattr(store, "kind", "unknown")}
    snap["observability"] = OBSERVABILITY.snapshot(include_events=False)
    if RETENTION_SERVICE is not None:
        snap["retention"] = RETENTION_SERVICE.snapshot()
    return snap

def _request_jobs_cleanup_locked(now=None):
    now = time.time() if now is None else now
    stale = [job_id for job_id, job in REQUEST_JOBS.items()
             if now - float(job.get("updatedAtEpoch") or job.get("createdAtEpoch") or now) > REQUEST_JOB_TTL_SECONDS]
    for job_id in stale:
        REQUEST_JOBS.pop(job_id, None)

def request_job_body(job_id, uid):
    """V115: the text body of this user's finished request job, while it is still kept (REQUEST_JOB_TTL_SECONDS) —
    so storing it as a request's last response does not need the browser to upload it again. None otherwise."""
    with REQUEST_JOBS_LOCK:
        job = REQUEST_JOBS.get(str(job_id or ""))
        if not job or job.get("uid") != uid or job.get("status") != "complete":
            return None
        result = job.get("result") or {}
    body = result.get("body")
    if result.get("binary") or result.get("error") or not isinstance(body, str) or not body:
        return None
    return body


def _request_job_snapshot(job_id, uid, wait_ms=0):
    """A copy of the job. With *wait_ms* (capped at REQUEST_JOB_MAX_WAIT_MS) a job that is still queued or
    running is waited for, and the copy is returned as soon as it finishes or the wait runs out."""
    deadline = time.monotonic() + max(0, min(int(wait_ms or 0), REQUEST_JOB_MAX_WAIT_MS)) / 1000.0
    with REQUEST_JOBS_LOCK:
        _request_jobs_cleanup_locked()
        while True:
            job = REQUEST_JOBS.get(job_id)
            if not job or job.get("uid") != uid:
                return None
            if job.get("status") in ("complete", "error"):
                return dict(job)
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return dict(job)
            REQUEST_JOBS_COND.wait(remaining)


# --------------------------------------------------------------------------- #
#  AI assistant — a chat backed by whichever provider the user configures      #
# --------------------------------------------------------------------------- #
# The ones with a genuinely usable free tier come first — the point of this
# picker is "the best FREE option today", not just any provider with an API.
# Everything except Anthropic speaks the same OpenAI-style chat-completions
# shape, which is why one HTTP helper below covers all of them but Anthropic.
AI_PROVIDERS = {
    # Every "models" list is what actually shows up in the Model picker in the
    # UI — free ones are flagged so the picker can label them, and the first
    # entry is what a fresh save defaults to. This list is the part that goes
    # stale fastest in this whole file: providers retire and rename models
    # every few months, so if a saved chat starts failing with a 404-ish
    # "model not found" error, this is the first place to check and update —
    # gemini-2.0-flash, for instance, was Google's default here until they
    # shut it down in mid-2026.
    "gemini":    {"label": "Google Gemini", "baseUrl": "https://generativelanguage.googleapis.com/v1beta/openai",
                  "defaultModel": "gemini-2.5-flash", "style": "openai", "free": True,
                  "keyUrl": "https://aistudio.google.com/apikey",
                  "models": [
                      {"id": "gemini-2.5-flash", "label": "Gemini 2.5 Flash", "free": True},
                      {"id": "gemini-2.5-flash-lite", "label": "Gemini 2.5 Flash-Lite (fastest)", "free": True},
                      {"id": "gemini-3.5-flash", "label": "Gemini 3.5 Flash (newer)", "free": True},
                      {"id": "gemini-3.5-flash-lite", "label": "Gemini 3.5 Flash-Lite", "free": True},
                      {"id": "gemini-2.5-pro", "label": "Gemini 2.5 Pro (free, tight daily limit)", "free": True},
                  ]},
    "groq":      {"label": "Groq", "baseUrl": "https://api.groq.com/openai/v1",
                  "defaultModel": "llama-3.3-70b-versatile", "style": "openai", "free": True,
                  "keyUrl": "https://console.groq.com/keys",
                  "models": [
                      {"id": "llama-3.3-70b-versatile", "label": "Llama 3.3 70B Versatile", "free": True},
                      {"id": "llama-3.1-8b-instant", "label": "Llama 3.1 8B Instant (fastest, highest daily limit)", "free": True},
                      {"id": "openai/gpt-oss-120b", "label": "GPT-OSS 120B", "free": True},
                      {"id": "openai/gpt-oss-20b", "label": "GPT-OSS 20B", "free": True},
                      {"id": "qwen/qwen3-32b", "label": "Qwen3 32B", "free": True},
                  ]},
    "deepseek":  {"label": "DeepSeek", "baseUrl": "https://api.deepseek.com",
                  "defaultModel": "deepseek-chat", "style": "openai", "free": True,
                  "keyUrl": "https://platform.deepseek.com/api_keys",
                  "models": [
                      {"id": "deepseek-chat", "label": "DeepSeek Chat (general purpose)", "free": True},
                      {"id": "deepseek-reasoner", "label": "DeepSeek Reasoner (step-by-step reasoning)", "free": True},
                  ]},
    # The two Flash entries price at $0 on any key, which is why they're listed
    # first and marked free even though the provider's own "free" flag stays
    # False (that flag describes the DEFAULT model, not every model reachable
    # with this key). The 5.3 family bills per token — glm-5.3-flash is the
    # cheap entry point (half price until Sept 9, 2026), glm-5.3 the flagship —
    # and a key without balance gets a 1113 "insufficient balance" error on
    # them rather than model-not-found, so the labels say paid up front.
    "zai":       {"label": "Zhipu GLM (Z.ai)", "baseUrl": "https://api.z.ai/api/paas/v4",
                  "defaultModel": "glm-4.5-flash", "style": "openai", "free": False,
                  "keyUrl": "https://z.ai/model-api",
                  "models": [
                      {"id": "glm-4.5-flash", "label": "GLM-4.5-Flash (free)", "free": True},
                      {"id": "glm-4.7-flash", "label": "GLM-4.7-Flash (free, newer)", "free": True},
                      {"id": "glm-5.3-flash", "label": "GLM-5.3-Flash (paid, cheap)", "free": False},
                      {"id": "glm-5.3", "label": "GLM-5.3 (paid flagship)", "free": False},
                  ]},
    "ollama":    {"label": "Ollama (runs on your machine, free)", "baseUrl": "http://localhost:11434/v1",
                  "defaultModel": "llama3.2", "style": "openai", "keyUrl": "", "free": True,
                  "models": [
                      {"id": "llama3.2", "label": "Llama 3.2", "free": True},
                      {"id": "llama3.1", "label": "Llama 3.1", "free": True},
                      {"id": "mistral", "label": "Mistral", "free": True},
                      {"id": "qwen2.5", "label": "Qwen 2.5", "free": True},
                  ]},
    "openai":    {"label": "OpenAI", "baseUrl": "https://api.openai.com/v1",
                  "defaultModel": "gpt-4o-mini", "style": "openai", "free": False,
                  "keyUrl": "https://platform.openai.com/api-keys",
                  "models": [
                      {"id": "gpt-4o-mini", "label": "GPT-4o mini", "free": False},
                      {"id": "gpt-4o", "label": "GPT-4o", "free": False},
                      {"id": "gpt-4.1-mini", "label": "GPT-4.1 mini", "free": False},
                  ]},
    "anthropic": {"label": "Anthropic Claude", "baseUrl": "https://api.anthropic.com/v1",
                  "defaultModel": "claude-3-5-haiku-latest", "style": "anthropic", "free": False,
                  "keyUrl": "https://console.anthropic.com/settings/keys",
                  "models": [
                      {"id": "claude-3-5-haiku-latest", "label": "Claude Haiku 3.5", "free": False},
                      {"id": "claude-sonnet-4-5", "label": "Claude Sonnet 4.5", "free": False},
                  ]},
    "custom":    {"label": "Custom (OpenAI-compatible endpoint)", "baseUrl": "",
                  "defaultModel": "", "style": "openai", "keyUrl": "", "free": None, "models": []},
}


# Model IDs providers have since retired, mapped to a still-working
# replacement. A model saved back when it was still current does not
# get touched again by anything else in this file — this is the one place
# that quietly carries a saved setting forward instead of leaving it to
# fail with "model does not exist" the next time it's used.
AI_MODEL_MIGRATIONS = {
    "gemini-2.0-flash": "gemini-2.5-flash",
    "gemini-2.0-flash-lite": "gemini-2.5-flash-lite",
    "gemini-1.5-flash": "gemini-2.5-flash",
    "gemini-1.5-pro": "gemini-2.5-flash",
}


# One shared configuration for the whole instance rather than one per user —
# a team's AI access is normally set up once by whoever administers the
# instance, not re-entered by every person who wants to use the assistant.
# That's also the reason editing is admin-gated below: a per-user row would
# make "only admins can change it" leave everyone else unable to ever set up
# their own key at all, which defeats the point of a personal-productivity
# feature — a shared row is what makes "admin configures it once, everyone
# else just uses it" a coherent design instead of a dead end.
AI_SETTINGS_KEY = "ai:shared"
AI_FEATURE_IDS = ("chat", "docs", "engineering")


def ai_settings_for():
    row = store.all("SELECT value FROM workspace_settings WHERE name = ?", (AI_SETTINGS_KEY,))
    settings = {}
    if row:
        try:
            settings = json.loads(row[0]["value"]) or {}
        except (TypeError, ValueError):
            settings = {}
    # Commercial 1.0: API keys live only in the OS credential vault. Older
    # workspace rows are migrated on first read and immediately scrubbed.
    from .services.secrets import SecretStorageService, SecretStorageError
    persisted_keys = settings.pop("apiKeys", {}) if isinstance(settings.get("apiKeys"), dict) else {}
    providers = set(settings.get("keyProviders") or []) | set(persisted_keys)
    try:
        vault = SecretStorageService()
        migrated = False
        for pid, secret in persisted_keys.items():
            if secret:
                vault.set("ai", str(pid), str(secret)); migrated = True
        runtime_keys = {pid: vault.get("ai", str(pid)) for pid in providers}
        runtime_keys = {k: v for k, v in runtime_keys.items() if v}
        if migrated:
            settings["keyProviders"] = sorted(set(settings.get("keyProviders") or []) | set(runtime_keys))
            clean = dict(settings)
            store.run("INSERT INTO workspace_settings (name, value, updated_at) VALUES (?, ?, ?)"
                      " ON CONFLICT (name) DO UPDATE SET value = ?, updated_at = ?",
                      (AI_SETTINGS_KEY, json.dumps(clean), now_iso(), json.dumps(clean), now_iso()))
    except SecretStorageError:
        # Reads can continue with no key, but saving/calling a keyed provider will
        # surface the vault error rather than writing plaintext back to the DB.
        runtime_keys = {}
    settings["apiKeys"] = runtime_keys
    replacement = AI_MODEL_MIGRATIONS.get(settings.get("model"))
    if replacement:
        settings["model"] = replacement
        clean = dict(settings); clean.pop("apiKeys", None)
        store.run("INSERT INTO workspace_settings (name, value, updated_at) VALUES (?, ?, ?)"
                 " ON CONFLICT (name) DO UPDATE SET value = ?, updated_at = ?",
                 (AI_SETTINGS_KEY, json.dumps(clean), now_iso(), json.dumps(clean), now_iso()))
    return settings


def ai_settings_for_feature(feature, provider=None, model=None):
    """Resolve the provider/model for one AI surface without leaking keys.

    Explicit request choices win, then the saved feature route, then the
    workspace default.  The complete key map stays server-side so choosing a
    provider in Docs or Engineering Center never sends credentials through the
    browser.
    """
    settings = dict(ai_settings_for())
    routes = settings.get("featureProviders")
    routes = routes if isinstance(routes, dict) else {}
    route = routes.get(feature) if isinstance(routes.get(feature), dict) else {}
    selected_provider = str(provider or route.get("provider") or settings.get("provider") or "gemini")
    selected_model = str(model or route.get("model") or "")
    if not selected_model and selected_provider == settings.get("provider"):
        selected_model = str(settings.get("model") or "")
    settings["provider"] = selected_provider
    settings["model"] = selected_model
    return settings


def ai_save_settings(patch):
    """Persist non-secret AI routing in the DB and provider keys in Keychain."""
    from .services.secrets import SecretStorageService
    current = ai_settings_for()
    provider = patch.get("provider") or current.get("provider") or "gemini"
    for k in ("provider", "model", "baseUrl"):
        if patch.get(k) is not None:
            current[k] = patch[k]
    if isinstance(patch.get("featureProviders"), dict):
        routes = current.get("featureProviders") if isinstance(current.get("featureProviders"), dict) else {}
        known = set(AI_PROVIDERS) | {p["id"] for p in ai_custom_providers()}
        for feature in AI_FEATURE_IDS:
            incoming = patch["featureProviders"].get(feature)
            if incoming is None: continue
            if not isinstance(incoming, dict) or not incoming.get("provider"):
                routes.pop(feature, None); continue
            selected = str(incoming.get("provider"))
            if selected not in known: continue
            routes[feature] = {"provider": selected, "model": str(incoming.get("model") or "")}
        current["featureProviders"] = routes
    providers = set(current.get("keyProviders") or [])
    if patch.get("apiKey"):
        SecretStorageService().set("ai", str(provider), str(patch["apiKey"])); providers.add(str(provider))
    if patch.get("clearKey"):
        SecretStorageService().delete("ai", str(provider)); providers.discard(str(provider))
    current["keyProviders"] = sorted(providers)
    current.pop("apiKeys", None)
    store.run("INSERT INTO workspace_settings (name, value, updated_at) VALUES (?, ?, ?)"
             " ON CONFLICT (name) DO UPDATE SET value = ?, updated_at = ?",
             (AI_SETTINGS_KEY, json.dumps(current), now_iso(), json.dumps(current), now_iso()))


# ---- Custom providers (VS Code-style "bring your own endpoint") -------------
# One shared settings row, same reasoning as ai:shared: whoever administers the
# instance adds a gateway (TokenRouter, a LiteLLM proxy, Azure, a private
# router) once and everyone chats through it. Each provider carries its own
# base URL, API style, key, model list and extra headers, so a router that
# needs, say, an HTTP-Referer header works without special-casing.
AI_CUSTOM_PROVIDERS_KEY = "ai:customproviders"


def ai_custom_providers():
    row = store.all("SELECT value FROM workspace_settings WHERE name = ?",
                    (AI_CUSTOM_PROVIDERS_KEY,))
    if not row:
        return []
    try:
        data = json.loads(row[0]["value"] or "[]")
    except (TypeError, ValueError):
        return []
    from .services.secrets import SecretStorageService, SecretStorageError
    migrated = False
    try: vault = SecretStorageService()
    except SecretStorageError: vault = None
    result = []
    clean_rows = []
    for raw in data:
        if not isinstance(raw, dict) or not raw.get("id"): continue
        p = dict(raw); pid = str(p["id"])
        old = str(p.pop("apiKey", "") or "")
        if old and vault:
            vault.set("ai-custom", pid, old); migrated = True
        secret = vault.get("ai-custom", pid) if vault else ""
        runtime = dict(p); runtime["apiKey"] = secret
        result.append(runtime); clean_rows.append(p)
    if migrated:
        encoded = json.dumps(clean_rows, ensure_ascii=False)
        store.run("INSERT INTO workspace_settings (name, value, updated_at) VALUES (?, ?, ?)"
                  " ON CONFLICT (name) DO UPDATE SET value = ?, updated_at = ?",
                  (AI_CUSTOM_PROVIDERS_KEY, encoded, now_iso(), encoded, now_iso()))
    return result


def ai_custom_providers_save(providers):
    from .services.secrets import SecretStorageService
    vault = SecretStorageService(); clean = []
    for raw in providers:
        p = dict(raw); pid = str(p.get("id") or "")
        secret = str(p.pop("apiKey", "") or "")
        if pid and secret: vault.set("ai-custom", pid, secret)
        clean.append(p)
    encoded = json.dumps(clean, ensure_ascii=False)
    store.run("INSERT INTO workspace_settings (name, value, updated_at) VALUES (?, ?, ?)"
              " ON CONFLICT (name) DO UPDATE SET value = ?, updated_at = ?",
              (AI_CUSTOM_PROVIDERS_KEY, encoded, now_iso(), encoded, now_iso()))


def ai_sanitize_custom_provider(p):
    """Validate one submitted provider form. Returns (provider, error)."""
    pid = re.sub(r"[^a-z0-9_-]+", "-", str(p.get("id") or "").lower()).strip("-")
    if not pid:
        return None, "Provider ID is required (letters, numbers, dashes)."
    style = str(p.get("style") or "openai")
    if style not in ("openai", "openai-responses", "anthropic"):
        return None, "Provider API must be OpenAI Chat, OpenAI Responses, or Anthropic Messages."
    base = str(p.get("baseUrl") or "").strip().rstrip("/")
    if not base.startswith(("http://", "https://")):
        return None, "Base URL must start with http:// or https://."
    raw_models = p.get("models")
    if isinstance(raw_models, str):
        raw_models = re.split(r"[,\n]+", raw_models)
    models, seen = [], set()
    for m in raw_models or []:
        mid = str(m or "").strip()
        if mid and mid not in seen:
            seen.add(mid)
            models.append(mid)
    headers = {}
    for h in p.get("headers") or []:
        if isinstance(h, dict) and str(h.get("k") or "").strip():
            headers[str(h["k"]).strip()] = str(h.get("v") or "")
    existing = next((x for x in ai_custom_providers() if x["id"] == pid), None)
    api_key = str(p.get("apiKey") or "").strip()
    if not api_key and existing:            # blank field on save = keep the saved key
        api_key = existing.get("apiKey") or ""
    out = {"id": pid,
           "name": str(p.get("name") or "").strip() or pid,
           "style": style,
           "baseUrl": base,
           "apiKey": api_key,
           "defaultModel": str(p.get("defaultModel") or "").strip()
                           or (models[0] if models else ""),
           "models": models,
           "headers": headers}
    return out, None


def ai_provider_preset(provider):
    """The AI_PROVIDERS-style preset for any configured provider — builtin or
    custom. Custom presets additionally carry their apiKey (used by the chat
    call only; the client-facing provider list is built separately and never
    includes it)."""
    if provider in AI_PROVIDERS:
        return dict(AI_PROVIDERS[provider], headers={}, apiKey="")
    for p in ai_custom_providers():
        if p["id"] == provider:
            models = [{"id": m, "label": m} for m in (p.get("models") or [])]
            return {"label": p.get("name") or p["id"],
                    "baseUrl": p.get("baseUrl") or "",
                    "defaultModel": p.get("defaultModel") or (models[0]["id"] if models else ""),
                    "style": p.get("style") or "openai",
                    "free": None, "keyUrl": "",
                    "models": models,
                    "headers": p.get("headers") or {},
                    "apiKey": p.get("apiKey") or ""}
    return dict(AI_PROVIDERS["custom"], headers={}, apiKey="")


def ai_custom_provider_key(provider):
    for p in ai_custom_providers():
        if p["id"] == provider:
            return bool(p.get("apiKey"))
    return False


def ai_fetch_remote_models(prov):
    """GET {base}/models for an OpenAI-style endpoint (the list route Anthropic
    exposes is account-shaped, not model-shaped, so custom Anthropic-style
    providers just get told to type model ids by hand). Returns (ids, error)."""
    base = (prov.get("baseUrl") or "").rstrip("/")
    parsed_base = urllib.parse.urlsplit(base)
    clean_path = re.sub(r"/(?:chat/completions|responses|messages)$", "", parsed_base.path.rstrip("/"))
    base = urllib.parse.urlunsplit((parsed_base.scheme, parsed_base.netloc, clean_path, "", "")).rstrip("/")
    key = prov.get("apiKey") or ""
    try:
        parts = urllib.parse.urlsplit(base + "/models")
        ctx = ssl.create_default_context() if not INSECURE else ssl._create_unverified_context()
        conn = (http.client.HTTPSConnection(parts.hostname, parts.port, timeout=12, context=ctx)
                if parts.scheme == "https" else http.client.HTTPConnection(parts.hostname, parts.port, timeout=12))
        headers = {}
        if key:
            headers["Authorization"] = "Bearer " + key
        for hk, hv in (prov.get("headers") or {}).items():
            if hv:
                headers[hk] = hv
        try:
            conn.request("GET", parts.path, headers=headers)
            res = conn.getresponse()
            raw = res.read()
        finally:
            conn.close()
    except (OSError, ssl.SSLError, http.client.HTTPException) as e:
        return None, "Could not reach %s: %s" % (base, type(e).__name__)
    try:
        data = json.loads(raw or b"{}")
    except ValueError:
        return None, "Endpoint returned a non-JSON response (%s)." % res.status
    if res.status >= 400:
        msg = "%s %s" % (res.status, res.reason)
        if isinstance(data, dict):
            err = data.get("error")
            if isinstance(err, dict):
                msg = err.get("message") or msg
            elif isinstance(err, str):
                msg = err
        return None, msg[:300]
    rows = data.get("data") if isinstance(data, dict) else None
    if not isinstance(rows, list):
        return None, "Unexpected /models response shape."
    ids = [str((m or {}).get("id")) for m in rows if isinstance(m, dict) and m.get("id")]
    ids.sort(key=str.lower)
    return ids[:500], None


# The conversation itself is personal — unlike the shared provider/key config
# above, this is one row per user, the same way each person's own History tab
# is their own. Capped rather than kept forever, so an old chat someone never
# clears doesn't grow the database without bound.
AI_CHAT_HISTORY_CAP = 200


def ai_conversation_title(messages):
    """A conversation is named after its first user message, the same way chat
    apps name a thread — better than "New conversation" once real turns exist."""
    for m in messages or []:
        if isinstance(m, dict) and m.get("role") == "user" and str(m.get("text") or "").strip():
            return " ".join(str(m["text"]).split())[:80]
    return ""


def ai_conversations_payload(uid):
    convos = []
    for r in store.all("SELECT id, title, provider, model, messages, created_at, updated_at"
                       " FROM ai_conversations WHERE user_id = ? ORDER BY updated_at DESC", (uid,)):
        try:
            messages = json.loads(r["messages"] or "[]")
        except (TypeError, ValueError):
            messages = []
        convos.append({"id": r["id"], "title": r["title"] or "New conversation",
                       "provider": r["provider"] or "", "model": r["model"] or "",
                       "count": len(messages) if isinstance(messages, list) else 0,
                       "created_at": r["created_at"], "updated_at": r["updated_at"]})
    return convos


def ai_migrate_legacy_chat(uid):
    """The pre-conversations layout kept one JSON blob per user under
    ai-chat:<uid> in workspace_settings. Anything still sitting there becomes
    that user's oldest conversation, once — the blob is removed after a
    successful copy so this cannot run twice and duplicate the thread."""
    row = store.all("SELECT value FROM workspace_settings WHERE name = ?", ("ai-chat:" + uid,))
    if not row:
        return
    try:
        messages = json.loads(row[0]["value"])
    except (TypeError, ValueError):
        messages = None
    if isinstance(messages, list) and messages:
        now = now_iso()
        store.run("INSERT INTO ai_conversations (id, user_id, title, provider, model,"
                  " messages, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
                  (uuid.uuid4().hex, uid, ai_conversation_title(messages), None, None,
                   json.dumps(messages[-AI_CHAT_HISTORY_CAP:]), now, now))
    store.run("DELETE FROM workspace_settings WHERE name = ?", ("ai-chat:" + uid,))


def ai_conversation_get(cid, uid):
    rows = store.all("SELECT * FROM ai_conversations WHERE id = ? AND user_id = ?", (cid, uid))
    return rows[0] if rows else None


def ai_conversation_save_messages(cid, uid, messages):
    trimmed = messages[-AI_CHAT_HISTORY_CAP:] if isinstance(messages, list) else []
    title = ai_conversation_title(trimmed)
    # Title only fills in while it is still empty — a conversation the user
    # never renames gets its name from the first user message, and later saves
    # must not rewrite it every turn.
    store.run("UPDATE ai_conversations SET messages = ?,"
              " title = CASE WHEN COALESCE(title, '') = '' THEN ? ELSE title END,"
              " updated_at = ? WHERE id = ? AND user_id = ?",
              (json.dumps(trimmed), title, now_iso(), cid, uid))


def log_ai_activity(action, source, reason="", confidence=None, changes=None, undoable=False, user_id=None):
    """Records one row to the AI Activity log — every AI-initiated action funnels
    through here regardless of which feature produced it, so the activity panel
    (spec section 10) has a single, complete trail rather than one log per feature.
    Called by the AI layer itself, never by anything the person's own hand did —
    a manual edit to a note or a manually-created knowledge_links row is not AI
    activity and does not belong here.
    """
    uid = user_id if user_id is not None else current_user_id()
    row_id = uuid.uuid4().hex
    store.upsert("ai_activity_log", "id", {
        "id": row_id, "user_id": uid, "action": action, "source": source,
        "reason": reason or "", "confidence": confidence,
        "changes": json.dumps(changes or {}), "undoable": 1 if undoable else 0,
        "undone": 0, "created_at": now_iso()})
    return row_id


def ai_automation_settings_for(user_id=None):
    uid = user_id if user_id is not None else current_user_id()
    rows = store.all("SELECT mode, overrides FROM ai_automation_settings WHERE user_id = ?", (uid,))
    if not rows:
        return {"mode": "manual", "overrides": {}}
    try:
        overrides = json.loads(rows[0]["overrides"] or "{}")
    except (TypeError, ValueError):
        overrides = {}
    return {"mode": rows[0]["mode"] or "manual", "overrides": overrides}


def ai_extract_response_text(data, style="openai"):
    """Return text from common chat gateway response dialects.

    OpenAI-compatible routers are not always byte-for-byte OpenAI: some proxy
    the Responses API, Gemini, Anthropic, or wrap the upstream body under
    ``data``/``result``.  Parsing those explicitly keeps a successful 2xx call
    from being reported as a provider failure while still refusing to stringify
    an arbitrary object that could contain usage or credential metadata.
    """
    if not isinstance(data, dict):
        return None

    # Gateways commonly add one transparent envelope.
    for key in ("data", "result", "response"):
        wrapped = data.get(key)
        if isinstance(wrapped, dict):
            text = ai_extract_response_text(wrapped, style)
            if text:
                return text

    def content_text(value):
        if isinstance(value, str):
            return value
        if isinstance(value, list):
            parts = []
            for block in value:
                if isinstance(block, str):
                    parts.append(block)
                elif isinstance(block, dict):
                    candidate = block.get("text") or block.get("content") or block.get("output_text")
                    if isinstance(candidate, str):
                        parts.append(candidate)
                    elif isinstance(candidate, dict) and isinstance(candidate.get("value"), str):
                        parts.append(candidate["value"])
            return "".join(parts)
        if isinstance(value, dict):
            candidate = value.get("value") or value.get("text")
            return candidate if isinstance(candidate, str) else None
        return None

    # Direct text fields used by several private gateways and Responses API.
    for key in ("output_text", "generated_text", "text", "answer", "response", "message", "content"):
        text = content_text(data.get(key))
        if text:
            return text

    # OpenAI Chat Completions (string or typed content blocks).
    choices = data.get("choices")
    if isinstance(choices, list) and choices:
        first = choices[0] if isinstance(choices[0], dict) else {}
        message = first.get("message") if isinstance(first.get("message"), dict) else {}
        delta = first.get("delta") if isinstance(first.get("delta"), dict) else {}
        text = (content_text(message.get("content")) or content_text(delta.get("content"))
                or content_text(first.get("content")) or content_text(first.get("text")))
        if text:
            return text

    # OpenAI Responses API: output[].content[].text.
    output = data.get("output")
    if isinstance(output, list):
        texts = []
        for item in output:
            if isinstance(item, dict):
                text = content_text(item.get("content")) or content_text(item.get("text"))
                if text:
                    texts.append(text)
        if texts:
            return "".join(texts)

    # Anthropic messages.
    if style == "anthropic" or isinstance(data.get("content"), list):
        text = content_text(data.get("content"))
        if text:
            return text

    # Gemini generateContent (sometimes routed behind an OpenAI-looking URL).
    candidates = data.get("candidates")
    if isinstance(candidates, list) and candidates:
        candidate = candidates[0] if isinstance(candidates[0], dict) else {}
        content = candidate.get("content") if isinstance(candidate.get("content"), dict) else {}
        text = content_text(content.get("parts"))
        if text:
            return text
    return None


def ai_provider_request_target(base_url, style):
    """Build the request path without appending an endpoint twice."""
    parts = urllib.parse.urlsplit(base_url)
    path = (parts.path or "").rstrip("/")
    effective = style or "openai"
    if path.endswith("/responses"):
        effective = "openai-responses"
    elif path.endswith("/messages"):
        effective = "anthropic"
    elif path.endswith("/chat/completions"):
        effective = "openai"
    else:
        suffix = {"anthropic": "/messages", "openai-responses": "/responses"}.get(effective, "/chat/completions")
        path += suffix
    if parts.query:
        path += "?" + parts.query
    return parts, path or "/", effective


def ai_extract_sse_text(raw, style="openai"):
    """Collect text from OpenAI/Anthropic compatible SSE chunks."""
    chunks = []
    for line in raw.decode("utf-8", errors="replace").splitlines():
        if not line.startswith("data:"):
            continue
        value = line[5:].strip()
        if not value or value == "[DONE]":
            continue
        try:
            event = json.loads(value)
        except ValueError:
            continue
        text = ai_extract_response_text(event, style)
        if text:
            chunks.append(text)
    return "".join(chunks) or None


def ai_chat_request(settings, messages, provider_override=None):
    """One call to whichever provider is configured. Returns (text, error) — error
    is a short, safe-to-display string on failure, never the raw exception, since
    that could echo back stray fragments of a request that included the API key.
    """
    provider = settings.get("provider") or "gemini"
    preset = dict(provider_override or ai_provider_preset(provider))
    preset.setdefault("label", preset.get("name") or provider)
    base_url = (preset.get("baseUrl") or settings.get("baseUrl") or "").rstrip("/")
    api_key = (settings.get("apiKeys") or {}).get(provider) or preset.get("apiKey") or ""
    model = settings.get("model") or preset.get("defaultModel")
    if not base_url:
        return None, "No endpoint configured for this provider."
    if not model:
        return None, "No model configured."

    style = preset.get("style") or "openai"
    # Custom-provider headers go in before the auth line: a gateway that needs
    # HTTP-Referer or X-Title gets it, while an explicit Authorization of the
    # user's own is still overridden by the configured API key — put the key in
    # the Key field and it always travels the standard way.
    extra = preset.get("headers") or {}
    parts, path, effective_style = ai_provider_request_target(base_url, style)
    if effective_style == "anthropic":
        sys_msgs = [m["content"] for m in messages if m.get("role") == "system"]
        convo = [{"role": m["role"], "content": m["content"]}
                 for m in messages if m.get("role") in ("user", "assistant")]
        payload = {"model": model, "max_tokens": 1024, "messages": convo}
        if sys_msgs:
            payload["system"] = "\n\n".join(sys_msgs)
        headers = {"Content-Type": "application/json", "x-api-key": api_key,
                   "anthropic-version": "2023-06-01"}
    elif effective_style == "openai-responses":
        payload = {"model": model, "input": messages, "stream": False}
        headers = {"Content-Type": "application/json"}
        if api_key:
            headers["Authorization"] = "Bearer " + api_key
    else:
        payload = {"model": model, "messages": messages, "stream": False}
        headers = {"Content-Type": "application/json"}
        if api_key:
            headers["Authorization"] = "Bearer " + api_key
    for hk, hv in extra.items():
        if hv:
            headers[hk] = hv

    current_url = "%s://%s%s" % (parts.scheme, parts.netloc, path)
    redirect_chain = []
    try:
        for hop in range(4):
            current = urllib.parse.urlsplit(current_url)
            request_path = current.path or "/"
            if current.query:
                request_path += "?" + current.query
            host, port = current.hostname, current.port
            ctx = ssl.create_default_context() if not INSECURE else ssl._create_unverified_context()
            conn = (http.client.HTTPSConnection(host, port, timeout=60, context=ctx)
                    if current.scheme == "https" else http.client.HTTPConnection(host, port, timeout=60))
            try:
                conn.request("POST", request_path, body=json.dumps(payload), headers=headers)
                res = conn.getresponse()
                content_type = str(res.getheader("Content-Type") or "").lower()
                raw = res.read()
                location = str(res.getheader("Location") or "").strip()
            finally:
                conn.close()
            path = request_path
            if res.status not in (301, 302, 303, 307, 308):
                break
            if not location:
                return None, "%s returned HTTP %s without a Location header." % (preset["label"], res.status)
            if hop >= 3:
                return None, "%s exceeded the safe AI redirect limit (3 hops)." % preset["label"]
            target_url = urllib.parse.urljoin(current_url, location)
            target = urllib.parse.urlsplit(target_url)
            if current.scheme == "https" and target.scheme != "https":
                return None, "%s attempted an unsafe HTTPS-to-HTTP redirect." % preset["label"]
            current_port = current.port or (443 if current.scheme == "https" else 80)
            target_port = target.port or (443 if target.scheme == "https" else 80)
            same_origin = (current.scheme == target.scheme and
                           (current.hostname or "").lower() == (target.hostname or "").lower() and
                           current_port == target_port)
            if not same_origin:
                # Never forward credentials to a different host. The redirect
                # is still followed so a public gateway can complete it, but a
                # protected target will return a clear 401 rather than receive
                # a key intended for another domain.
                headers.pop("Authorization", None)
                headers.pop("x-api-key", None)
                headers.pop("X-Api-Key", None)
            redirect_chain.append({"status": res.status, "sameOrigin": same_origin})
            current_url = target_url
    except (OSError, ssl.SSLError, http.client.HTTPException) as e:
        return None, "Could not reach %s: %s" % (preset["label"], type(e).__name__)

    data = None
    if raw:
        try:
            data = json.loads(raw)
        except ValueError:
            data = None

    if res.status >= 400:
        msg = None
        if isinstance(data, dict):
            err = data.get("error")
            if isinstance(err, dict):
                msg = err.get("message")
            elif isinstance(err, str):
                msg = err
        msg = (msg or ("%s %s" % (res.status, res.reason)))[:300]
        if redirect_chain and not redirect_chain[-1]["sameOrigin"]:
            msg += " — the provider redirected to another host, so the API key was intentionally removed. Configure the final API URL directly."
        # "model does not exist" / 404-for-a-model almost always means the
        # saved model id was retired or was never valid for this key — the
        # provider's own wording varies, but it always centers on "model" and
        # some form of not-found, so a keyword match catches it regardless of
        # exact phrasing. Point at the fix (the Model picker) rather than
        # leaving the person to guess what a bare 404 means.
        low = msg.lower()
        if "model" in low and ("does not exist" in low or "not found" in low or "not have access" in low
                                or "invalid model" in low or "unknown model" in low):
            msg += (" — open AI settings and pick a different model from the list; "
                    "this one may have been renamed or retired since it was last saved.")
        return None, msg

    if not raw:
        return None, ("%s returned HTTP %s with an empty body from %s. Check that the Base URL points "
                      "to the provider API (not its website) and that its API style is correct."
                      % (preset["label"], res.status, path))
    text = (ai_extract_sse_text(raw, effective_style)
            if "text/event-stream" in content_type or raw.lstrip().startswith(b"data:")
            else ai_extract_response_text(data, effective_style))
    if not text:
        if data is None:
            return None, ("%s returned HTTP %s as %s instead of JSON/SSE from %s. "
                          "The Base URL may point to a login page, proxy page, or wrong endpoint."
                          % (preset["label"], res.status, content_type or "an unknown content type", path))
        keys = ", ".join(sorted(str(k) for k in data.keys())[:8]) if isinstance(data, dict) else type(data).__name__
        return None, ("Unexpected response shape from %s at %s (HTTP %s; top-level fields: %s). "
                      "Select the matching API style: Chat Completions, Responses, or Anthropic Messages."
                      % (preset["label"], path, res.status, keys or "none"))
    return text, None


def ai_execute_request(settings, messages, provider_override=None):
    """Run a provider call on the dedicated bounded AI executor.

    Every AI surface (chat, docs, engineering and provider tests) goes through
    this boundary, so provider stalls/rate limits cannot consume interactive
    request workers. Transient failures get bounded retries and repeated
    failures open a short provider-scoped circuit breaker.
    """
    provider = str(settings.get("provider") or (provider_override or {}).get("id") or "gemini")
    try:
        return AI_EXECUTOR.execute(
            provider,
            lambda: ai_chat_request(settings, messages, provider_override),
        )
    except AIExecutorBusy as exc:
        return None, str(exc)
    except AICircuitOpen as exc:
        return None, str(exc)
    except AIExecutionTimeout as exc:
        return None, str(exc)
    except Exception:
        return None, "AI execution failed inside the isolated provider worker."


def _http_pool_key(parts, cfg, timeout):
    """Stable per-origin key for direct reusable HTTP connections."""
    return (
        str(parts.scheme or "").lower(),
        str(parts.hostname or "").lower(),
        int(parts.port or (443 if parts.scheme == "https" else 80)),
        bool(not INSECURE and cfg.get("verifySsl") is not False),
        str(cfg.get("customCaPath") or ""),
        str(cfg.get("clientCertPath") or ""),
        str(cfg.get("clientKeyPath") or ""),
        str(cfg.get("minimumTlsVersion") or ""),
        str(cfg.get("cipherSuites") or ""),
        str(cfg.get("disabledProtocols") or ""),
        int(timeout),
    )


_FAKE_SESSION_RE = re.compile(r"^sessionid=[0-9a-f]{32}$", re.I)


def _strip_fake_client_cookie(headers):
    """V100/V113: before V100 the page invented "sessionid=<uuid>; client=api-client" and sent it to every API
    (an old cached bundle or a request saved back then still carries it). Such a Cookie header kept servers
    from ever seeing their real cookies — drop those two parts, keep anything the user typed."""
    for name in [k for k in headers if k.lower() == "cookie"]:
        parts = [p.strip() for p in str(headers[name] or "").split(";") if p.strip()]
        if not any(p.lower() == "client=api-client" for p in parts):
            continue
        keep = [p for p in parts if p.lower() != "client=api-client" and not _FAKE_SESSION_RE.match(p)]
        if keep:
            headers[name] = "; ".join(keep)
        else:
            del headers[name]
    return headers


def perform(spec, log=True):
    """One HTTP call, with the connection details the console needs.

    http.client is used rather than urllib because the socket has to stay reachable
    while the response is read — that is where the addresses and the certificate come
    from. Redirects are followed by hand for the same reason.
    """
    cancel_token = spec.get("cancelToken")
    if cancel_token:
        with IN_FLIGHT_LOCK:
            if cancel_token in CANCELLED_TOKENS:
                CANCELLED_TOKENS.discard(cancel_token)
                return _failed(RuntimeError("Cancelled"), time.time(), log, spec)
    body, ctype = build_body(spec)
    headers = {k: v for k, v in (spec.get("headers") or {}).items()
               if k.lower() not in DROP_HEADERS}
    _strip_fake_client_cookie(headers)
    if ctype and not any(k.lower() == "content-type" for k in headers):
        headers["Content-Type"] = ctype

    cfg = spec.get("settings") or {}
    method = (spec.get("method") or "GET").upper()
    url = spec["url"]
    timeout = int(cfg.get("timeoutSeconds") or spec.get("timeout", 60))
    verify = not INSECURE and cfg.get("verifySsl") is not False
    ctx = ssl.create_default_context() if verify else ssl._create_unverified_context()
    proxy_url = str(cfg.get("proxyUrl") or "").strip()
    proxy_user = str(cfg.get("proxyUsername") or "").strip()
    proxy_pass = str(cfg.get("proxyPassword") or "")
    max_preview = max(64 * 1024, int(cfg.get("maxResponseBytes") or 5 * 1024 * 1024))
    policy_admin = _policy_admin(spec)                     # V111: Admin panel › System limits / network
    timeout, max_preview = FEATURE_FLAGS.caps(timeout, max_preview, policy_admin)
    started = time.time()

    custom_ca = str(cfg.get("customCaPath") or "").strip()
    client_cert = str(cfg.get("clientCertPath") or "").strip()
    client_key = str(cfg.get("clientKeyPath") or "").strip()
    try:
        if custom_ca:
            if not os.path.isfile(custom_ca):
                raise ValueError("Custom CA file does not exist: %s" % custom_ca)
            ctx.load_verify_locations(cafile=custom_ca)
        if client_cert:
            if not os.path.isfile(client_cert):
                raise ValueError("Client certificate does not exist: %s" % client_cert)
            if client_key and not os.path.isfile(client_key):
                raise ValueError("Client key does not exist: %s" % client_key)
            ctx.load_cert_chain(client_cert, keyfile=client_key or None,
                                password=cfg.get("clientKeyPassword") or None)
        minimum_tls = str(cfg.get("minimumTlsVersion") or "").strip().lower()
        tls_versions = {"1.2": ssl.TLSVersion.TLSv1_2, "tls1.2": ssl.TLSVersion.TLSv1_2,
                        "1.3": ssl.TLSVersion.TLSv1_3, "tls1.3": ssl.TLSVersion.TLSv1_3}
        if minimum_tls in tls_versions:
            ctx.minimum_version = tls_versions[minimum_tls]
    except (OSError, ssl.SSLError, ValueError) as e:
        return _failed(e, started, log, spec)

    # TLS options only bite on https; a rejected cipher string is a typo worth
    # reporting rather than silently ignoring.
    for name in [x.strip() for x in str(cfg.get("disabledProtocols") or "").split(",") if x.strip()]:
        flag = getattr(ssl, "OP_NO_" + name.upper().replace(".", "_").replace("TLSV", "TLSv"), None)
        if flag:
            ctx.options |= flag
    if str(cfg.get("cipherSuites") or "").strip():
        try:
            ctx.set_ciphers(cfg["cipherSuites"].strip())
        except ssl.SSLError as e:
            return _failed(ValueError("Cipher suite rejected: %s" % e), started, log, spec)

    follow = cfg.get("followRedirects") is not False
    max_redirects = max(0, int(cfg.get("maxRedirects") or 10))
    keep_method = bool(cfg.get("followOriginalMethod"))
    keep_auth = bool(cfg.get("followAuthorization"))
    drop_referer = bool(cfg.get("removeReferer"))
    encode_url = cfg.get("encodeUrl") is not False
    hops, net, redirects, timeline = [], {}, 0, []
    engineering = EngineeringService(store) if store is not None else None

    try:
        while True:
            parts = urllib.parse.urlsplit(url)
            if parts.scheme not in ("http", "https"):
                raise ValueError("Unsupported scheme: %s" % (parts.scheme or "(none)"))
            host, port = parts.hostname, parts.port
            refusal = FEATURE_FLAGS.network_refusal(host, port or (443 if parts.scheme == "https" else 80), policy_admin)
            if refusal:
                raise PermissionError(refusal)
            path = parts.path or "/"
            if encode_url:
                path = urllib.parse.quote(path, safe="/%:@&=+$,~*()!\\';?")
            if parts.query:
                path += "?" + parts.query

            send_headers = dict(headers)
            send_headers.setdefault("Host", parts.netloc)
            run_jar = RUN_JARS.get(spec.get("runId")) if spec.get("runId") else None
            if run_jar is not None and not any(k.lower() == "cookie" for k in send_headers):
                cookie_header = run_jar.header(url)
                if cookie_header:
                    send_headers["Cookie"] = cookie_header
            elif engineering and not cfg.get("disableCookieJar") and not any(k.lower() == "cookie" for k in send_headers):
                cookie_header = engineering.cookie_header(spec.get("userId"), url)
                if cookie_header:
                    send_headers["Cookie"] = cookie_header
            proxy_parts = urllib.parse.urlsplit(proxy_url) if proxy_url else None
            if proxy_parts and proxy_parts.hostname:
                refusal = FEATURE_FLAGS.network_refusal(proxy_parts.hostname, proxy_parts.port or 8080, policy_admin)
                if refusal:
                    raise PermissionError(refusal.replace("Blocked", "Proxy blocked", 1))
            request_path = path
            pool_key = None
            connection_reused = False
            # Proxy tunnels are intentionally not pooled yet: proxy auth/tunnel state can
            # vary independently of the target origin. Direct HTTP(S) calls use a tiny
            # per-worker keep-alive cache, which avoids repeated DNS/TCP/TLS setup.
            if proxy_parts and proxy_parts.hostname:
                dns_at = time.perf_counter()
                socket.getaddrinfo(proxy_parts.hostname, proxy_parts.port or 8080, type=socket.SOCK_STREAM)
                dns_ms = round((time.perf_counter() - dns_at) * 1000, 2)
                proxy_host, proxy_port = proxy_parts.hostname, proxy_parts.port or 8080
                if parts.scheme == "https":
                    conn = http.client.HTTPSConnection(proxy_host, proxy_port, timeout=timeout, context=ctx)
                    tunnel_headers = {}
                    pu = proxy_user or urllib.parse.unquote(proxy_parts.username or "")
                    pp = proxy_pass or urllib.parse.unquote(proxy_parts.password or "")
                    if pu:
                        token = base64.b64encode((pu + ":" + pp).encode()).decode()
                        tunnel_headers["Proxy-Authorization"] = "Basic " + token
                    conn.set_tunnel(host, port or 443, headers=tunnel_headers)
                else:
                    conn = http.client.HTTPConnection(proxy_host, proxy_port, timeout=timeout)
                    request_path = url
                    pu = proxy_user or urllib.parse.unquote(proxy_parts.username or "")
                    pp = proxy_pass or urllib.parse.unquote(proxy_parts.password or "")
                    if pu:
                        token = base64.b64encode((pu + ":" + pp).encode()).decode()
                        send_headers.setdefault("Proxy-Authorization", "Basic " + token)
            else:
                pool_key = _http_pool_key(parts, cfg, timeout)
                def _new_connection():
                    if parts.scheme == "https":
                        return http.client.HTTPSConnection(host, port, timeout=timeout, context=ctx)
                    return http.client.HTTPConnection(host, port, timeout=timeout)
                conn, connection_reused = HTTP_CONNECTION_POOL.acquire(pool_key, _new_connection, timeout=timeout)
                if connection_reused:
                    dns_ms = 0.0
                else:
                    dns_at = time.perf_counter()
                    socket.getaddrinfo(host, port or (443 if parts.scheme == "https" else 80), type=socket.SOCK_STREAM)
                    dns_ms = round((time.perf_counter() - dns_at) * 1000, 2)
            if cancel_token:
                with IN_FLIGHT_LOCK:
                    if cancel_token in CANCELLED_TOKENS:
                        CANCELLED_TOKENS.discard(cancel_token)
                        if pool_key is not None:
                            HTTP_CONNECTION_POOL.discard(pool_key, conn)
                        raise RuntimeError("Cancelled")
                    IN_FLIGHT[cancel_token] = conn

            if connection_reused:
                connected = 0.0
            else:
                connect_at = time.perf_counter()
                conn.connect()
                connected = round((time.perf_counter() - connect_at) * 1000, 2)
            net = socket_details(conn.sock, verify)
            net["connectMs"] = connected
            net["connectionReused"] = connection_reused
            if isinstance(net.get("tls"), dict):
                net["tls"]["reused"] = connection_reused

            request_at = time.perf_counter()
            try:
                conn.request(method, request_path, body=body, headers=send_headers)
                res = conn.getresponse()
            except (http.client.RemoteDisconnected, ConnectionResetError, BrokenPipeError, ConnectionAbortedError):
                # V89: a kept-alive connection the server had already closed while it sat idle in the pool
                # ("Remote end closed connection without response" after a few ms). Browsers and urllib3 retry
                # this once on a fresh connection; the request never reached the API, so it is safe to resend.
                if not connection_reused or pool_key is None:
                    raise
                HTTP_CONNECTION_POOL.discard(pool_key, conn)
                conn = _new_connection()
                connect_at = time.perf_counter()
                conn.connect()
                connected = round((time.perf_counter() - connect_at) * 1000, 2)
                connection_reused = False
                net["connectMs"] = connected; net["connectionReused"] = False; net["retriedStaleConnection"] = True
                if cancel_token:
                    with IN_FLIGHT_LOCK:
                        IN_FLIGHT[cancel_token] = conn
                request_at = time.perf_counter()
                conn.request(method, request_path, body=body, headers=send_headers)
                res = conn.getresponse()
            ttfb_ms = round((time.perf_counter() - request_at) * 1000, 2)
            download_at = time.perf_counter()
            raw = res.read(max_preview + 1)
            wire_preview_size = len(raw)
            truncated = wire_preview_size > max_preview
            if truncated:
                raw = raw[:max_preview]
            download_ms = round((time.perf_counter() - download_at) * 1000, 2)
            pairs = [(k.lower(), v) for k, v in res.getheaders()]
            response_connection = (res.getheader("Connection") or "").lower()
            request_connection = next((str(v).lower() for k, v in send_headers.items() if k.lower() == "connection"), "")
            reusable = (
                pool_key is not None and not truncated
                and response_connection != "close" and request_connection != "close"
                and not (cancel_token and cancel_token in CANCELLED_TOKENS)
            )
            if pool_key is not None:
                HTTP_CONNECTION_POOL.release(pool_key, conn, reusable=reusable)
            else:
                conn.close()
            hops.append({"url": url, "status": res.status, "statusText": res.reason})
            timeline.append({"url": url, "dnsMs": dns_ms, "connectMs": connected,
                             "ttfbMs": ttfb_ms, "downloadMs": download_ms,
                             "connectionReused": connection_reused,
                             "totalMs": round(dns_ms + connected + ttfb_ms + download_ms, 2)})
            if run_jar is not None:
                run_jar.capture(url, [v for k, v in pairs if k == "set-cookie"])
            elif engineering and not cfg.get("disableCookieJar"):
                engineering.capture_cookies(spec.get("userId"), url, [v for k, v in pairs if k == "set-cookie"])
            response_host = parts.hostname

            location = res.getheader("Location")
            if (follow and res.status in (301, 302, 303, 307, 308)
                    and location and redirects < max_redirects):
                redirects += 1
                previous_host = parts.netloc
                url = urllib.parse.urljoin(url, location)
                if urllib.parse.urlsplit(url).netloc != previous_host and not keep_auth:
                    headers.pop("Authorization", None)     # credentials stay on their host
                if drop_referer:
                    headers.pop("Referer", None)
                if (res.status in (301, 302, 303) and method not in ("GET", "HEAD")
                        and not keep_method):
                    method, body = "GET", None
                    headers.pop("Content-Type", None)
                continue
            break
    except ssl.SSLError as e:
        try:
            if locals().get("pool_key") is not None:
                HTTP_CONNECTION_POOL.discard(pool_key, locals().get("conn"))
        except Exception:
            pass
        return _failed(e, started, log, spec)
    except (socket.gaierror, OSError, ValueError, http.client.HTTPException) as e:
        try:
            if locals().get("pool_key") is not None:
                HTTP_CONNECTION_POOL.discard(pool_key, locals().get("conn"))
        except Exception:
            pass
        # A cancelled call lands here too: closing the socket from the /api/cancel
        # thread makes whatever this thread was blocked on (connect/read) raise
        # exactly this kind of error, so it is reported the same honest way any
        # other dropped connection would be, rather than needing special-casing.
        if cancel_token and cancel_token not in IN_FLIGHT:
            return _failed(RuntimeError("Cancelled"), started, log, spec)
        return _failed(e, started, log, spec)
    except Exception as e:                                     # noqa: BLE001
        try:
            if locals().get("pool_key") is not None:
                HTTP_CONNECTION_POOL.discard(pool_key, locals().get("conn"))
        except Exception:
            pass
        return _failed(e, started, log, spec)
    finally:
        if cancel_token:
            with IN_FLIGHT_LOCK:
                IN_FLIGHT.pop(cancel_token, None)
                CANCELLED_TOKENS.discard(cancel_token)

    elapsed = int((time.time() - started) * 1000)
    # `dict(pairs)` used to keep only the LAST value of any repeated header — invisible
    # for singleton headers like Date or Server, but silently dropped all but one
    # Set-Cookie, which is why a response with several cookies only ever showed one.
    # Every value is kept here: repeats join with ", " per RFC 7230 §3.2.2, except
    # Set-Cookie, which never combines safely (Expires contains a comma) and is
    # newline-joined instead, then split back apart on the client for the Cookies tab.
    grouped = {}
    for k, v in pairs:
        grouped.setdefault(k, []).append(v)
    headers = {k: ("\n".join(v) if k == "set-cookie" else ", ".join(v))
              for k, v in grouped.items()}
    content_length = None
    try:
        if headers.get("content-length"):
            content_length = int(str(headers.get("content-length")).split(",", 1)[0].strip())
    except (TypeError, ValueError):
        content_length = None
    content_encoding = headers.get("content-encoding")
    # A partial gzip/deflate stream cannot be decompressed reliably. Keep the raw
    # preview for truncated responses and only decode complete payloads.
    if not bool(locals().get("truncated", False)):
        raw = decode(raw, content_encoding)
    out = {"status": res.status, "statusText": res.reason or "", "time": elapsed,
           "headers": headers, "size": len(raw),
           "wirePreviewSize": int(locals().get("wire_preview_size", len(raw))),
           "contentLength": content_length, "contentEncoding": content_encoding,
           "rawHeaders": "\r\n".join("%s: %s" % kv for kv in pairs),
           "net": net, "timeline": timeline, "redirects": hops[:-1], "finalUrl": url,
           "host": response_host, "truncated": bool(locals().get("truncated", False)),
           "previewLimit": max_preview,
           # What actually went on the wire (Host, Cookie from the jar, Content-Type…), for the Runner console.
           "requestHeaders": dict(locals().get("send_headers") or headers)}
    try:
        out["body"] = raw.decode("utf-8")
    except UnicodeDecodeError:
        out["body"] = ""
        out["binary"] = base64.b64encode(raw[:64_000]).decode("ascii")
        out["bytes"] = len(raw)
    OBSERVABILITY.observe("request.remote_ms", elapsed)
    OBSERVABILITY.observe("network.dns_ms", sum(float(x.get("dnsMs") or 0) for x in timeline))
    OBSERVABILITY.observe("network.connect_ms", sum(float(x.get("connectMs") or 0) for x in timeline))
    OBSERVABILITY.observe("network.ttfb_ms", sum(float(x.get("ttfbMs") or 0) for x in timeline))
    OBSERVABILITY.observe("network.download_ms", sum(float(x.get("downloadMs") or 0) for x in timeline))
    OBSERVABILITY.increment("request.success" if 200 <= int(out.get("status") or 0) < 400 else "request.http_error")
    OBSERVABILITY.event("request.completed", method=spec.get("method"), status=out.get("status"), durationMs=elapsed, reused=bool(net.get("connectionReused")))
    if log:
        console_add(spec, out, headers, spec.get("userId"))
    return out


def _failed(err, started, log, spec):
    reason = getattr(err, "reason", err)
    out = {"error": str(reason) or type(err).__name__, "hint": hint_for(reason),
           "time": int((time.time() - started) * 1000)}
    OBSERVABILITY.observe("request.remote_ms", out["time"])
    OBSERVABILITY.increment("request.failed")
    OBSERVABILITY.event("request.failed", method=spec.get("method"), durationMs=out["time"], errorType=type(reason).__name__)
    if log:
        console_add(spec, out, spec.get("headers") or {}, spec.get("userId"))
    return out


def _persist_request_side_effects(spec, res, user_id):
    """Persist history/last-response after the network result is already available."""
    persist_started = time.perf_counter()
    try:
        store.add_history(spec, res, user_id=user_id)
        if spec.get("requestId"):
            store.save_response({
                "requestId": spec["requestId"], "kind": "last",
                "method": spec.get("method"), "url": spec.get("url"),
                "status": res.get("status", 0), "statusText": res.get("statusText", ""),
                "time": res.get("time", 0), "size": res.get("size", 0),
                "reqHeaders": spec.get("headers") or {}, "reqBody": spec.get("raw") or "",
                "headers": res.get("headers") or {}, "body": res.get("body") or "",
                "error": res.get("error")}, user_id=user_id)
        elapsed_ms = round((time.perf_counter() - persist_started) * 1000, 2)
        OBSERVABILITY.observe("persistence.side_effect_ms", elapsed_ms)
        return elapsed_ms
    except Exception as exc:                             # noqa: BLE001
        print("could not store history:", exc)
        raise


def _perform_and_record(spec, defer_persistence=False):
    """Execute one outbound request and record its normal side effects.

    Interactive jobs set defer_persistence=True so DB history/last-response writes
    happen after the response is visible to the UI. Synchronous runner/workflow
    callers retain the previous immediately-persisted semantics.
    """
    res = perform(spec)
    print("%-6s %-4s %5sms  %s" % (spec.get("method", "?"), res.get("status", "ERR"),
                                   res.get("time", "-"), spec.get("url", "")))
    if res.get("error"):
        print("       %s" % res["error"])
    res["validation"] = check_schemas(spec.get("requestId"), spec, res)
    record_metric(spec, res, "send", None, spec.get("requestId"), spec.get("name"))
    uid = spec.get("userId") or current_user_id()
    if defer_persistence:
        # Make small detached copies because the caller/UI may mutate request state
        # while this task is waiting in the persistence queue.
        persist_spec = dict(spec)
        persist_spec["headers"] = dict(spec.get("headers") or {})
        persist_res = dict(res)
        persist_res["headers"] = dict(res.get("headers") or {})
        try:
            PERSISTENCE_EXECUTOR.submit(_persist_request_side_effects, persist_spec, persist_res, uid)
            res.setdefault("performance", {})["persistence"] = "queued"
        except PersistenceExecutorBusy:
            # History is user-visible data, so under sustained DB overload we prefer
            # a rare synchronous fallback over silently dropping it.
            ms = _persist_request_side_effects(persist_spec, persist_res, uid)
            res.setdefault("performance", {}).update({"persistence": "sync-fallback", "persistenceMs": ms})
    else:
        try:
            ms = _persist_request_side_effects(spec, res, uid)
            res.setdefault("performance", {}).update({"persistence": "complete", "persistenceMs": ms})
        except Exception:
            pass
    return res


# --------------------------------------------------------------------------- #
#  Access log — who is actually connecting to this process                     #
# --------------------------------------------------------------------------- #
# Separate from CONSOLE below: that is the outbound calls THIS app makes on a
# user's behalf; this is every INBOUND request that reaches the server itself,
# regardless of whose account (or no account at all) made it — the thing worth
# knowing once the process is reachable from more than just this one machine.
#
# Buffered the same way metrics_samples is (see METRIC_BUFFER/flush_metrics
# above): appending to a list in memory is effectively free, so every single
# request can do it, but a real disk write per request — on top of everything
# else already hitting SQLite — is not something to add for a log entry alone.
# The buffer is flushed to the access_log table in batches instead, either
# once it fills or on metrics_flusher's existing once-a-second tick.
ACCESS_LOG_BUFFER = []
ACCESS_LOG_LOCK = threading.Lock()
ACCESS_LOG_SQL = ("INSERT INTO access_log (id, ip, method, route, username, created_at)"
                  " VALUES (?,?,?,?,?,?)")
ACCESS_LOG_KEEP = 5000                  # rows kept once pruning runs
ACCESS_LOG_WRITES = [0]


def record_access(ip, method, route, username):
    if not FEATURE_FLAGS.access_log_on():                  # V111: Admin panel › System › Access log
        return
    row = (uuid.uuid4().hex, ip, method, route, username, now_iso())
    with ACCESS_LOG_LOCK:
        ACCESS_LOG_BUFFER.append(row)
        full = len(ACCESS_LOG_BUFFER) >= 200
    if full:
        flush_access_log()


def flush_access_log():
    with ACCESS_LOG_LOCK:
        if not ACCESS_LOG_BUFFER:
            return
        rows, ACCESS_LOG_BUFFER[:] = list(ACCESS_LOG_BUFFER), []
    try:
        store.many(ACCESS_LOG_SQL, rows)
    except Exception as e:                                     # noqa: BLE001
        print("access log not recorded:", e)
        return
    ACCESS_LOG_WRITES[0] += 1
    if ACCESS_LOG_WRITES[0] % 10 == 0:
        edge = store.all("SELECT created_at FROM access_log ORDER BY created_at DESC"
                         " LIMIT 1 OFFSET ?", (ACCESS_LOG_KEEP,))
        if edge:
            store.run("DELETE FROM access_log WHERE created_at < ?", (edge[0]["created_at"],))


# --------------------------------------------------------------------------- #
#  Console and terminal                                                        #
# --------------------------------------------------------------------------- #
CONSOLE = []
CONSOLE_LOCK = threading.Lock()
CONSOLE_SEQ = [0]
CONSOLE_MAX = 200
CONSOLE_PREVIEW = 4_000             # what the polling feed carries
# Nothing is cut from a console body. Memory is bounded by dropping whole old
# entries instead, so whatever you open is the response exactly as it arrived.
CONSOLE_BYTES = 60_000_000


def _redact_header_map(headers):
    secret_names = {"authorization", "proxy-authorization", "cookie", "set-cookie",
                    "x-api-key", "api-key", "x-auth-token"}
    out = {}
    for k, v in dict(headers or {}).items():
        out[k] = "••••••" if str(k).lower() in secret_names or any(x in str(k).lower() for x in ("token", "secret", "password", "apikey", "api-key")) else v
    return out


_REDACT_RULES = (
    (re.compile(r'(?i)(\"?(?:password|token|access_token|refresh_token|client_secret|api[_-]?key)\"?\s*[:=]\s*\")([^\"]+)(\")'),
     r'\1••••••\3', ("password", "token", "access_token", "refresh_token", "client_secret", "api_key", "api-key", "apikey"), True),
    (re.compile(r'(?i)(Bearer\s+)[A-Za-z0-9._~+\-/=]+'), r'\1••••••', ("bearer",), False),
)


def _redact_body_text(value):
    """Mask passwords / tokens / API keys and Bearer credentials in a body kept by the console.
    V115: same result as running the two patterns over the whole text, but they are only tried where one of their
    keywords occurs (found with str.find), so a 5 MB response no longer costs ~350 ms of regex scanning."""
    text = str(value or "")
    if not text:
        return text
    low = text.lower()
    exact = len(low) == len(text) and (text.isascii() or not any(ch in text for ch in "ſKİı"))
    for pattern, repl, keys, quote in _REDACT_RULES:
        if not exact:                                  # unusual Unicode letters: the plain way
            text = pattern.sub(repl, text); low = text.lower()
            exact = len(low) == len(text)
            continue
        starts = set()
        for key in keys:
            i = low.find(key)
            while i != -1:
                starts.add(i)
                if quote and i and text[i - 1] == '"':
                    starts.add(i - 1)
                i = low.find(key, i + 1)
        if not starts:
            continue
        out, last = [], 0
        for s in sorted(starts):
            if s < last:
                continue
            m = pattern.match(text, s)
            if m:
                out.append(text[last:s]); out.append(m.expand(repl)); last = m.end()
        if out:
            out.append(text[last:]); text = "".join(out); low = text.lower()
    return text


def _persist_console_trace(entry):
    workspace_store = globals().get("store")
    if workspace_store is None or not entry.get("userId"):
        return
    spans = []
    for index, hop in enumerate(entry.get("timeline") or []):
        spans.append({"kind": "network", "name": "Hop %d" % (index + 1),
                      "status": "error" if entry.get("error") else "completed",
                      "durationMs": sum(float(hop.get(key) or 0) for key in ("dnsMs", "connectMs", "ttfbMs", "downloadMs")),
                      "output": {"url": hop.get("url"), "status": entry.get("status"),
                                 "dnsMs": hop.get("dnsMs"), "connectMs": hop.get("connectMs"),
                                 "ttfbMs": hop.get("ttfbMs"), "downloadMs": hop.get("downloadMs"),
                                 "connectionReused": hop.get("connectionReused")}})
    # Trace explorer detail: the console keeps only the last 200 exchanges in memory, so the trace stores
    # its own redacted, size-capped copy of the request and response (input/output of an "exchange" span;
    # the list endpoint never reads spans, so pages stay small).
    def _cap(text, limit):
        text = str(text or "")
        return (text[:limit], True) if len(text) > limit else (text, False)
    req_body, req_cut = _cap(entry.get("requestBody"), 16_000)
    res_body, res_cut = _cap(entry.get("responseBody"), 64_000)
    spans.insert(0, {"kind": "exchange", "name": "HTTP exchange",
                     "status": "error" if entry.get("error") or int(entry.get("status") or 0) >= 400 else "completed",
                     "durationMs": entry.get("time") or 0,
                     "input": {"method": entry.get("method"), "url": entry.get("url"),
                               "headers": entry.get("requestHeaders") or {}, "body": req_body, "truncated": req_cut},
                     "output": {"status": entry.get("status"), "headers": entry.get("responseHeaders") or {},
                                "body": res_body, "truncated": res_cut, "error": entry.get("error") or ""},
                     "error": entry.get("error") or ""})
    EngineeringService(workspace_store).platform.post("/api/engineering/traces", {
        "kind": "request", "name": "%s %s" % (entry["method"], entry["url"]),
        "status": "error" if entry.get("error") or int(entry.get("status") or 0) >= 400 else "completed",
        "durationMs": entry.get("time") or 0, "metadata": {"method": entry["method"],
            "url": entry["url"], "status": entry.get("status"), "consoleId": entry["id"]},
        "spans": spans,
    }, entry["userId"])
    if entry.get("error") or int(entry.get("status") or 0) >= 400:
        EngineeringService(workspace_store).platform.post("/api/engineering/errors", {
            "type": "http", "title": entry.get("error") or "%s returned HTTP %s" % (entry["url"], entry.get("status")),
            "sample": {"method": entry["method"], "url": entry["url"], "status": entry.get("status"),
                       "hint": entry.get("hint"), "consoleId": entry["id"]},
        }, entry["userId"])


def console_add(spec, res, sent_headers, user_id=None):
    entry = {
        "id": CONSOLE_SEQ[0] + 1,
        "userId": user_id if user_id is not None else current_user_id(),
        "at": now_iso(),
        "method": spec.get("method", "GET"),
        "url": spec.get("url", ""),
        "executionId": spec.get("executionId") or res.get("executionId") or "",
        "runId": spec.get("runId") or "",
        "tabId": spec.get("tabId") or "",
        "requestId": spec.get("requestId") or "",
        "status": res.get("status", 0),
        "statusText": res.get("statusText", ""),
        "time": res.get("time", 0),
        "size": res.get("size", 0),
        "error": res.get("error"),
        "hint": res.get("hint"),
        "network": res.get("net") or {},
        "timeline": res.get("timeline") or [],
        "redirects": res.get("redirects") or [],
        "requestHeaders": _redact_header_map(sent_headers),
        "requestBody": _redact_body_text(spec.get("raw") or ""),
        "responseHeaders": _redact_header_map(res.get("headers") or {}),
        "responseBody": _redact_body_text(res.get("body") or ""),
    }
    with CONSOLE_LOCK:
        CONSOLE_SEQ[0] += 1
        CONSOLE.append(entry)
        del CONSOLE[:-CONSOLE_MAX]
        total = sum(len(e["responseBody"]) + len(e["requestBody"]) for e in CONSOLE)
        while total > CONSOLE_BYTES and len(CONSOLE) > 1:
            gone = CONSOLE.pop(0)
            total -= len(gone["responseBody"]) + len(gone["requestBody"])
    # Trace/error persistence is observability, not request critical path.
    try:
        PERSISTENCE_EXECUTOR.submit(_persist_console_trace, dict(entry))
    except PersistenceExecutorBusy:
        pass
    except Exception as exc:  # trace persistence must never fail a request
        print("trace capture skipped:", exc)
    return entry


def preview(entry):
    """The feed sends a shortened copy; the full bodies are fetched when an entry
    is unfolded, so polling stays cheap even after a 5 MB response."""
    light = dict(entry)
    for field in ("requestBody", "responseBody"):
        text = entry.get(field) or ""
        light[field] = text[:CONSOLE_PREVIEW]
        light[field + "Length"] = len(text)
        light[field + "Full"] = len(text) <= CONSOLE_PREVIEW
    return light


def console_since(after, user_id=None):
    # A single in-memory feed shared by every request the server makes for anyone —
    # without this filter, one signed-in user could watch another user's live
    # traffic (headers and bodies included) simply by having the Console open.
    uid = user_id if user_id is not None else current_user_id()
    with CONSOLE_LOCK:
        mine = [e for e in CONSOLE if e["id"] > after and e.get("userId") == uid]
        return [preview(e) for e in mine], CONSOLE_SEQ[0]


def console_entry(entry_id, user_id=None):
    uid = user_id if user_id is not None else current_user_id()
    with CONSOLE_LOCK:
        for e in CONSOLE:
            if e["id"] == entry_id and e.get("userId") == uid:
                return e
    return None


# --------------------------------------------------------------------------- #
#  Variables and the collection runner                                         #
# --------------------------------------------------------------------------- #
VAR = re.compile(r"\{\{\s*([\w.\-$]+)\s*\}\}")


def substitute(value, vars_):
    """{{name}} -> its value; {{$guid}}, {{$timestamp}}, {{$randomEmail}}… -> a new value each time (V98,
    Postman dynamic variables, app/services/dynamic_vars.py). A variable defined with the same name wins."""
    if not isinstance(value, str):
        return value
    from .services.dynamic_vars import GENERATORS as _DYN
    vars_ = vars_ or {}

    # V102: the same rules as the browser's AEWDynamicVars.substitute (dynamic-vars.js), checked by
    # tests/fixtures/substitute_cases.json: defined variable > dynamic one > left as is; a value that itself
    # holds {{other}} is resolved again, up to 8 levels; None becomes "".
    def one(m):
        k = m.group(1)
        if k in vars_:
            v = vars_[k]
            return "" if v is None else str(v)
        if k in _DYN:
            return _DYN[k]()
        return m.group(0)
    if "{{" not in value:
        return value
    for _ in range(8):
        nxt = VAR.sub(one, value)
        if nxt == value:
            break
        value = nxt
    return value


def materialize(request, vars_):
    """Apply {{variables}} to every part of a request spec."""
    out = dict(request)
    out["url"] = substitute(request.get("url", ""), vars_)
    out["headers"] = {substitute(k, vars_): substitute(v, vars_)
                      for k, v in (request.get("headers") or {}).items()}
    out["raw"] = substitute(request.get("raw"), vars_) if request.get("raw") else None
    out["form"] = [
        ({"k": substitute(f.get("k", ""), vars_),
          "fileName": substitute(f.get("fileName", ""), vars_),
          "fileMime": f.get("fileMime", ""), "fileData": f.get("fileData", "")}
         if f.get("fileData") else
         {"k": substitute(f.get("k", ""), vars_), "v": substitute(f.get("v", ""), vars_)})
        for f in (request.get("form") or [])
    ]
    return out


RUNS = {}
RUNS_LOCK = threading.Lock()
RUN_JARS = {}        # run id -> RunCookieJar (only for runs using the cookie options)


class RunCookieJar:
    """A cookie jar that lives for one collection run (Postman's runner cookie options).

    "Run collection without using stored cookies" → starts empty instead of from the workspace jar.
    "Save cookies after collection run"            → what the run received is written to the workspace
                                                      jar when the run ends; otherwise it is dropped.
    Cookies set by one request are always sent by the next requests of the same run."""

    def __init__(self, store, uid, use_stored=True):
        self.uid, self.lock, self.cookies, self.received = uid, threading.Lock(), {}, []
        if use_stored and uid:
            try:
                for row in store.all("SELECT name,value,domain,path,secure,expires_at FROM cookie_jar WHERE user_id = ?", (uid,)):
                    self.cookies[(str(row.get("domain") or "").lstrip(".").lower(), row.get("path") or "/", row.get("name"))] = {
                        "value": row.get("value") or "", "secure": bool(row.get("secure")), "expires": row.get("expires_at")}
            except Exception as exc:                           # noqa: BLE001
                print("run cookie jar: could not load stored cookies:", exc)

    def header(self, url):
        parts = urllib.parse.urlsplit(url)
        host, req_path, secure = (parts.hostname or "").lower(), parts.path or "/", parts.scheme == "https"
        now = datetime.now(timezone.utc).astimezone()
        out = []
        with self.lock:
            items = sorted(self.cookies.items(), key=lambda kv: -len(kv[0][1]))
        for (domain, path, name), c in items:
            if host != domain and not host.endswith("." + domain):
                continue
            if not req_path.startswith(path) or (c["secure"] and not secure):
                continue
            if c.get("expires"):
                try:
                    exp = c["expires"]
                    when = datetime.fromisoformat(str(exp)) if "T" in str(exp) else parsedate_to_datetime(str(exp))
                    if when.astimezone() <= now:
                        continue
                except Exception:                              # noqa: BLE001
                    pass
            out.append("%s=%s" % (name, c["value"]))
        return "; ".join(out)

    def capture(self, url, raw_values):
        raw_values = [v for v in raw_values or [] if v]
        if not raw_values:
            return
        host = (urllib.parse.urlsplit(url).hostname or "").lower()
        with self.lock:
            self.received.append((url, raw_values))
            for raw in raw_values:
                jar = SimpleCookie()
                try:
                    jar.load(raw)
                except Exception:                              # noqa: BLE001
                    continue
                for name, m in jar.items():
                    key = ((m["domain"] or host).lstrip(".").lower(), m["path"] or "/", name)
                    if m["max-age"] not in ("", None) and str(m["max-age"]).lstrip("-").isdigit() and int(m["max-age"]) <= 0:
                        self.cookies.pop(key, None)
                        continue
                    self.cookies[key] = {"value": m.value, "secure": bool(m["secure"]), "expires": m["expires"] or None}

    def save(self, store):
        try:
            eng = EngineeringService(store)
            for url, raws in self.received:
                eng.capture_cookies(self.uid, url, raws)
        except Exception as exc:                               # noqa: BLE001
            print("run cookie jar: could not save cookies:", exc)


def _var_text(v):
    if v is None:
        return None
    if isinstance(v, (dict, list)):
        return json.dumps(v, ensure_ascii=False)
    if isinstance(v, bool):
        return "true" if v else "false"
    return str(v)


def _script_task(run_id, state, kind, payload):
    """Ask the browser that started the run to execute a pre-request / test script in its sandbox
    (there is no JavaScript engine in the server). Returns the result, or None when no browser is
    serving this run — then the run carries on exactly as before (variables unchanged)."""
    if not state.get("bridge") or state.get("bridgeDead") or state.get("stop"):
        return None
    tid = uuid.uuid4().hex
    ev = threading.Event()
    slot = {"task": dict(payload, id=tid, kind=kind), "event": ev, "claimed": False, "result": None}
    with RUNS_LOCK:
        state.setdefault("tasks", {})[tid] = slot
    deadline_claim = time.time() + 12
    while not ev.wait(0.05):
        if state.get("stop"):
            break
        if not slot["claimed"] and time.time() > deadline_claim:
            state["bridgeDead"] = True             # nobody is polling: stop asking for this run
            print("  run %s: no browser is running scripts — continuing without them" % run_id[:6])
            break
        if slot["claimed"] and time.time() > deadline_claim + 45:
            break
    with RUNS_LOCK:
        state.get("tasks", {}).pop(tid, None)
    return slot["result"]


def _apply_script_vars(state, result):
    """pm.environment / pm.collectionVariables / pm.variables changes → the run's variable scopes."""
    if not result:
        return
    with RUNS_LOCK:
        for scope, key in (("environment", "envVars"), ("collectionVariables", "collectionVars"), ("variables", "localVars"),
                           ("globals", "globalVars")):
            changes = result.get(scope) or {}
            if not isinstance(changes, dict):
                continue
            target = state.setdefault(key, {})
            for k, v in changes.items():
                v = _var_text(v)
                if v is None:
                    target.pop(str(k), None)
                    if scope == "environment":
                        state.setdefault("envUnset", set()).add(str(k))
                    elif scope in ("collectionVariables", "globals"):
                        state.setdefault("collectionUnset" if scope == "collectionVariables" else "globalUnset", set()).add(str(k))
                else:
                    target[str(k)] = v
                    if scope == "environment":
                        state.setdefault("envUnset", set()).discard(str(k))
                    elif scope in ("collectionVariables", "globals"):
                        state.setdefault("collectionUnset" if scope == "collectionVariables" else "globalUnset", set()).discard(str(k))


def _run_vars(state, row):
    """Postman precedence: local > iteration data > environment > collection."""
    with RUNS_LOCK:
        merged = dict(state.get("globalVars") or {})              # V101: global < collection
        merged.update(state.get("collectionVars") or {})
        merged.update(state.get("envVars") or {})
    merged.update({str(k): "" if v is None else str(v) for k, v in (row or {}).items()})
    with RUNS_LOCK:
        merged.update(state.get("localVars") or {})
    return merged


def start_run(cfg, store):
    run_id = uuid.uuid4().hex
    requests_ = cfg.get("requests") or []

    if cfg.get("mode") == "performance":
        # Time-bound rather than iteration-bound: total is unknown up front, so the
        # progress bar in the UI tracks elapsed time instead of a call count.
        with RUNS_LOCK:
            RUNS[run_id] = {"id": run_id, "status": "running", "done": 0, "total": 0,
                            "items": [], "started": now_iso(), "stop": False,
                            "name": cfg.get("name", "Run"), "mode": "performance",
                            "userId": cfg.get("userId")}
        cfg = dict(cfg, source="Performance")
        store.start_run(run_id, cfg, 0)
        threading.Thread(target=_execute_performance, args=(run_id, cfg, requests_, store),
                         daemon=True).start()
        return run_id, 0

    rows = cfg.get("data") or [{}]
    iterations = max(1, int(cfg.get("iterations") or len(rows)))
    if not cfg.get("data"):
        rows = [{}] * iterations
    else:
        rows = rows[:iterations]
    total = len(rows) * len(requests_)

    env0 = {str(k): "" if v is None else str(v) for k, v in (cfg.get("env") or {}).items()}
    with RUNS_LOCK:
        RUNS[run_id] = {"id": run_id, "status": "running", "done": 0, "total": total,
                        "items": [], "started": now_iso(), "stop": False,
                        "name": cfg.get("name", "Run"), "userId": cfg.get("userId"),
                        # V12 runner options (Postman "Advanced settings")
                        "bridge": bool(cfg.get("scriptBridge")), "tasks": {},
                        "envVars": dict(env0), "envInitial": dict(env0), "localVars": {},
                        "iterationCount": len(rows),
                        "collectionVars": {str(k): "" if v is None else str(v)
                                           for k, v in (cfg.get("collectionVariables") or {}).items()},
                        "collectionInitial": {str(k): "" if v is None else str(v)
                                              for k, v in (cfg.get("collectionVariables") or {}).items()},
                        "options": run_options(cfg)}
    opts = RUNS[run_id]["options"]
    if opts["noStoredCookies"] or not opts["saveCookies"]:
        RUN_JARS[run_id] = RunCookieJar(store, cfg.get("userId"), use_stored=not opts["noStoredCookies"])
    store.start_run(run_id, cfg, total)
    threading.Thread(target=_execute, args=(run_id, cfg, rows, requests_, store),
                     daemon=True).start()
    return run_id, total


def run_options(cfg):
    """Runner advanced settings; missing keys keep the pre-V12 behaviour (monitors, CLI, flows)."""
    adv = cfg.get("advanced") or {}
    pick = lambda k, d: bool(adv[k]) if k in adv else bool(cfg.get(k, d))
    return {"persistResponses": pick("persistResponses", True), "disableLogs": pick("disableLogs", False),
            "stopOnError": pick("stopOnError", False), "keepVariableValues": pick("keepVariableValues", True),
            "noStoredCookies": pick("noStoredCookies", False), "saveCookies": pick("saveCookies", True)}


def _execute_performance(run_id, cfg, requests_, store):
    """N virtual users, each looping over every selected request back to back for a
    fixed duration. Aggregate timing goes to `metrics_samples` (already indexed for
    exactly this kind of rollup); no per-call body is kept, so an hours-long soak
    test does not fill the database with request/response transcripts."""
    vusers = max(1, min(200, int(cfg.get("virtualUsers") or 1)))
    duration = max(1, int(cfg.get("durationSeconds") or 60))
    env = cfg.get("env") or {}
    deadline = time.time() + duration
    state = RUNS[run_id]
    counts = {"ok": 0, "fail": 0}
    counts_lock = threading.Lock()
    limited_admin = _policy_admin({"userId": cfg.get("userId")})

    def worker():
        while time.time() < deadline and not state["stop"]:
            for r in requests_:
                if time.time() >= deadline or state["stop"]:
                    break
                spec = materialize(r, env)
                spec["userId"] = cfg.get("userId")
                # V111: the per-user rate limit paces the virtual users (until the run's time is up)
                if not FEATURE_FLAGS.rate_wait(spec["userId"], limited_admin, should_stop=lambda: state["stop"], deadline=deadline):
                    break
                res = perform(spec, log=False)
                failed = bool(res.get("error")) or not (200 <= res.get("status", 0) < 400)
                record_metric(spec, res, "performance", run_id, r.get("requestId"), r.get("name"),
                              user_id=cfg.get("userId"))
                with counts_lock:
                    if failed:
                        counts["fail"] += 1
                    else:
                        counts["ok"] += 1
                    state["done"] = counts["ok"] + counts["fail"]

    threads = [threading.Thread(target=worker, daemon=True) for _ in range(vusers)]
    for th in threads:
        th.start()
    while time.time() < deadline and not state["stop"]:
        time.sleep(0.5)
    state["stop"] = True
    for th in threads:
        th.join(timeout=duration + 5)

    flush_metrics()
    with RUNS_LOCK:
        state["status"] = "done"
        state["ok"] = counts["ok"]
        state["fail"] = counts["fail"]
    # The VU threads are told to stop when the duration is over, so "stop" alone does not mean the
    # user stopped the run — only a stop well before the deadline does.
    store.finish_run(run_id, counts["ok"], counts["fail"], counts["ok"] + counts["fail"],
                     status="stopped" if state.get("stop") and time.time() < deadline - 1 else "done")
    print("  performance run %s finished — %d ok, %d failed (%d VUs, %ds)"
          % (run_id[:6], counts["ok"], counts["fail"], vusers, duration))


def _one_call(run_id, cfg, i, row, j, r, state, store, env, retries, backoff):
    """One request, retried while it keeps failing, then recorded."""
    opts = state.get("options") or run_options(cfg)
    script_logs, script_errors = [], []
    pre_code = str(r.get("preRequest") or "").strip()
    if pre_code and state.get("bridge"):
        pre = _script_task(run_id, state, "pre", {"script": pre_code, "name": r.get("name"),
                                                  "request": r, "iteration": i + 1, "seq": j + 1,
                                                  "variables": _run_vars(state, row), "row": row,
                                                  "env": dict(state.get("envVars") or {}),
                                                  "collection": dict(state.get("collectionVars") or {}),
                                                  "iterationCount": state.get("iterationCount") or 1,
                                                  "requestId": r.get("requestId")})
        if pre:
            _apply_script_vars(state, pre)
            _note_next_request(state, i, pre)
            script_logs += [dict(l, phase="pre-request") for l in (pre.get("logs") or []) if isinstance(l, dict)]
            if pre.get("skipRequest"):
                # V103 pm.execution.skipRequest(): not sent, shown as skipped, not a failure
                item = {"iteration": i + 1, "seq": j + 1, "name": r.get("name", "Request"), "method": r.get("method"),
                        "url": r.get("url"), "status": 0, "time": 0, "size": 0, "headers": {}, "body": "",
                        "skipped": True, "hint": "Skipped by the pre-request script (pm.execution.skipRequest)",
                        "error": None, "scriptResults": [], "attempts": 0, "row": row,
                        "scriptLogs": [] if opts["disableLogs"] else [
                            {"level": str(l.get("level") or "log"), "text": str(l.get("text") or "")[:4000], "phase": l.get("phase")}
                            for l in script_logs[:500]],
                        "at": now_local().isoformat(timespec="milliseconds")}
                try:
                    store.add_run_item(run_id, item, {"method": r.get("method"), "url": r.get("url"), "headers": {}}, user_id=cfg.get("userId"))
                except Exception as e:                         # noqa: BLE001
                    print("could not store run item:", e)
                with RUNS_LOCK:
                    state["items"].append(item)
                    state["done"] += 1
                print("  run %s  it%-3d skipped %s" % (run_id[:6], i + 1, r.get("name")))
                return False
            if pre.get("error"):
                script_errors.append("Pre-request script: %s" % pre["error"])
            if isinstance(pre.get("requestUrl"), str) and pre["requestUrl"]:
                r = dict(r, url=pre["requestUrl"])
            if isinstance(pre.get("requestHeaders"), dict):
                r = dict(r, headers={str(k): str(v) for k, v in pre["requestHeaders"].items()})
    merged = _run_vars(state, row) if state.get("envVars") is not None else \
        {**env, **{str(k): "" if v is None else str(v) for k, v in row.items()}}
    attempt, res, spec = 0, None, None
    started_at = now_local().isoformat(timespec="milliseconds")
    debug_node_id = str(r.get("nodeId") or r.get("requestId") or "step-%d" % (j + 1))
    if cfg.get("source") == "flow":
        try:
            debug_platform = EngineeringService(store).platform
            debug_platform.post("/api/engineering/debug/snapshot", {
                "workflowId": cfg.get("flowId") or "workflow", "runId": run_id,
                "nodeId": debug_node_id, "sequence": (j * 2) + 1, "status": "before",
                "input": {"request": r.get("name"), "requestId": r.get("requestId"), "iteration": i + 1},
                "variablesBefore": merged,
            }, cfg.get("userId"))
            debug_action = debug_platform.wait_for_debugger(str(cfg.get("userId") or ""),
                str(cfg.get("flowId") or "workflow"), run_id, debug_node_id)
            if debug_action == "stop":
                state["stop"] = True
                return True
        except Exception as exc:
            print("workflow debug snapshot skipped:", exc)
    while True:
        spec = materialize(r, merged)
        spec["userId"] = cfg.get("userId")
        spec["runId"] = run_id
        spec["requestId"] = r.get("requestId")
        spec["executionId"] = "%s:%s:%s:%s" % (cfg.get("executionRootId") or run_id, i + 1, j + 1, attempt + 1)
        # V111: over the per-user rate limit (Admin panel › System) a run waits for a free slot
        if not FEATURE_FLAGS.rate_wait(spec["userId"], _policy_admin(spec), should_stop=lambda: state["stop"]):
            return None                                    # stopped while waiting: not sent, not counted
        res = perform(spec, log=not opts["disableLogs"])   # lands in the console unless logs are off
        failed = bool(res.get("error")) or not (200 <= res.get("status", 0) < 400)
        if not failed or attempt >= retries or state["stop"]:
            break
        attempt += 1
        time.sleep(backoff * attempt)    # linear back-off between attempts
    item = {"iteration": i + 1, "seq": j + 1, "name": r.get("name", "Request"),
            "method": spec.get("method"), "url": spec.get("url"),
            "status": res.get("status", 0), "time": res.get("time", 0),
            "size": res.get("size", len((res.get("body") or "").encode())),
            "headers": res.get("headers") or {}, "body": res.get("body") or "",
            "timeline": res.get("timeline") or [], "network": res.get("net") or {},
            "error": res.get("error"), "hint": res.get("hint"),
            "tests": r.get("tests") or "", "preRequest": r.get("preRequest") or "",
            "row": row, "attempts": attempt + 1,
            "reqHeaders": spec.get("headers") or {},
            "reqBody": spec.get("raw") or "",
            "reqForm": spec.get("form") or [],
            "statusText": res.get("statusText") or "",
            "sentHeaders": res.get("requestHeaders") or spec.get("headers") or {},
            "redirects": res.get("redirects") or [], "finalUrl": res.get("finalUrl") or "",
            "executionId": spec.get("executionId") or "",
            "at": started_at, "bodyTruncated": bool(res.get("truncated")),
            "contentType": (res.get("headers") or {}).get("content-type") or ""}
    item["validation"] = check_schemas(r.get("requestId"), spec, res)
    test_code = str(r.get("tests") or "").strip()
    if test_code and state.get("bridge"):
        post = _script_task(run_id, state, "test", {
            "script": test_code, "name": r.get("name"), "iteration": i + 1, "seq": j + 1, "row": row,
            "request": {"name": r.get("name"), "method": spec.get("method"), "url": spec.get("url"),
                        "headers": spec.get("headers") or {}, "raw": spec.get("raw") or ""},
            "response": {"status": item["status"], "statusText": item["statusText"], "time": item["time"],
                         "headers": item["headers"], "text": item["body"]},
            "variables": _run_vars(state, row), "env": dict(state.get("envVars") or {}),
            "collection": dict(state.get("collectionVars") or {}),
            "iterationCount": state.get("iterationCount") or 1, "requestId": r.get("requestId")})
        if post:
            _note_next_request(state, i, post)
            _apply_script_vars(state, post)
            item["scriptResults"] = [t for t in (post.get("tests") or []) if isinstance(t, dict)]
            script_logs += [dict(l, phase="test") for l in (post.get("logs") or []) if isinstance(l, dict)]
            if post.get("error"):
                script_errors.append("Test script: %s" % post["error"])
                item["scriptResults"] = [{"name": "Script error", "ok": False, "msg": post["error"]}] + item["scriptResults"]
        elif state.get("bridge") and not state.get("bridgeDead"):
            pass
    if pre_code and state.get("bridge") and "scriptResults" not in item and not test_code:
        item["scriptResults"] = []                   # scripts ran here; nothing to re-run later
    if script_errors:
        item["scriptError"] = "; ".join(script_errors)
        if "scriptResults" not in item:
            item["scriptResults"] = [{"name": "Script error", "ok": False, "msg": item["scriptError"]}]
    item["scriptLogs"] = [] if opts["disableLogs"] else [
        {"level": str(l.get("level") or "log"), "text": str(l.get("text") or "")[:4000],
         "phase": l.get("phase")} for l in script_logs[:500]]
    if opts["disableLogs"]:
        item["logsDisabled"] = True
    if cfg.get("source") == "flow":
        try:
            EngineeringService(store).platform.post("/api/engineering/debug/snapshot", {
                "workflowId": cfg.get("flowId") or "workflow", "runId": run_id,
                "nodeId": debug_node_id, "sequence": (j * 2) + 2,
                "status": "error" if item.get("error") or int(item.get("status") or 0) >= 400 else "after",
                # Keep the request identity on both snapshots. Replay/resume
                # intentionally selects the newest snapshot for a node, which
                # is normally the after/error snapshot.
                "input": {"request": r.get("name"), "requestId": r.get("requestId"), "iteration": i + 1},
                "output": {"status": item.get("status"), "timeMs": item.get("time"),
                           "sizeBytes": item.get("size"), "error": item.get("error")},
                "variablesBefore": merged, "variablesAfter": merged,
            }, cfg.get("userId"))
        except Exception as exc:
            print("workflow debug snapshot skipped:", exc)
    failed = bool(res.get("error")) or not (200 <= item["status"] < 400)
    if item["validation"] and not item["validation"]["ok"]:
        failed = True
    if opts["stopOnError"] and (res.get("error") or item.get("scriptError")):
        state["stop"] = True
        state["stopReason"] = "Stopped: %s" % (item.get("scriptError") or res.get("error"))
    record_metric(spec, res, cfg.get("source") or "run", run_id,
                  r.get("requestId"), r.get("name"), user_id=cfg.get("userId"))
    if cfg.get("source") == "monitor":
        monitor_event({"id": cfg.get("monitorId"), "name": cfg.get("name"),
                       "user_id": cfg.get("userId")}, "call",
                      "%s %s" % (item["method"], item["url"]),
                      "error" if failed else "success", run_id,
                      {"method": item["method"], "url": item["url"],
                       "status": item["status"], "time": item["time"]})
    stored_item = item
    if not opts["persistResponses"]:
        # "Persist responses for a session" off: the response stays visible while this session has
        # the run in memory, but its body/headers are not written to the database.
        stored_item = dict(item, body="", headers={}, responseNotPersisted=True)
    try:
        store.add_run_item(run_id, stored_item, spec, user_id=cfg.get("userId"))
    except Exception as e:                                     # noqa: BLE001
        print("could not store run item:", e)
    # A Collection Runner execution is still a real API call. Persist its final
    # attempt to request History as well so Runner calls are visible alongside
    # normal Send calls and remain available after refresh/restart.
    try:
        store.add_history(spec, res if opts["persistResponses"] else dict(res, body="", headers={}),
                          user_id=cfg.get("userId"))
    except Exception as e:                                     # noqa: BLE001
        print("could not store runner history:", e)
    with RUNS_LOCK:
        state["items"].append(item)
        state["done"] += 1
    print("  run %s  it%-3d %-6s %-4s %5sms%s  %s"
          % (run_id[:6], i + 1, item["method"], item["status"], item["time"],
             "" if item["attempts"] == 1 else " (%d tries)" % item["attempts"], item["url"]))
    return failed


_NO_JUMP = object()


def _note_next_request(state, i, result):
    """V103 pm.execution.setNextRequest(name|id|null) from a pre-request or test script: the last call wins."""
    if result and result.get("nextRequestSet"):
        with RUNS_LOCK:
            state.setdefault("nextRequest", {})[i] = result.get("nextRequest")


def _take_next_request(state, i):
    with RUNS_LOCK:
        return state.setdefault("nextRequest", {}).pop(i, _NO_JUMP)


def _find_request(requests_, target):
    t = str(target)
    for k, r in enumerate(requests_):
        if str(r.get("name") or "") == t or str(r.get("requestId") or "") == t:
            return k
    return -1


def _run_iteration(run_id, cfg, i, row, requests_, state, store, env, retries, backoff, delay, on_result):
    """One iteration of the collection, in order — or in the order set by pm.execution.setNextRequest().
    setNextRequest(null) stops the run after the current request, as in Postman. A loop is capped so a
    script that always jumps back cannot run forever."""
    j, steps, cap = 0, 0, max(1000, len(requests_) * 200)
    while 0 <= j < len(requests_) and not state["stop"]:
        failed = _one_call(run_id, cfg, i, row, j, requests_[j], state, store, env, retries, backoff)
        if on_result(failed) is False:
            break
        if delay:
            time.sleep(delay)
        steps += 1
        nxt = _take_next_request(state, i)
        if nxt is _NO_JUMP:
            j += 1
        elif nxt is None or str(nxt).strip() == "":
            state["stop"] = True
            state["stopReason"] = "Stopped by pm.execution.setNextRequest(null)"
            break
        else:
            k = _find_request(requests_, nxt)
            if k < 0:
                print("  run %s: setNextRequest(%r) — no such request, continuing in order" % (run_id[:6], nxt))
                j += 1
            else:
                j = k
        if steps >= cap:
            state["stop"] = True
            state["stopReason"] = "Stopped: setNextRequest kept looping (%d requests in one iteration)" % steps
            break


def _execute(run_id, cfg, rows, requests_, store):
    delay = max(0, int(cfg.get("delayMs") or 0)) / 1000.0
    env = cfg.get("env") or {}
    stop_on_fail = bool(cfg.get("stopOnFailure"))
    retries = max(0, int(cfg.get("retries") or 0))
    backoff = max(0, int(cfg.get("retryBackoffMs") or 300)) / 1000.0
    workers = max(1, min(16, int(cfg.get("parallel") or 1)))
    state = RUNS[run_id]
    ok = fail = 0

    def account(failed):
        nonlocal ok, fail
        if failed:
            fail += 1
        else:
            ok += 1

    if workers > 1:
        # Iterations run side by side; the requests inside one iteration stay in
        # order, because a collection usually depends on that order.
        from concurrent.futures import ThreadPoolExecutor

        def one_iteration(pair):
            index, row = pair
            counts = {"fail": 0, "all": 0}

            def on_result(failed):
                if failed is None:                     # V111: stopped before it was sent
                    return False
                counts["all"] += 1
                if failed:
                    counts["fail"] += 1
                    if stop_on_fail:
                        state["stop"] = True
                        return False
                return True
            _run_iteration(run_id, cfg, index, row, requests_, state, store, env, retries, backoff, delay, on_result)
            return counts["fail"], counts["all"]

        with ThreadPoolExecutor(max_workers=workers) as pool:
            for failures, total in pool.map(one_iteration, list(enumerate(rows))):
                fail += failures
                ok += total - failures
    else:
        def on_result(failed):
            if failed is None:                         # V111: stopped before it was sent
                return False
            account(failed)
            if fail and stop_on_fail:
                state["stop"] = True
                return False
            return True
        for i, row in enumerate(rows):
            _run_iteration(run_id, cfg, i, row, requests_, state, store, env, retries, backoff, delay, on_result)
            if state["stop"]:
                break

    jar = RUN_JARS.pop(run_id, None)
    opts = state.get("options") or {}
    if jar is not None and opts.get("saveCookies"):
        jar.save(store)
    with RUNS_LOCK:
        # What the scripts changed in the environment, for "Keep variable values" (applied by the app).
        initial, final = state.get("envInitial") or {}, state.get("envVars") or {}
        state["envChanges"] = {k: v for k, v in final.items() if initial.get(k) != v}
        state["envRemoved"] = sorted(k for k in (state.get("envUnset") or set()) if k in initial and k not in final)
        # V101: pm.collectionVariables.set/unset in run scripts are kept in the collection (Postman's
        # "Keep variable values", on by default), written straight to the store for the run's owner.
        c0, c1 = state.get("collectionInitial") or {}, state.get("collectionVars") or {}
        state["collectionChanges"] = {k: v for k, v in c1.items() if c0.get(k) != v}
        state["collectionRemoved"] = sorted(k for k in (state.get("collectionUnset") or set()) if k not in c1)
        glob_set, glob_unset = dict(state.get("globalVars") or {}), sorted(state.get("globalUnset") or set())
    if opts.get("keepVariableValues", True) and (glob_set or glob_unset):
        try:
            patch_variables("global", None, glob_set, [k for k in glob_unset if k not in glob_set], user_id=cfg.get("userId"))
        except Exception as e:                             # noqa: BLE001
            print("  run %s: global variables not kept: %s" % (run_id[:6], e))
    if (opts.get("keepVariableValues", True) and cfg.get("collectionId")
            and (state.get("collectionChanges") or state.get("collectionRemoved"))):
        try:
            patch_variables("collection", cfg.get("collectionId"), state.get("collectionChanges"),
                            state.get("collectionRemoved"), user_id=cfg.get("userId"))
        except Exception as e:                             # noqa: BLE001
            print("  run %s: collection variables not kept: %s" % (run_id[:6], e))
    with RUNS_LOCK:
        state["status"] = "stopped" if state["stop"] else "done"
        state["ok"] = ok
        state["fail"] = fail
        state["tasks"] = {}
    store.finish_run(run_id, ok, fail, status=state["status"])
    print("  run %s finished — %d ok, %d failed" % (run_id[:6], ok, fail))



# --------------------------------------------------------------------------- #
#  Excel / CSV data files                                                      #
# --------------------------------------------------------------------------- #
def col_index(ref):
    letters = "".join(c for c in ref if c.isalpha())
    n = 0
    for c in letters:
        n = n * 26 + (ord(c.upper()) - 64)
    return n - 1


def read_xlsx_builtin(data):
    """Minimal .xlsx reader: first worksheet, first row as the header."""
    z = zipfile.ZipFile(io.BytesIO(data))
    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")):
            shared.append("".join(t.text or "" for t in si.iter(ns + "t")))
    names = [n for n in z.namelist() if n.startswith("xl/worksheets/sheet")]
    if not names:
        return [], []
    grid = []
    for row in ET.fromstring(z.read(sorted(names)[0])).iter(ns + "row"):
        cells = {}
        for c in row.iter(ns + "c"):
            v, is_ = c.find(ns + "v"), c.find(ns + "is")
            if c.get("t") == "s" and v is not None:
                val = shared[int(v.text)] if int(v.text) < len(shared) else ""
            elif is_ is not None:
                val = "".join(t.text or "" for t in is_.iter(ns + "t"))
            else:
                val = v.text if v is not None else ""
            cells[col_index(c.get("r", "A1"))] = val
        grid.append(cells)
    if not grid:
        return [], []
    width = max((max(r) + 1) for r in grid if r) if any(grid) else 0
    header = [str(grid[0].get(i, "") or "col%d" % (i + 1)).strip() for i in range(width)]
    rows = [{header[i]: (r.get(i) or "") for i in range(width)} for r in grid[1:]
            if any((r.get(i) or "").strip() for i in range(width))]
    return header, rows


def read_data_file(name, data):
    lower = name.lower()
    if lower.endswith(".csv") or lower.endswith(".txt"):
        text = data.decode("utf-8-sig", errors="replace")
        reader = csv.DictReader(io.StringIO(text))
        rows = [dict(r) for r in reader]
        return list(reader.fieldnames or []), rows
    if lower.endswith(".xlsx") or lower.endswith(".xlsm"):
        try:
            import openpyxl  # type: ignore[import-not-found]  # nicer with formulas and types
            wb = openpyxl.load_workbook(io.BytesIO(data), data_only=True, read_only=True)
            ws = wb[wb.sheetnames[0]]
            grid = [[("" if c is None else str(c)) for c in row]
                    for row in ws.iter_rows(values_only=True)]
            if not grid:
                return [], []
            header = [h.strip() or "col%d" % (i + 1) for i, h in enumerate(grid[0])]
            rows = [dict(zip(header, r)) for r in grid[1:] if any(str(x).strip() for x in r)]
            return header, rows
        except ImportError:
            return read_xlsx_builtin(data)
    raise ValueError("Use a .xlsx or .csv file")


# --------------------------------------------------------------------------- #
#  Postman collection v2.1 import / export                                     #
# --------------------------------------------------------------------------- #
def kv_list(pairs):
    out = [{"on": not p.get("disabled"), "k": p.get("key", ""), "v": str(p.get("value", "")),
            "d": p.get("description", "") or ""} for p in (pairs or [])]
    out.append({"on": True, "k": "", "v": "", "d": ""})
    return out


# --------------------------------------------------------------------------- #
#  Minimal YAML reader — for OpenAPI import/export only, no dependency added  #
# --------------------------------------------------------------------------- #
# A real YAML library isn't in the standard library, and the spec explicitly
# asks not to add a dependency unless truly needed — this app is meant to run
# with nothing beyond `python app.py`, no pip install step. What follows is
# NOT a general-purpose YAML parser: it understands exactly the subset a
# typical openapi.yaml leans on — block mappings, block sequences, plain
# scalars (strings/numbers/booleans/null, quoted or not), and the "|"/">"
# block scalar styles (common for a multi-line `description`). It does NOT
# support flow collections ({a: 1}, [1, 2]), anchors/aliases, multi-document
# files, or YAML tags — a file that leans on those raises MiniYamlError
# rather than silently misparsing. Documented as a known limitation, not
# something callers should rely on for arbitrary YAML beyond OpenAPI's own
# common style.
class MiniYamlError(ValueError):
    pass


def _yaml_scalar(s):
    s = s.strip()
    if s in ("", "~") or s.lower() == "null":
        return None
    if s == "true":
        return True
    if s == "false":
        return False
    # Flow-style empty collections are the one bit of flow syntax this
    # reader special-cases — not general {a: 1}/[1, 2] support, just the
    # two spellings dump_minimal_yaml() itself emits for an empty dict/list
    # (security: [] being the common OpenAPI case: a scheme with no scopes).
    if s == "[]":
        return []
    if s == "{}":
        return {}
    if len(s) >= 2 and s[0] == s[-1] and s[0] in ("'", '"'):
        return s[1:-1]
    if re.match(r"^-?\d+$", s):
        return int(s)
    if re.match(r"^-?\d+\.\d+$", s):
        return float(s)
    return s


def parse_minimal_yaml(text):
    """Returns the same nested dict/list/scalar shape json.loads() would for
    the equivalent JSON document, so every caller downstream (parse_openapi,
    the mapping logic) works identically whether the source file was .json
    or .yaml — the format is a read-time detail, never a second code path.
    """
    raw_lines = text.replace("\t", "    ").split("\n")
    entries = []   # (indent, content, original_line_number) — comments and blank lines dropped
    for lineno, raw in enumerate(raw_lines):
        # A '#' is only a comment when it's preceded by whitespace (or starts
        # the line) — good enough for the plain, unquoted scalars OpenAPI
        # documents almost always use; a literal '#' inside a quoted string
        # is a known, documented edge case this simple rule can get wrong.
        m = re.search(r"(^|\s)#", raw)
        line = (raw[:m.start()] if m else raw).rstrip()
        if line.strip() in ("", "---", "..."):
            continue
        indent = len(line) - len(line.lstrip(" "))
        entries.append([indent, line.strip(), lineno])

    pos = [0]

    def peek():
        return entries[pos[0]] if pos[0] < len(entries) else None

    def parse_block(min_indent):
        p = peek()
        if p is None or p[0] < min_indent:
            return None
        return parse_sequence(p[0]) if p[1].startswith("- ") or p[1] == "-" else parse_mapping(p[0])

    def parse_sequence(indent):
        out = []
        while True:
            p = peek()
            if not p or p[0] != indent or not (p[1] == "-" or p[1].startswith("- ")):
                break
            rest = p[1][1:].strip()
            pos[0] += 1
            if rest == "":
                out.append(parse_block(indent + 1))
            elif ":" in rest and not (rest.startswith('"') or rest.startswith("'")):
                # "- key: value" opens an inline mapping anchored one column
                # past the dash — re-inject it as an ordinary mapping line at
                # that column so parse_mapping() handles the rest normally,
                # including any further keys indented under it.
                entries.insert(pos[0], [indent + 2, rest, p[2]])
                out.append(parse_mapping(indent + 2))
            else:
                out.append(_yaml_scalar(rest))
        return out

    def parse_mapping(indent):
        out = {}
        while True:
            p = peek()
            if not p or p[0] != indent or p[1].startswith("- ") or p[1] == "-":
                break
            indent_, content, lineno = p
            if ":" not in content:
                raise MiniYamlError("Expected 'key: value' at line %d: %r" % (lineno + 1, content))
            key, _, rest = content.partition(":")
            key = _yaml_scalar(key.strip())
            rest = rest.strip()
            pos[0] += 1
            if rest == "":
                nxt = peek()
                if nxt and nxt[0] > indent:
                    out[key] = parse_block(indent + 1)
                elif nxt and nxt[0] == indent and (nxt[1].startswith("- ") or nxt[1] == "-"):
                    # A block sequence is allowed to sit at the SAME indent as
                    # its own key (a common, valid YAML style — and exactly
                    # what dump_minimal_yaml() itself emits) rather than
                    # strictly deeper; only a nested MAPPING needs the extra
                    # indent level to be told apart from a sibling key.
                    out[key] = parse_sequence(indent)
                else:
                    out[key] = None
            elif rest in ("|", ">", "|-", ">-", "|+", ">+"):
                out[key] = parse_block_scalar(indent, folded=rest.startswith(">"))
            else:
                out[key] = _yaml_scalar(rest)
        return out

    def parse_block_scalar(parent_indent, folded):
        lines_out, base_indent = [], None
        while True:
            p = peek()
            if not p or p[0] <= parent_indent:
                break
            if base_indent is None:
                base_indent = p[0]
            lines_out.append(" " * (p[0] - base_indent) + p[1])
            pos[0] += 1
        return (" ".join(lines_out)) if folded else "\n".join(lines_out)

    result = parse_block(0)
    return result if result is not None else {}


def _resolve_openapi_ref(root, ref, seen=None):
    """Resolves a LOCAL '#/a/b/c' JSON pointer against the same document —
    the only kind of $ref this importer follows. A $ref into a different
    file (a common OpenAPI pattern for large specs split across files) is
    left unresolved and reported as an unsupported feature rather than
    guessed at or silently dropped, per the spec's own "report clearly,
    never silently drop" requirement.
    """
    seen = seen or set()
    if not isinstance(ref, str) or not ref.startswith("#/") or ref in seen:
        return None, False
    seen = seen | {ref}
    node = root
    for part in ref[2:].split("/"):
        part = part.replace("~1", "/").replace("~0", "~")
        if not isinstance(node, dict) or part not in node:
            return None, False
        node = node[part]
    if isinstance(node, dict) and "$ref" in node:
        return _resolve_openapi_ref(root, node["$ref"], seen)
    return node, True


def _inline_refs(root, node, seen=None):
    """Walks a schema/parameter/etc. fragment and replaces every LOCAL $ref
    with the actual referenced document, recursively. Schemas saved through
    /api/schemas are self-contained (one JSON Schema per request, no shared
    $ref store to resolve against later), so a $ref has to be inlined at
    import time or it would point at nothing once saved. A $ref that can't
    be resolved locally is left as-is; the caller (parse_openapi) is the one
    that turns that into a reported warning, not this function silently.
    """
    seen = seen or set()
    if isinstance(node, dict):
        if isinstance(node.get("$ref"), str):
            resolved, ok = _resolve_openapi_ref(root, node["$ref"], seen)
            if ok:
                return _inline_refs(root, resolved, seen | {node["$ref"]})
            return dict(node)
        return {k: _inline_refs(root, v, seen) for k, v in node.items()}
    if isinstance(node, list):
        return [_inline_refs(root, v, seen) for v in node]
    return node


def _schema_example(schema, depth=0):
    """A best-effort placeholder VALUE for a JSON Schema fragment — used only
    when an operation's requestBody/response has a schema but no explicit
    `example`, so the imported request still has a plausible body to look at
    rather than an empty one. Not a schema validator or a full example
    generator; three levels of recursion is a deliberate cap against a
    self-referential schema looping forever.
    """
    if not isinstance(schema, dict) or depth > 3:
        return None
    if "example" in schema:
        return schema["example"]
    if "default" in schema:
        return schema["default"]
    if "enum" in schema and schema["enum"]:
        return schema["enum"][0]
    t = schema.get("type")
    if t == "object" or (t is None and "properties" in schema):
        return {k: _schema_example(v, depth + 1) for k, v in (schema.get("properties") or {}).items()}
    if t == "array":
        return [_schema_example(schema.get("items") or {}, depth + 1)]
    if t == "integer":
        return 0
    if t == "number":
        return 0.0
    if t == "boolean":
        return False
    if t == "string":
        return ""
    return None


_OPENAPI_METHODS = ("get", "post", "put", "patch", "delete", "head", "options", "trace")


def parse_openapi(doc):
    """Normalizes an OpenAPI 3.x document (already decoded, from JSON or the
    minimal YAML reader above — the format is a read-time detail that ends
    here) into one flat, easy-to-map structure: {info, servers, operations,
    securitySchemes, componentSchemas, tags, warnings}. Every operation
    already has its parameters/requestBody/responses $ref-resolved, so
    nothing downstream needs to know $ref exists at all.
    """
    if not isinstance(doc, dict) or "openapi" not in doc:
        raise ValueError("Not an OpenAPI 3.x document (missing the top-level 'openapi' field).")
    version = str(doc.get("openapi") or "")
    if not version.startswith("3."):
        raise ValueError("Only OpenAPI 3.x is supported (found %r)." % version)

    warnings = []
    info = doc.get("info") or {}
    servers = [s.get("url", "") for s in (doc.get("servers") or []) if isinstance(s, dict) and s.get("url")]
    security_schemes = ((doc.get("components") or {}).get("securitySchemes")) or {}
    global_security = doc.get("security") or []
    tags_order = [t.get("name") for t in (doc.get("tags") or []) if isinstance(t, dict) and t.get("name")]

    operations = []
    paths = doc.get("paths") or {}
    for path, path_item in paths.items():
        if not isinstance(path_item, dict):
            continue
        path_item = _inline_refs(doc, path_item)
        shared_params = path_item.get("parameters") or []
        for method in _OPENAPI_METHODS:
            op = path_item.get(method)
            if not isinstance(op, dict):
                continue
            unsupported = []
            if op.get("callbacks"):
                unsupported.append("callbacks")
            if op.get("servers"):
                unsupported.append("operation-level servers override")
            op_tags = op.get("tags") or []
            for t in op_tags:
                if t not in tags_order:
                    tags_order.append(t)
            operations.append({
                "operationId": op.get("operationId") or "",
                "path": path, "method": method.upper(),
                "summary": op.get("summary") or "", "description": op.get("description") or "",
                "tags": op_tags,
                "parameters": shared_params + (op.get("parameters") or []),
                "requestBody": op.get("requestBody"),
                "responses": op.get("responses") or {},
                "security": op.get("security", global_security),
                "deprecated": bool(op.get("deprecated")),
            })
            warnings.extend("%s %s: %s not supported, skipped" % (method.upper(), path, u) for u in unsupported)

    # Anything under components/schemas not reachable from any operation still
    # counts toward the preview's schema count and rides through export —
    # never silently dropped just because nothing currently references it.
    component_schemas = (doc.get("components") or {}).get("schemas") or {}

    return {"info": info, "servers": servers, "operations": operations,
            "securitySchemes": security_schemes, "componentSchemas": component_schemas,
            "tags": tags_order, "warnings": warnings}


def _openapi_security_to_auth(security, security_schemes):
    """Maps the FIRST security requirement this operation lists to this
    app's own auth shape — bearer and apiKey only, per the Phase 1 scope; a
    requirement this can't represent (oauth2, openIdConnect, or more than
    one scheme required together) is left as 'none' and reported, never
    guessed at.
    """
    none_auth = {"type": "none", "token": "", "user": "", "pass": "", "key": "", "val": "", "addTo": "header"}
    if not security:
        return none_auth, None
    for req in security:
        if not isinstance(req, dict) or len(req) != 1:
            continue
        scheme_name = next(iter(req))
        scheme = security_schemes.get(scheme_name) or {}
        stype = scheme.get("type")
        if stype == "http" and scheme.get("scheme") == "bearer":
            return dict(none_auth, type="bearer", token="{{bearerToken}}"), None
        if stype == "apiKey":
            return dict(none_auth, type="apikey", key=scheme.get("name", "X-API-Key"),
                        val="{{apiKey}}", addTo=("query" if scheme.get("in") == "query" else "header")), None
        return none_auth, "security scheme %r (%s) not supported" % (scheme_name, stype or "unknown")
    return none_auth, "a security requirement needing more than one scheme at once is not supported"


def _openapi_params_to_kv(params, location):
    return kv_list([{"key": p.get("name", ""), "value": "", "description": p.get("description", "")}
                    for p in params if isinstance(p, dict) and p.get("in") == location])


def openapi_to_collection(parsed, collection_name):
    """Maps the flat operations list into this app's own {id,name,items[]}
    shape WITH REAL FOLDERS (one per tag) — the spec's own "OpenAPI ->
    Collection -> Folder -> Request" mapping, unlike import_collection()'s
    Postman-format sibling, which flattens folders into a name prefix rather
    than keeping them as real tree nodes. Returns (collection,
    schemas_to_save, warnings) — schemas_to_save is applied by the CLIENT
    once real request ids exist and have been saved, exactly the same
    contract import_workflow() already uses for its own bundled requests.
    """
    warnings = list(parsed["warnings"])
    base_url = parsed["servers"][0] if parsed["servers"] else ""
    folders = {}   # tag name -> folder dict, created on first use, in tag declaration order
    for tag in parsed["tags"]:
        folders[tag] = {"id": "f" + uuid.uuid4().hex[:10], "name": tag, "folder": True,
                        "open": True, "req": {"name": tag}, "items": []}

    schemas_to_save = []

    for op in parsed["operations"]:
        rid = "r" + uuid.uuid4().hex[:10]
        auth, sec_warning = _openapi_security_to_auth(op["security"], parsed["securitySchemes"])
        if sec_warning:
            warnings.append("%s %s: %s" % (op["method"], op["path"], sec_warning))

        body_mode, body_raw, body_lang = "none", "", "json"
        request_schema = None
        rb = op.get("requestBody") or {}
        content = rb.get("content") or {}
        json_ct = next((c for c in content if "json" in c), None)
        if json_ct:
            request_schema = content[json_ct].get("schema")
            example = content[json_ct].get("example")
            body_mode, body_lang = "raw", "json"
            if example is not None:
                body_raw = json.dumps(example, indent=2)
            elif request_schema is not None:
                body_raw = json.dumps(_schema_example(request_schema), indent=2)
        elif content:
            warnings.append("%s %s: request body content type(s) %s not supported (JSON only)"
                            % (op["method"], op["path"], ", ".join(content)))

        response_schema, response_status = None, None
        for status in sorted(op["responses"], key=lambda s: (s == "default", s)):
            r = op["responses"][status] or {}
            rcontent = r.get("content") or {}
            json_ct = next((c for c in rcontent if "json" in c), None)
            if json_ct:
                response_schema, response_status = rcontent[json_ct].get("schema"), status
                break

        name = op["summary"] or op["operationId"] or ("%s %s" % (op["method"], op["path"]))
        url = (base_url.rstrip("/") + op["path"]) if base_url else op["path"]
        # {param} -> {{param}} so a path parameter reads as this app's own
        # variable syntax immediately, rather than a URL nobody can send.
        url = re.sub(r"\{([^}/]+)\}", r"{{\1}}", url)

        item = {
            "id": rid, "name": name,
            "req": {"name": name, "method": op["method"], "url": url,
                    "params": _openapi_params_to_kv(op["parameters"], "query"),
                    "headers": _openapi_params_to_kv(op["parameters"], "header"),
                    "auth": auth,
                    "body": {"mode": body_mode, "raw": body_raw, "lang": body_lang, "form": [], "urlenc": []},
                    "tests": "", "autoHeaders": {}},
            # responseStatus and serverUrl are carried so export_openapi()
            # can round-trip the real status code (a 201 Created must not
            # come back out as a generic 200) and the exact base path the
            # request's own URL was built from (a server with its own base
            # path, like https://api.example.com/v1, must not be duplicated
            # into the exported path on top of what's already baked into
            # the stored URL).
            "metadata": {"description": op["description"] or op["summary"] or "",
                        "tags": op["tags"], "schemaUrl": "",
                        "openapiOperationId": op["operationId"] or (op["method"] + " " + op["path"]),
                        "responseStatus": response_status, "serverUrl": base_url},
        }

        target = folders.get(op["tags"][0]) if op["tags"] else None
        if target is None:
            target = folders.setdefault("Untagged", {"id": "f" + uuid.uuid4().hex[:10], "name": "Untagged",
                                                      "folder": True, "open": True,
                                                      "req": {"name": "Untagged"}, "items": []})
        target["items"].append(item)

        if request_schema is not None:
            schemas_to_save.append({"requestId": rid, "kind": "request", "spec": json.dumps(request_schema)})
        if response_schema is not None:
            schemas_to_save.append({"requestId": rid, "kind": "response", "spec": json.dumps(response_schema)})

    collection = {"id": "c" + uuid.uuid4().hex[:10], "name": collection_name, "open": True,
                  "items": list(folders.values())}
    return collection, schemas_to_save, warnings


def openapi_preview(parsed):
    """The counts and warnings the Wizard's own Preview step (step 3) shows
    before anything is actually imported — computed from the exact same
    parsed structure openapi_to_collection() maps from, so the preview can
    never show different numbers than what actually gets imported next.
    """
    folder_names = set()
    for op in parsed["operations"]:
        folder_names.add(op["tags"][0] if op["tags"] else "Untagged")
    schema_count = len(parsed["componentSchemas"])
    return {
        "title": (parsed["info"] or {}).get("title") or "Imported API",
        "version": (parsed["info"] or {}).get("version") or "",
        "requestCount": len(parsed["operations"]),
        "folderCount": len(folder_names),
        "schemaCount": schema_count,
        "securitySchemeCount": len(parsed["securitySchemes"]),
        "serverCount": len(parsed["servers"]),
        "servers": parsed["servers"],
        "warnings": parsed["warnings"],
    }


def export_openapi(collection, schemas_by_request, metadata_by_request, server_url=""):
    """Builds a self-contained OpenAPI 3.0 document from this app's own
    collection tree — the reverse of openapi_to_collection(): a folder
    becomes a tag, a request's own schema (from the schemas table, one per
    request) is inlined directly into its requestBody/response rather than
    $ref'd into a shared components/schemas — an honest reflection of how
    this app actually stores schemas (per-request, not a shared pool),
    rather than inventing a components section grounded in nothing. bearer/
    apiKey auth becomes a matching securityScheme.
    """
    paths = {}
    tags_seen = []
    security_schemes = {}
    warnings = []

    def walk(items, tag_name):
        for it in items or []:
            if it.get("folder"):
                walk(it.get("items"), it.get("name") or tag_name)
                continue
            req = it.get("req") or {}
            method = (req.get("method") or "GET").lower()
            url = req.get("url") or ""
            meta = metadata_by_request.get(it["id"]) or {}

            # {{var}} -> {var}, the reverse of import's {param}->{{param}} —
            # any {{var}} left in the path becomes an OpenAPI path parameter
            # declaration below, valid even for a variable that isn't
            # literally a path segment (a stray {{var}} in a query string
            # would already have been split out before reaching here).
            path_params = re.findall(r"\{\{(\w+)\}\}", url)
            path = re.sub(r"\{\{(\w+)\}\}", r"{\1}", url)
            server_url = meta.get("serverUrl") or ""
            if server_url and path.startswith(server_url):
                # Strips the FULL server base (which may itself carry a path,
                # e.g. https://api.example.com/v1) rather than only the
                # scheme+host — leaving the base path in place would
                # duplicate it into the exported path on top of what
                # `servers` already declares.
                path = path[len(server_url):]
            elif path.startswith(("http://", "https://")):
                path = re.sub(r"^https?://[^/]+", "", path)
            if not path.startswith("/"):
                path = "/" + path

            tags = meta.get("tags") or ([tag_name] if tag_name else [])
            tag = tags[0] if tags else None
            if tag and tag not in tags_seen and tag != "Untagged":
                tags_seen.append(tag)

            response_status = meta.get("responseStatus") or "200"
            op = {"operationId": meta.get("openapiOperationId") or it["id"],
                  "summary": req.get("name") or it.get("name") or "",
                  "responses": {response_status: {"description": "OK"}}}
            if meta.get("description"):
                op["description"] = meta["description"]
            if tag and tag != "Untagged":
                op["tags"] = [tag]

            parameters = []
            for p in req.get("params") or []:
                if p.get("on") and p.get("k"):
                    parameters.append({"name": p["k"], "in": "query", "schema": {"type": "string"},
                                       "description": p.get("d", "")})
            for h in req.get("headers") or []:
                if h.get("on") and h.get("k"):
                    parameters.append({"name": h["k"], "in": "header", "schema": {"type": "string"},
                                       "description": h.get("d", "")})
            for pp in path_params:
                parameters.append({"name": pp, "in": "path", "required": True, "schema": {"type": "string"}})
            if parameters:
                op["parameters"] = parameters

            schemas = schemas_by_request.get(it["id"]) or {}
            body = req.get("body") or {}
            if body.get("mode") == "raw" and (body.get("raw") or "").strip():
                try:
                    example = json.loads(body["raw"])
                except (TypeError, ValueError):
                    example = None
                content = {"application/json": {}}
                if schemas.get("request"):
                    try:
                        content["application/json"]["schema"] = json.loads(schemas["request"])
                    except (TypeError, ValueError):
                        pass
                if example is not None:
                    content["application/json"]["example"] = example
                op["requestBody"] = {"content": content}
            elif body.get("mode") not in ("none", None):
                warnings.append("%s %s: body mode %r not representable in OpenAPI, skipped"
                                % (method.upper(), path, body.get("mode")))
            if schemas.get("response"):
                try:
                    op["responses"][response_status]["content"] = {
                        "application/json": {"schema": json.loads(schemas["response"])}}
                except (TypeError, ValueError):
                    pass

            auth = req.get("auth") or {}
            if auth.get("type") == "bearer":
                security_schemes["bearerAuth"] = {"type": "http", "scheme": "bearer"}
                op["security"] = [{"bearerAuth": []}]
            elif auth.get("type") == "apikey":
                security_schemes["apiKeyAuth"] = {"type": "apiKey", "name": auth.get("key") or "X-API-Key",
                                                  "in": auth.get("addTo") or "header"}
                op["security"] = [{"apiKeyAuth": []}]
            elif auth.get("type") not in ("none", None):
                warnings.append("%s %s: auth type %r not representable in OpenAPI, left unauthenticated"
                                % (method.upper(), path, auth.get("type")))

            # OpenAPI allows exactly one operation per path+method — two
            # requests that happen to share both collide here. The later one
            # in tree order wins; the earlier is reported rather than
            # silently vanishing from the exported document.
            bucket = paths.setdefault(path, {})
            if method in bucket:
                warnings.append("%s %s: multiple requests share this method and path — only the "
                                "last one is included in the export" % (method.upper(), path))
            bucket[method] = op

    walk(collection.get("items"), None)

    doc = {"openapi": "3.0.3",
           "info": {"title": collection.get("name") or "Exported API", "version": "1.0.0"},
           "paths": paths}
    if server_url:
        doc["servers"] = [{"url": server_url}]
    if tags_seen:
        doc["tags"] = [{"name": t} for t in tags_seen]
    if security_schemes:
        doc["components"] = {"securitySchemes": security_schemes}
    return doc, warnings


def dump_minimal_yaml(value, indent=0):
    """The write-side companion to parse_minimal_yaml() — emits the same
    subset it reads (block mappings/sequences, plain and quoted scalars),
    nothing round through parse_minimal_yaml(dump_minimal_yaml(x)) can't
    reproduce. A multi-line string is emitted with the "|" block style so a
    long `description` reads naturally rather than as one escaped line.
    """
    pad = "  " * indent

    def scalar(v):
        if v is None:
            return "null"
        if isinstance(v, bool):
            return "true" if v else "false"
        if isinstance(v, (int, float)):
            return str(v)
        s = str(v)
        if s == "" or s in ("true", "false", "null", "~") or re.match(r"^-?\d+(\.\d+)?$", s) \
           or s[:1] in ("-", "?", ":", "#", "&", "*", "!", "|", ">", "'", '"', "%", "@", "`") \
           or s != s.strip() or ": " in s or s.endswith(":"):
            return json.dumps(s)
        return s

    lines = []
    if isinstance(value, dict):
        if not value:
            return pad + "{}"
        for k, v in value.items():
            # A string key that LOOKS like a number ("200", the OpenAPI
            # response-status convention) must stay quoted on the way out —
            # left bare, parse_minimal_yaml() reads it back as the integer
            # 200 on the next round trip, silently turning a string key into
            # a different key entirely.
            key_str = k if isinstance(k, str) and re.match(r"^[A-Za-z_][\w-]*$", k) else scalar(k)
            if isinstance(v, dict) and v:
                lines.append("%s%s:" % (pad, key_str))
                lines.append(dump_minimal_yaml(v, indent + 1))
            elif isinstance(v, list) and v:
                lines.append("%s%s:" % (pad, key_str))
                lines.append(dump_minimal_yaml(v, indent))
            elif isinstance(v, str) and "\n" in v:
                lines.append("%s%s: |" % (pad, key_str))
                for line in v.split("\n"):
                    lines.append("%s  %s" % (pad, line))
            else:
                lines.append("%s%s: %s" % (pad, key_str, scalar(v) if not isinstance(v, (dict, list)) else ("{}" if isinstance(v, dict) else "[]")))
        return "\n".join(lines)
    if isinstance(value, list):
        if not value:
            return pad + "[]"
        for item in value:
            if isinstance(item, dict) and item:
                inner = dump_minimal_yaml(item, indent + 1)
                # the first key of a mapping item rides on the same line as
                # the dash; every key after it is indented to match.
                first, _, rest = inner.partition("\n")
                lines.append("%s- %s" % (pad, first.strip()))
                if rest:
                    lines.append(rest)
            elif isinstance(item, list) and item:
                lines.append("%s-" % pad)
                lines.append(dump_minimal_yaml(item, indent + 1))
            else:
                lines.append("%s- %s" % (pad, scalar(item)))
        return "\n".join(lines)
    return pad + scalar(value)


def _postman_event_script(events, listens):
    """Return enabled Postman event JavaScript for one or more listen names.

    Postman stores scripts on the item/folder/collection as ``event`` entries.
    ``script.exec`` is normally an array of source lines, although older exports
    and third-party generators sometimes emit one string.  Be deliberately
    tolerant so imports do not silently lose hooks.
    """
    if isinstance(listens, str):
        listens = {listens}
    else:
        listens = {str(x).lower() for x in (listens or [])}
    listens = {str(x).lower().replace("_", "-") for x in listens}
    blocks = []
    for ev in events or []:
        if not isinstance(ev, dict) or ev.get("disabled") is True:
            continue
        listen = str(ev.get("listen") or "").lower().replace("_", "-")
        if listen not in listens:
            continue
        script = ev.get("script") or {}
        exec_value = script.get("exec") if isinstance(script, dict) else script
        if isinstance(exec_value, list):
            code = "\n".join(str(line) for line in exec_value)
        else:
            code = str(exec_value or "")
        if code.strip():
            blocks.append(code.rstrip())
    return "\n\n".join(blocks)


def _join_script_blocks(blocks):
    return "\n\n".join(str(x).strip("\n") for x in (blocks or []) if str(x or "").strip())


def import_collection(doc):
    """Turn a Postman v2.1 export into this client's shape.

    Folders are flattened in the UI, so collection/folder scripts are folded
    into each request while preserving Postman's execution order:
      pre-request: collection -> outer folder -> inner folder -> request
      post-response/tests: request -> inner folder -> outer folder -> collection
    """
    name = (doc.get("info") or {}).get("name") or "Imported collection"
    items = []

    root_pre = _postman_event_script(doc.get("event"), {"prerequest", "pre-request"})
    root_tests = _postman_event_script(doc.get("event"), {"test", "postresponse", "post-response"})

    def walk(nodes, prefix="", pre_chain=None, test_chain=None):
        pre_chain = list(pre_chain or [])
        test_chain = list(test_chain or [])
        for node in nodes or []:
            node_events = node.get("event") or []
            node_pre = _postman_event_script(node_events, {"prerequest", "pre-request"})
            node_tests = _postman_event_script(node_events, {"test", "postresponse", "post-response"})
            if node.get("item"):
                next_pre = pre_chain + ([node_pre] if node_pre else [])
                next_tests = test_chain + ([node_tests] if node_tests else [])
                walk(node["item"], prefix + node.get("name", "") + " / ", next_pre, next_tests)
                continue
            r = node.get("request") or {}
            if isinstance(r, str):
                r = {"method": "GET", "url": r}
            url = r.get("url")
            raw_url = url.get("raw", "") if isinstance(url, dict) else (url or "")
            query = url.get("query") if isinstance(url, dict) else []
            body = r.get("body") or {}
            mode = {"raw": "raw", "urlencoded": "urlenc", "formdata": "form"}.get(
                body.get("mode"), "none")
            lang = ((body.get("options") or {}).get("raw") or {}).get("language", "json")
            auth = r.get("auth") or {}
            a = {"type": "none", "token": "", "user": "", "pass": "",
                 "key": "", "val": "", "addTo": "header"}
            atype = auth.get("type")
            pick = lambda src, k: next((x.get("value", "") for x in auth.get(src, [])
                                        if x.get("key") == k), "")
            if atype == "bearer":
                a.update(type="bearer", token=pick("bearer", "token"))
            elif atype == "basic":
                a.update(type="basic", user=pick("basic", "username"), pass_=None)
                a["pass"] = pick("basic", "password")
            elif atype == "apikey":
                a.update(type="apikey", key=pick("apikey", "key"), val=pick("apikey", "value"),
                         addTo="query" if pick("apikey", "in") == "query" else "header")

            # Some non-Postman generators put events under request rather than
            # alongside it.  Read both locations without duplicating identical
            # code so migration from those tools remains lossless.
            request_events = r.get("event") or [] if isinstance(r, dict) else []
            req_pre = _join_script_blocks([
                node_pre,
                _postman_event_script(request_events, {"prerequest", "pre-request"}),
            ])
            req_tests = _join_script_blocks([
                node_tests,
                _postman_event_script(request_events, {"test", "postresponse", "post-response"}),
            ])
            pre_request = _join_script_blocks(pre_chain + ([req_pre] if req_pre else []))
            tests = _join_script_blocks(([req_tests] if req_tests else []) + list(reversed(test_chain)))

            items.append({
                "id": "r" + uuid.uuid4().hex[:10],
                "name": prefix + (node.get("name") or "Request"),
                "req": {
                    "name": prefix + (node.get("name") or "Request"),
                    "method": (r.get("method") or "GET").upper(),
                    "url": raw_url,
                    "params": kv_list(query),
                    "headers": kv_list(r.get("header")),
                    "auth": a,
                    "body": {"mode": mode, "raw": body.get("raw", "") or "", "lang": lang,
                             "form": kv_list(body.get("formdata")),
                             "urlenc": kv_list(body.get("urlencoded"))},
                    "preRequest": pre_request,
                    "tests": tests,
                    "autoHeaders": {},
                },
            })

    walk(doc.get("item"), "", [root_pre] if root_pre else [], [root_tests] if root_tests else [])
    return {"id": "c" + uuid.uuid4().hex[:10], "name": name, "open": True, "items": items}


def import_workflow(doc):
    """Turn a workflow export (produced by this app's own exportFlow(), the
    {format:"api-client-workflow", ...} shape) back into a client-side
    collection plus the payload this app's own POST /api/flows endpoint
    expects for creating a flow.

    Mirrors import_collection()'s own contract: return data for the CLIENT
    to fold into its own state and save through the normal path, rather
    than writing to the requests/flows tables directly here. Writing here
    would be invisible to save_workspace()'s own full-sync prune step,
    which deletes any collection or request the client's next save doesn't
    mention — an import the client never learned about would just get
    quietly deleted on the next autosave.
    """
    if not isinstance(doc, dict) or doc.get("format") != "api-client-workflow":
        raise ValueError("not a workflow file exported from this app")
    workflow = doc.get("workflow") or {}
    old_requests = doc.get("requests") or []

    # Every bundled request gets a fresh id (an id from someone else's
    # workspace, or from a previous import of the same file, could collide
    # with something already in this one) — and the graph's own node
    # references have to follow along to the new id, or a step's "which
    # request does this run" link would point at nothing after import.
    id_map = {}
    items = []
    for r in old_requests:
        if not isinstance(r, dict):
            continue
        new_id = "r" + uuid.uuid4().hex[:10]
        old_id = r.get("id")
        if old_id:
            id_map[old_id] = new_id
        spec = r.get("request") or {}
        items.append({"id": new_id, "name": r.get("name") or spec.get("name") or "Request",
                     "req": spec})

    collection = {"id": "c" + uuid.uuid4().hex[:10],
                 "name": "Imported: " + (workflow.get("name") or "Workflow"),
                 "open": True, "items": items}

    graph = json.loads(json.dumps(workflow.get("graph") or {}))  # deep copy before rewriting ids
    for node in (graph.get("nodes") or []):
        if isinstance(node, dict) and node.get("requestId") in id_map:
            node["requestId"] = id_map[node["requestId"]]
    request_ids = [id_map.get(rid, rid) for rid in (workflow.get("requestIds") or [])]

    flow_payload = {"name": workflow.get("name") or "Imported flow",
                    "requestIds": request_ids, "settings": workflow.get("settings") or {},
                    "graph": graph}
    return collection, flow_payload


# Postman export lives in app/services/postman_export.py (V54); re-exported for existing callers.
from .services.postman_export import export_collection, _postman_auth, _postman_events  # noqa: E402,F401


# --------------------------------------------------------------------------- #
#  Variables, schemas, versions, mocks, metrics, docs, monitors, search        #
# --------------------------------------------------------------------------- #
_VARIABLES_HAS_INITIAL = None


def variables_has_initial_value():
    """V107: whether variables.initial_value exists (migration 8). Checked with a query that cannot fail inside a
    transaction — on PostgreSQL a failed INSERT aborts the whole transaction, so "try, then retry without the
    column" is not an option there."""
    global _VARIABLES_HAS_INITIAL
    if _VARIABLES_HAS_INITIAL is None:
        try:
            store.all("SELECT initial_value FROM variables WHERE 1 = 0")
            _VARIABLES_HAS_INITIAL = True
        except Exception:                                # noqa: BLE001
            _VARIABLES_HAS_INITIAL = False
    return _VARIABLES_HAS_INITIAL


def insert_variable_row(row, initial_value):
    """row = (id, scope, scope_id, name, value, enabled, secret, user_id, updated_at)."""
    if variables_has_initial_value():
        store.run("INSERT INTO variables (id, scope, scope_id, name, value, enabled, secret, user_id, updated_at,"
                  " initial_value) VALUES (?,?,?,?,?,?,?,?,?,?)", tuple(row) + (initial_value,))
    else:
        store.run("INSERT INTO variables (id, scope, scope_id, name, value, enabled, secret, user_id, updated_at)"
                  " VALUES (?,?,?,?,?,?,?,?,?)", tuple(row))


def patch_variables(scope, scope_id, set_=None, unset=None, user_id=None):
    """V101: change only the named variables of one scope (what pm.collectionVariables.set / .unset and
    pm.globals.set / .unset do in Postman), keeping every other row — its enabled/secret flags too.
    Returns the number of rows written or removed."""
    if scope not in ("global", "collection"):
        raise ValueError("scope must be global or collection")
    if scope == "collection" and not scope_id:
        raise ValueError("collection variables need a collection")
    uid = user_id if user_id is not None else current_user_id()
    where = ("scope = ? AND scope_id IS NULL AND user_id = ?", (scope, uid)) if scope == "global" else \
            ("scope = ? AND scope_id = ? AND user_id = ?", (scope, scope_id, uid))
    rows = {r["name"].lower(): r for r in store.all("SELECT * FROM variables WHERE " + where[0], where[1])}
    n = 0
    for name in unset or []:
        name = str(name).strip()
        if name and name.lower() in rows:
            store.run("DELETE FROM variables WHERE id = ?", (rows[name.lower()]["id"],)); n += 1
    for name, value in (set_ or {}).items():
        name = str(name).strip()
        if not name:
            continue
        value = "" if value is None else str(value)
        old = rows.get(name.lower())
        if old:
            if old["value"] != value or not old["enabled"]:
                store.run("UPDATE variables SET value = ?, enabled = 1, updated_at = ? WHERE id = ?",
                          (value, now_iso(), old["id"])); n += 1
        else:
            # created by a script: it has a current value only (as in Postman); initial stays empty
            insert_variable_row((uuid.uuid4().hex, scope, None if scope == "global" else scope_id, name, value,
                                 1, 0, uid, now_iso()), "")
            rows[name.lower()] = {"id": None, "name": name, "value": value, "enabled": 1}; n += 1
    return n


def variables_for(collection_id=None, user_id=None):
    """Merged view of the scopes, lowest priority first.

    global < collection < environment < local (locals are applied per iteration by
    the runner, so they are not read from the database here).

    user_id defaults to the signed-in request's own id; the monitor scheduler (no
    HTTP request behind it) passes the monitor's owner explicitly — without that,
    both queries below would silently mix in whichever user's variables happened
    to match, since neither carried a user filter at all before this.
    """
    uid = user_id if user_id is not None else current_user_id()
    merged = {}
    for row in store.all("SELECT name, value FROM variables"
                         " WHERE scope = 'global' AND enabled = 1 AND user_id = ?", (uid,)):
        merged[row["name"]] = row["value"]
    if collection_id:
        for row in store.all("SELECT name, value FROM variables WHERE scope = 'collection'"
                             " AND scope_id = ? AND enabled = 1 AND user_id = ?",
                             (collection_id, uid)):
            merged[row["name"]] = row["value"]
    active = store.all("SELECT vars FROM environments WHERE active = 1 AND user_id = ?", (uid,))
    if active:
        for v in json.loads(active[0]["vars"] or "[]"):
            if v.get("on") and str(v.get("k", "")).strip():
                merged[str(v["k"]).strip()] = v.get("v", "")
    return merged


# ---- a small JSON Schema validator (draft-07 subset) ---------------------- #
def validate_schema(value, schema, path="$"):
    """Enough of JSON Schema to be useful for contract checks: types, required,
    properties, items, enum, const, ranges, lengths, patterns."""
    errors = []
    if not isinstance(schema, dict):
        return errors
    kinds = schema.get("type")
    if kinds:
        kinds = kinds if isinstance(kinds, list) else [kinds]
        actual = ("null" if value is None else
                  "boolean" if isinstance(value, bool) else
                  "integer" if isinstance(value, int) else
                  "number" if isinstance(value, float) else
                  "string" if isinstance(value, str) else
                  "array" if isinstance(value, list) else
                  "object" if isinstance(value, dict) else "unknown")
        ok = actual in kinds or (actual == "integer" and "number" in kinds)
        if not ok:
            errors.append("%s: expected %s but got %s" % (path, "/".join(kinds), actual))
            return errors
    if "enum" in schema and value not in schema["enum"]:
        errors.append("%s: %r is not one of %r" % (path, value, schema["enum"]))
    if "const" in schema and value != schema["const"]:
        errors.append("%s: expected %r" % (path, schema["const"]))
    if isinstance(value, dict):
        for key in schema.get("required", []):
            if key not in value:
                errors.append("%s: missing required property '%s'" % (path, key))
        props = schema.get("properties") or {}
        for key, sub in props.items():
            if key in value:
                errors += validate_schema(value[key], sub, "%s.%s" % (path, key))
        extra = schema.get("additionalProperties")
        if extra is False:
            for key in value:
                if key not in props:
                    errors.append("%s: unexpected property '%s'" % (path, key))
    if isinstance(value, list):
        items = schema.get("items")
        if isinstance(items, dict):
            for i, item in enumerate(value):
                errors += validate_schema(item, items, "%s[%d]" % (path, i))
        if "minItems" in schema and len(value) < schema["minItems"]:
            errors.append("%s: needs at least %d items" % (path, schema["minItems"]))
        if "maxItems" in schema and len(value) > schema["maxItems"]:
            errors.append("%s: allows at most %d items" % (path, schema["maxItems"]))
    if isinstance(value, str):
        if "minLength" in schema and len(value) < schema["minLength"]:
            errors.append("%s: shorter than %d characters" % (path, schema["minLength"]))
        if "maxLength" in schema and len(value) > schema["maxLength"]:
            errors.append("%s: longer than %d characters" % (path, schema["maxLength"]))
        if schema.get("pattern"):
            try:
                if not re.search(schema["pattern"], value):
                    errors.append("%s: does not match %s" % (path, schema["pattern"]))
            except re.error:
                pass
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]:
            errors.append("%s: below minimum %s" % (path, schema["minimum"]))
        if "maximum" in schema and value > schema["maximum"]:
            errors.append("%s: above maximum %s" % (path, schema["maximum"]))
    return errors[:60]


SCHEMA_CACHE = {"stamp": 0.0, "by_request": {}}


def schemas_for(request_id):
    """Schemas change rarely and are read on every call in a run, so keep them in
    memory for a second at a time."""
    now = time.time()
    if now - SCHEMA_CACHE["stamp"] > 1.0:
        fresh = {}
        for row in store.all("SELECT request_id, kind, spec FROM schemas WHERE enabled = 1"):
            fresh.setdefault(row["request_id"], []).append(row)
        SCHEMA_CACHE["by_request"] = fresh
        SCHEMA_CACHE["stamp"] = now
    return SCHEMA_CACHE["by_request"].get(request_id) or []


def check_schemas(request_id, spec, res):
    """Validate what was sent and what came back against the stored schemas."""
    if not request_id:
        return None
    rows = schemas_for(request_id)
    if not rows:
        return None
    report = {"checked": [], "errors": []}
    for row in rows:
        try:
            schema = json.loads(row["spec"])
        except ValueError:
            report["errors"].append("%s schema is not valid JSON" % row["kind"])
            continue
        raw = spec.get("raw") if row["kind"] == "request" else res.get("body")
        report["checked"].append(row["kind"])
        if not raw:
            report["errors"].append("%s body is empty, nothing to validate" % row["kind"])
            continue
        try:
            payload = json.loads(raw)
        except ValueError:
            report["errors"].append("%s body is not JSON" % row["kind"])
            continue
        report["errors"] += ["%s %s" % (row["kind"], e) for e in validate_schema(payload, schema)]
    report["ok"] = not report["errors"]
    return report


METRIC_SQL = ("INSERT INTO metrics_samples (id, request_id, name, method, url, status,"
              " time_ms, size_bytes, ok, source, run_id, user_id, created_at)"
              " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)")
METRIC_BUFFER = []
METRIC_LOCK = threading.Lock()


def record_metric(spec, res, source, run_id=None, request_id=None, name=None, user_id=None):
    """Queued rather than written immediately.

    A parallel run makes hundreds of these a second, and each one used to be its own
    transaction competing for the same connection lock — that was the slowest thing
    in a run. They are batched by the flusher below instead; losing a second of
    samples if the process is killed costs nothing. user_id defaults to the signed-in
    request; a monitor run passes its owner explicitly via spec["userId"].
    """
    uid = user_id if user_id is not None else (spec.get("userId") or current_user_id())
    row = (uuid.uuid4().hex, request_id, name or spec.get("name") or spec.get("url"),
           spec.get("method"), spec.get("url"), res.get("status", 0),
           res.get("time", 0), res.get("size", 0),
           1 if (not res.get("error") and 200 <= res.get("status", 0) < 400) else 0,
           source, run_id, uid, now_iso())
    with METRIC_LOCK:
        METRIC_BUFFER.append(row)
        full = len(METRIC_BUFFER) >= 200
    if full:
        flush_metrics()


def flush_metrics():
    with METRIC_LOCK:
        if not METRIC_BUFFER:
            return
        rows, METRIC_BUFFER[:] = list(METRIC_BUFFER), []
    try:
        store.many(METRIC_SQL, rows)
    except Exception as e:                                     # noqa: BLE001
        print("metrics not recorded:", e)


def metrics_flusher():
    while True:
        time.sleep(1)
        try:
            flush_metrics()
        except Exception:                                      # noqa: BLE001
            pass
        try:
            flush_access_log()
        except Exception:                                      # noqa: BLE001
            pass


def _num(v, default=0.0):
    """Coerce a value that is supposed to be numeric but, coming out of a
    database row, isn't always guaranteed to be one — a NULL, an empty
    string left over from data written before a column's type was enforced
    consistently (SQLite lets any storage class land in an INTEGER-affinity
    column regardless of what the schema says), or a driver/engine quirk on
    a different backend. round() and sorted() both fail hard on a bare
    string rather than coercing it themselves, so anything read out of a
    metrics row and about to be rounded, summed, or sorted numerically goes
    through this first instead of trusting the row's own reported type.
    """
    if v is None:
        return default
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


def performance_summary(run_id, user_id=None):
    """Aggregate + a response-time-over-time series for the performance results tab."""
    uid = user_id if user_id is not None else current_user_id()
    rows = store.all("SELECT time_ms, status, ok, created_at FROM metrics_samples"
                     " WHERE run_id = ? AND user_id = ? ORDER BY created_at", (run_id, uid))
    if not rows:
        return {"calls": 0, "ok": 0, "fail": 0, "avgMs": 0, "minMs": 0, "maxMs": 0,
               "p95Ms": 0, "throughput": 0, "series": []}
    times = sorted(_num(r["time_ms"]) for r in rows)
    ok = sum(1 for r in rows if r["ok"])
    started = rows[0]["created_at"]
    finished = rows[-1]["created_at"]
    try:
        span = max(1.0, (datetime.fromisoformat(finished) - datetime.fromisoformat(started)).total_seconds())
    except ValueError:
        span = 1.0
    # Bucketed into ~40 points so the chart stays light regardless of sample count.
    bucket_n = max(1, len(rows) // 40)
    series = []
    for i in range(0, len(rows), bucket_n):
        chunk = rows[i:i + bucket_n]
        series.append({"t": chunk[0]["created_at"],
                       "avgMs": round(sum(_num(r["time_ms"]) for r in chunk) / len(chunk)),
                       "count": len(chunk)})
    return {"calls": len(rows), "ok": ok, "fail": len(rows) - ok,
            "avgMs": round(sum(times) / len(times)), "minMs": times[0], "maxMs": times[-1],
            "p95Ms": times[min(len(times) - 1, int(len(times) * 0.95))],
            "throughput": round(len(rows) / span, 2), "series": series}


def metrics_summary(since_hours=24):
    """Per-request timing and success rate, plus a rollup for the whole workspace.

    Two queries, not one per request: the old version ran a second query for every
    row just to work out a percentile, which meant a hundred round trips and a full
    scan of the samples table each time the panel was opened.
    """
    uid = current_user_id()
    flush_metrics()                       # so the panel never lags behind a run
    cutoff = (now_local() - timedelta(hours=max(1, int(since_hours)))).isoformat(timespec="seconds")
    rows = store.all(
        "SELECT name, method, url, request_id, COUNT(*) AS calls,"
        " SUM(ok) AS ok, AVG(time_ms) AS avg_ms, MIN(time_ms) AS min_ms,"
        " MAX(time_ms) AS max_ms, AVG(size_bytes) AS avg_size"
        " FROM metrics_samples WHERE user_id = ? AND created_at >= ? GROUP BY name, method, url, request_id"
        " ORDER BY calls DESC LIMIT 100", (uid, cutoff))
    if not rows:
        return {"requests": [], "totals": {"calls": 0, "ok": 0, "avgMs": 0}}

    # One pass over the timings, bucketed in Python, instead of a query per group.
    buckets = {}
    for sample in store.all("SELECT name, method, time_ms FROM metrics_samples"
                            " WHERE user_id = ? AND created_at >= ? ORDER BY name, method, time_ms", (uid, cutoff)):
        buckets.setdefault((sample["name"], sample["method"]), []).append(_num(sample["time_ms"]))

    out = []
    for r in rows:
        times = buckets.get((r["name"], r["method"]), [])
        p50 = times[min(len(times) - 1, int((len(times) - 1) * 0.50))] if times else 0
        p95 = times[min(len(times) - 1, int((len(times) - 1) * 0.95))] if times else 0
        p99 = times[min(len(times) - 1, int((len(times) - 1) * 0.99))] if times else 0
        out.append({"name": r["name"], "method": r["method"], "url": r["url"],
                    "calls": r["calls"], "ok": r["ok"] or 0,
                    "failed": (r["calls"] or 0) - (r["ok"] or 0),
                    "avgMs": round(_num(r["avg_ms"])), "minMs": _num(r["min_ms"]),
                    "maxMs": _num(r["max_ms"]), "p50Ms": p50, "p95Ms": p95, "p99Ms": p99,
                    "avgSize": round(_num(r["avg_size"]))})
    totals = store.all("SELECT COUNT(*) AS calls, SUM(ok) AS ok, AVG(time_ms) AS avg_ms"
                       " FROM metrics_samples WHERE user_id = ? AND created_at >= ?", (uid, cutoff))
    t = totals[0] if totals else {}
    return {"requests": out,
            "totals": {"calls": t.get("calls") or 0, "ok": t.get("ok") or 0,
                       "avgMs": round(_num(t.get("avg_ms")))}}


def snapshot_collection(collection, label="", user_id=None):
    """Freeze a collection and write what changed against the previous version."""
    uid = user_id if user_id is not None else current_user_id()
    cid = collection["id"]
    previous = store.all("SELECT id, version, snapshot FROM collection_versions"
                         " WHERE collection_id = ? AND user_id = ? ORDER BY version DESC LIMIT 1",
                         (cid, uid))
    version = (previous[0]["version"] + 1) if previous else 1
    vid = uuid.uuid4().hex
    body = json.dumps(collection, ensure_ascii=False)

    ids = []

    def collect_ids(items):
        for it in items or []:
            if it.get("folder"):
                collect_ids(it.get("items"))
            else:
                ids.append(it["id"])

    collect_ids(collection.get("items"))
    responses = {}
    if ids:
        marks = ",".join("?" * len(ids))
        for row in store.all("SELECT request_id, status, status_text, time_ms, res_headers,"
                             " res_body FROM responses WHERE kind = 'last' AND user_id = ?"
                             " AND request_id IN (%s)" % marks, [uid] + ids):
            responses[row["request_id"]] = {
                "status": row["status"], "statusText": row["status_text"],
                "time": row["time_ms"], "headers": row["res_headers"],
                "body": row["res_body"]}

    def flat(items, out=None, path=""):
        out = out if out is not None else {}
        for it in items or []:
            here = path + "/" + (it.get("name") or "")
            if it.get("folder"):
                out[it["id"]] = ("folder", here, "")
                flat(it.get("items"), out, here)
            else:
                out[it["id"]] = ("request", here, json.dumps(it.get("req"), sort_keys=True))
        return out

    now = flat(collection.get("items"))
    before = flat(json.loads(previous[0]["snapshot"]).get("items")) if previous else {}
    variables_snapshot = variables_for(cid, user_id=uid)
    entries = []
    for key, (kind, path, body_json) in now.items():
        if key not in before:
            entries.append(("added", kind, key, path, ""))
        elif before[key][2] != body_json:
            entries.append(("changed", kind, key, path, "request body or settings differ"))
        elif before[key][1] != path:
            entries.append(("changed", kind, key, path, "moved from " + before[key][1]))
    for key, (kind, path, _) in before.items():
        if key not in now:
            entries.append(("removed", kind, key, path, ""))

    store.run("INSERT INTO collection_versions (id, collection_id, version, label, snapshot,"
              " responses, environment, request_count, user_id, created_at)"
              " VALUES (?,?,?,?,?,?,?,?,?,?)",
              (vid, cid, version, label or "v%d" % version, body,
               json.dumps(responses, ensure_ascii=False),
               json.dumps(variables_snapshot, ensure_ascii=False),
               sum(1 for v in now.values() if v[0] == "request"), uid, now_iso()))
    for action, kind, target, path, detail in entries:
        store.run("INSERT INTO changelog (id, collection_id, version_id, action, target_type,"
                  " target_id, target_name, detail, user_id, created_at)"
                  " VALUES (?,?,?,?,?,?,?,?,?,?)",
                  (uuid.uuid4().hex, cid, vid, action, kind, target, path, detail, uid, now_iso()))
    return {"id": vid, "version": version, "changes": len(entries)}



# --------------------------------------------------------------------------- #
#  Comparing two versions                                                      #
# --------------------------------------------------------------------------- #
def pretty(text):
    """Reformat JSON so a diff compares fields rather than one very long line."""
    text = text or ""
    stripped = text.strip()
    if not stripped or stripped[0] not in "{[":
        return text
    try:
        return json.dumps(json.loads(stripped), indent=2, ensure_ascii=False)
    except ValueError:
        return text


_JSON_DIFF_FAIL = object()   # sentinel distinct from a legitimate JSON `null`


def _try_parse_json(s):
    s = (s or "").strip()
    if not s:
        return _JSON_DIFF_FAIL
    try:
        return json.loads(s)
    except (TypeError, ValueError):
        return _JSON_DIFF_FAIL


def json_structural_diff(a, b, path="$"):
    """Structural diff between two already-decoded JSON values: every added,
    removed, or changed key/index gets its own entry with a JSONPath spelling
    ("$.data.customer.id") — the same one the Response tree's JSONPath
    inspector already produces, so a path copied from one place means the
    same thing pasted into the other. This is the one JSON-diff engine every
    caller (request body, response body, Version compare, history compare,
    current-vs-saved) goes through, never a second implementation per screen.

    Arrays are compared BY POSITION, not by matching values — index 0 against
    index 0, and so on. This is a deliberate, documented choice rather than
    a guess: the spec leaves array-order semantics open, and comparing by
    position is the simplest behavior to predict purely from the result
    (reordering a list shows every shifted element as "changed", never as a
    detected "move" — there is no move detection here).
    """
    out = []

    def walk(x, y, p):
        if isinstance(x, dict) and isinstance(y, dict):
            for k in sorted(set(x) | set(y)):
                kp = p + "." + str(k)
                if k not in x:
                    out.append({"path": kp, "status": "added", "before": None, "after": y[k]})
                elif k not in y:
                    out.append({"path": kp, "status": "removed", "before": x[k], "after": None})
                else:
                    walk(x[k], y[k], kp)
        elif isinstance(x, list) and isinstance(y, list):
            for i in range(max(len(x), len(y))):
                ip = p + "[%d]" % i
                if i >= len(x):
                    out.append({"path": ip, "status": "added", "before": None, "after": y[i]})
                elif i >= len(y):
                    out.append({"path": ip, "status": "removed", "before": x[i], "after": None})
                else:
                    walk(x[i], y[i], ip)
        elif x == y and type(x) == type(y):
            out.append({"path": p, "status": "unchanged", "before": x, "after": y})
        else:
            out.append({"path": p, "status": "changed", "before": x, "after": y})

    walk(a, b, path)
    return out


def json_diff_field(label, raw_before, raw_after):
    """Picks structural JSON diff when both sides parse as JSON, and falls
    back to the existing line-based text diff otherwise (plain text, XML,
    HTML, or a body that isn't valid JSON on one side) — the text-diff
    fallback the spec asks for, reusing line_diff rather than a second
    text-diff implementation. Returns None when the two sides are
    identical, so callers can skip adding a field for unchanged content.
    """
    if raw_before == raw_after:
        return None
    a, b = _try_parse_json(raw_before), _try_parse_json(raw_after)
    if a is not _JSON_DIFF_FAIL and b is not _JSON_DIFF_FAIL:
        entries = json_structural_diff(a, b)
        if any(e["status"] != "unchanged" for e in entries):
            return {"label": label, "kind": "json", "entries": entries}
        return None
    return {"label": label, "kind": "lines", "diff": line_diff(raw_before, raw_after)}


def line_diff(before, after):
    """A unified line diff, so a changed body reads like a code review."""
    a = pretty(before).splitlines()
    b = pretty(after).splitlines()
    if a == b:
        return []
    out = []
    matcher = difflib.SequenceMatcher(None, a, b)
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            block = a[i1:i2]
            if len(block) > 6:            # keep a little context, drop the rest
                for line in block[:3]:
                    out.append({"type": " ", "text": line})
                out.append({"type": "…", "text": "%d unchanged lines" % (len(block) - 6)})
                for line in block[-3:]:
                    out.append({"type": " ", "text": line})
            else:
                out += [{"type": " ", "text": line} for line in block]
        else:
            out += [{"type": "-", "text": line} for line in a[i1:i2]]
            out += [{"type": "+", "text": line} for line in b[j1:j2]]
    return out[:400]


def kv_diff(before, after):
    """Which keys were added, removed or given a different value."""
    live = lambda arr: {str(x.get("k")): str(x.get("v", ""))
                        for x in (arr or []) if x.get("k") and x.get("on", True)}
    a, b = live(before), live(after)
    added = [{"k": k, "v": b[k]} for k in b if k not in a]
    removed = [{"k": k, "v": a[k]} for k in a if k not in b]
    changed = [{"k": k, "before": a[k], "after": b[k]} for k in a if k in b and a[k] != b[k]]
    return {"added": added, "removed": removed, "changed": changed}


def resolve_with(text, env):
    if not isinstance(text, str) or not env:
        return text
    return VAR.sub(lambda m: str(env.get(m.group(1), m.group(0))), text)


def summarise(req, res, env=None):
    """One request flattened into what a person actually compares."""
    req = req or {}
    env = env or {}
    live = lambda arr: [{"k": str(x.get("k")), "v": str(x.get("v", ""))}
                        for x in (arr or []) if x.get("k") and x.get("on", True)]
    body = req.get("body") or {}
    res = res or {}
    headers = res.get("headers")
    if isinstance(headers, str):
        try:
            headers = json.loads(headers or "{}")
        except ValueError:
            headers = {}
    auth = req.get("auth") or {}
    used = {}
    for name in set(VAR.findall(json.dumps([req.get("url"), live(req.get("headers")),
                                            body.get("raw")], ensure_ascii=False))):
        used[name] = env.get(name, None)
    return {
        "method": req.get("method", ""), "url": req.get("url", ""),
        "urlResolved": resolve_with(req.get("url", ""), env),
        "name": req.get("name", ""),
        "params": live(req.get("params")),
        "headers": [dict(h, resolved=resolve_with(h["v"], env)) for h in live(req.get("headers"))],
        "auth": auth.get("type", "none"),
        "bodyMode": body.get("mode", "none"), "body": body.get("raw", ""),
        "bodyResolved": resolve_with(body.get("raw", ""), env),
        "variables": used,
        "form": live(body.get("form")), "urlenc": live(body.get("urlenc")),
        "tests": req.get("tests", ""), "preRequest": req.get("preRequest", ""),
        "response": {"status": res.get("status"), "statusText": res.get("statusText", ""),
                     "headers": [{"k": k, "v": v} for k, v in (headers or {}).items()],
                     "body": res.get("body", "")} if res else None,
    }


def request_diff(before, after, res_before, res_after):
    """Every field of one request, before and after."""
    fields = []
    a, b = before or {}, after or {}

    for label, key in (("Method", "method"), ("URL", "url"), ("Name", "name")):
        if str(a.get(key, "")) != str(b.get(key, "")):
            fields.append({"label": label, "kind": "text",
                           "before": a.get(key, ""), "after": b.get(key, "")})

    for label, key in (("Query parameters", "params"), ("Headers", "headers")):
        change = kv_diff(a.get(key), b.get(key))
        if change["added"] or change["removed"] or change["changed"]:
            fields.append({"label": label, "kind": "kv", **change})

    auth_a, auth_b = a.get("auth") or {}, b.get("auth") or {}
    if json.dumps(auth_a, sort_keys=True) != json.dumps(auth_b, sort_keys=True):
        fields.append({"label": "Authorization", "kind": "text",
                       "before": auth_a.get("type", "none"), "after": auth_b.get("type", "none"),
                       "note": "credentials also changed"
                               if auth_a.get("type") == auth_b.get("type") else ""})

    body_a, body_b = a.get("body") or {}, b.get("body") or {}
    if body_a.get("mode") != body_b.get("mode"):
        fields.append({"label": "Body type", "kind": "text",
                       "before": body_a.get("mode", "none"), "after": body_b.get("mode", "none")})
    body_field = json_diff_field("Request body", body_a.get("raw") or "", body_b.get("raw") or "")
    if body_field:
        fields.append(body_field)
    for label, key in (("Form data", "form"), ("Urlencoded body", "urlenc")):
        change = kv_diff(body_a.get(key), body_b.get(key))
        if change["added"] or change["removed"] or change["changed"]:
            fields.append({"label": label, "kind": "kv", **change})

    for label, key in (("Tests", "tests"), ("Pre-request script", "preRequest")):
        if (a.get(key) or "") != (b.get(key) or ""):
            fields.append({"label": label, "kind": "lines",
                           "diff": line_diff(a.get(key), b.get(key))})

    settings_a, settings_b = a.get("settings") or {}, b.get("settings") or {}
    if json.dumps(settings_a, sort_keys=True) != json.dumps(settings_b, sort_keys=True):
        # Kept uniform with json_diff_field: entries carry every status
        # (including "unchanged"), same as the spec's own worked example
        # ("data.id unchanged") — the frontend decides whether to show
        # unchanged rows, this never pre-filters them out here.
        fields.append({"label": "Settings", "kind": "json",
                       "entries": json_structural_diff(settings_a, settings_b)})

    ra, rb = res_before or {}, res_after or {}
    if bool(ra) != bool(rb):
        fields.append({"label": "Response", "kind": "text",
                       "before": "%s" % (ra.get("status") if ra else "not captured"),
                       "after": "%s" % (rb.get("status") if rb else "not captured"),
                       "note": "a version only carries a response if the request had "
                               "been sent before the snapshot was taken"})
    if ra or rb:
        if ra.get("status") != rb.get("status"):
            fields.append({"label": "Response status", "kind": "text",
                           "before": ra.get("status", "—"), "after": rb.get("status", "—")})
        head_a = json.loads(ra.get("headers") or "{}") if isinstance(ra.get("headers"), str) else (ra.get("headers") or {})
        head_b = json.loads(rb.get("headers") or "{}") if isinstance(rb.get("headers"), str) else (rb.get("headers") or {})
        if head_a != head_b:
            to_kv = lambda d: [{"k": k, "v": v, "on": True} for k, v in (d or {}).items()]
            change = kv_diff(to_kv(head_a), to_kv(head_b))
            if change["added"] or change["removed"] or change["changed"]:
                fields.append({"label": "Response headers", "kind": "kv", **change})
        res_body_field = json_diff_field("Response body", ra.get("body") or "", rb.get("body") or "")
        if res_body_field:
            fields.append(res_body_field)
    return fields


def version_payload(version_id, collection_id):
    """Either a stored version or, for 'current', the collection as it stands."""
    if version_id == "current":
        col = store.load_collection(collection_id)
        responses = {}
        for row in store.all("SELECT request_id, status, status_text, time_ms, res_headers,"
                             " res_body FROM responses WHERE kind = 'last'"):
            responses[row["request_id"]] = {
                "status": row["status"], "statusText": row["status_text"],
                "time": row["time_ms"], "headers": row["res_headers"], "body": row["res_body"]}
        return {"label": "Current", "version": None, "created_at": now_iso(),
                "collection": col or {"items": []}, "responses": responses,
                "environment": variables_for(collection_id)}
    rows = store.all("SELECT * FROM collection_versions WHERE id = ?", (version_id,))
    if not rows:
        return None
    row = rows[0]
    return {"label": row["label"], "version": row["version"], "created_at": row["created_at"],
            "collection": json.loads(row["snapshot"]),
            "responses": json.loads(row.get("responses") or "{}"),
            "environment": json.loads(row.get("environment") or "{}")}


def flatten_requests(collection, path="", out=None):
    out = {} if out is None else out
    for it in (collection or {}).get("items", []) if isinstance(collection, dict) else []:
        here = (path + " / " if path else "") + (it.get("name") or "")
        if it.get("folder"):
            flatten_requests({"items": it.get("items")}, here, out)
        else:
            out[it["id"]] = {"name": it.get("name") or "", "path": here, "req": it.get("req") or {}}
    return out


def compare_versions(collection_id, from_id, to_id):
    left = version_payload(from_id, collection_id)
    right = version_payload(to_id, collection_id)
    if not left or not right:
        return None
    a = flatten_requests(left["collection"])
    b = flatten_requests(right["collection"])
    requests_out, unchanged = [], []
    for rid in sorted(set(a) | set(b), key=lambda r: (b.get(r) or a.get(r))["path"]):
        before, after = a.get(rid), b.get(rid)
        if before and not after:
            requests_out.append({"id": rid, "name": before["name"], "path": before["path"],
                                 "status": "removed", "fields": []})
        elif after and not before:
            requests_out.append({"id": rid, "name": after["name"], "path": after["path"],
                                 "status": "added", "fields": []})
        else:
            fields = request_diff(before["req"], after["req"],
                                  left["responses"].get(rid), right["responses"].get(rid))
            if fields:
                requests_out.append({"id": rid, "name": after["name"], "path": after["path"],
                                     "status": "changed", "fields": fields})
            else:
                unchanged.append({"id": rid, "name": after["name"], "path": after["path"],
                                  "status": "same", "fields": []})
    for entry in requests_out + unchanged:
        rid = entry["id"]
        entry["before"] = summarise(a[rid]["req"], left["responses"].get(rid),
                                    left.get("environment")) if rid in a else None
        entry["after"] = summarise(b[rid]["req"], right["responses"].get(rid),
                                   right.get("environment")) if rid in b else None

    counts = {"added": 0, "removed": 0, "changed": 0, "same": len(unchanged)}
    for r in requests_out:
        counts[r["status"]] += 1
    return {"from": dict({k: left[k] for k in ("label", "version", "created_at")},
                         environment=left.get("environment") or {}),
            "to": dict({k: right[k] for k in ("label", "version", "created_at")},
                       environment=right.get("environment") or {}),
            "requests": requests_out, "unchanged": unchanged, "summary": counts}


def doc_tags_text(raw):
    """Tags are stored as a JSON array string; fall back to the raw text when
    they do not parse, so hand-typed values still show up."""
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return ", ".join(str(t) for t in parsed)
    except (TypeError, ValueError):
        pass
    return str(raw or "")


def request_doc_lines(rid, name, req, meta, example, level=2):
    """The documentation for ONE request — shared by the collection generator
    below and the single-request route, so the two can never drift apart in
    format the way they had before this was extracted."""
    lines = ["%s %s" % ("#" * min(6, level), name or "Request"), "",
             "`%s %s`" % (req.get("method", "GET"), req.get("url", "")), ""]
    info = meta.get(rid) or {}
    if info.get("description"):
        lines += [info["description"], ""]
    if info.get("tags"):
        lines += ["Tags: " + doc_tags_text(info["tags"]), ""]
    live = lambda arr: [x for x in (arr or []) if x.get("on") and x.get("k")]
    if live(req.get("params")):
        lines += ["| Query | Value | Description |", "|---|---|---|"]
        lines += ["| `%s` | `%s` | %s |" % (p["k"], p["v"], p.get("d", ""))
                  for p in live(req.get("params"))]
        lines.append("")
    if live(req.get("headers")):
        lines += ["| Header | Value |", "|---|---|"]
        lines += ["| `%s` | `%s` |" % (h["k"], h["v"]) for h in live(req.get("headers"))]
        lines.append("")
    body = (req.get("body") or {})
    if body.get("mode") == "raw" and (body.get("raw") or "").strip():
        lines += ["Request body:", "", "```" + (body.get("lang") or "json"),
                  body["raw"], "```", ""]
    if example and (example["res_body"] or "").strip():
        lines += ["Example response (`%s`):" % example["status"], "",
                  "```json", example["res_body"][:4000], "```", ""]
    return lines


def render_request_docs(rid, uid=None):
    """Documentation for a single request, in exactly the shape the collection
    generator produces — same heading, code line, tables and blocks."""
    uid = uid if uid is not None else current_user_id()
    rows = store.all("SELECT r.id, r.name, r.spec FROM requests r"
                     " JOIN collections c ON c.id = r.collection_id"
                     " WHERE r.id = ? AND c.user_id = ?", (rid, uid))
    if not rows:
        return None
    row = rows[0]
    try:
        req = json.loads(row["spec"] or "{}")
    except (TypeError, ValueError):
        req = {}
    if not isinstance(req, dict):
        req = {}
    meta = {m["request_id"]: m for m in store.all(
        "SELECT request_id, description, tags FROM request_metadata WHERE request_id = ?", (rid,))}
    example = store.all("SELECT status, res_body FROM responses WHERE request_id = ?"
                        " ORDER BY kind DESC LIMIT 1", (rid,))
    lines = request_doc_lines(rid, row["name"], req, meta,
                              example[0] if example else None, level=1)
    return "\n".join(lines)


def render_docs(collection, fmt="markdown"):
    """Turn a collection into API documentation, using the stored metadata."""
    lines = ["# %s" % (collection.get("name") or "Collection"), ""]
    meta = {r["request_id"]: r for r in store.all(
        "SELECT request_id, description, tags FROM request_metadata")}
    # Pulled once up front; the previous version queried inside the walk, so a
    # hundred-request collection meant a hundred extra round trips.
    examples = {}
    for row in store.all("SELECT request_id, status, res_body, kind FROM responses"
                         " ORDER BY request_id, kind DESC"):
        examples.setdefault(row["request_id"], row)

    def walk(items, depth=0):
        nonlocal lines
        for it in items or []:
            if it.get("folder"):
                lines.append("%s %s" % ("#" * min(6, depth + 2), it.get("name") or "Folder"))
                lines.append("")
                walk(it.get("items"), depth + 1)
                continue
            lines += request_doc_lines(it["id"], it.get("name"), it.get("req") or {},
                                       meta, examples.get(it["id"]), level=depth + 2)

    walk(collection.get("items"))
    markdown = "\n".join(lines)
    if fmt == "html":
        body = esc_html(markdown)
        return ("<!doctype html><meta charset='utf-8'><title>%s</title>"
                "<style>body{font:15px/1.6 -apple-system,Segoe UI,Roboto,sans-serif;"
                "max-width:860px;margin:40px auto;padding:0 20px;color:#1f1f1f}"
                "pre{background:#f5f5f5;padding:12px;border-radius:6px;overflow:auto}"
                "code{font-family:ui-monospace,Menlo,monospace}"
                "table{border-collapse:collapse;margin:8px 0}td,th{border:1px solid #ddd;"
                "padding:6px 10px;text-align:left}</style><pre>%s</pre>"
                % (esc_html(collection.get("name") or "API"), body))
    return markdown


def esc_html(text):
    return (str(text).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))


# --------------------------------------------------------------------------- #
#  Structured API docs (Swagger-style). The markdown generator above stays as
#  the export format; this builder produces a JSON spec the UI renders as an
#  interactive, Swagger-like page. Free-text descriptions the user types in
#  that UI (per operation, per parameter, per body/response field) are stored
#  as "overlay" JSON rows in workspace_settings, keyed
#  docsoverlay:req:<request_id> / docsoverlay:col:<collection_id>, and merged
#  over what the request spec itself provides — so editing never rewrites the
#  requests, and regenerating keeps the hand-written text.                    #
# --------------------------------------------------------------------------- #

OVERLAY_PREFIX = "docsoverlay:"


def docs_overlay(uid, key):
    # workspace_settings' primary key is `name` alone (user_id was bolted on by
    # an ALTER), so every user's row composes their id into the key — same
    # trick the ui: row below already uses.
    rows = store.all("SELECT value FROM workspace_settings WHERE name = ?",
                     (OVERLAY_PREFIX + uid + ":" + key,))
    if not rows:
        return {}
    try:
        parsed = json.loads(rows[0]["value"] or "{}")
    except (TypeError, ValueError):
        return {}
    return parsed if isinstance(parsed, dict) else {}


def docs_overlay_save(uid, key, data):
    store.run("INSERT INTO workspace_settings (name, value, user_id, updated_at)"
              " VALUES (?,?,?,?) ON CONFLICT (name) DO UPDATE SET"
              " value = excluded.value, user_id = excluded.user_id,"
              " updated_at = excluded.updated_at",
              (OVERLAY_PREFIX + uid + ":" + key, json.dumps(data, ensure_ascii=False),
               uid, now_iso()))


def docs_type_of(value):
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, (int, float)):
        return "number" if isinstance(value, float) else "integer"
    if isinstance(value, str):
        return "string"
    if isinstance(value, list):
        return "array"
    if isinstance(value, dict):
        return "object"
    if value is None:
        return "null"
    return "string"


def docs_field_nodes(value, depth=0):
    """One level of a JSON example → field rows for the docs UI. The frontend
    renders these as a schema table (and lets the user describe each one);
    depth keeps pathological nesting bounded."""
    if depth >= 5 or not isinstance(value, dict):
        return []
    rows = []
    for name, val in value.items():
        row = {"name": name, "type": docs_type_of(val), "example": val}
        if isinstance(val, dict):
            row["fields"] = docs_field_nodes(val, depth + 1)
        elif isinstance(val, list):
            sample = val[0] if val else None
            row["itemType"] = docs_type_of(sample)
            if isinstance(sample, dict):
                row["fields"] = docs_field_nodes(sample, depth + 1)
        rows.append(row)
    return rows


def build_docs_operation(rid, name, req, folder_path, meta, example, overlay):
    """One endpoint as a structured dict, merging: the request spec itself
    (method/url/params/...), the request_metadata prose, and the docs overlay
    the user may have edited in the UI."""
    info = meta.get(rid) or {}
    ov = overlay or {}
    live = lambda arr: [x for x in (arr or []) if x.get("on") and (x.get("k") or "").strip()]
    url = req.get("url", "")
    op = {
        "id": rid,
        "name": name or "Request",
        "summary": ov.get("summary") if ov.get("summary") is not None else (name or ""),
        "description": ov.get("description") if ov.get("description") is not None else (info.get("description") or ""),
        "tags": ov.get("tags") if ov.get("tags") is not None else ([t.strip() for t in doc_tags_text(info.get("tags")).split(",") if t.strip()] or ([folder_path[0]] if folder_path else [])),
        "method": (req.get("method") or "GET").upper(),
        "url": url,
        "folder": folder_path,
        "deprecated": bool(ov.get("deprecated")),
        "params": [],
        "body": None,
        "response": None,
    }
    param_desc = ov.get("params") or {}
    header_desc = ov.get("headers") or {}
    for p in live(req.get("params")):
        op["params"].append({"in": "query", "name": p["k"], "value": p.get("v", ""),
                             "required": bool(p.get("req")),
                             "description": param_desc.get(p["k"], p.get("d", ""))})
    for h in live(req.get("headers")):
        op["params"].append({"in": "header", "name": h["k"], "value": h.get("v", ""),
                             "required": bool(h.get("req")),
                             "description": header_desc.get(h["k"], h.get("d", ""))})
    # Authentication is stored separately from the editable header table in a
    # request, but it is still part of the public HTTP contract and therefore
    # belongs in generated documentation.
    auth = req.get("auth") if isinstance(req.get("auth"), dict) else {}
    auth_type = str(auth.get("type") or "none").lower()
    documented_headers = {str(item.get("name") or "").lower() for item in op["params"] if item.get("in") == "header"}
    if auth_type in ("bearer", "basic", "oauth2") and "authorization" not in documented_headers:
        scheme = "Bearer <token>" if auth_type in ("bearer", "oauth2") else "Basic <credentials>"
        op["params"].append({"in": "header", "name": "Authorization", "value": scheme,
                             "required": True, "description": header_desc.get("Authorization", "%s authentication header." % scheme.split()[0])})
    elif auth_type in ("apikey", "api-key", "api_key"):
        key_name = str(auth.get("key") or "X-API-Key")
        if key_name.lower() not in documented_headers:
            op["params"].append({"in": "header", "name": key_name, "value": auth.get("val", ""),
                                 "required": True, "description": header_desc.get(key_name, "API key authentication header.")})
    body = (req.get("body") or {})
    if body.get("mode") == "raw" and (body.get("raw") or "").strip():
        op["body"] = {"kind": "raw", "lang": body.get("lang") or "json",
                      "content": body["raw"],
                      "fieldDescs": ov.get("bodyFields") or {}}
    elif body.get("mode") in ("form", "urlenc") and live(body.get(body.get("mode"))):
        form_desc = ov.get("bodyForm") or {}
        op["body"] = {"kind": body["mode"],
                      "fields": [{"name": p["k"], "value": p.get("v", ""),
                                  "required": bool(p.get("req")),
                                  "description": form_desc.get(p["k"], p.get("d", ""))}
                                 for p in live(body.get(body["mode"]))]}
    if example and (example["res_body"] or "").strip():
        ct = "application/json"
        raw_headers = example.get("res_headers")
        if isinstance(raw_headers, str) and raw_headers:
            try:
                hdrs = json.loads(raw_headers)
                if isinstance(hdrs, dict):
                    ct = next((v for k, v in hdrs.items() if k.lower() == "content-type"), ct)
            except (TypeError, ValueError):
                m = re.search(r"content-type:\s*([^\r\n;]+)", raw_headers, re.I)
                if m:
                    ct = m.group(1).strip()
        op["response"] = {
            "status": example["status"] or 200,
            "contentType": ct,
            "example": example["res_body"][:20000],
            "fieldDescs": ov.get("responseFields") or {},
        }
    return op


def build_docs_spec(collection, uid):
    """Full collection spec: header info + one operation per request, grouped
    by folder path (which the UI further groups by tag when tags are used)."""
    cid = collection["id"]
    ov = docs_overlay(uid, "col:" + cid)
    meta = {r["request_id"]: r for r in store.all(
        "SELECT request_id, description, tags FROM request_metadata")}
    examples = {}
    for row in store.all("SELECT request_id, status, res_body, kind, res_headers"
                         " FROM responses ORDER BY request_id, kind DESC"):
        examples.setdefault(row["request_id"], row)
    overlay_reqs = {}
    for row in store.all("SELECT name, value FROM workspace_settings WHERE name LIKE ?",
                         (OVERLAY_PREFIX + uid + ":req:%",)):
        try:
            overlay_reqs[row["name"].rsplit(":", 1)[-1]] = json.loads(row["value"] or "{}")
        except (TypeError, ValueError):
            pass

    operations = []

    def walk(items, path):
        for it in items or []:
            if it.get("folder"):
                walk(it.get("items"), path + [it.get("name") or "Folder"])
                continue
            operations.append(build_docs_operation(
                it["id"], it.get("name"), it.get("req") or {}, path, meta,
                examples.get(it["id"]), overlay_reqs.get(it["id"])))

    walk(collection.get("items"), [])
    return {
        "id": cid,
        "title": ov.get("title") or collection.get("name") or "API",
        "description": ov.get("description") or "",
        "version": ov.get("version") or "1.0.0",
        "tagDescs": ov.get("tagDescs") or {},
        "operations": operations,
    }


def _docs_ai_fields(value, depth=0, prefix="", array_item=False):
    """Flatten a JSON example to field paths without sending field values to AI."""
    if depth >= 6 or not isinstance(value, dict):
        return []
    output = []
    for name, child in value.items():
        path = (prefix + ("[]." if array_item else ".") if prefix else "") + str(name)
        field = {"path": path, "type": docs_type_of(child)}
        if isinstance(child, list):
            sample = child[0] if child else None
            field["itemType"] = docs_type_of(sample)
        output.append(field)
        if isinstance(child, dict):
            output.extend(_docs_ai_fields(child, depth + 1, path, False))
        elif isinstance(child, list) and child and isinstance(child[0], dict):
            output.extend(_docs_ai_fields(child[0], depth + 1, path, True))
    return output



def _docs_ai_contract(spec, dom_contract=None):
    """Build the complete allow-listed documentation contract for AI.

    ``#docsOut`` is used as semantic context, but it is *not* allowed to reduce
    coverage.  Older production bundles omit collapsed operation bodies from the
    DOM, and an endpoint can contain hundreds of nested fields.  The server spec
    therefore remains the source of truth for every describable field; DOM rows
    only refine labels/types and tell us which descriptions are already visible.
    """
    dom_ops = {}
    if isinstance(dom_contract, dict):
        for item in dom_contract.get("operations") or []:
            if isinstance(item, dict) and item.get("id"):
                dom_ops[str(item["id"])] = item

    compact, allowed = [], {}
    for operation in spec.get("operations", [])[:120]:
        op_id = str(operation.get("id") or "")
        if not op_id:
            continue

        body_fields, response_fields, body_form = [], [], []
        body = operation.get("body") or {}
        if body.get("kind") == "raw":
            try:
                body_value = json.loads(body.get("content") or "{}")
                if isinstance(body_value, list):
                    body_value = body_value[0] if body_value else {}
                body_fields = _docs_ai_fields(body_value)
            except (TypeError, ValueError):
                pass
        elif isinstance(body.get("fields"), list):
            body_form = [{
                "name": str(field.get("name") or ""),
                "type": docs_type_of(field.get("value")),
                "description": str(field.get("description") or "").strip(),
            } for field in body.get("fields") if field.get("name")]

        response = operation.get("response") or {}
        try:
            response_value = json.loads(response.get("example") or "{}")
            if isinstance(response_value, list):
                response_value = response_value[0] if response_value else {}
            response_fields = _docs_ai_fields(response_value)
        except (TypeError, ValueError):
            pass

        parameters = [{
            "name": str(p.get("name") or ""),
            "in": str(p.get("in") or "query"),
            "required": bool(p.get("required")),
            "type": docs_type_of(p.get("value")),
            "description": str(p.get("description") or "").strip(),
        } for p in operation.get("params", []) if p.get("name")]

        body_descs = body.get("fieldDescs") if isinstance(body.get("fieldDescs"), dict) else {}
        response_descs = response.get("fieldDescs") if isinstance(response.get("fieldDescs"), dict) else {}

        allowed_op = {
            "params": {p["name"] for p in parameters if p.get("in") != "header"},
            "headers": {p["name"] for p in parameters if p.get("in") == "header"},
            "bodyForm": {field["name"] for field in body_form},
            "bodyFields": {field["path"] for field in body_fields},
            "responseFields": {field["path"] for field in response_fields},
        }
        allowed[op_id] = allowed_op

        # Start from the COMPLETE server-side contract so collapsed DOM sections
        # or a partially rendered old frontend can never make fields disappear.
        target_map = {}
        def add_target(bucket, key, name, type_name="", location="", existing=""):
            if not key or bucket not in allowed_op or key not in allowed_op[bucket]:
                return
            target_map[(bucket, key)] = {
                "bucket": bucket,
                "key": key,
                "name": name or key.split(".")[-1].replace("[]", ""),
                "type": type_name or "",
                "in": location or "",
                "needsDescription": not bool(str(existing or "").strip()),
            }

        for p in parameters:
            bucket = "headers" if p.get("in") == "header" else "params"
            add_target(bucket, p["name"], p["name"], p.get("type"), p.get("in"), p.get("description"))
        for field in body_form:
            add_target("bodyForm", field["name"], field["name"], field.get("type"), "body", field.get("description"))
        for field in body_fields:
            key = field["path"]
            add_target("bodyFields", key, key.split(".")[-1].replace("[]", ""), field.get("type"), "body", body_descs.get(key))
        for field in response_fields:
            key = field["path"]
            add_target("responseFields", key, key.split(".")[-1].replace("[]", ""), field.get("type"), "response", response_descs.get(key))

        # Merge semantic DOM metadata/descriptions on top.  This improves context
        # while preserving the complete server-side target set above.
        dom_op = dom_ops.get(op_id)
        if isinstance(dom_op, dict):
            for target in dom_op.get("targets") or []:
                if not isinstance(target, dict):
                    continue
                bucket = str(target.get("bucket") or "")
                key = str(target.get("key") or "")
                item = target_map.get((bucket, key))
                if not item:
                    continue
                if target.get("name"):
                    item["name"] = str(target.get("name"))
                if target.get("type"):
                    item["type"] = str(target.get("type"))
                if target.get("in"):
                    item["in"] = str(target.get("in"))
                if str(target.get("description") or "").strip():
                    item["needsDescription"] = False

        compact.append({
            "id": op_id,
            "method": operation.get("method"),
            "url": operation.get("url"),
            "name": operation.get("name"),
            "summary": operation.get("summary") or "",
            "description": operation.get("description") or "",
            "responseStatus": response.get("status"),
            "targets": [item for item in target_map.values() if item.get("needsDescription")],
        })
    return compact, allowed

def _docs_ai_json(text):
    """Best-effort parser for structured documentation output.

    Providers frequently wrap JSON in Markdown fences, prepend one sentence, use
    trailing commas, or emit a Python-style dict.  Generate Docs should not fail
    merely because the otherwise valid object was decorated by the model.
    """
    raw = str(text or "").strip().lstrip("\ufeff")
    if not raw:
        return None

    candidates = []
    for match in re.finditer(r"```(?:json|javascript|js)?\s*([\s\S]*?)```", raw, re.I):
        candidate = match.group(1).strip()
        if candidate:
            candidates.append(candidate)

    def balanced_object(value):
        opening = value.find("{")
        if opening < 0:
            return None
        depth, quoted, escaped = 0, False, False
        for idx in range(opening, len(value)):
            ch = value[idx]
            if quoted:
                if escaped:
                    escaped = False
                elif ch == "\\":
                    escaped = True
                elif ch == '"':
                    quoted = False
                continue
            if ch == '"':
                quoted = True
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    return value[opening:idx + 1]
        return None

    obj = balanced_object(raw)
    if obj:
        candidates.append(obj)
    candidates.append(raw)

    seen = set()
    for value in candidates:
        value = str(value or "").strip()
        if not value or value in seen:
            continue
        seen.add(value)
        attempts = [value]
        # A very common model mistake: trailing comma before an object/array end.
        repaired = re.sub(r",\s*([}\]])", r"\1", value)
        if repaired != value:
            attempts.append(repaired)
        for candidate in attempts:
            try:
                parsed = json.loads(candidate, strict=False)
                if isinstance(parsed, dict):
                    return parsed
            except (TypeError, ValueError):
                pass
            # Some local/free models emit single-quoted Python dictionaries.
            try:
                parsed = ast.literal_eval(candidate)
                if isinstance(parsed, dict):
                    return parsed
            except (SyntaxError, ValueError, TypeError):
                pass
    return None


def _docs_ai_provider_is_interactive_only(message):
    low = str(message or "").lower()
    return ("interactive-only" in low or "interactive only" in low or
            ("browser mode" in low and "/api/ai/chat" in low))


def _docs_ai_fallback_settings(selected):
    """Find a configured API-capable provider when the selected provider is chat-only."""
    base = ai_settings_for()
    current = str(selected.get("provider") or "")
    candidates = []
    default_provider = str(base.get("provider") or "")
    if default_provider and default_provider != current:
        candidates.append(default_provider)
    for provider in base.get("keyProviders") or []:
        provider = str(provider or "")
        if provider and provider != current and provider not in candidates:
            candidates.append(provider)
    for provider in candidates:
        candidate = ai_settings_for_feature("docs", provider, None)
        preset = ai_provider_preset(provider)
        key = (candidate.get("apiKeys") or {}).get(provider) or preset.get("apiKey") or ""
        if provider == "ollama" or key:
            candidate["provider"] = provider
            candidate["model"] = (candidate.get("model") or preset.get("defaultModel") or "")
            return candidate
    return None


def _docs_ai_call(settings, prompt):
    return ai_execute_request(settings, [
        {"role": "system", "content": (
            "You are an API documentation engineer. Return exactly one valid JSON object. "
            "Do not use Markdown fences, comments, or explanatory text outside the JSON.")},
        {"role": "user", "content": prompt},
    ])


def _docs_ai_merge_operation_doc(target, incoming):
    """Merge one partial AI operation response without losing earlier chunks."""
    if not isinstance(incoming, dict):
        return target
    if not isinstance(target, dict):
        target = {}
    for key in ("summary", "description"):
        value = str(incoming.get(key) or "").strip()
        if value and not str(target.get(key) or "").strip():
            target[key] = value
    for bucket in ("params", "headers", "bodyForm", "bodyFields", "responseFields"):
        src = incoming.get(bucket) if isinstance(incoming.get(bucket), dict) else {}
        dst = target.get(bucket) if isinstance(target.get(bucket), dict) else {}
        for key, value in src.items():
            value = str(value or "").strip()
            if value and not str(dst.get(str(key)) or "").strip():
                dst[str(key)] = value
        target[bucket] = dst
    # Some providers return a flat target array despite the requested schema.
    for item in incoming.get("targets") or []:
        if not isinstance(item, dict):
            continue
        bucket = str(item.get("bucket") or "")
        key = str(item.get("key") or "")
        value = str(item.get("description") or item.get("value") or "").strip()
        if bucket in ("params", "headers", "bodyForm", "bodyFields", "responseFields") and key and value:
            target.setdefault(bucket, {})
            target[bucket].setdefault(key, value)
    return target


def _docs_ai_normalize_operation_doc(op_doc, op_contract):
    """Map harmless provider key variations back to exact rendered field paths."""
    if not isinstance(op_doc, dict):
        return {}
    targets = op_contract.get("targets") or []
    by_bucket = {}
    for target in targets:
        bucket = str(target.get("bucket") or "")
        key = str(target.get("key") or "")
        if bucket and key:
            by_bucket.setdefault(bucket, []).append(key)

    out = dict(op_doc)
    for bucket, exact_keys in by_bucket.items():
        incoming = op_doc.get(bucket) if isinstance(op_doc.get(bucket), dict) else {}
        normalized = {}
        lower = {k.lower(): k for k in exact_keys}
        leaf = {}
        for k in exact_keys:
            leaf_name = k.replace("[]", "").split(".")[-1].lower()
            leaf.setdefault(leaf_name, []).append(k)
        for raw_key, value in incoming.items():
            raw_key = str(raw_key)
            chosen = raw_key if raw_key in exact_keys else lower.get(raw_key.lower())
            if not chosen:
                probe = raw_key.replace("[]", "").split(".")[-1].lower()
                matches = leaf.get(probe) or []
                if len(matches) == 1:
                    chosen = matches[0]
            if chosen and str(value or "").strip():
                normalized[chosen] = value
        out[bucket] = normalized
    return out


def _docs_ai_work_batches(operations, target_limit=22, operation_limit=4):
    """Split by FIELD count, not endpoint count, so large DTOs cannot starve output."""
    fragments = []
    for operation in operations:
        targets = list(operation.get("targets") or [])
        if not targets:
            # Still allow one small call for endpoint summary/description.
            fragments.append(dict(operation, targets=[]))
            continue
        for index in range(0, len(targets), target_limit):
            frag = dict(operation)
            frag["targets"] = targets[index:index + target_limit]
            frag["targetChunk"] = (index // target_limit) + 1
            frag["targetChunks"] = (len(targets) + target_limit - 1) // target_limit
            fragments.append(frag)

    batches, current, count = [], [], 0
    for fragment in fragments:
        size = max(1, len(fragment.get("targets") or []))
        if current and (len(current) >= operation_limit or count + size > target_limit):
            batches.append(current)
            current, count = [], 0
        current.append(fragment)
        count += size
    if current:
        batches.append(current)
    return batches


def _docs_ai_humanize_field_name(name):
    """Convert camelCase/snake_case API field names into readable words."""
    value = str(name or "").replace("[]", "").replace("_", " ").replace("-", " ")
    value = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", value)
    value = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1 \2", value)
    value = re.sub(r"\s+", " ", value).strip()
    return value.lower()


def _docs_ai_semantic_fallback(target, operation=None):
    """Produce a useful description when an AI provider omits a target.

    The fallback is deliberately conservative: it derives wording only from the
    field path/name, type, request/response location and endpoint context.  It
    never invents enum values, validation limits or business rules.
    """
    operation = operation or {}
    key = str(target.get("key") or "")
    leaf = str(target.get("name") or key.replace("[]", "").split(".")[-1] or "field")
    low = leaf.lower()
    words = _docs_ai_humanize_field_name(leaf) or "field"
    type_name = str(target.get("type") or "").lower()
    bucket = str(target.get("bucket") or "")
    location = str(target.get("in") or "")

    # High-confidence names seen frequently in backend/financial API contracts.
    exact = {
        "appcode": "Application code identifying the application associated with this request.",
        "applicationcode": "Application code identifying the application associated with this request.",
        "applicationtype": "Type or category of the application being processed.",
        "apptype": "Type or category of the application being processed.",
        "partnercode": "Code identifying the partner or integration source associated with the request.",
        "partnerid": "Identifier of the partner associated with the request.",
        "idcardnumber": "Identity document number associated with the customer or applicant.",
        "idcardtype": "Type of identity document provided for the customer or applicant.",
        "idcardissuedate": "Date on which the identity document was issued.",
        "idcardexpirydate": "Expiration date of the identity document.",
        "idcardissueplace": "Place or authority where the identity document was issued.",
        "dateofbirth": "Date of birth of the customer or applicant.",
        "dob": "Date of birth of the customer or applicant.",
        "customername": "Full name of the customer associated with the request.",
        "fullname": "Full name of the customer or applicant.",
        "customercode": "Code identifying the customer in the source or processing system.",
        "mobilephone": "Primary mobile phone number of the customer or applicant.",
        "mobilephoneother": "Alternative mobile phone number of the customer or applicant.",
        "email": "Email address of the customer or applicant.",
        "gender": "Gender value recorded for the customer or applicant.",
        "maritalstatus": "Marital status of the customer or applicant.",
        "numberofdependants": "Number of dependants associated with the customer or applicant.",
        "education": "Education information recorded for the customer or applicant.",
        "accommodationtype": "Type of accommodation or residence of the customer or applicant.",
        "businessline": "Business line associated with this application or processing flow.",
        "businessprocess": "Business process associated with this application or processing flow.",
        "processuid": "Unique identifier of the process instance associated with the request.",
        "taskuid": "Unique identifier of the task associated with the request.",
        "sequenceno": "Sequence number used to identify or order this request within its processing flow.",
        "stepcode": "Code identifying the current or referenced processing step.",
        "contracttype": "Type or category of contract associated with the applicant or application.",
        "datasource": "Source from which the data in this request originated.",
        "salarypaymenttype": "Type or method used to receive salary payments.",
        "salarypaymenttypelbl": "Human-readable label for the salary payment type.",
        "loanconsumer": "Consumer loan amount associated with the application.",
        "loanterm": "Loan term associated with the application.",
        "interest": "Interest value associated with the loan or financial calculation.",
        "fee": "Fee amount or value associated with the operation.",
        "errorcode": "Error code returned when the operation cannot be completed successfully.",
        "errordesc": "Human-readable description of the returned error.",
        "message": "Human-readable message returned by the operation.",
        "code": "Code returned by the operation to indicate its result or status.",
        "content-type": "Media type of the request payload.",
    }
    if low in exact:
        return exact[low]

    # Address components.
    if "temporaryaddress" in low:
        suffix = low.replace("temporaryaddress", "")
        labels = {"province": "province", "district": "district", "ward": "ward",
                  "street": "street", "": "full temporary address"}
        label = labels.get(suffix, words)
        return "Temporary address %s of the customer or applicant." % label
    if "permanentaddress" in low:
        suffix = low.replace("permanentaddress", "")
        labels = {"province": "province", "district": "district", "ward": "ward",
                  "street": "street", "status": "status", "": "full permanent address"}
        label = labels.get(suffix, words)
        return "Permanent address %s of the customer or applicant." % label

    # Common label/document/date/status suffixes.
    if low.endswith("lbl") and len(low) > 3:
        base = _docs_ai_humanize_field_name(leaf[:-3])
        return "Human-readable label for the %s value." % (base or "corresponding")
    if "document" in low:
        if low.endswith("document"):
            return "Document reference or document information associated with %s." % words.replace(" document", "")
        return "Document-related value for %s." % words
    if low.endswith("startdate"):
        return "Start date associated with %s." % _docs_ai_humanize_field_name(leaf[:-9])
    if low.endswith("enddate"):
        return "End date associated with %s." % _docs_ai_humanize_field_name(leaf[:-7])
    if low.endswith("date"):
        return "Date associated with %s." % _docs_ai_humanize_field_name(leaf[:-4])
    if low.endswith("status"):
        return "Current status of %s." % _docs_ai_humanize_field_name(leaf[:-6])
    if low.endswith("type"):
        return "Type or category of %s." % _docs_ai_humanize_field_name(leaf[:-4])
    if low.endswith("code"):
        return "Code identifying or representing %s." % _docs_ai_humanize_field_name(leaf[:-4])
    if low.endswith("uid") or low.endswith("uuid"):
        suffix = 3 if low.endswith("uid") else 4
        return "Unique identifier of %s." % _docs_ai_humanize_field_name(leaf[:-suffix])
    if low.endswith("id"):
        return "Identifier of %s." % _docs_ai_humanize_field_name(leaf[:-2])
    if low.endswith("number") or low.endswith("no"):
        cut = 6 if low.endswith("number") else 2
        return "Reference number associated with %s." % _docs_ai_humanize_field_name(leaf[:-cut])
    if "phone" in low:
        return "Phone number associated with %s." % words.replace(" phone", "")
    if low.endswith("name"):
        return "Name of %s." % _docs_ai_humanize_field_name(leaf[:-4])
    if "income" in low:
        if re.match(r"month\d+income$", low):
            number = re.findall(r"\d+", low)[0]
            return "Income amount recorded for month %s." % number
        if low == "avgincome":
            return "Average income amount calculated from the available income records."
        return "Income amount or income-related value for %s." % words.replace(" income", "")
    if "insurance" in low:
        if low.endswith("fee"):
            return "Insurance fee amount associated with %s." % words.replace(" fee", "")
        if low.endswith("rate"):
            return "Insurance rate associated with %s." % words.replace(" rate", "")
        return "Insurance-related value for %s." % words.replace(" insurance", "")
    if low.endswith("amount"):
        return "Amount associated with %s." % _docs_ai_humanize_field_name(leaf[:-6])
    if low.endswith("fee"):
        return "Fee amount associated with %s." % _docs_ai_humanize_field_name(leaf[:-3])
    if low.endswith("rate"):
        return "Rate associated with %s." % _docs_ai_humanize_field_name(leaf[:-4])
    if low.endswith("term"):
        return "Term or duration associated with %s." % _docs_ai_humanize_field_name(leaf[:-4])
    if low.startswith("has") and len(leaf) > 3:
        return "Indicates whether %s is present or applicable." % _docs_ai_humanize_field_name(leaf[3:])
    if low.startswith("is") and len(leaf) > 2:
        return "Indicates whether %s." % _docs_ai_humanize_field_name(leaf[2:])
    if "comment" in low:
        return "Comment or note associated with %s." % words.replace(" comment", "")

    # Type-aware generic fallbacks still provide useful documentation rather
    # than leaving an em dash, while remaining conservative.
    parent = key.replace("[]", "").rsplit(".", 1)[0] if "." in key.replace("[]", "") else ""
    context = (" within %s" % _docs_ai_humanize_field_name(parent.split(".")[-1])) if parent else ""
    if type_name == "object":
        return "Object containing %s information%s." % (words, context)
    if type_name == "array":
        return "List of %s values%s." % (words, context)
    if bucket == "headers" or location == "header":
        return "HTTP header value for %s." % words
    if bucket == "params":
        return "%s parameter used by this endpoint." % words.capitalize()
    if bucket == "responseFields" or location == "response":
        return "%s value returned in the API response%s." % (words.capitalize(), context)
    if bucket in ("bodyFields", "bodyForm") or location == "body":
        return "%s value supplied in the request body%s." % (words.capitalize(), context)
    return "%s value used by this API operation%s." % (words.capitalize(), context)


def _docs_ai_complete_with_fallback(compact, result):
    """Guarantee every allow-listed missing target receives a description."""
    result.setdefault("operations", {})
    generated = 0
    fallback_items = []
    for operation in compact:
        op_id = operation["id"]
        op_doc = result["operations"].get(op_id)
        if not isinstance(op_doc, dict):
            op_doc = {}
            result["operations"][op_id] = op_doc
        for target in operation.get("targets") or []:
            bucket = str(target.get("bucket") or "")
            key = str(target.get("key") or "")
            if not bucket or not key:
                continue
            values = op_doc.get(bucket) if isinstance(op_doc.get(bucket), dict) else {}
            if str(values.get(key) or "").strip():
                continue
            values[key] = _docs_ai_semantic_fallback(target, operation)
            op_doc[bucket] = values
            generated += 1
            fallback_items.append({"operationId": op_id, "bucket": bucket, "key": key})
    return generated, fallback_items


def _docs_ai_missing_contract(compact, result):
    """Return only still-unfilled exact targets for coverage repair passes."""
    missing = []
    result_ops = result.get("operations") if isinstance(result.get("operations"), dict) else {}
    for operation in compact:
        op_doc = result_ops.get(operation["id"]) if isinstance(result_ops.get(operation["id"]), dict) else {}
        targets = []
        for target in operation.get("targets") or []:
            bucket = target.get("bucket")
            key = target.get("key")
            values = op_doc.get(bucket) if isinstance(op_doc.get(bucket), dict) else {}
            if not str(values.get(key) or "").strip():
                targets.append(target)
        if targets:
            frag = dict(operation)
            frag["targets"] = targets
            missing.append(frag)
    return missing


def generate_docs_ai_descriptions(collection, uid, settings=None, proposal=None, apply=True, dom_contract=None):
    """Fill every missing documentation description that the provider can cover.

    Coverage is verified after generation.  Large request/response schemas are
    split by field count and any omissions are retried in progressively smaller
    repair batches.  This prevents a single DTO with dozens of fields from
    leaving most of #docsOut as em-dashes even when the provider is healthy.
    """
    spec = build_docs_spec(collection, uid)
    compact, allowed = _docs_ai_contract(spec, dom_contract)
    if not compact:
        return {"generated": 0, "providerUsed": False, "message": "The collection has no endpoints to describe."}

    selected_settings = settings or ai_settings_for_feature("docs")
    result = proposal if isinstance(proposal, dict) else None
    warnings = []
    fallback_from = ""
    fallback_generated = 0
    fallback_items = []
    expected_target_count = sum(len(op.get("targets") or []) for op in compact)

    if result is None:
        result = {"collectionDescription": "", "operations": {}}
        active_settings = selected_settings

        def run_batches(ops, target_limit, pass_name, include_collection=False):
            nonlocal active_settings, fallback_from
            batches = _docs_ai_work_batches(ops, target_limit=target_limit, operation_limit=4)
            for batch_no, batch in enumerate(batches, 1):
                target_count = sum(len(op.get("targets") or []) for op in batch)
                shape = {
                    "operations": {"<exact operation id>": {"summary": "...", "description": "..."}},
                    "items": [{"operationId": "<exact operation id>", "bucket": "<exact bucket>",
                               "key": "<exact key>", "description": "..."}]
                }
                if include_collection and batch_no == 1:
                    shape["collectionDescription"] = "..."
                prompt = (
                    "Fill EVERY target in operation.targets. This is a coverage-critical API documentation task. "
                    "Return EXACTLY one items[] entry for each target; items length MUST equal %d. "
                    "Copy operationId, bucket and key EXACTLY from the contract and only write the description text. "
                    "Do not skip obvious, generic, nested, nullable, object, array, request, or response fields. "
                    "Use field name, dotted path, parent object, endpoint name, method, URL, location and type as context. "
                    "Describe semantic purpose when reasonably inferable, but do not invent validation limits, enum values, "
                    "security policy, or business rules that are not present. Parent object fields should describe the object/group. "
                    "Nullable fields still need a description. Also provide endpoint summary/description when useful. "
                    "JSON only, matching this shape: " % target_count
                    + json.dumps(shape, ensure_ascii=False) + ".\nCONTRACT:\n"
                    + json.dumps({"collection": spec.get("title"), "operations": batch}, ensure_ascii=False)
                )
                text, error = _docs_ai_call(active_settings, prompt)
                if error and _docs_ai_provider_is_interactive_only(error):
                    fallback = _docs_ai_fallback_settings(active_settings)
                    if fallback:
                        fallback_from = str(active_settings.get("provider") or "")
                        active_settings = fallback
                        text, error = _docs_ai_call(active_settings, prompt)
                if error:
                    warnings.append("%s batch %d: %s" % (pass_name, batch_no, error))
                    continue
                parsed = _docs_ai_json(text)
                if not parsed:
                    repair_prompt = (
                        "Return ONLY one valid JSON object. Preserve every field description from this answer and map it to the "
                        "exact operation id / bucket / key from the contract. Do not omit targets. Shape: "
                        + json.dumps(shape, ensure_ascii=False) + "\nCONTRACT:\n"
                        + json.dumps({"operations": batch}, ensure_ascii=False)
                        + "\nANSWER:\n" + str(text or "")[:14000]
                    )
                    repaired_text, repair_error = _docs_ai_call(active_settings, repair_prompt)
                    parsed = None if repair_error else _docs_ai_json(repaired_text)
                if not parsed:
                    warnings.append("%s batch %d returned non-JSON documentation output." % (pass_name, batch_no))
                    continue
                if include_collection and str(parsed.get("collectionDescription") or "").strip() and not result.get("collectionDescription"):
                    result["collectionDescription"] = str(parsed.get("collectionDescription") or "").strip()
                incoming_ops = parsed.get("operations") if isinstance(parsed.get("operations"), dict) else {}
                contract_by_id = {str(op.get("id")): op for op in batch}
                # The flat items[] format is substantially more reliable for large
                # schemas because the model can count one output row per target.
                bucket_aliases = {
                    "param": "params", "parameter": "params", "parameters": "params", "query": "params",
                    "header": "headers", "headers": "headers",
                    "bodyform": "bodyForm", "body_form": "bodyForm", "form": "bodyForm",
                    "bodyfields": "bodyFields", "body_fields": "bodyFields", "request": "bodyFields",
                    "responsefields": "responseFields", "response_fields": "responseFields", "response": "responseFields",
                }
                for item in parsed.get("items") or []:
                    if not isinstance(item, dict):
                        continue
                    item_op = str(item.get("operationId") or item.get("operation_id") or "")
                    if not item_op and len(contract_by_id) == 1:
                        item_op = next(iter(contract_by_id))
                    raw_bucket = str(item.get("bucket") or "")
                    bucket = bucket_aliases.get(raw_bucket.replace("-", "_").replace(" ", "").lower(), raw_bucket)
                    key = str(item.get("key") or item.get("path") or item.get("name") or "")
                    value = str(item.get("description") or item.get("value") or "").strip()
                    if item_op not in allowed or bucket not in allowed[item_op] or not value:
                        continue
                    exact_keys = allowed[item_op][bucket]
                    if key not in exact_keys:
                        lower = {candidate.lower(): candidate for candidate in exact_keys}
                        chosen = lower.get(key.lower())
                        if not chosen:
                            leaf = key.replace("[]", "").split(".")[-1].lower()
                            matches = [candidate for candidate in exact_keys
                                       if candidate.replace("[]", "").split(".")[-1].lower() == leaf]
                            if len(matches) == 1:
                                chosen = matches[0]
                        key = chosen or key
                    if key not in exact_keys:
                        continue
                    holder = incoming_ops.get(item_op) if isinstance(incoming_ops.get(item_op), dict) else {}
                    bucket_map = holder.get(bucket) if isinstance(holder.get(bucket), dict) else {}
                    bucket_map[key] = value
                    holder[bucket] = bucket_map
                    incoming_ops[item_op] = holder
                for op_id, op_doc in incoming_ops.items():
                    op_id = str(op_id)
                    if op_id not in allowed or not isinstance(op_doc, dict):
                        continue
                    contract_op = contract_by_id.get(op_id) or next((x for x in compact if x["id"] == op_id), {"targets": []})
                    normalized = _docs_ai_normalize_operation_doc(op_doc, contract_op)
                    current = result["operations"].get(op_id) if isinstance(result["operations"].get(op_id), dict) else {}
                    result["operations"][op_id] = _docs_ai_merge_operation_doc(current, normalized)

        # First pass: enough context per call but bounded by field count.
        run_batches(compact, 22, "Initial", include_collection=True)
        # Coverage repair passes progressively shrink the payload. This is what
        # makes large DTOs reliable on providers that tend to omit later fields.
        for repair_round, limit in enumerate((12, 6, 3), 1):
            missing = _docs_ai_missing_contract(compact, result)
            if not missing:
                break
            run_batches(missing, limit, "Coverage repair %d" % repair_round, include_collection=False)

        # A provider may still omit arbitrary fields even after progressively
        # smaller retries.  Do not expose those omissions as em-dashes in Docs:
        # finish the exact allow-listed contract with conservative semantic
        # descriptions derived from field/path/type/location.
        fallback_generated, fallback_items = _docs_ai_complete_with_fallback(compact, result)

        selected_settings = active_settings
        if not result.get("operations") and not str(result.get("collectionDescription") or "").strip():
            if warnings:
                msg = warnings[0]
                if _docs_ai_provider_is_interactive_only(msg):
                    msg = ("The selected AI provider is interactive chat-only. Choose an API-key provider "
                           "for Generate Docs in AI Settings → Feature routing → Docs.")
                return {"generated": 0, "providerUsed": False, "message": msg,
                        "provider": selected_settings.get("provider") or "",
                        "model": selected_settings.get("model") or ""}
            return {"generated": 0, "providerUsed": True,
                    "message": "The AI response did not contain usable documentation JSON.",
                    "provider": selected_settings.get("provider") or "",
                    "model": selected_settings.get("model") or ""}

    generated, preview_changes = 0, []
    collection_overlay = docs_overlay(uid, "col:" + collection["id"])
    before = {"collection": dict(collection_overlay), "requests": {}}
    if not str(collection_overlay.get("description") or "").strip() and str(result.get("collectionDescription") or "").strip():
        candidate = str(result["collectionDescription"]).strip()[:2000]
        collection_overlay["description"] = candidate
        preview_changes.append({"operationId": None, "field": "collectionDescription", "value": candidate})
        if apply:
            docs_overlay_save(uid, "col:" + collection["id"], collection_overlay)
        generated += 1

    proposals = result.get("operations") if isinstance(result.get("operations"), dict) else {}
    filled_target_count = 0
    for operation in spec.get("operations", []):
        op_proposal = proposals.get(operation["id"])
        if not isinstance(op_proposal, dict):
            continue
        overlay = docs_overlay(uid, "req:" + operation["id"])
        before["requests"][operation["id"]] = dict(overlay)
        for key in ("summary", "description"):
            candidate = str(op_proposal.get(key) or "").strip()
            existing = overlay.get(key)
            if key == "description" and not existing:
                existing = operation.get("description")
            if candidate and not str(existing or "").strip():
                overlay[key] = candidate[:2000]
                preview_changes.append({"operationId": operation["id"], "operation": operation.get("name"),
                                        "field": key, "value": overlay[key]})
                generated += 1

        existing_docs = {"params": {}, "headers": {}, "bodyForm": {}, "bodyFields": {}, "responseFields": {}}
        for param in operation.get("params", []) or []:
            name = str(param.get("name") or "")
            desc = str(param.get("description") or "").strip()
            if name and desc:
                existing_docs["headers" if param.get("in") == "header" else "params"][name] = desc
        body = operation.get("body") or {}
        for field in body.get("fields", []) or []:
            if field.get("name") and str(field.get("description") or "").strip():
                existing_docs["bodyForm"][str(field["name"])] = str(field["description"]).strip()
        if isinstance(body.get("fieldDescs"), dict):
            existing_docs["bodyFields"].update({str(k): str(v) for k, v in body["fieldDescs"].items() if str(v or "").strip()})
        response = operation.get("response") or {}
        if isinstance(response.get("fieldDescs"), dict):
            existing_docs["responseFields"].update({str(k): str(v) for k, v in response["fieldDescs"].items() if str(v or "").strip()})

        for bucket in ("params", "headers", "bodyForm", "bodyFields", "responseFields"):
            incoming = op_proposal.get(bucket) if isinstance(op_proposal.get(bucket), dict) else {}
            current = overlay.get(bucket) if isinstance(overlay.get(bucket), dict) else {}
            for key, value in incoming.items():
                candidate = str(value or "").strip()
                if key in allowed[operation["id"]][bucket] and candidate:
                    # Count provider coverage even if a manual description already
                    # exists; apply still preserves that manual text below.
                    filled_target_count += 1
                    if not str(current.get(key) or existing_docs[bucket].get(key) or "").strip():
                        current[key] = candidate[:1000]
                        preview_changes.append({"operationId": operation["id"], "operation": operation.get("name"),
                                                "field": "%s.%s" % (bucket, key), "value": current[key]})
                        generated += 1
            overlay[bucket] = current
        if apply:
            docs_overlay_save(uid, "req:" + operation["id"], overlay)

    provider_name = selected_settings.get("provider") or ""
    model_name = selected_settings.get("model") or ai_provider_preset(provider_name).get("defaultModel") or ""
    coverage_missing = max(0, expected_target_count - filled_target_count) if proposal is None else 0
    coverage_pct = (100.0 if expected_target_count == 0 else round(min(100.0, filled_target_count * 100.0 / expected_target_count), 1)) if proposal is None else None
    message = "AI documentation proposal is ready." if not apply else "AI descriptions applied."
    if proposal is None and expected_target_count:
        message += " Field coverage: %s%% (%d/%d)." % (coverage_pct, filled_target_count, expected_target_count)
        if fallback_generated:
            message += " %d field(s) omitted by the provider were completed with semantic fallback descriptions." % fallback_generated
        if coverage_missing:
            message += " %d field(s) remain unresolved." % coverage_missing
    if warnings:
        message += " %d provider batch warning(s); usable results were kept." % len(warnings)
    if fallback_from:
        message += " Docs automatically switched from %s to %s because the first provider is interactive-only." % (fallback_from, provider_name)

    common = {"generated": generated, "providerUsed": True, "message": message,
              "provider": provider_name, "model": model_name, "warnings": warnings,
              "coverage": {"expected": expected_target_count, "filled": filled_target_count,
                           "missing": coverage_missing, "percent": coverage_pct,
                           "semanticFallback": fallback_generated}}
    if not apply:
        common.update({"proposal": result, "changes": preview_changes})
        return common
    activity_id = log_ai_activity(
        "docs.generate", "collection", reason="Applied reviewed AI documentation descriptions",
        changes={"kind": "docs-overlay", "collectionId": collection["id"], "before": before,
                 "applied": preview_changes, "provider": provider_name, "model": model_name},
        undoable=bool(generated), user_id=uid)
    common["activityId"] = activity_id
    return common

def build_request_spec(rid, uid):
    rows = store.all("SELECT r.id, r.name, r.spec, r.folder_id, c.name AS col_name"
                     " FROM requests r JOIN collections c ON c.id = r.collection_id"
                     " WHERE r.id = ? AND c.user_id = ?", (rid, uid))
    if not rows:
        return None
    row = rows[0]
    try:
        req = json.loads(row["spec"] or "{}")
    except (TypeError, ValueError):
        req = {}
    if not isinstance(req, dict):
        req = {}
    meta = {m["request_id"]: m for m in store.all(
        "SELECT request_id, description, tags FROM request_metadata WHERE request_id = ?", (rid,))}
    example = store.all("SELECT request_id, status, res_body, kind, res_headers FROM responses"
                        " WHERE request_id = ? ORDER BY kind DESC LIMIT 1", (rid,))
    op = build_docs_operation(rid, row["name"], req, [], meta,
                              example[0] if example else None,
                              docs_overlay(uid, "req:" + rid))
    return {"id": row["col_name"], "title": row["name"], "description": "",
            "version": "1.0.0", "tagDescs": {}, "operations": [op]}


def workspace_search(query, user_id=None):
    """One search across names, URLs, methods and tags."""
    uid = user_id if user_id is not None else current_user_id()
    q = "%%%s%%" % (query or "").lower()
    rows = store.all(
        "SELECT r.id, r.name, r.method, r.url, r.collection_id, r.folder_id,"
        " c.name AS collection, m.tags"
        " FROM requests r"
        " LEFT JOIN collections c ON c.id = r.collection_id"
        " LEFT JOIN request_metadata m ON m.request_id = r.id"
        " WHERE r.user_id = ? AND (lower(r.name) LIKE ? OR lower(r.url) LIKE ?"
        "    OR lower(r.method) LIKE ? OR lower(COALESCE(m.tags, '')) LIKE ?)"
        " ORDER BY r.name LIMIT 200", (uid, q, q, q, q))
    folders = store.all("SELECT id, name, collection_id FROM folders"
                        " WHERE user_id = ? AND lower(name) LIKE ? LIMIT 50", (uid, q))
    return {"requests": rows, "folders": folders}


# --------------------------------------------------------------------------- #
#  Global Search: one normalized result shape across every resource type the  #
#  workspace holds — a Request can turn up next to a Workflow next to a       #
#  Knowledge note for the same query, rather than each screen running its own #
#  separate, differently-shaped lookup (workspace_search above stays exactly  #
#  as it was — it backs the existing Workspace Tools search box, a different  #
#  and narrower feature this one does not replace). Deliberately plain SQL    #
#  LIKE queries per table, no Elasticsearch/OpenSearch: fine at the scale a   #
#  single person's own workspace reaches, and nothing here rules out         #
#  swapping the query layer for something heavier later without touching the  #
#  contract below.
# --------------------------------------------------------------------------- #
def _gs_score(q, text):
    """Lower is better: exact match first, then prefix, then substring
    position — None means "does not actually match" and is dropped entirely
    rather than kept at the bottom of the list."""
    text = (text or "").lower()
    if not q:
        return 10
    if text == q:
        return 0
    if text.startswith(q):
        return 1
    idx = text.find(q)
    return 2 + idx if idx >= 0 else None


def global_search(raw_query, limit=80):
    """Parses type:/status:/method: filters out of the raw query text (e.g.
    "customer type:request method:post"), searches every resource type not
    excluded by a type: filter, each capped at per_type_cap so one noisy type
    can never crowd out every other result, then merges everything and
    re-sorts by score before the overall limit is applied. Every result,
    regardless of type, shares the same {id, type, title, subtitle, parent,
    score, meta} shape, so the frontend has exactly one rendering path and
    one navigation contract per type rather than a separate one per resource.
    """
    uid = current_user_id()
    wanted_types = None
    status_filter = None
    method_filter = None
    text_parts = []
    for tok in (raw_query or "").split():
        low = tok.lower()
        if low.startswith("type:"):
            wanted_types = (wanted_types or set()) | {low[5:].strip()}
        elif low.startswith("status:"):
            status_filter = low[7:].strip()
        elif low.startswith("method:"):
            method_filter = low[7:].strip()
        else:
            text_parts.append(tok)
    text = " ".join(text_parts).strip()
    q = text.lower()
    like = "%%%s%%" % q
    per_type_cap = 20
    results = []

    def wants(t):
        return wanted_types is None or t in wanted_types

    # method: narrows every type that actually has a method column (request,
    # mock, history); it is simply ignored by types that don't.
    method_sql, method_args = ("", [])
    if method_filter:
        method_sql = " AND lower(method) = ?"
        method_args = [method_filter]

    if q and wants("request"):
        rows = store.all(
            "SELECT r.id, r.name, r.method, r.url, c.name AS col_name FROM requests r"
            " LEFT JOIN collections c ON c.id = r.collection_id"
            " WHERE r.user_id = ? AND (lower(r.name) LIKE ? OR lower(r.url) LIKE ?)" +
            (" AND lower(r.method) = ?" if method_filter else "") +
            " ORDER BY r.name LIMIT ?",
            tuple([uid, like, like] + ([method_filter] if method_filter else []) + [per_type_cap]))
        for r in rows:
            score = _gs_score(q, r.get("name"))
            if score is None:
                score = _gs_score(q, r.get("url"))
            results.append({"id": r["id"], "type": "request", "title": r.get("name") or "Untitled request",
                            "subtitle": "%s %s" % (r.get("method") or "", r.get("url") or ""),
                            "parent": r.get("col_name"), "score": 40 if score is None else score,
                            "meta": {"requestId": r["id"]}})

    if q and wants("collection"):
        rows = store.all("SELECT id, name FROM collections WHERE user_id = ? AND lower(name) LIKE ?"
                         " LIMIT ?", (uid, like, per_type_cap))
        for r in rows:
            results.append({"id": r["id"], "type": "collection", "title": r.get("name") or "Untitled collection",
                            "subtitle": "Collection", "parent": None,
                            "score": _gs_score(q, r.get("name")) or 40,
                            "meta": {"collectionId": r["id"]}})

    if q and wants("folder"):
        rows = store.all(
            "SELECT f.id, f.name, c.name AS col_name, c.id AS col_id FROM folders f"
            " LEFT JOIN collections c ON c.id = f.collection_id"
            " WHERE f.user_id = ? AND lower(f.name) LIKE ? LIMIT ?", (uid, like, per_type_cap))
        for r in rows:
            results.append({"id": r["id"], "type": "folder", "title": r.get("name") or "Untitled folder",
                            "subtitle": "Folder", "parent": r.get("col_name"),
                            "score": _gs_score(q, r.get("name")) or 40,
                            "meta": {"folderId": r["id"], "collectionId": r.get("col_id")}})

    if q and wants("workflow"):
        rows = store.all("SELECT id, name FROM flows WHERE user_id = ? AND lower(name) LIKE ?"
                         " LIMIT ?", (uid, like, per_type_cap))
        for r in rows:
            results.append({"id": r["id"], "type": "workflow", "title": r.get("name") or "Untitled workflow",
                            "subtitle": "Workflow", "parent": None,
                            "score": _gs_score(q, r.get("name")) or 40,
                            "meta": {"flowId": r["id"], "flowName": r.get("name")}})

    if q and wants("variable"):
        rows = store.all(
            "SELECT v.id, v.name, v.scope, v.scope_id, v.secret, c.name AS col_name FROM variables v"
            " LEFT JOIN collections c ON c.id = v.scope_id"
            " WHERE v.user_id = ? AND lower(v.name) LIKE ? LIMIT ?", (uid, like, per_type_cap))
        for r in rows:
            results.append({"id": r["id"], "type": "variable", "title": r.get("name") or "Untitled variable",
                            "subtitle": "Secret" if r.get("secret") else (r.get("scope") or ""),
                            "parent": r.get("col_name") if r.get("scope") == "collection" else "Global",
                            "score": _gs_score(q, r.get("name")) or 40,
                            "meta": {"scope": r.get("scope"), "scopeId": r.get("scope_id")}})

    if q and wants("knowledge"):
        # Only title plus a short snippet of the body is ever returned — never
        # the whole document — the spec's own "avoid returning the whole
        # document unless needed" for Knowledge content.
        rows = store.all("SELECT id, title, body, type FROM knowledge_notes"
                         " WHERE user_id = ? AND (lower(title) LIKE ? OR lower(body) LIKE ?)"
                         " LIMIT ?", (uid, like, like, per_type_cap))
        for r in rows:
            snippet = (r.get("body") or "").strip().replace("\n", " ")
            if len(snippet) > 140:
                snippet = snippet[:140] + "…"
            score = _gs_score(q, r.get("title"))
            results.append({"id": r["id"], "type": "knowledge", "title": r.get("title") or "Untitled note",
                            "subtitle": snippet, "parent": r.get("type"),
                            "score": 45 if score is None else score,
                            "meta": {"noteId": r["id"]}})

    if q and wants("monitor"):
        rows = store.all("SELECT id, name, enabled, last_status FROM monitors"
                         " WHERE user_id = ? AND lower(name) LIKE ? LIMIT ?", (uid, like, per_type_cap))
        for r in rows:
            sub = "Enabled" if r.get("enabled") else "Disabled"
            if r.get("last_status"):
                sub += " · " + str(r.get("last_status"))
            results.append({"id": r["id"], "type": "monitor", "title": r.get("name") or "Untitled monitor",
                            "subtitle": sub, "parent": None,
                            "score": _gs_score(q, r.get("name")) or 40,
                            "meta": {"monitorId": r["id"]}})

    if q and wants("mock"):
        rows = store.all(
            "SELECT id, name, method, path FROM mocks WHERE user_id = ?"
            " AND (lower(COALESCE(name,'')) LIKE ? OR lower(path) LIKE ?)" +
            (" AND lower(method) = ?" if method_filter else "") + " LIMIT ?",
            tuple([uid, like, like] + ([method_filter] if method_filter else []) + [per_type_cap]))
        for r in rows:
            title = r.get("name") or r.get("path") or "Untitled mock"
            results.append({"id": r["id"], "type": "mock", "title": title,
                            "subtitle": "%s /mock/%s" % (r.get("method") or "", r.get("path") or ""),
                            "parent": None, "score": _gs_score(q, title) or 40,
                            "meta": {"mockId": r["id"]}})

    if q and wants("doc"):
        rows = store.all(
            "SELECT d.id, c.id AS col_id, c.name AS col_name FROM docs d"
            " JOIN collections c ON c.id = d.collection_id"
            " WHERE c.user_id = ? AND lower(c.name) LIKE ? LIMIT ?", (uid, like, per_type_cap))
        for r in rows:
            results.append({"id": r["id"], "type": "doc", "title": "Documentation: " + (r.get("col_name") or ""),
                            "subtitle": "Generated documentation", "parent": r.get("col_name"),
                            "score": _gs_score(q, r.get("col_name")) or 40,
                            "meta": {"collectionId": r.get("col_id")}})

    if q and wants("history"):
        rows = store.all(
            "SELECT id, method, url, status, created_at FROM history WHERE user_id = ?"
            " AND lower(url) LIKE ?" +
            (" AND lower(method) = ?" if method_filter else "") +
            (" AND status >= 400" if status_filter == "failed" else "") +
            " ORDER BY created_at DESC LIMIT ?",
            tuple([uid, like] + ([method_filter] if method_filter else []) + [per_type_cap]))
        for r in rows:
            results.append({"id": r["id"], "type": "history",
                            "title": "%s %s" % (r.get("method") or "", r.get("url") or ""),
                            "subtitle": "Status %s · %s" % (r.get("status"), r.get("created_at")),
                            "parent": None, "score": _gs_score(q, r.get("url")) or 45,
                            "meta": {"historyId": r["id"]}})

    if q and wants("response"):
        rows = store.all(
            "SELECT id, name, method, url, status, request_id FROM responses WHERE user_id = ?"
            " AND kind = 'example' AND lower(COALESCE(name,'')) LIKE ?" +
            (" AND lower(method) = ?" if method_filter else "") +
            (" AND status >= 400" if status_filter == "failed" else "") + " LIMIT ?",
            tuple([uid, like] + ([method_filter] if method_filter else []) + [per_type_cap]))
        for r in rows:
            title = r.get("name") or "Saved response"
            results.append({"id": r["id"], "type": "response", "title": title,
                            "subtitle": "%s %s · %s" % (r.get("method") or "", r.get("url") or "", r.get("status")),
                            "parent": None, "score": _gs_score(q, title) or 40,
                            "meta": {"responseId": r["id"], "requestId": r.get("request_id")}})

    results = [r for r in results if r["score"] is not None]
    results.sort(key=lambda r: r["score"])
    return {"results": results[:limit], "query": text,
            "filters": {"type": sorted(wanted_types) if wanted_types else None,
                       "status": status_filter, "method": method_filter}}



# --------------------------------------------------------------------------- #
#  Monitors: collections run on a timer                                        #
# --------------------------------------------------------------------------- #
EVENT_SEQ = [0]
EVENT_LOCK = threading.Lock()


def monitor_event(monitor, phase, message, level="info", run_id=None, call=None):
    """Append one line to the monitor activity log."""
    with EVENT_LOCK:
        if not EVENT_SEQ[0]:
            rows = store.all("SELECT COALESCE(MAX(seq), 0) AS m FROM monitor_events")
            EVENT_SEQ[0] = rows[0]["m"] if rows else 0
        EVENT_SEQ[0] += 1
        seq = EVENT_SEQ[0]
    call = call or {}
    try:
        store.run("INSERT INTO monitor_events (id, seq, monitor_id, monitor_name, run_id, level,"
                  " phase, message, method, url, status, time_ms, user_id, created_at)"
                  " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                  (uuid.uuid4().hex, seq, (monitor or {}).get("id"),
                   (monitor or {}).get("name"), run_id, level, phase, message,
                   call.get("method"), call.get("url"), call.get("status"),
                   call.get("time"), (monitor or {}).get("user_id"), now_iso()))
        if seq % 50 == 0:
            store.run("DELETE FROM monitor_events WHERE seq <= ?", (seq - 500,))
    except Exception as e:                                     # noqa: BLE001
        print("monitor event not stored:", e)


def notify(title, message, level="info", kind="system", monitor_id=None, run_id=None, user_id=None):
    """One row per thing worth telling the user about; the page polls for these.
    user_id defaults to the signed-in request; the monitor scheduler passes the
    monitor's own owner explicitly since there is no request behind it."""
    uid = user_id if user_id is not None else current_user_id()
    try:
        store.run("INSERT INTO notifications (id, kind, level, title, message, monitor_id,"
                  " run_id, user_id, seen, created_at) VALUES (?,?,?,?,?,?,?,?,0,?)",
                  (uuid.uuid4().hex, kind, level, title, message, monitor_id, run_id, uid, now_iso()))
        NOTE_WRITES[0] += 1
        if NOTE_WRITES[0] % 25 == 0:
            edge = store.all("SELECT created_at FROM notifications WHERE user_id = ?"
                             " ORDER BY created_at DESC LIMIT 1 OFFSET 200", (uid,))
            if edge:
                store.run("DELETE FROM notifications WHERE user_id = ? AND created_at < ?",
                          (uid, edge[0]["created_at"]))
    except Exception as e:                                     # noqa: BLE001
        print("notification not stored:", e)


def due_monitors():
    """Asked every few seconds, so it filters against the (enabled, next_run_at)
    index rather than pulling every monitor and parsing dates in Python. Every
    timestamp is UTC in the same format, so comparing the strings compares the
    instants."""
    return store.all("SELECT * FROM monitors WHERE enabled = 1"
                     " AND (next_run_at IS NULL OR next_run_at <= ?)"
                     " AND (running IS NULL OR running = 0)", (now_iso(),))


def monitor_requests(monitor):
    """Build the runner payload from the collection the monitor points at."""
    col = store.load_collection(monitor["collection_id"], user_id=monitor.get("user_id"))
    if not col:
        return None, []
    wanted = set(json.loads(monitor.get("request_ids") or "[]"))
    picked = []

    def walk(items):
        for it in items or []:
            if it.get("folder"):
                walk(it.get("items"))
            elif not wanted or it["id"] in wanted:
                picked.append(it)

    walk(col.get("items"))
    return col, picked


def human_every(seconds):
    seconds = int(seconds or 0)
    if seconds < 60:
        return "%d seconds" % seconds
    if seconds < 3600:
        return "%d minute%s" % (seconds // 60, "" if seconds // 60 == 1 else "s")
    return "%d hour%s" % (seconds // 3600, "" if seconds // 3600 == 1 else "s")


def schedule_next(monitor_id, seconds):
    nxt = (now_local() + timedelta(seconds=max(10, seconds or 3600)))
    store.run("UPDATE monitors SET next_run_at = ? WHERE id = ?",
              (nxt.isoformat(timespec="seconds"), monitor_id))
    return nxt


def run_monitor(monitor, manual=False):
    """Start one monitor run. The next slot is booked before the work begins, so a
    slow or stuck run can never stop the schedule from advancing."""
    interval = monitor.get("interval_seconds") or 3600
    if not manual:
        schedule_next(monitor["id"], interval)
    store.run("UPDATE monitors SET running = 1, last_run_at = ? WHERE id = ?",
              (now_iso(), monitor["id"]))
    col, items = monitor_requests(monitor)
    if not col or not items:
        store.run("UPDATE monitors SET running = 0, last_status = ?, last_error = ? WHERE id = ?",
                  ("nothing to run", "the collection is empty or was deleted", monitor["id"]))
        notify("Monitor skipped", "%s has nothing to run — the collection is empty or gone."
               % monitor["name"], "warning", "monitor", monitor["id"], user_id=monitor.get("user_id"))
        monitor_event(monitor, "finished", "Nothing to run", "error")
        return
    owner = monitor.get("user_id")
    cfg = {"name": monitor["name"], "monitorId": monitor["id"], "iterations": 1,
           "delayMs": monitor.get("delay_ms") or 0,
           "retries": monitor.get("retries") or 0,
           "env": variables_for(col["id"], user_id=owner), "data": None, "source": "monitor",
           "userId": owner, "collectionId": col["id"], "environmentName": monitor.get("environment") or "",
           "requests": [monitor_spec(it, owner) for it in items]}
    run_id, total = start_run(cfg, store)
    started = now_iso()
    monitor_event(monitor, "started", "Running %d request%s"
                  % (total, "" if total == 1 else "s"), "info", run_id)
    threading.Thread(target=_finish_monitor, args=(monitor, run_id, total, started),
                     daemon=True).start()


def monitor_spec(item, owner=None):
    """The same shape the browser sends for a run, built on the server."""
    req = item.get("req") or {}
    live = lambda arr: [x for x in (arr or []) if x.get("on") and x.get("k")]
    headers = {h["k"]: h["v"] for h in live(req.get("headers"))}
    auth = req.get("auth") or {}
    if auth.get("type") == "bearer" and auth.get("token"):
        headers["Authorization"] = "Bearer " + auth["token"]
    elif auth.get("type") == "basic":
        raw = "%s:%s" % (auth.get("user", ""), auth.get("pass", ""))
        headers["Authorization"] = "Basic " + base64.b64encode(raw.encode()).decode()
    elif auth.get("type") == "apikey" and auth.get("key") and auth.get("addTo") == "header":
        headers[auth["key"]] = auth.get("val", "")
    body = req.get("body") or {}
    spec = {"name": item.get("name"), "requestId": item["id"],
            "method": req.get("method", "GET"), "url": req.get("url", ""),
            "headers": headers, "bodyMode": "none", "raw": None, "form": [],
            "tests": req.get("tests") or "", "contentType": None}
    if body.get("mode") == "raw" and (body.get("raw") or "").strip():
        spec.update(bodyMode="raw", raw=body["raw"],
                    contentType=headers.get("Content-Type") or "application/json")
    elif body.get("mode") == "urlenc" and live(body.get("urlenc")):
        spec.update(bodyMode="raw",
                    raw="&".join("%s=%s" % (p["k"], p["v"]) for p in live(body.get("urlenc"))),
                    contentType="application/x-www-form-urlencoded")
    elif body.get("mode") == "form" and live(body.get("form")):
        spec.update(bodyMode="form",
                    form=[({"k": p.get("k", ""), "fileName": p.get("fileName", ""),
                             "fileMime": p.get("fileMime", ""), "fileData": p.get("fileData", "")}
                            if p.get("fileData") else
                            {"k": p.get("k", ""), "v": p.get("v", "")})
                          for p in live(body.get("form"))])
    spec["settings"] = req.get("settings") or {}
    spec["userId"] = owner
    return spec


def flow_specs(request_ids, uid):
    """Loads each saved request a flow references, in the flow's own order,
    and converts it with monitor_spec — the exact conversion collection runs
    and monitors already use, so a flow behaves identically to running the
    same requests any other way in this app. A request that's since been
    deleted is silently skipped rather than failing the whole run — the
    remaining steps still matter even if one of them is gone. A step can be
    either a bare request-id string (enabled) or {"id":.., "enabled":false}
    for one that's temporarily switched off — those are skipped here too, the
    same as a deleted request, so a disabled step never actually runs.
    """
    specs = []
    for step in request_ids or []:
        if isinstance(step, dict):
            if step.get("enabled") is False:
                continue
            rid = step.get("id")
        else:
            rid = step
        if not rid:
            continue
        rows = store.all("SELECT id, name, spec FROM requests WHERE id = ? AND user_id = ?", (rid, uid))
        if not rows:
            continue
        try:
            req = json.loads(rows[0]["spec"])
        except (TypeError, ValueError):
            continue
        specs.append(monitor_spec({"id": rows[0]["id"], "name": rows[0]["name"], "req": req}, uid))
    return specs


def _finish_monitor(monitor, run_id, total, started):
    while RUNS.get(run_id, {}).get("status") == "running":
        time.sleep(0.4)
    state = RUNS.get(run_id, {})
    items = state.get("items") or []
    avg = round(sum(i.get("time", 0) for i in items) / len(items)) if items else 0
    ok, bad = state.get("ok", 0), state.get("fail", 0)
    slowest = max((i.get("time", 0) for i in items), default=0)
    store.run("INSERT INTO monitor_runs (id, monitor_id, run_id, started_at, finished_at,"
              " total, ok_count, fail_count, avg_ms, user_id) VALUES (?,?,?,?,?,?,?,?,?,?)",
              (uuid.uuid4().hex, monitor["id"], run_id, started, now_iso(),
               total, ok, bad, avg, monitor.get("user_id")))
    rows = store.all("SELECT failing_streak, total_runs FROM monitors WHERE id = ?",
                     (monitor["id"],))
    streak = (rows[0].get("failing_streak") or 0) if rows else 0
    streak = streak + 1 if bad else 0
    store.run("UPDATE monitors SET running = 0, last_status = ?, last_error = ?,"
              " total_runs = COALESCE(total_runs, 0) + 1, failing_streak = ? WHERE id = ?",
              ("%d ok, %d failed" % (ok, bad),
               next((i.get("error") for i in items if i.get("error")), None),
               streak, monitor["id"]))

    when = store.all("SELECT next_run_at FROM monitors WHERE id = ?", (monitor["id"],))
    nxt = when[0]["next_run_at"] if when else "?"
    monitor_event(monitor, "finished",
                  "%d ok, %d failed · average %d ms · slowest %d ms" % (ok, bad, avg, slowest),
                  "error" if bad else "success", run_id)
    owner = monitor.get("user_id")
    if bad:
        notify("Monitor failed", "%s: %d of %d call%s failed%s."
               % (monitor["name"], bad, total, "" if total == 1 else "s",
                  " — %d runs failing in a row" % streak if streak > 1 else ""),
               "error", "monitor", monitor["id"], run_id, user_id=owner)
    else:
        notify("Monitor passed", "%s: %d call%s in %d ms on average, slowest %d ms."
               % (monitor["name"], ok, "" if ok == 1 else "s", avg, slowest),
               "success", "monitor", monitor["id"], run_id, user_id=owner)
    print("Monitor '%s': %d ok, %d failed — next at %s" % (monitor["name"], ok, bad, nxt))


def monitor_loop():
    """Ticks often enough that a schedule is never more than a few seconds late."""
    while True:
        time.sleep(5)
        try:
            for monitor in due_monitors():
                if monitor.get("running"):
                    continue                    # the previous run has not finished
                run_monitor(monitor)
        except Exception as e:                                 # noqa: BLE001
            print("monitor loop:", e)
            try:
                notify("Monitor error", str(e), "error", "monitor")
            except Exception:                                  # noqa: BLE001
                pass



LOGIN_PAGE_HTML = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in · API Engineering Workspace</title>
<style>
*{box-sizing:border-box}html,body{width:100%;height:100%;margin:0}body{font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;overflow:hidden;background:#251072;color:#fff}
.login-page{position:fixed;inset:0;display:grid;place-items:center;padding:34px;overflow:hidden;background:radial-gradient(circle at 11% 76%,rgba(255,178,130,.46),transparent 19%),radial-gradient(circle at 84% 12%,rgba(121,255,247,.38),transparent 24%),radial-gradient(circle at 83% 86%,rgba(255,172,213,.3),transparent 23%),linear-gradient(122deg,#251072 0%,#522fb2 56%,#72d4d0 100%)}
.login-page:before{content:"";position:absolute;inset:0;opacity:.11;pointer-events:none;background-image:radial-gradient(rgba(255,255,255,.55) .7px,transparent .7px);background-size:7px 7px;mask-image:linear-gradient(to bottom,#000,transparent 78%)}
.glow{position:absolute;border-radius:999px;filter:blur(100px);pointer-events:none}.g1{width:320px;height:320px;left:4%;top:48%;background:rgba(255,139,173,.34)}.g2{width:420px;height:420px;right:-80px;top:-100px;background:rgba(102,245,255,.3)}.g3{width:340px;height:340px;right:10%;bottom:-120px;background:rgba(255,205,145,.25)}
.shell{position:relative;z-index:2;width:min(1080px,calc(100vw - 68px));min-height:620px;display:grid;grid-template-columns:minmax(340px,.72fr) minmax(500px,1.28fr);overflow:hidden;border:1px solid rgba(255,255,255,.11);border-radius:24px;box-shadow:0 32px 90px rgba(20,6,74,.48),0 0 0 1px rgba(0,0,0,.12),0 0 50px rgba(117,81,240,.22);backdrop-filter:blur(12px);animation:enter .58s cubic-bezier(.2,.8,.2,1)}
.panel{position:relative;z-index:5;display:flex;flex-direction:column;padding:34px 42px 28px;color:#fff;background:linear-gradient(145deg,rgba(3,13,61,.98),rgba(5,13,60,.96));box-shadow:24px 0 45px rgba(4,5,45,.15)}
.brand{display:flex;align-items:center;gap:12px}.logo{width:40px;height:40px;display:grid;place-items:center;font-size:29px;font-weight:900;border-radius:12px;background:linear-gradient(135deg,#ffd95d,#ff36ad 50%,#66e9ff);color:transparent;background-clip:text;-webkit-background-clip:text;filter:drop-shadow(0 0 10px rgba(255,49,178,.25))}.brand-name{font-size:13px;font-weight:700;letter-spacing:.025em}.brand-caption{margin-top:2px;color:rgba(255,255,255,.42);font-size:10px;letter-spacing:.08em;text-transform:uppercase}
.content{flex:1;display:flex;flex-direction:column;justify-content:center;width:100%}.eyebrow{display:block;margin-bottom:8px;color:#f65fc8;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}h1{margin:0;font-size:44px;font-weight:740;line-height:1;letter-spacing:-.04em}.subtitle{max-width:330px;margin:13px 0 28px;color:rgba(255,255,255,.62);font-size:13px;line-height:1.55}
.field{display:block;margin-bottom:16px}.field span{display:block;margin-bottom:7px;color:rgba(255,255,255,.72);font-size:11px;font-weight:550}.field input{width:100%;height:46px;padding:0 14px;color:#fff;background:rgba(255,255,255,.025);border:1px solid rgba(255,255,255,.14);border-radius:9px;outline:0;font:inherit;font-size:13px;transition:.16s}.field input::placeholder{color:rgba(255,255,255,.26)}.field input:hover{border-color:rgba(255,255,255,.23)}.field input:focus{background:rgba(255,255,255,.045);border-color:rgba(243,52,176,.78);box-shadow:0 0 0 3px rgba(240,37,167,.12)}
.meta{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:4px 0 22px}.remember{display:inline-flex;align-items:center;gap:8px;color:rgba(255,255,255,.58);font-size:11px;cursor:pointer}.remember input{position:absolute;width:1px;height:1px;opacity:0}.switch{position:relative;width:30px;height:16px;border-radius:999px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.15);transition:.17s}.switch i{position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.25);transition:.17s}.remember input:checked+.switch{background:linear-gradient(90deg,#ff49bc,#ff7a7b)}.remember input:checked+.switch i{transform:translateX(14px)}
.actions{display:grid;grid-template-columns:1fr;gap:10px}.btn{height:43px;display:inline-flex;align-items:center;justify-content:center;gap:8px;border-radius:9px;border:0;color:#fff;font:inherit;font-size:12px;font-weight:700;cursor:pointer;background:linear-gradient(90deg,#ed1ca0,#ff4b88);box-shadow:0 10px 24px rgba(237,28,160,.24);transition:.16s}.btn:not(:disabled):hover{transform:translateY(-1px);filter:brightness(1.08);box-shadow:0 13px 32px rgba(237,28,160,.31)}.btn:disabled{opacity:.56;cursor:default}.err{margin-top:14px;min-height:17px;color:#ffd9df;font-size:11px;line-height:1.45}.err:not(:empty){padding:10px 12px;border-radius:8px;background:rgba(255,52,86,.11);border:1px solid rgba(255,81,110,.24)}.footer{color:rgba(255,255,255,.25);font-size:9px;letter-spacing:.08em;text-transform:uppercase}
.visual{position:relative;min-width:0;min-height:620px;overflow:hidden;background:#321884}.visual canvas{position:absolute;inset:0;width:100%;height:100%}.visual-copy{position:absolute;top:37px;left:40px;display:flex;flex-direction:column;gap:5px;z-index:4}.visual-copy span{color:rgba(255,255,255,.43);font-size:10px;font-weight:600;letter-spacing:.12em;text-transform:uppercase}.visual-copy strong{max-width:290px;font-size:17px;font-weight:650;line-height:1.35}
.planet{position:absolute;border-radius:50%;z-index:3;filter:drop-shadow(0 10px 18px rgba(3,0,50,.3))}.earth{width:74px;height:74px;right:8%;top:8%;background:radial-gradient(circle at 32% 26%,#f5f7ff,#98d8ff 27%,#6d90ff 51%,#7754d2 75%);border:7px solid rgba(255,220,239,.55)}.small{width:31px;height:31px;right:16%;top:26%;background:radial-gradient(circle at 28% 25%,#ffd4fd,#ff71df 48%,#6c43c9 78%)}.ring{width:46px;height:46px;left:10%;top:31%;background:radial-gradient(circle at 35% 27%,#ffcfdf,#d366ff 48%,#522bb0 79%)}.ring:after{content:"";position:absolute;left:-11px;top:18px;width:67px;height:15px;border-radius:50%;border:4px solid rgba(255,144,205,.58);transform:rotate(-16deg)}
.astronaut{position:absolute;z-index:3;width:250px;height:360px;left:50%;bottom:64px;transform:translateX(-43%);animation:float 5s ease-in-out infinite}.helmet{position:absolute;top:18px;left:50%;width:157px;height:157px;transform:translateX(-50%);border-radius:50%;background:linear-gradient(145deg,#fff8fa,#f8d7df);border:7px solid #ffdce7;box-shadow:inset -10px -11px 0 rgba(248,91,155,.16),0 17px 25px rgba(17,3,88,.24)}.visor{position:absolute;left:18px;top:18px;width:107px;height:95px;border-radius:48%;overflow:hidden;background:radial-gradient(circle at 33% 26%,#d6ffff,#83e7ee 27%,#62cadb 52%,#536fe6 78%,#343194);border:5px solid rgba(151,107,232,.72);box-shadow:inset -10px -10px 20px rgba(34,49,165,.36)}.visor:before{content:"";position:absolute;width:130%;height:22px;left:-15%;top:32px;background:rgba(255,255,255,.18);transform:rotate(-24deg)}.body-suit{position:absolute;top:148px;left:50%;width:143px;height:154px;transform:translateX(-50%);border-radius:31px 31px 23px 23px;background:linear-gradient(150deg,#fffafb,#f6dae4 62%,#d4c3fa);border:5px solid #f0cde3;box-shadow:inset -12px -8px 0 rgba(205,72,163,.1)}.chest{position:absolute;width:63px;height:35px;left:50%;top:24px;transform:translateX(-50%);border-radius:8px;background:linear-gradient(90deg,#d9c4ed,#f5d8ef)}.arm{position:absolute;top:36px;width:38px;height:108px;border-radius:24px;background:linear-gradient(#fff7fa,#edd0e5);border:4px solid #edc7de}.arm.l{left:-23px;transform:rotate(17deg)}.arm.r{right:-26px;transform:rotate(-25deg)}.leg{position:absolute;bottom:-67px;width:43px;height:99px;border-radius:0 0 18px 18px;background:linear-gradient(#f9e4ed,#e4c6e7);border:4px solid #edc8df}.leg:after{content:"";position:absolute;width:54px;height:25px;bottom:-15px;border-radius:14px 21px 13px 13px;background:linear-gradient(90deg,#d64ab5,#9a4ce0)}.leg.l{left:25px;transform:rotate(6deg)}.leg.l:after{left:-10px}.leg.r{right:25px;transform:rotate(-7deg)}.leg.r:after{right:-10px}
.flag{position:absolute;z-index:3;left:21%;bottom:106px;width:130px;height:250px;transform:rotate(-3deg)}.pole{position:absolute;left:11px;top:0;width:7px;height:250px;border-radius:5px;background:linear-gradient(#fff5e7,#e6c0d1)}.cloth{position:absolute;left:15px;top:4px;width:116px;height:69px;padding:21px 16px;color:rgba(255,255,255,.74);font-size:13px;font-weight:800;letter-spacing:.12em;background:linear-gradient(110deg,#ff1f83,#da197f 46%,#8934df);clip-path:polygon(0 0,100% 10%,88% 92%,0 74%)}
.ground{position:absolute;z-index:2;width:116%;height:220px;left:-8%;bottom:-119px;border-radius:50% 50% 0 0;background:linear-gradient(180deg,#6941d4,#492aaf);box-shadow:inset 0 22px 40px rgba(126,91,232,.45)}.crater{position:absolute;border-radius:50%;background:rgba(25,14,92,.32)}.c1{width:84px;height:27px;left:13%;top:39px}.c2{width:52px;height:21px;left:34%;top:23px}.c3{width:98px;height:31px;right:15%;top:46px}.c4{width:47px;height:18px;right:35%;top:16px}
.spinner{width:13px;height:13px;border-radius:50%;border:2px solid rgba(255,255,255,.35);border-top-color:#fff;animation:spin .7s linear infinite}@keyframes enter{from{opacity:0;transform:translateY(14px) scale(.985)}to{opacity:1;transform:none}}@keyframes spin{to{transform:rotate(360deg)}}@keyframes float{0%,100%{transform:translateX(-43%) translateY(0) rotate(-1deg)}50%{transform:translateX(-43%) translateY(-9px) rotate(1deg)}}
@media(max-width:940px){.login-page{position:relative;min-height:100vh;padding:24px;overflow:auto}.shell{width:100%;grid-template-columns:1fr;max-width:620px}.panel{min-height:580px}.visual{min-height:500px}}@media(max-width:560px){.login-page{padding:12px}.shell{border-radius:18px}.panel{min-height:auto;padding:28px 22px}.content{padding:48px 0}.visual{min-height:420px}h1{font-size:34px}}@media(prefers-reduced-motion:reduce){.shell,.astronaut,.spinner{animation:none!important}}
.help{margin-top:12px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,214,102,.38);background:rgba(255,196,0,.08);color:rgba(255,255,255,.86);font-size:11px;line-height:1.5;max-height:190px;overflow:auto}.has-help .content{justify-content:flex-start;padding-top:22px}.has-help h1{font-size:36px}.has-help .subtitle{margin:8px 0 16px}.has-help .field{margin-bottom:12px}.has-help .meta{margin:2px 0 14px}.help b{color:#ffd666}.help code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;background:rgba(0,0,0,.28);padding:1px 5px;border-radius:5px;word-break:break-all}.help ul{margin:6px 0 0;padding-left:18px}.help li{margin:3px 0}
</style></head>
<body><main class="login-page"><div class="glow g1"></div><div class="glow g2"></div><div class="glow g3"></div>
<section class="shell"><form class="panel" id="f" autocomplete="on"><div class="brand"><div class="logo">P</div><div><div class="brand-name">API Engineering</div><div class="brand-caption">Workspace</div></div></div>
<div class="content"><div><span class="eyebrow">Welcome back</span><h1>Sign in</h1><p class="subtitle">Sign in to continue to your engineering workspace.</p></div>
<label class="field" for="u"><span>Username</span><input id="u" name="username" autocomplete="username" placeholder="Your username" autofocus required></label>
<label class="field" for="p"><span>Password</span><input id="p" name="password" type="password" autocomplete="current-password" placeholder="Enter your password" required></label>
<div class="meta"><label class="remember"><input id="remember" type="checkbox" checked><span class="switch"><i></i></span><span>Remember me</span></label></div>
<div class="actions"><button class="btn" type="submit" id="go">Sign in</button></div><div class="err" id="err" role="alert"></div><div class="help" id="help" hidden></div></div><footer class="footer">API Engineering Workspace</footer></form>
<div class="visual"><canvas id="space"></canvas><div class="visual-copy"><span>Build · Debug · Discover</span><strong>Your backend engineering workspace.</strong></div><div class="planet earth"></div><div class="planet small"></div><div class="planet ring"></div><div class="flag"><span class="pole"></span><span class="cloth">API</span></div><div class="astronaut"><div class="helmet"><div class="visor"></div></div><div class="body-suit"><div class="chest"></div><div class="arm l"></div><div class="arm r"></div><div class="leg l"></div><div class="leg r"></div></div></div><div class="ground"><span class="crater c1"></span><span class="crater c2"></span><span class="crater c3"></span><span class="crater c4"></span></div></div></section></main>
<script>
(function(){var canvas=document.getElementById('space'),ctx=canvas.getContext('2d'),ps=[],raf=0,running=true,w=0,h=0,dpr=1;function resize(){var r=canvas.parentElement.getBoundingClientRect();w=Math.max(1,r.width);h=Math.max(1,r.height);dpr=Math.min(window.devicePixelRatio||1,2);canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);make()}function make(){ps=[];var n=Math.min(80,Math.max(42,Math.round(w*h/10000)));for(var i=0;i<n;i++)ps.push({x:Math.random()*w,y:Math.random()*h,vx:(Math.random()-.5)*.42,vy:(Math.random()-.5)*.34,r:.8+Math.random()*1.5,a:.2+Math.random()*.65})}function glow(x,y,r,c){var g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,c);g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2)}function draw(){if(!running)return;var g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#181054');g.addColorStop(.48,'#38217f');g.addColorStop(1,'#734cc7');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);glow(w*.16,h*.24,Math.max(w,h)*.34,'rgba(255,78,188,.18)');glow(w*.82,h*.18,Math.max(w,h)*.3,'rgba(76,239,255,.17)');var t=Math.min(125,Math.max(90,w*.16));for(var i=0;i<ps.length;i++){var a=ps[i];a.x+=a.vx;a.y+=a.vy;if(a.x<0||a.x>w)a.vx*=-1;if(a.y<0||a.y>h)a.vy*=-1;for(var j=i+1;j<ps.length;j++){var b=ps[j],dx=a.x-b.x,dy=a.y-b.y,dd=dx*dx+dy*dy;if(dd<t*t){var dist=Math.sqrt(dd);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle='rgba(220,230,255,'+(.11*(1-dist/t))+')';ctx.lineWidth=.7;ctx.stroke()}}ctx.beginPath();ctx.arc(a.x,a.y,a.r,0,Math.PI*2);ctx.fillStyle='rgba(255,255,255,'+a.a+')';ctx.fill()}raf=requestAnimationFrame(draw)}window.addEventListener('resize',resize);document.addEventListener('visibilitychange',function(){running=!document.hidden;if(!running)cancelAnimationFrame(raf);else draw()});resize();draw()})();
var desktopToken=(new URLSearchParams(location.search)).get('desktopToken')||sessionStorage.getItem('api-workspace.desktop-token')||'';if(desktopToken)sessionStorage.setItem('api-workspace.desktop-token',desktopToken);
document.getElementById('f').addEventListener('submit',async function(e){e.preventDefault();var btn=document.getElementById('go'),err=document.getElementById('err');btn.disabled=true;btn.innerHTML='<span class="spinner"></span>Signing in…';err.textContent='';try{var headers={'Content-Type':'application/json'};if(desktopToken)headers['X-Desktop-Token']=desktopToken;var res=await fetch('/api/login',{method:'POST',headers:headers,body:JSON.stringify({username:document.getElementById('u').value,password:document.getElementById('p').value,rememberMe:document.getElementById('remember').checked})});var data=await res.json();if(data.ok){var next=new URL('/',location.origin);if(desktopToken){next.searchParams.set('desktop','tauri');next.searchParams.set('desktopToken',desktopToken)}location.href=next.toString();return}err.textContent=data.error||'Could not sign in.'}catch(ex){err.textContent='Could not reach the server.'}btn.disabled=false;btn.textContent='Sign in'});

/* V115.1: a brand-new database — say so, and (on this computer) where the first password and earlier data are */
fetch('/api/login-help').then(function(r){return r.json()}).then(function(d){if(!d||!d.newDatabase)return;var h=document.getElementById('help');if(!h)return;
  function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  var x='<b>This is a new, empty database.</b> Its only account is <code>admin</code>, with the random password shown in the terminal when the app first started';
  if(d.local&&d.passwordFile)x+=' — it is also in <code>'+esc(d.passwordFile)+'</code>';
  x+='.';
  if(d.local&&d.otherData&&d.otherData.length){x+='<br>Your earlier accounts and collections are probably here:<ul>'+d.otherData.map(function(o){return '<li><code>'+esc(o.path)+'</code> · '+o.users+' account'+(o.users==1?'':'s')+', '+o.requests+' requests</li>'}).join('')+'</ul>To use them: stop the app, copy <code>workspace.db</code> (and <code>-wal</code>/<code>-shm</code> if present) and the <code>config</code> folder from there into <code>'+esc(d.dataDir)+'</code>, then start it again.'}
  else if(d.local)x+='<br>Used an earlier version in another folder? Its data is there: copy <code>workspace.db</code> and the <code>config</code> folder into <code>'+esc(d.dataDir)+'</code>, or start the app with <code>--data-dir</code> pointing at it.';
  else x+=' Ask the person who runs this server.';
  h.innerHTML=x;h.hidden=false;var f=document.getElementById('f');if(f)f.classList.add('has-help')}).catch(function(){});
</script></body></html>"""

PUBLIC_ROUTES = {"/api/login", "/api/ping", "/api/login-help",
                 # Iso Studio: moving accounts to the Diagram engine (gateway only: checked in the route)
                 "/api/studio/accounts", "/api/studio/accounts/link"}


# ---- V115.1: "my admin password does not work" --------------------------------------------------------- #
# The data (workspace.db, config/) lives in the app folder unless --data-dir says otherwise, and new versions
# come as zips without it — unzipped into a new folder, a version starts with an EMPTY database and a new admin
# whose random password was printed once in a terminal (invisible when the app is started by the desktop shell).
# So: the first password is also kept in a private file until it is changed (like Jenkins' initialAdminPassword),
# and the sign-in page and the console say when the database is new and where earlier data was found.
INITIAL_PASSWORD_FILE = os.path.join(DATA_DIR, "admin-initial-password.txt")
OTHER_DATA_FOUND = []


def write_initial_password(uid, username, password):
    try:
        fd = os.open(INITIAL_PASSWORD_FILE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write("API Engineering Workspace - first administrator account\n"
                     "username: %s\npassword: %s\naccount: %s\n\n"
                     "This file is deleted automatically when this password is changed.\n" % (username, password, uid))
        try:
            os.chmod(INITIAL_PASSWORD_FILE, 0o600)
        except OSError:
            pass
        return INITIAL_PASSWORD_FILE
    except OSError:
        return None


def forget_initial_password(user_id):
    """The password of the account in the file changed — the file is no longer needed."""
    try:
        with open(INITIAL_PASSWORD_FILE, encoding="utf-8") as fh:
            text = fh.read()
    except OSError:
        return
    if ("account: %s" % user_id) in text:
        try:
            os.remove(INITIAL_PASSWORD_FILE)
        except OSError:
            pass


def find_other_data(limit=3):
    """Databases of this app in folders next to this one (earlier versions unzipped side by side)."""
    import sqlite3
    here = os.path.normcase(os.path.abspath(DATA_DIR))
    parent = os.path.dirname(os.path.abspath(HERE))
    roots, seen, found = [parent, os.path.dirname(parent)], set(), []

    def look(folder):
        db = os.path.join(folder, "workspace.db")
        key = os.path.normcase(os.path.abspath(folder))
        if key == here or key in seen or not os.path.isfile(db):
            return
        seen.add(key)
        try:
            con = sqlite3.connect("file:%s?mode=ro" % db.replace("?", "%3F"), uri=True, timeout=1)
            try:
                users = con.execute("SELECT COUNT(*) FROM users").fetchone()[0]
                reqs = con.execute("SELECT COUNT(*) FROM requests").fetchone()[0]
            finally:
                con.close()
        except Exception:                                      # noqa: BLE001 — not ours / locked / old
            return
        found.append({"path": folder, "users": users, "requests": reqs,
                      "modified": datetime.fromtimestamp(os.path.getmtime(db), timezone.utc).isoformat(timespec="seconds")})

    for root in roots:
        try:
            names = sorted(os.listdir(root))[:400]
        except OSError:
            continue
        for name in names:
            sub = os.path.join(root, name)
            if not os.path.isdir(sub) or name.startswith("."):
                continue
            look(sub)
            try:
                inner = sorted(os.listdir(sub))[:60]
            except OSError:
                continue
            for name2 in inner:
                sub2 = os.path.join(sub, name2)
                if os.path.isdir(sub2) and not name2.startswith(".") and name2 not in ("node_modules", "frontend", "app"):
                    look(sub2)
    found.sort(key=lambda f: f["modified"], reverse=True)
    return found[:limit]


def database_is_new():
    """Only the first-run admin exists and nobody has signed in yet."""
    try:
        rows = store.all("SELECT username, last_login_at FROM users")
    except Exception:                                          # noqa: BLE001
        return False
    return len(rows) == 1 and rows[0]["username"] == "admin" and not rows[0].get("last_login_at")

# V113: the page an invitation link opens — the sign-in page's look, with the fields to create the account
INVITE_PAGE_HTML = (LOGIN_PAGE_HTML
    .replace("<title>Sign in · API Engineering Workspace</title>", "<title>Join · API Engineering Workspace</title>")
    .replace('<span class="eyebrow">Welcome back</span><h1>Sign in</h1><p class="subtitle">Sign in to continue to your engineering workspace.</p>',
             '<span class="eyebrow">You are invited</span><h1>Join</h1><p class="subtitle" id="sub">Checking your invitation…</p>')
    .replace('<label class="field" for="u"><span>Username</span><input id="u" name="username" autocomplete="username" placeholder="Your username" autofocus required></label>',
             '<label class="field" for="u"><span>Username</span><input id="u" name="username" autocomplete="username" placeholder="e.g. linh.nguyen" autofocus required maxlength="32"></label>'
             '<label class="field" for="dn"><span>Display name</span><input id="dn" name="name" autocomplete="name" placeholder="How others see you" maxlength="80"></label>')
    .replace('<label class="field" for="p"><span>Password</span><input id="p" name="password" type="password" autocomplete="current-password" placeholder="Enter your password" required></label>',
             '<label class="field" for="p"><span>Password</span><input id="p" name="password" type="password" autocomplete="new-password" placeholder="At least 8 characters" required></label>'
             '<label class="field" for="p2"><span>Repeat the password</span><input id="p2" type="password" autocomplete="new-password" required></label>')
    .replace('<div class="meta"><label class="remember"><input id="remember" type="checkbox" checked><span class="switch"><i></i></span><span>Remember me</span></label></div>', '')
    .replace('<button class="btn" type="submit" id="go">Sign in</button>', '<button class="btn" type="submit" id="go" disabled>Create my account</button>'))
INVITE_PAGE_HTML = INVITE_PAGE_HTML[:INVITE_PAGE_HTML.rindex("var desktopToken=")] + """
var token=location.pathname.split('/').pop();
fetch('/api/invite/'+encodeURIComponent(token)).then(function(r){return r.json()}).then(function(d){var sub=document.getElementById('sub'),go=document.getElementById('go');
  if(!d.ok){sub.textContent=d.error||'This invitation cannot be used.';document.querySelectorAll('.field').forEach(function(f){f.style.display='none'});go.style.display='none';return}
  sub.textContent='Create your account'+(d.role==='admin'?' (administrator)':'')+'. The invitation is valid until '+new Date(d.expiresAt).toLocaleString()+'.';
  if(d.username){var u=document.getElementById('u');u.value=d.username;u.readOnly=true;document.getElementById('dn').focus()}
  if(d.displayName)document.getElementById('dn').value=d.displayName;go.disabled=false});
document.getElementById('f').addEventListener('submit',async function(e){e.preventDefault();var btn=document.getElementById('go'),err=document.getElementById('err');err.textContent='';
  if(document.getElementById('p').value!==document.getElementById('p2').value){err.textContent='The two passwords are different.';return}
  btn.disabled=true;btn.innerHTML='<span class="spinner"></span>Creating…';
  try{var res=await fetch('/api/invite/accept',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:token,username:document.getElementById('u').value,displayName:document.getElementById('dn').value,password:document.getElementById('p').value})});
    var data=await res.json();if(data.ok){location.href='/';return}err.textContent=data.error||'Could not create the account.'}catch(ex){err.textContent='Could not reach the server.'}
  btn.disabled=false;btn.textContent='Create my account'});
</script></body></html>"""
# Static assets are plain files on disk; gzip them once per (path, mtime, size) so the
# bundle costs ~280 KB instead of ~930 KB over the wire without re-compressing per request.
STATIC_GZIP_LOCK = threading.Lock()
STATIC_GZIP_MIN_BYTES = 1024
STATIC_GZIP_TYPES = ("text/", "application/javascript", "application/json", "image/svg+xml",
                     "application/xml", "application/manifest+json")


STATIC_GZIP_CACHE = collections.OrderedDict()   # V109: LRU by bytes (was: cleared wholesale past 128 files,
STATIC_GZIP_CACHE_BYTES = [0]                     # which Monaco's ~100 files alone triggered on every open)
STATIC_GZIP_CACHE_MAX = 24 * 1024 * 1024
_GZIP_MISS = object()


def static_gzip(body, ctype, cache_key=None):
    """Return gzipped bytes for a compressible asset, or None to send it as-is."""
    if len(body) < STATIC_GZIP_MIN_BYTES or not any(ctype.startswith(t) for t in STATIC_GZIP_TYPES):
        return None
    if cache_key is not None:
        with STATIC_GZIP_LOCK:
            hit = STATIC_GZIP_CACHE.get(cache_key, _GZIP_MISS)
            if hit is not _GZIP_MISS:
                STATIC_GZIP_CACHE.move_to_end(cache_key)
                return hit
    try:
        packed = gzip.compress(body, 6)
    except Exception:
        return None
    if len(packed) >= len(body):
        packed = None
    if cache_key is not None:
        size = len(packed) if packed else 64
        with STATIC_GZIP_LOCK:
            old = STATIC_GZIP_CACHE.pop(cache_key, _GZIP_MISS)
            if old is not _GZIP_MISS:
                STATIC_GZIP_CACHE_BYTES[0] -= len(old) if old else 64
            STATIC_GZIP_CACHE[cache_key] = packed
            STATIC_GZIP_CACHE_BYTES[0] += size
            while STATIC_GZIP_CACHE_BYTES[0] > STATIC_GZIP_CACHE_MAX and len(STATIC_GZIP_CACHE) > 1:
                _, gone = STATIC_GZIP_CACHE.popitem(last=False)
                STATIC_GZIP_CACHE_BYTES[0] -= len(gone) if gone else 64
    return packed


# V109: static files are read once and kept in memory (keyed by path, revalidated by mtime + size), and every
# static response carries an ETag so a revalidating browser gets "304 Not Modified" instead of the whole file.
STATIC_FILE_CACHE = collections.OrderedDict()     # realpath -> (mtime_ns, size, body, etag)
STATIC_FILE_CACHE_LOCK = threading.Lock()
STATIC_FILE_CACHE_BYTES = [0]
STATIC_FILE_CACHE_MAX = 48 * 1024 * 1024
STATIC_HASH_KEY = re.compile(r"(?:^|&)v=([0-9a-f]{10})(?:&|$)")


def read_static_file(path):
    """(body, etag) of a file under frontend-dist, from memory when the file has not changed."""
    st = os.stat(path)
    with STATIC_FILE_CACHE_LOCK:
        hit = STATIC_FILE_CACHE.get(path)
        if hit is not None and hit[0] == st.st_mtime_ns and hit[1] == st.st_size:
            STATIC_FILE_CACHE.move_to_end(path)
            return hit[2], hit[3]
    with open(path, "rb") as f:
        body = f.read()
    etag = '"%x-%x"' % (st.st_mtime_ns, len(body))
    with STATIC_FILE_CACHE_LOCK:
        old = STATIC_FILE_CACHE.pop(path, None)
        if old is not None:
            STATIC_FILE_CACHE_BYTES[0] -= len(old[2])
        if len(body) <= STATIC_FILE_CACHE_MAX // 4:
            STATIC_FILE_CACHE[path] = (st.st_mtime_ns, st.st_size, body, etag)
            STATIC_FILE_CACHE_BYTES[0] += len(body)
            while STATIC_FILE_CACHE_BYTES[0] > STATIC_FILE_CACHE_MAX and len(STATIC_FILE_CACHE) > 1:
                _, gone = STATIC_FILE_CACHE.popitem(last=False)
                STATIC_FILE_CACHE_BYTES[0] -= len(gone[2])
    return body, etag


# Used by app/server/routes/misc.py (route functions run with this module's globals, see routes.bind).
_REALPATHS = {}


def _frontend_root(frontend_dir):
    """realpath of frontend-dist, computed once (V109: it was resolved twice per static request)."""
    hit = _REALPATHS.get(frontend_dir)
    if hit is None:
        hit = _REALPATHS[frontend_dir] = os.path.realpath(frontend_dir)
    return hit


_STATIC_TYPES = {".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
          ".html": "text/html", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp",
          ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff",
          ".ttf": "font/ttf", ".map": "application/json", ".txt": "text/plain"}


def _static_type(path, default):
    """Content-Type from the extension. mimetypes on Windows reads the registry, where .js is often
    text/plain or missing — a fixed table gives the same answer on every machine."""
    ext = os.path.splitext(path)[1].lower()
    known = _STATIC_TYPES.get(ext)
    if known:
        return known
    import mimetypes
    return mimetypes.guess_type(path)[0] or default


def static_has_content_hash(query):
    """True when the URL carries the build's content-hash cache key (?v=<10 hex>, frontend/build/aewPublicAssets.mjs).
    Such a URL changes whenever the file does, so the browser may keep it without asking again.
    Hand-written keys (?v=v78) do not qualify."""
    return bool(query) and bool(STATIC_HASH_KEY.search(query))


# Root-level files emitted alongside the Vite assets.  They are immutable/local
# UI resources, not API routes, and must remain reachable on a hard refresh.
# Previously only /assets/* was served, so these scripts silently 404ed after F5
# and features such as the desktop API proxy, AI Debug and AI Tests lost their
# handlers even though their buttons were rendered by React.
# V95: derived from what the build actually emitted instead of a hand-kept list.
# A file added to frontend/public used to 404 in production until someone also
# remembered to add it here (theme-chibi.js was missing from the list's intent
# for several releases). Any single-segment file in frontend-dist with a UI
# resource extension is served, plus the self-hosted Monaco tree under /monaco/.
# The realpath boundary check at the call site still blocks traversal.
FRONTEND_ROOT_ASSET_EXT = {".js", ".mjs", ".css", ".webp", ".png", ".svg", ".ico",
                           ".json", ".woff", ".woff2", ".ttf", ".map", ".html", ".txt"}
FRONTEND_ROOT_ASSETS = {  # kept for callers/tests that import the name; no longer authoritative
    "/desktop-api-proxy.js", "/script-sandbox.js", "/ui-polish.js", "/theme-orbit.js", "/theme-chibi.js",
}


def is_frontend_root_asset(route):
    """True for '/name.ext' files the Vite build copied from frontend/public, and /monaco/*."""
    if not isinstance(route, str) or not route.startswith("/") or "\\" in route or "\x00" in route:
        return False
    if route.startswith("/monaco/"):
        return ".." not in route.split("/")
    name = route[1:]
    if not name or "/" in name or name.startswith(".") or name == "index.html":
        return False
    return os.path.splitext(name)[1].lower() in FRONTEND_ROOT_ASSET_EXT


FRONTEND_STALE = []          # V101: filled at startup from frontend_dist_problems(); shown as a banner in the UI


def stale_banner_html(problems):
    """V101: a small notice injected into index.html when the served UI is older than the sources —
    served by the server, so it shows even with an old frontend-dist that has no code for it."""
    if not problems or os.environ.get("AEW_STALE_BANNER", "1") == "0":
        return ""
    import html as _html
    items = "".join("<li>%s</li>" % _html.escape(p) for p in problems[:8])
    more = "<li>… and %d more</li>" % (len(problems) - 8) if len(problems) > 8 else ""
    return ('<div id="aew-stale-build" role="alert" style="position:fixed;right:16px;bottom:44px;z-index:2147483000;'
            'max-width:440px;padding:12px 14px 12px 14px;border-radius:10px;background:#3a2410;color:#ffe2c4;'
            'border:1px solid #b5651d;box-shadow:0 10px 30px rgba(0,0,0,.45);font:13px/1.45 system-ui,-apple-system,'
            'Segoe UI,Roboto,sans-serif"><div style="display:flex;gap:10px;align-items:flex-start">'
            '<div style="flex:1"><b style="color:#fff">This UI build is older than the source code.</b><br>'
            'Recent fixes are not active. Run <code style="background:rgba(0,0,0,.3);padding:1px 5px;border-radius:4px">'
            'py tools\\build_and_report.py</code>, restart the app, then press Ctrl+F5.'
            '<details style="margin-top:6px"><summary style="cursor:pointer;color:#ffc58f">Details</summary>'
            '<ul style="margin:6px 0 0 18px;padding:0">%s%s</ul></details></div>'
            '<button type="button" aria-label="Dismiss" onclick="this.closest(\'#aew-stale-build\').remove()" '
            'style="background:none;border:0;color:#ffc58f;font-size:18px;line-height:1;cursor:pointer;padding:0 2px">×</button>'
            '</div></div>') % (items, more)


def frontend_source_hash(here=None):
    """V101: the same value as sourceHash() in frontend/build/aewPublicAssets.mjs — keep them in step."""
    import hashlib
    root = os.path.join(here or HERE, "frontend")
    files = []
    for base, _dirs, names in os.walk(os.path.join(root, "src")):
        for name in names:
            full = os.path.join(base, name)
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            if "/__tests__/" in rel:
                continue
            files.append((rel, full))
    if os.path.isfile(os.path.join(root, "index.html")):
        files.append(("index.html", os.path.join(root, "index.html")))
    h = hashlib.sha256()
    for rel, full in sorted(files):
        with open(full, "rb") as f:
            body = f.read().replace(b"\r\n", b"\n")
        h.update((rel + "\n" + hashlib.sha256(body).hexdigest() + "\n").encode("utf-8"))
    return h.hexdigest()[:16]


def frontend_dist_problems(here=None):
    """V95: why frontend-dist does not match frontend/public (empty list = in sync).

    A stale build is the root of most "the fix did not apply" reports: helper scripts are copied from
    frontend/public only by `npm run build`, so editing public/ without rebuilding ships the old copy.
    aew-build.json is written by frontend/build/aewPublicAssets.mjs and lists each public file's hash."""
    import hashlib
    here = here or HERE
    dist, public = os.path.join(here, "frontend-dist"), os.path.join(here, "frontend", "public")
    if not os.path.isdir(public) or not os.path.isfile(os.path.join(dist, "index.html")):
        return []                      # packaged install without sources: nothing to compare
    manifest_path = os.path.join(dist, "aew-build.json")
    if not os.path.isfile(manifest_path):
        return ["frontend-dist was built before V95 (no aew-build.json)"]
    try:
        with open(manifest_path, "r", encoding="utf-8") as f:
            built = (json.load(f) or {}).get("publicFiles") or {}
    except (OSError, ValueError):
        return ["frontend-dist/aew-build.json is unreadable"]
    problems = []
    try:
        with open(manifest_path, "r", encoding="utf-8") as f:
            source_built = (json.load(f) or {}).get("sourceHash")
    except (OSError, ValueError):
        source_built = None
    if os.path.isdir(os.path.join(here, "frontend", "src")):
        if not source_built:
            problems.append("frontend-dist was built before V101 (cannot tell whether frontend/src changed)")
        elif source_built != frontend_source_hash(here):
            problems.append("frontend/src (the app itself) changed since the last build")
    for base, _dirs, files in os.walk(public):
        for name in files:
            full = os.path.join(base, name)
            rel = os.path.relpath(full, public).replace(os.sep, "/")
            with open(full, "rb") as f:
                digest = hashlib.sha256(f.read()).hexdigest()[:10]
            if built.get(rel) != digest:
                problems.append("%s changed since the last build" % rel if rel in built else "%s is not in the build" % rel)
    return problems


def route_is_public(route):
    # V113: invitations — the invited person has no account yet
    return route in PUBLIC_ROUTES or route.startswith("/mock/") or route.startswith("/invite/") or route.startswith("/api/invite/")


# V109: every write request checked the license by constructing LicenseService, which creates the eight data
# folders and reads the public key, three trial markers and the license metadata from disk before the status
# cache is even consulted — ~30 file-system calls per POST (Send, save, patch…), slow on Windows with real-time
# antivirus scanning. A writable state is now reused for LICENSE_GATE_TTL seconds; a read-only state is
# re-checked on every write so activating or importing a license takes effect at once.
_LICENSE_GATE = {"at": 0.0, "state": None}
_LICENSE_GATE_LOCK = threading.Lock()
_LICENSE_GATE_COMPUTE = threading.Lock()   # one evaluation at a time: it reads and writes the license files
LICENSE_GATE_TTL = 10.0


def _license_gate_cached(now):
    with _LICENSE_GATE_LOCK:
        state = _LICENSE_GATE["state"]
        if state is not None and not state.get("readOnly") and now - _LICENSE_GATE["at"] < LICENSE_GATE_TTL:
            return state
    return None


def license_gate_status():
    state = _license_gate_cached(time.monotonic())
    if state is not None:
        return state
    with _LICENSE_GATE_COMPUTE:
        # parallel writes (a burst of saves / Send jobs) wait for the one evaluation instead of all reading and
        # rewriting the license files at the same moment
        now = time.monotonic()
        state = _license_gate_cached(now)
        if state is not None:
            return state
        from .services.license import LicenseService
        state = LicenseService(APP_PATHS).status()
        with _LICENSE_GATE_LOCK:
            _LICENSE_GATE["state"] = state
            _LICENSE_GATE["at"] = now
        return state


def license_gate_reset():
    with _LICENSE_GATE_LOCK:
        _LICENSE_GATE["state"] = None


# --------------------------------------------------------------------------- #
#  HTTP server                                                                 #
# --------------------------------------------------------------------------- #
store = None

# V110: admin feature flags (app/services/feature_flags.py). Loaded from the store on first use; every page applies
# them and hears about changes through GET /api/feature-flags/watch.
from .services.feature_flags import FeatureFlagService  # noqa: E402
from .services import system_settings as SYSTEM_SETTINGS  # noqa: E402
FEATURE_FLAGS = FeatureFlagService(lambda: store)
_PERF_LOG_FROM_ENV = PERF_LOG_ENABLED


def _apply_system_settings(settings):
    """V111: the Admin panel's logging switches (API_PERF_LOG=1 keeps the performance log on regardless)."""
    global PERF_LOG_ENABLED
    PERF_LOG_ENABLED = bool(_PERF_LOG_FROM_ENV or settings.get("perfLog"))


FEATURE_FLAGS.on_system_change = _apply_system_settings
_ROLE_CACHE = {}


def _role_of(uid):
    hit = _ROLE_CACHE.get(uid)
    if hit and time.time() - hit[1] < 60:
        return hit[0]
    rows = store.all("SELECT role FROM users WHERE id = ?", (uid,)) if store is not None else []
    role = rows[0]["role"] if rows else "user"
    _ROLE_CACHE[uid] = (role, time.time())
    return role


def _policy_admin(spec):
    """V111: is the request being executed on behalf of an administrator (admins are never limited)?"""
    u = current_user()
    if u:
        return u.get("role") == "admin"
    uid = (spec or {}).get("userId")
    return bool(uid) and _role_of(uid) == "admin"


def session_summary():
    """V111: signed-in sessions by role, for the Admin panel."""
    with SESSIONS_LOCK:
        uids = [v.get("user_id") for v in SESSIONS.values()]
    roles = {}
    if uids and store is not None:
        for row in store.all("SELECT id, role FROM users"):
            roles[row["id"]] = row["role"]
    users = sum(1 for u in uids if roles.get(u) != "admin")
    return {"users": users, "admins": len(uids) - users}


# V113: workspace-change, user-management and flow-row helpers live in app/server/helpers/ (bound below).
LAN_IP = None                      # filled in once, in main() — see lan_address()


class UserDBError(Exception):
    """Anything that goes wrong talking to a user's own target database —
    driver missing, connection refused, bad credentials, an invalid table/
    column name — surfaces as this one exception type so route handlers
    have a single, predictable thing to catch and turn into a clear
    {"ok": False, "error": "..."} response instead of a raw traceback."""


def user_db_connect(engine, config):
    """Returns (connection, paramstyle) where paramstyle is 'qmark' (?) or
    'format' (%s) — the two placeholder styles sqlite3/psycopg2/pymysql
    respectively expect, so callers building SQL text can pick the right
    one instead of assuming sqlite3's everywhere.

    Every driver import happens HERE, lazily, inside a try/except — never
    at module load — so this app's own startup never depends on any of
    psycopg2/pymysql actually being installed. A user who only ever seeds
    a local SQLite file needs nothing extra installed at all; Postgres/
    MySQL support activates automatically the moment the matching driver
    is present on whatever machine runs this server, with no code change,
    and fails with a clear, actionable message (not a startup crash, not a
    silent no-op) when it isn't.
    """
    config = config or {}
    if engine == "sqlite":
        import sqlite3
        path = str(config.get("file") or "").strip()
        if not path:
            raise UserDBError("SQLite file path is required.")
        try:
            con = sqlite3.connect(path, timeout=10)
        except Exception as e:                                  # noqa: BLE001
            raise UserDBError("Could not open SQLite file: %s" % e)
        return con, "qmark"
    if engine == "postgres":
        driver = None
        try:
            import psycopg2 as driver                            # type: ignore[import-not-found]
        except ImportError:
            try:
                import psycopg as driver                         # type: ignore[import-not-found]  # noqa: F811
            except ImportError:
                raise UserDBError(
                    "No PostgreSQL driver installed on this server. "
                    'Install one with:  pip install psycopg2-binary')
        try:
            con = driver.connect(
                host=str(config.get("host") or "localhost"),
                port=int(config.get("port") or 5432),
                dbname=str(config.get("database") or ""),
                user=str(config.get("user") or ""),
                password=str(config.get("password") or ""),
                connect_timeout=10,
            )
        except Exception as e:                                   # noqa: BLE001
            raise UserDBError("Could not connect to PostgreSQL: %s" % e)
        return con, "format"
    if engine == "mysql":
        try:
            import pymysql as driver                             # type: ignore[import-not-found]
        except ImportError:
            raise UserDBError(
                "No MySQL driver installed on this server. "
                'Install one with:  pip install pymysql')
        try:
            con = driver.connect(
                host=str(config.get("host") or "localhost"),
                port=int(config.get("port") or 3306),
                database=str(config.get("database") or ""),
                user=str(config.get("user") or ""),
                password=str(config.get("password") or ""),
                connect_timeout=10,
            )
        except Exception as e:                                   # noqa: BLE001
            raise UserDBError("Could not connect to MySQL: %s" % e)
        return con, "format"
    raise UserDBError("Unsupported database engine: %r" % (engine,))


def user_db_list_tables(con, engine):
    cur = con.cursor()
    try:
        if engine == "sqlite":
            cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        elif engine == "postgres":
            cur.execute("SELECT table_name FROM information_schema.tables "
                        "WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY table_name")
        elif engine == "mysql":
            cur.execute("SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY table_name")
        else:
            raise UserDBError("Unsupported database engine: %r" % (engine,))
        return [r[0] for r in cur.fetchall()]
    finally:
        cur.close()


_IDENT_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def user_db_quote_ident(engine, name):
    """Every place a table/column name is spliced directly into SQL text
    (there is no placeholder syntax for identifiers in any of these
    engines) goes through this — name is first checked against a strict
    alphanumeric+underscore pattern (rejecting anything else outright, so
    a crafted name containing quotes/semicolons/etc. can never reach the
    query at all), then wrapped in the engine's own quoting so a
    legitimately reserved-word table/column name (e.g. a table actually
    named "order") still works.
    """
    if not _IDENT_RE.match(str(name or "")):
        raise UserDBError("Invalid identifier: %r" % (name,))
    if engine == "mysql":
        return "`%s`" % name
    return '"%s"' % name


def user_db_list_columns(con, engine, table):
    cur = con.cursor()
    try:
        if engine == "sqlite":
            cur.execute("PRAGMA table_info(%s)" % user_db_quote_ident(engine, table))
            rows = cur.fetchall()
            return [{"name": r[1], "type": (r[2] or "TEXT").upper(),
                     "nullable": not bool(r[3]), "primaryKey": bool(r[5])} for r in rows]
        if engine == "postgres":
            cur.execute(
                "SELECT c.column_name, c.data_type, c.is_nullable, "
                "  EXISTS(SELECT 1 FROM information_schema.table_constraints tc "
                "         JOIN information_schema.key_column_usage kcu "
                "           ON tc.constraint_name = kcu.constraint_name "
                "         WHERE tc.table_name = c.table_name AND tc.constraint_type = 'PRIMARY KEY' "
                "           AND kcu.column_name = c.column_name) AS is_pk "
                "FROM information_schema.columns c WHERE c.table_name = %s ORDER BY c.ordinal_position",
                (table,))
            rows = cur.fetchall()
            return [{"name": r[0], "type": str(r[1]).upper(), "nullable": r[2] == "YES", "primaryKey": bool(r[3])} for r in rows]
        if engine == "mysql":
            cur.execute(
                "SELECT column_name, data_type, is_nullable, column_key "
                "FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = %s "
                "ORDER BY ordinal_position", (table,))
            rows = cur.fetchall()
            return [{"name": r[0], "type": str(r[1]).upper(), "nullable": r[2] == "YES", "primaryKey": r[3] == "PRI"} for r in rows]
        raise UserDBError("Unsupported database engine: %r" % (engine,))
    finally:
        cur.close()


def db_connection_public(row):
    """Strips the password out of a stored connection's config before it
    is ever serialized back to the browser — the one thing every route
    that can return a connection row (list, single, even the response
    right after a save) must remember to call, so a plain `SELECT *`
    handed straight to _json() never becomes the leak."""
    try:
        cfg = json.loads(row.get("config") or "{}")
    except (TypeError, ValueError):
        cfg = {}
    masked = dict(cfg)
    if masked.get("password"):
        masked["password"] = "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022"
        masked["hasPassword"] = True
    out = {k: v for k, v in row.items() if k != "config"}
    out["config"] = masked
    return out


# ---- fake data generation --------------------------------------------- #
# Small, self-contained word lists rather than a third-party "Faker"-style
# dependency — this needs to work with nothing installed beyond Python
# itself, the same stdlib-only principle the rest of this server already
# follows throughout.
_FAKE_FIRST_NAMES = ["An","Bao","Chi","Dung","Giang","Hoa","Khanh","Linh","Minh","Nam",
    "Phong","Quyen","Son","Thao","Trang","Tuan","Van","Yen","Alex","Emma","Liam","Olivia",
    "Noah","Ava","Ethan","Sophia","Mason","Isabella","Lucas","Mia"]
_FAKE_LAST_NAMES = ["Nguyen","Tran","Le","Pham","Hoang","Huynh","Vu","Vo","Dang","Bui",
    "Smith","Johnson","Brown","Davis","Miller","Wilson","Moore","Taylor"]
_FAKE_DOMAINS = ["example.com","mail.com","test.dev","demo.io","sample.org","inbox.net"]
_FAKE_CITIES = ["Ha Noi","Ho Chi Minh City","Da Nang","Hai Phong","Can Tho","New York",
    "London","Tokyo","Singapore","Sydney","Berlin","Toronto"]
_FAKE_STREETS = ["Main St","Le Loi","Nguyen Hue","Tran Phu","Park Ave","Oak St",
    "Maple Ave","2nd St","High St","Elm St"]
_FAKE_COMPANY_WORDS = ["Global","Prime","Nova","Peak","Bright","Swift","Core","Meta",
    "Vertex","Blue","Sunrise","North","Union","Alpha","Zenith"]
_FAKE_COMPANY_SUFFIX = ["Inc","LLC","Ltd","Co","Group","Solutions","Studio"]
_FAKE_LOREM_WORDS = ("lorem ipsum dolor sit amet consectetur adipiscing elit sed do "
    "eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam "
    "quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat").split()


def _fake_rand_from(rng, seq):
    return seq[rng.randrange(len(seq))]


def _fake_words(rng, n):
    return " ".join(_fake_rand_from(rng, _FAKE_LOREM_WORDS) for _ in range(n))


def fake_generate_value(generator, options, row_index, rng):
    """Produces ONE value for one cell. row_index is only actually used by
    the 'sequence' generator (an incrementing counter); every other
    generator draws fresh randomness from rng each call, which is seeded
    once per whole preview/insert request so the exact same generator+
    options combination reproduces the same-shaped data run to run without
    literally caching values.
    """
    options = options or {}
    g = generator or "word"
    if g == "null":
        return None
    if g == "first_name":
        return _fake_rand_from(rng, _FAKE_FIRST_NAMES)
    if g == "last_name":
        return _fake_rand_from(rng, _FAKE_LAST_NAMES)
    if g == "full_name":
        return _fake_rand_from(rng, _FAKE_FIRST_NAMES) + " " + _fake_rand_from(rng, _FAKE_LAST_NAMES)
    if g == "email":
        base = (_fake_rand_from(rng, _FAKE_FIRST_NAMES) + "." + _fake_rand_from(rng, _FAKE_LAST_NAMES)).lower()
        return "%s%d@%s" % (base, rng.randrange(1, 999), _fake_rand_from(rng, _FAKE_DOMAINS))
    if g == "phone":
        return "0" + "".join(str(rng.randrange(0, 10)) for _ in range(9))
    if g == "company":
        return _fake_rand_from(rng, _FAKE_COMPANY_WORDS) + " " + _fake_rand_from(rng, _FAKE_COMPANY_SUFFIX)
    if g == "address":
        return "%d %s" % (rng.randrange(1, 999), _fake_rand_from(rng, _FAKE_STREETS))
    if g == "city":
        return _fake_rand_from(rng, _FAKE_CITIES)
    if g == "uuid":
        return str(uuid.uuid4())
    if g == "boolean":
        return rng.random() < 0.5
    if g == "integer":
        lo = int(options.get("min", 1)); hi = int(options.get("max", 1000))
        if hi < lo:
            lo, hi = hi, lo
        return rng.randint(lo, hi)
    if g == "float":
        lo = float(options.get("min", 0)); hi = float(options.get("max", 1000))
        if hi < lo:
            lo, hi = hi, lo
        decimals = int(options.get("decimals", 2))
        return round(rng.uniform(lo, hi), max(0, decimals))
    if g == "date":
        start = options.get("start") or "2020-01-01"
        end = options.get("end") or now_iso()[:10]
        try:
            d0 = datetime.strptime(start[:10], "%Y-%m-%d")
            d1 = datetime.strptime(end[:10], "%Y-%m-%d")
        except ValueError:
            d0, d1 = datetime(2020, 1, 1), datetime.now()
        if d1 < d0:
            d0, d1 = d1, d0
        span = max(0, (d1 - d0).days)
        return (d0 + timedelta(days=rng.randrange(span + 1))).strftime("%Y-%m-%d")
    if g == "datetime":
        start = options.get("start") or "2020-01-01"
        end = options.get("end") or now_iso()[:10]
        try:
            d0 = datetime.strptime(start[:10], "%Y-%m-%d")
            d1 = datetime.strptime(end[:10], "%Y-%m-%d")
        except ValueError:
            d0, d1 = datetime(2020, 1, 1), datetime.now()
        if d1 < d0:
            d0, d1 = d1, d0
        span_seconds = max(0, int((d1 - d0).total_seconds()))
        return (d0 + timedelta(seconds=rng.randrange(span_seconds + 1))).strftime("%Y-%m-%d %H:%M:%S")
    if g == "word":
        return _fake_rand_from(rng, _FAKE_LOREM_WORDS)
    if g == "sentence":
        n = rng.randrange(6, 12)
        words = _fake_words(rng, n)
        return words[:1].upper() + words[1:] + "."
    if g == "paragraph":
        return ". ".join(_fake_words(rng, rng.randrange(6, 12)) for _ in range(rng.randrange(2, 4))) + "."
    if g == "enum":
        values = options.get("values")
        choices = [v.strip() for v in str(values or "").split(",") if v.strip()]
        if not choices:
            return None
        return _fake_rand_from(rng, choices)
    if g == "constant":
        return options.get("value", "")
    if g == "sequence":
        start = int(options.get("start", 1))
        return start + row_index
    # Unknown generator id — fall back to a plain word rather than raising,
    # so a stale/renamed generator id saved from an older UI state degrades
    # gracefully instead of failing the whole batch.
    return _fake_rand_from(rng, _FAKE_LOREM_WORDS)


def fake_auto_detect_generator(column):
    """Picks a sensible default generator from a column's own name and SQL
    type — purely a starting suggestion the UI shows pre-selected per
    column; the person generating data can always override any of them
    before previewing or inserting."""
    name = str(column.get("name") or "").lower()
    sql_type = str(column.get("type") or "").upper()
    if column.get("primaryKey") and ("INT" in sql_type or sql_type in ("SERIAL", "BIGSERIAL")):
        return "sequence", {"start": 1}
    if "email" in name:
        return "email", {}
    if "phone" in name or "mobile" in name:
        return "phone", {}
    if name in ("name", "full_name", "fullname", "customer_name") or name.endswith("_name") and "user" not in name:
        return "full_name", {}
    if "first_name" in name or name == "firstname":
        return "first_name", {}
    if "last_name" in name or name == "lastname":
        return "last_name", {}
    if "company" in name:
        return "company", {}
    if "address" in name:
        return "address", {}
    if "city" in name:
        return "city", {}
    if name == "id" or name.endswith("_id") or "uuid" in name:
        if "UUID" in sql_type or "CHAR" in sql_type or "TEXT" in sql_type:
            return "uuid", {}
        return "integer", {"min": 1, "max": 100000}
    if "description" in name or "note" in name or "comment" in name or "bio" in name:
        return "sentence", {}
    if "BOOL" in sql_type:
        return "boolean", {}
    if "TIMESTAMP" in sql_type or "DATETIME" in sql_type:
        return "datetime", {}
    if sql_type == "DATE" or "date" in name:
        return "date", {}
    if "INT" in sql_type or sql_type in ("SERIAL", "BIGSERIAL", "NUMBER"):
        return "integer", {"min": 1, "max": 1000}
    if any(t in sql_type for t in ("FLOAT", "REAL", "DOUBLE", "DECIMAL", "NUMERIC")):
        return "float", {"min": 0, "max": 1000, "decimals": 2}
    return "word", {}


def _knowledge_vault_dir(user_id):
    safe = re.sub(r"[^A-Za-z0-9_.-]+", "_", str(user_id or "unknown"))
    path = os.path.join(HERE, "knowledge_vault", safe)
    os.makedirs(path, exist_ok=True)
    return path


def _knowledge_note_slug(title, nid):
    base = re.sub(r"[^A-Za-z0-9._-]+", "-", str(title or "note").strip()).strip("-._") or "note"
    return "%s--%s.md" % (base[:100], str(nid)[:12])


def _knowledge_write_md(user_id, note):
    root = _knowledge_vault_dir(user_id)
    type_name = str(note.get("type") or "document")
    folder_map = {
        "document": "Documents", "concept": "Concepts", "idea": "Ideas",
        "business_rule": "Business-Rules", "incident": "Incidents", "project": "Projects"
    }
    folder = os.path.join(root, folder_map.get(type_name, "Documents"))
    os.makedirs(folder, exist_ok=True)
    nid = str(note.get("id") or "")
    # A note rename/type change must not leave an obsolete .md file behind.
    if nid:
        suffix = "--%s.md" % nid[:12]
        for base, _dirs, names in os.walk(root):
            for name in names:
                if name.endswith(suffix):
                    try:
                        os.remove(os.path.join(base, name))
                    except OSError:
                        pass
    path = os.path.join(folder, _knowledge_note_slug(note.get("title"), nid))
    tags = note.get("tags") or []
    lines = ["---", "id: %s" % note.get("id"), "type: %s" % type_name,
             "title: %s" % str(note.get("title") or "").replace("\n", " "),
             "tags: [%s]" % ", ".join('"%s"' % str(x).replace('"', '\\"') for x in tags), "---", "", str(note.get("body") or "")]
    Path(path).write_text("\n".join(lines), encoding="utf-8")
    return path


# Knowledge Sync/Canvas lifecycle state is intentionally process-local for the
# in-process HTTP server: one user cannot start multiple concurrent vault imports.
# Persistence still remains the source of truth for notes/canvases/tombstones.
_KNOWLEDGE_SYNC_LOCK = threading.RLock()
_KNOWLEDGE_SYNCING = set()

def _knowledge_note_md_candidates(user_id, nid):
    root = _knowledge_vault_dir(user_id)
    suffix = "--%s.md" % str(nid)[:12]
    out = []
    if os.path.isdir(root):
        for base, _dirs, names in os.walk(root):
            for name in names:
                if name.lower().endswith(suffix.lower()):
                    out.append(os.path.join(base, name))
    return out

def _knowledge_delete_md(user_id, nid):
    for path in _knowledge_note_md_candidates(user_id, nid):
        try:
            os.remove(path)
        except OSError:
            pass

def _knowledge_content_hash(body, title, ntype, tags):
    payload = {"title": title or "", "type": ntype or "document",
               "body": body or "", "tags": tags or []}
    return hashlib.sha256(json.dumps(payload, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()

HTTP_KEEPALIVE = os.environ.get("API_WORKSPACE_HTTP_KEEPALIVE", "1").strip().lower() not in ("0", "false", "no", "off")
HTTP_KEEPALIVE_IDLE_SECONDS = float(os.environ.get("API_WORKSPACE_HTTP_IDLE_TIMEOUT", "75") or 75)
HTTP_DRAIN_LIMIT = 1024 * 1024          # unread request bodies up to this size are drained, larger ones close
API_GZIP_MIN_BYTES = 32 * 1024


class Handler(BaseHTTPRequestHandler):
    server_version = "LocalAPIClient/2.0"
    # V109: HTTP/1.1 keep-alive. With HTTP/1.0 every request — ~70 at start-up, every Send poll, every save —
    # opened a new TCP connection and a new server thread. Safety rules that make reuse correct for every
    # route without touching them: a response sent without Content-Length is marked "Connection: close"
    # (end_headers), and a request body the route never read is drained (or the connection closed) before
    # the next request is parsed (handle_one_request). API_WORKSPACE_HTTP_KEEPALIVE=0 restores HTTP/1.0.
    protocol_version = "HTTP/1.1" if HTTP_KEEPALIVE else "HTTP/1.0"
    timeout = HTTP_KEEPALIVE_IDLE_SECONDS if HTTP_KEEPALIVE else None
    # Headers and body are separate writes; on a reused connection Nagle + delayed ACK could hold the second
    # one back (40 ms on Linux, 200 ms on Windows). TCP_NODELAY sends each write at once.
    disable_nagle_algorithm = True

    def log_message(self, fmt, *args):
        pass

    def handle_one_request(self):
        self._aew_body = None
        self._aew_length_sent = False
        self._aew_status = 0
        super().handle_one_request()
        if self.close_connection or not HTTP_KEEPALIVE:
            return
        headers = getattr(self, "headers", None)
        if headers is None:
            return
        if "chunked" in (headers.get("Transfer-Encoding") or "").lower():
            self.close_connection = True                    # never parsed by this server: do not reuse the socket
            return
        if self._aew_body is None:
            try:
                length = int(headers.get("Content-Length") or 0)
            except (TypeError, ValueError):
                self.close_connection = True
                return
            if length > 0:
                if length > HTTP_DRAIN_LIMIT:
                    self.close_connection = True
                else:
                    try:
                        self.rfile.read(length)
                    except OSError:
                        self.close_connection = True

    def send_response(self, code, message=None):
        self._aew_length_sent = False
        self._aew_status = code
        super().send_response(code, message)

    def send_header(self, keyword, value):
        key = str(keyword).lower()
        if key == "content-length" or (key == "transfer-encoding" and "chunked" in str(value).lower()):
            self._aew_length_sent = True
        super().send_header(keyword, value)

    def end_headers(self):
        # A body whose end is only marked by closing the socket must close it.
        status = getattr(self, "_aew_status", 0) or 0
        if (HTTP_KEEPALIVE and not getattr(self, "_aew_length_sent", False) and not self.close_connection
                and status >= 200 and status not in (204, 304)):
            super().send_header("Connection", "close")
        super().end_headers()

    def _remote_client(self):
        try:
            host = (self.client_address or ("",))[0] or ""
        except Exception:                                       # noqa: BLE001
            return False
        return not (host.startswith("127.") or host in ("::1", "localhost") or host.startswith("::ffff:127."))

    def _json(self, obj, status=200, raw=None):
        ser_started = time.perf_counter()
        payload = raw if raw is not None else json.dumps(obj, default=str).encode("utf-8")   # V114: raw = already JSON
        perf_add("response_serialize_ms", (time.perf_counter() - ser_started) * 1000.0)
        encoding = None
        # V109: a client on another machine (the server listens on the LAN) gets large JSON gzipped (level 1: a
        # 1 MB workspace in ~10 ms, about half the bytes on the wire). Loopback is left alone: it would only add CPU.
        if (len(payload) >= API_GZIP_MIN_BYTES and "gzip" in (self.headers.get("Accept-Encoding") or "").lower()
                and self._remote_client()):
            try:
                packed = gzip.compress(payload, 1)
                if len(packed) < len(payload):
                    payload, encoding = packed, "gzip"
            except Exception:                                   # noqa: BLE001
                pass
        try:
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            if encoding:
                self.send_header("Content-Encoding", encoding)
                self.send_header("Vary", "Accept-Encoding")
            self.send_header("Content-Length", str(len(payload)))
            # Every API response is dynamic — nothing here should ever be reused from
            # a cache. Left unset, a browser can apply its own heuristic freshness to
            # a repeated GET with an identical URL (the polling endpoints hit the same
            # URL over and over whenever nothing new has happened), silently serving a
            # stale response instead of actually asking the server again.
            self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
            if DESKTOP_TOKEN:
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Desktop-Token, X-AEW-Workspace-Owner")
                self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
            self.end_headers()
            self.wfile.write(payload)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            # The other side is already gone — most often a slow custom-provider
            # fetch or similar long call that the browser gave up waiting on and
            # disconnected from before this response was ready. There is nobody
            # left to receive it, so writing it is meaningless; letting the write
            # error propagate would just print an alarming traceback for
            # something that was never actually a server-side failure.
            pass

    def do_OPTIONS(self):
        # Native Tauri assets run on the app protocol while Python listens only
        # on loopback. Explicit CORS/preflight support keeps React assets native
        # without exposing the sidecar beyond its random desktop token.
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Desktop-Token, X-AEW-Workspace-Owner")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
        self.send_header("Access-Control-Max-Age", "600")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _body(self):
        # V109: read once — on a kept-alive connection a second read would wait for the next request's bytes
        cached = getattr(self, "_aew_body", None)
        if cached is not None:
            return cached
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        self._aew_body = body
        return body

    def _read_json(self):
        return json.loads(self._body() or b"{}")

    def _export_variables(self, col):
        """Collection-scope variables for an export (secret values are left out of the file)."""
        try:
            return [{"name": r["name"], "value": r.get("value") or "", "enabled": bool(r.get("enabled", 1)),
                     "secret": bool(r.get("secret"))}
                    for r in store.all("SELECT name, value, enabled, secret FROM variables WHERE scope = 'collection'"
                                       " AND scope_id = ? AND user_id = ? ORDER BY name",
                                       (col.get("id") or "", current_user_id()))]
        except Exception:                                      # noqa: BLE001
            return []

    def _db_route_engine_config(self, data, uid):
        """Shared by /api/db/test, /api/db/fake-preview, and /api/db/fake-
        insert — each accepts EITHER a saved connectionId (the normal case:
        pick a connection already in the list and use it) OR an inline
        engine+config (so "Test connection" works from the connection form
        itself, before the Save button has ever been clicked). Returns
        (engine, config) on success, or (None, error_message) so callers can
        do `if engine is None: return self._json({"ok": False, "error":
        cfg})` in one line rather than duplicating this branch three times.
        """
        cid = data.get("connectionId")
        if cid:
            rows = store.all("SELECT * FROM user_db_connections WHERE id = ? AND user_id = ?", (cid, uid))
            if not rows:
                return None, "No such connection."
            try:
                cfg = json.loads(rows[0].get("config") or "{}")
            except (TypeError, ValueError):
                cfg = {}
            return rows[0]["engine"], cfg
        engine = str(data.get("engine") or "").strip()
        if engine not in ("sqlite", "postgres", "mysql"):
            return None, "engine must be sqlite, postgres, or mysql."
        return engine, (data.get("config") or {})

    # ---- accounts ---------------------------------------------------------- #
    def _cookie(self, name):
        raw = self.headers.get("Cookie") or ""
        for part in raw.split(";"):
            part = part.strip()
            if part.startswith(name + "="):
                return part[len(name) + 1:]
        return None

    def _authenticate(self):
        """Loads the session for this one request onto REQUEST_USER. Called at the
        top of do_GET/do_POST — every other route reads current_user_id() rather
        than touching cookies or sessions itself."""
        REQUEST_USER.user = None
        REQUEST_USER.viewing_as = None
        # one handler object serves every request of a kept-alive connection (the gateway's, shared by people)
        self._studio_refused = False
        self._aew_session = None
        if studio_mode():
            # Iso Studio: the gateway says who it is; this engine has no sign-in of its own
            who = studio_identity(self.headers)
            if who is None:
                return False
            if not who.get("studio"):
                self._studio_refused = True                # a Draw-only account (guest of a shared diagram…)
                return False
            u = studio_user(who)
            self._aew_session = studio_session(u["id"])
            REQUEST_USER.user = u
            REQUEST_USER.viewing_as = self._aew_session.get("viewing_as")
            return True
        token = self._cookie(SESSION_COOKIE)
        if not token:
            return False
        session = session_for(token)
        if not session:
            return False
        idle = FEATURE_FLAGS.idle_seconds()                # V111: sign out after inactivity
        if idle and time.time() - session.get("last_seen", session.get("created_at", 0)) > idle:
            with SESSIONS_LOCK:
                SESSIONS.pop(token, None)
            return False
        self._aew_session = session
        rows = store.all("SELECT * FROM users WHERE id = ? AND enabled = 1", (session["user_id"],))
        if not rows:
            return False
        REQUEST_USER.user = rows[0]
        REQUEST_USER.viewing_as = session.get("viewing_as")
        return True

    def _system_gate(self, method, route):
        """V111: maintenance (503) and read-only mode (423) for regular users. True when it answered."""
        if not (route.startswith("/api/") or route.startswith("/mock/")):
            return False
        hit = FEATURE_FLAGS.system_gate(method, route, current_user(), peek_json=self._read_json)
        if hit is None:
            return False
        self._json(hit[1], hit[0])
        return True

    def _feature_gate(self, method, route):
        """V110: answer 403 for a route of a feature an administrator switched off. True when it answered."""
        if not (route.startswith("/api/") or route.startswith("/mock/")):
            return False
        hit = FEATURE_FLAGS.blocked(method, route, current_user(), peek_json=self._read_json)
        if hit is None:
            return False
        self._json({"ok": False, "featureDisabled": hit["key"], "feature": hit["label"],
                    "error": "\u201c%s\u201d has been turned off by an administrator." % hit["label"]}, 403)
        return True

    def _require_session(self, route):
        """True if the request may proceed. Sends the 401/login response itself
        when it may not, so callers just return after a falsy result."""
        if RESTART_REQUIRED and route.startswith("/api/") and route not in ("/api/ping", "/api/product/health"):
            self._json({"ok": False, "error": "Workspace was restored and the engine must restart before further changes."}, 503)
            return False
        if DESKTOP_TOKEN and (route.startswith("/api/") or route.startswith("/mock/")):
            supplied = self.headers.get("X-Desktop-Token") or ""
            if not supplied or not secrets.compare_digest(supplied, DESKTOP_TOKEN):
                self._json({"ok": False, "error": "Desktop engine token is missing or invalid."}, 403)
                return False
            # The commercial desktop product is a single-user local application.
            # The random per-launch native token is the trust boundary between
            # bundled React and the loopback sidecar, so no cross-origin browser
            # cookie/login session is required. Keep the existing account model
            # for browser/dev mode and use the first enabled owner locally.
            rows = store.all("SELECT * FROM users WHERE enabled = 1 ORDER BY CASE WHEN role='admin' THEN 0 ELSE 1 END, created_at LIMIT 1") if store else []
            if rows:
                REQUEST_USER.user = rows[0]
                REQUEST_USER.viewing_as = None
                return True
        if (route_is_public(route)
                or route.startswith("/assets/")
                or route.startswith("/ui/assets/")
                or is_frontend_root_asset(route)):
            return True
        if self._authenticate():
            sess = getattr(self, "_aew_session", None)
            if sess is not None and not route.startswith(SYSTEM_SETTINGS.BACKGROUND_ROUTES):
                sess["last_seen"] = time.time()            # V111: activity (automatic polls do not count)
            return True
        if route in ("/", "/index.html", "/classic", "/classic/", "/ui", "/ui/"):
            html = LOGIN_PAGE_HTML.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store, must-revalidate")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return False
        if getattr(self, "_studio_refused", False):
            self._json({"ok": False, "error": "This account can use the Draw module only. Ask an administrator for access to the API module.",
                        "drawOnly": True}, 403)
            return False
        self._json({"ok": False, "error": "Not signed in.", "authRequired": True}, 401)
        return False

    # ---- GET ------------------------------------------------------------- #
    def serve_mock(self, path):
        """Answer from a stored mock so a front end can develop against this app."""
        clean = path.split("?")[0]
        down = FEATURE_FLAGS.system_gate(self.command, "/mock/" + clean, None)   # V111: maintenance
        if down is not None:
            return self._json(down[1], down[0])
        hit = FEATURE_FLAGS.blocked(self.command, "/mock/" + clean, None)      # V110: Mock server switched off
        if hit is not None:
            return self._json({"ok": False, "featureDisabled": hit["key"], "feature": hit["label"],
                               "error": "The mock server has been turned off by an administrator."}, 403)
        rows = store.all("SELECT * FROM mocks WHERE enabled = 1 AND method = ? AND path = ?",
                         (self.command, clean))
        if not rows:
            rows = store.all("SELECT * FROM mocks WHERE enabled = 1 AND path = ?", (clean,))
        if not rows:
            available = store.all("SELECT method, path FROM mocks WHERE enabled = 1")
            return self._json({"error": "No mock for %s /%s" % (self.command, clean),
                               "available": ["%s /%s" % (m["method"], m["path"])
                                             for m in available]}, 404)
        mock = rows[0]
        if mock["delay_ms"]:
            time.sleep(min(10_000, mock["delay_ms"]) / 1000.0)
        store.run("UPDATE mocks SET hits = hits + 1 WHERE id = ?", (mock["id"],))
        body = (mock["body"] or "").encode("utf-8")
        self.send_response(mock["status"] or 200)
        for key, value in json.loads(mock["headers"] or "{}").items():
            self.send_header(key, value)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _mock_only(self):
        path = urllib.parse.urlparse(self.path).path
        if path.startswith("/mock/"):
            self._body()                                   # drain the request body
            return self.serve_mock(path[len("/mock/"):])
        self.send_error(404)

    def do_PUT(self):
        try:
            self._mock_only()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            pass

    def do_DELETE(self):
        try:
            parsed = urllib.parse.urlparse(self.path)
            route = parsed.path
            qs = urllib.parse.parse_qs(parsed.query)
            # V108: DELETE never authenticated — REQUEST_USER is per-thread, so uid was None (nothing deleted) or,
            # on a reused worker thread, whoever that thread served last.
            REQUEST_USER.user = None
            REQUEST_USER.viewing_as = None
            if not self._require_session(route):
                return
            if self._system_gate("DELETE", route) or self._feature_gate("DELETE", route):   # V111 / V110
                return
            uid = current_user_id()
            if route.startswith("/api/") and is_viewing_as():       # V108: viewing is read-only for DELETE too
                return self._json({"ok": False, "error": "Read-only — you are viewing another user's data."}, 403)
            if route.startswith("/api/") and stale_workspace_write(self, route):
                return self._json({"ok": False, "stale": True,
                                   "error": "This page belongs to another workspace (user switched) — not deleted."}, 409)

            if route == "/api/history":
                # History is user-scoped. Optionally clear collection-run history too,
                # matching the single History sidebar shown by the client.
                if str((qs.get("includeRuns") or [""])[0]).lower() in ("1", "true", "yes"):
                    run_rows = store.all("SELECT id FROM runs WHERE user_id = ?", (uid,))
                    for row in run_rows:
                        store.run("DELETE FROM run_items WHERE run_id = ? AND user_id = ?", (row["id"], uid))
                    store.run("DELETE FROM runs WHERE user_id = ?", (uid,))
                store.run("DELETE FROM history WHERE user_id = ?", (uid,))
                return self._json({"ok": True})

            if route.startswith("/api/history/"):
                hid = route.rsplit("/", 1)[-1]
                rows = store.all("SELECT id FROM history WHERE id = ? AND user_id = ?", (hid, uid))
                if not rows:
                    return self._json({"ok": False, "error": "That history entry is gone."}, 404)
                store.run("DELETE FROM history WHERE id = ? AND user_id = ?", (hid, uid))
                return self._json({"ok": True})

            if route.startswith("/api/runs/"):
                run_id = route.rsplit("/", 1)[-1]
                rows = store.all("SELECT id FROM runs WHERE id = ? AND user_id = ?", (run_id, uid))
                if not rows:
                    return self._json({"ok": False, "error": "That run is gone."}, 404)
                store.run("DELETE FROM run_items WHERE run_id = ? AND user_id = ?", (run_id, uid))
                store.run("DELETE FROM runs WHERE id = ? AND user_id = ?", (run_id, uid))
                return self._json({"ok": True})

            self._mock_only()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            pass
        except Exception as exc:
            traceback.print_exc()
            try:
                self._json({"ok": False, "error": str(exc) or exc.__class__.__name__}, 500)
            except Exception:
                pass

    def do_PATCH(self):
        try:
            self._mock_only()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            pass

    def _send_static(self, body, ctype, cache_control, asset=None, etag=None):
        """Send one static file, gzipped when the client accepts it."""
        if etag:
            # V109: revalidation — the browser already has this exact file
            match = self.headers.get("If-None-Match") or ""
            if match and (match.strip() == "*" or etag in [m.strip() for m in match.split(",")]):
                self.send_response(304)
                self.send_header("Cache-Control", cache_control)
                self.send_header("ETag", etag)
                self.send_header("Vary", "Accept-Encoding")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return None
        packed = None
        if "gzip" in (self.headers.get("Accept-Encoding") or "").lower():
            key = None
            if asset:
                try:
                    st = os.stat(asset)
                    key = (asset, st.st_mtime_ns, st.st_size)
                except OSError:
                    key = None
            packed = static_gzip(body, ctype, key)
        payload = packed if packed else body
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", cache_control)
        self.send_header("Vary", "Accept-Encoding")
        if etag:
            self.send_header("ETag", etag)
        if packed:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        return self.wfile.write(payload)

    def do_GET(self):
        perf_start("GET", urllib.parse.urlparse(self.path).path)
        # A slow route can outlive the browser connection. Socket disconnects are
        # expected, but application exceptions must never result in an empty HTTP
        # response: the React client needs a structured error so one broken feature
        # cannot strand the whole panel in a loading state.
        try:
            self._do_GET_inner()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            pass
        except Exception as exc:
            traceback.print_exc()
            try:
                self._json({"ok": False, "error": str(exc) or exc.__class__.__name__}, 500)
            except Exception:
                pass
        finally:
            perf_finish()

    def _do_GET_inner(self):
        path = urllib.parse.urlparse(self.path)
        route, qs = path.path, urllib.parse.parse_qs(path.query)
        ok = self._require_session(route)
        # Logged either way, success or not — a string of failed attempts from an
        # address is exactly the kind of thing worth being able to see, now that
        # the process listens on the real network and not just this machine.
        u = current_user()
        if route != "/api/feature-flags/watch":          # V110: a held long-poll per open page, not worth a log row
            record_access(self.client_address[0], "GET", route, u["username"] if u else None)
        if not ok:
            return

        # V109: static files first. They used to fall through ~40 route checks — including building an
        # EngineeringService — before reaching the file server at the end of this method; a page load is ~70 of them.
        if route.startswith("/assets/") or route.startswith("/ui/assets/") or is_frontend_root_asset(route):
            _r = _routes.misc.get_2(self, route, os.path.join(HERE, "frontend-dist"))
            if _r is not _routes.NOT_HANDLED:
                return _r
        if route.startswith("/invite/"):                 # V113: the page an invited person opens
            html = INVITE_PAGE_HTML.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store, must-revalidate")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return
        if route.startswith("/api/feature-flags") or route == "/api/admin/feature-flags":   # V110
            _r = _routes.featureflags.get_1(self, route, qs)
            if _r is not _routes.NOT_HANDLED:
                return _r
        if self._system_gate("GET", route):                # V111: maintenance
            return None
        if self._feature_gate("GET", route):               # V110: a switched-off feature's API
            return None
        if route.startswith("/api/send/job/"):              # V109: the Send poll, answered without the route chain
            _r = _routes.send.get_1(self, route)
            if _r is not _routes.NOT_HANDLED:
                return _r

        _r = _routes.system.get_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.licensing.get_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.system.get_2(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.licensing.get_2(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.system.get_3(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r

        engineering = EngineeringService(store).get(route, qs, current_user_id())
        if engineering is not None:
            payload, status = engineering
            return self._json(payload, status)

        _r = _routes.send.get_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.accounts.get_1(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.ai.get_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.system.get_4(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r
        _r = _routes.workspace.get_1(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r
        _r = _routes.send.get_2(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r
        _r = _routes.system.get_5(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.workspace.get_2(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.search.get_1(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.monitoring.get_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.workspace.get_3(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.monitoring.get_2(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r

        # ---- workflow action/read APIs ------------------------------------ #
        if (route.startswith("/api/flows/") and route != "/api/flows"
                and route not in ("/api/flows/debug/replay", "/api/flows/debug/resume")):
            parts = [x for x in route.split("/") if x]
            # /api/flows/{flow_id}
            if len(parts) == 3:
                fid = parts[2]
                row = flow_owned_row(fid, current_user_id())
                if not row:
                    return self._json({"ok": False, "error": "Workflow not found."}, 404)
                return self._json({"ok": True, "data": flow_decode_row(row)})
            # /api/flows/{flow_id}/export
            if len(parts) == 4 and parts[3] == "export":
                fid = parts[2]
                uid = current_user_id()
                row = flow_owned_row(fid, uid)
                if not row:
                    return self._json({"ok": False, "error": "Workflow not found."}, 404)
                flow = flow_decode_row(row)
                graph = flow.get("graph") or {}
                request_ids = {n.get("requestId") for n in (graph.get("nodes") or [])
                               if isinstance(n, dict) and n.get("type") == "request" and n.get("requestId")}
                requests = []
                for rid in request_ids:
                    req_rows = store.all("SELECT id, name, spec FROM requests WHERE id = ? AND user_id = ?",
                                         (rid, uid))
                    if not req_rows:
                        continue
                    try:
                        spec = json.loads(req_rows[0]["spec"] or "{}")
                    except (TypeError, ValueError):
                        spec = {}
                    requests.append({"id": req_rows[0]["id"], "name": req_rows[0]["name"], "request": spec})
                return self._json({"ok": True, "data": {
                    "format": "api-client-workflow", "version": 1,
                    "exportedAt": now_iso(), "workflow": flow, "requests": requests
                }})

        _r = _routes.flows.get_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.knowledge.get_1(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.system.get_6(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.workspace.get_4(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.history.get_1(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.workspace.get_5(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.misc.get_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.history.get_2(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r
        _r = _routes.workspace.get_6(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r
        _r = _routes.history.get_3(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r
        _r = _routes.runs.get_1(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r
        _r = _routes.licensing.get_3(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r
        if route.startswith("/api/run-tasks/"):
            # Long-poll: script tasks of a run, for the browser that started it (see _script_task).
            run_id = route.rsplit("/", 1)[-1]
            uid = current_user_id()
            deadline = time.time() + 8
            while True:
                with RUNS_LOCK:
                    live = RUNS.get(run_id)
                    if not live or live.get("userId") != uid:
                        return self._json({"ok": False, "error": "No such run."}, 404)
                    fresh = [slot for slot in (live.get("tasks") or {}).values() if not slot["claimed"]]
                    for slot in fresh:
                        slot["claimed"] = True
                    status = live["status"]
                    out = {"ok": True, "status": status, "tasks": [slot["task"] for slot in fresh]}
                    if status != "running":
                        out["variables"] = {"environment": live.get("envChanges") or {},
                                            "removed": live.get("envRemoved") or []}
                        out["options"] = live.get("options")
                if fresh or status != "running" or time.time() > deadline:
                    return self._json(out)
                time.sleep(0.03)
        _r = _routes.runs.get_2(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r
        _r = _routes.workspace.get_7(self, route, qs)
        if _r is not _routes.NOT_HANDLED:
            return _r
        # The React shell is the primary UI. It mounts the complete feature
        # runtime, so request, workflow, docs, AI and workspace behavior share
        # the same implementation while React owns layout and lifecycle.
        frontend_dir = os.path.join(HERE, "frontend-dist")
        _r = _routes.misc.get_2(self, route, frontend_dir)
        if _r is not _routes.NOT_HANDLED:
            return _r
        self.send_error(404)

    # ---- POST ------------------------------------------------------------ #
    def do_POST(self):
        perf_start("POST", urllib.parse.urlparse(self.path).path)
        # Never convert a backend exception into ERR_EMPTY_RESPONSE. A JSON 500/503
        # keeps the rest of the desktop UI usable and gives the caller something
        # actionable to display.
        try:
            self._do_POST_inner()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            pass
        except Exception as exc:
            traceback.print_exc()
            try:
                self._json({"ok": False, "error": str(exc) or exc.__class__.__name__}, 500)
            except Exception:
                pass
        finally:
            perf_finish()

    def _do_POST_inner(self):
        route = urllib.parse.urlparse(self.path).path
        ok = self._require_session(route)
        u = current_user()
        record_access(self.client_address[0], "POST", route, u["username"] if u else None)
        if not ok:
            return
        if route in ("/api/admin/feature-flags", "/api/admin/system"):   # V110/V111: works while viewing a user / read-only license
            return _routes.featureflags.post_1(self, route)
        if self._system_gate("POST", route):
            return None
        if self._feature_gate("POST", route):
            return None
        _r = _routes.accounts.post_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        # Entitlements are enforced server-side. Expired licenses never delete
        # workspace data; the product moves to read-only and keeps safety routes.
        if route not in ("/api/login", "/api/logout", "/api/license/activate", "/api/license/deactivate",
                         "/api/license/import",
                         "/api/backups/create", "/api/backups/restore", "/api/diagnostics/export",
                         "/api/recovery/session", "/api/recovery/session/clear",
                         "/api/storage/config", "/api/storage/test", "/api/storage/migrate",
                         "/api/maintenance/retention/run", "/api/maintenance/retention/policy"):
            license_state = license_gate_status()
            if license_state.get("readOnly"):
                return self._json({"ok": False, "error": "License is read-only.", "license": license_state}, 402)

        _r = _routes.workspace.post_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.runs.post_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.history.post_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.system.post_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.licensing.post_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        engineering_prefixes = (
            "/api/engineering/", "/api/oauth/", "/api/cookies", "/api/secrets",
            "/api/contracts/", "/api/testing/", "/api/runner/data/",
            "/api/ai/redact", "/api/debug/", "/api/grpc/",
            "/api/collaboration/", "/api/proto/", "/api/graphql/",
        )
        if route.startswith(engineering_prefixes):
            data = self._read_json()
            engineering = EngineeringService(store).post(route, data, current_user_id())
            if engineering is not None:
                payload, status = engineering
                return self._json(payload, status)

        _r = _routes.accounts.post_2(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.send.post_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.workspace.post_2(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.send.post_2(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.system.post_2(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.workspace.post_3(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.flows.post_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.workspace.post_4(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.monitoring.post_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        # ---- workflow / node action APIs ---------------------------------- #
        # Debug replay/resume are commands, not a ``{flow_id}/{action}``
        # resource. Let their dedicated handlers below resolve the original
        # workflow from the debugger snapshot instead of treating "debug" as
        # a flow id and returning a misleading 404.
        if (route.startswith("/api/flows/") and route != "/api/flows"
                and route not in ("/api/flows/debug/replay", "/api/flows/debug/resume")):
            parts = [x for x in route.split("/") if x]
            uid = current_user_id()
            if len(parts) >= 4:
                fid, action = parts[2], parts[3]
                row = flow_owned_row(fid, uid)
                if not row:
                    return self._json({"ok": False, "error": "Workflow not found."}, 404)
                data = self._read_json()

                if len(parts) == 4 and action == "rename":
                    name = str(data.get("name") or "").strip()
                    if not name:
                        return self._json({"ok": False, "error": "Workflow name is required."}, 400)
                    if len(name) > 200:
                        return self._json({"ok": False, "error": "Workflow name is too long."}, 400)
                    store.upsert("flows", "id", {
                        "id": fid, "user_id": uid, "name": name,
                        "request_ids": row.get("request_ids") or "[]",
                        "settings": row.get("settings") or "{}",
                        "graph": row.get("graph") or "{}",
                        "created_at": row.get("created_at") or now_iso(),
                        "updated_at": now_iso(),
                    })
                    latest = flow_owned_row(fid, uid)
                    return self._json({"ok": True, "data": flow_decode_row(latest)})

                if len(parts) == 4 and action == "duplicate":
                    clone = flow_duplicate_row(row, uid)
                    return self._json({"ok": True, "data": flow_decode_row(clone)})

                if len(parts) == 4 and action == "delete":
                    store.run("DELETE FROM flows WHERE id = ? AND user_id = ?", (fid, uid))
                    return self._json({"ok": True, "id": fid})

                if len(parts) == 4 and action == "add-node":
                    node = data.get("node")
                    if not isinstance(node, dict):
                        return self._json({"ok": False, "error": "A node object is required."}, 400)
                    graph = flow_graph_from_row(row)
                    node = json.loads(json.dumps(node, ensure_ascii=False))
                    node["id"] = "n" + uuid.uuid4().hex[:12]
                    graph["nodes"].append(node)
                    for edge in data.get("edges") or []:
                        if isinstance(edge, dict):
                            edge = json.loads(json.dumps(edge, ensure_ascii=False))
                            if edge.get("to") == "__NEW_NODE__":
                                edge["to"] = node["id"]
                            if edge.get("from") == "__NEW_NODE__":
                                edge["from"] = node["id"]
                            graph["edges"].append(edge)
                    flow_store_graph(row, graph, uid)
                    latest = flow_owned_row(fid, uid)
                    return self._json({"ok": True, "data": flow_decode_row(latest), "node": node})

                if len(parts) == 4 and action == "paste-node":
                    node = data.get("node")
                    if not isinstance(node, dict):
                        return self._json({"ok": False, "error": "A node object is required."}, 400)
                    graph = flow_graph_from_row(row)
                    node = json.loads(json.dumps(node, ensure_ascii=False))
                    node["id"] = "n" + uuid.uuid4().hex[:12]
                    try:
                        node["x"] = float(data.get("x", node.get("x", 0)))
                        node["y"] = float(data.get("y", node.get("y", 0)))
                    except (TypeError, ValueError):
                        return self._json({"ok": False, "error": "Invalid node position."}, 400)
                    graph["nodes"].append(node)
                    flow_store_graph(row, graph, uid)
                    latest = flow_owned_row(fid, uid)
                    return self._json({"ok": True, "data": flow_decode_row(latest), "node": node})

                if len(parts) >= 6 and parts[3] == "nodes":
                    node_id = parts[4]
                    node = None
                    graph = flow_graph_from_row(row)
                    for candidate in graph["nodes"]:
                        if isinstance(candidate, dict) and str(candidate.get("id")) == str(node_id):
                            node = candidate
                            break
                    if node is None:
                        return self._json({"ok": False, "error": "Flow step not found."}, 404)
                    node_action = parts[5]
                    if node_action == "copy":
                        return self._json({"ok": True, "data": {"node": json.loads(json.dumps(node, ensure_ascii=False))}})
                    if node_action == "duplicate":
                        copy = json.loads(json.dumps(node, ensure_ascii=False))
                        copy["id"] = "n" + uuid.uuid4().hex[:12]
                        try:
                            copy["x"] = float(copy.get("x", 0)) + 40
                            copy["y"] = float(copy.get("y", 0)) + 40
                        except (TypeError, ValueError):
                            copy["x"], copy["y"] = 40, 40
                        graph["nodes"].append(copy)
                        flow_store_graph(row, graph, uid)
                        latest = flow_owned_row(fid, uid)
                        return self._json({"ok": True, "data": flow_decode_row(latest), "node": copy})
                    if node_action == "delete":
                        graph["nodes"] = [n for n in graph["nodes"] if not (isinstance(n, dict) and str(n.get("id")) == str(node_id))]
                        graph["edges"] = [e for e in graph["edges"] if not (isinstance(e, dict) and
                                         (str(e.get("from")) == str(node_id) or str(e.get("to")) == str(node_id)))]
                        flow_store_graph(row, graph, uid)
                        latest = flow_owned_row(fid, uid)
                        return self._json({"ok": True, "data": flow_decode_row(latest)})
                    if node_action == "update":
                        allowed = ("enabled", "color", "pauseHere", "timeoutMs", "retries", "note", "envOverride")
                        for key in allowed:
                            if key in data:
                                node[key] = data[key]
                        flow_store_graph(row, graph, uid)
                        latest = flow_owned_row(fid, uid)
                        return self._json({"ok": True, "data": flow_decode_row(latest), "node": node})
                    return self._json({"ok": False, "error": "Unsupported flow step action."}, 400)

                return self._json({"ok": False, "error": "Unsupported workflow action."}, 400)

        _r = _routes.flows.post_2(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.knowledge.post_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.system.post_3(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.flows.post_3(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.monitoring.post_2(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.ai.post_1(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        _r = _routes.runs.post_2(self, route)
        if _r is not _routes.NOT_HANDLED:
            return _r

        self.send_error(404)


def lan_address():
    """Best-effort local network IP, for telling the person what to give a
    colleague on the same network — opening a UDP socket to a public address
    never actually sends a packet, it just makes the OS pick which of the
    machine's own network interfaces would be used, which is exactly the
    address other machines on that network could reach this one on."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
        finally:
            s.close()
    except OSError:
        return None


def cli_write_report(path, collection, run_id, items):
    """Write JSON, JUnit XML or self-contained HTML for CI artifact upload."""
    if not path:
        return
    target = Path(path).expanduser().resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    failed = [x for x in items if x.get("error") or not (200 <= int(x.get("status") or 0) < 400)]
    payload = {"collection": collection, "runId": run_id, "total": len(items),
               "passed": len(items) - len(failed), "failed": len(failed), "items": items}
    suffix = target.suffix.lower()
    if suffix == ".xml":
        import xml.sax.saxutils as sx
        cases = []
        for item in items:
            name = sx.escape(str(item.get("name") or item.get("url") or "request"))
            seconds = max(0, int(item.get("time") or 0)) / 1000.0
            bad = item.get("error") or not (200 <= int(item.get("status") or 0) < 400)
            failure = ("<failure message=\"%s\"/>" % sx.quoteattr(str(item.get("error") or "HTTP %s" % item.get("status")))[1:-1]) if bad else ""
            cases.append('<testcase classname="%s" name="%s" time="%.3f">%s</testcase>' % (sx.escape(collection), name, seconds, failure))
        text = '<?xml version="1.0" encoding="UTF-8"?><testsuite name="%s" tests="%d" failures="%d">%s</testsuite>' % (sx.escape(collection), len(items), len(failed), "".join(cases))
    elif suffix in (".html", ".htm"):
        rows = "".join("<tr><td>%s</td><td>%s</td><td>%s</td><td>%sms</td><td>%s</td></tr>" % tuple(
            re.sub(r"[<>&]", lambda m: {"<":"&lt;",">":"&gt;","&":"&amp;"}[m.group()], str(v))
            for v in (x.get("name"), x.get("method"), x.get("status") or "ERR", x.get("time") or 0, x.get("error") or "Passed")) for x in items)
        text = "<!doctype html><meta charset=utf-8><title>API run report</title><style>body{font:14px system-ui;background:#10131c;color:#e8ecf6;padding:32px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #30394d;padding:9px;text-align:left}th{background:#1a2030}</style><h1>%s</h1><p>%d passed · %d failed</p><table><thead><tr><th>Request</th><th>Method</th><th>Status</th><th>Time</th><th>Result</th></tr></thead><tbody>%s</tbody></table>" % (collection, len(items)-len(failed), len(failed), rows)
    else:
        text = json.dumps(payload, ensure_ascii=False, indent=2, default=str)
    target.write_text(text, encoding="utf-8")
    print("Report: %s" % target)


def cli_run():
    """python app.py --run "<collection>" [--user NAME] [--iterations N] [--delay MS]
    [--retries N] [--stop-on-failure] [--parallel N]

    Headless collection run for terminals and CI pipelines — the same execution
    machinery the Runner and Monitors use, against the same database the app is
    configured with. Exits 0 when every call passed, 1 otherwise, so build
    scripts can gate on it."""
    rows = None
    uname = arg("--user")
    if uname:
        rows = store.all("SELECT id FROM users WHERE lower(username) = ?",
                         (uname.lower(),))
        if not rows:
            print("No account named '%s'." % uname)
            return 1
    else:
        rows = store.all("SELECT id FROM users ORDER BY created_at LIMIT 1")
        if not rows:
            print("No accounts exist yet — create one first or pass --user NAME.")
            return 1
    uid = rows[0]["id"]

    target = arg("--run") or ""
    col = store.all("SELECT id, name FROM collections WHERE user_id = ? AND lower(name) = ?",
                    (uid, target.lower()))
    if not col:
        col = store.all("SELECT id, name FROM collections WHERE user_id = ? AND id = ?",
                        (uid, target))
    if not col:
        have = store.all("SELECT name FROM collections WHERE user_id = ? ORDER BY name", (uid,))
        print("No collection named '%s'. Available: %s"
              % (target, ", ".join(c["name"] for c in have) or "(none)"))
        return 1
    cid, cname = col[0]["id"], col[0]["name"]
    tree = store.load_collection(cid, uid)

    items = []
    def walk(nodes):
        for it in nodes or []:
            if it.get("folder"):
                walk(it.get("items"))
            else:
                items.append(it)
    walk(tree.get("items"))
    if not items:
        print("Collection '%s' has no requests." % cname)
        return 1

    only = arg("--only")
    if only:
        wanted = [s.strip().lower() for s in only.split(",") if s.strip()]
        items = [it for it in items if (it.get("name") or "").lower() in wanted]
        if not items:
            print("--only matched none of the requests in '%s'." % cname)
            return 1

    cfg = {"name": cname, "collectionId": cid, "iterations": max(1, int(arg("--iterations") or 1)),
           "delayMs": max(0, int(arg("--delay") or 0)), "retries": max(0, int(arg("--retries") or 0)),
           "stopOnFailure": "--stop-on-failure" in sys.argv,
           "parallel": max(1, min(16, int(arg("--parallel") or 1))),
           "env": variables_for(cid, user_id=uid), "data": None, "source": "cli",
           "userId": uid,
           "requests": [monitor_spec(it, uid) for it in items]}
    total = cfg["iterations"] * len(items)
    print("Running '%s' — %d iteration(s) x %d request(s) = %d call(s)"
          % (cname, cfg["iterations"], len(items), total))
    run_id, _ = start_run(cfg, store)
    state = RUNS[run_id]
    while state["status"] == "running":
        time.sleep(0.25)
    fails = [it for it in state["items"]
             if it.get("error") or not (200 <= (it.get("status") or 0) < 400)]
    print("-" * 62)
    elapsed_ms = sum(int(it.get("time") or 0) for it in state["items"])
    print("%d/%d passed in %.1fs" % (state["done"] - len(fails), state["done"], elapsed_ms / 1000.0))
    for it in fails:
        print("  FAIL %-6s %-5s %5sms  %s" % (it.get("method"), it.get("status"),
                                              it.get("time"), it.get("url")))
        if it.get("error"):
            print("       %s" % str(it["error"]).strip().splitlines()[0])
    cli_write_report(arg("--report"), cname, run_id, state["items"])
    return 1 if fails else 0


def main():
    global store
    if not os.path.exists(UI_FILE):
        print("Put postman-clone.html in the same folder as app.py, then run this again.")
        return

    # Recovery/diagnostic commands intentionally run before Store construction so
    # they still work when database initialization or a migration is what failed.
    if "--backup-now" in sys.argv:
        from .services.backup import BackupService
        print(json.dumps({"ok": True, "backup": BackupService(APP_PATHS).create("manual")}))
        return
    if "--restore-latest-backup" in sys.argv:
        from .services.backup import BackupService
        service = BackupService(APP_PATHS); items = service.list()
        if not items:
            raise RuntimeError("No workspace backups are available")
        print(json.dumps({"ok": True, "result": service.restore(items[0]["path"])}))
        return
    if "--diagnostics-now" in sys.argv:
        from .services.diagnostics import DiagnosticsService
        print(json.dumps({"ok": True, "diagnostic": DiagnosticsService(APP_PATHS, "1.0.0").export(None, runtime=_request_capacity_snapshot())}))
        return

    # Connection probe is intentionally side-effect free: do not construct Store,
    # run schema migrations, or bootstrap users just to test credentials.
    if "--storage-probe" in sys.argv:
        if FORCE_SQLITE:
            import sqlite3
            conn = sqlite3.connect(SQLITE_FILE)
            conn.execute("SELECT 1").fetchone()
            conn.close()
            print(json.dumps({"ok": True, "storage": "sqlite"}))
            return
        driver = None
        try:
            import psycopg as driver  # type: ignore[import-not-found]
        except ImportError:
            try:
                import psycopg2 as driver  # type: ignore[import-not-found]
            except ImportError as exc:
                raise RuntimeError('No PostgreSQL driver found. Install "psycopg[binary]".') from exc
        conn = driver.connect(DSN)
        cur = conn.cursor()
        cur.execute("SELECT 1")
        cur.fetchone()
        cur.close()
        conn.close()
        print(json.dumps({"ok": True, "storage": "postgres"}))
        return

    store = Store()
    global RETENTION_SERVICE
    RETENTION_SERVICE = RetentionService(store, APP_PATHS)
    if store.kind == "sqlite":
        try:
            from .services.backup import BackupService
            BackupService(APP_PATHS).ensure_periodic()
        except Exception as exc:
            print("automatic backup warning:", exc)

    migrate_direction = arg("--storage-migrate")
    if migrate_direction:
        if migrate_direction not in ("sqlite-to-postgres", "postgres-to-sqlite"):
            raise RuntimeError("Unsupported storage migration direction: %s" % migrate_direction)
        expected = "postgres" if migrate_direction == "sqlite-to-postgres" else "sqlite"
        if store.kind != expected:
            raise RuntimeError("Migration target did not open as %s (opened %s)" % (expected, store.kind))
        store.migrate_between_engines(force=True)
        print(json.dumps({"ok": True, "direction": migrate_direction, "storage": store.kind}))
        return

    # Headless collection run (see cli_run) — used by the Runner tab's
    # "Automate runs via CLI" panel; exits without ever opening a port.
    if "--run" in sys.argv:
        sys.exit(cli_run())

    # A normal (non-admin) account from the command line, without opening the app
    # first: python app.py --create-user alice:apasswordof8plus
    # Add :admin on the end to create an admin instead of a regular user.
    if "--create-user" in sys.argv:
        spec = arg("--create-user") or ""
        parts = spec.split(":")
        username = (parts[0] if parts else "").strip()
        password = parts[1] if len(parts) > 1 else ""
        role = "admin" if len(parts) > 2 and parts[2].strip().lower() == "admin" else "user"
        if not username or len(password) < 8:
            print('Usage: python app.py --create-user "username:password" [add :admin at the end]')
            print("Password needs to be at least 8 characters.")
            return
        if store.all("SELECT id FROM users WHERE username = ?", (username,)):
            print("A user named '%s' already exists." % username)
            return
        store.run("INSERT INTO users (id, username, password_hash, display_name, role,"
                 " enabled, created_at) VALUES (?,?,?,?,?,?,?)",
                 (uuid.uuid4().hex, username, hash_password(password), username, role,
                  1, now_iso()))
        print("=" * 70)
        print("  Created %s account '%s'." % (role, username))
        print("=" * 70)
        return

    # The bootstrap password is shown exactly once, when the very first account is
    # created — if that got missed (scrollback lost, run as a background service,
    # and so on) this is the way back in, without touching the database by hand.
    if "--reset-admin-password" in sys.argv:
        row = store.all("SELECT id, username FROM users WHERE role = 'admin'"
                        " ORDER BY created_at LIMIT 1")
        if not row:
            print("No admin account exists yet — just run app.py normally and one will"
                  " be created.")
            return
        # A password given right after the flag is used as-is; with nothing after
        # it (or the flag is the last argument) one is generated instead, exactly
        # like before.
        chosen = arg("--reset-admin-password")
        generated = not chosen
        if chosen and len(chosen) < 8:
            print("Password needs to be at least 8 characters — nothing was changed.")
            return
        new_password = chosen or secrets.token_urlsafe(9)
        store.run("UPDATE users SET password_hash = ?, enabled = 1 WHERE id = ?",
                  (hash_password(new_password), row[0]["id"]))
        forget_initial_password(row[0]["id"])                  # V115.1
        print("=" * 70)
        print("  Password reset for admin account '%s':" % row[0]["username"])
        print("    password: %s%s" % (new_password, "  (generated)" if generated else ""))
        print("=" * 70)
        return

    url = "http://localhost:%d" % PORT
    global LAN_IP
    LAN_IP = lan_address()
    if database_is_new():                                      # V115.1
        OTHER_DATA_FOUND[:] = find_other_data()
        print("!" * 78)
        print("NEW, EMPTY DATABASE: %s" % SQLITE_FILE if store.kind != "postgres" else "NEW, EMPTY DATABASE")
        print("  Sign in as 'admin' with the password shown above%s." %
              (" (also in %s)" % INITIAL_PASSWORD_FILE if os.path.exists(INITIAL_PASSWORD_FILE) else ""))
        if OTHER_DATA_FOUND:
            print("  Data of an earlier copy was found — your accounts and collections are there, not here:")
            for f in OTHER_DATA_FOUND:
                print("    %s  (%d account%s, %d requests, last changed %s)" % (f["path"], f["users"], "" if f["users"] == 1 else "s",
                                                                             f["requests"], f["modified"][:16].replace("T", " ")))
            print("  To use it: stop the app and copy workspace.db (and -wal/-shm if present) and the config folder")
            print("  from there into %s — or start with:  --data-dir \"%s\"" % (DATA_DIR, OTHER_DATA_FOUND[0]["path"]))
        print("!" * 78)

    print("API client ready on %s" % url)
    if LAN_IP and arg("--host") not in ("127.0.0.1", "localhost", "::1"):
        print("On the same network, others can reach it at http://%s:%d" % (LAN_IP, PORT))
        print("(they will need their own account — see the account menu once signed in)")
    print("Cache: In-Memory RAM — TTL=%ss, max_entries=%d, entries=%d" % (store.cache.ttl or "never", store.cache.max_entries, store.cache.size))
    if store.kind == "postgres":
        print("Storage: PostgreSQL — %s" % store.note)
        print("         PostgreSQL runtime pool: max=%d timeout=%.1fs" %
              (store._pg_pool_max, store._pg_pool_timeout))
    else:
        print("Storage: SQLite fallback — %s" % SQLITE_FILE)
        if store.note:
            print("         %s" % store.note)
        if store.note.startswith("PostgreSQL unavailable"):
            print("         PostgreSQL probe failed; SQLite is being used for this session.")
            print("         Start/fix PostgreSQL and restart the app to switch automatically.")
            print("         Data written while on SQLite remains in SQLite until you run an")
            print("         explicit SQLite → PostgreSQL migration from Settings → Storage.")
        elif store.note.startswith("No PostgreSQL driver found"):
            print('         Install a PostgreSQL driver with: pip install "psycopg[binary]"')
            print("         PostgreSQL will be probed automatically on the next startup.")
        elif FORCE_SQLITE:
            print("         SQLite was explicitly requested for this session with --sqlite.")
    req_cap = _request_capacity_snapshot()
    print("Request executor: %d workers, queue=%d" %
          (req_cap.get("workers", 0), req_cap.get("queueCapacity", 0)))
    persistence = req_cap.get("persistence") or {}
    print("Persistence executor: %d workers, queue=%d" %
          (persistence.get("workers", 0), persistence.get("queueCapacity", 0)))
    print("HTTP keep-alive cache: %d connections per request worker" % HTTP_CONNECTION_POOL.per_thread_limit)
    print("Requests are made by this process, so CORS does not apply.")
    print("Times are %s (%s)" % (TZ_NAME, now_local().strftime("%Y-%m-%d %H:%M:%S %z")))
    if INSECURE:
        print("TLS verification is off for this session.")
    stale = frontend_dist_problems()
    FRONTEND_STALE[:] = stale
    if stale:
        print("")
        print("!" * 78)
        print("WARNING: the UI being served (frontend-dist) is OLDER than the source code.")
        print("         Recent fixes are NOT active. Rebuild, then restart:  py tools\\build_and_report.py")
        print("         (or `npm run build` in frontend/)")
        for line in stale[:6]:
            print("         - %s" % line)
        if len(stale) > 6:
            print("         … and %d more" % (len(stale) - 6))
        print("!" * 78)
        print("")
    print("Press Ctrl+C to stop.\n")

    threading.Thread(target=metrics_flusher, daemon=True).start()
    RETENTION_SERVICE.start()
    threading.Thread(target=monitor_loop, daemon=True).start()
    print("Monitors: due ones are checked every 15 seconds")
    # Iso Studio: the gateway is the page people open, so the engine does not open a browser of its own
    if not DESKTOP_MODE and "--no-browser" not in sys.argv and not os.environ.get("AEW_NO_BROWSER"):
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        # 0.0.0.0, not 127.0.0.1 — bound to loopback only, this was reachable from
        # this machine alone; nothing on the rest of the network could ever open
        # it, no matter how the firewall or router were configured, because the
        # socket itself was never listening on the machine's real network
        # interface in the first place.
        bind_host = arg("--host") or ("127.0.0.1" if DESKTOP_MODE else "0.0.0.0")   # Iso Studio: --host 127.0.0.1 behind the gateway

        class ResponsiveHTTPServer(ThreadingHTTPServer):
            # A remote API can legally remain open for minutes. Those handler
            # threads must not block shutdown and a small default listen backlog
            # must not make short UI polling/settings calls wait behind them.
            daemon_threads = True
            block_on_close = False
            request_queue_size = 64

        ResponsiveHTTPServer((bind_host, PORT), Handler).serve_forever(poll_interval=0.2)
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()

# Route groups moved to app/server/routes (V55)
from .server import routes as _routes  # noqa: E402
from .server import helpers as _helpers  # noqa: E402
_helpers.bind(globals())
_routes.bind(globals())
