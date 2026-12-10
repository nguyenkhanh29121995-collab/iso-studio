"""Routes for /api/misc… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.

Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as
`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch
matched the route."""
from . import NOT_HANDLED  # noqa: F401


def get_1(self, route):
    if route.startswith("/mock/"):
        return self.serve_mock(route[len("/mock/"):])
    return NOT_HANDLED


def get_2(self, route, frontend_dir):
    if route in ("/", "/index.html", "/ui", "/ui/") and os.path.isfile(os.path.join(frontend_dir, "index.html")):
        with open(os.path.join(frontend_dir, "index.html"), "rb") as f:
            body = f.read()
        banner = stale_banner_html(FRONTEND_STALE)          # V101: the served UI is older than the sources
        if banner and b"</body>" in body:
            body = body.replace(b"</body>", banner.encode("utf-8") + b"</body>", 1)
        return self._send_static(body, "text/html; charset=utf-8", "no-store")
    if is_frontend_root_asset(route):
        filename = route.lstrip("/")
        asset = os.path.realpath(os.path.join(frontend_dir, filename))
        # Enforce the directory boundary: the route filter above is a shape
        # check, this is the security check.
        if (not asset.startswith(_frontend_root(frontend_dir) + os.sep)
                or not os.path.isfile(asset)):
            return self.send_error(404)
        body, etag = read_static_file(asset)
        # Self-hosted Monaco is versioned by the package, not per release: a day of caching.
        # V109: a helper script requested with the build's content hash (?v=<sha256[:10]>, written into
        # index.html at build time) gets a new URL whenever it changes, so the browser keeps it for good
        # instead of downloading all ~40 helper scripts again on every start. Anything else revalidates
        # with its ETag (a 304 with no body when unchanged).
        if route.startswith("/monaco/"):
            policy = "public, max-age=86400"
        elif static_has_content_hash(urllib.parse.urlsplit(self.path).query):
            policy = "public, max-age=31536000, immutable"
        else:
            policy = "no-cache, must-revalidate"
        return self._send_static(body, _static_type(asset, "application/javascript"), policy, asset, etag)
    if route.startswith("/assets/") or route.startswith("/ui/assets/"):
        asset_dir = os.path.join(_frontend_root(frontend_dir), "assets")
        relative_asset = route[len("/ui/"):] if route.startswith("/ui/") else route.lstrip("/")
        asset = os.path.realpath(os.path.join(frontend_dir, relative_asset))
        if not asset.startswith(asset_dir + os.sep) or not os.path.isfile(asset):
            return self.send_error(404)
        body, etag = read_static_file(asset)
        return self._send_static(body, _static_type(asset, "application/octet-stream"),
                                 "public, max-age=31536000, immutable", asset, etag)
    if route in ("/classic", "/classic/"):
        if not os.path.exists(UI_FILE):
            return self.send_error(500, "postman-clone.html is missing next to app.py")
        with open(UI_FILE, "rb") as f:
            html = f.read()
        # The UI is one file that changes often; a cached copy makes edits look
        # like they did not apply.
        return self._send_static(html, "text/html; charset=utf-8", "no-store, must-revalidate", UI_FILE)
    return NOT_HANDLED
