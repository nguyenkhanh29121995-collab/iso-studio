"""Read Java libraries (.jar) for API Discovery.

Services often depend on a *model library* — DTOs, enums, path constants and sometimes the
Spring API interfaces — built by another service and imported as a jar. Discovery only read
source code, so with the models/constants/interfaces living in a jar it could neither resolve
`@RequestMapping(ApiPaths.BASE)` nor the request/response models, and found no endpoints.

This module reads the jar (a zip of .class files, optionally with .java sources) with a small,
dependency-free class-file parser and turns every class into an equivalent *source stub*:

    public class ProductDto extends BaseDto {
        @JsonProperty("sku") @NotNull private String sku;
        private List<ItemDto> items;
    }
    public interface ApiPaths { public static final String BASE = "/api/v1"; }
    @RequestMapping("/products") public interface ProductApi {
        @GetMapping({"/{id}"}) ResponseEntity<ProductDto> get(@PathVariable("id") Long id);
    }

The stubs are fed to the same parsers as real source (constants, models, Spring routes), so a
library behaves exactly as if its source had been selected. Only RUNTIME-retained annotations
exist in class files — which covers Spring mappings, Jackson and Bean Validation.
"""
from __future__ import annotations

import base64
import re
import io
import struct
import zipfile
from typing import Any, Dict, List, Optional, Tuple

MAX_JAR_BYTES = 80 * 1024 * 1024
MAX_CLASSES = 20000

ACC_STATIC, ACC_FINAL, ACC_INTERFACE, ACC_SYNTHETIC = 0x0008, 0x0010, 0x0200, 0x1000
ACC_ANNOTATION, ACC_ENUM, ACC_ABSTRACT = 0x2000, 0x4000, 0x0400

_PRIMS = {"B": "byte", "C": "char", "D": "double", "F": "float", "I": "int", "J": "long",
          "S": "short", "Z": "boolean", "V": "void"}


class ClassFileError(ValueError):
    pass


def _simple(internal: str) -> str:
    """com/acme/dto/Order$Line -> Line"""
    return internal.replace("/", ".").rsplit(".", 1)[-1].split("$")[-1]


class _Reader:
    def __init__(self, data: bytes):
        self.d, self.p = data, 0

    def u1(self):
        v = self.d[self.p]; self.p += 1; return v

    def u2(self):
        v = struct.unpack_from(">H", self.d, self.p)[0]; self.p += 2; return v

    def u4(self):
        v = struct.unpack_from(">I", self.d, self.p)[0]; self.p += 4; return v

    def bytes(self, n):
        v = self.d[self.p:self.p + n]; self.p += n; return v


def parse_class(data: bytes) -> Dict[str, Any]:
    r = _Reader(data)
    if r.u4() != 0xCAFEBABE:
        raise ClassFileError("not a class file")
    r.u2(); r.u2()                                     # minor, major
    count = r.u2()
    pool: List[Any] = [None] * count
    i = 1
    while i < count:
        tag = r.u1()
        if tag == 1:
            raw = r.bytes(r.u2())
            try:
                pool[i] = ("utf8", raw.decode("utf-8"))
            except UnicodeDecodeError:                    # modified UTF-8 (\0 / supplementary chars)
                pool[i] = ("utf8", raw.decode("utf-8", "replace"))
        elif tag in (3, 4):
            v = r.bytes(4)
            pool[i] = ("int", struct.unpack(">i", v)[0]) if tag == 3 else ("float", struct.unpack(">f", v)[0])
        elif tag in (5, 6):
            v = r.bytes(8)
            pool[i] = ("long", struct.unpack(">q", v)[0]) if tag == 5 else ("double", struct.unpack(">d", v)[0])
            i += 1                                        # 8-byte constants take two slots
        elif tag in (7, 8, 16, 19, 20):
            pool[i] = (("class", "string", "methodtype", "module", "package")[(7, 8, 16, 19, 20).index(tag)], r.u2())
        elif tag in (9, 10, 11, 12, 17, 18):
            pool[i] = ("ref", r.u2(), r.u2())
        elif tag == 15:
            pool[i] = ("handle", r.u1(), r.u2())
        else:
            raise ClassFileError("bad constant pool tag %d" % tag)
        i += 1

    def utf(idx):
        e = pool[idx] if 0 < idx < len(pool) else None
        return e[1] if e and e[0] == "utf8" else ""

    def cls(idx):
        e = pool[idx] if 0 < idx < len(pool) else None
        return utf(e[1]) if e and e[0] == "class" else ""

    def const(idx):
        e = pool[idx] if 0 < idx < len(pool) else None
        if not e:
            return None
        if e[0] == "string":
            return utf(e[1])
        if e[0] in ("int", "long", "float", "double"):
            return e[1]
        if e[0] == "utf8":
            return e[1]
        return None

    def element_value(rr):
        tag = chr(rr.u1())
        if tag in "BCDFIJSZs":
            v = const(rr.u2())
            if tag == "Z":
                return ("bool", bool(v))
            if tag == "C":
                return ("char", chr(v) if isinstance(v, int) else v)
            return ("str", v) if tag == "s" else ("num", v)
        if tag == "e":
            t, n = utf(rr.u2()), utf(rr.u2())
            return ("enum", _desc_type(t), n)
        if tag == "c":
            return ("class", _desc_type(utf(rr.u2())))
        if tag == "@":
            return ("ann", annotation(rr))
        if tag == "[":
            return ("arr", [element_value(rr) for _ in range(rr.u2())])
        raise ClassFileError("bad element value tag %r" % tag)

    def annotation(rr):
        type_name = utf(rr.u2())
        pairs = []
        for _ in range(rr.u2()):
            pairs.append((utf(rr.u2()), element_value(rr)))
        return {"type": _desc_type(type_name), "values": pairs}

    def attributes(rr):
        out = {}
        for _ in range(rr.u2()):
            name = utf(rr.u2()); length = rr.u4(); start = rr.p
            body = _Reader(rr.d); body.p = start
            if name in ("RuntimeVisibleAnnotations",):
                out[name] = [annotation(body) for _ in range(body.u2())]
            elif name == "RuntimeVisibleParameterAnnotations":
                out[name] = [[annotation(body) for _ in range(body.u2())] for _ in range(body.u1())]
            elif name == "Signature":
                out[name] = utf(body.u2())
            elif name == "ConstantValue":
                out[name] = const(body.u2())
            elif name == "MethodParameters":
                names = []
                for _ in range(body.u1()):
                    names.append(utf(body.u2())); body.u2()
                out[name] = names
            elif name == "Record":
                comps = []
                for _ in range(body.u2()):
                    cname, cdesc = utf(body.u2()), utf(body.u2())
                    cattrs = attributes(body)
                    comps.append({"name": cname, "descriptor": cdesc, "attrs": cattrs})
                out[name] = comps
            rr.p = start + length
        return out

    access = r.u2()
    this_class = cls(r.u2())
    super_idx = r.u2()
    super_class = cls(super_idx) if super_idx else ""
    interfaces = [cls(r.u2()) for _ in range(r.u2())]
    fields = []
    for _ in range(r.u2()):
        f_access, f_name, f_desc = r.u2(), utf(r.u2()), utf(r.u2())
        fields.append({"access": f_access, "name": f_name, "descriptor": f_desc, "attrs": attributes(r)})
    methods = []
    for _ in range(r.u2()):
        m_access, m_name, m_desc = r.u2(), utf(r.u2()), utf(r.u2())
        methods.append({"access": m_access, "name": m_name, "descriptor": m_desc, "attrs": attributes(r)})
    attrs = attributes(r)
    return {"access": access, "name": this_class, "super": super_class, "interfaces": interfaces,
            "fields": fields, "methods": methods, "attrs": attrs}


# ---------------------------------------------------------------- descriptors & signatures
def _desc_type(desc: str) -> str:
    t, _ = _parse_desc(desc, 0)
    return t


def _parse_desc(s: str, i: int) -> Tuple[str, int]:
    dims = 0
    while i < len(s) and s[i] == "[":
        dims += 1; i += 1
    if i >= len(s):
        return "Object", i
    c = s[i]
    if c in _PRIMS:
        return _PRIMS[c] + "[]" * dims, i + 1
    if c == "L":
        end = s.index(";", i)
        return _simple(s[i + 1:end]) + "[]" * dims, end + 1
    return "Object", i + 1


def _parse_sig_type(s: str, i: int) -> Tuple[str, int]:
    """One (generic) type signature starting at s[i]: Ljava/util/List<Lcom/x/A;>; | TT; | [I | I"""
    dims = 0
    while i < len(s) and s[i] == "[":
        dims += 1; i += 1
    c = s[i]
    if c in _PRIMS:
        return _PRIMS[c] + "[]" * dims, i + 1
    if c == "T":
        end = s.index(";", i)
        return s[i + 1:end] + "[]" * dims, end + 1      # type variable (V70: kept, so BaseResponse<Data> can fill it)
    if c != "L":
        return "Object", i + 1
    i += 1
    name, args = "", ""
    while True:
        j = i
        while j < len(s) and s[j] not in "<;.":
            j += 1
        name = s[i:j]
        i = j
        if i < len(s) and s[i] == "<":
            i += 1
            parts = []
            while s[i] != ">":
                if s[i] == "*":
                    parts.append("?"); i += 1; continue
                if s[i] in "+-":
                    i += 1                              # ? extends / ? super — keep the bound type
                t, i = _parse_sig_type(s, i)
                parts.append(t)
            i += 1
            args = "<" + ", ".join(parts) + ">"
        if i < len(s) and s[i] == ".":                  # inner class of a generic outer
            i += 1
            continue
        break
    return _simple(name) + args + "[]" * dims, i + 1


def _method_types(desc: str, sig: Optional[str]) -> Tuple[List[str], str]:
    s = sig or desc
    i = 0
    if s.startswith("<"):                               # <T:Ljava/lang/Object;>(...)
        depth = 0
        while True:
            if s[i] == "<":
                depth += 1
            elif s[i] == ">":
                depth -= 1
                if depth == 0:
                    i += 1
                    break
            i += 1
    if s[i] != "(":
        return [], "void"
    i += 1
    params = []
    while s[i] != ")":
        t, i = _parse_sig_type(s, i)
        params.append(t)
    i += 1
    ret, _ = _parse_sig_type(s, i)
    return params, ret


# ---------------------------------------------------------------- annotations -> source text
def _q(text: str) -> str:
    return '"' + str(text).replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n") + '"'


def _ev(v) -> str:
    kind = v[0]
    if kind == "str":
        return _q(v[1])
    if kind == "num":
        return repr(v[1])
    if kind == "bool":
        return "true" if v[1] else "false"
    if kind == "char":
        return "'%s'" % v[1]
    if kind == "enum":
        return "%s.%s" % (v[1], v[2])
    if kind == "class":
        return "%s.class" % v[1]
    if kind == "ann":
        return _ann(v[1])
    if kind == "arr":
        return "{" + ", ".join(_ev(x) for x in v[1]) + "}"
    return "null"


def _ann(a: Dict[str, Any]) -> str:
    vals = a.get("values") or []
    if not vals:
        return "@" + a["type"]
    if len(vals) == 1 and vals[0][0] == "value":
        return "@%s(%s)" % (a["type"], _ev(vals[0][1]))
    return "@%s(%s)" % (a["type"], ", ".join("%s = %s" % (k, _ev(v)) for k, v in vals))


def _anns(attrs: Dict[str, Any]) -> str:
    return " ".join(_ann(a) for a in attrs.get("RuntimeVisibleAnnotations") or [] if not a["type"].startswith("Kotlin"))


MAPPING_ANNOTATIONS = {"RequestMapping", "GetMapping", "PostMapping", "PutMapping", "PatchMapping", "DeleteMapping"}


def class_to_stub(c: Dict[str, Any]) -> Dict[str, Any]:
    """Return {"name", "simple", "kind", "source", "hasRoutes", "isFeign", "interfaces"}."""
    internal = c["name"]
    simple = _simple(internal)
    pkg = internal.rsplit("/", 1)[0].replace("/", ".") if "/" in internal else ""
    access = c["access"]
    is_interface = bool(access & ACC_INTERFACE)
    is_enum = bool(access & ACC_ENUM)
    lines: List[str] = []
    if pkg:
        lines.append("package %s;" % pkg)
    head_anns = _anns(c["attrs"])
    ann_types = {a["type"] for a in c["attrs"].get("RuntimeVisibleAnnotations") or []}
    if access & ACC_ANNOTATION:
        return {"name": internal, "simple": simple, "kind": "annotation", "source": "", "hasRoutes": False,
                "isFeign": False, "interfaces": []}
    ext = ""
    if c["super"] and c["super"] not in ("java/lang/Object", "java/lang/Enum", "java/lang/Record") and not is_interface:
        ext = " extends " + _simple(c["super"])
    impl = [_simple(x) for x in c["interfaces"]]
    sig = c["attrs"].get("Signature") or ""
    tparams = ""
    if sig.startswith("<"):
        names, depth, j, cur = [], 0, 1, ""
        while j < len(sig):
            ch = sig[j]
            if ch == "<": depth += 1
            elif ch == ">":
                if depth == 0: break
                depth -= 1
            elif ch == ":" and depth == 0 and cur:
                names.append(cur); cur = ""
                # skip the bound(s)
                while j + 1 < len(sig) and sig[j + 1] == ":": j += 1
                k = j + 1; d2 = 0
                while k < len(sig):
                    if sig[k] == "<": d2 += 1
                    elif sig[k] == ">":
                        if d2 == 0: break
                        d2 -= 1
                    elif sig[k] == ";" and d2 == 0:
                        k += 1
                        if k < len(sig) and sig[k] == ":": k += 1; continue
                        break
                    k += 1
                j = k; continue
            elif depth == 0 and ch not in ":;":
                cur += ch
            j += 1
        if names: tparams = "<" + ", ".join(names) + ">"
    if is_interface:
        kind, decl = "interface", "public interface %s%s%s" % (simple, tparams, (" extends " + ", ".join(impl)) if impl else "")
    elif is_enum:
        kind, decl = "enum", "public enum %s" % simple
    else:
        kind = "class"
        decl = "public class %s%s%s%s" % (simple, tparams, ext, (" implements " + ", ".join(impl)) if impl else "")
    lines.append(("%s\n" % head_anns if head_anns else "") + decl + " {")
    if is_enum:
        consts = [f["name"] for f in c["fields"] if f["access"] & ACC_ENUM]
        lines.append("    " + ", ".join(consts) + ";")
    record = c["attrs"].get("Record")
    for f in c["fields"]:
        if f["access"] & (ACC_SYNTHETIC | ACC_ENUM):
            continue
        sig = f["attrs"].get("Signature")
        ftype = _parse_sig_type(sig, 0)[0] if sig else _desc_type(f["descriptor"])
        anns = _anns(f["attrs"])
        if f["access"] & ACC_STATIC:
            cv = f["attrs"].get("ConstantValue")
            if cv is None or not (f["access"] & ACC_FINAL):
                continue
            literal = _q(cv) if isinstance(cv, str) else repr(cv)
            lines.append("    public static final %s %s = %s;" % (ftype, f["name"], literal))
            continue
        if record:
            continue                                        # emitted as record components below
        lines.append("    %sprivate %s %s;" % (anns + " " if anns else "", ftype, f["name"]))
    if record:
        for comp in record:
            sig = comp["attrs"].get("Signature")
            ctype = _parse_sig_type(sig, 0)[0] if sig else _desc_type(comp["descriptor"])
            anns = _anns(comp["attrs"])
            lines.append("    %sprivate %s %s;" % (anns + " " if anns else "", ctype, comp["name"]))
    has_routes = bool(ann_types & MAPPING_ANNOTATIONS)
    for m in c["methods"]:
        m_anns = m["attrs"].get("RuntimeVisibleAnnotations") or []
        if not ({a["type"] for a in m_anns} & MAPPING_ANNOTATIONS):
            continue
        has_routes = True
        params, ret = _method_types(m["descriptor"], m["attrs"].get("Signature"))
        names = m["attrs"].get("MethodParameters") or []
        p_anns = m["attrs"].get("RuntimeVisibleParameterAnnotations") or []
        rendered = []
        for idx, ptype in enumerate(params):
            pa = " ".join(_ann(a) for a in (p_anns[idx] if idx < len(p_anns) else []))
            pname = names[idx] if idx < len(names) and names[idx] else "arg%d" % idx
            rendered.append(("%s " % pa if pa else "") + "%s %s" % (ptype, pname))
        lines.append("    %s\n    public %s %s(%s);" % (" ".join(_ann(a) for a in m_anns), ret, m["name"], ", ".join(rendered)))
    lines.append("}")
    return {"name": internal, "simple": simple, "kind": kind, "source": "\n".join(lines) + "\n",
            "hasRoutes": has_routes, "isFeign": "FeignClient" in ann_types,
            "isController": bool(ann_types & {"RestController", "Controller"}), "interfaces": impl}


# ---------------------------------------------------------------- jar -> stubs
THIRD_PARTY = re.compile(r"^(spring-|jackson-|tomcat-|hibernate-|slf4j|logback|log4j|netty-|reactor-|micrometer|commons-|guava|"
                         r"lombok|jakarta\.|javax\.|byte-buddy|snakeyaml|aspectj|HikariCP|postgresql|mysql|ojdbc|mssql|h2-|"
                         r"kotlin-|swagger|springdoc|httpclient|httpcore|okhttp|okio|feign-|openfeign|jboss|hk2|jersey|"
                         r"classmate|antlr|jaxb|xml|asm-|objenesis|mapstruct|poi|bcprov|jjwt|json-|gson|caffeine|"
                         r"protobuf|grpc-|opentelemetry|brave|zipkin|resilience4j|archaius|ribbon|eureka|jna|checker-|"
                         r"error_prone|j2objc|failureaccess|listenablefuture|jsr305|annotations-|validation-api|"
                         r"spring_|tomcat|undertow|jetty|elasticsearch|lucene|kafka|amqp|rabbit|redis|lettuce|jedis)", re.I)


def jar_stubs(path: str, data: bytes, _depth: int = 0) -> Dict[str, Any]:
    """Return {"files": [{path, content, library, libraryClass, hasRoutes, isFeign}], "stats": {...}}."""
    if len(data) > MAX_JAR_BYTES:
        raise ValueError("%s is larger than %d MB" % (path, MAX_JAR_BYTES // (1024 * 1024)))
    files: List[Dict[str, Any]] = []
    stats = {"jar": path, "classes": 0, "sources": 0, "models": 0, "constants": 0, "apiInterfaces": 0,
             "feignClients": 0, "errors": 0}
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = [n for n in z.namelist() if not n.endswith("/") and not n.startswith("META-INF/")]
        for name in names[:MAX_CLASSES * 2]:
            base = name.rsplit("/", 1)[-1]
            if name.endswith(".jar") and _depth == 0 and re.match(r"^(BOOT-INF|WEB-INF)/lib/", name) and not THIRD_PARTY.match(base):
                # V70: a Spring Boot fat jar carries the service's own libraries (models, constants, API
                # interfaces) as nested jars — read those too; framework jars are skipped
                try:
                    inner = jar_stubs("%s!/%s" % (path, name), z.read(name), _depth=1)
                except Exception:                           # noqa: BLE001
                    stats["errors"] += 1
                    continue
                files.extend(inner["files"])
                for k in ("classes", "sources", "models", "constants", "apiInterfaces", "feignClients", "controllers"):
                    stats[k] = stats.get(k, 0) + inner["stats"].get(k, 0)
                stats["nestedJars"] = stats.get("nestedJars", 0) + 1
                continue
            if name.endswith((".java", ".kt")):
                try:
                    content = z.read(name).decode("utf-8", "replace")
                except Exception:                           # noqa: BLE001
                    stats["errors"] += 1
                    continue
                stats["sources"] += 1
                files.append({"path": "%s!/%s" % (path, name), "content": content, "library": True,
                              "hasRoutes": False, "isFeign": "@FeignClient" in content})
                continue
            if not name.endswith(".class") or base in ("module-info.class", "package-info.class"):
                continue
            if stats["classes"] >= MAX_CLASSES:
                break
            try:
                stub = class_to_stub(parse_class(z.read(name)))
            except Exception:                               # noqa: BLE001 — skip unreadable classes
                stats["errors"] += 1
                continue
            stats["classes"] += 1
            if not stub["source"]:
                continue
            if stub["hasRoutes"]:
                stats["feignClients" if stub["isFeign"] else "apiInterfaces"] += 1
            if "static final String" in stub["source"]:
                stats["constants"] += 1
            if stub["kind"] in ("class", "enum") and not stub["hasRoutes"]:
                stats["models"] += 1
            if stub.get("isController"):
                stats["controllers"] = stats.get("controllers", 0) + 1
            files.append({"path": "%s!/%s" % (path, name[:-6] + ".java"), "content": stub["source"],
                          "library": True, "libraryClass": stub["simple"], "hasRoutes": stub["hasRoutes"],
                          "isFeign": stub["isFeign"], "isController": stub.get("isController", False)})
    # Prefer real sources (a -sources.jar) over stubs for the same class.
    seen = {}
    for f in files:
        key = f["path"].split("!/", 1)[-1].rsplit(".", 1)[0]
        if key not in seen or not f.get("libraryClass"):
            seen[key] = f
    return {"files": list(seen.values()), "stats": stats}


_JAR_CACHE: Dict[str, Dict[str, Any]] = {}


def expand_libraries(items: List[Dict[str, Any]]) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Replace every uploaded .jar (base64 in item["binary"]) with its source stubs."""
    out: List[Dict[str, Any]] = []
    libs: List[Dict[str, Any]] = []
    for item in items:
        path = str(item.get("path") or "")
        if path.lower().endswith(".jar"):
            raw = item.get("binary")
            if not raw:
                continue
            try:
                # V69: a jar is parsed once per content (its hash), not on every scan
                import hashlib
                h = hashlib.sha256(str(raw).encode("utf-8")).hexdigest()
                cached = _JAR_CACHE.get(h)
                if cached is None:
                    cached = jar_stubs(path, base64.b64decode(raw))
                    _JAR_CACHE[h] = cached
                    while len(_JAR_CACHE) > 32:
                        _JAR_CACHE.pop(next(iter(_JAR_CACHE)))
                result = {"files": [dict(f, path=path + "!/" + f["path"].split("!/", 1)[-1]) for f in cached["files"]],
                          "stats": dict(cached["stats"], jar=path, cached=cached is _JAR_CACHE.get(h) and True)}
            except Exception as exc:                        # noqa: BLE001
                libs.append({"jar": path, "error": str(exc)})
                continue
            out.extend(result["files"])
            libs.append(result["stats"])
        else:
            out.append(item)
    return out, libs
