"""Postman collection v2.1 export (moved out of app/_legacy.py in V54).

export_collection(collection, variables) → a document the real Postman can import: requests, folders,
the collection's documentation, authorization (incl. OAuth 2.0), scripts and variables. Secret
variable values are exported empty; a request set to "No Auth" is written as explicit "noauth"
(an absent auth means "inherit" in Postman).
"""
from __future__ import annotations

import uuid


def _postman_auth(a):
    a = a or {}
    t = a.get("type")
    if t == "bearer":
        return {"type": "bearer", "bearer": [{"key": "token", "value": a.get("token", ""), "type": "string"}]}
    if t == "basic":
        return {"type": "basic", "basic": [{"key": "username", "value": a.get("user", ""), "type": "string"},
                                           {"key": "password", "value": a.get("pass", ""), "type": "string"}]}
    if t == "apikey":
        return {"type": "apikey", "apikey": [{"key": "key", "value": a.get("key", ""), "type": "string"},
                                             {"key": "value", "value": a.get("val", ""), "type": "string"},
                                             {"key": "in", "value": a.get("addTo", "header"), "type": "string"}]}
    if t == "oauth2":
        grant = {"client_credentials": "client_credentials", "refresh_token": "refresh_token",
                 "authorization_code": "authorization_code"}.get(a.get("grantType") or "client_credentials", "client_credentials")
        pairs = [("accessToken", a.get("token", "")), ("tokenType", "Bearer"), ("addTokenTo", "header"),
                 ("grant_type", grant), ("accessTokenUrl", a.get("tokenUrl", "")), ("clientId", a.get("clientId", "")),
                 ("clientSecret", a.get("clientSecret", "")), ("scope", a.get("scope", "")),
                 ("redirect_uri", a.get("redirectUri", ""))]
        return {"type": "oauth2", "oauth2": [{"key": k, "value": v, "type": "string"} for k, v in pairs if v != ""]}
    if t == "none":
        return {"type": "noauth"}
    return None                     # "inherit" (or unknown): Postman inherits when auth is absent


def _postman_events(pre, tests):
    events = []
    if (pre or "").strip():
        events.append({"listen": "prerequest", "script": {"type": "text/javascript", "exec": pre.split("\n")}})
    if (tests or "").strip():
        events.append({"listen": "test", "script": {"type": "text/javascript", "exec": tests.split("\n")}})
    return events


def export_collection(col, variables=None):
    """Produce a file the real Postman can import — requests, folders and (V27) the collection's
    documentation, authorization, scripts and variables."""
    live = lambda arr: [x for x in (arr or []) if x.get("k")]
    folder_docs = col.get("folderDocs") or {}
    def export_item(it):
        request = it.get("req") or {}
        if it.get("folder") or ("method" not in request and "url" not in request):
            node = {"name": it.get("name", "Folder"),
                    "item": [export_item(child) for child in it.get("items", [])]}
            if (folder_docs.get(it.get("id")) or "").strip():
                node["description"] = folder_docs[it["id"]]
            return node
        r = request
        body_mode = (r.get("body") or {}).get("mode", "none")
        body = {}
        if body_mode == "raw":
            body = {"mode": "raw", "raw": r["body"].get("raw", ""),
                    "options": {"raw": {"language": r["body"].get("lang", "json")}}}
        elif body_mode == "urlenc":
            body = {"mode": "urlencoded",
                    "urlencoded": [{"key": x["k"], "value": x["v"], "disabled": not x["on"]}
                                   for x in live(r["body"].get("urlenc"))]}
        elif body_mode == "form":
            # Postman's own collection format marks a file field with
            # type:"file" and a "src" path rather than type:"text" +
            # "value" — hard-coding every row as type:"text" and reading
            # x["v"] unconditionally (a plain dict [] lookup, not .get())
            # meant a file row — which this app stores as fileName/
            # fileMime/fileData, never a "v" key at all — crashed this
            # export outright with a KeyError the moment a collection
            # containing one was exported. There's no way to carry the
            # actual file bytes through Postman's own JSON export format
            # (it only ever references a local file path, "src", never
            # embeds content), so a file row's name is carried in "src" as
            # the closest available substitute — not something Postman
            # itself can re-upload on import, but at least accurately
            # named and no longer a crash.
            def _form_field(x):
                if x.get("fileData"):
                    return {"key": x.get("k", ""), "type": "file",
                            "src": x.get("fileName", ""), "disabled": not x.get("on")}
                return {"key": x.get("k", ""), "value": x.get("v", ""), "type": "text",
                        "disabled": not x.get("on")}
            body = {"mode": "formdata",
                    "formdata": [_form_field(x) for x in live(r["body"].get("form"))]}
        # "No Auth" must be explicit (noauth): a request without auth inherits the collection's in Postman.
        auth = _postman_auth(r.get("auth"))
        node = {"name": it.get("name", "Request"),
                "request": {"method": r.get("method", "GET"),
                            "header": [{"key": x["k"], "value": x["v"],
                                        "disabled": not x["on"]}
                                       for x in live(r.get("headers"))],
                            "url": {"raw": r.get("url", "")}}}
        if body:
            node["request"]["body"] = body
        if auth:
            node["request"]["auth"] = auth
        if (r.get("description") or "").strip():
            node["request"]["description"] = r["description"]
        events = _postman_events(r.get("preRequest"), r.get("tests"))
        if events:
            node["event"] = events
        return node

    items = [export_item(it) for it in col.get("items", [])]
    info = {"_postman_id": uuid.uuid4().hex,
            "name": col.get("name", "Collection"),
            "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"}
    if (col.get("description") or "").strip():
        info["description"] = col["description"]
    out = {"info": info, "item": items}
    col_auth = _postman_auth(col.get("auth"))
    if col_auth and col_auth.get("type") != "noauth":
        out["auth"] = col_auth
    events = _postman_events(col.get("preRequest"), col.get("tests"))
    if events:
        out["event"] = events
    if variables:
        out["variable"] = [{"key": v.get("name"), "value": "" if v.get("secret") else str(v.get("value", "")),
                            "type": "secret" if v.get("secret") else "default",
                            **({"disabled": True} if not v.get("enabled", True) else {})}
                           for v in variables if v.get("name")]
    return out
