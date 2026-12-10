/* AEW Response Compare — side-by-side body (V12).
 *
 * The "Compare responses" dialog (History ⇄ button, Compare menu) rendered the body diff as a
 * unified top/bottom list (text) or as one "<s>before</s> → after" line per JSON path, so it was
 * hard to tell which side a line came from. The workspace runtime now delegates the Body section
 * to AEWCompare.body(field, leftBody, rightBody, state, id):
 *
 *  • Side by side (default): Base on the left, Compare on the right, both pretty-printed with line
 *    numbers, rows aligned (blank filler opposite an added/removed line), changed lines paired with
 *    the exact differing characters highlighted, unchanged runs folded to 3 lines of context
 *    (click to expand), long lines wrap inside their own column.
 *  • Changed fields (JSON only): path | Base | Compare table.
 *  • Toolbar: view switch, Sort keys (ignore key order), Show full body, ↑/↓ change navigation
 *    (also n / p keys), +/−/~ line counts.
 * Diff = Myers O((N+M)·D) on the middle after trimming the common prefix/suffix, so large bodies
 * stay fast; if the edit distance is huge it degrades to a block replace instead of freezing.
 */
(function(){
  'use strict';
  if(window.AEWCompare) return;

  const CONTEXT=3, MAX_D=2000, MAX_LINES=60000;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const VIEWS=new Map();          // id -> {field,left,right,state}

  /* ------------------------------------------------------------ formatting */
  function sortKeys(v){
    if(Array.isArray(v)) return v.map(sortKeys);
    if(v&&typeof v==='object'){ const o={}; Object.keys(v).sort().forEach(k=>{ o[k]=sortKeys(v[k]); }); return o; }
    return v;
  }
  /* Beautify whatever the response was, not only valid JSON:
   *  • JSON (BOM, XSSI prefixes like )]}' or while(1); stripped; a JSON string that itself holds
   *    JSON is decoded once more), optionally with sorted keys;
   *  • JSON that does not parse — typically a body cut off by the preview limit or by the 200,000
   *    character history cap — is re-indented token by token instead of staying one huge line;
   *  • NDJSON (one JSON value per line), XML/SOAP and HTML are indented;
   *  • anything else is shown as-is. */
  const XSSI=/^(?:\)\]\}'\s*,?\s*|while\s*\(\s*1\s*\)\s*;\s*|for\s*\(\s*;\s*;\s*\)\s*;\s*)/;
  function prettyBody(raw,sorted){
    const src=String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    const t=src.trim().replace(XSSI,'').trim();
    if(!t) return {text:src,kind:'empty',json:false};
    if(t.length>8*1024*1024) return {text:src,kind:'text',json:false};
    const c=t[0];
    if(c==='{'||c==='['||c==='"'){
      try{
        let v=JSON.parse(t), note='';
        if(typeof v==='string'){ const inner=v.trim(); if(inner[0]==='{'||inner[0]==='['){ try{ v=JSON.parse(inner); note='decoded'; }catch(_){ } } }
        if(typeof v!=='string'||note){
          if(sorted) v=sortKeys(v);
          return {text:JSON.stringify(v,null,2),kind:'json',json:true,note:note?'JSON inside a string, decoded':''};
        }
      }catch(_){ }
      if(c!=='"'){
        const nd=ndjson(t,sorted); if(nd) return nd;
        return {text:indentJsonLoose(t),kind:'json',json:true,note:'Not valid JSON (possibly truncated), formatted as-is'};
      }
    }
    if(c==='<'){ const x=indentMarkup(t); if(x) return x; }
    return {text:src,kind:'text',json:false};
  }
  function ndjson(t,sorted){
    const lines=t.split('\n').map(x=>x.trim()).filter(Boolean);
    if(lines.length<2) return null;
    const out=[];
    for(const l of lines){ try{ let v=JSON.parse(l); if(sorted) v=sortKeys(v); out.push(JSON.stringify(v,null,2)); }catch(_){ return null; } }
    return {text:out.join('\n'),kind:'ndjson',json:true,note:lines.length+' JSON lines'};
  }
  // Token-level JSON indenter: never parses, so it also works on truncated/invalid JSON. Output
  // matches JSON.stringify(v,null,2) for valid input (same ": " and 2-space indent).
  function indentJsonLoose(t){
    let out='', depth=0, i=0, inStr=false;
    const nl=()=>'\n'+'  '.repeat(Math.max(0,depth));
    const nextSig=j=>{ while(j<t.length&&/\s/.test(t[j])) j++; return t[j]; };
    while(i<t.length){
      const ch=t[i];
      if(inStr){
        out+=ch;
        if(ch==='\\'){ if(i+1<t.length) out+=t[i+1]; i+=2; continue; }
        if(ch==='"') inStr=false;
        i++; continue;
      }
      if(ch==='"'){ inStr=true; out+=ch; i++; continue; }
      if(/\s/.test(ch)){ i++; continue; }
      if(ch==='{'||ch==='['){
        const close=ch==='{'?'}':']';
        if(nextSig(i+1)===close){ out+=ch+close; i=t.indexOf(close,i+1)+1; continue; }
        depth++; out+=ch+nl(); i++; continue;
      }
      if(ch==='}'||ch===']'){ depth--; out+=nl()+ch; i++; continue; }
      if(ch===','){ out+=','+nl(); i++; continue; }
      if(ch===':'){ out+=': '; i++; continue; }
      out+=ch; i++;
    }
    return out;
  }
  const VOID=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
  const RAWTEXT=new Set(['script','style','pre','textarea']);
  function indentMarkup(t){
    // <?xml … / SOAP is XML even when it has a <Body>; HTML tags are lower-case in practice.
    const isHtml=!/^<\?xml/i.test(t)&&(/^<!doctype html|^<html[\s>]/i.test(t)||/<(?:head|body|div|span|p|table|br)[\s>\/]/.test(t.slice(0,4000)));
    const tokens=t.match(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[^>]+>|[^<]+/g);
    if(!tokens||tokens.length<2) return null;
    const lines=[]; let depth=0, i=0;
    const pad=()=>'  '.repeat(Math.max(0,depth));
    while(i<tokens.length){
      const tok=tokens[i];
      if(tok[0]!=='<'){ const txt=tok.trim(); if(txt) lines.push(pad()+txt.replace(/\s*\n\s*/g,' ')); i++; continue; }
      if(/^<\//.test(tok)){ depth--; lines.push(pad()+tok); i++; continue; }
      if(/^<[!?]/.test(tok)||/\/>$/.test(tok)){ lines.push(pad()+tok); i++; continue; }
      const name=(tok.match(/^<\s*([\w:.-]+)/)||[])[1]||'';
      const lname=name.toLowerCase();
      if(isHtml&&VOID.has(lname)){ lines.push(pad()+tok); i++; continue; }
      if(isHtml&&RAWTEXT.has(lname)){
        // keep script/style/pre contents untouched
        let j=i+1, body=''; while(j<tokens.length&&!new RegExp('^</\\s*'+lname+'\\s*>','i').test(tokens[j])){ body+=tokens[j]; j++; }
        lines.push(pad()+tok); if(body.trim()) body.replace(/^\n+|\s+$/g,'').split('\n').forEach(l=>lines.push(l)); if(j<tokens.length) lines.push(pad()+tokens[j]);
        i=j+1; continue;
      }
      // <a>short text</a> stays on one line
      const nx=tokens[i+1], cl=tokens[i+2];
      if(nx&&nx[0]!=='<'&&cl&&new RegExp('^</\\s*'+name.replace(/[.]/g,'\\.')+'\\s*>').test(cl)&&nx.trim().length<=120&&!nx.includes('\n')){
        lines.push(pad()+tok+nx.trim()+cl); i+=3; continue;
      }
      if(nx&&new RegExp('^</\\s*'+name.replace(/[.]/g,'\\.')+'\\s*>').test(nx)){ lines.push(pad()+tok+nx); i+=2; continue; }
      lines.push(pad()+tok); depth++; i++;
    }
    return {text:lines.join('\n'),kind:isHtml?'html':'xml',json:false};
  }
  const KIND_LABEL={json:'JSON',ndjson:'NDJSON',xml:'XML',html:'HTML',text:'Text',empty:'Empty'};

  /* ------------------------------------------------------------------ diff */
  // Returns ops: [{t:'=',a,b}|{t:'-',a}|{t:'+',b}] over line indices.
  function diffLines(A,B){
    let pre=0; while(pre<A.length&&pre<B.length&&A[pre]===B[pre]) pre++;
    let suf=0; while(suf<A.length-pre&&suf<B.length-pre&&A[A.length-1-suf]===B[B.length-1-suf]) suf++;
    const a=A.slice(pre,A.length-suf), b=B.slice(pre,B.length-suf);
    const mid=myers(a,b);
    const ops=[];
    for(let i=0;i<pre;i++) ops.push({t:'=',a:i,b:i});
    mid.forEach(o=>ops.push(o.t==='='?{t:'=',a:o.a+pre,b:o.b+pre}:o.t==='-'?{t:'-',a:o.a+pre}:{t:'+',b:o.b+pre}));
    for(let i=0;i<suf;i++) ops.push({t:'=',a:A.length-suf+i,b:B.length-suf+i});
    return ops;
  }
  function myers(a,b){
    const n=a.length,m=b.length;
    if(!n) return b.map((_,j)=>({t:'+',b:j}));
    if(!m) return a.map((_,i)=>({t:'-',a:i}));
    const max=n+m, off=max, v=new Int32Array(2*max+2), trace=[];
    let found=-1;
    for(let d=0;d<=max;d++){
      if(d>MAX_D){ found=-1; break; }
      trace.push(v.slice(off-d-1<0?0:off-d-1,off+d+2));
      for(let k=-d;k<=d;k+=2){
        let x=(k===-d||(k!==d&&v[off+k-1]<v[off+k+1]))?v[off+k+1]:v[off+k-1]+1;
        let y=x-k;
        while(x<n&&y<m&&a[x]===b[y]){ x++; y++; }
        v[off+k]=x;
        if(x>=n&&y>=m){ found=d; break; }
      }
      if(found>=0) break;
    }
    if(found<0){   // too different to diff cheaply: one replaced block
      return a.map((_,i)=>({t:'-',a:i})).concat(b.map((_,j)=>({t:'+',b:j})));
    }
    // backtrack
    const ops=[]; let x=n,y=m;
    for(let d=found;d>0;d--){
      const vv=trace[d], base=off-d-1<0?0:off-d-1, get=k=>vv[off+k-base];
      const k=x-y;
      const prevK=(k===-d||(k!==d&&get(k-1)<get(k+1)))?k+1:k-1;
      const prevX=get(prevK), prevY=prevX-prevK;
      while(x>prevX&&y>prevY){ ops.push({t:'=',a:x-1,b:y-1}); x--; y--; }
      if(x===prevX) ops.push({t:'+',b:y-1}); else ops.push({t:'-',a:x-1});
      x=prevX; y=prevY;
    }
    while(x>0&&y>0){ ops.push({t:'=',a:x-1,b:y-1}); x--; y--; }
    return ops.reverse();
  }
  // How alike two lines are (0..1). Same JSON key counts as the same line with a new value.
  const KEY=/^\s*"((?:[^"\\]|\\.)*)"\s*:/;
  function similar(x,y){
    if(x===y) return 1;
    const kx=KEY.exec(x), ky=KEY.exec(y);
    if(kx&&ky) return kx[1]===ky[1]&&x.search(/\S/)===y.search(/\S/)?0.95:0;
    const n=Math.max(x.length,y.length); if(!n) return 1;
    let p=0; while(p<x.length&&p<y.length&&x[p]===y[p]) p++;
    let s=0; while(s<x.length-p&&s<y.length-p&&x[x.length-1-s]===y[y.length-1-s]) s++;
    return (p+s)/n;
  }
  // Aligned rows. Inside a hunk of removed/added lines, a removed line is shown next to the added
  // line it most resembles (order-preserving DP), so a deleted field never sits beside an
  // unrelated changed field; lines without a partner get an empty cell on the other side.
  function pairHunk(A,B,del,ins){
    const n=del.length,m=ins.length;
    if(!n||!m||n*m>40000){
      const k=n&&m&&n*m>40000?Math.min(n,m):0, out=[];
      for(let j=0;j<k;j++) out.push({t:'chg',a:del[j],b:ins[j]});
      for(let j=k;j<n;j++) out.push({t:'del',a:del[j]});
      for(let j=k;j<m;j++) out.push({t:'add',b:ins[j]});
      return out;
    }
    const sim=(i,j)=>similar(A[del[i]],B[ins[j]]);
    const f=Array.from({length:n+1},()=>new Float64Array(m+1));
    for(let i=1;i<=n;i++) for(let j=1;j<=m;j++){
      const sc=sim(i-1,j-1);
      f[i][j]=Math.max(f[i-1][j],f[i][j-1],sc>=0.5?f[i-1][j-1]+sc:-1);
    }
    const pairs=[]; let i=n,j=m;
    while(i>0&&j>0){
      const sc=sim(i-1,j-1);
      if(sc>=0.5&&f[i][j]===f[i-1][j-1]+sc){ pairs.push([i-1,j-1]); i--; j--; }
      else if(f[i][j]===f[i-1][j]) i--; else j--;
    }
    pairs.reverse();
    const out=[]; let di=0,ij=0;
    pairs.concat([[n,m]]).forEach(([pi,pj])=>{
      // Leftovers between two anchors: plain-text lines are shown side by side (a rewritten line),
      // but a JSON field is never put next to a different field.
      while(di<pi&&ij<pj&&!KEY.test(A[del[di]])&&!KEY.test(B[ins[ij]])) out.push({t:'chg',a:del[di++],b:ins[ij++]});
      while(di<pi) out.push({t:'del',a:del[di++]});
      while(ij<pj) out.push({t:'add',b:ins[ij++]});
      if(pi<n&&pj<m){ out.push({t:'chg',a:del[pi],b:ins[pj]}); di++; ij++; }
    });
    return out;
  }
  function alignRows(ops,A,B){
    const rows=[]; let i=0;
    while(i<ops.length){
      const o=ops[i];
      if(o.t==='='){ rows.push({t:'same',a:o.a,b:o.b}); i++; continue; }
      const del=[], ins=[];
      while(i<ops.length&&ops[i].t!=='='){ if(ops[i].t==='-') del.push(ops[i].a); else ins.push(ops[i].b); i++; }
      pairHunk(A||[],B||[],del,ins).forEach(r=>rows.push(r));
    }
    return rows;
  }
  // Character highlight for a changed pair: common prefix/suffix stay plain, the middle is marked.
  function charPair(x,y){
    let p=0; while(p<x.length&&p<y.length&&x[p]===y[p]) p++;
    let s=0; while(s<x.length-p&&s<y.length-p&&x[x.length-1-s]===y[y.length-1-s]) s++;
    const mark=(str,cls)=>{ const mid=str.slice(p,str.length-s);
      return esc(str.slice(0,p))+(mid?`<mark class="${cls}">${esc(mid)}</mark>`:'')+esc(str.slice(str.length-s)); };
    return [mark(x,'cx-del'),mark(y,'cx-add')];
  }

  /* ------------------------------------------------------------- rendering */
  function compute(view){
    const st=view.state, sorted=!!st[view.id+'_sort'], raw=!!st[view.id+'_raw'];
    const key=(sorted?'s':'u')+(raw?'r':'p');
    if(view.cache&&view.cache.key===key) return view.cache;
    const rawOf=v=>{ const t=String(v??'').replace(/\r\n?/g,'\n'); return {text:t,kind:prettyBody(v,false).kind,json:false,raw:true}; };
    const L=raw?rawOf(view.left):prettyBody(view.left,sorted), R=raw?rawOf(view.right):prettyBody(view.right,sorted);
    let A=L.text.split('\n'), B=R.text.split('\n'), clipped=false;
    if(A.length>MAX_LINES){ A=A.slice(0,MAX_LINES); clipped=true; }
    if(B.length>MAX_LINES){ B=B.slice(0,MAX_LINES); clipped=true; }
    const rows=alignRows(diffLines(A,B),A,B);
    const c={add:0,del:0,chg:0}; rows.forEach(r=>{ if(r.t!=='same') c[r.t]++; });
    view.cache={key,A,B,rows,counts:c,json:L.json&&R.json,parseable:L.kind==='json'&&R.kind==='json'&&!L.note&&!R.note,clipped,L,R};
    return view.cache;
  }
  function sideBySide(view){
    const st=view.state, id=view.id, full=!!st[id+'_full'];
    const d=compute(view), rows=d.rows;
    if(!rows.some(r=>r.t!=='same')) return '<div class="cx-same">The bodies are identical'+(st[id+'_sort']?' when key order is ignored':'')+'.</div>';
    // which rows are visible: changes + CONTEXT around them, unless "full"
    const keep=new Uint8Array(rows.length);
    if(full) keep.fill(1);
    else rows.forEach((r,i)=>{ if(r.t!=='same') for(let j=Math.max(0,i-CONTEXT);j<=Math.min(rows.length-1,i+CONTEXT);j++) keep[j]=1; });
    const opened=st[id+'_open']||(st[id+'_open']={});
    let html='', i=0, change=0;
    while(i<rows.length){
      if(!keep[i]&&!opened[i]){
        let j=i; while(j<rows.length&&!keep[j]&&!opened[j]) j++;
        html+=`<tr class="cx-fold"><td colspan="4"><button type="button" data-cx-unfold="${i}-${j}">⋯ ${j-i} unchanged line${j-i===1?'':'s'} — show</button></td></tr>`;
        i=j; continue;
      }
      const r=rows[i];
      const la=r.a!==undefined?d.A[r.a]:null, rb=r.b!==undefined?d.B[r.b]:null;
      let lh=la==null?'':esc(la), rh=rb==null?'':esc(rb);
      if(r.t==='chg'){ [lh,rh]=charPair(la,rb); }
      const first=r.t!=='same'&&(i===0||rows[i-1].t==='same');
      html+=`<tr class="cx-${r.t}"${first?` data-cx-change="${change++}"`:''}>
        <td class="cx-ln">${r.a!==undefined?r.a+1:''}</td><td class="cx-code cx-l${la==null?' cx-gap':''}">${lh||(la==null?'':'&nbsp;')}</td>
        <td class="cx-ln">${r.b!==undefined?r.b+1:''}</td><td class="cx-code cx-r${rb==null?' cx-gap':''}">${rh||(rb==null?'':'&nbsp;')}</td></tr>`;
      i++;
    }
    return `<div class="cx-scroll"><table class="cx-table"><colgroup><col class="cx-c-ln"><col><col class="cx-c-ln"><col></colgroup>
      <thead><tr><th colspan="2">${colHead('Base',view.left,d.L,d.A.length,view.leftInfo)}</th><th colspan="2">${colHead('Compare',view.right,d.R,d.B.length,view.rightInfo)}</th></tr></thead>
      <tbody>${html}</tbody></table>${d.clipped?'<div class="cx-note">Only the first '+MAX_LINES.toLocaleString()+' lines of each body are compared.</div>':''}</div>`;
  }
  // Which request/response each column is: method + URL + when (or "Current response").
  function reqLine(src){
    if(!src) return '';
    const when=src.at?stampOf(src.at):'';
    const what=src.method||src.url?`<b style="color:var(--${String(src.method||'get').toLowerCase()},var(--fg2))">${esc(src.method||'')}</b> ${esc(src.url||'')}`
      :esc(String(src.label||'').replace(/^History · /,''));
    const tag=src.current?'<i>Current response</i>':when?`<i>${esc(when)}</i>`:'';
    return `<div class="cx-req" title="${esc((src.method||'')+' '+(src.url||src.label||''))}">${what}${tag?' · '+tag:''}</div>`;
  }
  function stampOf(iso){
    try{ return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date(iso)); }
    catch(_){ return String(iso); }
  }
  function colHead(label,raw,info,lines,src){
    const fmt=KIND_LABEL[info.kind]||'Text';
    return `${label} <em class="cx-fmt">${esc(fmt)}${info.raw?' · raw':''}</em><span>${esc(sizeOf(raw))} · ${lines} lines</span>`
      +reqLine(src)
      +(info.note?`<div class="cx-warn" title="${esc(info.note)}">${esc(info.note)}</div>`:'');
  }
  function sizeOf(s){ const n=new Blob([String(s??'')]).size; return n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB'; }
  function fmtVal(v){ return v===undefined?'':v===null?'null':JSON.stringify(v); }
  function fieldsView(view){
    const st=view.state, id=view.id, f=view.field, showAll=!!st[id+'_show'];
    const entries=(f&&f.entries)||[];
    const rows=entries.filter(e=>showAll||e.status!=='unchanged');
    const sign={added:'+',removed:'−',changed:'~',unchanged:''};
    return `<div class="cx-scroll"><table class="cx-table cx-fields"><colgroup><col style="width:28px"><col style="width:28%"><col><col></colgroup>
      <thead><tr><th></th><th>Path</th><th>Base</th><th>Compare</th></tr></thead><tbody>${rows.map(e=>{
        const cls=e.status==='added'?'add':e.status==='removed'?'del':e.status==='changed'?'chg':'same';
        let l=e.status==='added'?'':esc(fmtVal(e.before)), r=e.status==='removed'?'':esc(fmtVal(e.after));
        if(e.status==='changed') [l,r]=charPair(fmtVal(e.before),fmtVal(e.after));
        return `<tr class="cx-${cls}"><td class="cx-sign">${sign[e.status]||''}</td><td class="cx-path" title="${esc(e.path)}">${esc(e.path)}</td>
          <td class="cx-code cx-l${e.status==='added'?' cx-gap':''}">${l}</td><td class="cx-code cx-r${e.status==='removed'?' cx-gap':''}">${r}</td></tr>`;
      }).join('')||'<tr><td colspan="4" class="cx-same">All values are unchanged.</td></tr>'}</tbody></table></div>`;
  }
  function inner(view){
    const st=view.state, id=view.id;
    const d=compute(view);
    const canFields=!!(view.field&&view.field.kind==='json');
    const mode=canFields&&st[id+'_mode']==='fields'?'fields':'side';
    const c=d.counts;
    const tools=`<div class="cx-tools">
      <div class="cx-seg" role="tablist"><button type="button" data-cx-mode="side" class="mini ${mode==='side'?'on':''}">Side by side</button>${canFields?`<button type="button" data-cx-mode="fields" class="mini ${mode==='fields'?'on':''}">Changed fields</button>`:''}</div>
      ${mode==='side'?`<span class="cx-count"><i class="add">+${c.add}</i><i class="del">−${c.del}</i><i class="chg">~${c.chg}</i> lines</span>
        <span class="cx-seg cx-small"><button type="button" data-cx-raw="0" class="mini ${st[id+'_raw']?'':'on'}" title="Beautify JSON / XML / HTML">Pretty</button><button type="button" data-cx-raw="1" class="mini ${st[id+'_raw']?'on':''}" title="Exactly as received">Raw</button></span>
        ${d.parseable&&!st[id+'_raw']?`<label class="cx-check"><input type="checkbox" data-cx-opt="sort"${st[id+'_sort']?' checked':''}> Sort keys</label>`:''}
        <label class="cx-check"><input type="checkbox" data-cx-opt="full"${st[id+'_full']?' checked':''}> Show full body</label>
        <span class="cx-grow"></span>
        <button type="button" class="mini cx-nav" data-cx-nav="-1" title="Previous change (p)">↑</button><button type="button" class="mini cx-nav" data-cx-nav="1" title="Next change (n)">↓</button>`
      :`<label class="cx-check"><input type="checkbox" data-cx-opt="show"${st[id+'_show']?' checked':''}> Show unchanged</label>
        ${(view.field.entries||[]).some(e=>e.path.includes('['))?'<span class="cx-hint">Arrays are compared by position.</span>':''}`}
    </div>`;
    return tools+(mode==='fields'?fieldsView(view):sideBySide(view));
  }
  function body(field,left,right,state,id,leftInfo,rightInfo){
    injectCss();
    state=state||{};
    const key='cx'+String(id||'b');
    const prev=VIEWS.get(key);
    const same=prev&&prev.left===left&&prev.right===right&&prev.state===state;
    if(!same) delete state[key+'_open'];          // unfolded ranges belong to the previous pair
    const view=same?prev:{id:key,field,left,right,state};
    view.field=field; view.leftInfo=leftInfo||null; view.rightInfo=rightInfo||null;
    VIEWS.set(key,view);
    return `<div class="cx-body" data-cx-id="${esc(key)}">${inner(view)}</div>`;
  }
  function rerender(box){
    const view=VIEWS.get(box.dataset.cxId); if(!view) return;
    const sc=box.querySelector('.cx-scroll'), top=sc?sc.scrollTop:0;
    box.innerHTML=inner(view);
    const n=box.querySelector('.cx-scroll'); if(n) n.scrollTop=top;
  }

  /* ---------------------------------------------------------------- events */
  document.addEventListener('click',e=>{
    const t=e.target; if(!t.closest) return;
    const box=t.closest('.cx-body'); if(!box) return;
    const view=VIEWS.get(box.dataset.cxId); if(!view) return;
    const st=view.state, id=view.id;
    const mode=t.closest('[data-cx-mode]');
    if(mode){ st[id+'_mode']=mode.dataset.cxMode; rerender(box); return; }
    const rawBtn=t.closest('[data-cx-raw]');
    if(rawBtn){ st[id+'_raw']=rawBtn.dataset.cxRaw==='1'; st[id+'_open']={}; rerender(box); return; }
    const unfold=t.closest('[data-cx-unfold]');
    if(unfold){ const [a,b]=unfold.dataset.cxUnfold.split('-').map(Number); const o=st[id+'_open']||(st[id+'_open']={});
      for(let i=a;i<b;i++) o[i]=1; rerender(box); return; }
    const nav=t.closest('[data-cx-nav]');
    if(nav){ e.preventDefault(); jump(box,Number(nav.dataset.cxNav)); }
  });
  document.addEventListener('change',e=>{
    const t=e.target; if(!t.matches||!t.matches('[data-cx-opt]')) return;
    const box=t.closest('.cx-body'), view=box&&VIEWS.get(box.dataset.cxId); if(!view) return;
    view.state[view.id+'_'+t.dataset.cxOpt]=t.checked;
    if(t.dataset.cxOpt==='sort') view.state[view.id+'_open']={};
    rerender(box);
  });
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey) return;
    if(e.key!=='n'&&e.key!=='p') return;
    const tag=(e.target.tagName||'').toLowerCase(); if(tag==='input'||tag==='textarea'||e.target.isContentEditable) return;
    const box=document.querySelector('#modal .cx-body'); if(!box||!box.offsetParent) return;
    e.preventDefault(); jump(box,e.key==='n'?1:-1);
  });
  function jump(box,dir){
    const sc=box.querySelector('.cx-scroll'); if(!sc) return;
    const marks=[...box.querySelectorAll('[data-cx-change]')]; if(!marks.length) return;
    const head=(box.querySelector('.cx-table thead')||{offsetHeight:0}).offsetHeight;
    const pos=sc.scrollTop+head+2;
    let target;
    if(dir>0) target=marks.find(m=>m.offsetTop>pos+2)||marks[0];
    else target=[...marks].reverse().find(m=>m.offsetTop<pos-2)||marks[marks.length-1];
    sc.scrollTop=Math.max(0,target.offsetTop-head-8);
    marks.forEach(m=>m.classList.remove('cx-focus')); target.classList.add('cx-focus');
  }

  /* ---------------------------------------------------------------- styles */
  function injectCss(){
    if(document.getElementById('cx-style')) return;
    const css=`
#modal.diff-modal:has(.cx-body){width:min(1480px,97vw);height:min(880px,92vh)}
.cx-body{display:flex;flex-direction:column;min-height:0;gap:8px}
.cx-tools{display:flex;align-items:center;flex-wrap:wrap;gap:10px;font-size:12px;color:var(--fg2)}
.cx-seg{display:inline-flex;gap:4px}
.cx-count{display:inline-flex;gap:6px;align-items:center;color:var(--fg3)}
.cx-count i{font-style:normal;font-weight:600;font-family:var(--mono,monospace)}
.cx-count .add{color:var(--ok)}.cx-count .del{color:var(--err)}.cx-count .chg{color:var(--warn,#d9a400)}
.cx-check{display:inline-flex;align-items:center;gap:5px;cursor:pointer;user-select:none}
.cx-grow{flex:1}
.cx-hint{color:var(--fg3)}
.cx-nav{min-width:28px}
.cx-scroll{max-height:min(560px,58vh);overflow:auto;border:1px solid var(--line);border-radius:8px;background:var(--bg)}
.cx-table{width:100%;border-collapse:collapse;table-layout:fixed;font:12px/1.55 var(--mono,monospace)}
.cx-table col.cx-c-ln{width:46px}
.cx-table thead th{position:sticky;top:0;z-index:2;text-align:left;padding:6px 10px;background:var(--bg2,var(--panel));border-bottom:1px solid var(--line);font:600 11.5px/1.3 var(--sans,inherit);color:var(--fg)}
.cx-table thead th span{font-weight:400;color:var(--fg3);margin-left:6px}
.cx-fmt{font-style:normal;font:600 10px/1 var(--mono,monospace);padding:2px 5px;margin-left:6px;border-radius:4px;color:var(--accent);background:color-mix(in srgb,var(--accent) 13%,transparent)}
.cx-warn{margin-top:3px;font-weight:400;font-size:11px;color:var(--warn,#d9a400)}
.cx-req{margin-top:3px;font:400 11px/1.35 var(--mono,monospace);color:var(--fg2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cx-req b{font-weight:700}.cx-req i{font-style:normal;color:var(--fg3);font-family:var(--sans,inherit)}

.cx-table thead th+th{border-left:1px solid var(--line)}
.cx-table td{padding:0 8px;vertical-align:top;text-align:left!important;border:0}
.cx-table td.cx-ln{text-align:right!important;color:var(--fg3);user-select:none;padding-right:6px!important;background:color-mix(in srgb,var(--fg) 3%,transparent);font-size:11px}
.cx-code{white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;color:var(--fg)}
td.cx-l{border-right:1px solid var(--line)}
.cx-del td.cx-l,.cx-chg td.cx-l{background:color-mix(in srgb,var(--err) 13%,transparent)}
.cx-add td.cx-r,.cx-chg td.cx-r{background:color-mix(in srgb,var(--ok) 13%,transparent)}
.cx-del td.cx-l + td + td.cx-ln,.cx-add td.cx-ln:first-child{background:color-mix(in srgb,var(--fg) 3%,transparent)}
td.cx-gap{background:repeating-linear-gradient(135deg,transparent 0 5px,color-mix(in srgb,var(--fg) 5%,transparent) 5px 6px)!important}
mark.cx-del{background:color-mix(in srgb,var(--err) 38%,transparent);color:inherit;border-radius:2px}
mark.cx-add{background:color-mix(in srgb,var(--ok) 38%,transparent);color:inherit;border-radius:2px}
.cx-fold td{padding:0;background:color-mix(in srgb,var(--accent) 6%,transparent)}
.cx-fold button{width:100%;border:0;background:transparent;color:var(--fg3);padding:3px 10px;text-align:left;font:11px/1.4 var(--sans,inherit);cursor:pointer}
.cx-fold button:hover{color:var(--accent)}
tr.cx-focus td{box-shadow:inset 0 2px 0 var(--accent)}
.cx-fields .cx-path{color:var(--accent);overflow-wrap:anywhere}
.cx-fields td{padding:4px 8px;border-bottom:1px solid color-mix(in srgb,var(--line) 55%,transparent)}
.cx-sign{text-align:center;color:var(--fg3);font-weight:700}
.cx-fields .cx-add .cx-sign{color:var(--ok)}.cx-fields .cx-del .cx-sign{color:var(--err)}.cx-fields .cx-chg .cx-sign{color:var(--warn,#d9a400)}
.cx-fields .cx-same td{color:var(--fg3)}
.cx-same{padding:18px;text-align:center;color:var(--fg3)}
.cx-note{padding:6px 10px;color:var(--fg3);font-size:11px}
`;
    const el=document.createElement('style'); el.id='cx-style'; el.textContent=css; document.head.appendChild(el);
  }

  window.AEWCompare={version:'v12-side-by-side',body,_diff:diffLines,_align:alignRows,_pretty:prettyBody};
})();
