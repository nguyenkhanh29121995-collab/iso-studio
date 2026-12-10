"""Optional compiler/AST route adapters with deterministic fallbacks.

The caller remains responsible for converting descriptors into workspace
requests.  Each descriptor includes its parser engine and source location so
the UI never has to guess whether a route was exact or inferred.
"""

from __future__ import annotations

import ast
import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional


HTTP = {"get", "post", "put", "patch", "delete", "head", "options"}


def join_path(base: str, value: str) -> str:
    result = "/" + "/".join(part for part in (base + "/" + value).split("/") if part)
    result = re.sub(r"<(?:(?:str|int|slug|uuid|path):)?([^>]+)>", r"{\1}", result)
    result = re.sub(r":([A-Za-z_]\w*)", r"{\1}", result)
    return result or "/"


def literal(node: Any) -> Optional[str]:
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return node.value
    if isinstance(node, ast.JoinedStr):
        chunks = []
        for value in node.values:
            if isinstance(value, ast.Constant):
                chunks.append(str(value.value))
            elif isinstance(value, ast.FormattedValue) and isinstance(value.value, ast.Name):
                chunks.append("{%s}" % value.value.id)
        return "".join(chunks)
    return None


def python_routes(path: str, text: str) -> List[Dict[str, Any]]:
    if not path.lower().endswith(".py"):
        return []
    try:
        tree = ast.parse(text, filename=path)
    except SyntaxError:
        return []
    routes: List[Dict[str, Any]] = []
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            for decorator in node.decorator_list:
                if not isinstance(decorator, ast.Call) or not isinstance(decorator.func, ast.Attribute):
                    continue
                method = decorator.func.attr.lower()
                if method in HTTP and decorator.args:
                    route = literal(decorator.args[0])
                    if route is not None:
                        routes.append({"method": method.upper(), "path": route, "line": getattr(decorator, "lineno", 0),
                                       "symbol": node.name, "framework": "FastAPI", "engine": "python-ast", "confidence": "exact"})
                elif method == "route" and decorator.args:
                    route = literal(decorator.args[0])
                    if route is None:
                        continue
                    methods = ["GET"]
                    for keyword in decorator.keywords:
                        if keyword.arg == "methods" and isinstance(keyword.value, (ast.List, ast.Tuple)):
                            methods = [str(item.value).upper() for item in keyword.value.elts if isinstance(item, ast.Constant)] or methods
                    for http_method in methods:
                        routes.append({"method": http_method, "path": route, "line": getattr(decorator, "lineno", 0),
                                       "symbol": node.name, "framework": "Flask", "engine": "python-ast", "confidence": "exact"})
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in ("path", "re_path") and node.args:
            route = literal(node.args[0])
            if route is not None:
                routes.append({"method": "GET", "path": route, "line": getattr(node, "lineno", 0),
                               "symbol": "urlpatterns", "framework": "Django", "engine": "python-ast", "confidence": "exact"})
    return routes


def _java_annotation_value(annotation: Any, names: Iterable[str] = ("value", "path")) -> List[str]:
    try:
        import javalang  # type: ignore
    except ImportError:
        return []
    element = getattr(annotation, "element", None)
    values: List[Any] = []
    if isinstance(element, list):
        pairs = [item for item in element if getattr(item, "name", "") in names]
        values = [getattr(item, "value", None) for item in pairs]
    elif element is not None:
        values = [element]
    output: List[str] = []
    for value in values:
        nested = getattr(value, "values", None)
        for item in nested if nested is not None else [value]:
            raw = getattr(item, "value", None)
            if isinstance(raw, str):
                output.append(raw.strip('"'))
    return output


def java_routes(path: str, text: str, project_base: str = "") -> List[Dict[str, Any]]:
    if not path.lower().endswith((".java", ".kt")):
        return []
    try:
        import javalang  # type: ignore
        tree = javalang.parse.parse(text)
    except Exception:
        return []
    routes: List[Dict[str, Any]] = []
    mapping_methods = {"GetMapping": "GET", "PostMapping": "POST", "PutMapping": "PUT",
                       "PatchMapping": "PATCH", "DeleteMapping": "DELETE"}
    for _, declaration in tree.filter(javalang.tree.TypeDeclaration):
        base_paths = [""]
        for annotation in getattr(declaration, "annotations", []) or []:
            if annotation.name.endswith("RequestMapping"):
                base_paths = _java_annotation_value(annotation) or [""]
        for method in getattr(declaration, "methods", []) or []:
            for annotation in getattr(method, "annotations", []) or []:
                name = annotation.name.split(".")[-1]
                if name not in mapping_methods and name != "RequestMapping":
                    continue
                methods = [mapping_methods.get(name, "GET")]
                if name == "RequestMapping":
                    source_line = text.splitlines()[max(0, (annotation.position.line if annotation.position else 1) - 1):][:8]
                    detected = re.findall(r"RequestMethod\.(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)", "\n".join(source_line))
                    methods = detected or methods
                paths = _java_annotation_value(annotation) or [""]
                metadata: Dict[str, Any] = {"query": [], "headers": [], "path": []}
                for parameter in getattr(method, "parameters", []) or []:
                    for param_annotation in getattr(parameter, "annotations", []) or []:
                        annotation_name = param_annotation.name.split(".")[-1]
                        explicit = _java_annotation_value(param_annotation, ("value", "name"))
                        field = explicit[0] if explicit else parameter.name
                        if annotation_name == "RequestBody": metadata["bodyType"] = getattr(parameter.type, "name", "Object")
                        elif annotation_name == "RequestParam": metadata["query"].append(field)
                        elif annotation_name == "RequestHeader": metadata["headers"].append(field)
                        elif annotation_name == "PathVariable": metadata["path"].append(field)
                for http_method in methods:
                    for base in base_paths:
                        for route in paths:
                            routes.append({"method": http_method, "path": join_path(project_base, join_path(base, route)),
                                           "line": method.position.line if method.position else 0,
                                           "symbol": "%s.%s" % (declaration.name, method.name), "framework": "Spring Boot",
                                           "engine": "javalang-ast", "confidence": "exact", "metadata": metadata})
    return routes


def _typescript_route_candidate(item: Dict[str, Any]) -> bool:
    """Cheap pre-filter before invoking the TypeScript compiler API.

    Parsing every JS/TS file is expensive in large repositories and most files
    are models, utilities, tests or frontend code. Keep this filter deliberately
    broad; structural discovery still validates the actual route afterwards.
    """
    path = str(item.get("path") or "").lower()
    if not path.endswith((".ts", ".tsx", ".js", ".jsx")):
        return False
    text = str(item.get("content") or "")
    low = text.lower()
    if "@controller" in low and any(token in low for token in ("@get", "@post", "@put", "@patch", "@delete", "@head", "@options")):
        return True
    return bool(re.search(r"\b(?:app|router)\s*\.\s*(?:get|post|put|patch|delete|head|options)\s*\(", text, re.I))


def typescript_routes(files: Iterable[Dict[str, Any]], project_base: str = "") -> Dict[str, List[Dict[str, Any]]]:
    candidates = [item for item in files if _typescript_route_candidate(item)]
    if not candidates:
        return {}
    node = shutil.which("node")
    script = Path(__file__).resolve().parents[2] / "tools" / "typescript_discovery.cjs"
    typescript = Path(__file__).resolve().parents[2] / "frontend" / "node_modules" / "typescript"
    if not node or not script.exists() or not typescript.exists():
        return {}
    payload = json.dumps({"files": candidates, "typescriptPath": str(typescript), "projectBase": project_base})
    try:
        result = subprocess.run([node, str(script)], input=payload, text=True, capture_output=True, timeout=20, check=True)
        parsed = json.loads(result.stdout or "{}")
        return parsed if isinstance(parsed, dict) else {}
    except (OSError, ValueError, subprocess.SubprocessError):
        return {}

