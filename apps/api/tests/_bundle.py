"""Locate the frontend's current entry bundle from frontend-dist/index.html (Vite names it
assets/index-<hash>.js; never hard-code a file name — the old index-v70.js was a stale copy)."""
import pathlib, re

def entry_bundle(root):
    root = pathlib.Path(root)
    html = (root / 'frontend-dist' / 'index.html').read_text(encoding='utf-8')
    m = re.search(r'<script[^>]+type="module"[^>]+src="/(assets/[^"?]+\.js)', html) or re.search(r'src="/(assets/index[^"?]*\.js)', html)
    if not m:
        raise SystemExit('no module entry script in frontend-dist/index.html')
    return root / 'frontend-dist' / m.group(1)


def all_bundles_text(root):
    """Every JavaScript file of the built frontend, joined — the Vite build splits the runtime into its own
    chunk (assets/workspaceRuntime-*.js), so a check for a piece of code must not look in the entry only."""
    root = pathlib.Path(root)
    return '\n'.join(p.read_text(encoding='utf-8', errors='replace') for p in sorted((root / 'frontend-dist' / 'assets').glob('*.js')))


def built_from_vite(root):
    """True for a real build (tools/build_frontend.py), False for a hand-patched or local esbuild dist."""
    import json
    m = pathlib.Path(root) / 'frontend-dist' / 'aew-build.json'
    try: return m.exists() and not json.loads(m.read_text(encoding='utf-8')).get('local')
    except ValueError: return False
