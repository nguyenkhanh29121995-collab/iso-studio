#!/usr/bin/env python3
"""Build the runtime dev harness into a directory (default: frontend-dist/__dev): the classic page's DOM
+ the CURRENT runtime bundled by esbuild + the CURRENT workspace.css + public helper scripts.
Used by tests/_harness.py so UI tests exercise today's source without a full Vite build."""
import pathlib, re, shutil, subprocess, sys
ROOT = pathlib.Path(__file__).resolve().parents[2]

def find_esbuild():
    # Windows: node_modules/.bin/esbuild is a POSIX shell script ("not a valid Win32 application") — use
    # the .cmd wrapper or the platform binary instead
    win = [ROOT / 'frontend/node_modules/.bin/esbuild.cmd', *sorted((ROOT / 'frontend/node_modules/@esbuild').glob('win32-*/esbuild.exe'))] if sys.platform == 'win32' else []
    for c in [shutil.which('esbuild'), *win, ROOT / 'frontend/node_modules/.bin/esbuild', pathlib.Path('/opt/npm-tools/node_modules/esbuild/bin/esbuild'),
              pathlib.Path.home() / '.npm-global/lib/node_modules/tsx/node_modules/esbuild/bin/esbuild',
              *sorted(pathlib.Path('/home').glob('*/.npm-global/lib/node_modules/tsx/node_modules/esbuild/bin/esbuild'))]:
        if c and pathlib.Path(c).exists():
            return str(c)
    return None

def find_jquery():
    for c in [ROOT / 'frontend/node_modules/jquery/dist/jquery.min.js', pathlib.Path('/usr/share/javascript/jquery/jquery.min.js')]:
        if c.exists():
            return c
    return None

def build(out: pathlib.Path) -> pathlib.Path:
    esb, jq = find_esbuild(), find_jquery()
    if not esb or not jq:
        raise RuntimeError('dev harness needs esbuild and jQuery (frontend/node_modules or system copies)')
    out.mkdir(parents=True, exist_ok=True)
    subprocess.run([esb, str(ROOT / 'tools/devharness/entry.js'), '--bundle', '--format=iife', '--outfile=' + str(out / 'runtime-dev.js'),
                    '--alias:jquery=' + str(ROOT / 'tools/devharness/jquery-shim.js'), '--loader:.ts=ts', '--log-level=error'], check=True)
    shutil.copy2(jq, out / 'jquery-dev.js')
    css = (ROOT / 'frontend/src/styles/workspace.css').read_text(encoding='utf-8')
    css = '\n'.join(l for l in css.splitlines() if not re.match(r'\s*@(import|tailwind|plugin|source|config)\b', l))
    (out / 'ws-dev.css').write_text(css, encoding='utf-8')
    # The page boots from a snapshot of the React shell (taken by tests/_harness.py from the built app,
    # stored in sessionStorage), then loads the CURRENT runtime and helper scripts in order.
    helpers = ['dynamic-vars.js', 'aew-xml.js', 'aew-shared.js', 'aew-dialog.js', 'script-sandbox.js', 'collection-tab.js', 'save-location.js', 'request-pro-next.js', 'ui-polish.js', 'theme-orbit.js', 'theme-chibi.js', 'theme-apple.js']
    boot = """(function(){var shell=sessionStorage.getItem('aew-dev-shell'),css=JSON.parse(sessionStorage.getItem('aew-dev-css')||'[]');
css.forEach(function(h){var l=document.createElement('link');l.rel='stylesheet';l.href=h;document.head.insertBefore(l,document.head.firstChild);});
if(shell){document.body.insertAdjacentHTML('afterbegin',shell);}
var q=['/runtime-dev.js'].concat(%s.map(function(n){return '/'+n;}));
(function next(){var src=q.shift();if(!src)return;var s=document.createElement('script');s.src=src;s.onload=next;s.onerror=next;document.body.appendChild(s);})();})();""" % repr(helpers).replace("'", '"')
    (out / 'dev-boot.js').write_text(boot, encoding='utf-8')
    page = ('<!doctype html><html data-theme="dark"><head><meta charset="utf-8"><title>AEW dev harness</title>'
            '<link rel="stylesheet" href="/ws-dev.css"></head><body>'
            '<script src="/jquery-dev.js"></script><script src="/dev-boot.js"></script></body></html>')
    (out / 'dev-harness.html').write_text(page, encoding='utf-8')
    for n in ('dynamic-vars.js', 'aew-xml.js', 'aew-shared.js', 'aew-dialog.js', 'script-sandbox.js', 'collection-tab.js', 'save-location.js', 'request-pro-next.js', 'ui-polish.js', 'theme-orbit.js', 'theme-chibi.js', 'theme-apple.js'):
        shutil.copy2(ROOT / 'frontend/public' / n, out / n)
    return out

if __name__ == '__main__':
    print(build(pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'frontend-dist'))
