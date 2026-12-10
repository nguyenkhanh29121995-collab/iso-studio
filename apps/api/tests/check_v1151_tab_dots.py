"""V115.1: the "has content" dot on the request tabs (Body, Authorization, Schema, Scripts) is a plain dot in every theme —
the isometric theme squeezed it into a tiny yellow box meant for counts like "10"."""
import json, sys, time, subprocess, shutil, tempfile, pathlib, socket
from playwright.sync_api import sync_playwright
src = pathlib.Path(__file__).resolve().parents[1]; tmp = pathlib.Path(tempfile.mkdtemp())
for d in ("app", "plugins", "frontend-dist"): shutil.copytree(src / d, tmp / d, ignore=shutil.ignore_patterns("__pycache__"))
for f in ("app.py", "postman-clone.html"): shutil.copy2(src / f, tmp / f)
subprocess.run([sys.executable, "app.py", "--sqlite", "--create-user", "b:bench12345:admin"], cwd=tmp, capture_output=True)
s = socket.socket(); s.bind(("127.0.0.1", 0)); P = s.getsockname()[1]; s.close()
pr = subprocess.Popen([sys.executable, "app.py", str(P), "--sqlite"], cwd=tmp, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(3)
B = "http://127.0.0.1:%d" % P
checks = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport={"width": 1366, "height": 820})
    pg.goto(B + "/api/ping")
    pg.evaluate("fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'b',password:'bench12345'})})")
    pg.evaluate("""fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({seq:Date.now()*1000,page:'s',baseRev:0,envs:{},env:null,ui:{},
      collections:[{id:'c1',name:'Demo',items:[{id:'r1',name:'With body',req:{name:'With body',method:'POST',url:'https://api.example.test/items',
      headers:[{k:'A',v:'1',on:true},{k:'B',v:'2',on:true},{k:'C',v:'3',on:true}],body:{mode:'raw',raw:'{"a":1}',lang:'json'},auth:{type:'bearer',token:'x'},tests:'pm.test("ok",()=>{})',preRequest:''}}]}]})})""")
    pg.goto(B + "/"); pg.wait_for_function("!!(window.__AEW&&document.querySelector('#url'))"); pg.wait_for_timeout(1500)
    pg.click('#sideBody [data-open="r1"]'); pg.wait_for_timeout(600)
    themes = pg.evaluate("(()=>{document.querySelector('#themeBtn').click(); const t=[...document.querySelectorAll('[data-theme-pick]')].map(e=>e.getAttribute('data-theme-pick')); document.body.click(); return t})()")
    print("themes:", themes)
    for th in themes:
        pg.click("#themeBtn"); pg.wait_for_timeout(150); pg.click('[data-theme-pick="%s"]' % th); pg.wait_for_timeout(900)
        pg.keyboard.press("Escape")
        info = pg.evaluate("""(()=>{const g=id=>{const e=document.querySelector(id); if(!e) return null; const c=getComputedStyle(e), r=e.getBoundingClientRect(); return {t:e.textContent, w:Math.round(r.width), h:Math.round(r.height), bg:c.backgroundColor, bw:c.borderTopWidth, bc:c.borderTopColor, dot:e.classList.contains('is-dot')}}; return {body:g('#c-body'), auth:g('#c-auth'), headers:g('#c-headers')}})()""")
        clear = lambda col: col in ("transparent", "rgba(0, 0, 0, 0)") or col.endswith(", 0)")
        dots_ok = all(info[k] and info[k]["dot"] and info[k]["t"] == "\u25cf" and clear(info[k]["bg"]) and (info[k]["bw"] == "0px" or clear(info[k]["bc"]))
                      for k in ("body", "auth"))
        checks["%s: the Body / Authorization dot is a plain dot, not a squeezed box" % th] = dots_ok
        checks["%s: the Headers count is readable (%dx%d px)" % (th, info["headers"]["w"], info["headers"]["h"])] = info["headers"]["w"] >= 8 and info["headers"]["h"] >= 12
        checks["%s: counts are not marked as dots" % th] = not info["headers"]["dot"]
    b.close()
pr.terminate()
for k, v in checks.items():
    print(("PASS " if v else "FAIL ") + k)
bad = [k for k, v in checks.items() if not v]
print(("V115.1 tab dots: %d/%d PASS" % (len(checks), len(checks))) if not bad else ("Failed: " + ", ".join(bad)))
sys.exit(1 if bad else 0)
