"""Route groups moved out of app/_legacy.py (V55).

Each module holds route branches that used to be inline in Handler._do_GET_inner / _do_POST_inner.
bind(namespace) re-creates every function with the given globals (the _legacy module dict), which
keeps global lookups (store, APP_PATHS, current_user_id, …) live and identical to before the move.
As a group's dependencies move into proper services, its functions can import them directly and
drop out of bind().
"""
import importlib
import types

NOT_HANDLED = object()
GROUPS = ['featureflags', 'system', 'licensing', 'send', 'accounts', 'ai', 'workspace', 'search', 'monitoring', 'flows', 'knowledge', 'history', 'misc', 'runs']


def bind(namespace):
    namespace.setdefault("NOT_HANDLED", NOT_HANDLED)        # the moved functions return it
    for name in GROUPS:
        mod = importlib.import_module(__name__ + "." + name)
        for attr, fn in list(vars(mod).items()):
            if isinstance(fn, types.FunctionType) and fn.__module__ == mod.__name__:
                setattr(mod, attr, types.FunctionType(fn.__code__, namespace, fn.__name__, fn.__defaults__, fn.__closure__))
        globals()[name] = mod
