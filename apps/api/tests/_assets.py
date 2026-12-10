"""V95 shared helpers: cache keys are content hashes added at build time (frontend/build/aewPublicAssets.mjs).

The source frontend/index.html carries plain "/file.js" URLs; frontend-dist/index.html carries
"/file.js?v=<sha256[:10] of frontend/public/file.js>". Compare URLs without the query, and check the
dist key against the file content instead of against a hand-edited tag.
"""
import hashlib
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'frontend' / 'public'


def strip_v(url_or_tag):
    return re.sub(r'\?v=[^"\'#\s>]*', '', url_or_tag)


def content_key(path):
    return hashlib.sha256(pathlib.Path(path).read_bytes()).hexdigest()[:10]


def helper_scripts(index_html):
    """Classic helper script URLs (not the module entry, not /assets/*)."""
    return [u for u in re.findall(r'<script[^>]*src="([^"]+)"', index_html)
            if not u.startswith('/assets/') and not u.startswith('/src/')]
