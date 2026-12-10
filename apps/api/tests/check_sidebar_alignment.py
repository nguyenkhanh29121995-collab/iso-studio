#!/usr/bin/env python3
"""V94 the collection tree lines up like Postman on all 20 themes: request names start at one x per depth,
every method label has the same width (DELETE / OPTIONS are abbreviated DEL / OPT, full name as tooltip),
a folder's children are indented one step (Orbit and Chibi used to flatten every depth), and a folder's
name starts where its sibling requests' names start."""
import pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""
THEMES = 'dark light nord dracula solarized solarized-light paper monokai onedark gruvbox catppuccin high-contrast ghlight webhero holiday vigilante orbit chibi apple apple-dark isometric'.split()
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__')); shutil.copytree(ROOT / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, p / f)
    shutil.copytree(ROOT / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=60)
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    errors, problems = [], []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWAppFixes)", timeout=20000); page.wait_for_timeout(1000)
            js = lambda c, a=None: page.evaluate(c, a)
            js("""()=>{ const A=__AEW; const mk=(m,n)=>({id:'r'+Math.random().toString(36).slice(2),name:n,req:{method:m,url:'http://x/'+n,params:[],headers:[],body:{mode:'none',raw:''},auth:{type:'inherit'}}});
               A.state.collections.unshift({id:'cAlign',name:'Align test',open:true,items:[mk('GET','Get case'),mk('POST','Route AP Online'),mk('PUT','Update variables'),mk('DELETE','Evict cache'),mk('PATCH','Patch it'),mk('OPTIONS','Opts'),
                 {id:'fA',name:'Ci',folder:true,open:true,items:[mk('GET','GET /ci/health'),mk('DELETE','DELETE /ci/cache'),mk('POST','POST /ci/pcb')]}]}); A.renderAll(); }""")
            page.wait_for_timeout(400)
            labels = js("[...document.querySelectorAll('.node[data-col=\"cAlign\"] .meth')].map(m=>[m.textContent.trim(), m.title])")
            assert ['DEL', 'DELETE'] in labels and ['OPT', 'OPTIONS'] in labels, labels
            for th in THEMES:
                js("t=>{document.documentElement.dataset.theme=t;}", th); page.wait_for_timeout(500)
                r = js("""()=>{ const rows=[...document.querySelectorAll('.node[data-col="cAlign"][data-open]')].map(n=>{ const r=n.getBoundingClientRect(), m=n.querySelector('.meth').getBoundingClientRect(), nm=n.querySelector('.name').getBoundingClientRect();
                      return {d:+getComputedStyle(n).getPropertyValue('--d')||0, mx:m.left-r.left, mw:m.width, nx:nm.left-r.left}; });
                   const f=document.querySelector('.node[data-folder="fA"]'), fr=f.getBoundingClientRect(); return {rows, folderName:f.querySelector('.name').getBoundingClientRect().left-fr.left}; }""")
                d0 = [x for x in r['rows'] if x['d'] == 0]; d1 = [x for x in r['rows'] if x['d'] == 1]
                for name, rows in (('depth 0', d0), ('depth 1', d1)):
                    if max(x['nx'] for x in rows) - min(x['nx'] for x in rows) > 1: problems.append('%s %s: names start at %s' % (th, name, sorted({round(x['nx']) for x in rows})))
                    if max(x['mw'] for x in rows) - min(x['mw'] for x in rows) > 1: problems.append('%s %s: method widths %s' % (th, name, sorted({round(x['mw']) for x in rows})))
                step = d1[0]['nx'] - d0[0]['nx']
                if abs(step - 16) > 2: problems.append('%s: folder children indented %.0f px (want 16)' % (th, step))
                if abs(r['folderName'] - d0[0]['nx']) > 4: problems.append('%s: folder name at %.0f, request names at %.0f' % (th, r['folderName'], d0[0]['nx']))
            assert not problems, problems
            assert not errors, errors
            print('sidebar alignment: ok (%d themes)' % len(THEMES))
            br.close()
    finally:
        proc.terminate()
