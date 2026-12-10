"""Kotlin → Java-shaped text for API Discovery (V71).

Discovery's Spring parsers read Java declarations ("Type name", "public T method(…)"). Kotlin writes
them the other way round ("name: Type", "fun method(…): T"), so Kotlin controllers and data classes were
only partly understood. This rewrites the declarations that matter for routes and models — the result is
not compilable Java, just enough for the same parsers:

    fun get(@PathVariable id: Long): ResponseEntity<OrderDto>   →  public ResponseEntity<OrderDto> get(@PathVariable Long id)
    data class OrderDto(val id: Long, val items: List<Item>?)   →  public class OrderDto { private Long id; private List<Item> items; }
    @GetMapping(["/a", "/b"])                                     →  @GetMapping({"/a", "/b"})
    const val BASE = "/api"                                       (already read as a constant)
"""
from __future__ import annotations

import re

_SCALARS = {"Int": "Integer", "Long": "Long", "Short": "Short", "Byte": "Byte", "Double": "Double", "Float": "Float",
            "Boolean": "Boolean", "Char": "Character", "String": "String", "Any": "Object", "Unit": "void",
            "MutableList": "List", "MutableSet": "Set", "MutableMap": "Map", "Array": "Array"}


def _java_type(t: str) -> str:
    t = t.strip().rstrip("?").strip()
    t = re.sub(r"\?", "", t)
    m = re.match(r"^Array<(.+)>$", t)
    if m:
        return _java_type(m.group(1)) + "[]"
    return re.sub(r"\b(Int|Long|Short|Byte|Double|Float|Boolean|Char|String|Any|Unit|MutableList|MutableSet|MutableMap)\b",
                  lambda x: _SCALARS[x.group(1)], t)


def _split_params(s: str):
    out, depth, cur, q = [], 0, "", ""
    for ch in s:
        if q:
            cur += ch
            if ch == q: q = ""
            continue
        if ch in "\"'": q = ch
        if ch in "(<[{": depth += 1
        if ch in ")>]}": depth -= 1
        if ch == "," and depth == 0:
            out.append(cur); cur = ""; continue
        cur += ch
    if cur.strip(): out.append(cur)
    return out


def _param(p: str) -> str:
    """'@PathVariable("id") id: Long = 0' -> '@PathVariable("id") Long id'"""
    m = re.match(r"^\s*((?:@[\w.]+(?:\([^)]*\))?\s*)*)(?:(?:val|var)\s+)?([A-Za-z_]\w*)\s*:\s*([^=]+?)\s*(?:=.*)?$", p.strip(), re.S)
    if not m:
        return p
    return "%s%s %s" % (m.group(1), _java_type(m.group(3)), m.group(2))


def _match_paren(s: str, i: int) -> int:
    depth = 0
    for j in range(i, len(s)):
        if s[j] == "(": depth += 1
        elif s[j] == ")":
            depth -= 1
            if depth == 0: return j
    return -1


def kotlin_to_java(text: str) -> str:
    # annotation arrays ["/a", "/b"] -> {"/a", "/b"}
    text = re.sub(r"(@\w+\s*\([^)]*?)\[([^\]]*)\]", lambda m: m.group(1) + "{" + m.group(2) + "}", text)
    out, i = [], 0
    # data / regular classes with a primary constructor of properties
    for m in re.finditer(r"\b((?:data|open|abstract)\s+)*class\s+(\w+)(\s*<[^>]*>)?\s*(?:\(|(?=[:{\n]))", text):
        pass
    def class_sub(m):
        name, tparams, start = m.group(2), m.group(3) or "", m.end() - 1
        if text[start] != "(":
            return None
        end = _match_paren(text, start)
        if end < 0:
            return None
        fields = []
        for p in _split_params(text[start + 1:end]):
            pm = re.match(r"^\s*((?:@[\w.:]+(?:\([^)]*\))?\s*)*)(?:override\s+)?(?:val|var)\s+(\w+)\s*:\s*([^=]+?)\s*(?:=.*)?$", p.strip(), re.S)
            if pm:
                anns = re.sub(r"@(?:field|get|param):", "@", pm.group(1))
                fields.append("    %sprivate %s %s;" % (anns, _java_type(pm.group(3)), pm.group(2)))
        rest = text[end + 1:]
        sup = re.match(r"\s*:\s*([\w.<>, ]+?)(?:\(\))?\s*(?=\{|$|\n)", rest)
        ext = (" extends " + sup.group(1).split("(")[0].strip()) if sup else ""
        return ("public class %s%s%s {\n%s\n" % (name, tparams, ext, "\n".join(fields)), end + 1 + (sup.end() if sup else 0))
    pos = 0
    pattern = re.compile(r"\b(?:(?:data|open|abstract|sealed|internal|private)\s+)*class\s+(\w+)(\s*<[^>]*>)?\s*\(", re.S)
    while True:
        m = pattern.search(text, pos)
        if not m:
            out.append(text[pos:]); break
        res = class_sub(type("M", (), {"group": lambda self, k, _m=m: {0: _m.group(0), 2: _m.group(1), 3: _m.group(2)}.get(k), "end": lambda self, _m=m: _m.end()})())
        if not res:
            out.append(text[pos:m.end()]); pos = m.end(); continue
        decl, after = res
        out.append(text[pos:m.start()])
        rest = text[after:]
        if rest.lstrip().startswith("{"):
            # keep the class body, drop its opening brace (decl already opened one)
            k = rest.index("{"); out.append(decl); pos = after + k + 1
        else:
            out.append(decl + "}\n"); pos = after
    text = "".join(out)
    # functions: fun name(params): Type  ->  public Type name(params)
    def fun_sub(m):
        start = m.end() - 1
        end = _match_paren(text2, start)
        if end < 0:
            return None
        params = ", ".join(_param(p) for p in _split_params(text2[start + 1:end]))
        rest = text2[end + 1:]
        rt = re.match(r"\s*:\s*([\w.<>?, \[\]]+?)\s*(?=\{|=|\n|$)", rest)
        ret = _java_type(rt.group(1)) if rt else "void"
        return "public %s %s(%s)" % (ret, m.group(1), params), end + 1 + (rt.end() if rt else 0)
    text2, out, pos = text, [], 0
    fp = re.compile(r"\b(?:(?:override|open|suspend|private|internal|public|protected|inline)\s+)*fun\s+(?:<[^>]*>\s*)?(\w+)\s*\(")
    while True:
        m = fp.search(text2, pos)
        if not m:
            out.append(text2[pos:]); break
        res = fun_sub(m)
        if not res:
            out.append(text2[pos:m.end()]); pos = m.end(); continue
        out.append(text2[pos:m.start()] + res[0]); pos = res[1]
    text = "".join(out)
    # class-body properties: val x: Type = …  ->  private Type x;
    text = re.sub(r"^(\s*)((?:@[\w.:]+(?:\([^)]*\))?\s*)*)(?:(?:private|protected|internal|public|override|lateinit)\s+)*(?:val|var)\s+(\w+)\s*:\s*([\w.<>?, \[\]]+?)\s*(?:=.*)?$",
                  lambda m: "%s%sprivate %s %s;" % (m.group(1), re.sub(r"@(?:field|get):", "@", m.group(2)), _java_type(m.group(4)), m.group(3)), text, flags=re.M)
    # object Constants { … }  ->  class Constants { … }
    text = re.sub(r"\bobject\s+(\w+)", r"class \1", text)
    return text
