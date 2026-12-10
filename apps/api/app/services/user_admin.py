"""V112: user accounts — validation rules and sign-in attempt limiting (pure, no database)."""
import re
import threading
import time

USERNAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$")
ROLES = ("user", "admin")


def check_username(name):
    name = str(name or "").strip()
    if not USERNAME_RE.match(name):
        return "A username is 3–32 characters: letters, digits, dot, dash or underscore, starting with a letter or digit."
    return None


def check_display_name(name):
    name = str(name or "")
    if len(name) > 80:
        return "Keep the display name under 80 characters."
    if any(ord(ch) < 32 for ch in name):
        return "The display name can't contain control characters."
    return None


def check_password(password, username=None):
    password = str(password or "")
    if len(password) < 8:
        return "Use at least 8 characters for the password."
    if len(password) > 256:
        return "Keep the password under 256 characters."
    if username and password.strip().lower() == str(username).strip().lower():
        return "The password can't be the same as the username."
    return None


class LoginThrottle:
    """Failed sign-ins per username and per address. Too many in a row → that username (or address) waits.

    A username: 5 failures within 15 minutes → 5 minutes without sign-in. An address: 30 failures within 15
    minutes (many usernames tried from one machine) → 5 minutes. A successful sign-in clears the username;
    an administrator can clear it too (Admin panel › Users › Unlock)."""
    USER_MAX, IP_MAX, WINDOW, LOCK = 5, 30, 15 * 60, 5 * 60

    def __init__(self):
        self.lock = threading.Lock()
        self.fails = {}                    # key -> [timestamps]
        self.locked = {}                   # key -> until

    def _left(self, key, now):
        until = self.locked.get(key, 0)
        if until <= now:
            self.locked.pop(key, None)
            return 0
        return int(until - now + 0.999)

    def wait_seconds(self, username, address, now=None):
        now = time.time() if now is None else now
        with self.lock:
            return max(self._left("u:" + str(username or "").lower(), now), self._left("ip:" + str(address or ""), now))

    def failure(self, username, address, now=None):
        now = time.time() if now is None else now
        with self.lock:
            for key, limit in (("u:" + str(username or "").lower(), self.USER_MAX), ("ip:" + str(address or ""), self.IP_MAX)):
                hits = [t for t in self.fails.get(key, []) if now - t < self.WINDOW] + [now]
                self.fails[key] = hits[-(limit + 5):]
                if len(hits) >= limit:
                    self.locked[key] = now + self.LOCK
                    self.fails[key] = []

    def success(self, username):
        with self.lock:
            key = "u:" + str(username or "").lower()
            self.fails.pop(key, None)
            self.locked.pop(key, None)

    unlock = success

    def status(self, username, now=None):
        """{'failures': recent failed attempts, 'lockedFor': seconds} for one username."""
        now = time.time() if now is None else now
        key = "u:" + str(username or "").lower()
        with self.lock:
            return {"failures": len([t for t in self.fails.get(key, []) if now - t < self.WINDOW]),
                    "lockedFor": self._left(key, now)}
