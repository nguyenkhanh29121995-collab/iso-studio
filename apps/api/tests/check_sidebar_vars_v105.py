#!/usr/bin/env python3
"""V105 (CURRENT runtime, dev harness):
1. Clicking a request in a long sidebar keeps the sidebar where it was scrolled (it jumped back to the top,
   because every render rebuilds the tree).
2. Collection + global variables in the request body: Send right after opening the request (nothing cached yet)
   waits for them instead of failing "Unresolved variables"; a request that is not saved in a collection still
   gets the GLOBAL variables; XML and text bodies colour {{known}} / {{missing}} like JSON; the {{ list labels
   collection and global variables."""
import json, pathlib, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP sidebar vars v105:', e); raise SystemExit(0)

seen = []
class Echo(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0); seen.append(self.rfile.read(n).decode())
        self.send_response(200); self.send_header('Content-Length', '2'); self.end_headers(); self.wfile.write(b'{}')
srv = ThreadingHTTPServer(('127.0.0.1', 0), Echo); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/x' % srv.server_address[1]

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1400, 'height': 800})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.AEWCollectionTab && !!window.AEWCollectionTab.scopesNow", timeout=20000)
        js = lambda c, a=None: page.evaluate(c, a)

        # ---- 1. sidebar keeps its scroll position ----
        js("""u=>{const S=__AEW.state; S.side='collections';
            S.collections.push({id:'big',name:'Big',open:true,items:Array.from({length:70},(_,i)=>({id:'b'+i,name:'Request '+i,
              req:{name:'Request '+i,method:'POST',url:u,headers:[{on:true,k:'Content-Type',v:'application/json',d:''}],params:[],auth:{type:'none'},
                   body:{mode:'raw',lang:'json',raw:'{"c":"{{colVar}}","g":"{{gVar}}"}'}}}))});
            __AEW.renderAll();}""", URL)
        page.wait_for_selector('#sideBody .collection-tree-scroll .node[data-open]')
        js("()=>{ document.querySelector('#sideBody .collection-tree-scroll').scrollTop=900; }"); page.wait_for_timeout(150)
        before = js("document.querySelector('#sideBody .collection-tree-scroll').scrollTop")
        assert before > 500, before
        target = js("""(()=>{const tree=document.querySelector('#sideBody .collection-tree-scroll'), r=tree.getBoundingClientRect();
            const n=[...tree.querySelectorAll('.node[data-open]')].find(e=>{const b=e.getBoundingClientRect(); return b.top>r.top+80&&b.bottom<r.bottom-20;});
            return n&&n.querySelector('.name').textContent})()""")
        page.locator('#sideBody .node[data-open]', has_text=target).first.click(); page.wait_for_timeout(400)
        after = js("document.querySelector('#sideBody .collection-tree-scroll').scrollTop")
        assert abs(after - before) < 5, (before, after)
        assert js("__AEW.T().req.name") == target
        page.locator('#sideBody .node[data-open]', has_text=target).first.click(); page.wait_for_timeout(300)   # again (re-select)
        assert abs(js("document.querySelector('#sideBody .collection-tree-scroll').scrollTop") - before) < 5

        # ---- 2. variables ----
        js("""()=>Promise.all([fetch('/api/variables',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'collection',collectionId:'big',variables:[{name:'colVar',value:'C1'}]})}),
                               fetch('/api/variables',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'global',variables:[{name:'gVar',value:'G1'}]})})])""")
        js("()=>AEWCollectionTab.invalidate()")                                  # nothing cached, as after a page load
        page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000)
        assert json.loads(seen[-1]) == {'c': 'C1', 'g': 'G1'}, seen[-1:]
        # a request not saved in a collection: globals yes, collection variables no (as in Postman)
        js("""()=>{const t=__AEW.T(); t.savedId=null; t.res=null; t.req.body.raw='{"g":"{{gVar}}"}'; __AEW.renderAll();}""")
        js("()=>AEWCollectionTab.invalidate()")
        n = len(seen); page.click('#send'); page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000)
        assert len(seen) == n + 1 and json.loads(seen[-1]) == {'g': 'G1'}, seen[-1:]
        js("()=>{ __AEW.T().rt='body'; __AEW.renderAll(); }"); page.wait_for_selector('#bodyEditor .cl'); page.wait_for_timeout(300)
        hl = dict(js("[...document.querySelectorAll('#bodyEditor .j-var,#bodyEditor .j-var-bad')].map(s=>[s.textContent,s.className])"))
        assert hl.get('{{gVar}}') == 'j-var', (hl, js("__AEW.T().rt"), js("document.getElementById('bodyEditor')&&document.getElementById('bodyEditor').innerHTML.slice(0,300)"))
        # XML and text bodies colour variables too
        js("""()=>{const t=__AEW.T(); t.savedId='b3'; t.req.body={mode:'raw',lang:'xml',raw:'<a>{{colVar}}</a>\\n<b>{{nope}}</b>'}; __AEW.renderAll();}""")
        page.wait_for_timeout(500)
        hl = dict(js("[...document.querySelectorAll('#bodyEditor .j-var,#bodyEditor .j-var-bad')].map(s=>[s.textContent,s.className])"))
        assert hl == {'{{colVar}}': 'j-var', '{{nope}}': 'j-var-bad'}, hl
        js("""()=>{const t=__AEW.T(); t.req.body={mode:'raw',lang:'text',raw:'id={{gVar}} x={{nope}}'}; __AEW.renderAll();}""")
        page.wait_for_timeout(400)
        hl = dict(js("[...document.querySelectorAll('#bodyEditor .j-var,#bodyEditor .j-var-bad')].map(s=>[s.textContent,s.className])"))
        assert hl == {'{{gVar}}': 'j-var', '{{nope}}': 'j-var-bad'}, hl
        # the {{ list labels where a variable comes from
        js("""()=>{const t=__AEW.T(); t.req.body={mode:'raw',lang:'json',raw:'{\\n  "a": ""\\n}'}; __AEW.renderAll();}""")
        page.wait_for_selector('#bodyEditor .cl')
        js("""()=>{const a=document.getElementById('bodyEditor'); a.focus(); const row=a.querySelectorAll(':scope>.cl')[1];
              const w=document.createTreeWalker(row,NodeFilter.SHOW_TEXT); let n,seen=0; const o=8;
              while((n=w.nextNode())){ if(seen+n.length>=o){ const g=document.createRange(); g.setStart(n,o-seen); g.collapse(true); const s=getSelection(); s.removeAllRanges(); s.addRange(g); break;} seen+=n.length; }}""")
        page.keyboard.type('{{'); page.wait_for_selector('.sugg .srow', timeout=5000)
        rows = dict(js("[...document.querySelectorAll('.sugg .srow')].map(r=>[r.querySelector('.sk').textContent,(r.querySelector('.sscope')||{}).textContent||''])"))
        assert rows.get('{{colVar}}') == 'collection' and rows.get('{{gVar}}') == 'global', rows
        page.keyboard.press('Escape')
        assert not errors, errors
        br.close()
print('sidebar vars v105: ok')
