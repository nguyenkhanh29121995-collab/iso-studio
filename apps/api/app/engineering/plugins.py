"""Declarative, permission-gated Plugin SDK registry.

Plugins are data-only by default.  A manifest may contribute UI panels, auth
types, snippet templates, import/export adapters and workflow-node schemas.
Arbitrary Python/JavaScript is never imported by this registry, which keeps a
downloaded plugin from silently gaining server privileges.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Dict, List


PLUGIN_ID = re.compile(r"^[a-z][a-z0-9.-]{2,80}$")
PERMISSIONS = {"network", "workspace:read", "workspace:write", "secrets:use", "filesystem:project"}
CONTRIBUTIONS = {"panels", "authTypes", "workflowNodes", "snippetGenerators", "importers", "exporters"}


def validate_manifest(manifest: Any) -> List[str]:
    errors: List[str] = []
    if not isinstance(manifest, dict):
        return ["Manifest must be a JSON object."]
    if not PLUGIN_ID.match(str(manifest.get("id") or "")):
        errors.append("id must be a lowercase reverse-domain style identifier.")
    if not str(manifest.get("name") or "").strip():
        errors.append("name is required.")
    if not re.match(r"^\d+\.\d+\.\d+(?:[-+].+)?$", str(manifest.get("version") or "")):
        errors.append("version must use semantic versioning.")
    permissions = manifest.get("permissions") or []
    if not isinstance(permissions, list) or any(item not in PERMISSIONS for item in permissions):
        errors.append("permissions contains an unsupported capability.")
    contributions = manifest.get("contributes") or {}
    if not isinstance(contributions, dict) or any(key not in CONTRIBUTIONS for key in contributions):
        errors.append("contributes contains an unsupported extension point.")
    return errors


def list_plugins(root: Path) -> List[Dict[str, Any]]:
    output: List[Dict[str, Any]] = []
    if not root.exists():
        return output
    for manifest_path in sorted(root.glob("*/plugin.json")):
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            errors = validate_manifest(manifest)
        except (OSError, ValueError) as exc:
            manifest, errors = {"id": manifest_path.parent.name, "name": manifest_path.parent.name}, [str(exc)]
        output.append({"manifest": manifest, "path": str(manifest_path.parent), "valid": not errors,
                       "errors": errors, "sandbox": "declarative", "enabled": not errors})
    return output

