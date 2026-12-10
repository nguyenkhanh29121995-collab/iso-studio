# Request Workspace UI recovery

This patch restores the visible Request Workspace Pro/Next controls and fixes oversized editors.

## Native response actions
- Diff
- AI Debug
- AI Tests

The buttons are now rendered by the React RequestWorkspace production bundle instead of relying only on DOM injection. The enhancement script still has a recovery path after rerenders.

## Compact editors
- Response schema editor starts compact (~150px) and remains resizable.
- Request body schema editor follows the same sizing.
- Pre-request/Post-response editors default to ~220px and can be resized up to a bounded viewport height.
- AI-generated tests editor no longer starts oversized.

## Preserved features
This patch is based on the Spring Discovery fixed build and keeps PostgreSQL-first storage, migration compatibility, AI Docs coverage, import scripts, Request Workspace Pro/Next, and improved Spring API Discovery.
