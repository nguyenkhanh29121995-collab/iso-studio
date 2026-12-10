"""V111 — system controls an administrator sets for the whole server (Admin panel › System).

Stored with the feature flags (feature_flags.FeatureFlagService, same row, same realtime version), validated here.

  maintenance   enabled + message + optional window (startAt / endAt, ISO-8601) + notice minutes before the start.
                While active, regular users get the maintenance screen and every API route but a few answers 503;
                open pages may still flush their unsaved work for MAINT_GRACE_SECONDS after it starts.
  announcement  a banner for everyone (info / warning / critical); its id changes with the text so a dismissed
                banner comes back when the message changes.
  readOnly      regular users can browse and send requests, but nothing they change is stored (423).
  signIns       regular users may sign in (admins always can).
  idleMinutes   sign everyone out after this long without activity (0 = never).
  network       blockPrivate: regular users cannot call localhost / private / link-local addresses;
                allowHosts: when not empty, regular users can only call these hosts ("*.example.com" allowed).
  rateLimitPerMinute, maxResponseMB, maxTimeoutSeconds   limits for regular users (0 = none).
  accessLog / perfLog   server logging switches.
  forceTheme    every page uses this theme and the theme menu is hidden ("" = everyone picks their own).

Administrators are never limited by maintenance, read-only, sign-in, network or rate rules.
"""
import collections
import copy
import ipaddress
import socket
import threading
import time
from datetime import datetime, timezone

MAINT_GRACE_SECONDS = 60
LEVELS = ("info", "warning", "critical")

DEFAULTS = {
    "maintenance": {"enabled": False, "message": "", "startAt": "", "endAt": "", "noticeMinutes": 15, "enabledAt": 0},
    "announcement": {"enabled": False, "text": "", "level": "info", "id": 0},
    "readOnly": False,
    "signIns": True,
    "idleMinutes": 0,
    "network": {"blockPrivate": False, "allowHosts": []},
    "rateLimitPerMinute": 0,
    "maxResponseMB": 0,
    "maxTimeoutSeconds": 0,
    "accessLog": True,
    "perfLog": False,
    "forceTheme": "",
}

# Regular users during maintenance: only what a page needs to start, show the maintenance screen and come back.
MAINT_ALLOW = [
    ("GET", "/api/ping", False), ("POST", "/api/login", False), ("POST", "/api/logout", False), ("GET", "/api/me", False),
    ("GET", "/api/account/current", False), ("GET", "/api/feature-flags", True), ("GET", "/api/license/status", False),
]
MAINT_GRACE = [("POST", "/api/workspace", False), ("POST", "/api/workspace/patch", False), ("*", "/api/recovery/", True)]

# Read-only mode: routes that change stored data (sending, running and analysing stay allowed).
READ_ONLY_BLOCK = [
    ("POST", "/api/import", True), ("POST", "/api/openapi/import", False), ("POST", "/api/variables", True),
    ("POST", "/api/versions", True), ("POST", "/api/workspace/history/restore", False), ("POST", "/api/schemas", False), ("POST", "/api/docs/overlay/", True),
    ("POST", "/api/mocks", False), ("POST", "/api/monitors", False), ("POST", "/api/flows", False),
    ("POST", "/api/flows/import", False), ("POST", "/api/knowledge/", True), ("DELETE", "/api/history", True),
    ("POST", "/api/history/bulk-delete", False), ("DELETE", "/api/runs/", True), ("POST", "/api/response", False),
    ("POST", "/api/response-delete/", True), ("POST", "/api/run-comment/", True), ("POST", "/api/ai/settings", False),
    ("POST", "/api/ai/custom-providers", False), ("POST", "/api/ai/automation-settings", False),
    ("POST", "/api/ai/activity/undo", False), ("POST", "/api/ai/conversations", True), ("POST", "/api/cookies", False),
    ("POST", "/api/secrets", False), ("POST", "/api/collaboration/", True), ("POST", "/api/engineering/rbac", True),
    ("POST", "/api/engineering/projects", True), ("POST", "/api/engineering/plugins", True),
    ("POST", "/api/engineering/git", False), ("POST", "/api/engineering/health/ignore", False),
    ("POST", "/api/engineering/traces/prune", False), ("POST", "/api/engineering/backups", False),
    ("POST", "/api/storage/", True), ("POST", "/api/backups/", True), ("POST", "/api/maintenance/retention", True),
    ("POST", "/api/license/", True),
]
# Not activity: pages call these on their own, so they must not keep an idle session alive.
BACKGROUND_ROUTES = ("/api/feature-flags", "/api/console", "/api/monitor-events", "/api/notifications",
                     "/api/recovery/", "/api/license/status", "/api/ping", "/api/me", "/api/workspace/rev", "/api/workspace/changes")


def _match(rules, method, route):
    for m, path, prefix in rules:
        if m != "*" and m != method:
            continue
        if route == path or (prefix and route.startswith(path)):
            return True
    return False


def parse_time(value):
    """ISO-8601 (with or without zone; no zone = UTC) -> epoch seconds, or None."""
    if not value:
        return None
    text = str(value).strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    dt = datetime.fromisoformat(text)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.timestamp()


def _bool(v):
    if isinstance(v, str):
        return v.strip().lower() in ("1", "true", "yes", "on")
    return bool(v)


def _num(v, lo, hi, what, integer=False):
    try:
        x = float(v or 0)
    except (TypeError, ValueError):
        raise ValueError("%s must be a number." % what)
    if x != x or x < lo or x > hi:
        raise ValueError("%s must be between %s and %s." % (what, lo, hi))
    return int(x) if integer else x


def _hosts(v):
    items = v.splitlines() if isinstance(v, str) else list(v or [])
    out = []
    for raw in items:
        h = str(raw).strip().lower()
        for prefix in ("https://", "http://"):
            if h.startswith(prefix):
                h = h[len(prefix):]
        h = h.split("/")[0].strip()
        if not h:
            continue
        if len(h) > 253 or any(c.isspace() for c in h):
            raise ValueError("Not a host name: %s" % raw)
        if h not in out:
            out.append(h)
    if len(out) > 200:
        raise ValueError("At most 200 allowed hosts.")
    return out


def normalize(patch, current, theme_ids):
    """Merge a partial update into the current settings; ValueError when something is invalid."""
    s = copy.deepcopy(current)
    patch = patch or {}
    if not isinstance(patch, dict):
        raise ValueError("System settings must be an object.")
    if "maintenance" in patch:
        m, p = s["maintenance"], patch["maintenance"] or {}
        was = m["enabled"]
        if "enabled" in p:
            m["enabled"] = _bool(p["enabled"])
        if "message" in p:
            m["message"] = str(p["message"] or "")[:500]
        for k in ("startAt", "endAt"):
            if k in p:
                val = str(p[k] or "").strip()
                if val:
                    try:
                        parse_time(val)
                    except ValueError:
                        raise ValueError("%s is not a valid date and time." % k)
                m[k] = val
        if "noticeMinutes" in p:
            m["noticeMinutes"] = _num(p["noticeMinutes"], 0, 1440, "Notice minutes", integer=True)
        st, en = parse_time(m["startAt"]), parse_time(m["endAt"])
        if st and en and en <= st:
            raise ValueError("Maintenance must end after it starts.")
        if m["enabled"] and not was:
            m["enabledAt"] = time.time()
    if "announcement" in patch:
        a, p = s["announcement"], patch["announcement"] or {}
        before = (a["enabled"], a["text"], a["level"])
        if "enabled" in p:
            a["enabled"] = _bool(p["enabled"])
        if "text" in p:
            a["text"] = str(p["text"] or "")[:500]
        if "level" in p:
            if p["level"] not in LEVELS:
                raise ValueError("Announcement level must be info, warning or critical.")
            a["level"] = p["level"]
        if a["enabled"] and not a["text"].strip():
            raise ValueError("Write the announcement text first.")
        if (a["enabled"], a["text"], a["level"]) != before and a["enabled"]:
            a["id"] = int(a.get("id") or 0) + 1          # a new or changed message shows again for everyone
    for k in ("readOnly", "signIns", "accessLog", "perfLog"):
        if k in patch:
            s[k] = _bool(patch[k])
    if "idleMinutes" in patch:
        s["idleMinutes"] = _num(patch["idleMinutes"], 0, 1440, "Idle timeout")
    if "network" in patch:
        n, p = s["network"], patch["network"] or {}
        if "blockPrivate" in p:
            n["blockPrivate"] = _bool(p["blockPrivate"])
        if "allowHosts" in p:
            n["allowHosts"] = _hosts(p["allowHosts"])
    if "rateLimitPerMinute" in patch:
        s["rateLimitPerMinute"] = _num(patch["rateLimitPerMinute"], 0, 100000, "Requests per minute", integer=True)
    if "maxResponseMB" in patch:
        s["maxResponseMB"] = _num(patch["maxResponseMB"], 0, 1024, "Max response size")
    if "maxTimeoutSeconds" in patch:
        s["maxTimeoutSeconds"] = _num(patch["maxTimeoutSeconds"], 0, 3600, "Max timeout", integer=True)
    if "forceTheme" in patch:
        t = str(patch["forceTheme"] or "")
        if t and t not in theme_ids:
            raise ValueError("Unknown theme: %s" % t)
        s["forceTheme"] = t
    unknown = set(patch) - set(DEFAULTS)
    if unknown:
        raise ValueError("Unknown system setting: %s" % ", ".join(sorted(unknown)))
    return s


def merged(stored):
    """Defaults + whatever was stored (new settings appear with their default)."""
    s = copy.deepcopy(DEFAULTS)
    for k, v in (stored or {}).items():
        if k in s and isinstance(s[k], dict) and isinstance(v, dict):
            s[k].update({kk: vv for kk, vv in v.items() if kk in s[k]})
        elif k in s:
            s[k] = v
    return s


def maintenance_state(m, now=None):
    now = time.time() if now is None else now
    st, en = parse_time(m.get("startAt")), parse_time(m.get("endAt"))
    on = bool(m.get("enabled"))
    active = on and (st is None or now >= st) and (en is None or now < en)
    upcoming = on and st is not None and now < st
    since = st if st is not None else (m.get("enabledAt") or now)
    return {"active": active, "upcoming": upcoming, "ended": on and en is not None and now >= en,
            "startEpoch": st, "endEpoch": en, "since": since}


class RateLimiter:
    def __init__(self):
        self.lock = threading.Lock()
        self.hits = collections.defaultdict(collections.deque)

    def take(self, key, per_minute, now=None):
        """Takes one slot: 0 when it was free, otherwise the seconds until the next slot frees up."""
        if not per_minute:
            return 0.0
        now = time.monotonic() if now is None else now
        with self.lock:
            q = self.hits[key]
            while q and now - q[0] >= 60:
                q.popleft()
            if len(q) >= per_minute:
                return max(0.01, 60 - (now - q[0]))
            q.append(now)
            return 0.0

    def allow(self, key, per_minute, now=None):
        return self.take(key, per_minute, now) == 0.0


def host_allowed(host, patterns):
    h = (host or "").lower().rstrip(".")
    for p in patterns:
        if p.startswith("*."):
            if h == p[2:] or h.endswith(p[1:]):
                return True
        elif h == p:
            return True
    return False


def private_address(host, port):
    """The first private / loopback / link-local / reserved address the host resolves to, or ''."""
    h = (host or "").strip("[]")
    try:
        addrs = [ipaddress.ip_address(h)]
    except ValueError:
        try:
            infos = socket.getaddrinfo(h, port or 80, proto=socket.IPPROTO_TCP)
        except OSError:
            return ""                       # does not resolve: the request will fail on its own
        addrs = []
        for info in infos:
            try:
                addrs.append(ipaddress.ip_address(info[4][0].split("%")[0]))
            except ValueError:
                pass
    for a in addrs:
        if getattr(a, "ipv4_mapped", None):
            a = a.ipv4_mapped
        if a.is_private or a.is_loopback or a.is_link_local or a.is_reserved or a.is_multicast or a.is_unspecified:
            return str(a)
    return ""
