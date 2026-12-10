#!/usr/bin/env python3
"""Re-tag the versioned build assets in frontend-dist so browsers load patched bundles.

The server sends /assets/* with `Cache-Control: public, max-age=31536000, immutable`, which is right only
if a file's *name* changes whenever its content changes. When a bundle is patched in place (no rebuild),
browsers keep running the old copy for up to a year. This tool renames every `*-<tag>.js` asset (e.g.
`index-v44.js`, `EngineeringCenter-DuoF9tz4-v44.js`) to the new tag and rewrites every reference inside
frontend-dist (index.html, the entry bundle's dynamic imports / preload lists, chunk-to-chunk imports).

A real `npm run build` produces content-hashed names and makes this unnecessary.

    python3 tools/version_dist_assets.py v69          # rename *-v44.js -> *-v69.js (auto-detects old tag)
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
ASSETS = DIST / 'assets'


def main(new_tag: str) -> int:
    if not re.fullmatch(r'v\d+[a-z]?', new_tag):
        print('tag must look like v69'); return 2
    html = (DIST / 'index.html').read_text(encoding='utf-8')
    m = re.search(r'/assets/index-(v\d+[a-z]?)\.js', html)
    if not m:
        print('entry bundle with a version tag not found in index.html'); return 1
    old = m.group(1)
    if old == new_tag:
        print('already', new_tag); return 0
    files = sorted(p for p in ASSETS.glob(f'*-{old}.js'))
    renames = {p.name: p.name[: -len(f'-{old}.js')] + f'-{new_tag}.js' for p in files}
    text_files = [p for p in DIST.rglob('*') if p.is_file() and p.suffix in {'.html', '.js', '.css', '.json', '.map'}]
    changed = 0
    for tf in text_files:
        s = tf.read_text(encoding='utf-8', errors='surrogateescape')
        t = s
        for a, b in renames.items():
            t = t.replace(a, b)
        if t != s:
            tf.write_text(t, encoding='utf-8', errors='surrogateescape'); changed += 1
    for a, b in renames.items():
        (ASSETS / a).rename(ASSETS / b)
    print(f'{old} -> {new_tag}: renamed {len(renames)} assets, rewrote references in {changed} files')
    for a, b in renames.items():
        print('  ', a, '->', b)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else 'v69'))
