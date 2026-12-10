"""Server source for tests that check wiring by reading the code: app/_legacy.py PLUS the route
modules split out of it in V55 (app/server/routes/*.py)."""
import pathlib


def server_source(root=None):
    root = pathlib.Path(root) if root else pathlib.Path(__file__).resolve().parents[1]
    parts = [(root / 'app' / '_legacy.py').read_text(encoding='utf-8')]
    parts += [p.read_text(encoding='utf-8') for p in sorted((root / 'app' / 'server' / 'routes').glob('*.py'))]
    return '\n'.join(parts)


def shipped_script(root, name):
    """The source of a helper script the build ships (frontend/public/<name> → frontend-dist/<name>).

    The build minifies these copies (V53), so tests that check HOW a script is written read the
    unminified source; the shipped copy must exist next to it."""
    root = pathlib.Path(root)
    dist = root / 'frontend-dist' / name
    assert dist.is_file(), 'frontend-dist/%s is missing' % name
    src = root / 'frontend' / 'public' / name
    return (src if src.is_file() else dist).read_text(encoding='utf-8')
