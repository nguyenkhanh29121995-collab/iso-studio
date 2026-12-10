#!/usr/bin/env python3
"""Build frontend-dist from SOURCE without npm (V84) — for checking the source build where Vite cannot
be installed (no network). esbuild bundles frontend/src/main.tsx with React from any local npm install;
packages that are not available are replaced by small stand-ins (tools/devbuild/shims: icons, motion,
Monaco → textarea, charts). Public helper scripts are copied (and minified, like the real build), and
index.html gets the same content-hash keys. NOT for releases — tools/build_frontend.py (Vite) is.

    python3 tools/devbuild/build_local.py [--out frontend-dist] [--no-minify]
"""
import argparse, hashlib, json, os, pathlib, re, shutil, subprocess, sys
ROOT = pathlib.Path(__file__).resolve().parents[2]
FE = ROOT / 'frontend'
SH = pathlib.Path(__file__).resolve().parent / 'shims'

def find(cands):
    for c in cands:
        if c and pathlib.Path(c).exists(): return str(c)
    return None

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default=str(ROOT / 'frontend-dist')); ap.add_argument('--no-minify', action='store_true')
    a = ap.parse_args(); out = pathlib.Path(a.out)
    globals_ = [pathlib.Path.home() / '.npm-global/lib/node_modules', *pathlib.Path('/home').glob('*/.npm-global/lib/node_modules'), pathlib.Path('/usr/lib/node_modules'), pathlib.Path('/usr/local/lib/node_modules')]
    esb = find([shutil.which('esbuild'), FE / 'node_modules/.bin/esbuild', '/opt/npm-tools/node_modules/esbuild/bin/esbuild', *[g / 'tsx/node_modules/esbuild/bin/esbuild' for g in globals_]])
    react = find([FE / 'node_modules/react', *[g / 'react' for g in globals_]]); rdom = find([FE / 'node_modules/react-dom', *[g / 'react-dom' for g in globals_]])
    jq = find([FE / 'node_modules/jquery/dist/jquery.js', '/usr/share/javascript/jquery/jquery.js', '/usr/share/javascript/jquery/jquery.min.js'])
    if not (esb and react and rdom and jq): raise SystemExit('need esbuild, react, react-dom, jquery (esb=%s react=%s dom=%s jq=%s)' % (esb, react, rdom, jq))
    if out.exists(): shutil.rmtree(out)
    shutil.copytree(FE / 'public', out)
    (out / 'assets').mkdir(exist_ok=True)
    aliases = {'react': react, 'react-dom': rdom, 'jquery': jq, 'lucide-react': SH / 'lucide-react.js', 'motion/react': SH / 'motion.js',
               '@monaco-editor/react': SH / 'monaco-react.js', 'echarts-for-react': SH / 'echarts.js', 'clsx': SH / 'misc.js',
               'class-variance-authority': SH / 'misc.js', '@radix-ui/react-slot': SH / 'misc.js', '@tanstack/react-table': SH / 'misc.js'}
    cmd = [esb, str(FE / 'src/main.tsx'), '--bundle', '--splitting', '--format=esm', '--outdir=' + str(out / 'assets'),
           '--jsx=automatic', '--loader:.css=empty', '--loader:.svg=file', '--loader:.png=file', '--loader:.webp=file',
           '--define:process.env.NODE_ENV="production"', '--entry-names=index-[hash]', '--chunk-names=[name]-[hash]', '--log-level=error']
    cmd += ['--alias:%s=%s' % (k, v) for k, v in aliases.items()]
    if not a.no_minify: cmd.append('--minify')
    subprocess.run(cmd, check=True, cwd=FE)
    entry = next(p.name for p in (out / 'assets').glob('index-*.js'))
    css = (FE / 'src/styles/workspace.css').read_text(encoding='utf-8')
    css = '\n'.join(l for l in css.splitlines() if not re.match(r'\s*@(import|tailwind|plugin|source|config|custom-variant|theme)\b', l))
    (out / 'assets' / 'index-local.css').write_text(css, encoding='utf-8')
    html = (FE / 'index.html').read_text(encoding='utf-8')
    html = re.sub(r'<script type="module"[^>]*src="/src/main\.tsx"[^>]*></script>', '<script type="module" crossorigin src="/assets/%s"></script>' % entry, html)
    html = html.replace('</head>', '<link rel="stylesheet" href="/assets/index-local.css"></head>', 1)
    hashes = {}
    def key(m):
        name = m.group(1); f = FE / 'public' / name
        if not f.is_file(): return m.group(0)
        h = hashlib.sha256(f.read_bytes()).hexdigest()[:10]; hashes[name] = h
        return 'src="/%s?v=%s"' % (name, h)
    html = re.sub(r'src="/([A-Za-z0-9_.-]+\.js)(?:\?v=[^"]*)?"', key, html)
    (out / 'index.html').write_text(html, encoding='utf-8')
    if not a.no_minify:
        for name in hashes:
            f = out / name
            r = subprocess.run([esb, str(f), '--minify', '--charset=utf8', '--log-level=error'], capture_output=True, text=True)
            if r.returncode == 0 and r.stdout and len(r.stdout) < f.stat().st_size: f.write_text(r.stdout, encoding='utf-8')
    (out / 'aew-build.json').write_text(json.dumps({'builtAt': 'local-esbuild', 'publicFiles': hashes, 'local': True}, indent=1), encoding='utf-8')
    print('built %s (entry %s, %d helper scripts)' % (out, entry, len(hashes)))

if __name__ == '__main__':
    main()
