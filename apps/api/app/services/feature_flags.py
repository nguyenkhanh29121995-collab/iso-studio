"""V110 — admin feature flags: which features of the tool are switched off, for everyone, right now.

State lives in workspace_settings under "admin:feature-flags" and in memory (this process serves every page). Every
change bumps a version and wakes the long-polls of every open page (GET /api/feature-flags/watch), so a switch in the
admin panel reaches all browsers within a few milliseconds.

The server is the safety net: a disabled feature's API routes answer 403 {"featureDisabled": key} (blocked()).
The browser hides and blocks the feature's controls itself (frontend/public/feature-flags.js).
"""
import hashlib
import json
import threading
import time

from . import system_settings as SYS
from .feature_registry import CORE_API, GROUP_ORDER, REGISTRY

SETTINGS_KEY = "admin:feature-flags"
HISTORY_KEEP = 40


def _parent(key):
    return key.rsplit(".", 1)[0] if "." in key else None


def _compile(patterns):
    out = []
    for pat in patterns:
        method, _, path = pat.partition(" ")
        prefix = path.endswith("*")
        out.append((method.upper(), path[:-1] if prefix else path, prefix))
    return out


def _match(compiled, method, route):
    for m, path, prefix in compiled:
        if m != "*" and m != method:
            continue
        if (route.startswith(path) if prefix else route == path):
            return True
    return False


class FeatureFlagService:
    def __init__(self, store_getter=None):
        self._store = store_getter or (lambda: None)
        self.cond = threading.Condition(threading.Lock())
        self.by_key = {e["key"]: e for e in REGISTRY}
        self.locked = {k for k, e in self.by_key.items() if e.get("locked")}
        self.core = _compile(CORE_API)
        self.patterns = {k: _compile(e["api"]) for k, e in self.by_key.items() if e["api"]}
        canon = json.dumps(REGISTRY, sort_keys=True, separators=(",", ":")).encode("utf-8")
        self.registry_hash = hashlib.sha1(canon).hexdigest()[:12]
        self.loaded = False
        self.disabled = set()
        self.admin_bypass = False
        self.version = 1
        self.updated_at = None
        self.updated_by = None
        self.history = []
        self.off = frozenset()
        self._blocking = []          # (compiled patterns, key) of features that are off
        # V111: system controls (maintenance, announcement, read-only…) live in the same row and version
        self.system = SYS.merged({})
        self.theme_ids = {k[len("ui.themes."):] for k in self.by_key if k.startswith("ui.themes.")}
        self.on_system_change = None       # set by the server: applies the logging switches
        self.rate = SYS.RateLimiter()

    # ------------------------------------------------------------------ state
    def _effective(self, disabled):
        off = set()
        for key in self.by_key:
            if key in self.locked:            # the admin panel / sign-out survive "Accounts" being switched off
                continue
            k = key
            while k:
                if k in disabled:
                    off.add(key)
                    break
                k = _parent(k)
        return frozenset(off)

    def _recompute(self):
        self.off = self._effective(self.disabled)
        self._blocking = [(self.patterns[k], k) for k in sorted(self.off, key=lambda x: -x.count(".")) if k in self.patterns]

    def _ensure_loaded(self):
        if self.loaded:
            return
        with self.cond:
            if self.loaded:
                return
            store = self._store()
            if store is None:
                return
            data = {}
            try:
                rows = store.all("SELECT value FROM workspace_settings WHERE name = ?", (SETTINGS_KEY,))
                if rows and rows[0]["value"]:
                    data = json.loads(rows[0]["value"]) or {}
            except Exception as exc:                       # noqa: BLE001
                print("feature flags: could not read stored state:", exc)
            self.disabled = {k for k in (data.get("disabled") or []) if k in self.by_key and k not in self.locked}
            self.admin_bypass = bool(data.get("adminBypass"))
            self.version = int(data.get("version") or 1)
            self.updated_at = data.get("updatedAt")
            self.updated_by = data.get("updatedBy")
            self.history = list(data.get("history") or [])[:HISTORY_KEEP]
            self.system = SYS.merged(data.get("system"))
            self._recompute()
            self.loaded = True
        self._system_changed()

    def _persist(self):
        store = self._store()
        if store is None:
            return
        raw = json.dumps({"disabled": sorted(self.disabled), "adminBypass": self.admin_bypass, "version": self.version,
                          "updatedAt": self.updated_at, "updatedBy": self.updated_by, "history": self.history,
                          "system": self.system})
        stamp = self.updated_at or ""
        store.run("INSERT INTO workspace_settings (name, value, updated_at) VALUES (?, ?, ?)"
                  " ON CONFLICT (name) DO UPDATE SET value = ?, updated_at = ?", (SETTINGS_KEY, raw, stamp, raw, stamp))

    # ------------------------------------------------------------------ reads
    def bypasses(self, user):
        return bool(self.admin_bypass and user and user.get("role") == "admin")

    def snapshot(self, user=None):
        self._ensure_loaded()
        bypass = self.bypasses(user)
        return {"ok": True, "version": str(self.version), "off": [] if bypass else sorted(self.off),
                "disabled": sorted(self.disabled), "adminBypass": self.admin_bypass, "bypass": bypass,
                "registryHash": self.registry_hash, "updatedAt": self.updated_at, "updatedBy": self.updated_by,
                "role": (user or {}).get("role"), "system": self.system_public(user)}

    def public_registry(self):
        return {"groups": GROUP_ORDER, "features": REGISTRY, "hash": self.registry_hash}

    def admin_snapshot(self, user=None, sessions=None):
        snap = self.snapshot(user)
        snap["registry"] = self.public_registry()
        snap["history"] = self.history
        snap["effectiveOff"] = sorted(self.off)
        snap["systemSettings"] = self.system
        if sessions is not None:
            snap["sessions"] = sessions
        return snap

    def is_on(self, key, user=None):
        self._ensure_loaded()
        return self.bypasses(user) or key not in self.off

    def blocked(self, method, route, user=None, peek_json=None):
        """The registry entry of the switched-off feature this request belongs to, or None."""
        if not self.loaded:
            self._ensure_loaded()
        if not self.off or self.bypasses(user):
            return None
        method = "GET" if method == "HEAD" else method
        if _match(self.core, method, route):
            return None
        if route.startswith("/api/proto/"):
            ws, sse = "eng.websocket" in self.off, "eng.sse" in self.off
            if route == "/api/proto/connect" and (ws or sse):
                kind = ""
                try:
                    kind = str((peek_json() if peek_json else {}).get("kind") or "websocket").lower()
                except Exception:                          # noqa: BLE001
                    kind = "websocket"
                key = "eng.sse" if kind == "sse" else "eng.websocket"
                if key in self.off:
                    return self.by_key[key]
            elif ws and sse:
                return self.by_key["eng.websocket"]
        for compiled, key in self._blocking:
            if _match(compiled, method, route):
                return self.by_key[key]
        return None

    def wait_change(self, version, timeout, user=None, also=None):
        """Long-poll: return as soon as the version differs from `version`, or after `timeout` seconds.
        V113: *also* (no-argument predicate, must not take locks) ends the wait too — the user's workspace
        revision moved on, so every window and device sees another one's save at once."""
        self._ensure_loaded()
        deadline = time.monotonic() + max(0.0, timeout)
        with self.cond:
            while str(self.version) == str(version) and not (also and also()):
                left = deadline - time.monotonic()
                if left <= 0:
                    break
                self.cond.wait(left)
        return self.snapshot(user)

    # ------------------------------------------------------------------ writes
    def update(self, changes=None, admin_bypass=None, enable_all=False, user=None):
        """changes: {key: True (on) / False (off)}. Locked features cannot be switched off."""
        self._ensure_loaded()
        changes = dict(changes or {})
        unknown = [k for k in changes if k not in self.by_key]
        if unknown:
            raise ValueError("Unknown feature: %s" % ", ".join(sorted(unknown)[:5]))
        locked = [k for k, on in changes.items() if not on and k in self.locked]
        if locked:
            raise ValueError("%s cannot be switched off." % self.by_key[locked[0]]["label"])
        with self.cond:
            before = set(self.disabled)
            saved = (before, self.admin_bypass, self.version, self.updated_at, self.updated_by, list(self.history))
            disabled = set() if enable_all else set(before)
            for key, on in changes.items():
                if on:
                    disabled.discard(key)
                else:
                    disabled.add(key)
            bypass = self.admin_bypass if admin_bypass is None else bool(admin_bypass)
            if disabled == before and bypass == self.admin_bypass:
                return self.admin_snapshot(user)
            entry = {"at": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "by": (user or {}).get("username"),
                     "off": sorted(disabled - before), "on": sorted(before - disabled)}
            if bypass != self.admin_bypass:
                entry["adminBypass"] = bypass
            self.disabled, self.admin_bypass = disabled, bypass
            self.version = max(self.version + 1, int(time.time() * 1000))
            self.updated_at, self.updated_by = entry["at"], entry["by"]
            self.history = ([entry] + self.history)[:HISTORY_KEEP]
            try:
                self._persist()
            except Exception:
                # nothing changes unless it is stored: a restart must not bring back a state nobody saw
                (self.disabled, self.admin_bypass, self.version, self.updated_at, self.updated_by,
                 self.history) = saved
                raise
            self._recompute()
            self.cond.notify_all()
        return self.admin_snapshot(user)

    # ------------------------------------------------------------------ V111: system controls
    def poke(self):
        """V113: wake the long-polls (a workspace was saved) without changing the feature-flag version.
        Done from a short-lived thread: the saving thread may hold the database write lock, and an admin
        change holds this condition while it writes — taking the condition here could deadlock the two."""
        def wake():
            with self.cond:
                self.cond.notify_all()
        threading.Thread(target=wake, name="aew-ff-poke", daemon=True).start()

    def _bump(self, entry):
        self.version = max(self.version + 1, int(time.time() * 1000))
        self.updated_at, self.updated_by = entry["at"], entry["by"]
        self.history = ([entry] + self.history)[:HISTORY_KEEP]

    def _system_changed(self):
        if self.on_system_change:
            try:
                self.on_system_change(self.system)
            except Exception as exc:                       # noqa: BLE001
                print("system settings hook failed:", exc)

    def system_public(self, user=None):
        s = self.system
        admin = bool(user and user.get("role") == "admin")
        m = SYS.maintenance_state(s["maintenance"])
        a = s["announcement"]
        return {
            "maintenance": {"enabled": s["maintenance"]["enabled"], "message": s["maintenance"]["message"],
                            "startAt": s["maintenance"]["startAt"], "endAt": s["maintenance"]["endAt"],
                            "noticeMinutes": s["maintenance"]["noticeMinutes"], "active": m["active"],
                            "upcoming": m["upcoming"], "blocksMe": m["active"] and not admin},
            "announcement": {"enabled": a["enabled"], "text": a["text"] if a["enabled"] else "", "level": a["level"],
                             "id": a["id"]},
            "readOnly": s["readOnly"], "readOnlyMe": s["readOnly"] and not admin,
            "forceTheme": s["forceTheme"], "isAdmin": admin, "serverTime": time.time(),
        }

    def update_system(self, patch, user=None):
        self._ensure_loaded()
        with self.cond:
            new = SYS.normalize(patch, self.system, self.theme_ids)
            changed = sorted(k for k in new if new[k] != self.system.get(k))
            if not changed:
                return self.admin_snapshot(user)
            saved = (self.system, self.version, self.updated_at, self.updated_by, list(self.history))
            self.system = new
            self._bump({"at": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "by": (user or {}).get("username"), "system": changed})
            try:
                self._persist()
            except Exception:
                self.system, self.version, self.updated_at, self.updated_by, self.history = saved
                raise
            self.cond.notify_all()
        self._system_changed()
        return self.admin_snapshot(user)

    def note_action(self, action, user=None, **detail):
        """Record an admin action (e.g. everyone signed out) and wake every open page."""
        self._ensure_loaded()
        with self.cond:
            entry = {"at": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "by": (user or {}).get("username"), "action": action}
            entry.update(detail)
            self._bump(entry)
            try:
                self._persist()
            except Exception as exc:                       # noqa: BLE001
                print("could not record admin action:", exc)
            self.cond.notify_all()

    @staticmethod
    def _is_admin(user):
        return bool(user and user.get("role") == "admin")

    def system_gate(self, method, route, user=None, peek_json=None, now=None):
        """(status, payload) when maintenance or read-only mode refuses this request, else None."""
        if not self.loaded:
            self._ensure_loaded()
        if self._is_admin(user):
            return None
        s = self.system
        method = "GET" if method == "HEAD" else method
        if s["maintenance"]["enabled"]:
            m = SYS.maintenance_state(s["maintenance"], now)
            if m["active"] and not SYS._match(SYS.MAINT_ALLOW, method, route):
                grace = (time.time() if now is None else now) - (m["since"] or 0) <= SYS.MAINT_GRACE_SECONDS
                if not (grace and SYS._match(SYS.MAINT_GRACE, method, route)):
                    msg = s["maintenance"]["message"].strip() or "The workspace is under maintenance. Please come back soon."
                    return 503, {"ok": False, "maintenance": True, "error": msg, "endAt": s["maintenance"]["endAt"]}
        if s["readOnly"] and method in ("POST", "DELETE", "PUT", "PATCH"):
            blocked = SYS._match(SYS.READ_ONLY_BLOCK, method, route)
            if route == "/api/workspace" and method == "POST":
                try:
                    blocked = not (peek_json() or {}).get("uiOnly") if peek_json else True
                except Exception:                          # noqa: BLE001
                    blocked = True
            if blocked:
                return 423, {"ok": False, "readOnly": True,
                             "error": "Read-only mode: an administrator has paused changes. Nothing was saved."}
        return None

    def read_only_for(self, user):
        self._ensure_loaded()
        return bool(self.system["readOnly"]) and not self._is_admin(user)

    def login_refusal(self, user):
        """Why this account may not sign in right now (None when it may)."""
        self._ensure_loaded()
        if self._is_admin(user):
            return None
        m = SYS.maintenance_state(self.system["maintenance"])
        if m["active"]:
            return 503, (self.system["maintenance"]["message"].strip() or "The workspace is under maintenance.")
        if not self.system["signIns"]:
            return 403, "Sign-ins are paused by an administrator. Please try again later."
        return None

    def idle_seconds(self):
        if not self.loaded:
            self._ensure_loaded()
        return float(self.system.get("idleMinutes") or 0) * 60

    def access_log_on(self):
        if not self.loaded:
            self._ensure_loaded()
        return bool(self.system.get("accessLog", True))

    def rate_ok(self, uid, user):
        """Send: one more request for this user now, or a refusal (429) — admins are never limited."""
        if not self.loaded:
            self._ensure_loaded()
        limit = int(self.system.get("rateLimitPerMinute") or 0)
        if not limit or self._is_admin(user):
            return True
        return self.rate.allow(str(uid or "anonymous"), limit)

    def rate_message(self):
        return ("Too many requests: the limit is %s per minute. Wait a moment and send again."
                % (self.system.get("rateLimitPerMinute") or 0))

    def rate_wait(self, uid, is_admin, should_stop=None, deadline=None):
        """Runs (runner, flows, monitors, performance) do not fail at the per-user rate limit: they wait
        for the next free slot. True once a slot is taken; False when the run is stopped, or its
        deadline passes, first. The limit is read again on every pass, so lifting it frees runs at once."""
        while True:
            if not self.loaded:
                self._ensure_loaded()
            limit = int(self.system.get("rateLimitPerMinute") or 0)
            if not limit or is_admin:
                return True
            wait = self.rate.take(str(uid or "anonymous"), limit)
            if not wait:
                return True
            now = time.time()
            if (should_stop and should_stop()) or (deadline is not None and now >= deadline):
                return False
            pause = min(wait, 0.5)
            if deadline is not None:
                pause = min(pause, max(0.01, deadline - now))
            time.sleep(pause)

    def caps(self, timeout, max_bytes, is_admin):
        if is_admin:
            return timeout, max_bytes
        t_cap = int(self.system.get("maxTimeoutSeconds") or 0)
        b_cap = float(self.system.get("maxResponseMB") or 0)
        if t_cap:
            timeout = min(timeout or t_cap, t_cap)
        if b_cap:
            max_bytes = min(max_bytes, max(64 * 1024, int(b_cap * 1024 * 1024)))
        return timeout, max_bytes

    def network_refusal(self, host, port, is_admin):
        """Why a regular user may not call this host ('' when allowed)."""
        if is_admin:
            return ""
        n = self.system.get("network") or {}
        allow = n.get("allowHosts") or []
        if allow and not SYS.host_allowed(host, allow):
            return "Blocked by the administrator: %s is not on the list of allowed hosts." % host
        if n.get("blockPrivate"):
            addr = SYS.private_address(host, port)
            if addr:
                return "Blocked by the administrator: %s is a private / local network address (%s)." % (host, addr)
        return ""

