"""API Engineering Workspace application package.

The package is intentionally compatibility-first. Domain modules expose stable
entry points while `_legacy` remains the single source of truth during the
incremental extraction. This allows the UI/API contract to stay unchanged while
backend code is split by domain.
"""
