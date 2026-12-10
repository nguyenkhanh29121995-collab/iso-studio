#!/usr/bin/env python3
"""V95/V96 flow request blocks (CURRENT runtime, dev harness): the card's icons are drawn SVG (no emoji / symbol
glyphs that broke per font and theme), one size for its buttons with the ⋮ menu on the same right edge
as the button below it, the request editor opens above the canvas toolbar, and the body
can be edited there for every body type — none → JSON (Content-Type added), XML, text, urlencoded and
form-data fields (add / delete keep what was typed) — and is saved into the request."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
    from _flowfixture import make_flow
except ImportError as e:
    print('SKIP flow request editor:', e); raise SystemExit(0)
with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1440, 'height': 800})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        fid, ids = make_flow(page, base, base + '/api/ping', base + '/api/ping?x=1')
        js = lambda c, a=None: page.evaluate(c, a)
        req = lambda: js("id=>__AEW.state.collections.flatMap(c=>c.items).find(i=>i.id===id).req", ids[0])
        card = '[data-flow-node="n1"]'
        # icons: SVG, no emoji / symbol glyphs left in the card, the Start block or the toolbar
        txt = js("s=>[...document.querySelectorAll(s+' .fp-head, '+s+' .fp-send, '+s+' .fp-vars-head, .fp-start-head, #flowDebugBtn')].map(e=>e.textContent).join(' ')", card)
        assert not any(ch in txt for ch in '▣⊞⇥') and not any(0x1F300 <= ord(ch) <= 0x1FAFF for ch in txt), repr(txt)
        assert js("s=>document.querySelectorAll(s+' .fsvg').length", card) >= 4
        # V96: one size for the card's buttons, and the ⋮ menu on the same right edge as the save-to-variable button
        for th in ('dark', 'apple-dark', 'chibi', 'orbit', 'paper'):
            js("t=>{document.documentElement.dataset.theme=t;}", th); page.wait_for_timeout(400)
            g = js("""s=>{ const c=document.querySelector('.fnode'+s), cr=c.getBoundingClientRect(); const R=e=>cr.right-e.getBoundingClientRect().right;
                return {sizes:[...c.querySelectorAll('.fp-hbtn')].map(b=>Math.round(b.getBoundingClientRect().width)), menu:R(c.querySelector('[data-flow-node-menu]')), save:R(c.querySelector('[data-flow-node-save]')),
                        kill:!!c.querySelector('.fp-head .kill')}; }""", card)
            assert len(set(g['sizes'])) == 1 and len(g['sizes']) == 3, (th, g)
            assert abs(g['menu'] - g['save']) <= 1 and not g['kill'], (th, g)
        js("t=>{document.documentElement.dataset.theme=t;}", 'dark'); page.wait_for_timeout(300)
        # the editor is above the toolbar
        page.locator(card + ' [data-flow-node-quickedit]').click(); page.wait_for_selector('.fp-quickedit')
        page.locator('.fp-quickedit [data-qe-toggle="body"]').click()
        on_top = js("""()=>{ const q=document.querySelector('.fp-quickedit'), r=q.getBoundingClientRect(), t=document.querySelector('.flow-toolbar-inner').getBoundingClientRect();
            const x=Math.max(r.left,t.left)+5, y=Math.max(r.top,t.top)+5; if(x>Math.min(r.right,t.right)||y>Math.min(r.bottom,t.bottom)) return 'no overlap';
            const e=document.elementFromPoint(x,y); return !!(e&&e.closest('.fp-quickedit')); }""")
        assert on_top in (True, 'no overlap'), on_top
        # none -> JSON, typed body saved, Content-Type added
        assert 'no body' in page.text_content('.fp-quickedit [data-qe-body="body"]')
        page.select_option('.fp-quickedit [data-qe-bodymode]', 'raw:json')
        page.locator('.fp-quickedit [data-qe-raw]').fill('{"appCode": "DG01"}')
        page.locator('.fp-quickedit [data-flow-qe-save]').click(); page.wait_for_timeout(300)
        r = req(); assert r['body']['mode'] == 'raw' and r['body'].get('lang') == 'json' and r['body']['raw'] == '{"appCode": "DG01"}', r['body']
        assert any(h['k'].lower() == 'content-type' and h['v'] == 'application/json' for h in r['headers']), r['headers']
        # form fields: add two, type, delete the first, the typed second one stays
        page.locator(card + ' [data-flow-node-quickedit]').click(); page.wait_for_selector('.fp-quickedit')
        page.locator('.fp-quickedit [data-qe-toggle="body"]').click()
        assert page.input_value('.fp-quickedit [data-qe-raw]') == '{"appCode": "DG01"}'       # reopens with the saved body
        page.select_option('.fp-quickedit [data-qe-bodymode]', 'urlencoded')
        page.locator('.fp-quickedit [data-qe-add="body-urlenc"]').click()
        page.locator('.fp-quickedit [data-qe-add="body-urlenc"]').click()
        page.fill('.fp-quickedit [data-qe-b-k="0"]', 'a'); page.fill('.fp-quickedit [data-qe-b-k="1"]', 'grant_type'); page.fill('.fp-quickedit [data-qe-b-v="1"]', 'client_credentials')
        page.locator('.fp-quickedit [data-qe-del="body-urlenc"][data-qe-index="0"]').click()
        page.locator('.fp-quickedit [data-flow-qe-save]').click(); page.wait_for_timeout(300)
        r = req(); assert r['body']['mode'] == 'urlencoded' and [(x['k'], x['v']) for x in r['body']['urlenc']] == [('grant_type', 'client_credentials')], r['body']
        assert r['body']['raw'] == '{"appCode": "DG01"}'                                       # switching type keeps the raw text
        assert not errors, errors
        print('flow request editor: ok')
        br.close()
