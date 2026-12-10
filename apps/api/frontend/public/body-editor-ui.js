/* Request Body editor — page wiring (V66 — split out of app-fixes.js)
 *
 * Ctrl+/ in every code editor (Body, scripts, schema, Markdown), commented JSON sent without its comments,
 * comment colours, paste over a selection, and the red JSON / XML error marker. The logic itself is in
 * aew-editor-core.js (unit-tested); this file only connects it to keys, carets and the page.
 */
(function(){
  'use strict';
  const { commentStyle, commentLines, commentRanges, formatJsonc, blankComments, scanJson, jsonError, xmlError } = window.AEWEditor;
  // the single batched page observer of app-fixes.js (loaded before this file)
  const onDomChange = fn => window.AEWAppFixes.onDomChange(fn);

  /* -------------------------------------------------- Ctrl+/ toggles comments in code editors */
  // Ctrl+/ opened the shortcut list everywhere, so code could never be commented. Inside a code editor
  // it now toggles line comments (like Postman / VS Code); elsewhere it still shows the shortcuts.
  const CODE_EDITOR='textarea.raw, textarea.json-editor, textarea[data-pm-script], #preScript, #testScript, textarea.md-input, textarea.ct-codearea';
  function editorLang(el){
    if(el.matches('.md-input')) return 'markdown';
    const d=(el.dataset&&el.dataset.lang)||'';
    if(d) return d.toLowerCase();
    if(/script/i.test(el.id||'')) return 'js';
    try{ const t=window.__AEW&&window.__AEW.T&&window.__AEW.T(); const b=t&&t.req&&t.req.body; if(b&&b.mode==='raw') return String(b.lang||'json').toLowerCase(); }catch(_){ }
    return 'json';
  }

  function toggleComment(el){
    const v=el.value, s=el.selectionStart, e=el.selectionEnd;
    const ls=v.lastIndexOf('\n',s-1)+1;
    let le=v.indexOf('\n',e>s&&v[e-1]==='\n'?e-1:e); if(le<0) le=v.length;
    const lines=v.slice(ls,le).split('\n');
    const {open,close}=commentStyle(editorLang(el));
    const o=open.trim(), c=close.trim();
    const isCommented=l=>{ const t=l.trim(); return t.startsWith(o)&&(!c||t.endsWith(c)); };
    const body=lines.filter(l=>l.trim());
    const uncomment=body.length>0&&body.every(isCommented);
    const indent=Math.min(...body.map(l=>l.match(/^\s*/)[0].length).concat([Infinity]));
    const out=lines.map(l=>{
      if(!l.trim()) return l;
      if(uncomment){
        let r=l.replace(new RegExp('^(\\s*)'+o.replace(/[.*+?^${}()|[\]\\/]/g,'\\$&')+' ?'),'$1');
        if(c) r=r.replace(new RegExp(' ?'+c.replace(/[.*+?^${}()|[\]\\/]/g,'\\$&')+'\\s*$'),'');
        return r;
      }
      const at=indent===Infinity?0:indent;
      return l.slice(0,at)+open+l.slice(at)+close;
    }).join('\n');
    el.focus(); el.setSelectionRange(ls,le);
    if(!document.execCommand||!document.execCommand('insertText',false,out)){ el.setRangeText(out,ls,le,'end'); }
    // keep the same lines selected (or the caret on its line) — like an IDE
    if(s===e){ const caret=Math.max(ls,Math.min(s+out.length-(le-ls),ls+out.length)); el.setSelectionRange(caret,caret); }
    else el.setSelectionRange(ls,ls+out.length);
    el.dispatchEvent(new Event('input',{bubbles:true}));
  }

  function toggleBodyEditorComment(area){
    const sel=getSelection(); if(!sel||!sel.rangeCount) return;
    const rows=[...area.querySelectorAll(':scope > .cl')]; if(!rows.length) return;
    const rowOf=n=>{ const el=n&&(n.nodeType===1?n:n.parentElement); return el&&el.closest('.cl'); };
    const r=sel.getRangeAt(0);
    let a=rows.indexOf(rowOf(r.startContainer)), b=rows.indexOf(rowOf(r.endContainer));
    if(a<0) return; if(b<0) b=a; if(b<a) [a,b]=[b,a];
    const text=row=>[...row.childNodes].filter(n=>!(n.nodeType===1&&n.classList.contains('fold'))).map(n=>n.textContent).join('').replace(/\u00a0/g,' ');
    // (V61 widened a single XML line to its whole element; V62: Ctrl+/ comments exactly the caret line /
    // the selected lines, as everywhere else — like VS Code and Postman)
    const pick=rows.slice(a,b+1);
    const out=commentLines(pick.map(text),editorLang(area));
    pick.forEach((row,i)=>{
      const fold=row.querySelector(':scope > .fold');
      row.textContent=''; if(fold) row.appendChild(fold);
      row.appendChild(document.createTextNode(out[i]));
    });
    area.dispatchEvent(new Event('input',{bubbles:true}));
    // repaint with colours, then put the caret back on the first edited line
    try{ if(window.__AEW&&window.__AEW.renderAll) window.__AEW.renderAll(); }catch(_){ }
    const ed=document.getElementById(area.id)||area, row=ed.querySelectorAll(':scope > .cl')[a];
    if(row){ ed.focus(); const rg=document.createRange(); rg.selectNodeContents(row); rg.collapse(false); sel.removeAllRanges(); sel.addRange(rg); }
  }
  addEventListener('keydown',e=>{
    if(!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey) return;
    if(e.key!=='/'&&e.code!=='Slash'&&e.code!=='NumpadDivide') return;
    const el=e.target;
    if(!el||!el.matches) return;
    const body=el.closest&&el.closest('.code-editor[contenteditable]:not([contenteditable="false"])');
    if(body){ e.preventDefault(); e.stopImmediatePropagation(); e.stopPropagation(); toggleBodyEditorComment(body); return; }
    if(!el.matches(CODE_EDITOR)||el.readOnly||el.disabled) return;
    e.preventDefault(); e.stopImmediatePropagation(); e.stopPropagation();
    toggleComment(el);
  },true);

  /* -------------------------------------------------- JSON bodies with comments */
  // Commented JSON (// line, /* block */ comments) is sent without the comments, as Postman does —
  // only when the result is valid JSON, so anything else goes out exactly as typed.
  // the implementations live in aew-shared.js (kept here as thin wrappers for AEWAppFixes' API)
  function stripJsonComments(src){ if(window.AEWShared) return window.AEWShared.stripJsonComments(src); return stripJsonCommentsLocal(src); }
  function stripJsonCommentsLocal(src){
    let out='', i=0, inStr=false, q='';
    while(i<src.length){
      const ch=src[i], nx=src[i+1];
      if(inStr){ out+=ch; if(ch==='\\'){ out+=nx||''; i+=2; continue; } if(ch===q) inStr=false; i++; continue; }
      if(ch==='"'){ inStr=true; q=ch; out+=ch; i++; continue; }
      if(ch==='/'&&nx==='/'){ while(i<src.length&&src[i]!=='\n') i++; continue; }
      if(ch==='/'&&nx==='*'){ i+=2; while(i<src.length&&!(src[i]==='*'&&src[i+1]==='/')) i++; i+=2; continue; }
      out+=ch; i++;
    }
    return out.replace(/,(\s*[}\]])/g,'$1');                       // a trailing comma left behind by a commented-out last line
  }
  function cleanBody(raw){
    // JSON // /* */ and (V61) XML <!-- --> comments are removed before sending
    if(window.AEWShared) return window.AEWShared.cleanBody(raw);
    if(typeof raw!=='string'||!/\/\/|\/\*/.test(raw)||!/^\s*[[{]/.test(raw)) return raw;
    try{ JSON.parse(raw); return raw; }catch(_){ }
    const s=stripJsonComments(raw);
    try{ JSON.parse(s); return s; }catch(_){ return raw; }
  }
  (function hookAjax(){
    if(!window.jQuery||!jQuery.ajaxPrefilter){ return void setTimeout(hookAjax,50); }
    jQuery.ajaxPrefilter(opts=>{
      const url=String(opts.url||''), m=String(opts.type||opts.method||'').toUpperCase();
      if(m!=='POST'||typeof opts.data!=='string'||!/^\/api\/(send(\/start)?|run)(\?|$)/.test(url)) return;
      let d; try{ d=JSON.parse(opts.data); }catch(_){ return; }
      let changed=false;
      const fix=x=>{ if(x&&typeof x.raw==='string'){ const c=cleanBody(x.raw); if(c!==x.raw){ x.raw=c; changed=true; } } };
      fix(d); (d.requests||[]).forEach(fix);
      if(changed) opts.data=JSON.stringify(d);
    });
  })();


  // Body editor (#bodyEditor > .cl rows): show // and /* */ comments in the comment colour (the
  // JSON highlighter coloured them as keys/strings). Rows are rewrapped in place; the caret is kept.
  function rowTextNodes(row){ const w=document.createTreeWalker(row,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement&&n.parentElement.closest('.fold')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT}); const a=[]; let n; while((n=w.nextNode())) a.push(n); return a; }

  function pointAt(nodes,offset){ let acc=0; for(const n of nodes){ if(offset<=acc+n.data.length) return [n,offset-acc]; acc+=n.data.length; } const l=nodes[nodes.length-1]; return l?[l,l.data.length]:null; }
  function decorateBodyComments(area){
    // JSON only: these are // and /* */ comments. In XML / HTML "//" is part of every URL
    // (xmlns="http://…") — treating it as a comment re-coloured half of a <!-- --> line white.
    if(editorLang(area)!=='json') return;
    // V109: this runs after every keystroke. A body without any // or /* (most JSON) and without decorated rows
    // has nothing to do — skip the per-row walk (a TreeWalker per row made typing O(lines) in large bodies).
    if(!/\/\/|\/\*/.test(area.textContent||'')&&!area.querySelector(':scope > .cl .j-c')) return;
    const rows=area.querySelectorAll(':scope > .cl'); const state={inBlock:false};
    const sel=getSelection(); let caretRow=null, caretOff=0;
    if(sel&&sel.rangeCount&&sel.isCollapsed&&area.contains(sel.anchorNode)){
      caretRow=(sel.anchorNode.nodeType===1?sel.anchorNode:sel.anchorNode.parentElement).closest('.cl');
      if(caretRow){ const nodes=rowTextNodes(caretRow); let acc=0; for(const n of nodes){ if(n===sel.anchorNode){ caretOff=acc+sel.anchorOffset; break; } acc+=n.data.length; } }
    }
    rows.forEach(row=>{
      const was=state.inBlock;
      // V109: cheap native check first; textContent includes the row's (empty) fold marker, so "no marker in
      // textContent" implies "no marker in the editable text" and the row is skipped exactly as before
      if(!was&&!/\/\/|\/\*/.test(row.textContent||'')){ return; }
      const nodes=rowTextNodes(row), text=nodes.map(n=>n.data).join('');
      if(!was&&!/\/\/|\/\*/.test(text)){ return; }
      const ranges=commentRanges(text,state);
      const sig=JSON.stringify(ranges);
      const have=[...row.querySelectorAll(':scope > .j-c')];
      if(row.dataset.aewC===sig&&have.length===ranges.length&&have.every(h=>h.isConnected)) return;
      if(have.length){ have.forEach(h=>{ while(h.firstChild) h.parentNode.insertBefore(h.firstChild,h); h.remove(); }); }
      for(let r=ranges.length-1;r>=0;r--){
        const ns=rowTextNodes(row), a=pointAt(ns,ranges[r][0]), b=pointAt(ns,ranges[r][1]); if(!a||!b) continue;
        const rg=document.createRange(); rg.setStart(a[0],a[1]); rg.setEnd(b[0],b[1]);
        const frag=rg.extractContents(); const span=document.createElement('span'); span.className='j-c'; span.textContent=frag.textContent; rg.insertNode(span);
      }
      row.dataset.aewC=sig;
      if(row===caretRow){ const p=pointAt(rowTextNodes(row),caretOff); if(p){ const rg=document.createRange(); rg.setStart(p[0],p[1]); rg.collapse(true); sel.removeAllRanges(); sel.addRange(rg); } }
    });
  }
  // text changes are watched only inside the Body editor (not on the whole page); a new editor element
  // gets its own small observer when the page observer sees it appear
  let bodyQueued=false, bodyWatched=null, bodyObs=null;
  const decorateSoon=()=>{ if(bodyQueued) return; bodyQueued=true; requestAnimationFrame(()=>{ bodyQueued=false; const area=document.getElementById('bodyEditor'); if(area) decorateBodyComments(area); }); };
  onDomChange(()=>{
    const area=document.getElementById('bodyEditor');
    if(area===bodyWatched) return;
    if(bodyObs) bodyObs.disconnect();
    bodyWatched=area; bodyObs=null;
    if(area){ bodyObs=new MutationObserver(decorateSoon); bodyObs.observe(area,{childList:true,subtree:true,characterData:true}); decorateSoon(); }
  });
  const cst=document.createElement('style'); cst.textContent='#bodyEditor .j-c,#bodyEditor .j-c *{color:var(--fg3)!important;font-style:italic}';
  (document.head||document.documentElement).appendChild(cst);

  /* -------------------------------------------------- paste over a selection in the Body editor */
  // The Body editor's paste handler splices the clipboard in at the caret but ignored a selection
  // (unless it was the whole body): pasting "CHS_011" over a selected "CHS_04" gave "CHS_011CHS_04", and a
  // second paste duplicated it again. Delete the selection first — through the editor's own input path,
  // so its model and undo stack follow — then let the normal paste run on a collapsed caret.
  function wholeEditorSelected(area,sel){
    const full=document.createRange(); full.selectNodeContents(area); const r=sel.getRangeAt(0);
    return r.compareBoundaryPoints(Range.START_TO_START,full)<=0&&r.compareBoundaryPoints(Range.END_TO_END,full)>=0;
  }
  addEventListener('paste',e=>{
    const area=e.target&&e.target.closest&&e.target.closest('#bodyEditor'); if(!area) return;
    const sel=getSelection(); if(!sel||!sel.rangeCount) return;
    // The paste handler repaints without recording an undo step, so Ctrl+Z jumped back past the paste.
    // An (unchanged) input event opens the editor's undo burst with the pre-paste text first.
    if(sel.isCollapsed){ area.dispatchEvent(new Event('input',{bubbles:true})); return; }
    if(!area.contains(sel.anchorNode)||!area.contains(sel.focusNode)) return;
    if(wholeEditorSelected(area,sel)||sel.toString().replace(/\u00a0/g,' ')===area.textContent.replace(/\u00a0/g,' ')) return;
    if(!document.execCommand('delete')){ sel.deleteFromDocument(); area.dispatchEvent(new Event('input',{bubbles:true})); }
  },true);


  let lintTimer=0, lintSig='';
  function clearLint(area){
    (area||document).querySelectorAll('.aew-json-err-row').forEach(r=>{ r.classList.remove('aew-json-err-row'); r.removeAttribute('title'); });
    (area||document).querySelectorAll('.aew-json-squiggle').forEach(n=>n.remove());
    document.querySelectorAll('.aew-json-lint').forEach(n=>n.remove());
  }
  function lintBody(){
    const area=document.getElementById('bodyEditor'); if(!area) return;
    const a=window.__AEW, t=a&&a.T&&a.T(), b=t&&t.req&&t.req.body;
    const lang=b&&(b.lang||'json');
    if(!b||b.mode!=='raw'||(lang!=='json'&&lang!=='xml')){ clearLint(area); lintSig=''; return; }
    const text=String(b.raw||''), err=lang==='xml'?xmlError(text):jsonError(text);
    const sig=err?err.line+':'+err.col+':'+err.message:'';
    if(!err){ clearLint(area); lintSig=''; return; }
    const row=area.querySelector(':scope > .cl[data-n="'+(err.line+1)+'"]');
    const rowOk=row&&row.querySelector('.aew-json-squiggle')&&sig===lintSig;
    if(rowOk&&document.querySelector('.aew-json-lint')) return;     // nothing changed
    clearLint(area); lintSig=sig;
    let bar=document.createElement('div'); bar.className='aew-json-lint'; bar.setAttribute('role','status');
    bar.innerHTML='<b>✕</b><span></span>';
    bar.querySelector('span').textContent='Line '+(err.line+1)+', column '+(err.col+1)+': '+err.message;
    area.insertAdjacentElement('afterend',bar);
    if(!row) return;                                                  // inside a folded block
    row.classList.add('aew-json-err-row'); row.title=(lang==='xml'?'XML error: ':'JSON error: ')+err.message;
    // underline: measure the character(s) in the row's text (the fold marker is not text)
    const nodes=[]; const w=document.createTreeWalker(row,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement&&n.parentElement.closest('.fold,.aew-json-squiggle')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
    let n; while((n=w.nextNode())) nodes.push(n);
    const at=k=>{ let acc=0; for(const x of nodes){ if(k<=acc+x.data.length) return [x,k-acc]; acc+=x.data.length; } const l=nodes[nodes.length-1]; return l?[l,l.data.length]:null; };
    const total=nodes.reduce((s2,x)=>s2+x.data.length,0);
    let start=Math.min(err.col,Math.max(0,total-1)), end=Math.min(total,start+err.len);
    if(end<=start) end=Math.min(total,start+1);
    const p1=at(start), p2=at(end); if(!p1||!p2) return;
    const rg=document.createRange(); rg.setStart(p1[0],p1[1]); rg.setEnd(p2[0],p2[1]);
    // one underline per visual line: span boundaries add empty rects, merge the rest per line
    const lines=[]; [...rg.getClientRects()].filter(r=>r.width>=1).forEach(r=>{ const l=lines.find(x=>Math.abs(x.top-r.top)<3); if(l){ l.left=Math.min(l.left,r.left); l.right=Math.max(l.right,r.right); l.bottom=Math.max(l.bottom,r.bottom); } else lines.push({left:r.left,right:r.right,top:r.top,bottom:r.bottom}); });
    lines.forEach(l=>{ l.width=l.right-l.left; });
    const rects=lines.length?lines:[...rg.getClientRects()].slice(0,1), rr=row.getBoundingClientRect();
    rects.slice(0,3).forEach(r=>{
      const sq=document.createElement('span'); sq.className='aew-json-squiggle'; sq.setAttribute('contenteditable','false'); sq.setAttribute('aria-hidden','true');
      Object.assign(sq.style,{left:(r.left-rr.left)+'px',top:(r.bottom-rr.top-3)+'px',width:Math.max(6,r.width)+'px'});
      row.appendChild(sq);
    });
  }
  function scheduleLint(){ clearTimeout(lintTimer); lintTimer=setTimeout(lintBody,350); }
  document.addEventListener('input',e=>{ if(e.target&&e.target.closest&&e.target.closest('#bodyEditor')) scheduleLint(); },true);
  document.addEventListener('keyup',e=>{ if(e.target&&e.target.closest&&e.target.closest('#bodyEditor')&&/^(Enter|Backspace|Delete)$/.test(e.key)) scheduleLint(); },true);
  onDomChange(()=>{ const area=document.getElementById('bodyEditor'); if(area&&!area.dataset.aewLint){ area.dataset.aewLint='1'; scheduleLint(); } });
  addEventListener('focusout',e=>{ if(e.target&&e.target.id==='bodyEditor') setTimeout(lintBody,60); },true);
  addEventListener('resize',scheduleLint);
  const jst=document.createElement('style');
  jst.textContent=`.code-editor .cl.aew-json-err-row{background:color-mix(in srgb,var(--err,#e5484d) 9%,transparent)}
.code-editor .cl.aew-json-err-row:before{color:var(--err,#e5484d)!important;font-weight:700}
.aew-json-squiggle{position:absolute;height:4px;pointer-events:none;user-select:none;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='6' height='4' viewBox='0 0 6 4'%3E%3Cpath d='M0 3 Q1.5 0 3 2 T6 1' fill='none' stroke='%23f2555a' stroke-width='1.1'/%3E%3C/svg%3E") repeat-x 0 0/6px 4px}
.aew-json-lint{display:flex;align-items:flex-start;gap:8px;margin:6px 0 0;padding:6px 10px;border:1px solid color-mix(in srgb,var(--err,#e5484d) 45%,transparent);border-radius:8px;background:color-mix(in srgb,var(--err,#e5484d) 9%,transparent);color:var(--fg);font:12px/1.45 var(--mono,monospace)}
.aew-json-lint b{color:var(--err,#e5484d)}`;
  (document.head||document.documentElement).appendChild(jst);

  window.AEWAppFixes = Object.assign(window.AEWAppFixes || {}, { lintBody, decorateBodyComments, toggleComment, stripJsonComments, cleanBody, jsonError, xmlError, formatJsonc });
})();
