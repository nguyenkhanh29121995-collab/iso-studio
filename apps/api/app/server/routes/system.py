"""Routes for /api/system… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.

Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as
`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch
matched the route."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route):
    # Commercial product services are deliberately handled before the legacy
    # route tree so recovery/diagnostics remain available even when optional
    # feature modules are unhealthy.
    if route == "/api/storage/config":
        return self._json({"ok": True, "config": _storage_view(), "activeEngine": getattr(store, "kind", "unknown")})
    return NOT_HANDLED


def get_2(self, route, qs):
    if route == "/api/backups":
        from .services.backup import BackupService
        return self._json({"ok": True, "items": BackupService(APP_PATHS).list()})

    if route == "/api/recovery/sessions":
        from .services.recovery import RecoveryService
        return self._json({"ok": True, "items": RecoveryService(APP_PATHS).list_sessions()})

    if route == "/api/recovery/session":
        from .services.recovery import RecoveryService
        started = time.perf_counter()
        session_id = str((qs.get("id") or ["desktop"])[0])
        session = RecoveryService(APP_PATHS).load_session(session_id)
        if isinstance(session, dict) and isinstance(session.get("payload"), dict):
            session = dict(session)
            session["payload"] = _hydrate_workspace_payload(session["payload"], current_user_id())
        elapsed = round((time.perf_counter() - started) * 1000, 2)
        OBSERVABILITY.observe("recovery.load_ms", elapsed)
        return self._json({"ok": True, "session": session, "serverMs": elapsed})
    return NOT_HANDLED


def get_3(self, route, qs):
    if route == "/api/maintenance/retention":
        # V103: Settings › Data Safety › Data retention
        if RETENTION_SERVICE is None:
            return self._json({"ok": False, "error": "Retention service is unavailable."}, 503)
        return self._json({"ok": True, "canEdit": is_admin(), "retention": RETENTION_SERVICE.snapshot(),
                           "categories": RETENTION_SERVICE.stats()})
    if route == "/api/observability":
        hours = max(1, min(168, int((qs.get("hours") or ["24"])[0] or 24)))
        return self._json({"ok": True, "runtime": OBSERVABILITY.snapshot(include_events=True),
                           "workspace": metrics_summary(hours),
                           "retention": RETENTION_SERVICE.snapshot() if RETENTION_SERVICE is not None else None})

    if route == "/api/performance/baseline":
        from .services.performance_baseline import evaluate_runtime, recommended_runtime
        runtime_obs = OBSERVABILITY.snapshot(include_events=False)
        request_snap = REQUEST_EXECUTOR.snapshot().as_dict()
        persist_snap = PERSISTENCE_EXECUTOR.snapshot().as_dict()
        ai_snap = AI_EXECUTOR.snapshot().as_dict()
        return self._json({
            "ok": True,
            "gate": evaluate_runtime(runtime_obs, request_snap, persist_snap, ai_snap),
            "recommendation": recommended_runtime(storage_kind=getattr(store, "kind", "unknown")),
            "database": store.concurrency_snapshot(),
            "runtime": {"request": request_snap, "persistence": persist_snap, "ai": ai_snap},
        })
    return NOT_HANDLED


def get_4(self, route):
    if route == "/api/ping":
        return self._json({"ok": True, "insecure": INSECURE,
                           "storage": store.kind, "storageNote": store.note,
                           "platform": sys.platform})
    return NOT_HANDLED


def get_5(self, route, qs):
    if route == "/api/console":
        after = int((qs.get("after") or ["0"])[0])
        entries, last = console_since(after)
        return self._json({"ok": True, "entries": entries, "last": last})

    if route.startswith("/api/console/"):
        entry = console_entry(int(route.rsplit("/", 1)[-1] or 0))
        if not entry:
            return self._json({"ok": False, "error": "No such console entry."}, 404)
        return self._json({"ok": True, "entry": entry})
    return NOT_HANDLED


def get_6(self, route, qs):
    if route == "/api/db/connections":
        uid = current_user_id()
        rows = store.all("SELECT id, user_id, name, engine, config, created_at, updated_at "
                         "FROM user_db_connections WHERE user_id = ? ORDER BY created_at DESC", (uid,))
        return self._json({"ok": True, "connections": [db_connection_public(r) for r in rows]})

    if route == "/api/db/tables":
        uid = current_user_id()
        cid = (qs.get("connection") or [""])[0]
        rows = store.all("SELECT * FROM user_db_connections WHERE id = ? AND user_id = ?", (cid, uid))
        if not rows:
            return self._json({"ok": False, "error": "No such connection."}, 404)
        try:
            cfg = json.loads(rows[0].get("config") or "{}")
        except (TypeError, ValueError):
            cfg = {}
        engine = rows[0]["engine"]
        try:
            con, _ = user_db_connect(engine, cfg)
            try:
                tables = user_db_list_tables(con, engine)
            finally:
                con.close()
        except UserDBError as e:
            return self._json({"ok": False, "error": str(e)})
        return self._json({"ok": True, "tables": tables})

    if route == "/api/db/columns":
        uid = current_user_id()
        cid = (qs.get("connection") or [""])[0]
        table = (qs.get("table") or [""])[0]
        rows = store.all("SELECT * FROM user_db_connections WHERE id = ? AND user_id = ?", (cid, uid))
        if not rows:
            return self._json({"ok": False, "error": "No such connection."}, 404)
        try:
            cfg = json.loads(rows[0].get("config") or "{}")
        except (TypeError, ValueError):
            cfg = {}
        engine = rows[0]["engine"]
        try:
            con, _ = user_db_connect(engine, cfg)
            try:
                columns = user_db_list_columns(con, engine, table)
            finally:
                con.close()
        except UserDBError as e:
            return self._json({"ok": False, "error": str(e)})
        for c in columns:
            gen, opts = fake_auto_detect_generator(c)
            c["suggestedGenerator"] = gen
            c["suggestedOptions"] = opts
        return self._json({"ok": True, "columns": columns})
    return NOT_HANDLED


def post_1(self, route):
    if route == "/api/storage/config":
        data = self._read_json()
        try:
            config = _save_storage_config(data.get("config") or {})
            password = str(data.get("password") or "")
            if password:
                _storage_secret_service().set("postgres", "default", password)
            return self._json({"ok": True, "config": _storage_view(), "restartRequired": config["engine"] != getattr(store, "kind", "")})
        except Exception as exc:
            return self._json({"ok": False, "error": str(exc)}, 400)

    if route == "/api/storage/test":
        data = self._read_json(); incoming = data.get("config") or _load_storage_config()
        try:
            config = dict(_STORAGE_DEFAULTS); config.update(incoming)
            password = str(data.get("password") or "") or _storage_password()
            conn = _postgres_connect_from_config(config, password, timeout=5)
            cur = conn.cursor(); cur.execute("SELECT 1"); cur.fetchone(); cur.close(); conn.close()
            return self._json({"ok": True, "message": "PostgreSQL connection successful."})
        except Exception as exc:
            return self._json({"ok": False, "error": str(exc)}, 400)

    if route == "/api/storage/migrate":
        # Browser/dev mode has no native Tauri command, so run the exact same
        # isolated migration CLI in a child process. The password is passed
        # through the child environment, never argv/process-list.
        import subprocess
        data = self._read_json(); direction = str(data.get("direction") or "")
        if direction not in ("sqlite-to-postgres", "postgres-to-sqlite"):
            return self._json({"ok": False, "error": "Unsupported migration direction."}, 400)
        try:
            config = _load_storage_config(); password = _storage_password()
            if not password: raise RuntimeError("No PostgreSQL password is stored in the OS credential vault.")
            env = os.environ.copy(); env["DATABASE_URL"] = _postgres_dsn_from_config(config, password)
            env["API_WORKSPACE_REQUIRE_POSTGRES"] = "1" if direction == "sqlite-to-postgres" else "0"
            entry = os.path.join(HERE, "app.py")
            args = [sys.executable, entry, "0", "--storage-migrate", direction, "--data-dir", str(APP_PATHS.root)]
            if direction == "postgres-to-sqlite": args.append("--sqlite")
            completed = subprocess.run(args, env=env, capture_output=True, text=True, timeout=180)
            if completed.returncode != 0:
                raise RuntimeError((completed.stderr or completed.stdout or "Migration failed").strip())
            return self._json({"ok": True, "message": "Migration %s completed." % direction})
        except Exception as exc:
            return self._json({"ok": False, "error": str(exc)}, 400)

    if route == "/api/maintenance/retention/policy":
        if not is_admin():
            return self._json({"ok": False, "error": "Only an admin can change data retention."}, 403)
        if RETENTION_SERVICE is None:
            return self._json({"ok": False, "error": "Retention service is unavailable."}, 503)
        try:
            policy = RETENTION_SERVICE.save_policy((self._read_json() or {}).get("policyDays") or {})
        except ValueError as exc:
            return self._json({"ok": False, "error": str(exc)}, 400)
        return self._json({"ok": True, "policy": policy, "categories": RETENTION_SERVICE.stats()})

    if route == "/api/maintenance/retention/run":
        if not is_admin():
            return self._json({"ok": False, "error": "Admin required."}, 403)
        if RETENTION_SERVICE is None:
            return self._json({"ok": False, "error": "Retention service is unavailable."}, 503)
        return self._json({"ok": True, "retention": RETENTION_SERVICE.run_once()})

    if route == "/api/backups/create":
        from .services.backup import BackupService
        try:
            item = BackupService(APP_PATHS).create("manual")
            return self._json({"ok": True, "backup": item})
        except Exception as exc:
            return self._json({"ok": False, "error": str(exc)}, 500)

    if route == "/api/backups/restore":
        from .services.backup import BackupService
        data = self._read_json()
        try:
            result = BackupService(APP_PATHS).restore(str(data.get("path") or ""))
            globals()["RESTART_REQUIRED"] = True
            return self._json({"ok": True, "result": result, "restartRequired": True})
        except Exception as exc:
            return self._json({"ok": False, "error": str(exc)}, 400)

    if route == "/api/diagnostics/export":
        from .services.diagnostics import DiagnosticsService
        try:
            item = DiagnosticsService(APP_PATHS, "1.0.0").export(
                store, runtime=_request_capacity_snapshot(),
                retention=RETENTION_SERVICE.snapshot() if RETENTION_SERVICE is not None else {})
            return self._json({"ok": True, "diagnostic": item})
        except Exception as exc:
            return self._json({"ok": False, "error": str(exc)}, 500)

    if route == "/api/recovery/session":
        from .services.recovery import RecoveryService
        started = time.perf_counter()
        data = self._read_json(); session_id = str(data.get("sessionId") or "desktop")
        uid = current_user_id(); raw_payload = data.get("payload") or {}
        key, save_lock = _recovery_session_lock(uid, session_id)
        with save_lock:
            seq = raw_payload.get("seq") if isinstance(raw_payload, dict) else None
            previous = RECOVERY_LAST_SEQ.get(key, -1)
            if seq is not None and seq <= previous:
                elapsed = round((time.perf_counter() - started) * 1000, 2)
                OBSERVABILITY.observe("recovery.save_ms", elapsed)
                return self._json({"ok": True, "stale": True, "serverMs": elapsed})
            secure_started = time.perf_counter()
            recovery_warnings = []
            payload = _secure_workspace_payload(raw_payload, uid, recovery_warnings)
            secure_ms = round((time.perf_counter() - secure_started) * 1000, 2)
            session = RecoveryService(APP_PATHS).save_session(session_id, payload)
            if seq is not None:
                RECOVERY_LAST_SEQ[key] = seq
        elapsed = round((time.perf_counter() - started) * 1000, 2)
        OBSERVABILITY.observe("recovery.secure_ms", secure_ms)
        OBSERVABILITY.observe("recovery.save_ms", elapsed)
        return self._json({"ok": True, "session": session, "serverMs": elapsed, "secureMs": secure_ms})

    if route == "/api/recovery/session/clear":
        from .services.recovery import RecoveryService
        data = self._read_json(); RecoveryService(APP_PATHS).clear_session(str(data.get("sessionId") or "desktop"))
        return self._json({"ok": True})
    return NOT_HANDLED


def post_2(self, route):
    if route == "/api/data":
        name = urllib.parse.unquote(self.headers.get("X-Filename", "data.csv"))
        try:
            header, rows = read_data_file(name, self._body())
            return self._json({"ok": True, "columns": header, "rows": rows,
                               "count": len(rows), "name": name})
        except Exception as e:                             # noqa: BLE001
            return self._json({"ok": False, "error": str(e)}, 400)
    return NOT_HANDLED


def post_3(self, route):
    if route == "/api/db/connections":
        data = self._read_json()
        uid = current_user_id()
        if data.get("delete"):
            store.run("DELETE FROM user_db_connections WHERE id = ? AND user_id = ?", (data["delete"], uid))
            return self._json({"ok": True})
        engine = str(data.get("engine") or "").strip()
        if engine not in ("sqlite", "postgres", "mysql"):
            return self._json({"ok": False, "error": "engine must be sqlite, postgres, or mysql."})
        name = str(data.get("name") or "").strip() or "Connection"
        cid = data.get("id")
        is_update = bool(cid)
        new_config = data.get("config") or {}
        if is_update:
            owned = store.all("SELECT * FROM user_db_connections WHERE id = ? AND user_id = ?", (cid, uid))
            if not owned:
                return self._json({"ok": False, "error": "No such connection."}, 404)
            # A password left masked (the UI never gets the real one back
            # to re-submit) means "keep whatever is already saved" — only
            # an ACTUAL new password value overwrites it, so re-saving a
            # connection's name without retyping its password can never
            # accidentally blank the password out.
            if new_config.get("password") in (None, "", "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022"):
                try:
                    old_cfg = json.loads(owned[0].get("config") or "{}")
                except (TypeError, ValueError):
                    old_cfg = {}
                new_config = dict(new_config)
                new_config["password"] = old_cfg.get("password", "")
        else:
            cid = uuid.uuid4().hex
        row = {"id": cid, "user_id": uid, "name": name, "engine": engine,
               "config": json.dumps(new_config, ensure_ascii=False), "updated_at": now_iso()}
        if not is_update:
            row["created_at"] = now_iso()
        store.upsert("user_db_connections", "id", row)
        saved = store.all("SELECT * FROM user_db_connections WHERE id = ?", (cid,))
        return self._json({"ok": True, "connection": db_connection_public(saved[0])})

    if route == "/api/db/test":
        data = self._read_json()
        uid = current_user_id()
        engine, cfg = self._db_route_engine_config(data, uid)
        if engine is None:
            return self._json({"ok": False, "error": cfg})
        try:
            con, _ = user_db_connect(engine, cfg)
            con.close()
        except UserDBError as e:
            return self._json({"ok": False, "error": str(e)})
        return self._json({"ok": True})

    if route == "/api/db/fake-preview" or route == "/api/db/fake-insert":
        data = self._read_json()
        uid = current_user_id()
        engine, cfg = self._db_route_engine_config(data, uid)
        if engine is None:
            return self._json({"ok": False, "error": cfg})
        table = str(data.get("table") or "").strip()
        columns_spec = data.get("columns") or []
        try:
            row_count = max(1, min(int(data.get("rows") or 10), 5000))
        except (TypeError, ValueError):
            row_count = 10
        if not table:
            return self._json({"ok": False, "error": "No table selected."})
        if not columns_spec:
            return self._json({"ok": False, "error": "No columns selected."})
        try:
            user_db_quote_ident(engine, table)
            for c in columns_spec:
                user_db_quote_ident(engine, c.get("name"))
        except UserDBError as e:
            return self._json({"ok": False, "error": str(e)})
        rng = random.Random()
        rows = []
        for i in range(row_count):
            rows.append({c["name"]: fake_generate_value(c.get("generator"), c.get("options"), i, rng)
                         for c in columns_spec})
        if route == "/api/db/fake-preview":
            return self._json({"ok": True, "rows": rows})
        # fake-insert: actually writes to the user's own target database,
        # all as one transaction — either every generated row lands, or
        # (on any single row failing, e.g. a unique-constraint clash) none
        # of them do, rather than leaving the table half-seeded.
        started = time.time()
        try:
            con, paramstyle = user_db_connect(engine, cfg)
        except UserDBError as e:
            return self._json({"ok": False, "error": str(e)})
        try:
            cur = con.cursor()
            col_names = [c["name"] for c in columns_spec]
            quoted_table = user_db_quote_ident(engine, table)
            quoted_cols = ", ".join(user_db_quote_ident(engine, n) for n in col_names)
            placeholder = "?" if paramstyle == "qmark" else "%s"
            placeholders = ", ".join([placeholder] * len(col_names))
            sql = "INSERT INTO %s (%s) VALUES (%s)" % (quoted_table, quoted_cols, placeholders)
            inserted = 0
            try:
                for row in rows:
                    cur.execute(sql, tuple(row[n] for n in col_names))
                    inserted += 1
                con.commit()
            except Exception as e:                             # noqa: BLE001
                con.rollback()
                return self._json({"ok": False, "error": "Insert failed: %s" % e,
                                    "rowsAttempted": len(rows), "rowsInserted": 0})
            finally:
                cur.close()
        finally:
            con.close()
        elapsed_ms = round((time.time() - started) * 1000, 1)
        return self._json({"ok": True, "rowsInserted": inserted, "elapsedMs": elapsed_ms})
    return NOT_HANDLED
