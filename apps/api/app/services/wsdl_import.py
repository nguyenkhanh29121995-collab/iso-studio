"""V104 WSDL 1.1 import: a WSDL (file text or URL, e.g. https://host/Service.svc?wsdl) becomes a collection —
one folder per SOAP port (SOAP 1.1 and SOAP 1.2 bindings separately), one request per operation, each with the
endpoint URL, the SOAPAction, the right headers and a sample envelope built from the XML Schema
(sequence / all / choice, complexContent extension, attributes, refs, enumerations, minOccurs / maxOccurs).

Imported documents (wsdl:import, xsd:import, xsd:include with a schemaLocation) are fetched relative to the
WSDL's URL — at most MAX_DOCS documents, MAX_BYTES each. Document/literal and RPC style are supported.
The result is the app's own collection shape (the same one /api/import returns), so the client only adds it.
"""
from __future__ import annotations

import ssl
import urllib.parse
import urllib.request
import uuid
import xml.etree.ElementTree as ET

WSDL = "http://schemas.xmlsoap.org/wsdl/"
SOAP11 = "http://schemas.xmlsoap.org/wsdl/soap/"
SOAP12 = "http://schemas.xmlsoap.org/wsdl/soap12/"
XSD = "http://www.w3.org/2001/XMLSchema"
ENV = {"1.1": "http://schemas.xmlsoap.org/soap/envelope/", "1.2": "http://www.w3.org/2003/05/soap-envelope"}
MAX_DOCS = 25
MAX_BYTES = 8 * 1024 * 1024
MAX_DEPTH = 10

SAMPLES = {
    "string": "?", "normalizedString": "?", "token": "?", "anyURI": "http://example.com", "QName": "?",
    "int": "0", "integer": "0", "long": "0", "short": "0", "byte": "0", "unsignedInt": "0", "unsignedLong": "0",
    "unsignedShort": "0", "unsignedByte": "0", "positiveInteger": "1", "nonNegativeInteger": "0",
    "negativeInteger": "-1", "nonPositiveInteger": "0", "decimal": "0.0", "float": "0.0", "double": "0.0",
    "boolean": "false", "date": "2026-01-01", "dateTime": "2026-01-01T00:00:00", "time": "00:00:00",
    "duration": "P1D", "base64Binary": "", "hexBinary": "", "guid": "00000000-0000-0000-0000-000000000000",
    "char": "0", "anyType": "?",
}


class WsdlError(Exception):
    pass


def q(ns, name):
    return "{%s}%s" % (ns, name)


def split_qname(value, node, nsmap):
    """'tns:Foo' in an attribute → (namespace, 'Foo'), using the prefixes in scope for that element."""
    value = (value or "").strip()
    if ":" in value:
        prefix, local = value.split(":", 1)
    else:
        prefix, local = "", value
    return nsmap.get(node, {}).get(prefix, nsmap.get(node, {}).get("", "")), local


class Fetcher:
    def __init__(self, verify_ssl=True, headers=None):
        self.ctx = ssl.create_default_context() if verify_ssl else ssl._create_unverified_context()  # noqa: S323
        self.headers = {k: v for k, v in (headers or {}).items() if k and v}
        self.count = 0

    def get(self, url):
        self.count += 1
        if self.count > MAX_DOCS:
            raise WsdlError("Too many imported documents (more than %d)" % MAX_DOCS)
        if not urllib.parse.urlparse(url).scheme in ("http", "https"):
            raise WsdlError("Only http(s) URLs can be fetched: %s" % url)
        req = urllib.request.Request(url, headers=dict({"Accept": "text/xml, application/xml, */*"}, **self.headers))
        try:
            with urllib.request.urlopen(req, timeout=30, context=self.ctx) as res:   # noqa: S310
                data = res.read(MAX_BYTES + 1)
        except ssl.SSLError as e:
            raise WsdlError("TLS error fetching %s: %s — untick “Verify TLS certificate” for an internal "
                            "server with its own certificate" % (url, e)) from e
        except Exception as e:  # noqa: BLE001
            raise WsdlError("Could not fetch %s: %s" % (url, e)) from e
        if len(data) > MAX_BYTES:
            raise WsdlError("%s is larger than %d MB" % (url, MAX_BYTES // 1024 // 1024))
        return data


def parse_with_ns(data):
    """ElementTree + the namespace prefixes in scope for every element (needed for QName attributes)."""
    events = ET.iterparse(__import__("io").BytesIO(data if isinstance(data, bytes) else data.encode("utf-8")),
                          events=("start-ns", "start", "end"))
    nsmap, stack, pending, root = {}, [{}], {}, None
    try:
        for ev, obj in events:
            if ev == "start-ns":
                pending[obj[0] or ""] = obj[1]
            elif ev == "start":
                scope = dict(stack[-1]); scope.update(pending); pending = {}
                stack.append(scope); nsmap[obj] = scope
                if root is None:
                    root = obj
            else:
                stack.pop()
    except ET.ParseError as e:
        raise WsdlError("Not valid XML: %s" % e) from e
    return root, nsmap


class Schema:
    def __init__(self):
        self.elements, self.types, self.groups, self.attr_groups = {}, {}, {}, {}
        self.qualified = {}     # targetNamespace → elementFormDefault == qualified
        self.nsmap = {}

    def add(self, schema_el, nsmap):
        self.nsmap.update(nsmap)
        tns = schema_el.get("targetNamespace", "")
        self.qualified[tns] = schema_el.get("elementFormDefault", "unqualified") == "qualified"
        for child in schema_el:
            name = child.get("name")
            if not name:
                continue
            key = (tns, name)
            tag = child.tag
            if tag == q(XSD, "element"):
                self.elements[key] = (child, tns)
            elif tag in (q(XSD, "complexType"), q(XSD, "simpleType")):
                self.types[key] = (child, tns)
            elif tag == q(XSD, "group"):
                self.groups[key] = (child, tns)
            elif tag == q(XSD, "attributeGroup"):
                self.attr_groups[key] = (child, tns)


class Sampler:
    """XML Schema → sample XML, the way SoapUI / Postman show it: '?' placeholders and
    <!--Optional:--> / <!--Zero or more repetitions:--> comments."""

    def __init__(self, schema):
        self.s = schema
        self.prefixes = {}

    def prefix(self, ns):
        if not ns:
            return ""
        if ns not in self.prefixes:
            self.prefixes[ns] = "ns%d" % (len(self.prefixes) + 1)
        return self.prefixes[ns]

    def tag(self, ns, name, qualified):
        p = self.prefix(ns) if (ns and qualified) else ""
        return "%s:%s" % (p, name) if p else name

    def element(self, el, tns, indent, depth, top=False, stack=()):
        lines = []
        occurs = (el.get("minOccurs"), el.get("maxOccurs"))
        if not top:
            if occurs[1] == "unbounded" or (occurs[1] and occurs[1].isdigit() and int(occurs[1]) > 1):
                lines.append("%s<!--%s:-->" % (indent, "Zero or more repetitions" if occurs[0] == "0" else "1 or more repetitions"))
            elif occurs[0] == "0":
                lines.append("%s<!--Optional:-->" % indent)
        ref = el.get("ref")
        if ref:
            ns, local = split_qname(ref, el, self.s.nsmap)
            target = self.s.elements.get((ns, local))
            if not target:      # defined in a schema that could not be loaded
                t = self.tag(ns, local, True)
                return lines + ["%s<%s>?</%s>" % (indent, t, t)]
            el, tns = target
            top_q = True
        else:
            top_q = top or self.s.qualified.get(tns, False) or el.get("form") == "qualified"
        name = el.get("name")
        tag = self.tag(tns, name, top_q)
        if depth > MAX_DEPTH:
            return lines + ["%s<%s>?</%s>" % (indent, tag, tag)]
        type_attr = el.get("type")
        ctype = el.find(q(XSD, "complexType"))
        stype = el.find(q(XSD, "simpleType"))
        if type_attr:
            ns, local = split_qname(type_attr, el, self.s.nsmap)
            if ns == XSD or (ns, local) not in self.s.types:
                return lines + ["%s<%s>%s</%s>" % (indent, tag, SAMPLES.get(local, "?"), tag)]
            if (ns, local) in stack:      # recursive type
                return lines + ["%s<%s>?</%s>" % (indent, tag, tag)]
            node, ttns = self.s.types[(ns, local)]
            stack = stack + ((ns, local),)
            if node.tag == q(XSD, "simpleType"):
                return lines + ["%s<%s>%s</%s>" % (indent, tag, self.simple_sample(node), tag)]
            ctype = node
        elif stype is not None:
            return lines + ["%s<%s>%s</%s>" % (indent, tag, self.simple_sample(stype), tag)]
        if ctype is None:
            return lines + ["%s<%s>?</%s>" % (indent, tag, tag)]
        attrs, inner, text = self.complex(ctype, tns, indent + "   ", depth + 1, stack)
        attr_s = "".join(' %s="%s"' % a for a in attrs)
        if inner:
            return lines + ["%s<%s%s>" % (indent, tag, attr_s)] + inner + ["%s</%s>" % (indent, tag)]
        return lines + ["%s<%s%s>%s</%s>" % (indent, tag, attr_s, text if text is not None else "", tag)]

    def simple_sample(self, stype):
        restr = stype.find(q(XSD, "restriction"))
        if restr is not None:
            enum = restr.find(q(XSD, "enumeration"))
            if enum is not None:
                return enum.get("value", "?")
            base = restr.get("base", "")
            return SAMPLES.get(base.split(":")[-1], "?")
        return "?"

    def complex(self, ctype, tns, indent, depth, stack):
        attrs, inner, text = [], [], None
        for child in ctype:
            t = child.tag
            if t in (q(XSD, "sequence"), q(XSD, "all"), q(XSD, "choice")):
                inner += self.particles(child, tns, indent, depth, stack)
            elif t == q(XSD, "attribute"):
                attrs.append(self.attribute(child))
            elif t == q(XSD, "attributeGroup"):
                attrs += self.attr_group(child)
            elif t == q(XSD, "group"):
                inner += self.group(child, tns, indent, depth, stack)
            elif t in (q(XSD, "complexContent"), q(XSD, "simpleContent")):
                ext = child.find(q(XSD, "extension"))
                if ext is None:
                    ext = child.find(q(XSD, "restriction"))
                if ext is None:
                    continue
                base_ns, base = split_qname(ext.get("base", ""), ext, self.s.nsmap)
                if t == q(XSD, "simpleContent"):
                    text = SAMPLES.get(base, "?")
                elif (base_ns, base) in self.s.types and (base_ns, base) not in stack and ext.tag.endswith("extension"):
                    bnode, btns = self.s.types[(base_ns, base)]
                    b_attrs, b_inner, _ = self.complex(bnode, btns, indent, depth + 1, stack + ((base_ns, base),))
                    attrs += b_attrs; inner += b_inner
                a2, i2, _ = self.complex(ext, tns, indent, depth, stack)
                attrs += a2; inner += i2
        return attrs, inner, text

    def particles(self, group, tns, indent, depth, stack):
        out = []
        is_choice = group.tag == q(XSD, "choice")
        if is_choice:
            out.append("%s<!--You have a CHOICE of the next items at this level-->" % indent)
        for p in group:
            if p.tag == q(XSD, "element"):
                out += self.element(p, tns, indent, depth, stack=stack)
            elif p.tag in (q(XSD, "sequence"), q(XSD, "choice"), q(XSD, "all")):
                out += self.particles(p, tns, indent, depth, stack)
            elif p.tag == q(XSD, "group"):
                out += self.group(p, tns, indent, depth, stack)
            elif p.tag == q(XSD, "any"):
                out.append("%s<!--You may enter ANY elements at this point-->" % indent)
        return out

    def group(self, ref_el, tns, indent, depth, stack):
        ns, local = split_qname(ref_el.get("ref", ""), ref_el, self.s.nsmap)
        g = self.s.groups.get((ns, local))
        if not g:
            return []
        out = []
        for p in g[0]:
            if p.tag in (q(XSD, "sequence"), q(XSD, "choice"), q(XSD, "all")):
                out += self.particles(p, g[1], indent, depth, stack)
        return out

    def attribute(self, a):
        name = a.get("name") or (a.get("ref") or "attr").split(":")[-1]
        t = (a.get("type") or "").split(":")[-1]
        return name, a.get("fixed") or a.get("default") or SAMPLES.get(t, "?")

    def attr_group(self, ref_el):
        ns, local = split_qname(ref_el.get("ref", ""), ref_el, self.s.nsmap)
        g = self.s.attr_groups.get((ns, local))
        return [self.attribute(a) for a in g[0] if a.tag == q(XSD, "attribute")] if g else []


def load(text=None, url=None, verify_ssl=True, headers=None):
    """→ (wsdl definitions elements with their nsmaps, Schema, base url)."""
    fetch = Fetcher(verify_ssl, headers)
    if url and not text:
        data = fetch.get(url)
    else:
        data = (text or "").encode("utf-8") if isinstance(text, str) else (text or b"")
    if not data.strip():
        raise WsdlError("The WSDL is empty")
    defs, schema, seen = [], Schema(), set()

    def walk(data, base):
        root, nsmap = parse_with_ns(data)
        if root.tag == q(XSD, "schema"):
            take_schema(root, nsmap, base)
            return
        if root.tag != q(WSDL, "definitions"):
            if root.tag.endswith("}description"):
                raise WsdlError("This is a WSDL 2.0 document; only WSDL 1.1 is supported")
            raise WsdlError("Not a WSDL document (root element <%s>)" % root.tag.split("}")[-1])
        defs.append((root, nsmap))
        for imp in root.findall(q(WSDL, "import")):
            follow(imp.get("location"), base)
        types = root.find(q(WSDL, "types"))
        if types is not None:
            for sch in types.findall(q(XSD, "schema")):
                take_schema(sch, nsmap, base)

    def take_schema(sch, nsmap, base):
        schema.add(sch, nsmap)
        for imp in list(sch.findall(q(XSD, "import"))) + list(sch.findall(q(XSD, "include"))):
            follow(imp.get("schemaLocation"), base)

    def follow(loc, base):
        if not loc:
            return
        full = urllib.parse.urljoin(base or "", loc)
        if full in seen:
            return
        seen.add(full)
        if not urllib.parse.urlparse(full).scheme.startswith("http"):
            return              # a relative import of a pasted file cannot be resolved; its types become "?"
        walk(fetch.get(full), full)

    if url:
        seen.add(url)
    walk(data, url or "")
    if not defs:
        raise WsdlError("No WSDL definitions found")
    return defs, schema


def to_collection(text=None, url=None, name=None, verify_ssl=True, headers=None):
    defs, schema = load(text, url, verify_ssl, headers)
    messages, port_types, bindings, services = {}, {}, {}, []
    for root, nsmap in defs:
        tns = root.get("targetNamespace", "")
        for m in root.findall(q(WSDL, "message")):
            parts = []
            for p in m.findall(q(WSDL, "part")):
                el, ty = p.get("element"), p.get("type")
                parts.append({"name": p.get("name"),
                              "element": split_qname(el, p, nsmap) if el else None,
                              "type": split_qname(ty, p, nsmap) if ty else None})
            messages[(tns, m.get("name"))] = parts
        for pt in root.findall(q(WSDL, "portType")):
            ops = {}
            for op in pt.findall(q(WSDL, "operation")):
                inp = op.find(q(WSDL, "input"))
                ops[op.get("name")] = {"input": split_qname(inp.get("message"), inp, nsmap) if inp is not None else None,
                                       "doc": (op.findtext(q(WSDL, "documentation")) or "").strip()}
            port_types[(tns, pt.get("name"))] = ops
        for b in root.findall(q(WSDL, "binding")):
            version = None
            for v, ns in (("1.1", SOAP11), ("1.2", SOAP12)):
                sb = b.find(q(ns, "binding"))
                if sb is not None:
                    version, style, soapns = v, sb.get("style", "document"), ns
            if not version:
                continue                       # an HTTP binding: not SOAP
            ops = {}
            for op in b.findall(q(WSDL, "operation")):
                so = op.find(q(soapns, "operation"))
                body = op.find(q(WSDL, "input"))
                sbody = body.find(q(soapns, "body")) if body is not None else None
                ops[op.get("name")] = {"action": so.get("soapAction", "") if so is not None else "",
                                       "style": (so.get("style") if so is not None and so.get("style") else style),
                                       "namespace": sbody.get("namespace", "") if sbody is not None else ""}
            bindings[(tns, b.get("name"))] = {"version": version, "type": split_qname(b.get("type"), b, nsmap), "ops": ops}
        for svc in root.findall(q(WSDL, "service")):
            for port in svc.findall(q(WSDL, "port")):
                addr = port.find(q(SOAP11, "address"))
                if addr is None:
                    addr = port.find(q(SOAP12, "address"))
                if addr is None:
                    continue
                services.append({"service": svc.get("name"), "port": port.get("name"),
                                 "binding": split_qname(port.get("binding"), port, nsmap), "url": addr.get("location", "")})
    if not services:
        # no <service>: still offer the operations of every SOAP binding, with an empty URL to fill in
        services = [{"service": b[1], "port": b[1], "binding": b, "url": "{{baseUrl}}"} for b in bindings]
    if not services:
        raise WsdlError("The WSDL has no SOAP binding")

    sampler = Sampler(schema)
    folders, total = [], 0
    for svc in services:
        bind = bindings.get(svc["binding"])
        if not bind:
            continue
        ops = port_types.get(bind["type"], {})
        items = []
        for op_name, op in bind["ops"].items():
            sampler.prefixes = {}
            pt_op = ops.get(op_name, {})
            parts = messages.get(pt_op.get("input") or ("", ""), [])
            body_lines = []
            if op["style"] == "rpc":
                ns = op["namespace"] or (bind["type"][0] if bind["type"] else "")
                p = sampler.prefix(ns)
                body_lines.append("      <%s:%s>" % (p, op_name) if p else "      <%s>" % op_name)
                for part in parts:
                    if part["element"]:
                        el = schema.elements.get(part["element"])
                        body_lines += sampler.element(el[0], el[1], "         ", 1, top=True) if el else ["         <%s>?</%s>" % (part["name"], part["name"])]
                    else:
                        t = (part["type"] or ("", "string"))[1]
                        body_lines.append("         <%s>%s</%s>" % (part["name"], SAMPLES.get(t, "?"), part["name"]))
                body_lines.append("      </%s:%s>" % (p, op_name) if p else "      </%s>" % op_name)
            else:
                for part in parts:
                    if part["element"] and part["element"] in schema.elements:
                        el, etns = schema.elements[part["element"]]
                        body_lines += sampler.element(el, etns, "      ", 0, top=True)
                    elif part["element"]:
                        ns, local = part["element"]; p = sampler.prefix(ns)
                        body_lines.append("      <%s:%s>?</%s:%s>" % (p, local, p, local))
            version = bind["version"]
            ns_decl = "".join(' xmlns:%s="%s"' % (p, ns) for ns, p in sampler.prefixes.items())
            envelope = ('<soap:Envelope xmlns:soap="%s"%s>\n   <soap:Header/>\n   <soap:Body>\n%s\n   </soap:Body>\n'
                        '</soap:Envelope>' % (ENV[version], ns_decl, "\n".join(body_lines) or "      <!-- no input -->"))
            action = op["action"]
            if version == "1.2":
                hdrs = [{"on": True, "k": "Content-Type", "v": "application/soap+xml; charset=utf-8" + ('; action="%s"' % action if action else ""), "d": "SOAP"}]
            else:
                hdrs = [{"on": True, "k": "Content-Type", "v": "text/xml; charset=utf-8", "d": "SOAP"},
                        {"on": True, "k": "SOAPAction", "v": '"%s"' % action, "d": "SOAP"}]
            hdrs.append({"on": True, "k": "", "v": "", "d": ""})
            req = {"name": op_name, "method": "POST", "url": svc["url"], "params": [{"on": True, "k": "", "v": "", "d": ""}],
                   "headers": hdrs, "auth": {"type": "none"}, "docs": pt_op.get("doc", ""),
                   "body": {"mode": "raw", "lang": "xml", "raw": envelope, "soap": {"version": version, "action": action},
                            "form": [{"on": True, "k": "", "v": "", "d": ""}], "urlenc": [{"on": True, "k": "", "v": "", "d": ""}]},
                   "preRequest": "", "tests": ""}
            items.append({"id": uuid.uuid4().hex[:12], "name": op_name, "req": req})
            total += 1
        if items:
            label = svc["port"] + ("" if svc["port"].lower().endswith(("12", "soap12")) or bind["version"] == "1.1" else " (SOAP 1.2)")
            folders.append({"id": uuid.uuid4().hex[:12], "name": label, "folder": True, "open": len(services) == 1, "items": items})
    if not total:
        raise WsdlError("The WSDL has no SOAP operations")
    coll_name = name or (services[0]["service"] if services else "WSDL")
    return {"id": uuid.uuid4().hex[:12], "name": coll_name, "open": True,
            "items": folders[0]["items"] if len(folders) == 1 else folders,
            "description": "Imported from WSDL%s" % (" " + url if url else "")}, total
