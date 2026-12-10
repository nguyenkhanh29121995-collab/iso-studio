#!/usr/bin/env python3
"""V109: collections sidebar draws Postman-style vertical guides — one per ancestor, under that ancestor's caret."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP tree guides:', e); raise SystemExit(0)
R = "{name:'%s',method:'GET',url:'http://x',headers:[],params:[],auth:{type:'none'},body:{mode:'none',raw:'',lang:'json'}}"
with harness_app() as base, sync_playwright() as pw:
    br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1400, 'height': 800})
    open_harness(page, base)
    page.evaluate("""()=>{const S=__AEW.state; S.side='collections';
      S.collections=[{id:'c1',name:'Discovered APIs',open:true,items:[{id:'f1',name:'Ci',folder:true,open:true,items:[
        {id:'r1',name:'a',req:%s},{id:'f2',name:'Sub',folder:true,open:true,items:[{id:'r3',name:'c',req:%s}]}]},{id:'r0',name:'d',req:%s}]}];
      __AEW.renderAll();}""" % (R % 'a', R % 'c', R % 'd'))
    page.wait_for_timeout(300)
    got = page.evaluate("""()=>{const out={};
      const caret=(sel)=>{const n=document.querySelector(sel), c=n.querySelector('.caret'); const a=n.getBoundingClientRect(), b=c.getBoundingClientRect(); return b.left-a.left+b.width/2;};
      out.colCaret=caret('#sideBody .node[data-col="c1"]:not([data-folder]):not([data-open])');
      out.f1Caret=caret('#sideBody .node[data-folder="f1"]'); out.f2Caret=caret('#sideBody .node[data-folder="f2"]');
      for(const id of ['r0','r1','r3','f1','f2']){
        const n=document.querySelector(`#sideBody [data-open="${id}"],#sideBody [data-folder="${id}"]`);
        const b=getComputedStyle(n,'::before'), a=getComputedStyle(n,'::after');
        out[id]={bl:parseFloat(b.left), bw:parseFloat(b.width), al:parseFloat(a.left), aw:parseFloat(a.width), content:b.content};
      }
      out.colHas=getComputedStyle(document.querySelector('#sideBody .node[data-col="c1"]:not([data-folder]):not([data-open])'),'::before').content;
      return out;}""")
    for id_ in ('r0', 'r1', 'r3', 'f1', 'f2'):
        assert got[id_]['content'] != 'none' and got[id_]['bw'] == 1, (id_, got[id_])
        assert abs(got[id_]['bl'] - got['colCaret']) <= 3, ('collection guide not under its caret', got)
    assert got['r0']['aw'] == 0 and got['f1']['aw'] == 0, got           # depth 0: only the collection line
    assert got['r1']['aw'] == 16 and got['f2']['aw'] == 16, got         # inside Ci: + Ci's line
    assert got['r3']['aw'] == 32, got                                   # inside Sub: + Ci + Sub
    assert abs(got['r3']['al'] - got['f1Caret']) <= 3 and abs(got['r3']['al'] + 16 - got['f2Caret']) <= 3, got
    assert got['colHas'] == 'none', 'the collection header itself has no guide'
    br.close()
print('check_tree_guides: OK')
