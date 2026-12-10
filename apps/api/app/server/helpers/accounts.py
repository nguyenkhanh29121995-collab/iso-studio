"""Workspace change answers and user-management helpers (V112–V113).

Moved out of app/_legacy.py (V113). These functions read the server's globals (store, now_iso, FEATURE_FLAGS, …):
app.server.helpers.bind() re-creates them with the _legacy namespace as their globals and puts them there, so
route modules and the Handler call them exactly as before.
"""
import calendar, hashlib, json, re, secrets, threading, time, uuid  # noqa: F401  (used through the bound globals too)


# ---- V113: answer with what changed since a page's revision --------------------------------------- #
def _workspace_changes(st, since):
    """{"rev", "delta"} when the page's revision is still remembered, {"rev", "data"} (everything) otherwise.
    V114: the remembered revision is compared through its per-collection signatures, worked out once — it is
    not unpacked (3.7 MB of JSON for 6 000 requests) on every call."""
    from .services.workspace_merge import delta
    uid = current_user_id()
    current = st.load_workspace(shared=True)         # read only — no copy
    rc, rev = st.rev_cache, current.get("rev")
    if since is not None and not rc.has(uid, since):
        st.flush_pending_revisions(uid)                  # saved a moment ago, not packed yet
    if since is None or not rc.has(uid, since):
        return {"rev": rev, "data": current}
    order = [c.get("id") for c in current.get("collections") or []]
    if since == rev:
        return {"rev": since, "delta": {"order": order, "collections": [], "envs": {}, "removedEnvs": [],
                                        "env": current.get("env")}}
    base_marks = rc.signatures(uid, since)
    if base_marks is None:
        return {"rev": rev, "data": current}
    stub = {"collections": [], "envs": dict.fromkeys(base_marks["envs"])}
    return {"rev": rev, "since": since, "delta": delta(stub, current, base_marks, rc.signatures(uid, rev, current))}


# ---- V112: user management -------------------------------------------------------------------- #
def _login_throttle():
    global LOGIN_THROTTLE
    try:
        return LOGIN_THROTTLE
    except NameError:
        from .services.user_admin import LoginThrottle
        LOGIN_THROTTLE = LoginThrottle()
        return LOGIN_THROTTLE


def account_flags(uid):
    """Per-account settings kept outside the users table (no schema change): mustChangePassword…"""
    try:
        rows = store.all("SELECT value FROM workspace_settings WHERE name = ?", ("acct:%s" % uid,))
        data = json.loads(rows[0]["value"]) if rows and rows[0].get("value") else {}
        return data if isinstance(data, dict) else {}
    except Exception:                                      # noqa: BLE001
        return {}


def set_account_flags(uid, **changes):
    data = account_flags(uid)
    data.update(changes)
    raw, stamp = json.dumps(data), now_iso()
    store.run("INSERT INTO workspace_settings (name, value, updated_at) VALUES (?, ?, ?)"
              " ON CONFLICT (name) DO UPDATE SET value = ?, updated_at = ?",
              ("acct:%s" % uid, raw, stamp, raw, stamp))
    return data


def end_user_sessions(uid, keep_token=None):
    """End every session of one account (all its windows go to the sign-in page at once). Returns how many."""
    with SESSIONS_LOCK:
        gone = [t for t, v in SESSIONS.items() if v.get("user_id") == uid and t != keep_token]
        for t in gone:
            SESSIONS.pop(t, None)
    return len(gone)


def user_sessions_info():
    """user id -> {'sessions': n, 'lastSeen': epoch seconds} for the Users list."""
    out = {}
    with SESSIONS_LOCK:
        for v in SESSIONS.values():
            row = out.setdefault(v.get("user_id"), {"sessions": 0, "lastSeen": 0})
            row["sessions"] += 1
            row["lastSeen"] = max(row["lastSeen"], v.get("last_seen") or v.get("created_at") or 0)
    return out


def record_sign_in(uid, ok, address, agent):
    """V113: the last 20 sign-in attempts of an account (time, address, browser, success) for Admin › Users."""
    try:
        flags = account_flags(uid)
        hist = list(flags.get("signIns") or [])
        hist.insert(0, {"at": now_iso(), "ip": str(address or "")[:64], "agent": str(agent or "")[:160], "ok": bool(ok)})
        set_account_flags(uid, signIns=hist[:20])
    except Exception:                                      # noqa: BLE001
        pass


def _invite_key(token):
    return "invite:" + hashlib.sha256(str(token or "").encode("utf-8")).hexdigest()


def invite_get(token):
    """The invitation behind a link (stored hashed: the database never holds a usable link)."""
    rows = store.all("SELECT value FROM workspace_settings WHERE name = ?", (_invite_key(token),))
    try:
        inv = json.loads(rows[0]["value"]) if rows else None
    except (TypeError, ValueError):
        inv = None
    return inv if isinstance(inv, dict) else None


def invite_list():
    out = []
    for r in store.all("SELECT name, value FROM workspace_settings WHERE name LIKE ?", ("invite:%",)):
        try:
            inv = json.loads(r["value"])
        except (TypeError, ValueError):
            continue
        if isinstance(inv, dict) and not inv.get("usedAt"):
            inv["id"] = r["name"].split(":", 1)[1][:16]
            inv["expired"] = (inv.get("expiresAt") or "") < now_iso()
            out.append(inv)
    return sorted(out, key=lambda x: x.get("createdAt") or "", reverse=True)


def delete_owned_data(uid):
    """V113: Delete user… › also delete their workspace — every row the account owns."""
    removed = 0
    for table in list(Store.OWNED_TABLES) + ["workspace_history"]:
        try:
            n = store.all("SELECT COUNT(*) AS n FROM %s WHERE user_id = ?" % table, (uid,))[0]["n"] or 0
            if n:
                store.run("DELETE FROM %s WHERE user_id = ?" % table, (uid,))
                removed += int(n)
        except Exception:                                  # noqa: BLE001
            pass
    for name in ("wsrev:%s" % uid, "acct:%s" % uid):
        store.run("DELETE FROM workspace_settings WHERE name = ?", (name,))
    store._ws_rev.pop(uid, None)
    return removed


def other_enabled_admins(uid):
    rows = store.all("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND enabled = 1 AND id <> ?", (uid,))
    return int(rows[0]["n"] or 0) if rows else 0


def sign_out_non_admins():
    """V111: end every session that does not belong to an administrator. Returns how many ended."""
    roles = {row["id"]: row["role"] for row in store.all("SELECT id, role FROM users")} if store is not None else {}
    with SESSIONS_LOCK:
        gone = [t for t, v in SESSIONS.items() if roles.get(v.get("user_id")) != "admin"]
        for t in gone:
            SESSIONS.pop(t, None)
    return len(gone)
