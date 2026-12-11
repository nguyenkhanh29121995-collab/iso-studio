# V96 — cURL body auto-beautify + Beautify repair

- cURL pasted into the request URL now formats JSON raw bodies immediately when the payload is valid JSON.
- Handles one extra JSON-string/shell-escape layer commonly produced by copied cURL commands.
- Beautify now reads the current contenteditable body back into the request model before formatting, so it never formats a stale value.
- Beautify uses strict JSON parsing and reports invalid JSON instead of silently returning the unchanged body as if formatting succeeded.
- Existing request/history/UI persistence behavior remains unchanged.
- Dist cache key bumped to `v96-curl-body-beautify`.
