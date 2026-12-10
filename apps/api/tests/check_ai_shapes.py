"""Regression checks for chat gateways that are only OpenAI-compatible in spirit."""

import pathlib
import sys
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import app._legacy as legacy
from app._legacy import ai_chat_request, ai_extract_response_text, ai_extract_sse_text, ai_provider_request_target


cases = [
    ({"choices": [{"message": {"content": "chat"}}]}, "chat"),
    ({"choices": [{"message": {"content": [{"type": "text", "text": "blocks"}]}}]}, "blocks"),
    ({"output_text": "responses"}, "responses"),
    ({"output": [{"content": [{"type": "output_text", "text": "output"}]}]}, "output"),
    ({"content": [{"type": "text", "text": "anthropic"}]}, "anthropic"),
    ({"candidates": [{"content": {"parts": [{"text": "gemini"}]}}]}, "gemini"),
    ({"data": {"response": "router"}}, "router"),
    ({"result": {"choices": [{"delta": {"content": "delta"}}]}}, "delta"),
]

for payload, expected in cases:
    actual = ai_extract_response_text(payload)
    assert actual == expected, (payload, actual, expected)

assert ai_extract_response_text({"usage": {"total_tokens": 10}}) is None
assert ai_extract_sse_text(b'data: {"choices":[{"delta":{"content":"stream"}}]}\n\ndata: [DONE]\n') == "stream"
original_settings, original_custom = legacy.ai_settings_for, legacy.ai_custom_providers
try:
    legacy.ai_settings_for = lambda: {"provider":"gemini", "model":"workspace-model", "apiKeys":{},
                                      "featureProviders":{"docs":{"provider":"ollama", "model":"docs-model"}}}
    legacy.ai_custom_providers = lambda: []
    routed = legacy.ai_settings_for_feature("docs")
    assert routed["provider"] == "ollama" and routed["model"] == "docs-model"
    explicit = legacy.ai_settings_for_feature("docs", "openai", "explicit-model")
    assert explicit["provider"] == "openai" and explicit["model"] == "explicit-model"
finally:
    legacy.ai_settings_for, legacy.ai_custom_providers = original_settings, original_custom
_, path, style = ai_provider_request_target("https://router.test/v1/chat/completions", "openai")
assert (path, style) == ("/v1/chat/completions", "openai")
_, path, style = ai_provider_request_target("https://router.test/v1/responses", "openai")
assert (path, style) == ("/v1/responses", "openai-responses")
_, path, style = ai_provider_request_target("https://router.test/v1", "openai-responses")
assert (path, style) == ("/v1/responses", "openai-responses")

captured = {}
class RouterFixture(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path == "/redirect/responses":
            self.send_response(301)
            self.send_header("Location", "/v1/responses")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        captured["path"] = self.path
        captured["authorization"] = self.headers.get("Authorization")
        captured["body"] = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)))
        body = b'{"output_text":"ok"}'
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def log_message(self, *_args):
        pass

server = ThreadingHTTPServer(("127.0.0.1", 0), RouterFixture)
thread = threading.Thread(target=server.serve_forever, daemon=True)
thread.start()
try:
    override = {"id":"router", "name":"TokenRouter", "style":"openai-responses",
                "baseUrl":"http://127.0.0.1:%d/v1/responses" % server.server_port,
                "apiKey":"secret", "defaultModel":"model"}
    text, error = ai_chat_request({"provider":"router", "model":"model", "apiKeys":{}},
                                  [{"role":"user", "content":"hello"}], override)
    assert (text, error) == ("ok", None)
    assert captured["path"] == "/v1/responses"
    assert captured["authorization"] == "Bearer secret"
    assert captured["body"]["stream"] is False and "input" in captured["body"]
    redirect_override = dict(override, baseUrl="http://127.0.0.1:%d/redirect" % server.server_port)
    text, error = ai_chat_request({"provider":"router", "model":"model", "apiKeys":{}},
                                  [{"role":"user", "content":"redirect"}], redirect_override)
    assert (text, error) == ("ok", None)
    assert captured["path"] == "/v1/responses"
    assert captured["authorization"] == "Bearer secret"
finally:
    server.shutdown()
    server.server_close()

print({"passed": len(cases) + 11, "checks": ["OpenAI Chat", "Responses API", "Anthropic", "Gemini", "TokenRouter wrappers", "SSE", "per-feature routing", "full endpoint normalization", "custom-provider key and request", "safe same-host redirects"]})
