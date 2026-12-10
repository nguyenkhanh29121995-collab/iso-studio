"""Static API discovery for common backend frameworks.

The scanner only receives text explicitly selected by the user in the browser.
It never walks the server filesystem, executes source code, or follows imports.
"""

from __future__ import annotations

import hashlib
import json
from .contract_tests import contract_test_script
import os
import re
import uuid
from pathlib import PurePosixPath
from typing import Any, Callable, Dict, Iterable, List, Optional, Tuple

from .ast_adapters import java_routes, python_routes, typescript_routes


HTTP_METHODS = "get|post|put|patch|delete|head|options"
SOURCE_EXTENSIONS = {".java", ".kt", ".js", ".jsx", ".ts", ".tsx", ".php", ".py"}
CONFIG_NAMES = {"application.properties", "application.yml", "application.yaml"}
CONFIG_PATTERN = re.compile(r"^application(?:-[A-Za-z0-9_.-]+)?\.(?:properties|ya?ml)$", re.I)
IGNORED_DIRECTORIES = {".git", ".gradle", ".idea", ".venv", "build", "dist", "node_modules", "target", "vendor", "venv", "__pycache__", "out", ".next", "coverage"}
MAX_RELEVANT_FILES = 5000
MAX_SOURCE_BYTES = 64 * 1024 * 1024


from .jar_index import expand_libraries
from .kotlin_compat import kotlin_to_java


def _join(base: str, path: str) -> str:
    value = "/" + "/".join(part for part in (base + "/" + path).split("/") if part)
    value = re.sub(r"<(?:(?:str|int|slug|uuid|path):)?([^>]+)>", r"{\1}", value)
    value = re.sub(r"\{([^}:]+):[^}]+\}", r"{\1}", value)
    value = re.sub(r":([A-Za-z_]\w*)", r"{\1}", value)
    value = value.rstrip("$")
    return value or "/"


def _framework(path: str, text: str) -> str:
    low = text.lower()
    if "@restcontroller" in low or "@getmapping" in low or "@requestmapping" in low:
        return "Spring Boot"
    if "@controller(" in low and re.search(r"@(get|post|put|patch|delete)\(", low):
        return "NestJS"
    if re.search(r"@\w+\.(?:get|post|put|patch|delete)\s*\(", low) and path.endswith(".py"):
        return "FastAPI"
    if re.search(r"\b(?:router|app)\.(?:get|post|put|patch|delete)\s*\(", low):
        return "Express"
    if "route::" in low:
        return "Laravel"
    if re.search(r"@\w+\.route\s*\(", low):
        return "Flask"
    if re.search(r"\b(?:path|re_path)\s*\(", low):
        return "Django"
    return "Unknown"


def _auth(text: str) -> str:
    if re.search(r"bearer|jwt|authorization|preauthorize|authguard|permission_classes", text, re.I):
        return "bearer"
    return "none"


def _split_top_level(value: str) -> List[str]:
    parts, start, depth, quote, escaped = [], 0, 0, "", False
    for index, char in enumerate(value):
        if quote:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = ""
            continue
        if char in "\"'":
            quote = char
        elif char in "({[":
            depth += 1
        elif char in ")} ]".replace(" ", ""):
            depth = max(0, depth - 1)
        elif char == "," and depth == 0:
            parts.append(value[start:index].strip())
            start = index + 1
    parts.append(value[start:].strip())
    return [part for part in parts if part]


def _java_expr_path(expression: str, constants: Dict[str, str]) -> str:
    expression = expression.strip().strip("{} ")
    pieces: List[str] = []
    for match in re.finditer(r'"((?:\\.|[^"\\])*)"|\b([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\b', expression):
        literal, identifier = match.groups()
        if literal is not None:
            try:
                pieces.append(bytes(literal, "utf-8").decode("unicode_escape"))
            except UnicodeDecodeError:
                pieces.append(literal)
        elif identifier:
            key = identifier.rsplit(".", 1)[-1]
            if identifier in constants:
                pieces.append(constants[identifier])
            elif key in constants:
                pieces.append(constants[key])
    return "".join(pieces)


def _java_constants(files: Iterable[Dict[str, Any]]) -> Dict[str, str]:
    """Resolve route constants across the complete Java/Kotlin source set.

    Spring projects commonly keep paths in interfaces (where ``String X =`` is
    implicitly public/static/final), nested ``*Path`` classes, or Kotlin
    ``const val`` declarations.  The old scanner only understood the explicit
    ``static final String`` spelling, causing unresolved annotation constants
    to collapse to an empty route.
    """
    expressions: Dict[str, str] = {}
    qualified: Dict[str, str] = {}
    # Modifiers in ANY order (`public final static String` is as common as `public static final`),
    # fully-qualified java.lang.String, Kotlin `const val`; the value is read up to the terminating
    # `;` so expressions wrapped over several lines (`A\n    + "/x";`) are complete.
    declaration = re.compile(
        r"(?:\bconst\s+val\s+|"
        r"(?:\b(?:public|private|protected|internal|static|final)\s+)*(?:java\.lang\.)?\bString\s+)"
        r"([A-Za-z_$][\w$]*)\s*(?::\s*String\s*)?=\s*", re.M,
    )

    def expression_at(text: str, start: int) -> str:
        quote, escaped, i = "", False, start
        while i < len(text):
            ch = text[i]
            if quote:
                if escaped: escaped = False
                elif ch == "\\": escaped = True
                elif ch == quote: quote = ""
            elif ch in "\"'":
                quote = ch
            elif ch == ";" or (ch == "\n" and text[start:i].strip() and not re.search(r"[+(,]\s*$", text[start:i])
                                and not re.match(r"\s*[+)]", text[i + 1:i + 200])):
                break
            i += 1
        return " ".join(text[start:i].split())
    type_decl = re.compile(r"\b(?:class|interface|object|record)\s+([A-Za-z_$][\w$]*)")
    for item in files:
        path, text = str(item.get("path") or ""), str(item.get("content") or "")
        if not path.lower().endswith((".java", ".kt")):
            continue
        types = [(m.start(), m.group(1)) for m in type_decl.finditer(text)]
        package = re.search(r"^\s*package\s+([\w.]+)", text, re.M)
        for match in declaration.finditer(text):
            name, expr = match.group(1), expression_at(text, match.end())
            if not expr:
                continue
            # Do not let a later duplicate simple name erase a previously
            # resolvable value; qualified aliases below handle the precise form.
            expressions.setdefault(name, expr)
            owner = ""
            for pos, type_name in types:
                if pos < match.start():
                    owner = type_name
                else:
                    break
            if owner:
                qualified[owner + "." + name] = expr
                if package:                        # V71: com.acme.b.Paths.BASE — for `import static`
                    qualified[package.group(1) + "." + owner + "." + name] = expr
    expressions.update({k: v for k, v in qualified.items() if k not in expressions})
    resolved: Dict[str, str] = {}
    for _ in range(16):
        changed = False
        for name, expression in expressions.items():
            value = _java_expr_path(expression, resolved)
            if value and resolved.get(name) != value:
                resolved[name] = value
                # Make the leaf available for imports like ApiPath.BASE.
                resolved.setdefault(name.rsplit(".", 1)[-1], value)
                changed = True
        if not changed:
            break
    return resolved


def _java_models(files: Iterable[Dict[str, Any]], progress: Optional[Callable[[int, int, str], None]] = None) -> Dict[str, Dict[str, Any]]:
    """Build DTO schemas, including nested/inner DTO references.

    Model collection and reference expansion are deliberately separate passes:
    Java permits an outer DTO to reference an inner class declared later in the
    same file (and DTOs routinely reference types declared in other files).
    Resolving while fields are first encountered therefore leaves those values
    as anonymous ``object`` placeholders.
    """
    raw_models: Dict[str, Dict[str, Any]] = {}
    scalar = {
        "String": ("string", "string"), "UUID": ("string", "00000000-0000-0000-0000-000000000000"),
        "Integer": ("integer", 0), "int": ("integer", 0), "Long": ("integer", 0), "long": ("integer", 0),
        "Double": ("number", 0), "double": ("number", 0), "Float": ("number", 0), "float": ("number", 0),
        "BigDecimal": ("number", 0), "Boolean": ("boolean", False), "boolean": ("boolean", False),
        "Date": ("string", "2026-01-01T00:00:00Z"), "LocalDate": ("string", "2026-01-01"),
        "LocalDateTime": ("string", "2026-01-01T00:00:00"),
    }
    field_pattern = re.compile(
        # Engineering 4: annotations are matched token by token (with balanced, possibly multi-line
        # arguments) instead of "a whole line starting with @". The line form swallowed
        # `@NotNull private String code;` as an annotation line and attached @NotNull to the NEXT
        # field, so inline-annotated DTO fields were lost or made required by mistake.
        r"((?:\s*@[A-Za-z_$][\w$.]*(?:\s*\((?:[^()]|\([^()]*\))*\))?)*)"
        r"\s*(?:private|public|protected)?\s*(?:static\s+)?(?:final\s+)?([\w<>?\[\],. ]+)\s+(\w+)\s*(?:[;=])",
        re.M,
    )

    def brace_pairs(text: str) -> Dict[int, int]:
        """Return opening->closing brace positions in one linear pass.

        The previous model scanner searched forward for the matching closing
        brace separately for every class/record/enum.  Large Java files with
        inner DTOs therefore re-scanned the same source repeatedly and could
        make Discovery appear frozen during the model phase.
        """
        pairs: Dict[int, int] = {}
        stack: List[int] = []
        quote, escaped, line_comment, block_comment = "", False, False, False
        i = 0
        while i < len(text):
            char = text[i]
            nxt = text[i + 1] if i + 1 < len(text) else ""
            if line_comment:
                if char == "\n": line_comment = False
                i += 1; continue
            if block_comment:
                if char == "*" and nxt == "/": block_comment = False; i += 2; continue
                i += 1; continue
            if quote:
                if escaped: escaped = False
                elif char == "\\": escaped = True
                elif char == quote: quote = ""
                i += 1; continue
            if char == "/" and nxt == "/": line_comment = True; i += 2; continue
            if char == "/" and nxt == "*": block_comment = True; i += 2; continue
            if char in "\"'": quote = char
            elif char == "{": stack.append(i)
            elif char == "}" and stack:
                opening = stack.pop(); pairs[opening] = i
            i += 1
        return pairs

    def type_schema(raw_type: str) -> Tuple[Dict[str, Any], Any]:
        compact = re.sub(r"\s+", "", raw_type).replace("?extends", "").replace("?super", "")
        compact = re.sub(r"^(?:Optional|Nullable)<(.+)>$", r"\1", compact)
        collection = re.match(r"^(?:List|Set|Collection|Iterable|ArrayList)<(.+)>$", compact)
        if collection:
            item_schema, item_example = type_schema(_split_top_level(collection.group(1))[0])
            return {"type": "array", "items": item_schema}, [item_example]
        if compact.endswith("[]"):
            item_schema, item_example = type_schema(compact[:-2])
            return {"type": "array", "items": item_schema}, [item_example]
        mapping = re.match(r"^(?:Map|HashMap|LinkedHashMap)<[^,]+,(.+)>$", compact)
        if mapping:
            value_schema, value_example = type_schema(mapping.group(1))
            return {"type": "object", "additionalProperties": value_schema}, {"key": value_example}
        simple = compact.rsplit(".", 1)[-1]
        if simple in scalar:
            json_type, sample = scalar[simple]
            return {"type": json_type}, sample
        return {"type": "object", "x-java-ref": simple}, {}

    java_files = []
    declaration_marker = re.compile(r"\b(?:class|record|enum|data\s+class)\s+\w+")
    for item in files:
        path, text = str(item.get("path") or ""), str(item.get("content") or "")
        if path.lower().endswith((".java", ".kt")) and declaration_marker.search(text):
            java_files.append((path, text))

    total_java = len(java_files)
    for file_index, (path, text) in enumerate(java_files, 1):
        pairs = brace_pairs(text)
        # Enum fields are represented as constrained strings instead of opaque
        # objects. Only the constant section (before a method/field separator)
        # is read; enum methods are never executed or interpreted.
        for declaration in re.finditer(r"\benum\s+(\w+)[^{]*\{", text):
            name = declaration.group(1)
            opening = text.find("{", declaration.start())
            body = text[opening + 1:pairs.get(opening, len(text))]
            constant_block = body.split(";", 1)[0]
            values = [match.group(1) for match in re.finditer(r"(?:^|,)\s*([A-Z][A-Z0-9_]*)\b", constant_block)]
            if values:
                raw_models[name] = {"schema": {"type": "string", "enum": values},
                                    "example": values[0], "source": path}
        for declaration in re.finditer(r"\b(?:class|record|data\s+class)\s+(\w+)", text):
            name = declaration.group(1)
            opening = text.find("{", declaration.end())
            declaration_header = text[declaration.start():opening if opening >= 0 else min(len(text), declaration.end() + 300)]
            tp_match = re.match(r"\s*<([^>]*)>", text[declaration.end():declaration.end() + 200])
            type_params = [t.strip().split()[0] for t in tp_match.group(1).split(",") if t.strip()] if tp_match else []
            extends_match = re.search(r"\bextends\s+([\w$.]+)", declaration_header)
            extends_type = extends_match.group(1).rsplit(".", 1)[-1] if extends_match else ""
            if opening < 0:
                continue
            body = text[opening + 1:pairs.get(opening, len(text))]
            properties, required, example = {}, [], {}
            # Track brace depth incrementally. The previous implementation
            # recounted body[:match.start()] for every field, which becomes
            # quadratic on large DTOs. This preserves the same simple brace
            # semantics while visiting each character at most once.
            depth = 0
            cursor = 0
            for match in field_pattern.finditer(body):
                segment = body[cursor:match.start()]
                depth = max(0, depth + segment.count("{") - segment.count("}"))
                cursor = match.start()
                if depth != 0:
                    continue
                annotations, raw_type, field = match.groups()
                if re.search(r"@JsonIgnore\b", annotations):
                    continue
                json_name = re.search(r"@JsonProperty\s*\(\s*(?:value\s*=\s*)?[\"']([^\"']+)", annotations)
                output_field = json_name.group(1) if json_name else field
                schema, sample = type_schema(raw_type)
                if "@Email" in annotations:
                    schema["format"], sample = "email", "user@example.com"
                schema_meta = re.search(r"@Schema\s*\(([^)]*)\)", annotations)
                if schema_meta:
                    description = re.search(r"description\s*=\s*[\"']([^\"']+)", schema_meta.group(1))
                    schema_example = re.search(r"example\s*=\s*[\"']([^\"']+)", schema_meta.group(1))
                    if description:
                        schema["description"] = description.group(1)
                    if schema_example:
                        sample = schema_example.group(1)
                size = re.search(r"@Size\s*\(([^)]*)\)", annotations)
                minimum = re.search(r"@Min\s*\(\s*(\d+)", annotations)
                maximum = re.search(r"@Max\s*\(\s*(\d+)", annotations)
                if size:
                    min_length = re.search(r"min\s*=\s*(\d+)", size.group(1))
                    max_length = re.search(r"max\s*=\s*(\d+)", size.group(1))
                    size_prefix = "Items" if schema.get("type") == "array" else "Length"
                    if min_length: schema["min" + size_prefix] = int(min_length.group(1))
                    if max_length: schema["max" + size_prefix] = int(max_length.group(1))
                pattern_meta = re.search(r'@Pattern\s*\([^)]*regexp\s*=\s*["\']([^"\']+)', annotations)
                if pattern_meta:
                    schema["pattern"] = pattern_meta.group(1)
                decimal_min = re.search(r'@DecimalMin\s*\(\s*["\']?(-?\d+(?:\.\d+)?)', annotations)
                decimal_max = re.search(r'@DecimalMax\s*\(\s*["\']?(-?\d+(?:\.\d+)?)', annotations)
                if minimum: schema["minimum"], sample = int(minimum.group(1)), int(minimum.group(1))
                if maximum: schema["maximum"] = int(maximum.group(1))
                if decimal_min: schema["minimum"] = float(decimal_min.group(1))
                if decimal_max: schema["maximum"] = float(decimal_max.group(1))
                if re.search(r"@(NotNull|NotBlank|NotEmpty)\b", annotations):
                    required.append(output_field)
                properties[output_field] = schema
                example[output_field] = sample
            # Java records and Kotlin data classes keep their serializable
            # fields in the primary constructor rather than the class body.
            if not properties:
                ctor_open = text.find("(", declaration.end())
                ctor_close = -1
                if ctor_open >= 0 and (opening < 0 or ctor_open < opening):
                    depth = 0
                    for ci, ch in enumerate(text[ctor_open:], ctor_open):
                        if ch == "(": depth += 1
                        elif ch == ")":
                            depth -= 1
                            if depth == 0:
                                ctor_close = ci
                                break
                if ctor_close > ctor_open:
                    for component in _split_top_level(text[ctor_open + 1:ctor_close]):
                        annotations = " ".join(re.findall(r"@[A-Za-z_$][\w$]*(?:\([^)]*\))?", component))
                        clean_component = re.sub(r"@[A-Za-z_$][\w$]*(?:\([^)]*\))?", " ", component)
                        clean_component = re.sub(r"\b(?:val|var|final)\b", " ", clean_component).strip()
                        cm = re.search(r"([\w<>?\[\],. ]+)\s+(\w+)\s*$", clean_component)
                        if not cm:
                            # Kotlin syntax: name: Type
                            km = re.search(r"(\w+)\s*:\s*([\w<>?\[\],. ]+)\s*$", clean_component)
                            if km:
                                raw_type, field = km.group(2), km.group(1)
                            else:
                                continue
                        else:
                            raw_type, field = cm.group(1), cm.group(2)
                        if re.search(r"@JsonIgnore\b", annotations):
                            continue
                        json_name = re.search(r'@JsonProperty\s*\(\s*(?:value\s*=\s*)?["\']([^"\']+)', annotations)
                        output_field = json_name.group(1) if json_name else field
                        schema, sample = type_schema(raw_type)
                        if "@Email" in annotations:
                            schema["format"], sample = "email", "user@example.com"
                        size_meta = re.search(r"@Size\s*\(([^)]*)\)", annotations)
                        if size_meta:
                            min_size = re.search(r"min\s*=\s*(\d+)", size_meta.group(1))
                            max_size = re.search(r"max\s*=\s*(\d+)", size_meta.group(1))
                            size_prefix = "Items" if schema.get("type") == "array" else "Length"
                            if min_size: schema["min" + size_prefix] = int(min_size.group(1))
                            if max_size: schema["max" + size_prefix] = int(max_size.group(1))
                        min_meta = re.search(r"@Min\s*\(\s*(\d+)", annotations)
                        max_meta = re.search(r"@Max\s*\(\s*(\d+)", annotations)
                        if min_meta: schema["minimum"], sample = int(min_meta.group(1)), int(min_meta.group(1))
                        if max_meta: schema["maximum"] = int(max_meta.group(1))
                        pattern_meta = re.search(r'@Pattern\s*\([^)]*regexp\s*=\s*["\']([^"\']+)', annotations)
                        if pattern_meta: schema["pattern"] = pattern_meta.group(1)
                        if re.search(r"@(NotNull|NotBlank|NotEmpty)\b", annotations):
                            required.append(output_field)
                        properties[output_field] = schema
                        example[output_field] = sample
            if properties:
                model_schema = {"type": "object", "properties": properties, "required": required}
                if extends_type:
                    model_schema["x-java-extends"] = extends_type
                raw_models[name] = {"schema": model_schema, "example": example, "source": path, "typeParams": type_params}
        if progress:
            progress(file_index, total_java, path)

    expansion_budget = [0]
    MAX_EXPANSION_NODES = 12000

    def expand(schema: Dict[str, Any], seen: Tuple[str, ...], depth: int = 0) -> Tuple[Dict[str, Any], Any]:
        expansion_budget[0] += 1
        if expansion_budget[0] > MAX_EXPANSION_NODES:
            return {"type": "object", "description": "Schema expansion limit reached"}, {}
        if depth >= 6:
            return {"type": "object", "description": "Nested schema depth limit reached"}, {}
        reference = schema.get("x-java-ref")
        if reference:
            target = raw_models.get(str(reference))
            if not target or reference in seen:
                description = "Recursive reference to %s" % reference if reference in seen else "Java type %s" % reference
                return {"type": "object", "description": description}, {}
            resolved, sample = expand(target["schema"], seen + (str(reference),), depth + 1)
            resolved["title"] = str(reference)
            return resolved, sample
        result = {key: value for key, value in schema.items() if key not in ("x-java-ref", "x-java-extends")}
        extends_ref = schema.get("x-java-extends")
        inherited_properties: Dict[str, Any] = {}
        inherited_required: List[str] = []
        inherited_sample: Dict[str, Any] = {}
        if extends_ref and extends_ref not in seen and extends_ref in raw_models:
            base_schema, base_sample = expand(raw_models[str(extends_ref)]["schema"], seen + (str(extends_ref),), depth + 1)
            inherited_properties = dict(base_schema.get("properties") or {})
            inherited_required = list(base_schema.get("required") or [])
            inherited_sample = dict(base_sample or {}) if isinstance(base_sample, dict) else {}
        if result.get("type") == "object" and isinstance(result.get("properties"), dict):
            resolved_properties, sample = dict(inherited_properties), dict(inherited_sample)
            for field, child in result["properties"].items():
                resolved_properties[field], sample[field] = expand(child, seen, depth + 1)
            result["properties"] = resolved_properties
            if inherited_required:
                result["required"] = list(dict.fromkeys(inherited_required + list(result.get("required") or [])))
            return result, sample
        if result.get("type") == "array" and isinstance(result.get("items"), dict):
            result["items"], item_sample = expand(result["items"], seen, depth + 1)
            return result, [item_sample]
        if result.get("type") == "object" and isinstance(result.get("additionalProperties"), dict):
            result["additionalProperties"], value_sample = expand(result["additionalProperties"], seen, depth + 1)
            return result, {"key": value_sample}
        sample_by_type = {"string": "string", "integer": 0, "number": 0, "boolean": False}
        return result, sample_by_type.get(result.get("type"), {})

    models: Dict[str, Dict[str, Any]] = {}
    for name, model in raw_models.items():
        schema, example = expand(model["schema"], (name,))
        models[name] = {"schema": schema, "example": example, "source": model["source"], "typeParams": model.get("typeParams") or []}
    return models


def _java_annotations(text: str) -> List[Tuple[str, str, int]]:
    records = []
    pattern = re.compile(r"@(Get|Post|Put|Patch|Delete|Request)Mapping\b", re.I)
    for match in pattern.finditer(text):
        cursor = match.end()
        while cursor < len(text) and text[cursor].isspace():
            cursor += 1
        args = ""
        if cursor < len(text) and text[cursor] == "(":
            start, depth, quote, escaped = cursor + 1, 1, "", False
            cursor += 1
            while cursor < len(text) and depth:
                char = text[cursor]
                if quote:
                    if escaped:
                        escaped = False
                    elif char == "\\":
                        escaped = True
                    elif char == quote:
                        quote = ""
                elif char in "\"'":
                    quote = char
                elif char == "(":
                    depth += 1
                elif char == ")":
                    depth -= 1
                cursor += 1
            args = text[start:cursor - 1] if depth == 0 else text[start:cursor]
        records.append((match.group(1).lower(), args, match.start()))
    return records


def _java_annotation_paths(args: str, constants: Dict[str, str]) -> Tuple[List[str], List[str]]:
    """Return resolved Spring mapping paths and unresolved expressions.

    Unresolved constants are reported instead of being silently converted to
    an empty route.  A mapping with no path is still represented by ``""``.
    """
    if not args.strip():
        return [""], []
    segments = _split_top_level(args)
    path_expr = ""
    for segment in segments:
        named = re.match(r"(?:value|path)\s*=\s*(.*)$", segment, re.S)
        if named:
            path_expr = named.group(1)
            break
    if not path_expr:
        first = segments[0] if segments else ""
        if not re.match(r"(?:method|consumes|produces|headers|params|name)\s*=", first):
            path_expr = first
    if not path_expr:
        return [""], []
    values = _split_top_level(path_expr.strip().strip("{} "))
    resolved: List[str] = []
    unresolved: List[str] = []
    for value in values:
        route = _java_expr_path(value, constants)
        if route:
            resolved.append(route)
        else:
            # A literal empty string is a valid mapping. Any non-empty
            # identifier/expression here means constant resolution failed.
            cleaned = value.strip()
            if cleaned in ('""', "''"):
                resolved.append("")
            elif cleaned:
                unresolved.append(cleaned)
    return (resolved or ([""] if not unresolved else [])), unresolved


def _spring_parameter_metadata(text: str, position: int) -> Dict[str, Any]:
    signature = text[position:position + 1600]
    search_start = 0
    mapping = re.match(r"@(?:Get|Post|Put|Patch|Delete|Request)Mapping", signature, re.I)
    if mapping:
        search_start = mapping.end()
        while search_start < len(signature) and signature[search_start].isspace():
            search_start += 1
    annotation_open = search_start if search_start < len(signature) and signature[search_start] == "(" else -1
    if annotation_open >= 0:
        depth = 0
        for index, char in enumerate(signature[annotation_open:], annotation_open):
            if char == "(": depth += 1
            elif char == ")":
                depth -= 1
                if depth == 0:
                    search_start = index + 1
                    break
    opening = signature.find("(", search_start)
    if opening < 0:
        return {}
    depth, closing = 0, -1
    for index, char in enumerate(signature[opening:], opening):
        if char == "(": depth += 1
        elif char == ")":
            depth -= 1
            if depth == 0:
                closing = index
                break
    arguments = signature[opening + 1:closing] if closing > opening else ""
    declaration_prefix = signature[search_start:opening]
    declaration_prefix = re.sub(r"@[A-Za-z_$][\w$]*(?:\([^)]*\))?", " ", declaration_prefix)
    declaration_prefix = re.sub(r"\b(?:public|protected|private|static|final|synchronized|default|abstract|native|strictfp)\b", " ", declaration_prefix)
    declaration_prefix = re.sub(r"\s+", " ", declaration_prefix).strip()
    metadata: Dict[str, Any] = {"query": [], "headers": [], "parameters": []}
    return_match = re.search(r"([\w$.,<>?\[\] ]+)\s+(\w+)\s*$", declaration_prefix)
    if return_match:
        metadata["responseType"] = return_match.group(1).strip()
        metadata["methodName"] = return_match.group(2)
    for segment in _split_top_level(arguments):
        # V71: file uploads — MultipartFile / List<MultipartFile> / MultipartFile[] (with @RequestParam or
        # @RequestPart), and @RequestPart DTO parts — become form-data fields
        part = re.search(r"@(RequestPart|RequestParam)(?:\s*\(([^)]*)\))?[^,]*?\b((?:List|Set|Collection)<\s*MultipartFile\s*>|MultipartFile(?:\[\])?|[\w$.<>]+)\s+(\w+)\s*$", segment.strip())
        if part and (part.group(1) == "RequestPart" or "MultipartFile" in part.group(3)):
            pargs = part.group(2) or ""
            pname = re.search(r"(?:(?:value|name)\s*=\s*)?[\"']([^\"']+)[\"']", pargs)
            is_file = "MultipartFile" in part.group(3)
            metadata.setdefault("formParts", []).append({
                "name": pname.group(1) if pname else part.group(4), "type": "file" if is_file else "text",
                "javaType": part.group(3), "multiple": is_file and ("<" in part.group(3) or part.group(3).endswith("[]")),
                "required": not re.search(r"required\s*=\s*false", pargs, re.I)})
            continue
        body = re.search(r"@RequestBody(?:\([^)]*\))?\s+(?:@\w+(?:\([^)]*\))?\s+)*([\w$<>?.,\[\] ]+)\s+(\w+)\s*$", segment.strip())
        if body:
            metadata["bodyType"] = body.group(1).strip()
            metadata["bodyVariable"] = body.group(2)
        for annotation, target in (("RequestParam", "query"), ("RequestHeader", "headers"), ("PathVariable", "path")):
            annotation_match = re.search(r"@%s(?:\s*\(([^)]*)\))?" % annotation, segment.strip())
            if not annotation_match:
                continue
            annotation_args = annotation_match.group(1) or ""
            explicit_name = re.search(r"(?:(?:value|name)\s*=\s*)?[\"']([^\"']+)[\"']", annotation_args)
            stripped_segment = re.sub(r"@[A-Za-z_$][\w$]*(?:\([^)]*\))?", " ", segment).strip()
            type_match = re.search(r"([\w$<>?.,\[\] ]+)\s+(\w+)\s*$", stripped_segment)
            variable_name = type_match.group(2) if type_match else ""
            java_type = type_match.group(1).strip() if type_match else ""
            parameter_name = explicit_name.group(1) if explicit_name else variable_name
            if parameter_name:
                metadata.setdefault(target, []).append(parameter_name)
                required_false = bool(re.search(r"required\s*=\s*false", annotation_args, re.I))
                default_match = re.search(r"defaultValue\s*=\s*[\"']([^\"']*)", annotation_args)
                metadata["parameters"].append({
                    "name": parameter_name, "in": target, "javaType": java_type,
                    "required": target == "path" or not required_false,
                    "defaultValue": default_match.group(1) if default_match else None,
                })
    return metadata


def _spring_logic_metadata(text: str, position: int, method_name: str = "") -> Dict[str, Any]:
    """Extract cheap, deterministic control-flow/call signals from one method.

    This is intentionally descriptive rather than pretending to execute or
    fully understand Java. It gives Discovery/AI useful local context while
    remaining fast and safe for large projects.
    """
    window = text[position:position + 12000]
    signature_end = window.find("{")
    if signature_end < 0:
        return {"method": method_name, "calls": [], "conditions": 0, "throws": []}
    depth, closing = 0, -1
    quote, escaped = "", False
    for i, ch in enumerate(window[signature_end:], signature_end):
        if quote:
            if escaped: escaped = False
            elif ch == "\\": escaped = True
            elif ch == quote: quote = ""
            continue
        if ch in "\"'": quote = ch; continue
        if ch == "{": depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                closing = i
                break
    body = window[signature_end + 1:closing if closing > signature_end else min(len(window), signature_end + 6000)]
    calls = []
    seen = set()
    for match in re.finditer(r"\b([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+)\s*\(", body):
        call = match.group(1)
        if call not in seen:
            seen.add(call); calls.append(call)
        if len(calls) >= 40: break
    conditions = len(re.findall(r"\b(?:if|else\s+if|switch|for|while|catch)\s*\(", body))
    throws = list(dict.fromkeys(re.findall(r"\bthrow\s+new\s+([A-Za-z_$][\w$]*)", body)))[:20]
    returns = len(re.findall(r"\breturn\b", body))
    return {"method": method_name, "calls": calls, "conditions": conditions, "throws": throws,
            "returnStatements": returns}

def _spring_routes(text: str, constants: Dict[str, str], project_base: str) -> List[Tuple[str, str, Dict[str, Any]]]:
    annotations = _java_annotations(text)
    type_match = re.search(r"\b(?:class|interface|record|object)\s+(\w+)", text)
    type_pos = type_match.start() if type_match else 0
    type_name = type_match.group(1) if type_match else ""
    class_paths = [""]
    class_unresolved: List[str] = []
    for kind, args, position in annotations:
        if position < type_pos and kind == "request":
            paths, unresolved = _java_annotation_paths(args, constants)
            if paths:
                class_paths = paths
            elif unresolved:
                # Base path comes from a constant we could not resolve (e.g. one living in a library
                # jar that was not selected): keep the routes, with the expression as a visible
                # placeholder segment, instead of silently dropping the prefix.
                class_paths = ["{%s}" % _placeholder(u) for u in unresolved]
            class_unresolved.extend(unresolved)
    found: List[Tuple[str, str, Dict[str, Any]]] = []
    for kind, args, position in annotations:
        if position < type_pos:
            continue
        paths, unresolved = _java_annotation_paths(args, constants)
        if not paths and unresolved:
            # The path is a constant we could not resolve. Dropping the route (the old behaviour)
            # meant a service whose paths live in a shared library showed NO endpoints at all;
            # keep it with a placeholder and mark it inferred.
            paths = ["{%s}" % _placeholder(u) for u in unresolved]
        methods = [kind.upper()]
        if kind == "request":
            methods = [value.upper() for value in re.findall(r"RequestMethod\.(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)", args, re.I)] or ["GET"]
        metadata = _spring_parameter_metadata(text, position)
        media_map = {
            "MediaType.APPLICATION_JSON_VALUE": "application/json",
            "MediaType.APPLICATION_XML_VALUE": "application/xml",
            "MediaType.TEXT_PLAIN_VALUE": "text/plain",
            "MediaType.MULTIPART_FORM_DATA_VALUE": "multipart/form-data",
            "MediaType.APPLICATION_FORM_URLENCODED_VALUE": "application/x-www-form-urlencoded",
        }
        for media_key in ("consumes", "produces"):
            media_match = re.search(r"\b%s\s*=\s*(\{[^}]*\}|[^,)]*)" % media_key, args, re.I | re.S)
            if media_match:
                media_values = []
                for mm in re.finditer(r"[\"']([^\"']+)[\"']|\b(MediaType\.[A-Z0-9_]+_VALUE)\b", media_match.group(1)):
                    literal, constant = mm.group(1), mm.group(2)
                    value = literal or media_map.get(constant, constant)
                    if value and value not in media_values:
                        media_values.append(value)
                if media_values:
                    metadata[media_key] = media_values
        line = text.count("\n", 0, position) + 1
        tail = text[position:position + 2400]
        method_match = re.search(r"\b(?:public|protected|private|static|final|synchronized|default|abstract|\s)+[\w<>?,.\[\] ]+\s+(\w+)\s*\(", tail)
        symbol = "%s.%s" % (type_name, method_match.group(1)) if method_match else type_name
        resolved_method_name = metadata.get("methodName") or (method_match.group(1) if method_match else "")
        metadata["logic"] = _spring_logic_metadata(text, position, str(resolved_method_name))
        metadata.update({
            "sourceLine": line,
            "sourceSymbol": symbol,
            "parserEngine": "spring-structural",
            "confidence": "exact" if not (class_unresolved or unresolved) else "inferred",
        })
        unresolved_all = class_unresolved + unresolved
        if unresolved_all:
            metadata["unresolvedMappingExpressions"] = unresolved_all
        for method in methods:
            for base in class_paths:
                for path in paths:
                    found.append((method, _join(project_base, _join(base, path)), dict(metadata)))
    return found


def _inherited_routes(path: str, text: str, class_texts: Dict[str, str], constants: Dict[str, str], project_base: str,
                      models: Dict[str, Dict[str, Any]], file_auth: str) -> List[Dict[str, Any]]:
    if not re.search(r"@(?:RestController|Controller)\b", text):
        return []
    decl = re.search(r"\bclass\s+([A-Za-z_$][\w$]*)\s*(?:<[^{]*?>)?\s+extends\s+([\w$.]+)", text)
    if not decl:
        return []
    out: List[Dict[str, Any]] = []
    seen = set()
    base_name = decl.group(2).rsplit(".", 1)[-1]
    head = text[:decl.start()]
    for _ in range(4):                                   # base of the base, a few levels up
        if base_name in seen:
            break
        seen.add(base_name)
        base = class_texts.get(base_name)
        if not base or re.search(r"@(?:RestController|Controller)\b", base):
            break
        bdecl = re.search(r"\bclass\s+%s\b[^{]*\{" % re.escape(base_name), base)
        if not bdecl:
            break
        body = base[bdecl.end():base.rfind("}")]
        if re.search(r"@(?:Get|Post|Put|Patch|Delete|Request)Mapping\b", body):
            synthetic = head + "public class %s {\n%s\n}\n" % (decl.group(1), body)
            for e in _scan_file(path, synthetic, constants, project_base, models, file_auth):
                e["inheritedFrom"] = base_name
                out.append(e)
        nxt = re.search(r"\bextends\s+([\w$.]+)", base[bdecl.start():bdecl.end()])
        if not nxt:
            break
        base_name = nxt.group(1).rsplit(".", 1)[-1]
    return out


def _with_static_imports(text: str, constants: Dict[str, str]) -> Dict[str, str]:
    imports = re.findall(r"(?:^|;)\s*import\s+static\s+([\w$.]+?)(\.\*|\.([A-Za-z_$][\w$]*))\s*;", text, re.M)
    if not imports:
        return constants
    out = dict(constants)
    for owner_path, tail, name in imports:
        parts = owner_path.split(".")
        owners = [owner_path] + [".".join(parts[-k:]) for k in (2, 1) if len(parts) >= k]   # full, Constants.PATH, PATH
        if tail == ".*":
            for owner in owners:
                prefix = owner + "."
                for key, value in constants.items():
                    if key.startswith(prefix) and "." not in key[len(prefix):]:
                        out[key[len(prefix):]] = value
        else:
            for owner in owners:
                if owner + "." + name in constants:
                    out[name] = constants[owner + "." + name]
                    break
    return out


def _placeholder(expression: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.]+", "_", expression.strip()).strip("_.") or "unresolved"


def _is_config_name(name: str) -> bool:
    return bool(CONFIG_PATTERN.match((name or "").lower()))


def _flatten_yaml(value: Any, prefix: str = "", output: Optional[Dict[str, str]] = None) -> Dict[str, str]:
    output = output if output is not None else {}
    if isinstance(value, dict):
        for key, child in value.items():
            name = (prefix + "." + str(key)) if prefix else str(key)
            _flatten_yaml(child, name, output)
    elif isinstance(value, list):
        output[prefix] = ",".join(str(item) for item in value)
    elif value is not None:
        output[prefix] = str(value)
    return output


def _parse_spring_config_text(name: str, text: str) -> Dict[str, str]:
    """Parse Spring Boot properties/YAML without executing project code.

    PyYAML is optional at runtime. A conservative indentation parser is used as
    a fallback so desktop installations do not gain a hard dependency merely
    for Discovery.
    """
    if name.lower().endswith(".properties"):
        result: Dict[str, str] = {}
        for line in text.splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith(('#', '!')):
                continue
            match = re.match(r"([^:=\s]+)\s*[:=]\s*(.*)$", stripped)
            if match:
                result[match.group(1).strip()] = match.group(2).strip()
        return result
    try:
        import yaml  # type: ignore
        loaded = yaml.safe_load(text) or {}
        if isinstance(loaded, dict):
            return _flatten_yaml(loaded)
    except Exception:
        pass
    result: Dict[str, str] = {}
    stack: List[Tuple[int, str]] = []
    for raw in text.splitlines():
        if not raw.strip() or raw.lstrip().startswith('#'):
            continue
        indent = len(raw) - len(raw.lstrip(' '))
        line = raw.strip()
        match = re.match(r"([^:#]+):(?:\s*(.*))?$", line)
        if not match:
            continue
        key, raw_value = match.group(1).strip(), (match.group(2) or "").strip()
        while stack and indent <= stack[-1][0]:
            stack.pop()
        prefix = ".".join(item[1] for item in stack)
        full = (prefix + "." + key) if prefix else key
        if raw_value:
            result[full] = raw_value.strip('"\'')
        else:
            stack.append((indent, key))
    return result


def _resolve_spring_value(value: str, config: Dict[str, str], unresolved: Optional[set] = None,
                          depth: int = 0) -> str:
    """Resolve ${KEY}, ${KEY:default}, config-key references and env values.

    Unresolved placeholders are intentionally preserved instead of silently
    collapsing to an empty string. This makes generated routes truthful and
    lets the UI expose the missing runtime variable.
    """
    if depth > 12 or not isinstance(value, str):
        return value
    pattern = re.compile(r"\$\{([^}:]+)(?::([^}]*))?\}")
    def replace(match: re.Match) -> str:
        key, default = match.group(1).strip(), match.group(2)
        candidate = os.environ.get(key)
        if candidate is None:
            candidate = config.get(key)
        if candidate is None:
            candidate = default
        if candidate is None:
            if unresolved is not None:
                unresolved.add(key)
            return match.group(0)
        return _resolve_spring_value(str(candidate), config, unresolved, depth + 1)
    previous = value
    for _ in range(12):
        current = pattern.sub(replace, previous)
        if current == previous:
            break
        previous = current
    return previous.strip()


def _spring_project_config(files: Iterable[Dict[str, Any]]) -> Dict[str, Any]:
    base: Dict[str, str] = {}
    profiles: Dict[str, Dict[str, str]] = {}
    sources: List[str] = []
    for item in files:
        path = str(item.get("path") or "").replace("\\", "/")
        name = PurePosixPath(path).name.lower()
        if not _is_config_name(name):
            continue
        parsed = _parse_spring_config_text(name, str(item.get("content") or ""))
        profile_match = re.match(r"application-(.+)\.(?:properties|ya?ml)$", name, re.I)
        if profile_match:
            profiles.setdefault(profile_match.group(1), {}).update(parsed)
        else:
            base.update(parsed)
        sources.append(path)
    unresolved: set = set()
    active_raw = (os.environ.get("SPRING_PROFILES_ACTIVE") or base.get("spring.profiles.active") or "")
    active_raw = _resolve_spring_value(str(active_raw), base, unresolved)
    active_profiles = [part.strip() for part in re.split(r"[,;]", active_raw) if part.strip() and "${" not in part]
    merged = dict(base)
    for profile in active_profiles:
        merged.update(profiles.get(profile.lower(), profiles.get(profile, {})))
    # Resolve every value after profile precedence is established.
    resolved: Dict[str, str] = {}
    for key, value in merged.items():
        resolved[key] = _resolve_spring_value(str(value), merged, unresolved)
    context = resolved.get("server.servlet.context-path", "").strip()
    servlet = resolved.get("spring.mvc.servlet.path", "").strip()
    base_path = _join(context, servlet) if context or servlet else ""
    return {
        "values": resolved,
        "activeProfiles": active_profiles,
        "unresolvedPlaceholders": sorted(unresolved),
        "sources": sources,
        "contextPath": context,
        "servletPath": servlet,
        "basePath": base_path,
    }


def _project_base_path(files: Iterable[Dict[str, Any]]) -> str:
    return str(_spring_project_config(files).get("basePath") or "")

def _schema_for_java_type(raw_type: str, models: Dict[str, Dict[str, Any]]) -> Tuple[Optional[Dict[str, Any]], Any, str]:
    """Resolve Java/Kotlin type expressions to an already expanded JSON schema."""
    raw = re.sub(r"@[A-Za-z_$][\w$]*(?:\([^)]*\))?", "", str(raw_type or "")).strip()
    raw = re.sub(r"\s+", "", raw)
    if not raw or raw in ("void", "Void"):
        return None, None, ""
    wrappers = ("ResponseEntity", "HttpEntity", "RequestEntity", "Mono", "Flux", "CompletableFuture",
                "CompletionStage", "Future", "Callable", "DeferredResult", "Optional")
    changed = True
    while changed:
        changed = False
        for wrapper in wrappers:
            match = re.match(r"^(?:[\w$.]+\.)?%s<(.+)>$" % wrapper, raw)
            if match:
                raw = match.group(1).strip()
                changed = True
                break
    list_match = re.match(r"^(?:List|Set|Collection|Iterable|ArrayList|Flux)<(.+)>$", raw)
    if list_match:
        child_schema, child_example, child_name = _schema_for_java_type(_split_top_level(list_match.group(1))[0], models)
        return {"type": "array", "items": child_schema or {"type": "object"}}, [child_example], "List<%s>" % child_name
    if raw.endswith("[]"):
        child_schema, child_example, child_name = _schema_for_java_type(raw[:-2], models)
        return {"type": "array", "items": child_schema or {"type": "object"}}, [child_example], "%s[]" % child_name
    map_match = re.match(r"^(?:Map|HashMap|LinkedHashMap)<[^,]+,(.+)>$", raw)
    if map_match:
        child_schema, child_example, child_name = _schema_for_java_type(map_match.group(1), models)
        return {"type": "object", "additionalProperties": child_schema or {"type": "object"}}, {"key": child_example}, "Map<String,%s>" % child_name
    generic = re.match(r"^([\w$.]+)<(.+)>$", raw)
    if generic and models.get(generic.group(1).rsplit(".", 1)[-1]):
        name = generic.group(1).rsplit(".", 1)[-1]
        model = models[name]
        args = [_schema_for_java_type(a, models) for a in _split_top_level(generic.group(2))]
        schema = json.loads(json.dumps(model.get("schema")))
        example = json.loads(json.dumps(model.get("example")))
        params = list(model.get("typeParams") or [])
        mapping = {p: args[i] for i, p in enumerate(params) if i < len(args)}

        def fill(node, sample):
            # a type variable shows up as {"type": "object", "description": "Java type T"}
            if isinstance(node, dict):
                desc = node.get("description") or ""
                m = re.match(r"^Java type ([A-Za-z_$][\w$]*)$", desc) if node.get("type") == "object" and len(node) <= 3 else None
                if m and (m.group(1) in mapping or (not params and len(args) == 1 and re.match(r"^[A-Z]$", m.group(1)))):
                    arg = mapping.get(m.group(1)) or args[0]
                    return json.loads(json.dumps(arg[0] or {"type": "object"})), json.loads(json.dumps(arg[1]))
                if node.get("type") == "array" and isinstance(node.get("items"), dict):
                    node["items"], item = fill(node["items"], sample[0] if isinstance(sample, list) and sample else None)
                    return node, ([item] if isinstance(sample, list) else sample)
                if isinstance(node.get("properties"), dict):
                    sample = sample if isinstance(sample, dict) else {}
                    for key, child in list(node["properties"].items()):
                        node["properties"][key], sample[key] = fill(child, sample.get(key))
                if isinstance(node.get("additionalProperties"), dict):
                    node["additionalProperties"], _ = fill(node["additionalProperties"], None)
            return node, sample
        schema, example = fill(schema, example)
        schema["title"] = "%s<%s>" % (name, ", ".join(a[2] or "?" for a in args))
        return schema, example, schema["title"]
    simple = raw.rsplit(".", 1)[-1]
    scalar_schema = {
        "String": ({"type": "string"}, "string"), "UUID": ({"type": "string", "format": "uuid"}, "00000000-0000-0000-0000-000000000000"),
        "Integer": ({"type": "integer"}, 0), "int": ({"type": "integer"}, 0), "Long": ({"type": "integer"}, 0), "long": ({"type": "integer"}, 0),
        "Double": ({"type": "number"}, 0), "double": ({"type": "number"}, 0), "Float": ({"type": "number"}, 0), "float": ({"type": "number"}, 0),
        "BigDecimal": ({"type": "number"}, 0), "Boolean": ({"type": "boolean"}, False), "boolean": ({"type": "boolean"}, False),
        "LocalDate": ({"type": "string", "format": "date"}, "2026-01-01"), "LocalDateTime": ({"type": "string", "format": "date-time"}, "2026-01-01T00:00:00"),
        "Instant": ({"type": "string", "format": "date-time"}, "2026-01-01T00:00:00Z"), "Object": ({"type": "object"}, {}),
    }
    if simple in scalar_schema:
        schema, example = scalar_schema[simple]
        return dict(schema), example, simple
    model = models.get(simple)
    if model:
        return json.loads(json.dumps(model.get("schema"))), json.loads(json.dumps(model.get("example"))), simple
    return {"type": "object", "description": "Java type %s" % simple}, {}, simple

def _endpoint(method: str, path: str, source: str, framework: str, text: str,
              metadata: Optional[Dict[str, Any]] = None,
              models: Optional[Dict[str, Dict[str, Any]]] = None) -> Dict[str, Any]:
    method = method.upper()
    clean = _join("", path)
    source_key = "%s:%s:%s" % (source, method, clean)
    metadata, models = metadata or {}, models or {}
    params = [{"on": True, "k": name, "v": "", "d": "Path parameter"}
              for name in re.findall(r"(?<!\$)\{([^}]+)\}", clean)]
    known = {item["k"] for item in params}
    parameter_details = {item.get("name"): item for item in metadata.get("parameters", []) if isinstance(item, dict)}
    params.extend({"on": parameter_details.get(name, {}).get("required", True) is not False or parameter_details.get(name, {}).get("defaultValue") is not None,
                   "k": name,
                   "v": str(parameter_details.get(name, {}).get("defaultValue") or ""),
                   "d": "Query parameter" + ((" · " + str(parameter_details.get(name, {}).get("javaType"))) if parameter_details.get(name, {}).get("javaType") else "")}
                  for name in metadata.get("query", []) if name not in known)
    auth = str(metadata.get("authType") or _auth(text))
    request_schema, request_example, request_type = _schema_for_java_type(str(metadata.get("bodyType") or ""), models)
    response_schema, response_example, response_type = _schema_for_java_type(str(metadata.get("responseType") or ""), models)
    body_example = json.dumps(request_example if request_schema is not None else {}, indent=2) if metadata.get("bodyType") else "{\n  \n}"
    detected_headers = []
    for name in metadata.get("headers", []):
        if name and name not in {item["k"] for item in detected_headers}:
            detail = parameter_details.get(name, {})
            detected_headers.append({"on": detail.get("required", True) is not False or detail.get("defaultValue") is not None,
                                     "k": name, "v": str(detail.get("defaultValue") or ""),
                                     "d": ("Required request header" if detail.get("required", True) else "Optional request header") +
                                          ((" · " + str(detail.get("javaType"))) if detail.get("javaType") else "")})
    consumes = list(metadata.get("consumes") or [])
    produces = list(metadata.get("produces") or [])
    if metadata.get("bodyType"):
        detected_headers.append({"on": True, "k": "Content-Type", "v": consumes[0] if consumes else "application/json",
                                 "d": "Generated from the discovered request body"})
    if produces:
        detected_headers.append({"on": True, "k": "Accept", "v": produces[0], "d": "Generated from @RequestMapping produces"})
    request = {
        "name": "%s %s" % (method, clean), "method": method,
        "url": "{{baseUrl}}" + re.sub(r"\$\{([^}:]+)(?::[^}]*)?\}", r"{{\1}}", clean), "params": params, "headers": detected_headers,
        "auth": {"type": auth, "token": "{{accessToken}}" if auth == "bearer" else "",
                 "user": "", "pass": "", "key": "", "val": "", "addTo": "header"},
        "body": {"mode": "raw" if (metadata.get("bodyType") or (framework != "Spring Boot" and method in ("POST", "PUT", "PATCH"))) else "none",
                 "raw": body_example if (metadata.get("bodyType") or (framework != "Spring Boot" and method in ("POST", "PUT", "PATCH"))) else "",
                 "lang": "json", "form": [], "urlenc": []},
        "tests": "", "autoHeaders": {},
    }
    if metadata.get("formParts"):
        # V71: multipart/form-data — one field per @RequestPart / MultipartFile parameter (files as file
        # fields, DTO parts as JSON text); the browser sets the multipart Content-Type with its boundary
        form = []
        for part in metadata["formParts"]:
            value = ""
            if part["type"] == "text":
                part_schema, part_example, _ = _schema_for_java_type(part.get("javaType") or "", models or {})
                value = json.dumps(part_example, ensure_ascii=False) if part_schema is not None and part_example not in (None, {}, "") else ""
            form.append({"on": bool(part.get("required", True)), "k": part["name"], "v": value, "type": part["type"],
                         "d": ("File" + (" (several allowed)" if part.get("multiple") else "")) if part["type"] == "file" else "Part · " + str(part.get("javaType") or "")})
        request["body"] = {"mode": "form", "raw": "", "lang": "json", "form": form, "urlenc": []}
        request["headers"] = [h for h in request["headers"] if h.get("k", "").lower() != "content-type"]
    # Engineering 4: contract tests from the discovered response schema. The FINGERPRINT is computed
    # without them, so Smart Sync does not report every existing endpoint as changed just because tests
    # were introduced; the generatedSpec (the three-way-merge base) includes them, so a later sync can
    # tell "user edited the tests" (preserved) from "generator changed the tests" (updated).
    fingerprint_source = json.dumps(request, sort_keys=True, separators=(",", ":"))
    request["tests"] = contract_test_script(method, clean, response_schema,
                                            response_type or metadata.get("responseType"),
                                            metadata.get("sourceSymbol") or "")
    generated = json.dumps(request, sort_keys=True, separators=(",", ":"))
    return {"method": method, "path": clean, "name": request["name"], "source": source,
            "framework": framework, "auth": auth, "request": request,
            "sourceKey": source_key, "fingerprint": hashlib.sha256(fingerprint_source.encode()).hexdigest(),
            "generatedSpec": generated, "confidence": metadata.get("confidence") or ("exact" if framework == "Spring Boot" else "inferred"),
            "requestBodyType": request_type or metadata.get("bodyType"), "requestSchema": request_schema,
            "requestExample": request_example if request_schema is not None else None,
            "responseBodyType": response_type or metadata.get("responseType"), "responseSchema": response_schema,
            "responseExample": response_example if response_schema is not None else None,
            "headersDetected": metadata.get("headers", []), "parameterDetails": metadata.get("parameters", []),
            "consumes": metadata.get("consumes", []), "produces": metadata.get("produces", []),
            "logic": metadata.get("logic", {}),
            "sourceLine": metadata.get("sourceLine", 0), "sourceSymbol": metadata.get("sourceSymbol", ""),
            "parserEngine": metadata.get("parserEngine", "structural-fallback")}


def _scan_file(path: str, text: str, constants: Dict[str, str], project_base: str,
               models: Dict[str, Dict[str, Any]], auth_type: Optional[str] = None) -> List[Dict[str, Any]]:
    framework = _framework(path, text)
    found: List[Tuple[str, str]] = []
    if framework == "Spring Boot":
        found = _spring_routes(text, constants, project_base)
    elif framework == "NestJS":
        controller = re.search(r"@Controller\s*\(\s*[\"']([^\"']*)", text, re.I)
        base = controller.group(1) if controller else ""
        found += [(m.group(1), _join(base, m.group(2))) for m in re.finditer(
            r"@(Get|Post|Put|Patch|Delete)\s*\(\s*[\"']?([^\"',)]*)", text, re.I)]
    elif framework == "Express":
        found += [(m.group(1), m.group(2)) for m in re.finditer(
            r"\b(?:router|app)\.(get|post|put|patch|delete)\s*\(\s*[\"']([^\"']+)", text, re.I)]
    elif framework == "Laravel":
        found += [(m.group(1), m.group(2)) for m in re.finditer(
            r"Route::(get|post|put|patch|delete)\s*\(\s*[\"']([^\"']+)", text, re.I)]
    elif framework == "FastAPI":
        found += [(m.group(1), m.group(2)) for m in re.finditer(
            r"@\w+\.(get|post|put|patch|delete)\s*\(\s*[\"']([^\"']+)", text, re.I)]
    elif framework == "Flask":
        for m in re.finditer(r"@\w+\.route\s*\(\s*[\"']([^\"']+)[\"']([^)]*)\)", text, re.I):
            methods = re.findall(r"[\"'](GET|POST|PUT|PATCH|DELETE)[\"']", m.group(2), re.I) or ["GET"]
            found += [(method, m.group(1)) for method in methods]
    elif framework == "Django":
        found += [("GET", m.group(1)) for m in re.finditer(r"\b(?:path|re_path)\s*\(\s*r?[\"']([^\"']+)", text)]
    seen = set()
    output = []
    for record in found:
        method, url = record[0], record[1]
        metadata = dict(record[2] if len(record) > 2 else {})
        if auth_type is not None:
            metadata["authType"] = auth_type
        key = (method.upper(), url)
        if key not in seen:
            seen.add(key)
            output.append(_endpoint(method, url, path, framework, text, metadata, models))
    return output


def scan_sources(files: Iterable[Dict[str, Any]], collection_name: str = "Discovered APIs",
                 progress: Optional[Callable[[Dict[str, Any]], None]] = None,
                 constant_values: Optional[Dict[str, str]] = None,
                 base_url: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """``base_url`` (optional): {"variable": "losMasterUrl", "value": "https://uat…", "environment": "UAT"} —
    the generated requests use {{variable}} and the returned environment carries its value."""
    selected = list(files)
    def report(percent: int, phase: str, message: str, processed: int = 0, total_files: int = 0) -> None:
        if progress:
            progress({"percent": max(0, min(100, int(percent))), "phase": phase, "message": message,
                      "processedFiles": processed, "totalFiles": total_files})

    report(2, "preparing", "Preparing selected source files…", 0, len(selected))
    if not selected:
        raise ValueError("Select at least one source file or backend folder.")
    # Libraries (.jar): DTOs, enums, path constants and API interfaces built by another service.
    # They are turned into source stubs and indexed like source; see jar_index.py.
    if any(str(item.get("path") or "").lower().endswith(".jar") for item in selected):
        report(4, "libraries", "Reading library jars…", 0, len(selected))
    selected, libraries = expand_libraries(selected)
    # V71: Kotlin sources are rewritten into the Java shape the Spring parsers read (kotlin_compat.py)
    selected = [dict(item, content=kotlin_to_java(str(item.get("content") or "")), kotlin=True)
                if str(item.get("path") or "").lower().endswith(".kt") and item.get("content") else item for item in selected]
    # A library interface's routes are only real endpoints if this service implements it with a
    # controller (Feign clients and unrelated interfaces in the jar are outbound/irrelevant).
    implemented: Dict[str, str] = {}
    for item in selected:
        if item.get("library"):
            continue
        text = str(item.get("content") or "")
        if not re.search(r"@(?:RestController|Controller)\b", text):
            continue
        for m in re.finditer(r"\bclass\s+\w+[^{]*?\bimplements\s+([^{]+)\{", text):
            for name in re.split(r"[\s,]+", re.sub(r"<[^<>]*>", "", m.group(1))):
                if name:
                    implemented.setdefault(name.rsplit(".", 1)[-1], str(item.get("path") or ""))
    def supported(item: Dict[str, Any]) -> bool:
        if item.get("library"):
            return True
        raw = str(item.get("path") or "").replace("\\", "/")
        parts = [part.lower() for part in PurePosixPath(raw).parts]
        if any(part in IGNORED_DIRECTORIES for part in parts[:-1]):
            return False
        path = PurePosixPath(raw)
        return path.suffix.lower() in SOURCE_EXTENSIONS or _is_config_name(path.name.lower())
    relevant = [item for item in selected if supported(item)]
    if len(relevant) > MAX_RELEVANT_FILES:
        raise ValueError("A scan is limited to %s relevant source/config files after build folders are ignored." % MAX_RELEVANT_FILES)
    endpoints: List[Dict[str, Any]] = []
    skipped = len(selected) - len(relevant)
    total = 0
    frameworks = set()
    diagnostics = []
    report(7, "indexing", "Resolving project constants…", 0, len(relevant))
    constants = _java_constants(relevant)
    # Values the user typed for constants that are not in the selection (their class lives in another
    # module / a jar that was not added): applied on top, by full name (Constants.PATH.X) and leaf.
    for key, value in (constant_values or {}).items():
        key, value = str(key).strip(), str(value or "").strip()
        if key and value:
            constants[key] = value
            constants.setdefault(key.rsplit(".", 1)[-1], value)
    java_model_candidates = sum(1 for item in relevant if str(item.get("path") or "").lower().endswith((".java", ".kt")))
    report(13, "models", "Resolving request and response models…", 0, java_model_candidates)
    def model_progress(processed: int, total_models: int, current_path: str) -> None:
        # Keep model resolution inside 13..18% and expose real file progress so
        # the UI never looks frozen at 22% after browser-side scaling.
        percent = 13 if not total_models else 13 + int((processed / total_models) * 5)
        name = PurePosixPath(current_path).name if current_path else ""
        message = "Resolving request and response models…" + ((" " + name) if name else "")
        report(percent, "models", message, processed, total_models)
    models = _java_models(relevant, model_progress)
    report(19, "base-path", "Detecting application base paths…", java_model_candidates, java_model_candidates)
    project_config = _spring_project_config(relevant)
    project_base = str(project_config.get("basePath") or "")
    # Spring's servlet context path does not apply to sibling Node projects in
    # a mixed selection; framework-specific base paths are resolved separately.
    report(24, "typescript", "Indexing TypeScript and JavaScript routes…", 0, len(relevant))
    typed_routes = typescript_routes(relevant, "")
    source_count = 0
    source_candidates = sum(1 for item in relevant if PurePosixPath(str(item.get("path") or "")).suffix.lower() in SOURCE_EXTENSIONS and str(item.get("content") or ""))
    processed_source = 0
    report(28, "parsing", "Parsing source routes…", 0, source_candidates)
    # simple class name -> source text (sources and library stubs), for inherited controller mappings
    class_texts: Dict[str, str] = {}
    controller_bases: set = set()       # classes that controllers extend: their routes only exist under a controller
    for item in selected:
        t = str(item.get("content") or "")
        for m in re.finditer(r"\b(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)", t):
            class_texts.setdefault(m.group(1), t)
        if re.search(r"@(?:RestController|Controller)\b", t):
            for m in re.finditer(r"\bclass\s+[A-Za-z_$][\w$]*\s*(?:<[^{]*?>)?\s+extends\s+([\w$.]+)", t):
                controller_bases.add(m.group(1).rsplit(".", 1)[-1])
    for item in relevant:
        path = str(item.get("path") or "").replace("\\", "/")[:500]
        text = str(item.get("content") or "")
        total += len(text.encode("utf-8", errors="ignore"))
        if total > MAX_SOURCE_BYTES:
            raise ValueError("Selected source exceeds the %s MB scan limit." % (MAX_SOURCE_BYTES // (1024 * 1024)))
        if PurePosixPath(path).suffix.lower() not in SOURCE_EXTENSIONS or not text:
            skipped += 1
            continue
        # V71: `import static com.acme.Constants.PATH.*;` / `…PATH.FAS_API;` — a bare FAS_API in this file is
        # THAT class's constant (the same name may exist in other classes / modules)
        file_constants = _with_static_imports(text, constants)
        library_controller = ""
        own = re.search(r"\bclass\s+([A-Za-z_$][\w$]*)", text)
        if own and own.group(1) in controller_bases and not re.search(r"@(?:RestController|Controller)\b", text):
            diagnostics.append({"path": path, "status": "base-controller", "framework": "Spring Boot",
                                "message": "Base class of a controller: its mappings are listed under the controller(s) that extend it."})
            continue
        if item.get("library"):
            # library classes feed constants and models; only interfaces implemented by one of this
            # service's controllers contribute routes
            class_name = item.get("libraryClass") or PurePosixPath(path.split("!/")[-1]).stem
            library_controller = implemented.get(class_name, "") or (path if item.get("isController") else "")
            if not library_controller or item.get("isFeign") or not re.search(r"@(?:Get|Post|Put|Patch|Delete|Request)Mapping\b", text):
                continue
        source_count += 1
        processed_source += 1
        framework = _framework(path, text)
        # Authentication markers are file-scoped. Compute them once instead
        # of rescanning the complete controller for every discovered endpoint.
        file_auth = _auth(text)
        descriptors = typed_routes.get(path, [])
        discovered: List[Dict[str, Any]] = []
        # Spring mapping annotations frequently reference constants. javalang
        # parses those annotations successfully but its literal extractor does
        # not resolve MemberReference values, which previously produced a set
        # of false `/base` routes and prevented the structural fallback from
        # ever running. Resolve Spring structurally first (across the complete
        # project constant index), then use the AST only if structural parsing
        # finds nothing.
        if path.lower().endswith((".java", ".kt")) and framework == "Spring Boot":
            discovered = _scan_file(path, text, file_constants, project_base, models, file_auth)
            if not discovered:
                descriptors = java_routes(path, text, project_base)
        elif not descriptors and path.lower().endswith(".py") and framework in ("FastAPI", "Flask", "Django"):
            descriptors = python_routes(path, text)
        if not discovered and descriptors:
            for descriptor in descriptors:
                route_metadata = dict(descriptor.get("metadata") or {})
                route_metadata.update({"sourceLine": descriptor.get("line", 0),
                                       "sourceSymbol": descriptor.get("symbol", ""),
                                       "parserEngine": descriptor.get("engine", "ast"),
                                       "confidence": descriptor.get("confidence", "exact"),
                                       "authType": file_auth})
                discovered.append(_endpoint(descriptor["method"], descriptor["path"], path,
                                            descriptor.get("framework") or framework, text, route_metadata, models))
        elif not discovered and not descriptors:
            discovered = _scan_file(path, text, file_constants, project_base, models, file_auth)
        if library_controller:
            for endpoint in discovered:
                endpoint["implementedBy"] = library_controller
                endpoint["library"] = path.split("!/")[0]
        # V70: mappings inherited from a base class (OrderController extends BaseCrudController<Order>):
        # the base's methods are served under THIS controller's class-level path
        inherited = _inherited_routes(path, text, class_texts, file_constants, project_base, models, file_auth)
        if inherited:
            have = {(e["method"], e["path"]) for e in discovered}
            discovered = discovered + [e for e in inherited if (e["method"], e["path"]) not in have]
        endpoints.extend(discovered)
        frameworks.update(e["framework"] for e in discovered)
        if discovered:
            diagnostics.append({"path": path, "status": "matched", "framework": discovered[0].get("framework") or framework,
                                "endpoints": len(discovered), "engine": discovered[0].get("parserEngine"),
                                "exact": sum(item.get("confidence") == "exact" for item in discovered)})
        elif framework != "Unknown":
            diagnostics.append({"path": path, "status": "no-routes", "framework": framework,
                                "message": "Framework markers found, but no HTTP mapping annotation/route was resolved."})
        if source_candidates:
            percent = 28 + int((processed_source / source_candidates) * 57)
            report(percent, "parsing", "Parsing source routes…", processed_source, source_candidates)
    report(88, "building", "Building discovered API collection…", source_count, source_count)
    base_cfg = base_url if isinstance(base_url, dict) else {}
    base_var = re.sub(r"[^A-Za-z0-9_.-]+", "", str(base_cfg.get("variable") or "")) or "baseUrl"
    base_value = str(base_cfg.get("value") or "").strip().rstrip("/")
    if base_var != "baseUrl":
        for endpoint in endpoints:
            req = endpoint.get("request") or {}
            if isinstance(req.get("url"), str):
                req["url"] = req["url"].replace("{{baseUrl}}", "{{%s}}" % base_var)
    folders: Dict[str, List[Dict[str, Any]]] = {}
    for endpoint in endpoints:
        parts = [part for part in endpoint["path"].split("/") if part and not part.startswith("{")]
        folder = parts[0] if parts else endpoint["framework"]
        request_id = "r" + uuid.uuid4().hex[:10]
        folders.setdefault(folder, []).append({
            "id": request_id, "name": endpoint["name"], "req": endpoint["request"],
            "metadata": {"discoverySourceKey": endpoint["sourceKey"],
                         "discoveryFingerprint": endpoint["fingerprint"],
                         "discoveryGeneratedSpec": endpoint["generatedSpec"],
                         "discoveryGeneratedTests": endpoint["request"].get("tests") or "",
                         "discoveryPath": endpoint["path"],
                         "discoverySource": endpoint["source"],
                         "discoveryRequestBodyType": endpoint.get("requestBodyType"),
                         "discoveryResponseBodyType": endpoint.get("responseBodyType"),
                         "discoveryRequestSchema": endpoint.get("requestSchema"),
                         "discoveryResponseSchema": endpoint.get("responseSchema"),
                         "discoveryLogic": endpoint.get("logic")},
        })
    collection = {"id": "c" + uuid.uuid4().hex[:10], "name": collection_name.strip() or "Discovered APIs",
                  "open": True, "items": [{"id": "f" + uuid.uuid4().hex[:10], "name": name.title(),
                  "folder": True, "open": True, "items": items} for name, items in sorted(folders.items())]}
    report(96, "finalizing", "Finalizing diagnostics and generated environment…", source_count, source_count)
    warnings = []
    if not endpoints:
        warnings.append("No HTTP endpoints were found. For Spring Boot, select the project folder containing @RestController/@Controller classes; @Service classes alone do not expose routes.")
    for lib in libraries:
        if lib.get("error"):
            warnings.append("Library %s could not be read: %s" % (lib.get("jar"), lib["error"]))
        else:
            warnings.append("Library %s: %d classes indexed (%d models, %d constant holders, %d API interfaces%s)" % (
                lib["jar"], lib["classes"] + lib["sources"], lib["models"], lib["constants"], lib["apiInterfaces"],
                (", %d Feign clients ignored" % lib["feignClients"]) if lib["feignClients"] else ""))
    unresolved_counts: Dict[str, int] = {}
    owner_routes: Dict[str, set] = {}
    for index, e in enumerate(endpoints):
        # unresolved constants are kept in the path as {Owner.NAME} (or {NAME_IN_CAPS} for static imports)
        for ident in re.findall(r"\{([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+|[A-Z][A-Z0-9_]*_[A-Z0-9_]+)\}", e.get("path", "")):
            if ident not in constants and ident.rsplit(".", 1)[-1] not in constants:
                unresolved_counts[ident] = unresolved_counts.get(ident, 0) + 1
                owner_routes.setdefault(ident.rsplit(".", 1)[0] if "." in ident else ident, set()).add(index)
    unresolved_constants = [{"name": k, "owner": k.rsplit(".", 1)[0] if "." in k else "", "routes": v}
                            for k, v in sorted(unresolved_counts.items())]
    if unresolved_constants:
        owners = {owner: len(indexes) for owner, indexes in owner_routes.items()}
        warnings.append("Path constants not found in the selection: %s. Select the module/folder that declares %s, "
                        "add the library jar that contains it, or type the values below and rescan." % (
                            ", ".join("%s (%d route%s)" % (o, n, "" if n == 1 else "s") for o, n in sorted(owners.items())),
                            " / ".join(sorted(o.split(".")[0] for o in owners))))
    unresolved_routes = [e for e in endpoints if (e.get("metadata") or {}).get("unresolvedMappingExpressions") or "{" in e.get("path", "") and any(
        "." in seg for seg in re.findall(r"\{([^}]+)\}", e.get("path", "")))]
    if unresolved_routes and not libraries and not unresolved_constants:
        warnings.append("%d route(s) use path constants that were not found in the selection — add the library jar "
                        "(button \"Add library (.jar)\") or its source so they resolve." % len(unresolved_routes))
    if project_base:
        warnings.append("Detected Spring application base path: %s" % project_base)
    if project_config.get("activeProfiles"):
        warnings.append("Active Spring profiles: %s" % ", ".join(project_config["activeProfiles"]))
    if project_config.get("unresolvedPlaceholders"):
        warnings.append("Unresolved Spring placeholders preserved: %s" % ", ".join(project_config["unresolvedPlaceholders"]))
    report(100, "complete", "Scan complete.", source_count, source_count)
    environment_variables = [
        {"on": True, "k": base_var, "v": base_value or "http://localhost:8000", "d": "Discovered API base URL"},
        {"on": True, "k": "accessToken", "v": "", "d": "Bearer token (kept local)"},
    ]
    for placeholder in project_config.get("unresolvedPlaceholders") or []:
        environment_variables.append({"on": True, "k": placeholder, "v": "",
                                      "d": "Unresolved Spring configuration placeholder"})
    return {"frameworks": sorted(frameworks), "endpoints": endpoints, "collection": collection,
            "environment": {"name": str(base_cfg.get("environment") or "").strip() or "Local", "variables": environment_variables,
                            "baseUrlVariable": base_var, "baseUrl": base_value},
            "filesScanned": source_count, "filesSkipped": skipped, "diagnostics": diagnostics,
            "warnings": warnings, "constantsResolved": len(constants), "modelsResolved": len(models),
            "models": models, "basePath": project_base, "springConfig": project_config,
            "libraries": libraries, "unresolvedConstants": unresolved_constants}
