from __future__ import annotations

import base64
import ctypes
import json
import os
import sys
import tempfile
import time
from contextlib import contextmanager
from ctypes import wintypes
from pathlib import Path
from threading import RLock

_DPAPI_PROCESS_LOCK = RLock()
_SECRET_SERVICE_LOCK = RLock()
_SECRET_SERVICE_SINGLETON = None

from .application_data import ApplicationDataPaths


class SecretStorageError(RuntimeError):
    pass


class _WindowsDpapiStore:
    """Per-user Windows DPAPI fallback.

    Only DPAPI ciphertext is persisted. CryptProtectData binds ciphertext to the
    current Windows user profile, so copying the file to another account or
    machine does not reveal the secret.
    """

    class DATA_BLOB(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_byte))]

    CRYPTPROTECT_UI_FORBIDDEN = 0x1

    def __init__(self) -> None:
        paths = ApplicationDataPaths.from_env().ensure()
        self.path = paths.config / "secure-secrets.dpapi.json"
        self.lock_path = paths.config / "secure-secrets.dpapi.lock"
        # Instances are cheap and may be created from different request handlers,
        # so the real serialization primitive is the module-level lock above.
        self._lock = _DPAPI_PROCESS_LOCK

    @contextmanager
    def _file_lock(self):
        """Serialize DPAPI read/modify/write cycles across app processes on Windows."""
        self.lock_path.parent.mkdir(parents=True, exist_ok=True)
        fh = open(self.lock_path, "a+b")
        try:
            if os.name == "nt" or sys.platform.startswith("win"):
                import msvcrt
                fh.seek(0, os.SEEK_END)
                if fh.tell() == 0:
                    fh.write(b"0"); fh.flush()
                fh.seek(0)
                deadline = time.monotonic() + 2.0
                while True:
                    try:
                        msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
                        break
                    except OSError:
                        if time.monotonic() >= deadline:
                            raise
                        time.sleep(0.01)
            yield
        finally:
            try:
                if os.name == "nt" or sys.platform.startswith("win"):
                    import msvcrt
                    fh.seek(0)
                    msvcrt.locking(fh.fileno(), msvcrt.LK_UNLCK, 1)
            finally:
                fh.close()

    @staticmethod
    def _blob(data: bytes):
        if not data:
            return _WindowsDpapiStore.DATA_BLOB(0, None), None
        buf = ctypes.create_string_buffer(data)
        blob = _WindowsDpapiStore.DATA_BLOB(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_byte)))
        return blob, buf

    def _protect(self, value: str) -> str:
        raw = value.encode("utf-8")
        in_blob, keepalive = self._blob(raw)
        out_blob = self.DATA_BLOB()
        crypt32 = ctypes.WinDLL("crypt32", use_last_error=True)
        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        crypt32.CryptProtectData.restype = wintypes.BOOL
        kernel32.LocalFree.argtypes = [ctypes.c_void_p]
        kernel32.LocalFree.restype = wintypes.HLOCAL
        ok = crypt32.CryptProtectData(
            ctypes.byref(in_blob), "API Engineering Workspace", None, None, None,
            self.CRYPTPROTECT_UI_FORBIDDEN, ctypes.byref(out_blob),
        )
        _ = keepalive
        if not ok:
            raise ctypes.WinError()
        try:
            protected = ctypes.string_at(out_blob.pbData, out_blob.cbData)
            return base64.b64encode(protected).decode("ascii")
        finally:
            if out_blob.pbData:
                kernel32.LocalFree(ctypes.cast(out_blob.pbData, ctypes.c_void_p))

    def _unprotect(self, encoded: str) -> str:
        protected = base64.b64decode(encoded.encode("ascii"))
        in_blob, keepalive = self._blob(protected)
        out_blob = self.DATA_BLOB()
        crypt32 = ctypes.WinDLL("crypt32", use_last_error=True)
        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        crypt32.CryptUnprotectData.restype = wintypes.BOOL
        kernel32.LocalFree.argtypes = [ctypes.c_void_p]
        kernel32.LocalFree.restype = wintypes.HLOCAL
        ok = crypt32.CryptUnprotectData(
            ctypes.byref(in_blob), None, None, None, None,
            self.CRYPTPROTECT_UI_FORBIDDEN, ctypes.byref(out_blob),
        )
        _ = keepalive
        if not ok:
            raise ctypes.WinError()
        try:
            raw = ctypes.string_at(out_blob.pbData, out_blob.cbData)
            return raw.decode("utf-8")
        finally:
            if out_blob.pbData:
                kernel32.LocalFree(ctypes.cast(out_blob.pbData, ctypes.c_void_p))

    def _read(self) -> dict[str, str]:
        try:
            raw = json.loads(self.path.read_text("utf-8")) if self.path.exists() else {}
            return raw if isinstance(raw, dict) else {}
        except (OSError, ValueError, TypeError):
            return {}

    def _write(self, values: dict[str, str]) -> None:
        """Atomic unique-temp-file write with Windows sharing-violation retry."""
        self.path.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(prefix="secure-secrets-", suffix=".tmp", dir=self.path.parent)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                json.dump(values, fh, sort_keys=True)
                fh.flush()
                os.fsync(fh.fileno())
            last_exc = None
            for attempt in range(8):
                try:
                    os.replace(tmp_name, self.path)
                    tmp_name = ""
                    return
                except OSError as exc:
                    last_exc = exc
                    if getattr(exc, "winerror", None) not in (5, 32) and not isinstance(exc, PermissionError):
                        raise
                    time.sleep(min(0.25, 0.01 * (2 ** attempt)))
            if last_exc:
                raise last_exc
        finally:
            if tmp_name and os.path.exists(tmp_name):
                try: os.unlink(tmp_name)
                except OSError: pass

    def set_passwords(self, service: str, entries: dict[str, str]) -> None:
        if not entries:
            return
        with self._lock, self._file_lock():
            values = self._read()
            changed = False
            for account, value in entries.items():
                key = f"{service}\0{account}"
                encoded = values.get(key)
                if encoded:
                    try:
                        if self._unprotect(encoded) == value:
                            continue
                    except Exception:
                        pass
                values[key] = self._protect(value)
                changed = True
            if changed:
                self._write(values)

    def get_passwords(self, service: str, accounts: list[str]) -> dict[str, str]:
        if not accounts:
            return {}
        with self._lock, self._file_lock():
            values = self._read()
            out = {}
            for account in accounts:
                encoded = values.get(f"{service}\0{account}")
                if not encoded:
                    continue
                try: out[account] = self._unprotect(encoded)
                except Exception: continue
            return out

    def delete_passwords(self, service: str, accounts: list[str]) -> None:
        if not accounts:
            return
        with self._lock, self._file_lock():
            values = self._read()
            changed = False
            for account in accounts:
                if values.pop(f"{service}\0{account}", None) is not None:
                    changed = True
            if changed:
                self._write(values)

    def set_password(self, service: str, account: str, value: str) -> None:
        self.set_passwords(service, {account: value})

    def get_password(self, service: str, account: str) -> str | None:
        return self.get_passwords(service, [account]).get(account)

    def delete_password(self, service: str, account: str) -> None:
        self.delete_passwords(service, [account])


class SecretStorageService:
    """Secure OS-backed credential store.

    Primary backend is Python ``keyring`` (macOS Keychain / Windows Credential
    Manager). On Windows, if the installed keyring backend is unavailable or
    unusable, a DPAPI-backed local vault is used. The fallback persists only
    user-bound ciphertext and never writes plaintext secrets to workspace.db or
    JSON configuration.
    """

    SERVICE = "com.apiengineering.workspace"

    def __init__(self):
        self._keyring = None
        self._fallback = None
        self._keyring_error = ""
        self._keyring_usable = True
        self._cache: dict[str, str] = {}
        self._cache_lock = RLock()
        try:
            import keyring  # type: ignore
            self._keyring = keyring
        except Exception as exc:  # import/backend discovery can fail
            self._keyring_error = str(exc)
        if os.name == "nt" or sys.platform.startswith("win"):
            try:
                self._fallback = _WindowsDpapiStore()
            except Exception as exc:
                if not self._keyring_error:
                    self._keyring_error = str(exc)
        self._keyring_usable = self._keyring is not None
        if self._keyring is None and self._fallback is None:
            raise SecretStorageError(
                "OS credential storage is unavailable; install the desktop keyring runtime"
            )

    def _account(self, namespace: str, key: str) -> str:
        return f"{namespace}:{key}"

    def _try_keyring_set(self, account: str, value: str) -> bool:
        if self._keyring is None or not self._keyring_usable:
            return False
        try:
            self._keyring.set_password(self.SERVICE, account, value)
            return True
        except Exception as exc:
            self._keyring_error = str(exc)
            self._keyring_usable = False
            return False

    def _try_keyring_get(self, account: str) -> tuple[bool, str]:
        if self._keyring is None or not self._keyring_usable:
            return False, ""
        try:
            return True, self._keyring.get_password(self.SERVICE, account) or ""
        except Exception as exc:
            self._keyring_error = str(exc)
            self._keyring_usable = False
            return False, ""

    def set_many(self, namespace: str, values: dict[str, str]) -> None:
        if not values:
            return
        accounts = {self._account(namespace, key): str(value) for key, value in values.items()}
        with self._cache_lock:
            pending = {account: value for account, value in accounts.items() if self._cache.get(account) != value}
        if not pending:
            return
        keyring_ok = self._keyring is not None and self._keyring_usable
        if keyring_ok:
            for account, value in pending.items():
                if not self._try_keyring_set(account, value):
                    keyring_ok = False
                    break
        if keyring_ok:
            if self._fallback:
                try: self._fallback.delete_passwords(self.SERVICE, list(pending))
                except Exception: pass
        elif self._fallback:
            try:
                self._fallback.set_passwords(self.SERVICE, pending)
            except Exception as exc:
                raise SecretStorageError(f"Could not store secret using Windows DPAPI: {exc}") from exc
        else:
            detail = f": {self._keyring_error}" if self._keyring_error else ""
            raise SecretStorageError(f"Could not store secret in OS credential vault{detail}")
        with self._cache_lock:
            self._cache.update(pending)

    def get_many(self, namespace: str, keys: list[str]) -> dict[str, str]:
        if not keys:
            return {}
        account_by_key = {key: self._account(namespace, key) for key in keys}
        out: dict[str, str] = {}
        missing_accounts: list[str] = []
        reverse = {account: key for key, account in account_by_key.items()}
        with self._cache_lock:
            for key, account in account_by_key.items():
                if account in self._cache:
                    out[key] = self._cache[account]
                else:
                    missing_accounts.append(account)
        if not missing_accounts:
            return out

        # Prefer keyring while it is healthy. A backend exception disables it for
        # the life of this service so every secret does not pay the same failure.
        if self._keyring is not None and self._keyring_usable:
            for account in missing_accounts:
                ok, value = self._try_keyring_get(account)
                if not ok:
                    break
                if value:
                    key = reverse[account]
                    out[key] = value
                    with self._cache_lock:
                        self._cache[account] = value

        # If keyring is unavailable, empty, or failed part-way, cover unresolved
        # accounts in one DPAPI file read instead of one read per secret.
        unresolved = [a for a in missing_accounts if reverse[a] not in out]
        if unresolved and self._fallback:
            try:
                fallback_values = self._fallback.get_passwords(self.SERVICE, unresolved)
                for account, value in fallback_values.items():
                    key = reverse.get(account)
                    if key is not None:
                        out[key] = value
                        with self._cache_lock: self._cache[account] = value
            except Exception as exc:
                if not out:
                    raise SecretStorageError(f"Could not read secret using Windows DPAPI: {exc}") from exc
        return out

    def delete_many(self, namespace: str, keys: list[str]) -> None:
        if not keys:
            return
        accounts = [self._account(namespace, key) for key in keys]
        if self._keyring is not None and self._keyring_usable:
            for account in accounts:
                try: self._keyring.delete_password(self.SERVICE, account)
                except Exception as exc:
                    self._keyring_error = str(exc); self._keyring_usable = False; break
        if self._fallback:
            try: self._fallback.delete_passwords(self.SERVICE, accounts)
            except Exception: pass
        with self._cache_lock:
            for account in accounts:
                self._cache.pop(account, None)

    def set(self, namespace: str, key: str, value: str) -> None:
        self.set_many(namespace, {key: value})

    def get(self, namespace: str, key: str) -> str:
        return self.get_many(namespace, [key]).get(key, "")

    def delete(self, namespace: str, key: str) -> None:
        self.delete_many(namespace, [key])


def get_secret_storage_service() -> SecretStorageService:
    """Process singleton so secret cache, backend health and locks are shared."""
    global _SECRET_SERVICE_SINGLETON
    with _SECRET_SERVICE_LOCK:
        if _SECRET_SERVICE_SINGLETON is None:
            _SECRET_SERVICE_SINGLETON = SecretStorageService()
        return _SECRET_SERVICE_SINGLETON

