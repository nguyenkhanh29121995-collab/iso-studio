#!/usr/bin/env python3
"""V100 Save request → "Save to" picker (frontend/public/save-location.js) on the CURRENT runtime (dev harness):
the native <select> is replaced by search + tree; the current location is opened and selected; search finds a
nested folder by name and shows its path; Enter / click picks it; the hidden select holds the value so the
runtime's own Save puts the request in that folder; "New collection…" shows the name field and creates one;
Enter in Name saves; the picker fits inside the dialog."""
import os, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP save location:', e); raise SystemExit(0)
SHOTS = os.environ.get('AEW_SHOTS')

SETUP = """()=>{
  const S=__AEW.state;
  const f=(id,name,items)=>({id,name,folder:true,open:false,items:items||[]});
  const r=(id,name)=>({id,name,req:{method:'POST',url:'https://h/'+id,headers:[],params:[],body:{mode:'none'}}});
  S.collections=[
    {id:'c1',name:'A ESB TRAN SHB',open:true,items:[f('f11','Cards',[f('f111','Fraud checks',[r('r1','cut-off')]),r('r2','x')]),r('r3','y')]},
    {id:'c2',name:'Full Lead Xsell',items:[f('f21','Pre screening',[r('r4','job')])]},
    {id:'c3',name:'ZALOPAY DOP',items:[]},{id:'c4',name:'LosMaster',items:[f('f41','Master data',[])]},
    {id:'c5',name:'Staff Card_SL02',items:[]},{id:'c6',name:'CONSENT NEW',items:[]},
    {id:'c7',name:'ACC MIX PPL V2 Copy 2 - mới nhất',items:[]},{id:'c8',name:'Discovered APIs',items:[f('f81','Ci',[])]}];
  const t=__AEW.T(); t.savedId=null; t.target='c1'; t.req.method='POST'; t.req.url='https://h/fraud/cut-off'; t.req.name='POST /…/fraud/cut-off';
  __AEW.renderAll();
}"""

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1480, 'height': 860})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.AEWSaveLocation", timeout=20000)
        js = lambda c, a=None: page.evaluate(c, a)
        js(SETUP)
        page.keyboard.press('Control+s'); page.wait_for_selector('#modal .sl-picker', timeout=5000); page.wait_for_timeout(450)
        assert js("getComputedStyle(document.getElementById('sCol')).display") == 'none'
        items = js("[...document.querySelectorAll('.sl-item')].map(e=>[e.dataset.id,e.classList.contains('sel')])")
        assert items[0] == ['c1', True] and js("!!document.querySelector('.sl-picker .sl-newcol')"), items
        assert 'A ESB TRAN SHB' in js("document.querySelector('.sl-path').textContent")
        # fits in the dialog, nothing spills out
        fit = js("""(()=>{const m=document.getElementById('modal').getBoundingClientRect(), p=document.querySelector('.sl-picker').getBoundingClientRect();
                   return {ok:p.left>=m.left&&p.right<=m.right+1&&p.bottom<=m.bottom+1, w:m.width}})()""")
        assert fit['ok'] and fit['w'] >= 520, fit
        if SHOTS: page.screenshot(path=SHOTS + '/save-tree.png')
        # expand by arrow
        page.click('.sl-item[data-id="c2"] .sl-chev'); page.wait_for_timeout(50)
        assert js("!!document.querySelector('.sl-item[data-id=\"f21\"]')")
        # search a nested folder; path is shown; Enter picks it
        page.click('.sl-q'); page.keyboard.type('fraud'); page.wait_for_timeout(50)
        rows = js("[...document.querySelectorAll('.sl-item')].map(e=>e.dataset.id)")
        assert rows == ['f111'], rows
        assert 'A ESB TRAN SHB › Cards' in js("document.querySelector('.sl-item[data-id=\"f111\"] .sl-sub').textContent")
        if SHOTS: page.screenshot(path=SHOTS + '/save-search.png')
        page.keyboard.press('Enter'); page.wait_for_timeout(50)
        assert js("document.getElementById('sCol').value") == 'f111'
        assert js("document.querySelector('.sl-path').textContent").replace(' ', '').endswith('ATRANSHB›Cards›Fraudchecks'.replace('ATRAN', 'AESBTRAN')), js("document.querySelector('.sl-path').textContent")
        assert js("!!document.getElementById('modal').querySelector('.sl-picker')"), 'Enter in search must not save'
        # no match
        page.fill('.sl-q', 'zzz'); page.wait_for_timeout(50)
        assert 'No collection or folder matches' in js("document.querySelector('.sl-list').textContent")
        page.keyboard.press('Escape'); page.wait_for_timeout(50)
        assert js("document.querySelector('.sl-q').value") == '' and js("!!document.querySelector('#modal .sl-picker')")
        # Enter in Name saves into the chosen folder
        page.click('#sName'); page.keyboard.press('Enter'); page.wait_for_timeout(200)
        saved = js("""(()=>{const S=__AEW.state; const f=S.collections[0].items[0].items[0]; return f.items.map(i=>i.name)})()""")
        assert 'POST /…/fraud/cut-off' in saved, saved
        # New collection…
        js("()=>{const t=__AEW.T(); t.savedId=null; t.req.name='second'; }")
        page.keyboard.press('Control+s'); page.wait_for_selector('#modal .sl-picker', timeout=5000)
        page.click('.sl-picker .sl-newcol'); page.wait_for_timeout(100)
        assert js("getComputedStyle(document.getElementById('newColRow')).display") != 'none'
        assert js("document.activeElement.id") == 'sNewCol'
        page.keyboard.type('Brand new'); page.click('#doSave'); page.wait_for_timeout(200)
        last = js("(()=>{const c=__AEW.state.collections.at(-1); return [c.name,c.items.map(i=>i.name)]})()")
        assert last == ['Brand new', ['second']], last
        # light theme screenshot
        if SHOTS:
            js("()=>{document.documentElement.setAttribute('data-theme','light'); const t=__AEW.T(); t.savedId=null;}")
            page.keyboard.press('Control+s'); page.wait_for_selector('#modal .sl-picker', timeout=5000); page.wait_for_timeout(450)
            page.screenshot(path=SHOTS + '/save-light.png')
        assert not errors, errors
        br.close()
print('save location: ok')
