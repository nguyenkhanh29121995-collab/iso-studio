"""Plain helper functions moved out of app/_legacy.py (V113).

Like app.server.routes, each module's functions are re-created with the _legacy module dict as their globals
(so `store`, `now_iso`, `FEATURE_FLAGS`, … resolve exactly as before) and are also placed into that namespace,
because the Handler and the route modules call them by bare name.
"""
import importlib
import types

MODULES = ["accounts", "flows"]


def bind(namespace):
    for name in MODULES:
        mod = importlib.import_module(__name__ + "." + name)
        for attr, fn in list(vars(mod).items()):
            if isinstance(fn, types.FunctionType) and fn.__module__ == mod.__name__:
                bound = types.FunctionType(fn.__code__, namespace, fn.__name__, fn.__defaults__, fn.__closure__)
                bound.__doc__, bound.__module__ = fn.__doc__, "app._legacy"
                setattr(mod, attr, bound)
                namespace[attr] = bound
