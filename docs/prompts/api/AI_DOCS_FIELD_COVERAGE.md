# AI Docs field coverage hardening

Generate Docs now treats every missing description row as an explicit coverage target.

## What changed

- Server spec is authoritative for the full target list; a partial/collapsed `#docsOut` DOM can no longer reduce coverage.
- Generation batches are limited by field count rather than endpoint count.
- Provider output uses a flat `items[]` contract: one output item per exact field target.
- Missing targets are automatically retried in progressively smaller batches (12, 6, then 3 fields).
- Harmless provider variations in bucket/key naming are normalized only when they resolve unambiguously.
- Manual descriptions remain protected and are never overwritten by AI generation.
- Preview responses expose coverage metrics: expected, filled, missing, and percentage.

This specifically improves large nested request/response DTOs where a single endpoint may contain dozens or hundreds of fields.
