"""Start a throw-away app server whose frontend-dist also serves the runtime dev harness
(tools/devharness/build.py), sign in, and hand back (base_url, playwright page)."""
import contextlib, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools/devharness'))

@contextlib.contextmanager
def harness_app(user='smoke', password='temporary123'):
    from build import build
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-harness-') as tmp:
        p = pathlib.Path(tmp)
        shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__'))
        shutil.copytree(ROOT / 'plugins', p / 'plugins')
        for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
        shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
        build(p / 'frontend-dist')
        subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', f'{user}:{password}'], cwd=p, capture_output=True, check=True, timeout=60)
        with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
        proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        base = 'http://127.0.0.1:%d' % port
        try:
            for _ in range(150):
                try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
                except Exception: time.sleep(.1)
            yield base
        finally:
            proc.terminate()
            try: proc.wait(timeout=5)
            except Exception: proc.kill()

def open_harness(page, base, theme='dark', user='smoke', password='temporary123'):
    """Sign in, snapshot the built React shell, then boot the CURRENT runtime on it."""
    page.goto(base + '/')
    page.evaluate("""([u, p]) => fetch('/api/login', {method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({username:u, password:p})}).then(r => r.ok)""", [user, password])
    page.goto(base + '/')
    page.wait_for_selector('#reqPanel', timeout=20000)
    page.wait_for_timeout(1500)
    page.evaluate("""() => {
      const root = document.getElementById('root').cloneNode(true);
      root.querySelectorAll('#reqPanel,#resPanel,#specialPane,#sideBody,#tabstrip,#footBody').forEach(n => { n.innerHTML = ''; });
      sessionStorage.setItem('aew-dev-shell', root.outerHTML);
      sessionStorage.setItem('aew-dev-css', JSON.stringify([...document.querySelectorAll('link[rel=stylesheet]')].map(l => l.href).filter(h => h.includes('/assets/'))));
    }""")
    page.goto(base + '/dev-harness.html')
    page.wait_for_function('window.__RT_READY === true', timeout=20000)
    page.evaluate("t => document.documentElement.setAttribute('data-theme', t)", theme)
    page.wait_for_timeout(800)
    return True
