from __future__ import annotations

import base64
import hashlib
import json
import os
import platform
import socket
import urllib.request
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from .application_data import ApplicationDataPaths


class LicenseError(RuntimeError):
    pass


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _parse_time(value: str | None) -> datetime | None:
    if not value: return None
    try: return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except Exception: return None


def _b64decode(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


# Public key the app trusts for offline license files. `tools/license_admin.py keygen --install`
# writes it here; API_WORKSPACE_LICENSE_PUBLIC_KEY (env) or <data>/config/license-public-key.txt
# override it.
BUNDLED_PUBLIC_KEY_FILE = Path(__file__).with_name("license_public_key.txt")


def clean_token(text: str) -> str:
    """A license file may carry '#' comment lines (customer, plan…) around the signed token."""
    lines = [ln.strip() for ln in str(text or "").splitlines() if ln.strip() and not ln.strip().startswith("#")]
    return "".join(lines)


def verify_signature(public_key_b64: str, message: bytes, signature: bytes) -> bool:
    key = _b64decode(public_key_b64)
    try:
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
    except ImportError:                                   # no extra dependency needed
        from .ed25519_pure import verify
        return verify(key, message, signature)
    try:
        Ed25519PublicKey.from_public_bytes(key).verify(signature, message)
        return True
    except Exception:                                     # noqa: BLE001
        return False


_STATUS_CACHE: dict[str, Any] = {}
_STATUS_LOCK = threading.Lock()


class LicenseService:
    TRIAL_DAYS = 14
    DEFAULT_GRACE_DAYS = 7

    def __init__(self, paths: ApplicationDataPaths):
        self.paths = paths.ensure()
        self.meta_path = self.paths.config / "license.json"
        self.entitlement_path = self.paths.config / "license.entitlement"
        self.device_path = self.paths.config / "device-id"
        self.server = os.environ.get("API_WORKSPACE_LICENSE_SERVER", "").rstrip("/")
        self.public_key = self._public_key()
        self._ensure_trial()

    def _public_key(self) -> str:
        env = os.environ.get("API_WORKSPACE_LICENSE_PUBLIC_KEY", "").strip()
        if env:
            return env
        for candidate in (self.paths.config / "license-public-key.txt", BUNDLED_PUBLIC_KEY_FILE):
            try:
                text = clean_token(candidate.read_text("utf-8"))
                if text:
                    return text
            except OSError:
                continue
        return ""

    # ---- trial ------------------------------------------------------------------------------
    # The trial start is recorded in three places; the EARLIEST one wins. Deleting license.json
    # used to start a fresh 14-day trial — now the other markers keep the original start.
    @staticmethod
    def machine_dir() -> Path:
        return Path(os.environ.get("API_WORKSPACE_TRIAL_MARKER_DIR") or os.environ.get("APPDATA") or str(Path.home()))

    def machine_entitlement_path(self) -> Path:
        """A license installed for the whole machine (tools/license_admin.py install): every data folder
        on this computer — including the throw-away ones test runs create — uses it."""
        return self.machine_dir() / ".com.apiengineering.workspace.license"

    def _trial_markers(self) -> list[Path]:
        return [self.meta_path, self.paths.root / ".trial", self.machine_dir() / ".com.apiengineering.workspace.trial"]

    def _ensure_trial(self):
        starts = []
        for marker in self._trial_markers():
            try:
                raw = marker.read_text("utf-8").strip()
                value = json.loads(raw).get("trialStartedAt") if raw.startswith("{") else raw
                when = _parse_time(value)
                if when:
                    starts.append(when)
            except (OSError, ValueError, AttributeError):
                continue
        now = _utcnow()
        start = min(starts) if starts else now
        meta = self._meta() if self.meta_path.exists() else {}
        if _parse_time(meta.get("trialStartedAt")) != start or not meta.get("trialExpiresAt"):
            meta.update({"trialStartedAt": start.isoformat(),
                         "trialExpiresAt": (start + timedelta(days=self.TRIAL_DAYS)).isoformat()})
            meta.setdefault("lastValidatedAt", None)
            self._save_meta(meta)
        for marker in self._trial_markers()[1:]:
            try:
                if not marker.exists() or _parse_time(marker.read_text("utf-8").strip()) != start:
                    marker.write_text(start.isoformat(), "utf-8")
            except OSError:
                pass

    def _now(self, meta: dict[str, Any]) -> datetime:
        """Wall clock, but never earlier than the latest time already seen (turning the system
        clock back does not extend a trial or an expiring license)."""
        now = _utcnow()
        seen = _parse_time(meta.get("lastSeenAt"))
        if seen and now < seen:
            return seen
        if not seen or (now - seen) > timedelta(minutes=10):
            meta["lastSeenAt"] = now.isoformat()
            try:
                self._save_meta(meta)
            except OSError:
                pass
        return now

    def _meta(self) -> dict[str, Any]:
        try: return json.loads(self.meta_path.read_text("utf-8"))
        except Exception: return {}

    def _save_meta(self, data: dict[str, Any]):
        # V109: written atomically (temp file + replace). Several requests evaluate the license at the same
        # moment (the UI sends saves / Send jobs in parallel); a reader that caught a half-written file parsed
        # it as {} — no trial dates — and answered "License is read-only" for that request.
        text = json.dumps(data, indent=2)
        tmp = self.meta_path.with_name(self.meta_path.name + ".%d.%d.tmp" % (os.getpid(), threading.get_ident()))
        try:
            tmp.write_text(text, "utf-8")
            os.replace(tmp, self.meta_path)
        except OSError:
            try:
                tmp.unlink()
            except OSError:
                pass
            self.meta_path.write_text(text, "utf-8")

    def device_id(self) -> str:
        if not self.device_path.exists():
            self.device_path.write_text(str(uuid.uuid4()), "utf-8")
        installation = self.device_path.read_text("utf-8").strip()
        material = "|".join([installation, platform.system(), platform.machine(), socket.gethostname()])
        return hashlib.sha256(material.encode()).hexdigest()

    def _verify_entitlement(self, token: str) -> dict[str, Any]:
        try:
            payload_part, sig_part = token.strip().split(".", 1)
            payload = _b64decode(payload_part)
            signature = _b64decode(sig_part)
            document = json.loads(payload.decode("utf-8"))
        except Exception as exc:
            raise LicenseError("Invalid entitlement format") from exc
        if not self.public_key:
            raise LicenseError("License public key is not configured (run tools/license_admin.py keygen --install)")
        try:
            valid = verify_signature(self.public_key, payload_part.encode("ascii"), signature)
        except Exception as exc:                          # noqa: BLE001
            raise LicenseError("Entitlement signature is invalid") from exc
        if not valid:
            raise LicenseError("Entitlement signature is invalid")
        if document.get("product") not in (None, "api-engineering-workspace"):
            raise LicenseError("This license is for another product")
        if document.get("deviceId") and document["deviceId"] != self.device_id():
            raise LicenseError("Entitlement belongs to another device")
        return document

    def status(self) -> dict[str, Any]:
        """License state. Cached for 30 s per (entitlement, meta, public key) because every write
        request checks it."""
        def stamp(path: Path):
            try:
                st = path.stat(); return (st.st_mtime_ns, st.st_size)
            except OSError:
                return None
        key = (str(self.paths.root), stamp(self.entitlement_path), stamp(self.machine_entitlement_path()), stamp(self.meta_path), self.public_key)
        now_mono = __import__("time").monotonic()
        with _STATUS_LOCK:
            hit = _STATUS_CACHE.get("entry")
            if hit and hit[0] == key and now_mono - hit[1] < 30:
                return dict(hit[2])
        state = self._status()
        with _STATUS_LOCK:
            _STATUS_CACHE["entry"] = (key, now_mono, state)
        return dict(state)

    def _status(self) -> dict[str, Any]:
        meta = self._meta(); now = self._now(meta)
        source = self.entitlement_path if self.entitlement_path.exists() else self.machine_entitlement_path()
        if source.exists():
            try:
                ent = self._verify_entitlement(clean_token(source.read_text("utf-8")))
                expires = _parse_time(ent.get("expiresAt")); grace_days = int(ent.get("graceDays") or self.DEFAULT_GRACE_DAYS)
                grace_until = expires + timedelta(days=grace_days) if expires else None
                active = expires is None or now <= expires
                grace = bool(not active and grace_until and now <= grace_until)
                return {"mode": "licensed" if active else ("grace" if grace else "expired"), "readOnly": not(active or grace),
                        "plan": ent.get("plan") or "personal", "features": ent.get("features") or [], "expiresAt": ent.get("expiresAt"),
                        "customer": ent.get("customer"), "licenseId": ent.get("licenseId"), "issuedAt": ent.get("issuedAt"),
                        "graceUntil": grace_until.isoformat() if grace_until else None, "deviceId": self.device_id(), "deviceLimit": ent.get("deviceLimit")}
            except LicenseError as exc:
                return {"mode": "invalid", "readOnly": True, "error": str(exc), "deviceId": self.device_id(), "features": []}
        trial_exp = _parse_time(meta.get("trialExpiresAt")); trial = bool(trial_exp and now <= trial_exp)
        return {"mode": "trial" if trial else "trial-expired", "readOnly": not trial, "plan": "trial", "features": ["api-discovery", "workflow-debugger", "git-sync", "ai-byok"],
                "expiresAt": trial_exp.isoformat() if trial_exp else None, "deviceId": self.device_id(), "deviceLimit": 1}

    def activate(self, license_key: str) -> dict[str, Any]:
        if not self.server: raise LicenseError("License server is not configured")
        body = json.dumps({"licenseKey": license_key, "deviceId": self.device_id(), "appVersion": "1.0.0"}).encode()
        req = urllib.request.Request(self.server + "/v1/licenses/activate", body, {"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=15) as response:
                result = json.loads(response.read().decode("utf-8"))
        except Exception as exc: raise LicenseError(f"Activation failed: {exc}") from exc
        token = str(result.get("entitlement") or "")
        self._verify_entitlement(token)
        self.entitlement_path.write_text(token, "utf-8")
        meta = self._meta(); meta["lastValidatedAt"] = _utcnow().isoformat(); self._save_meta(meta)
        return self.status()

    def import_entitlement(self, text: str) -> dict[str, Any]:
        """Offline activation: a signed license file issued with tools/license_admin.py."""
        token = clean_token(text)
        if not token:
            raise LicenseError("The license file is empty")
        document = self._verify_entitlement(token)
        expires = _parse_time(document.get("expiresAt"))
        grace = timedelta(days=int(document.get("graceDays") or self.DEFAULT_GRACE_DAYS))
        if expires and _utcnow() > expires + grace:
            raise LicenseError("This license expired on %s" % document.get("expiresAt"))
        self.entitlement_path.write_text(token, "utf-8")
        meta = self._meta(); meta["lastValidatedAt"] = _utcnow().isoformat(); self._save_meta(meta)
        return self.status()

    def deactivate(self) -> dict[str, Any]:
        token = self.entitlement_path.read_text("utf-8").strip() if self.entitlement_path.exists() else ""
        if self.server and token:
            body = json.dumps({"deviceId": self.device_id(), "entitlement": token}).encode()
            req = urllib.request.Request(self.server + "/v1/licenses/deactivate", body, {"Content-Type": "application/json"}, method="POST")
            try: urllib.request.urlopen(req, timeout=10).read()
            except Exception: pass
        self.entitlement_path.unlink(missing_ok=True)
        return self.status()
