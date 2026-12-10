#!/usr/bin/env python3
"""V103 narrow windows (CURRENT runtime + CSS, dev harness). At 800px: nothing scrolls sideways; the left sidebar
is a drawer opened by ☰ (it used to be display:none — collections could not be reached at all); opening a request
from it closes it; Esc / the backdrop close it. Popups stay inside the window at 800px: Quick Look, the Save
dialog, a themed confirm. At 1280px the drawer button is hidden and the sidebar is the normal column."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP narrow layout:', e); raise SystemExit(0)

INSIDE = """sel=>{const e=document.querySelector(sel); if(!e) return 'missing '+sel; const r=e.getBoundingClientRect();
  return (r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1)?true:[sel,Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom),innerWidth,innerHeight];}"""

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox'])
        page = br.new_page(viewport={'width': 800, 'height': 700})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.AEWDialog && !!window.AEWSaveLocation", timeout=20000)
        js = lambda c, a=None: page.evaluate(c, a)
        page.wait_for_timeout(500)
        assert js("document.documentElement.scrollWidth") <= 800
        assert js("getComputedStyle(document.getElementById('sideDrawerBtn')).display") != 'none'
        assert js("document.getElementById('leftSidebar').getBoundingClientRect().right") <= 2, 'drawer starts closed'
        page.click('#sideDrawerBtn'); page.wait_for_timeout(350)
        r = js("(()=>{const r=document.getElementById('leftSidebar').getBoundingClientRect(); return [r.left,r.right,r.width]})()")
        assert r[0] >= -1 and r[2] >= 250, r
        assert js("document.getElementById('sideDrawerBtn').getAttribute('aria-expanded')") == 'true'
        # open a request from the drawer → it closes and the tab opens
        n0 = js("__AEW.state.tabs.length")
        js("()=>{ const c=document.querySelector('#sideBody .node[data-col]:not(.open):not([data-open]):not([data-folder])'); if(c) c.click(); }")
        page.wait_for_timeout(200)
        req = page.locator('#sideBody .node[data-open]').first
        if req.count():
            req.click(); page.wait_for_timeout(400)
            assert not js("document.documentElement.hasAttribute('data-side-drawer')"), 'opening a request closes the drawer'
        page.click('#sideDrawerBtn'); page.wait_for_timeout(250); page.keyboard.press('Escape'); page.wait_for_timeout(250)
        assert not js("document.documentElement.hasAttribute('data-side-drawer')")
        page.click('#sideDrawerBtn'); page.wait_for_timeout(250)
        tabs_before = js("__AEW.state.tabs.length")
        box = js("(()=>{const r=document.querySelector('#send').getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2]})()")
        js("()=>{ window.__sent=0; document.getElementById('send').addEventListener('click',()=>window.__sent++); }")
        page.mouse.click(box[0], box[1]); page.wait_for_timeout(250)
        assert not js("document.documentElement.hasAttribute('data-side-drawer')"), 'a press outside closes it'
        assert js("window.__sent") == 0, 'the press that closes the drawer must not also press Send'
        # popups fit
        page.click('#envQuickLook'); page.wait_for_selector('#quickLook')
        assert js(INSIDE, '#quickLook') is True, js(INSIDE, '#quickLook')
        page.keyboard.press('Escape')
        js("()=>{const S=__AEW.state; S.collections=S.collections.length?S.collections:[{id:'n1',name:'N',items:[]}]; const t=__AEW.T(); t.savedId=null;}")
        page.keyboard.press('Control+s'); page.wait_for_selector('#modal .sl-picker', timeout=5000); page.wait_for_timeout(400)
        assert js(INSIDE, '#modal') is True, js(INSIDE, '#modal')
        page.keyboard.press('Escape'); page.wait_for_timeout(300)
        js("()=>{ window.__p=AEWDialog.confirm({title:'A long title for a narrow window',message:'x '.repeat(400)}); }")
        page.wait_for_selector('.aew-dlg')
        assert js(INSIDE, '.aew-dlg') is True, js(INSIDE, '.aew-dlg')
        page.keyboard.press('Escape')
        assert js("document.documentElement.scrollWidth") <= 800
        # wide: normal sidebar, no drawer button
        page.set_viewport_size({'width': 1280, 'height': 760}); page.wait_for_timeout(400)
        assert js("getComputedStyle(document.getElementById('sideDrawerBtn')).display") == 'none'
        assert js("getComputedStyle(document.getElementById('leftSidebar')).position") != 'fixed'
        assert js("document.getElementById('leftSidebar').getBoundingClientRect().width") > 40
        assert not errors, errors
        br.close()
print('narrow layout: ok')
