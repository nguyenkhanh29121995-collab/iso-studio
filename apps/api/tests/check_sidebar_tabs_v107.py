#!/usr/bin/env python3
"""V107 (CURRENT runtime, dev harness):
1. Middle-click on a dirty tab asks Save / Don't save (it closed silently).
2. Tab menu "Duplicate Request" saves a copy right under the original and opens it.
3. Right-click > Rename: clicking inside the box keeps it (and the focus) instead of re-rendering it away.
4. Collections can be dragged to a new order."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP sidebar/tabs v107:', e); raise SystemExit(0)

REQ = "{name:'%s',method:'GET',url:'http://127.0.0.1:9/x',headers:[],params:[],auth:{type:'none'},body:{mode:'none',raw:'',lang:'json'}}"
with harness_app() as base, sync_playwright() as pw:
    br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1400, 'height': 800})
    errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
    open_harness(page, base)
    js = lambda c, a=None: page.evaluate(c, a)
    js("""()=>{const S=__AEW.state; S.side='collections';
        S.collections=[{id:'cA',name:'Alpha',open:true,items:[{id:'r1',name:'One',req:%s},{id:'r2',name:'Two',req:%s}]},
                       {id:'cB',name:'Beta',open:false,items:[]},{id:'cC',name:'Gamma',open:false,items:[]}];
        __AEW.renderAll();}""" % (REQ % 'One', REQ % 'Two'))
    page.locator('#sideBody .node[data-open="r1"]').click(); page.wait_for_timeout(300)

    # 1. middle click on a dirty tab
    js("()=>{const t=__AEW.T(); t.dirty=true; __AEW.renderAll();}")
    tab = js("__AEW.T().id")
    page.locator(f'.rtab[data-tab="{tab}"]').click(button='middle')
    page.wait_for_selector('.aew-dlg-back', timeout=4000)
    assert js(f"__AEW.state.tabs.some(t=>t.id==='{tab}')"), 'closed before the answer'
    page.keyboard.press('Escape'); page.wait_for_timeout(200)
    assert js(f"__AEW.state.tabs.some(t=>t.id==='{tab}')")

    # 2. Duplicate Request from the tab menu
    page.locator(f'.rtab[data-tab="{tab}"]').click(button='right')
    page.locator('[data-tab-action="duplicate-req"]').click(); page.wait_for_timeout(300)
    names = js("__AEW.state.collections[0].items.map(i=>i.name)")
    assert names == ['One', 'One copy', 'Two'], names
    t = js("(()=>{const t=__AEW.T(); return {name:t.req.name, saved:!!t.savedId, dirty:t.dirty}})()")
    assert t == {'name': 'One copy', 'saved': True, 'dirty': False}, t

    # 3. rename: click into the box, type, Enter
    for sel, action, want in (('#sideBody .node[data-open="r2"]', 'rename-req', 'Two renamed'),
                              ('#sideBody .node[data-col="cB"]:not([data-open]):not([data-folder])', 'rename-col', 'Beta renamed')):
        page.locator(sel).click(button='right'); page.locator(f'[data-node-action="{action}"]').click()
        box = page.locator('#sideBody input.inline-name'); box.wait_for()
        box.click(); page.wait_for_timeout(250)
        assert page.locator('#sideBody input.inline-name').count() == 1, 'box disappeared after a click'
        assert js("document.activeElement&&document.activeElement.classList.contains('inline-name')"), 'lost focus'
        page.keyboard.press('End'); page.keyboard.type(' renamed'); page.keyboard.press('Enter'); page.wait_for_timeout(200)
    assert js("__AEW.state.collections[0].items.find(i=>i.id==='r2').name") == 'Two renamed'
    assert js("__AEW.state.collections.find(c=>c.id==='cB').name") == 'Beta renamed'

    # 4. drag Gamma above Alpha
    src = page.locator('#sideBody .node[data-col-drag="cC"]'); dst = page.locator('#sideBody .node[data-col-drag="cA"]')
    assert src.get_attribute('draggable') == 'true'
    src.drag_to(dst, target_position={'x': 20, 'y': 2}); page.wait_for_timeout(300)
    order = js("__AEW.state.collections.map(c=>c.id)")
    assert order == ['cC', 'cA', 'cB'], order
    # and Gamma below Beta
    page.locator('#sideBody .node[data-col-drag="cC"]').drag_to(page.locator('#sideBody .node[data-col-drag="cB"]'), target_position={'x': 20, 'y': 20})
    page.wait_for_timeout(300)
    order = js("__AEW.state.collections.map(c=>c.id)")
    assert order == ['cA', 'cB', 'cC'], order
    assert not errors, errors
    br.close()
print('check_sidebar_tabs_v107: OK')
