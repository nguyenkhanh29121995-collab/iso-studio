#!/usr/bin/env python3
"""Fill a studio with demo data: three API collections (public test APIs that answer for real) and two
environments, so Home, search and "Draw a collection" have something to show.

    python scripts/seed_demo.py --user admin --password '<password>'        # http://localhost:8080
    python scripts/seed_demo.py --url http://localhost:9000 --user admin --password '…'

Collections are imported the way the API workspace imports a Postman file (POST /api/import) and added to the
signed-in user's workspace. Running it again adds nothing that is already there (matched by name).
Standard library only.
"""
import argparse
import http.cookiejar
import json
import sys
import urllib.error
import urllib.request

def postman(name, description, items):
    return {"info": {"name": name, "description": description, "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"}, "item": items}

def req(name, method, url, body=None, headers=None, desc=""):
    r = {"method": method, "url": {"raw": url}, "header": [{"key": k, "value": v} for k, v in (headers or {}).items()], "description": desc}
    if body is not None:
        r["body"] = {"mode": "raw", "raw": json.dumps(body, indent=2), "options": {"raw": {"language": "json"}}}
    return {"name": name, "request": r}

def folder(name, items):
    return {"name": name, "item": items}

COLLECTIONS = [
    postman("Customer Portal API", "Customers, carts and the product catalogue (dummyjson.com).", [
        folder("Auth", [
            req("Sign in", "POST", "{{portal}}/auth/login", {"username": "emilys", "password": "emilyspass", "expiresInMins": 30}, {"Content-Type": "application/json"}),
            req("Current customer", "GET", "{{portal}}/auth/me", headers={"Authorization": "Bearer {{accessToken}}"}),
        ]),
        folder("Customers", [
            req("List customers", "GET", "{{portal}}/users?limit=5&select=firstName,lastName,email"),
            req("Customer by id", "GET", "{{portal}}/users/{{userId}}"),
            req("Register customer", "POST", "{{portal}}/users/add", {"firstName": "Lan", "lastName": "Nguyen", "age": 29}, {"Content-Type": "application/json"}),
        ]),
        folder("Carts", [
            req("Carts of a customer", "GET", "{{portal}}/carts/user/{{userId}}"),
        ]),
        folder("Products", [
            req("Search products", "GET", "{{portal}}/products/search?q=phone&limit=5"),
            req("Product", "GET", "{{portal}}/products/1"),
            req("Update price", "PUT", "{{portal}}/products/1", {"price": 899}, {"Content-Type": "application/json"}),
            req("Delete product", "DELETE", "{{portal}}/products/1"),
        ]),
    ]),
    postman("Blog Platform", "Posts, comments and authors (jsonplaceholder.typicode.com).", [
        req("List posts", "GET", "{{baseUrl}}/posts?_limit=10"),
        req("Post", "GET", "{{baseUrl}}/posts/1"),
        req("Create post", "POST", "{{baseUrl}}/posts", {"title": "Release notes", "body": "Iso Studio joins the API workspace and the diagram editor.", "userId": 1}, {"Content-Type": "application/json"}),
        req("Edit post", "PUT", "{{baseUrl}}/posts/1", {"id": 1, "title": "Release notes (edited)", "body": "…", "userId": 1}, {"Content-Type": "application/json"}),
        req("Delete post", "DELETE", "{{baseUrl}}/posts/1"),
        req("Comments of a post", "GET", "{{baseUrl}}/posts/1/comments"),
        req("Authors", "GET", "{{baseUrl}}/users"),
    ]),
    postman("HTTP Playground", "Request and response behaviour on httpbin.org.", [
        req("Echo GET", "GET", "{{httpbin}}/get?source=iso-studio"),
        req("Echo POST", "POST", "{{httpbin}}/post", {"hello": "studio"}, {"Content-Type": "application/json"}),
        req("Headers", "GET", "{{httpbin}}/headers"),
        req("UUID", "GET", "{{httpbin}}/uuid"),
        req("Not found", "GET", "{{httpbin}}/status/404"),
        req("Slow (1 s)", "GET", "{{httpbin}}/delay/1"),
    ]),
]

ENVIRONMENTS = {
    "Sandbox": [("baseUrl", "https://jsonplaceholder.typicode.com", "Public test API"), ("portal", "https://dummyjson.com", "Customer portal"), ("httpbin", "https://httpbin.org", "HTTP playground"), ("userId", "1", ""), ("accessToken", "", "Set by Sign in")],
    "UAT": [("baseUrl", "https://jsonplaceholder.typicode.com", "Public test API"), ("portal", "https://dummyjson.com", "Customer portal (UAT)"), ("httpbin", "https://httpbin.org", ""), ("userId", "2", "")],
}

def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--url", default="http://localhost:8080")
    ap.add_argument("--user", default="admin")
    ap.add_argument("--password", required=True)
    a = ap.parse_args()
    jar = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

    def call(method, path, data=None):
        body = None if data is None else json.dumps(data).encode()
        r = urllib.request.Request(a.url + path, data=body, method=method, headers={"Content-Type": "application/json", "Accept": "application/json", "X-Requested-With": "isodraw"})
        try:
            with op.open(r) as res:
                return json.loads(res.read() or b"{}")
        except urllib.error.HTTPError as e:
            return json.loads(e.read() or b"{}")

    # one account for the whole studio: sign in where the studio keeps it (the Diagram engine)
    me = call("POST", "/diagram/api/auth/login", {"email": a.user, "password": a.password})
    if not me.get("user"):
        sys.exit("Sign-in failed: %s" % (me.get("error") or "two-factor accounts cannot run this script"))
    if not call("GET", "/api/me").get("ok"):
        sys.exit("This account cannot use the API module.")
    ws = call("GET", "/api/workspace")
    data, rev = ws["data"], ws.get("rev")
    have = {c.get("name") for c in data.get("collections") or []}
    added = []
    for pm in COLLECTIONS:
        if pm["info"]["name"] in have:
            continue
        out = call("POST", "/api/import", pm)
        if not out.get("ok"):
            sys.exit("Import failed: %s" % out.get("error"))
        col = out["collection"]
        col["open"] = False
        data["collections"].append(col)
        added.append(col["name"])
    envs = data.get("envs") or {}
    for name, rows in ENVIRONMENTS.items():
        cur = envs.setdefault(name, [])
        keys = {v.get("k") for v in cur}
        cur.extend({"on": True, "k": k, "v": v, "d": d} for k, v, d in rows if k not in keys)
    data["envs"] = envs
    data["env"] = data.get("env") or "Sandbox"
    payload = {"collections": data["collections"], "envs": data["envs"], "env": data["env"]}
    if rev is not None:
        payload["baseRev"] = rev
    res = call("POST", "/api/workspace", payload)
    if not res.get("ok"):
        sys.exit("Saving the workspace failed: %s" % (res.get("error") or res))
    print("Added collections: %s" % (", ".join(added) or "none (already there)"))
    print("Environments: %s" % ", ".join(envs))

if __name__ == "__main__":
    main()
