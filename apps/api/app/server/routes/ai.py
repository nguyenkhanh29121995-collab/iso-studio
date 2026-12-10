"""Routes for /api/ai… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.

Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as
`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch
matched the route."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route):
    if route == "/api/ai/providers":
        builtin = [dict(id=k, **{kk: vv for kk, vv in v.items() if kk != "baseUrl" or k == "custom"})
                   for k, v in AI_PROVIDERS.items()]
        # Custom providers ride the same list so the picker and the settings
        # form treat them exactly like builtin ones. Never include the key.
        customs = [dict(id=p["id"], label=p.get("name") or p["id"],
                        style=p.get("style") or "openai", free=None, keyUrl="",
                        isCustom=True, defaultModel=p.get("defaultModel") or "",
                        baseUrl=p.get("baseUrl") or "",
                        models=[{"id": m, "label": m} for m in (p.get("models") or [])])
                   for p in ai_custom_providers()]
        return self._json({"ok": True, "providers": builtin + customs})

    if route == "/api/ai/custom-providers":
        if not is_admin():
            return self._json({"ok": False, "error": "Only an admin can view provider details."}, 403)
        def masked(p):
            out = {k: p.get(k) for k in ("id", "name", "style", "baseUrl",
                                         "defaultModel", "models", "headers")}
            k = p.get("apiKey") or ""
            out["hasKey"] = bool(k)
            out["keyHint"] = ("••••" + k[-4:]) if len(k) >= 4 else ("••••" if k else "")
            return out
        return self._json({"ok": True,
                           "providers": [masked(p) for p in ai_custom_providers()]})

    if route == "/api/ai/settings":
        s = ai_settings_for()
        provider = s.get("provider") or "gemini"
        keys = s.get("apiKeys") or {}

        def hint_for(k):
            return ("••••" + k[-4:]) if len(k) >= 4 else ("••••" if k else "")

        # Custom providers keep their key in their own row, not in apiKeys —
        # fold those in so the panel reports a saved key (and the eye button
        # works) for them exactly like for the builtin ones.
        custom_keys = {p["id"]: (p.get("apiKey") or "")
                       for p in ai_custom_providers() if p.get("apiKey")}
        key = keys.get(provider) or custom_keys.get(provider) or ""
        key_status = {pid: {"hasKey": bool(k), "keyHint": hint_for(k)}
                      for pid, k in list(keys.items()) + list(custom_keys.items()) if k}
        return self._json({"ok": True,
                           "provider": provider,
                           "model": s.get("model") or "",
                           "baseUrl": s.get("baseUrl") or "",
                           "featureProviders": s.get("featureProviders") if isinstance(s.get("featureProviders"), dict) else {},
                           # never echo a real key back — just enough to
                           # confirm one is on file, the same way a saved
                           # card only ever shows its last four digits.
                           "hasKey": bool(key),
                           "keyHint": hint_for(key),
                           # one per provider, so switching providers in an
                           # unsaved form can show that provider's own
                           # saved-key status without a round trip per click.
                           "keyStatus": key_status,
                           "canEdit": is_admin()})

    if route == "/api/ai/conversations":
        uid = current_user_id()
        ai_migrate_legacy_chat(uid)
        return self._json({"ok": True, "conversations": ai_conversations_payload(uid)})

    if route == "/api/ai/activity":
        uid = current_user_id()
        rows = store.all(
            "SELECT id, action, source, reason, confidence, changes, undoable, undone, created_at"
            " FROM ai_activity_log WHERE user_id = ? ORDER BY created_at DESC LIMIT 200", (uid,))
        for r in rows:
            try:
                r["changes"] = json.loads(r.pop("changes") or "{}")
            except (TypeError, ValueError):
                r["changes"] = {}
        return self._json({"ok": True, "activity": rows})

    if route == "/api/ai/automation-settings":
        return self._json({"ok": True, "settings": ai_automation_settings_for()})

    if route.startswith("/api/ai/conversations/"):
        convo = ai_conversation_get(route.rsplit("/", 1)[-1], current_user_id())
        if not convo:
            return self._json({"ok": False, "error": "No such conversation."}, 404)
        try:
            messages = json.loads(convo["messages"] or "[]")
        except (TypeError, ValueError):
            messages = []
        return self._json({"ok": True,
                           "messages": messages if isinstance(messages, list) else [],
                           "conversation": {"id": convo["id"], "title": convo["title"],
                                            "provider": convo["provider"] or "",
                                            "model": convo["model"] or ""}})
    return NOT_HANDLED


def post_1(self, route):
    if route == "/api/ai/activity/undo":
        data = self._read_json()
        activity_id = str(data.get("id") or "")
        rows = store.all("SELECT id,changes,undoable,undone FROM ai_activity_log WHERE id = ? AND user_id = ? LIMIT 1",
                         (activity_id, current_user_id()))
        if not rows:
            return self._json({"ok": False, "error": "AI activity was not found."}, 404)
        row = rows[0]
        if not row.get("undoable") or row.get("undone"):
            return self._json({"ok": False, "error": "This AI change cannot be undone."}, 409)
        try:
            changes = json.loads(row.get("changes") or "{}")
        except (TypeError, ValueError):
            changes = {}
        if changes.get("kind") != "docs-overlay" or not isinstance(changes.get("before"), dict):
            return self._json({"ok": False, "error": "No supported undo snapshot is attached to this activity."}, 409)
        before = changes["before"]
        collection_id = str(changes.get("collectionId") or "")
        docs_overlay_save(current_user_id(), "col:" + collection_id,
                          before.get("collection") if isinstance(before.get("collection"), dict) else {})
        for request_id, overlay in (before.get("requests") or {}).items():
            docs_overlay_save(current_user_id(), "req:" + str(request_id), overlay if isinstance(overlay, dict) else {})
        store.run("UPDATE ai_activity_log SET undone = 1 WHERE id = ? AND user_id = ?",
                  (activity_id, current_user_id()))
        return self._json({"ok": True, "collectionId": collection_id})

    if route == "/api/ai/settings":
        if not is_admin():
            return self._json({"ok": False, "error": "Only an admin can change the AI configuration."}, 403)
        data = self._read_json()
        if data.get("reveal"):
            # The eye button on the main key field. Builtin providers keep
            # their key in ai:shared; custom providers in their own row.
            s = ai_settings_for()
            pid = data.get("reveal")
            key = (s.get("apiKeys") or {}).get(pid) or ""
            if not key:
                prov = next((x for x in ai_custom_providers() if x["id"] == pid), None)
                key = (prov.get("apiKey") or "") if prov else ""
            if not key:
                return self._json({"ok": False, "error": "No saved key for this provider."}, 404)
            return self._json({"ok": False, "error": "Saved secrets cannot be revealed. Replace the key instead."}, 403)
        patch = {k: data.get(k) for k in ("provider", "model", "baseUrl", "featureProviders") if k in data}
        # An empty string here means "leave the saved key alone" — the
        # settings panel never has the real key to send back in the first
        # place (see the masked keyHint on the GET route above), so a blank
        # field on save must mean "unchanged", not "clear it".
        if data.get("apiKey"):
            patch["apiKey"] = data["apiKey"]
        if data.get("clearKey"):
            patch["clearKey"] = True
        try:
            ai_save_settings(patch)
        except Exception as exc:
            from .services.secrets import SecretStorageError
            if isinstance(exc, SecretStorageError):
                return self._json({"ok": False,
                                   "error": "Secure credential storage is unavailable: " + str(exc),
                                   "code": "SECRET_STORAGE_UNAVAILABLE"}, 503)
            raise
        return self._json({"ok": True})

    if route == "/api/ai/automation-settings":
        data = self._read_json()
        mode = data.get("mode")
        if mode not in ("manual", "assisted", "auto"):
            return self._json({"ok": False, "error": "Mode must be manual, assisted, or auto."}, 400)
        uid = current_user_id()
        overrides = data.get("overrides") if isinstance(data.get("overrides"), dict) else {}
        prev = ai_automation_settings_for(uid)
        store.upsert("ai_automation_settings", "user_id", {
            "user_id": uid, "mode": mode, "overrides": json.dumps(overrides), "updated_at": now_iso()})
        # Changing the mode is itself worth a line in the activity log —
        # it's a real, user-initiated change to how much autonomy the AI
        # layer has, which is exactly the kind of thing section 10's
        # audit trail exists to capture; a no-op save (same mode as
        # before) doesn't add a redundant entry.
        if prev.get("mode") != mode:
            log_ai_activity("Automation mode changed", "settings",
                            reason="Changed from %s to %s" % (prev.get("mode"), mode),
                            changes={"from": prev.get("mode"), "to": mode}, user_id=uid)
        return self._json({"ok": True, "settings": {"mode": mode, "overrides": overrides}})

    if route == "/api/ai/custom-providers":
        if not is_admin():
            return self._json({"ok": False, "error": "Only an admin can manage custom providers."}, 403)
        data = self._read_json()
        if data.get("reveal"):
            # P5 hardening: even administrators never receive a stored secret
            # back through the browser/API. A saved key can be replaced or
            # cleared, but not exfiltrated from the OS vault.
            pid = str(data["reveal"])
            prov = next((x for x in ai_custom_providers() if x["id"] == pid), None)
            if not prov or not prov.get("apiKey"):
                return self._json({"ok": False, "error": "No saved key for this provider."}, 404)
            return self._json({"ok": False, "error": "Saved secrets cannot be revealed. Replace the key instead."}, 403)
        if data.get("delete"):
            pid = str(data["delete"])
            providers = [p for p in ai_custom_providers() if p["id"] != pid]
            ai_custom_providers_save(providers)
            # A deleted provider can still be the active one — snap the
            # shared settings back to the first builtin so chat doesn't
            # point at an endpoint that no longer exists.
            s = ai_settings_for()
            if s.get("provider") == pid:
                ai_save_settings({"provider": "gemini", "model": "", "baseUrl": ""})
            return self._json({"ok": True})
        if data.get("test"):
            # Test the form as submitted (not the saved copy), so a key that
            # is mid-edit is what gets verified.
            prov, err = ai_sanitize_custom_provider(data.get("provider") or {})
            if err:
                return self._json({"ok": False, "error": err}, 400)
            prov = dict(prov, apiKey=str(data.get("apiKey") or "") or prov.get("apiKey") or "")
            text, error = ai_execute_request(
                {"provider": prov["id"], "baseUrl": prov["baseUrl"],
                 "model": data.get("model") or prov["defaultModel"],
                 "apiKeys": {}},
                [{"role": "user", "content": "Reply with the single word: ok"}], prov)
            if error:
                return self._json({"ok": False, "error": error})
            return self._json({"ok": True,
                               "reply": (text or "")[:120] or "(empty reply — but the endpoint answered)"})
        if data.get("fetchModels"):
            prov, err = ai_sanitize_custom_provider(data.get("provider") or {})
            if err:
                return self._json({"ok": False, "error": err}, 400)
            prov = dict(prov, apiKey=str(data.get("apiKey") or "") or prov.get("apiKey") or "")
            models, error = ai_fetch_remote_models(prov)
            if error:
                return self._json({"ok": False, "error": error})
            return self._json({"ok": True, "models": models})
        prov, err = ai_sanitize_custom_provider(data.get("provider") or {})
        if err:
            return self._json({"ok": False, "error": err}, 400)
        providers = [p for p in ai_custom_providers() if p["id"] != prov["id"]]
        providers.append(prov)
        ai_custom_providers_save(providers)
        return self._json({"ok": True, "id": prov["id"]})

    if route == "/api/ai/chat":
        data = self._read_json()
        messages = data.get("messages")
        if not isinstance(messages, list) or not messages:
            return self._json({"ok": False, "error": "No message to send."}, 400)
        # Credentials and session material are removed server-side.  UI
        # previews are helpful, but this is the actual privacy boundary.
        messages = EngineeringService(store).post("/api/ai/redact", {"payload": messages}, current_user_id())[0]["redacted"]
        feature = str(data.get("feature") or "chat")
        if feature not in AI_FEATURE_IDS:
            feature = "chat"
        settings = ai_settings_for_feature(feature, data.get("provider"), data.get("model"))
        # A conversation can run on a different provider/model than
        # whatever the shared settings currently default to — the picker
        # shown on a brand new conversation (and the tag every later
        # message in it carries) sends its choice here. The key for
        # whichever provider gets named still only ever comes from the
        # admin's own saved settings below, never from the request itself.
        provider = settings.get("provider") or "gemini"
        has_key = bool((settings.get("apiKeys") or {}).get(provider))
        if not has_key and provider != "ollama":
            has_key = ai_custom_provider_key(provider)
        if not has_key and provider != "ollama":
            return self._json({"ok": False, "error": "Ask an admin to add an API key in AI settings first."}, 400)
        text, error = ai_execute_request(settings, messages)
        if error:
            return self._json({"ok": False, "error": error})
        return self._json({"ok": True, "text": text})

    if route == "/api/ai/conversations":
        data = self._read_json()
        now = now_iso()
        cid = uuid.uuid4().hex
        store.run("INSERT INTO ai_conversations (id, user_id, title, provider, model,"
                  " messages, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
                  (cid, current_user_id(), "", data.get("provider") or None,
                   data.get("model") or None, "[]", now, now))
        return self._json({"ok": True, "id": cid})

    if route.startswith("/api/ai/conversations/"):
        tail = route[len("/api/ai/conversations/"):]
        if tail.endswith("/history"):
            data = self._read_json()
            messages = data.get("messages")
            if not isinstance(messages, list):
                return self._json({"ok": False, "error": "Expected a list of messages."}, 400)
            ai_conversation_save_messages(tail[:-len("/history")], current_user_id(), messages)
            return self._json({"ok": True})
        if not tail.endswith("/delete"):
            return self._json({"ok": False, "error": "Unknown AI route."}, 404)
        cid = tail[:-len("/delete")]
        store.run("DELETE FROM ai_conversations WHERE id = ? AND user_id = ?",
                  (cid, current_user_id()))
        return self._json({"ok": True})
    return NOT_HANDLED
