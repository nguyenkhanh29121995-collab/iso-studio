#!/usr/bin/env python3
"""V101 a frontend-dist older than the sources is reported — also when only frontend/src changed (the runtime,
where most fixes land), not only frontend/public — on the console at startup and as a banner the server injects
into index.html (so even an old build shows it). The Python hash equals the build plugin's sourceHash()."""
import json, os, pathlib, re, shutil, subprocess, sys, tempfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import _legacy as L
os.environ['AEW_STALE_BANNER'] = '1'          # the runners switch it off for UI tests

tmp = pathlib.Path(tempfile.mkdtemp())
try:
    (tmp / 'frontend/src/runtime').mkdir(parents=True); (tmp / 'frontend/src/__tests__').mkdir()
    (tmp / 'frontend/public').mkdir(); (tmp / 'frontend-dist').mkdir()
    (tmp / 'frontend/src/runtime/a.js').write_bytes(b'one\r\ntwo\r\n')
    (tmp / 'frontend/src/__tests__/t.test.ts').write_text('x')
    (tmp / 'frontend/index.html').write_text('<html></html>')
    (tmp / 'frontend/public/h.js').write_text('h')
    (tmp / 'frontend-dist/index.html').write_text('<html><body></body></html>')
    import hashlib
    pub = {'h.js': hashlib.sha256(b'h').hexdigest()[:10]}

    def manifest(**kw):
        (tmp / 'frontend-dist/aew-build.json').write_text(json.dumps(dict(publicFiles=pub, **kw)))

    h = L.frontend_source_hash(str(tmp))
    # CRLF / LF give the same hash; tests are ignored
    (tmp / 'frontend/src/runtime/a.js').write_bytes(b'one\ntwo\n'); assert L.frontend_source_hash(str(tmp)) == h
    (tmp / 'frontend/src/__tests__/t.test.ts').write_text('changed'); assert L.frontend_source_hash(str(tmp)) == h

    manifest(sourceHash=h)
    assert L.frontend_dist_problems(str(tmp)) == [], L.frontend_dist_problems(str(tmp))
    (tmp / 'frontend/src/runtime/a.js').write_text('one\ntwo\nthree\n')
    probs = L.frontend_dist_problems(str(tmp))
    assert any('frontend/src' in p for p in probs), probs
    manifest()                                                              # a V95–V100 build: no sourceHash
    assert any('before V101' in p for p in L.frontend_dist_problems(str(tmp)))
    # the banner
    b = L.stale_banner_html(probs)
    assert 'aew-stale-build' in b and 'build_and_report.py' in b and 'frontend/src' in b, b
    os.environ['AEW_STALE_BANNER'] = '0'; assert L.stale_banner_html(probs) == ''; os.environ['AEW_STALE_BANNER'] = '1'
    assert L.stale_banner_html([]) == ''
    assert '&lt;x&gt;' in L.stale_banner_html(['<x>'])                       # escaped

    # same value as the build plugin (vite is not needed for sourceHash)
    node = shutil.which('node')
    if node:
        src = (ROOT / 'frontend/build/aewPublicAssets.mjs').read_text(encoding='utf-8')
        src = re.sub(r"^import \{ transformWithEsbuild \} from 'vite';", 'const transformWithEsbuild=null;', src, flags=re.M)
        mod = tmp / 'plugin.mjs'; mod.write_text(src, encoding='utf-8')
        out = subprocess.run([node, '-e', "import(process.argv[1]).then(m=>console.log(m.sourceHash(process.argv[2])))",
                              mod.as_uri(), str(tmp / 'frontend')], capture_output=True, text=True, timeout=60)
        assert out.stdout.strip() == L.frontend_source_hash(str(tmp)), (out.stdout, out.stderr)
        out = subprocess.run([node, '-e', "import(process.argv[1]).then(m=>console.log(m.sourceHash(process.argv[2])))",
                              mod.as_uri(), str(ROOT / 'frontend')], capture_output=True, text=True, timeout=60)
        assert out.stdout.strip() == L.frontend_source_hash(str(ROOT)), (out.stdout, out.stderr)
    # the server injects the banner into index.html
    misc = (ROOT / 'app/server/routes/misc.py').read_text(encoding='utf-8')
    assert 'stale_banner_html(FRONTEND_STALE)' in misc
    assert 'FRONTEND_STALE[:] = stale' in (ROOT / 'app/_legacy.py').read_text(encoding='utf-8')
finally:
    shutil.rmtree(tmp, ignore_errors=True)
print('stale build warning: ok')
