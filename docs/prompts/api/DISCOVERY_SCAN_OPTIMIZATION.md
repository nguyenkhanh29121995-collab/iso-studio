# API Discovery scan optimization

## Root causes

1. AST/compiler adapters were invoked for nearly every file by extension, including utility/model/frontend files with no HTTP route markers.
2. Authentication detection rescanned the entire source file once per discovered endpoint.
3. Java DTO top-level field detection repeatedly counted braces from the beginning of the class body for every field (quadratic behavior on large DTOs).
4. Registered project scans reread every relevant source file before determining that the project had not changed.

## Changes

- Added a cheap route-candidate prefilter before invoking the TypeScript compiler API.
- Python AST now runs only for files already identified as FastAPI/Flask/Django candidates.
- Java AST now runs only for Spring mapping candidates.
- File-level auth detection is computed once and reused by all endpoints from that file.
- Java DTO brace depth is tracked incrementally instead of recounting prefixes.
- Registered project scans use a stat-based `stat-v1:` signature (relative path + size + mtime_ns). Unchanged projects return the cached discovery result without rereading source contents.
- Structural regex fallback remains in place, preserving discovery behavior when an AST adapter is unavailable or cannot parse a file.

## Validation

- `python3 -m py_compile app/engineering/discovery.py app/engineering/ast_adapters.py app/engineering/platform.py`
- `python3 tests/check_discovery.py`
- Fixture result: 13 endpoints across Django, FastAPI, Laravel, NestJS and Spring Boot.
