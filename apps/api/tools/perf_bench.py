#!/usr/bin/env python3
"""Front-end performance benchmark (V53).

    py tools/perf_bench.py                       # measure ./frontend-dist
    py tools/perf_bench.py --dist other/frontend-dist --dist frontend-dist   # compare builds

For each build it starts the app with a throw-away workspace and reports, as the median of --runs:
  • scripts loaded (count / KB) and total JS+CSS KB at start-up,
  • time until the workspace is ready,
  • JavaScript time while typing 400 characters in the Body editor and switching tabs,
  • JavaScript time while the page churns its DOM for 3 s (what idle observers cost).
Needs Playwright (pip install playwright && playwright install chromium).
"""
import argparse, json, pathlib, shutil, socket, statistics, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""


def serve(dist):
    tmp = pathlib.Path(tempfile.mkdtemp(prefix='aew-bench-'))
    shutil.copytree(ROOT / 'app', tmp / 'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT / 'plugins', tmp / 'plugins')
    for f in ['app.py', 'postman-clone.html']:
        shutil.copy2(ROOT / f, tmp / f)
    shutil.copytree(dist, tmp / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=tmp, capture_output=True, check=True, timeout=60)
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=tmp, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = 'http://127.0.0.1:%d' % port
    for _ in range(150):
        try:
            urllib.request.urlopen(base + '/api/ping', timeout=1); break
        except Exception:
            time.sleep(.1)
    return base, proc, tmp


def script_ms(cdp):
    m = {x['name']: x['value'] for x in cdp.send('Performance.getMetrics')['metrics']}
    return m.get('ScriptDuration', 0) * 1000


def one_run(pw, base):
    br = pw.chromium.launch()
    ctx = br.new_context(viewport={'width': 1440, 'height': 900})
    page = ctx.new_page()
    page.goto(base + '/'); page.evaluate(LOGIN)
    sizes = {}
    page.on('response', lambda r: sizes.__setitem__(r.url, (r.request.resource_type, int(r.headers.get('content-length') or 0) or len(r.body() or b''))) if r.request.resource_type in ('script', 'stylesheet') else None)
    t0 = time.time()
    page.goto(base + '/')
    page.wait_for_function('!!(window.__AEW && window.__AEW.state && document.querySelector("#url"))', timeout=30000)
    ready_ms = (time.time() - t0) * 1000
    page.wait_for_timeout(1500)
    cdp = ctx.new_cdp_session(page); cdp.send('Performance.enable')
    # interaction: type in the body editor + switch tabs
    page.evaluate("""()=>{const t=__AEW.T(); t.req.method='POST'; t.req.body={mode:'raw',lang:'json',raw:'{\\n  "a": 1\\n}',form:[],urlenc:[]}; t.rt='body'; __AEW.renderAll();}""")
    page.wait_for_selector('#bodyEditor .cl')
    s0 = script_ms(cdp)
    page.locator('#bodyEditor .cl').nth(1).click(); page.keyboard.press('End')
    for i in range(20):
        page.keyboard.type(', "k%d": "value %d"' % (i, i), delay=0)
    for _ in range(5):
        for rt in ('params', 'headers', 'body'):
            page.click('#reqTabs [data-rt="%s"]' % rt)
    page.wait_for_timeout(500)
    typing_ms = script_ms(cdp) - s0
    # DOM churn for 3 s (toasts, list re-renders… — what always-on observers pay for)
    s1 = script_ms(cdp)
    page.evaluate("""()=>new Promise(res=>{ const box=document.createElement('div'); document.body.appendChild(box); let n=0;
        const iv=setInterval(()=>{ box.innerHTML='<span class="x'+(n%3)+'">'+n+'</span>'.repeat(20); if(++n>=150){ clearInterval(iv); box.remove(); res(); } },20); })""")
    churn_ms = script_ms(cdp) - s1
    scripts = [v for v in sizes.values() if v[0] == 'script']
    out = {'ready_ms': ready_ms, 'typing_js_ms': typing_ms, 'churn_js_ms': churn_ms,
           'scripts': len(scripts), 'script_kb': sum(v[1] for v in scripts) / 1024,
           'css_kb': sum(v[1] for v in sizes.values() if v[0] == 'stylesheet') / 1024}
    br.close()
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', action='append', help='frontend-dist folder(s) to measure (default ./frontend-dist)')
    ap.add_argument('--runs', type=int, default=3)
    args = ap.parse_args()
    dists = [pathlib.Path(d).resolve() for d in (args.dist or [str(ROOT / 'frontend-dist')])]
    rows = []
    with sync_playwright() as pw:
        for dist in dists:
            base, proc, tmp = serve(dist)
            try:
                runs = [one_run(pw, base) for _ in range(args.runs)]
            finally:
                proc.terminate(); shutil.rmtree(tmp, ignore_errors=True)
            med = {k: statistics.median(r[k] for r in runs) for k in runs[0]}
            rows.append((str(dist), med))
    keys = ['scripts', 'script_kb', 'css_kb', 'ready_ms', 'typing_js_ms', 'churn_js_ms']
    print('%-46s' % 'build' + ''.join('%14s' % k for k in keys))
    for name, med in rows:
        print('%-46s' % name[-46:] + ''.join('%14.0f' % med[k] for k in keys))
    print(json.dumps(rows))


if __name__ == '__main__':
    main()
