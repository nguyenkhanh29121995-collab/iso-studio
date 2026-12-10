# AI Docs Guaranteed Coverage

Generate Docs now uses a four-stage coverage pipeline:

1. AI generation in bounded field batches.
2. Progressive repair passes for omitted targets.
3. Exact allow-list reconciliation against the complete server-side Docs contract.
4. Conservative semantic fallback for any field the provider still omits.

The fallback never overwrites manual descriptions and does not invent enum values,
validation limits, security policy, or undocumented business rules. It derives text
from field path/name, type, request/response location and common API semantics.

The final coverage object includes `semanticFallback`, so the UI/API can distinguish
provider-generated descriptions from descriptions completed by the safety net.
