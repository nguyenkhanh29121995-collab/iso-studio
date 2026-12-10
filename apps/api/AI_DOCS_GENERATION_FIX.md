# AI Generate Docs fix

This build fixes two Generate Docs failure modes:

1. Interactive-only/chat-only providers (for example a ChatGPT Free browser bridge) are not treated as structured documentation APIs. If another configured API-key provider is available, Docs automatically retries there. Otherwise the UI receives a clear instruction to choose an API-capable Docs provider.
2. Documentation generation is split into batches of 8 endpoints. The previous single response could contain up to 80 endpoint descriptions and was frequently truncated by smaller/free models, producing invalid JSON.

The documentation JSON parser now also accepts JSON inside Markdown fences, surrounding prose, trailing commas, and safe Python-style dictionaries. A compact repair request is attempted once for a non-JSON batch. Valid batches are preserved even if another batch fails.

Regression checks:
- tests/check_server.py: 8/8 passed
- tests/check_discovery.py: 13 endpoints passed
