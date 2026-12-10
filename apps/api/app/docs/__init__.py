"""Documentation, snapshots, diffs, and versioning facade."""
from .._legacy import (
    snapshot_collection, pretty, _try_parse_json, json_structural_diff,
    json_diff_field, line_diff, kv_diff, resolve_with, summarise,
    request_diff, version_payload, flatten_requests, compare_versions,
    doc_tags_text, request_doc_lines, render_request_docs, render_docs,
    esc_html, docs_overlay, docs_overlay_save, docs_type_of, docs_field_nodes,
    build_docs_operation, build_docs_spec, build_request_spec,
)

__all__ = [
    "snapshot_collection", "pretty", "_try_parse_json", "json_structural_diff",
    "json_diff_field", "line_diff", "kv_diff", "resolve_with", "summarise",
    "request_diff", "version_payload", "flatten_requests", "compare_versions",
    "doc_tags_text", "request_doc_lines", "render_request_docs", "render_docs",
    "esc_html", "docs_overlay", "docs_overlay_save", "docs_type_of",
    "docs_field_nodes", "build_docs_operation", "build_docs_spec",
    "build_request_spec",
]
