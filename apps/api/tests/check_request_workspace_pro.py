import threading
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import _legacy


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/redirect":
            self.send_response(302)
            self.send_header("Location", "/ok")
            self.end_headers()
            return
        if self.path == "/large":
            body = b"x" * 200_000
        else:
            body = b'{"ok":true}'
        self.send_response(200)
        self.send_header("Content-Type", "application/json" if self.path != "/large" else "text/plain")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_args):
        pass


def main():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}"
    try:
        r = _legacy.perform({"method": "GET", "url": base + "/redirect", "headers": {}, "settings": {}}, log=False)
        assert r["status"] == 200
        assert len(r["redirects"]) == 1
        assert len(r["timeline"]) == 2

        r = _legacy.perform({"method": "GET", "url": base + "/large", "headers": {}, "settings": {"maxResponseBytes": 65536}}, log=False)
        assert r["truncated"] is True
        assert len(r["body"]) == 65536

        _legacy.CONSOLE.clear()
        _legacy.console_add(
            {"method": "POST", "url": base, "raw": '{"password":"secret","access_token":"abc"}'},
            {"status": 200, "statusText": "OK", "time": 1, "headers": {"set-cookie": "sid=secret"}, "body": '{"token":"secret"}'},
            {"Authorization": "Bearer abc", "X-Api-Key": "xyz"},
            user_id="u",
        )
        dumped = repr(_legacy.CONSOLE[-1])
        assert "abc" not in dumped and "xyz" not in dumped and "secret" not in dumped

        runtime = Path("frontend/src/runtime/workspaceRuntime.js").read_text(encoding="utf-8")
        for marker in ("$timestamp", "maxResponseBytes", "proxyUrl", "oauthFetchToken", "validateRequestDraft", "t.st==='timing'"):
            assert marker in runtime, marker
        print("Request Workspace Pro: PASS")
    finally:
        srv.shutdown()


if __name__ == "__main__":
    main()
