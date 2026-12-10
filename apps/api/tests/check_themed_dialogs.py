#!/usr/bin/env python3
"""V103 themed dialogs (frontend/public/aew-dialog.js) instead of window.confirm / prompt / alert, on the CURRENT
runtime (dev harness): closing a tab with unsaved changes asks in a themed dialog (no native dialog ever opens);
a dangerous action focuses Cancel, so Enter does not delete; Esc / Cancel keep the tab, the red button closes it;
a prompt (rename flow) returns the typed text or null; dialogs queue; the dialog follows the theme colours.
Source: no window.confirm / prompt / alert left outside the helpers' fallbacks."""
import pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))

NATIVE = re.compile(r'(?<![\w.$])(?:window\.)?(confirm|prompt|alert)\(')
ALLOWED = ('Promise.resolve(window.confirm(', 'Promise.resolve(window.prompt(', 'resolve(window.confirm(opt.title))', 'AEWDialog.alert(', 'type AEWDialogApi', 'window.confirm([o.title', 'window.prompt(o.title')
for path in list((ROOT / 'frontend/public').glob('*.js')) + [ROOT / 'frontend/src/runtime/workspaceRuntime.js'] + list((ROOT / 'frontend/src').rglob('*.tsx')):
    if '__tests__' in str(path) or path.name == 'aew-dialog.js':
        continue
    for i, line in enumerate(path.read_text(encoding='utf-8').split('\n'), 1):
        if line.lstrip().startswith(('//', '*', '/*')):
            continue
        for m in NATIVE.finditer(line):
            ctx = line[max(0, m.start() - 30):m.end() + 5]
            if not any(a in line for a in ALLOWED) and 'function ' + m.group(1) not in line and '.' + m.group(1) not in ctx[:30]:
                raise AssertionError('%s:%d native %s(): %s' % (path.name, i, m.group(1), line.strip()[:140]))

try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP themed dialogs (browser part):', e); raise SystemExit(0)

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1440, 'height': 860})
        native = []; page.on('dialog', lambda d: (native.append(d.message), d.dismiss()))
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.AEWDialog", timeout=20000)
        js = lambda c, a=None: page.evaluate(c, a)
        js("()=>{const t=__AEW.T(); t.dirty=true; __AEW.renderAll();}")
        n0 = js("__AEW.state.tabs.length")
        page.keyboard.press('Control+w') if False else js("()=>{ document.querySelector('#tabstrip .rtab.active [data-close]').click(); }")
        page.wait_for_selector('.aew-dlg', timeout=3000)
        btns = js("[...document.querySelectorAll('.aew-dlg-f button')].map(b=>b.textContent.trim())")
        assert btns == ['Cancel', "Don't save", 'Save'], btns                      # × asks, as in Postman
        page.click('.aew-dlg-f .cancel'); page.wait_for_timeout(150)
        assert js("__AEW.state.tabs.length") == n0 and not js("!!document.querySelector('.aew-dlg')")
        js("()=>{ document.querySelector('#tabstrip .rtab.active [data-close]').click(); }"); page.wait_for_selector('.aew-dlg')
        page.keyboard.press('Escape'); page.wait_for_timeout(150)
        assert js("__AEW.state.tabs.length") == n0
        js("()=>{ document.querySelector('#tabstrip .rtab.active [data-close]').click(); }"); page.wait_for_selector('.aew-dlg')
        # follows the theme: "Don't save" uses the theme's danger colour
        col = js("getComputedStyle(document.querySelector('.aew-dlg .dng')).color")
        err = js("(()=>{const d=document.createElement('div'); d.style.color='var(--err)'; document.body.appendChild(d); const c=getComputedStyle(d).color; d.remove(); return c;})()")
        assert col == err, (col, err)
        page.click('.aew-dlg .dng'); page.wait_for_timeout(200)
        assert js("__AEW.state.tabs.length") == max(1, n0 - 1) or js("__AEW.state.tabs.length") == n0 - 1, js("__AEW.state.tabs.length")
        # a dangerous confirm focuses Cancel, so Enter keeps things as they are
        r = js("""async()=>{ const p=AEWDialog.confirm({message:'Delete?',danger:true}); await new Promise(r=>setTimeout(r,30));
            const f=document.activeElement.classList.contains('cancel'); document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
            await new Promise(r=>setTimeout(r,30)); if(document.querySelector('.aew-dlg')) document.activeElement.click(); return [f, await p]; }""")
        assert r == [True, False], r
        # a clean tab closes without asking
        n1 = js("__AEW.state.tabs.length"); js("()=>{ __AEW.T().dirty=false; document.querySelector('#tabstrip .rtab.active [data-close]').click(); }"); page.wait_for_timeout(200)
        assert not js("!!document.querySelector('.aew-dlg')") and js("__AEW.state.tabs.length") in (n1 - 1, 1)
        # prompt + queue
        res = js("""async()=>{ const a=AEWDialog.prompt({title:'Rename flow',value:'Old'}); const b=AEWDialog.confirm({message:'second'});
            await new Promise(r=>setTimeout(r,50));
            const one=document.querySelectorAll('.aew-dlg').length;
            const inp=document.querySelector('.aew-dlg-in'); inp.value='New name'; document.querySelector('.aew-dlg .ok').click();
            const ra=await a; await new Promise(r=>setTimeout(r,50));
            const msg=document.querySelector('.aew-dlg-b').textContent; document.querySelector('.aew-dlg .cancel').click();
            return {one, ra, msg, rb: await b}; }""")
        assert res == {'one': 1, 'ra': 'New name', 'msg': 'second', 'rb': False}, res
        # a non-dangerous confirm: Enter = OK
        r = js("""async()=>{ const p=AEWDialog.confirm({message:'ok?'}); await new Promise(r=>setTimeout(r,30));
            document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); return await p; }""")
        assert r is True, r
        assert not native, native
        assert not errors, errors
        br.close()
print('themed dialogs: ok')
