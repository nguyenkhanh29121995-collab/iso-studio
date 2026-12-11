"""Routes for /api/accounts… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.

Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as
`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch
matched the route."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route, qs):
    if route == "/api/studio/accounts":
        # Iso Studio (gateway only): this engine's accounts not moved to the Diagram engine yet
        if not studio_from_gateway(self.headers):
            return self._json({"ok": False, "error": "Only the studio gateway may call this."}, 403)
        rows = store.all("SELECT id, username, display_name, role, enabled, password_hash, email FROM users"
                         " WHERE external_id IS NULL ORDER BY created_at")
        return self._json({"ok": True, "accounts": [
            {"id": r["id"], "username": r["username"], "displayName": r.get("display_name") or r["username"],
             "role": r["role"], "enabled": bool(r["enabled"]), "passwordHash": r["password_hash"],
             "email": r.get("email") or None} for r in rows]})

    if route == "/api/login-help":
        # V115.1 (public): is this a brand-new database? Paths only for someone on this computer.
        if not database_is_new():
            return self._json({"ok": True, "newDatabase": False})
        address = self.client_address[0] if getattr(self, "client_address", None) else ""
        local = address in ("127.0.0.1", "::1", "::ffff:127.0.0.1") and not self.headers.get("X-Forwarded-For")
        out = {"ok": True, "newDatabase": True, "local": local}
        if local:
            out["dataDir"] = DATA_DIR
            out["passwordFile"] = INITIAL_PASSWORD_FILE if os.path.exists(INITIAL_PASSWORD_FILE) else None
            out["otherData"] = OTHER_DATA_FOUND
        return self._json(out)

    if route.startswith("/api/invite/"):
        # V113: what an invitation link offers (public)
        inv = invite_get(route.rsplit("/", 1)[-1])
        if not inv or inv.get("usedAt"):
            return self._json({"ok": False, "error": "This invitation is no longer valid (it was used or revoked)."}, 404)
        if (inv.get("expiresAt") or "") < now_iso():
            return self._json({"ok": False, "error": "This invitation has expired. Ask the administrator for a new one."}, 410)
        return self._json({"ok": True, "username": inv.get("username") or "", "displayName": inv.get("displayName") or "",
                           "role": inv.get("role") or "user", "expiresAt": inv.get("expiresAt")})
    if route in ("/api/me", "/api/account/current"):
        u = current_user()
        if not u:
            return self._json({"ok": False}, 401)
        viewing = None
        if is_viewing_as():
            rows = store.all("SELECT id, username, display_name FROM users WHERE id = ?",
                             (current_user_id(),))
            viewing = rows[0] if rows else None
        return self._json({"ok": True,
            "user": {"id": u["id"], "username": u["username"],
                    "displayName": u.get("display_name") or u["username"], "role": u["role"],
                    "email": u.get("email") or None, "studio": studio_mode(),
                    # V112: an administrator set a temporary password — the page asks for a new one first
                    # (Iso Studio: the studio asks for it, at its own sign-in)
                    "mustChangePassword": not studio_mode() and bool(account_flags(u["id"]).get("mustChangePassword"))},
            "viewingAs": {"id": viewing["id"], "username": viewing["username"],
                          "displayName": viewing.get("display_name") or viewing["username"]}
                         if viewing else None})

    if route == "/api/admin/users":
        if not is_admin():
            return self._json({"ok": False, "error": "Admins only."}, 403)
        rows = store.all("SELECT id, username, display_name, role, enabled, created_at,"
                         " last_login_at FROM users ORDER BY created_at")
        counts = {r["user_id"]: r["n"] for r in store.all(
            "SELECT user_id, COUNT(*) AS n FROM collections WHERE user_id IS NOT NULL"
            " GROUP BY user_id")}
        # V112: more of what an administrator needs at a glance
        req_counts = {r["user_id"]: r["n"] for r in store.all(
            "SELECT user_id, COUNT(*) AS n FROM requests WHERE user_id IS NOT NULL GROUP BY user_id")}
        sessions = user_sessions_info()
        throttle = _login_throttle()
        now = time.time()
        for r in rows:
            r["collectionCount"] = counts.get(r["id"], 0)
            r["requestCount"] = req_counts.get(r["id"], 0)
            info = sessions.get(r["id"]) or {}
            r["sessions"] = info.get("sessions", 0)
            r["lastActive"] = (time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(info["lastSeen"])) + "Z") if info.get("lastSeen") else None
            r["online"] = bool(info.get("lastSeen") and now - info["lastSeen"] < 120)
            r["enabled"] = bool(r.get("enabled"))
            flags = account_flags(r["id"])
            r["mustChangePassword"] = bool(flags.get("mustChangePassword"))
            r["passwordChangedAt"] = flags.get("passwordChangedAt")
            r.update(throttle.status(r["username"], now))
            r["isSelf"] = r["id"] == (current_user() or {}).get("id")
            r["signIns"] = (flags.get("signIns") or [])[:10]
        return self._json({"ok": True, "users": rows, "me": (current_user() or {}).get("id"), "invites": invite_list()})

    if route == "/api/admin/access-log":
        if not is_admin():
            return self._json({"ok": False, "error": "Admins only."}, 403)
        after = (qs.get("after") or [""])[0]
        db_rows = store.all("SELECT * FROM access_log WHERE created_at > ?"
                            " ORDER BY created_at DESC LIMIT 300", (after,)) if after else \
                  store.all("SELECT * FROM access_log ORDER BY created_at DESC LIMIT 300")
        # A request logged in the last second (at most) may still be sitting in
        # the write buffer rather than the table itself — folded in here so the
        # view is never behind by however long the next flush happens to be.
        with ACCESS_LOG_LOCK:
            pending = [{"id": r[0], "ip": r[1], "method": r[2], "route": r[3],
                       "username": r[4], "created_at": r[5]}
                      for r in ACCESS_LOG_BUFFER if r[5] > after]
        items = sorted(pending + db_rows, key=lambda e: e["created_at"], reverse=True)[:300]
        last = items[0]["created_at"] if items else after
        return self._json({"ok": True, "items": items, "last": last})
    return NOT_HANDLED


def post_1(self, route):
    # An admin looking at someone else's workspace can look, not touch — every
    # write route needs a real owner, and "whoever the admin is currently
    # viewing" is not it. The two exceptions let the admin actually get back
    # to their own account.
    if is_viewing_as() and route not in ("/api/admin/view-as", "/api/logout"):
        return self._json({"ok": False,
                           "error": "Read-only — you are viewing another user's data."}, 403)
    if stale_workspace_write(self, route):
        return self._json({"ok": False, "stale": True,
                           "error": "This page belongs to another workspace (user switched) — not saved."}, 409)
    u = current_user()
    if (u and not studio_mode() and route.startswith("/api/") and not route.startswith(("/api/change-password", "/api/logout", "/api/login",
                                                                    "/api/workspace", "/api/recovery/", "/api/feature-flags", "/api/ping"))
            and account_flags(u["id"]).get("mustChangePassword")):
        # V112: signed in with a temporary password set by an administrator — choose a new one first
        return self._json({"ok": False, "passwordChange": True,
                           "error": "Choose a new password before making changes."}, 403)
    return NOT_HANDLED



def post_2(self, route):
    if route == "/api/studio/accounts/link":
        # Iso Studio (gateway only): these accounts were moved to the Diagram engine — {links: {id here: id there}}
        if not studio_from_gateway(self.headers):
            return self._json({"ok": False, "error": "Only the studio gateway may call this."}, 403)
        links = (self._read_json() or {}).get("links") or {}
        linked = 0
        for uid, ext in list(links.items())[:5000]:
            uid, ext = str(uid), str(ext or "").strip()
            if not ext:
                continue
            row = store.all("SELECT id, external_id FROM users WHERE id = ?", (uid,))
            if not row or row[0].get("external_id"):
                continue
            # someone signed in through the studio before the move: that newer, empty account gives way
            for other in store.all("SELECT id FROM users WHERE external_id = ?", (ext,)):
                # (kept, disabled, out of the move: external_id "replaced:<id>")
                store.run("UPDATE users SET external_id = ?, enabled = 0 WHERE id = ?", ("replaced:" + other["id"], other["id"]))
                print("[studio] account %s replaced by the moved account %s" % (other["id"], uid))
            store.run("UPDATE users SET external_id = ? WHERE id = ?", (ext, uid))
            linked += 1
        return self._json({"ok": True, "linked": linked})

    if studio_mode() and (route in ("/api/login", "/api/change-password", "/api/invite/accept", "/api/admin/users")
                          or route.startswith("/api/admin/invite")):
        return self._json({"ok": False, "studioManaged": True,
                           "error": "Accounts are managed by the studio (Admin panel → Users): sign-in, passwords and invitations are there."}, 409)

    if route == "/api/invite/accept":
        # V113: an invited person creates their account (public: they have none yet) and is signed in
        from app.services.user_admin import check_username, check_display_name, check_password
        data = self._read_json() or {}
        inv = invite_get(data.get("token"))
        if not inv or inv.get("usedAt"):
            return self._json({"ok": False, "error": "This invitation is no longer valid."}, 404)
        if (inv.get("expiresAt") or "") < now_iso():
            return self._json({"ok": False, "error": "This invitation has expired. Ask for a new one."}, 410)
        username = (inv.get("username") or str(data.get("username") or "")).strip()
        problem = check_username(username) or check_display_name(data.get("displayName")) or check_password(data.get("password"), username)
        if problem:
            return self._json({"ok": False, "error": problem}, 400)
        if store.all("SELECT id FROM users WHERE LOWER(username) = ?", (username.lower(),)):
            return self._json({"ok": False, "error": "That username is taken — choose another."}, 400)
        new_id = uuid.uuid4().hex
        store.run("INSERT INTO users (id, username, password_hash, display_name, role, enabled, created_at, last_login_at)"
                  " VALUES (?,?,?,?,?,?,?,?)",
                  (new_id, username, hash_password(str(data.get("password"))), str(data.get("displayName") or "").strip() or username,
                   inv.get("role") if inv.get("role") in ("user", "admin") else "user", 1, now_iso(), now_iso()))
        inv["usedAt"], inv["usedBy"] = now_iso(), username
        store.run("UPDATE workspace_settings SET value = ? WHERE name = ?", (json.dumps(inv), _invite_key(data.get("token"))))
        try:
            FEATURE_FLAGS.note_action("user", {"username": username, "id": new_id, "role": inv.get("role")},
                                      text="%s joined through an invitation from %s" % (username, inv.get("createdBy")))
        except Exception:                                  # noqa: BLE001
            pass
        record_sign_in(new_id, True, self.client_address[0] if getattr(self, "client_address", None) else "", self.headers.get("User-Agent"))
        token = new_session(new_id)
        payload = json.dumps({"ok": True}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Set-Cookie", "%s=%s; Path=/; Max-Age=%d; HttpOnly; SameSite=Lax" % (SESSION_COOKIE, token, SESSION_MAX_AGE))
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        return self.wfile.write(payload)

    if route == "/api/login":
        data = self._read_json()
        username = str(data.get("username") or "").strip()
        password = str(data.get("password") or "")
        address = self.client_address[0] if getattr(self, "client_address", None) else ""
        throttle = _login_throttle()
        wait = throttle.wait_seconds(username, address)
        if wait:
            # V112: too many failed attempts in a row for this username / from this address
            return self._json({"ok": False, "locked": True, "retryAfter": wait,
                               "error": "Too many failed sign-ins. Try again in %d minute%s." % ((wait + 59) // 60, "" if wait <= 60 else "s")}, 429)
        rows = store.all("SELECT * FROM users WHERE username = ? AND enabled = 1", (username,))
        if not rows:
            # V112: usernames are matched without regard to case when that is unambiguous
            rows = store.all("SELECT * FROM users WHERE LOWER(username) = ? AND enabled = 1", (username.lower(),))
            rows = rows if len(rows) == 1 else []
        # One message for "no such user" and "wrong password" alike — telling
        # them apart just hands an attacker a free username-enumeration tool.
        if not rows or not verify_password(password, rows[0]["password_hash"]):
            throttle.failure(username, address)
            if rows:
                record_sign_in(rows[0]["id"], False, address, self.headers.get("User-Agent"))   # V113
            return self._json({"ok": False, "error": "Incorrect username or password."}, 401)
        user = rows[0]
        throttle.success(user["username"]); throttle.success(username)
        refusal = FEATURE_FLAGS.login_refusal(user)        # V111: maintenance / sign-ins paused (admins always may)
        if refusal:
            return self._json({"ok": False, "error": refusal[1], "maintenance": refusal[0] == 503}, refusal[0])
        store.run("UPDATE users SET last_login_at = ? WHERE id = ?", (now_iso(), user["id"]))
        record_sign_in(user["id"], True, address, self.headers.get("User-Agent"))              # V113
        token = new_session(user["id"])
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Set-Cookie", "%s=%s; Path=/; Max-Age=%d; HttpOnly; SameSite=Lax"
                         % (SESSION_COOKIE, token, SESSION_MAX_AGE))
        payload = json.dumps({"ok": True, "user": {"id": user["id"], "username": user["username"],
            "displayName": user.get("display_name") or user["username"], "role": user["role"]}}).encode()
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        return self.wfile.write(payload)

    if route == "/api/logout":
        token = self._cookie(SESSION_COOKIE)
        if token:
            with SESSIONS_LOCK:
                SESSIONS.pop(token, None)
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Set-Cookie", "%s=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax" % SESSION_COOKIE)
        payload = b'{"ok": true}'
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        return self.wfile.write(payload)

    if route == "/api/change-password":
        data = self._read_json()
        u = current_user()
        if not verify_password(str(data.get("current") or ""), u["password_hash"]):
            return self._json({"ok": False, "error": "Current password is incorrect."}, 400)
        new_pw = str(data.get("newPassword") or "")
        from app.services.user_admin import check_password
        problem = check_password(new_pw, u["username"])
        if problem:
            return self._json({"ok": False, "error": problem}, 400)
        if verify_password(new_pw, u["password_hash"]):
            return self._json({"ok": False, "error": "Choose a password different from the current one."}, 400)
        store.run("UPDATE users SET password_hash = ? WHERE id = ?",
                 (hash_password(new_pw), u["id"]))
        forget_initial_password(u["id"])                   # V115.1: the first-run password file is no longer needed
        set_account_flags(u["id"], mustChangePassword=False, passwordChangedAt=now_iso())
        # V112: the old password no longer opens anything — other signed-in windows / devices are signed out
        ended = end_user_sessions(u["id"], keep_token=self._cookie(SESSION_COOKIE))
        return self._json({"ok": True, "otherSessionsEnded": ended})

    if route == "/api/admin/users":
        if not is_admin():
            return self._json({"ok": False, "error": "Admins only."}, 403)
        from app.services.user_admin import check_username, check_display_name, check_password, ROLES
        data = self._read_json() or {}
        me = current_user()
        bad = lambda msg, field=None: self._json({"ok": False, "error": msg, "field": field}, 400)

        def target(uid):
            # served from the row cache — V113 fixed its key, so an UPDATE of this table refreshes it
            rows = store.all("SELECT * FROM users WHERE id = ?", (uid,))
            return rows[0] if rows else None

        def audit(text):
            try:
                FEATURE_FLAGS.note_action("user", me, text=text)
            except Exception:                              # noqa: BLE001
                pass

        # ---- V113: invitations
        if data.get("invite"):
            inv = data["invite"] if isinstance(data["invite"], dict) else {}
            want = str(inv.get("username") or "").strip()
            if want:
                problem = check_username(want)
                if problem:
                    return bad(problem, "inviteUsername")
                if store.all("SELECT id FROM users WHERE LOWER(username) = ?", (want.lower(),)):
                    return bad("That username is taken.", "inviteUsername")
            role = inv.get("role") or "user"
            if role not in ROLES:
                return bad("Role must be user or admin.", "inviteRole")
            try:
                days = max(1, min(30, int(inv.get("days") or 7)))
            except (TypeError, ValueError):
                days = 7
            token = secrets.token_urlsafe(24)
            record = {"username": want, "displayName": str(inv.get("displayName") or "").strip()[:80], "role": role,
                      "createdBy": me["username"], "createdAt": now_iso(),
                      "expiresAt": time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(time.time() + days * 86400)) + "Z"}
            raw, stamp = json.dumps(record), now_iso()
            store.run("INSERT INTO workspace_settings (name, value, updated_at) VALUES (?, ?, ?)", (_invite_key(token), raw, stamp))
            audit("invited %s (%s, %d days)" % (want or "someone", role, days))
            return self._json({"ok": True, "token": token, "path": "/invite/" + token, "expiresAt": record["expiresAt"]})
        if data.get("revokeInvite"):
            key = "invite:" + str(data["revokeInvite"])
            rows = store.all("SELECT name FROM workspace_settings WHERE name LIKE ?", (key + "%",))
            for r in rows:
                store.run("DELETE FROM workspace_settings WHERE name = ?", (r["name"],))
            audit("revoked an invitation")
            return self._json({"ok": True, "revoked": len(rows)})

        # ---- V113: several accounts at once (same rules as one at a time)
        if data.get("bulk"):
            b = data["bulk"] if isinstance(data["bulk"], dict) else {}
            act, ids = b.get("action"), [i for i in (b.get("ids") or []) if isinstance(i, str)][:500]
            if act not in ("signOut", "disable", "enable", "unlock", "delete"):
                return bad("Unknown bulk action.")
            results, done = {}, 0
            for uid in ids:
                t = target(uid)
                if not t:
                    results[uid] = "No such user."; continue
                if act == "signOut":
                    if t["id"] == me["id"]:
                        results[uid] = "skipped (you)"; continue
                    end_user_sessions(t["id"])
                elif act == "unlock":
                    _login_throttle().unlock(t["username"])
                elif act in ("disable", "delete"):
                    if t["id"] == me["id"]:
                        results[uid] = "You can't %s your own account." % act; continue
                    if t["role"] == "admin" and t["enabled"] and not other_enabled_admins(t["id"]):
                        results[uid] = "The last active administrator stays."; continue
                    if act == "disable":
                        store.run("UPDATE users SET enabled = 0 WHERE id = ?", (t["id"],))
                    else:
                        if b.get("withData"):
                            delete_owned_data(t["id"])
                        store.run("DELETE FROM users WHERE id = ?", (t["id"],))
                        store.run("DELETE FROM workspace_settings WHERE name = ?", ("acct:%s" % t["id"],))
                    end_user_sessions(t["id"])
                elif act == "enable":
                    store.run("UPDATE users SET enabled = 1 WHERE id = ?", (t["id"],))
                results[uid] = "ok"; done += 1
            audit("%s %d account%s" % ({"signOut": "signed out", "disable": "disabled", "enable": "enabled",
                                        "unlock": "unlocked", "delete": "deleted"}[act], done, "" if done == 1 else "s"))
            return self._json({"ok": True, "done": done, "results": results})

        # ---- quick actions
        action = data.get("action")
        if action in ("signOut", "unlock"):
            t = target(data.get("id"))
            if not t:
                return self._json({"ok": False, "error": "No such user."}, 404)
            if action == "signOut":
                n = end_user_sessions(t["id"], keep_token=self._cookie(SESSION_COOKIE) if t["id"] == me["id"] else None)
                audit("signed out %s (%d session%s)" % (t["username"], n, "" if n == 1 else "s"))
                return self._json({"ok": True, "signedOut": n})
            _login_throttle().unlock(t["username"])
            audit("unlocked sign-in for %s" % t["username"])
            return self._json({"ok": True})

        # ---- delete
        if data.get("delete"):
            t = target(data["delete"])
            if not t:
                return self._json({"ok": False, "error": "No such user."}, 404)
            if t["id"] == me["id"]:
                return bad("You can't delete your own account.")
            if t["role"] == "admin" and t["enabled"] and not other_enabled_admins(t["id"]):
                return bad("This is the last active administrator — make someone else an administrator first.")
            if "confirm" in data and str(data.get("confirm") or "").strip() != t["username"]:
                return bad("Type the username to confirm.", "confirm")
            removed = delete_owned_data(t["id"]) if data.get("withData") else 0      # V113
            store.run("DELETE FROM users WHERE id = ?", (t["id"],))
            store.run("DELETE FROM workspace_settings WHERE name = ?", ("acct:%s" % t["id"],))
            end_user_sessions(t["id"])
            audit("deleted %s%s" % (t["username"], " and their workspace (%d rows)" % removed if data.get("withData") else ""))
            return self._json({"ok": True, "removedRows": removed})

        # ---- edit
        uid = data.get("id")
        if uid:
            t = target(uid)
            if not t:
                return self._json({"ok": False, "error": "No such user."}, 404)
            fields, args, notes, end_sessions = [], [], [], False
            if "displayName" in data:
                name = str(data.get("displayName") or "").strip() or t["username"]
                problem = check_display_name(name)
                if problem:
                    return bad(problem, "displayName")
                fields.append("display_name = ?"); args.append(name)
            if "role" in data:
                role = data.get("role")
                if role not in ROLES:
                    return bad("Role must be user or admin.", "role")
                if role != t["role"]:
                    if t["id"] == me["id"]:
                        return bad("You can't change your own role — ask another administrator.", "role")
                    if t["role"] == "admin" and not other_enabled_admins(t["id"]):
                        return bad("This is the last active administrator — make someone else an administrator first.", "role")
                    fields.append("role = ?"); args.append(role)
                    notes.append("role → " + role)
                    end_sessions = end_sessions or role == "user"
            if "enabled" in data:
                enabled = 1 if data.get("enabled") else 0
                if enabled != (1 if t["enabled"] else 0):
                    if t["id"] == me["id"] and not enabled:
                        return bad("You can't disable your own account.", "enabled")
                    if not enabled and t["role"] == "admin" and not other_enabled_admins(t["id"]):
                        return bad("This is the last active administrator — make someone else an administrator first.", "enabled")
                    fields.append("enabled = ?"); args.append(enabled)
                    notes.append("enabled" if enabled else "disabled")
                    end_sessions = end_sessions or not enabled
            if data.get("password"):
                problem = check_password(data["password"], t["username"])
                if problem:
                    return bad(problem, "password")
                fields.append("password_hash = ?"); args.append(hash_password(data["password"]))
                notes.append("password reset")
                forget_initial_password(uid)               # V115.1
                end_sessions = True
            if fields:
                args.append(uid)
                store.run("UPDATE users SET %s WHERE id = ?" % ", ".join(fields), tuple(args))
            if data.get("password") or "mustChangePassword" in data:
                changes = {}
                if "mustChangePassword" in data:
                    changes["mustChangePassword"] = bool(data.get("mustChangePassword")) and t["id"] != me["id"]
                if data.get("password"):
                    changes["passwordChangedAt"] = now_iso()
                set_account_flags(uid, **changes)
            ended = end_user_sessions(uid, keep_token=self._cookie(SESSION_COOKIE) if uid == me["id"] else None) if end_sessions else 0
            if notes:
                audit("%s: %s" % (t["username"], ", ".join(notes)))
            return self._json({"ok": True, "sessionsEnded": ended})

        # ---- create
        username = str(data.get("username") or "").strip()
        problem = check_username(username)
        if problem:
            return bad(problem, "username")
        if store.all("SELECT id FROM users WHERE LOWER(username) = ?", (username.lower(),)):
            return bad("That username is taken.", "username")
        display = str(data.get("displayName") or "").strip() or username
        problem = check_display_name(display)
        if problem:
            return bad(problem, "displayName")
        password = str(data.get("password") or "")
        problem = check_password(password, username)
        if problem:
            return bad(problem, "password")
        role = data.get("role") or "user"
        if role not in ROLES:
            return bad("Role must be user or admin.", "role")
        new_id = uuid.uuid4().hex
        store.run("INSERT INTO users (id, username, password_hash, display_name, role,"
                 " enabled, created_at) VALUES (?,?,?,?,?,?,?)",
                 (new_id, username, hash_password(password), display, role, 1, now_iso()))
        if data.get("mustChangePassword"):
            set_account_flags(new_id, mustChangePassword=True)
        audit("created %s (%s)" % (username, role))
        return self._json({"ok": True, "id": new_id})

    if route == "/api/admin/view-as":
        if not is_admin():
            return self._json({"ok": False, "error": "Admins only."}, 403)
        data = self._read_json()
        target = data.get("userId") or None
        if target:
            rows = store.all("SELECT id FROM users WHERE id = ?", (target,))
            if not rows:
                return self._json({"ok": False, "error": "No such user."}, 404)
        token = self._cookie(SESSION_COOKIE)
        with SESSIONS_LOCK:
            if studio_mode():
                sess = getattr(self, "_aew_session", None)
                if sess is not None:
                    sess["viewing_as"] = target
            elif token in SESSIONS:
                SESSIONS[token]["viewing_as"] = target
        return self._json({"ok": True})
    return NOT_HANDLED
