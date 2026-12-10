#!/usr/bin/env python3
"""V99 {{variable}} suggestions inside the raw BODY editor (contenteditable rows, not a textarea), on the
CURRENT runtime (dev harness): typing {{ lists environment variables, {{$ lists the dynamic ones ({{$guid}}…),
Enter inserts the name + closing braces (stepping over braces already there), the model is updated, the caret
lands after the variable, and {{$guid}} / declared variables are painted as known (j-var), unknown as j-var-bad."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP body var suggest:', e); raise SystemExit(0)

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1440, 'height': 900})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.AEWDynamicVars", timeout=20000)
        js = lambda c, a=None: page.evaluate(c, a)
        js("""()=>{const S=__AEW.state; S.envs[S.env]=(S.envs[S.env]||[]).concat([{on:true,k:'appCode',v:'DG3F'}]);
              const t=__AEW.T(); t.req.method='POST'; t.rt='body';
              t.req.body={mode:'raw',lang:'json',raw:'{\\n  "id": "",\\n  "jobIndex": "0"\\n}'}; __AEW.renderAll();}""")
        page.wait_for_selector('#bodyEditor .cl', timeout=5000)

        def caret_into(row, offset):
            js("""([r,o])=>{const a=document.getElementById('bodyEditor'); a.focus();
                  const row=a.querySelectorAll(':scope>.cl')[r]; const w=document.createTreeWalker(row,NodeFilter.SHOW_TEXT);
                  let n,seen=0; while((n=w.nextNode())){ if(seen+n.length>=o){ const g=document.createRange(); g.setStart(n,o-seen); g.collapse(true);
                  const s=getSelection(); s.removeAllRanges(); s.addRange(g); return;} seen+=n.length; }}""", [row, offset])

        # 1) inside "id": "" → type {{$gu → list shows {{$guid}} near the caret → Enter
        caret_into(1, len('  "id": "'))
        page.keyboard.type('{{$gu'); page.wait_for_selector('.sugg .srow', timeout=5000)
        # every key must have reached the editor before Enter (pressing it while the last "u" was still on its way
        # accepted {{$guid}} first and then appended the "u" behind it)
        page.wait_for_function("document.getElementById('bodyEditor').textContent.includes('{{$gu')", timeout=3000)
        page.wait_for_timeout(60)
        rows = js("[...document.querySelectorAll('.sugg .srow .sk')].map(e=>e.textContent)")
        assert '{{$guid}}' in rows, rows
        box = js("(()=>{const s=document.querySelector('.sugg').getBoundingClientRect(), r=document.querySelectorAll('#bodyEditor>.cl')[1].getBoundingClientRect(); return {st:s.top, rb:r.bottom, sl:s.left, rl:r.left}})()")
        assert abs(box['st'] - box['rb']) < 30 and box['sl'] > box['rl'] + 40, box     # under the caret, not at the editor corner
        page.keyboard.press('Enter')
        page.wait_for_function("__AEW.T().req.body.raw.includes('{{$guid}}') && !document.querySelector('.sugg')", timeout=5000)
        raw = js("__AEW.T().req.body.raw")
        assert '"id": "{{$guid}}"' in raw and raw.count('}}') == 1 and '\n' in raw and raw.count('\n') == 3, repr(raw)
        assert js("document.querySelectorAll('.sugg').length") == 0
        # caret is right after the closing braces: typing continues there
        page.keyboard.type('X')
        page.wait_for_function("__AEW.T().req.body.raw.includes('{{$guid}}X')", timeout=5000)
        assert '"id": "{{$guid}}X"' in js("__AEW.T().req.body.raw"), js("__AEW.T().req.body.raw")
        page.keyboard.press('Backspace')
        page.wait_for_function("!__AEW.T().req.body.raw.includes('{{$guid}}X')", timeout=5000)

        # 2) environment variables on {{ ; arrows + Tab work, mouse click works
        caret_into(2, len('  "jobIndex": "'))
        page.keyboard.type('{{app'); page.wait_for_selector('.sugg .srow', timeout=5000)
        # the list is refreshed by a setTimeout(0) after each key: wait until it reflects the whole "{{app"
        # (reading it right after the last key raced that timer and could still see the "{{a" list)
        try:
            page.wait_for_function("[...document.querySelectorAll('.sugg .srow .sk')].map(e=>e.textContent).join('|')==='{{appCode}}'", timeout=3000)
        except Exception:
            pass
        rows = js("[...document.querySelectorAll('.sugg .srow .sk')].map(e=>e.textContent)")
        assert rows == ['{{appCode}}'], rows
        page.click('.sugg .srow')
        page.wait_for_function("__AEW.T().req.body.raw.includes('{{appCode}}')", timeout=5000)
        raw = js("__AEW.T().req.body.raw")
        assert '"jobIndex": "{{appCode}}0"' in raw, repr(raw)

        # 3) colouring: known / dynamic → j-var, unknown → j-var-bad
        page.click('#url'); page.wait_for_timeout(100)          # leave the editor first, as a user would
        js("""()=>{const t=__AEW.T(); t.req.body.raw='{"a":"{{$guid}}","b":"{{appCode}}","c":"{{nope}}","d":{{$timestamp}}}'; __AEW.renderAll();}""")
        page.wait_for_function("document.querySelectorAll('#bodyEditor .j-var-bad').length>0", timeout=5000)
        spans = js("[...document.querySelectorAll('#bodyEditor .j-var,#bodyEditor .j-var-bad')].map(s=>[s.textContent,s.className])")
        got = dict(spans)
        assert got.get('{{$guid}}') == 'j-var' and got.get('{{appCode}}') == 'j-var' and got.get('{{$timestamp}}') == 'j-var', spans
        assert got.get('{{nope}}') == 'j-var-bad', spans

        # 4) Escape closes the list without touching the text
        caret_into(0, 1)
        page.keyboard.type('{{$ra'); page.wait_for_selector('.sugg .srow', timeout=5000)
        page.wait_for_function("document.getElementById('bodyEditor').textContent.includes('{{$ra')", timeout=3000)
        page.wait_for_timeout(60)                                # the last key's list refresh must not land after Escape
        page.keyboard.press('Escape')
        page.wait_for_function("!document.querySelector('.sugg')", timeout=5000)
        assert js("document.querySelectorAll('.sugg').length") == 0
        assert not errors, errors
        br.close()
print('body var suggest: ok')
