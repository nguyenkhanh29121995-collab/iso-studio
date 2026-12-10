"""V52: Orbit 3D theme — registered, applied, responsive, persisted, removable."""
import os, pathlib, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / 'frontend-dist'
entry = re.search(r'/assets/(index-[^"]+\.js)', (DIST/'index.html').read_text()).group(1)
MONACO_STUB = ('import{j as J}from"./' + entry + '";function E(p){return J.jsx("div",{className:"stub-monaco monaco-editor","data-theme":p.theme})}'
               'export default E;export{E as Editor,E as DiffEditor};export const loader={config(){}};export function useMonaco(){return null}')
CHROME = next((c for c in [os.environ.get('AEW_CHROMIUM'), '/usr/bin/chromium'] if c and pathlib.Path(c).exists()), None)
checks = {}
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='v52-orbit-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(ROOT/'app', p/'app', ignore=shutil.ignore_patterns('__pycache__'))
    shutil.copytree(ROOT/'plugins', p/'plugins'); shutil.copytree(DIST, p/'frontend-dist')
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT/f, p/f)
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=p, capture_output=True, check=True, timeout=30)
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f'http://127.0.0.1:{port}'
    try:
        for _ in range(100):
            try: urllib.request.urlopen(base+'/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        checks['galaxy + star assets served as webp'] = all(urllib.request.urlopen(base+u).headers.get('Content-Type') == 'image/webp' for u in ['/theme-orbit-galaxy.webp', '/theme-orbit-stars.webp'])
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox']) if CHROME else pw.chromium.launch(args=['--no-sandbox'])
            pg = browser.new_context(viewport={'width': 1672, 'height': 941}).new_page(); errors = []
            pg.on('pageerror', lambda e: errors.append(str(e)))
            pg.goto(base+'/api/ping')
            pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})")
            pg.wait_for_timeout(300); pg.goto(base+'/'); pg.wait_for_selector('#url'); pg.wait_for_timeout(1200)
            J = pg.evaluate
            # V76: the sky moves by a time-driven integrator (transform per frame) instead of CSS keyframes
            MOVING = """new Promise(r=>{const g=document.querySelector('#orbitSky .os-galaxy');if(!g)return r(false);const a=g.style.transform;setTimeout(()=>r(g.style.transform!==a&&!!g.style.transform),400)})"""
            pg.click('#themeBtn'); pg.wait_for_timeout(200)
            checks['Orbit 3D listed in the theme menu'] = bool(J("document.querySelector('[data-theme-pick=\"orbit\"]')"))
            pg.click('[data-theme-pick="orbit"]'); pg.wait_for_timeout(600)
            checks['theme applied'] = J("document.documentElement.dataset.theme") == 'orbit'
            J("AEWOrbitFX('full')")   # deterministic: headless software rendering would auto-select lite
            checks['panels materialize when the theme starts'] = J("document.documentElement.classList.contains('o-boot')") and J("getComputedStyle(document.querySelector('.topbar')).animationName") == 'oMaterialize'
            pg.wait_for_timeout(1400)
            # the holographic rim and the energy circuit are drawn; since the performance pass they hold still
            # (continuously repainting the large translucent panels was what made the theme heavy)
            checks['holographic rims drawn, panels not repainted continuously'] = (
                J("['.topbar','.left-rail','.footbar'].every(s=>!!document.querySelector(s+'>.o-spot-rim'))")
                and J("['.topbar','.request-workspace','.left-rail'].every(s=>getComputedStyle(document.querySelector(s)).animationName==='none')"))
            checks['constellation network canvas in the sky'] = J("(()=>{const c=document.querySelector('#orbitSky .os-net');return !!c&&c.width>0&&getComputedStyle(c).display!=='none'})()")
            checks['galaxy sky layer rendered and animated'] = 'theme-orbit-galaxy.webp' in J("getComputedStyle(document.querySelector('#orbitSky .os-galaxy')).backgroundImage") and J(MOVING)
            checks['panels are rounded glass cards'] = J("['.topbar','.left-rail','.pane-res','.footbar'].every(s=>parseFloat(getComputedStyle(document.querySelector(s)).borderTopLeftRadius)>=16)")
            checks['logo is the ringed-planet badge'] = 'svg' in J("getComputedStyle(document.querySelector('.brand-mark')).backgroundImage") and J("getComputedStyle(document.querySelector('.brand-mark>svg')).display") == 'none' and J("getComputedStyle(document.querySelector('.logo'),'::before').content") in ('none', 'normal')
            checks['rail items carry labels'] = J("[...document.querySelectorAll('.left-rail>button')].every(b=>!!b.dataset.orbitLabel)")
            checks['breadcrumb above the URL bar'] = J("(()=>{const c=document.querySelector('.request-workspace>.orbit-crumbs');return !!c&&c.nextElementSibling.classList.contains('urlbar')})()")
            checks['send button uses the orange gradient'] = 'gradient' in J("getComputedStyle(document.querySelector('#send')).backgroundImage")
            checks['url overlay aligned (same font)'] = J("(()=>{const a=getComputedStyle(document.querySelector('#url')),b=getComputedStyle(document.querySelector('.url-hl'));return a.fontSize===b.fontSize&&a.fontFamily===b.fontFamily&&a.fontWeight===b.fontWeight&&a.paddingLeft===b.paddingLeft&&a.letterSpacing===b.letterSpacing})()")
            checks['method box fully visible before the URL'] = J("(()=>{const m=document.querySelector('#methodButton').getBoundingClientRect(),u=document.querySelector('.url-edit').getBoundingClientRect();return m.right<=u.left+0.5})()")
            # fields share one border style (outside tables / URL bar / editors)
            styles = set()
            for rt in ['params', 'auth', 'headers', 'body', 'settings', 'schema']:
                pg.click(f'#reqTabs [data-rt="{rt}"]'); pg.wait_for_timeout(200)
                styles.update(J("""[...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=range]),select:not(.cselect-native):not(.method-native),textarea,.cselect-btn,#envButton')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&!e.closest('td,.urlwrap,.editor,.side-search,.command-hint,.resolved')}).map(e=>{const c=getComputedStyle(e);return c.borderTopWidth+' '+c.borderTopColor+' '+c.borderTopLeftRadius})"""))
            checks['all inputs / dropdowns share one border style'] = len(styles) == 1
            pg.click('#reqTabs [data-rt="params"]'); pg.wait_for_timeout(200)
            checks['active tab joins the card (no gap, open bottom)'] = J("""(()=>{const t=document.querySelector('.rtab.active').getBoundingClientRect(),c=document.querySelector('.request-workspace>.orbit-crumbs').getBoundingClientRect();
              return Math.abs(t.bottom-c.top)<=1.5 && getComputedStyle(document.querySelector('.rtab.active')).borderBottomLeftRadius==='0px'})()""")
            checks['mirror gloss on panels'] = 'linear-gradient' in J("getComputedStyle(document.querySelector('.pane-res')).backgroundImage.split('linear-gradient').length>3?'linear-gradient':''")
            # V52.3 advanced layer
            frames = "new Promise(r=>{let n=0;const f=()=>{if(++n>30)r();else requestAnimationFrame(f)};requestAnimationFrame(f)})"
            pg.click('#reqTabs [data-rt="body"]'); pg.wait_for_timeout(450); J(frames)
            checks['ink bar slides under the active sub-tab'] = J("(()=>{const i=document.querySelector('#reqTabs>.o-ink'),a=document.querySelector('#reqTabs>.subtab.active');return !!i&&Math.abs(i.getBoundingClientRect().left-(a.getBoundingClientRect().left+6))<=2})()")
            pg.mouse.move(700, 300); pg.wait_for_timeout(120); J(frames)
            # spotlight = a glow layer moved by transform (compositor only), clipped to its panel
            pg.mouse.move(420, 30); pg.wait_for_timeout(150); J(frames)
            a = J("document.querySelector('.topbar>.o-spot>.o-spot-glow').style.transform")
            pg.mouse.move(820, 34); pg.wait_for_timeout(150); J(frames)
            b = J("document.querySelector('.topbar>.o-spot>.o-spot-glow').style.transform")
            checks['cursor spotlight follows the pointer'] = bool(a) and bool(b) and a != b and 'translate' in b
            J("(()=>{const t=window.__AEW.T();t.req.url=location.origin+'/api/ping';window.__AEW.renderAll()})()")
            pg.click('#send'); pg.wait_for_function("window.__AEW.T().res && !window.__AEW.T().loading", timeout=15000); pg.wait_for_timeout(200); J(frames)
            checks['status pill pulses on a new response'] = J("!!document.querySelector('#resStat .pill.o-pulse')")
            pg.click('#url'); pg.wait_for_timeout(350); J(frames)
            checks['focused URL field gets the rotating rim'] = J("getComputedStyle(document.querySelector('.urlwrap')).animationName") == 'oAngle' and J("getComputedStyle(document.querySelector('#url')).outlineStyle") == 'none'
            # only mutations this theme could cause: its own nodes, or the style/class it writes on panels
            n = J("""new Promise(r=>{let c=0;const mine=t=>t.nodeType===1&&(t.matches('.o-ink,.orbit-crumbs,.orbit-tagline,#orbitSky,#orbitSky *')||t.closest('.orbit-crumbs'));
              const sky=t=>t.nodeType===1&&t.closest&&t.closest('#orbitSky')&&!t.matches('#orbitSky');   // V76 sky integrator: time-driven by design
              const o=new MutationObserver(m=>m.forEach(x=>{const t=x.target;if(x.type==='attributes'&&x.attributeName==='style'&&sky(t))return;if(mine(t)||(x.type==='attributes'&&x.attributeName==='style'&&t.matches&&t.matches('.request-workspace,.topbar,.left-rail,.side-body,.right-rail,.footbar,.pane-res'))||(x.type==='childList'&&[...x.addedNodes,...x.removedNodes].some(mine)))c++}));
              o.observe(document.body,{subtree:true,attributes:true,childList:true});setTimeout(()=>{o.disconnect();r(c)},1200)})""")
            checks['no self-triggered DOM churn when idle'] = n == 0
            pg.mouse.move(5, 5)
            over = []
            for w, h in [(1920, 1080), (1366, 768), (1180, 760), (900, 700)]:
                pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(350)
                n = J("(()=>{const W=innerWidth;return [...document.querySelectorAll('.topbar *, .urlbar *, .tabstrip-row > *, .res-head > *')].filter(e=>!e.closest('.o-spot,.o-spot-rim')).filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>W+1}).length})()")   # spotlight glows are clipped to their panel
                if n: over.append((w, n))
            checks['no horizontal overflow 1920 → 900'] = not over
            pg.set_viewport_size({'width': 1500, 'height': 900}); pg.wait_for_timeout(200)
            pg.click('#envEdit'); pg.wait_for_timeout(500)
            pg.keyboard.press('Control+k'); pg.wait_for_timeout(400)
            checks['command palette styled'] = J("(()=>{const c=document.querySelector('.cmdk');return !!c&&parseFloat(getComputedStyle(c).borderTopLeftRadius)>=16})()")
            pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
            pg.reload(); pg.wait_for_selector('#url'); pg.wait_for_timeout(1200)
            checks['theme survives reload'] = J("document.documentElement.dataset.theme") == 'orbit'
            J("AEWOrbitFX('lite')"); pg.wait_for_timeout(100)
            checks['lite mode keeps visuals but stops continuous motion'] = J("document.documentElement.classList.contains('o-lite')") and J("getComputedStyle(document.querySelector('#orbitSky .os-galaxy')).animationName") == 'none' and J("getComputedStyle(document.querySelector('#orbitSky .os-net')).display") == 'none' and 'gradient' in J("getComputedStyle(document.querySelector('.topbar')).backgroundImage")
            J("AEWOrbitFX('auto')")
            pg.click('#themeBtn'); pg.wait_for_timeout(200); pg.click('[data-theme-pick="dark"]')
            try: pg.wait_for_function("!document.querySelector('.orbit-crumbs')", timeout=5000)
            except Exception: pass
            checks['switching away removes orbit decorations'] = not J("document.querySelector('.orbit-crumbs')") and J("getComputedStyle(document.querySelector('.orbit-tagline')||document.body).display") in ('none', 'flex')
            checks['no uncaught page errors'] = not errors
            if errors: print(errors[:3])
            browser.close()
    finally:
        proc.terminate()
for k, v in checks.items(): print(('PASS' if v else 'FAIL'), k)
failed = [k for k, v in checks.items() if not v]
if failed: raise SystemExit('Failed: ' + ', '.join(failed))
print(f'V52 Orbit theme: {len(checks)}/{len(checks)} PASS')
