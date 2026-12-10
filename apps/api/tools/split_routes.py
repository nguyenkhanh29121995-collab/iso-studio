#!/usr/bin/env python3
"""Move the route branches of Handler._do_GET_inner / _do_POST_inner (app/_legacy.py) into
app/server/routes/<group>.py — mechanically, without changing what any route does.

Rules (checked by this tool, branches that do not qualify stay where they are):
  • a branch is a top-level `if <test on route>:` statement in the method;
  • every path through it must end in `return` / `raise` (so moving it cannot change fall-through);
  • the only method locals it may read are the ones assigned at the top of the method (route, u, …);
    they become parameters;
  • consecutive branches of the same URL group become one function, so the order of the checks is
    exactly the same as before.
The generated functions keep their code byte-for-byte (dedented) and are bound to the _legacy module
namespace (app/server/routes/__init__.py: bind()), so module globals such as `store` are looked up
live, exactly as before. Re-running the tool is a no-op once everything that qualifies has moved.

    py tools/split_routes.py --check   # report only
    py tools/split_routes.py           # rewrite
"""
from __future__ import annotations

import ast
import re
import sys
import textwrap
from collections import OrderedDict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LEGACY = ROOT / "app" / "_legacy.py"
ROUTES = ROOT / "app" / "server" / "routes"
METHODS = {"_do_GET_inner": "get", "_do_POST_inner": "post"}
# /api/<segment> → module (one module per domain, not per URL)
DOMAINS = {
    **dict.fromkeys(["login", "logout", "change_password", "me", "admin"], "accounts"),
    **dict.fromkeys(["license", "product", "features"], "licensing"),
    **dict.fromkeys(["storage", "backups", "recovery", "maintenance", "diagnostics", "observability",
                     "performance", "ping", "data", "db", "console"], "system"),
    **dict.fromkeys(["send", "cancel", "response", "responses", "response_delete"], "send"),
    **dict.fromkeys(["run", "runs", "run_tasks", "run_comment", "run_export", "run_scripts", "run_stats",
                     "run_stop"], "runs"),
    **dict.fromkeys(["workspace", "variables", "collections", "export", "import", "openapi", "validate",
                     "schemas", "versions", "docs"], "workspace"),
    **dict.fromkeys(["search", "global_search"], "search"),
    **dict.fromkeys(["metrics", "monitors", "monitor_events", "notifications", "mocks"], "monitoring"),
}


def always_exits(stmts) -> bool:
    if not stmts:
        return False
    last = stmts[-1]
    if isinstance(last, (ast.Return, ast.Raise)):
        return True
    if isinstance(last, ast.If):
        return always_exits(last.body) and always_exits(last.orelse)
    if isinstance(last, (ast.With, ast.AsyncWith)):
        return always_exits(last.body)
    if isinstance(last, ast.Try):
        return (always_exits(last.body) or always_exits(last.orelse)) and all(always_exits(h.body) for h in last.handlers) \
            if not last.finalbody else always_exits(last.finalbody) or ((always_exits(last.body) or always_exits(last.orelse)) and all(always_exits(h.body) for h in last.handlers))
    return False


def branch_exits(node) -> bool:
    """When the test matches, the branch always returns/raises; when no test matches it falls through
    (exactly what NOT_HANDLED reproduces)."""
    if not always_exits(node.body):
        return False
    if not node.orelse:
        return True
    if len(node.orelse) == 1 and isinstance(node.orelse[0], ast.If):
        return branch_exits(node.orelse[0])
    return always_exits(node.orelse)


def mentions_route(test) -> bool:
    return any(isinstance(n, ast.Name) and n.id == "route" for n in ast.walk(test))


def group_of(test) -> str:
    for n in ast.walk(test):
        if isinstance(n, ast.Constant) and isinstance(n.value, str) and n.value.startswith("/api/"):
            seg = n.value.split("/")[2] if len(n.value.split("/")) > 2 else "api"
            seg = re.sub(r"[^a-z0-9]+", "_", seg.lower()).strip("_") or "api"
            return DOMAINS.get(seg, seg)
    return "misc"


def names_read(node) -> set:
    out = set()
    for n in ast.walk(node):
        if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Load):
            out.add(n.id)
    return out


def names_bound_inside(node) -> set:
    out = set()
    for n in ast.walk(node):
        if isinstance(n, ast.Name) and isinstance(n.ctx, (ast.Store, ast.Del)):
            out.add(n.id)
        elif isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            out.add(n.name)
        elif isinstance(n, ast.arg):
            out.add(n.arg)
        elif isinstance(n, (ast.Import, ast.ImportFrom)):
            for a in n.names:
                out.add((a.asname or a.name).split(".")[0])
        elif isinstance(n, ast.ExceptHandler) and n.name:
            out.add(n.name)
    return out


def plan(source: str):
    tree = ast.parse(source)
    lines = source.split("\n")
    handler = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == "Handler")
    result = []
    for fn in handler.body:
        if not isinstance(fn, ast.FunctionDef) or fn.name not in METHODS:
            continue
        verb = METHODS[fn.name]
        assigned_so_far: set = set()
        runs = []                                  # [{group, stmts, params, last_end}]
        prev_end = None
        for st in fn.body:
            movable = isinstance(st, ast.If) and mentions_route(st.test) and branch_exits(st)
            local_reads = set()
            if movable:
                reads = names_read(st) - names_bound_inside(st)
                local_reads = reads & assigned_so_far
            if movable:
                grp = group_of(st.test)
                params = set(local_reads) - {"self"}
                if runs and runs[-1]["group"] == grp and runs[-1]["last_end"] == prev_end:
                    runs[-1]["stmts"].append(st)
                    runs[-1]["params"] |= params
                    runs[-1]["last_end"] = st.end_lineno
                else:
                    runs.append({"group": grp, "stmts": [st], "params": params, "last_end": st.end_lineno})
            else:
                for n in ast.walk(st):
                    if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store):
                        assigned_so_far.add(n.id)
            prev_end = st.end_lineno
        result.append((fn, verb, runs))
    return tree, lines, result


def main():
    check = "--check" in sys.argv
    source = LEGACY.read_text(encoding="utf-8")
    tree, lines, result = plan(source)
    edits = []                                     # (start_line, end_line, replacement lines)
    modules: "OrderedDict[str, list]" = OrderedDict()
    counter = {}
    total = 0
    for fn, verb, runs in result:
        for run in runs:
            if not run["stmts"]:
                continue
            grp = run["group"]
            counter[(grp, verb)] = counter.get((grp, verb), 0) + 1
            name = "%s_%d" % (verb, counter[(grp, verb)])
            first, last = run["stmts"][0], run["stmts"][-1]
            start = (first.decorator_list[0].lineno if getattr(first, "decorator_list", None) else first.lineno)
            # keep comments directly above the first branch with it
            while start - 2 >= 0 and lines[start - 2].strip().startswith("#"):
                start -= 1
            code = "\n".join(lines[start - 1:last.end_lineno])
            body = textwrap.dedent(code)
            params = ["self", "route"] + [p for p in sorted(run["params"]) if p != "route"]
            func = "def %s(%s):\n%s\n    return NOT_HANDLED\n" % (name, ", ".join(params), textwrap.indent(body, "    "))
            modules.setdefault(grp, []).append(func)
            indent = " " * (first.col_offset)
            call = ["%s_r = _routes.%s.%s(%s)" % (indent, grp, name, ", ".join(params)),
                    "%sif _r is not _routes.NOT_HANDLED:" % indent,
                    "%s    return _r" % indent]
            edits.append((start, last.end_lineno, call))
            total += len(run["stmts"])
    print("%d route branches qualify, in %d groups: %s" % (total, len(modules), ", ".join("%s(%d)" % (g, len(f)) for g, f in modules.items())))
    if check or not edits:
        return
    ROUTES.mkdir(parents=True, exist_ok=True)
    for grp, funcs in modules.items():
        header = ('"""Routes for /api/%s… — moved verbatim from app/_legacy.py (Handler) by tools/split_routes.py.\n\n'
                  'Functions run in the app._legacy namespace (see routes/__init__.py: bind) so globals such as\n'
                  '`store` resolve exactly as they did inside the handler. They return NOT_HANDLED when no branch\n'
                  'matched the route."""\n'
                  'from . import NOT_HANDLED  # noqa: F401\n\n\n' % grp)
        (ROUTES / ("%s.py" % grp)).write_text(header + "\n\n".join(funcs), encoding="utf-8")
    init = ROUTES / "__init__.py"
    init.write_text('''"""Route groups moved out of app/_legacy.py (V55).

Each module holds route branches that used to be inline in Handler._do_GET_inner / _do_POST_inner.
bind(namespace) re-creates every function with the given globals (the _legacy module dict), which
keeps global lookups (store, APP_PATHS, current_user_id, …) live and identical to before the move.
As a group's dependencies move into proper services, its functions can import them directly and
drop out of bind().
"""
import importlib
import types

NOT_HANDLED = object()
GROUPS = %r


def bind(namespace):
    namespace.setdefault("NOT_HANDLED", NOT_HANDLED)        # the moved functions return it
    for name in GROUPS:
        mod = importlib.import_module(__name__ + "." + name)
        for attr, fn in list(vars(mod).items()):
            if isinstance(fn, types.FunctionType) and fn.__module__ == mod.__name__:
                setattr(mod, attr, types.FunctionType(fn.__code__, namespace, fn.__name__, fn.__defaults__, fn.__closure__))
        globals()[name] = mod
''' % list(modules.keys()), encoding="utf-8")
    new_lines = lines[:]
    for start, end, call in sorted(edits, key=lambda e: -e[0]):
        new_lines[start - 1:end] = call
    text = "\n".join(new_lines)
    marker = "\n# Route groups moved to app/server/routes (V55)\n"
    if marker not in text:
        text += marker + "from .server import routes as _routes  # noqa: E402\n_routes.bind(globals())\n"
    LEGACY.write_text(text, encoding="utf-8")
    print("rewrote %s and %d route modules" % (LEGACY.relative_to(ROOT), len(modules)))


if __name__ == "__main__":
    main()
