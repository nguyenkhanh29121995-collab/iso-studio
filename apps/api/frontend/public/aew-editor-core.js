/* AEW editor core (V65) — the editor logic that used to live inside app-fixes.js, as plain functions
 * with no page access, so it can be unit-tested and reused by the request Body editor, the script
 * editors and (after the build) the core runtime:
 *
 *   commentStyle(lang) / commentLines(lines, lang)      Ctrl+/ for JSON, JS, XML, HTML, YAML, …
 *   commentRanges(text, state)                          where the // and block comments of a JSON line are
 *   formatJsonc(src, indent)                            Beautify that keeps JSON comments
 *   blankComments(src) / scanJson(src) / jsonError(src) JSON syntax check with line, column, message
 *   xmlError(src)                                        XML syntax check (browser DOMParser)
 *
 * app-fixes.js keeps only the page wiring (keys, carets, markers) and calls these.
 */
(function (root) {
  'use strict';
  if (root.AEWEditor) return;
  const stripJsonComments = src => root.AEWShared.stripJsonComments(src);

  function commentStyle(lang){
    if(/^(xml|html|markdown|md|svg)$/.test(lang)) return {open:'<!-- ',close:' -->'};
    if(/^(python|py|yaml|yml|shell|sh|bash|graphql|gql|toml|ini|text|plain)$/.test(lang)) return {open:'# ',close:''};
    return {open:'// ',close:''};                                 // js, json, jsonc, ts, java, c…
  }

  // The request Body editor is a contenteditable line list (#bodyEditor > .cl), not a textarea: edit the
  // selected rows in place and let the editor's own input handler write the body (and its undo stack).
  function commentLines(lines,lang){
    const {open,close}=commentStyle(lang), o=open.trim(), c=close.trim();
    const isCommented=l=>{ const t=l.trim(); return t.startsWith(o)&&(!c||t.endsWith(c)); };
    const body=lines.filter(l=>l.trim()), uncomment=body.length>0&&body.every(isCommented);
    const indent=Math.min(...body.map(l=>l.match(/^\s*/)[0].length).concat([Infinity]));
    const esc=x=>x.replace(/[.*+?^${}()|[\]\\/]/g,'\\$&');
    return lines.map(l=>{
      if(!l.trim()) return l;
      if(uncomment){ let r=l.replace(new RegExp('^(\\s*)'+esc(o)+' ?'),'$1'); if(c) r=r.replace(new RegExp(' ?'+esc(c)+'\\s*$'),''); return r; }
      const at=indent===Infinity?0:indent; return l.slice(0,at)+open+l.slice(at)+close;
    });
  }

  /* -------------------------------------------------- commented JSON: formatter + colours */
  // Tokenise JSON-with-comments and re-indent it, keeping every comment where it was (own line or
  // end of line). Returns null when the text is not valid JSON once the comments are removed.
  function formatJsonc(src,indentUnit){
    src=String(src==null?'':src).replace(/\r\n?/g,'\n');
    try{ JSON.parse(stripJsonComments(src)); }catch(_){ return null; }
    const IND=indentUnit||'  ';
    const toks=[]; let i=0, nl=false;
    while(i<src.length){
      const ch=src[i];
      if(ch==='\n'){ nl=true; i++; continue; }
      if(/\s/.test(ch)){ i++; continue; }
      if(ch==='"'){ let j=i+1; while(j<src.length&&src[j]!=='"'){ if(src[j]==='\\') j++; j++; } toks.push({t:'v',s:src.slice(i,j+1),nl}); nl=false; i=j+1; continue; }
      if(ch==='/'&&src[i+1]==='/'){ let j=src.indexOf('\n',i); if(j<0) j=src.length; toks.push({t:'c',s:src.slice(i,j).trimEnd(),nl,line:true}); nl=false; i=j; continue; }
      if(ch==='/'&&src[i+1]==='*'){ let j=src.indexOf('*/',i+2); j=j<0?src.length:j+2; toks.push({t:'c',s:src.slice(i,j),nl}); nl=false; i=j; continue; }
      if('{}[],:'.includes(ch)){ toks.push({t:ch,nl}); nl=false; i++; continue; }
      let j=i; while(j<src.length&&!/[\s{}\[\],:\/"]/.test(src[j])) j++;
      if(j===i) j=i+1;
      toks.push({t:'v',s:src.slice(i,j),nl}); nl=false; i=j;
    }
    let out='', depth=0;
    const pad=()=>IND.repeat(Math.max(0,depth));
    const newline=()=>{ out=out.replace(/[ \t]+$/,''); out+='\n'+pad(); };
    for(let k=0;k<toks.length;k++){
      const tk=toks[k], prev=toks[k-1], next=toks[k+1];
      if(tk.t==='c'){
        // a comment that started its own line stays on its own line; otherwise it trails the token before it
        if(tk.nl&&out.trim()){ if(!/\n\s*$/.test(out)) newline(); }
        else if(out&&!/[\s]$/.test(out)) out+=' ';
        out+=tk.s;
        if(tk.line||(next&&next.nl)) newline();
        continue;
      }
      if(tk.t==='{'||tk.t==='['){
        const close=tk.t==='{'?'}':']';
        let n=k+1; while(toks[n]&&toks[n].t==='c') n++;
        if(toks[n]&&toks[n].t===close&&n===k+1){ out+=tk.t+close; k=n; continue; }   // {} / []
        out+=tk.t; depth++; newline(); continue;
      }
      if(tk.t==='}'||tk.t===']'){ depth--; if(!/\n\s*$/.test(out)) newline(); else out=out.replace(/[ \t]*$/,pad()); out+=tk.t; continue; }
      if(tk.t===','){ out=out.replace(/\s+$/,''); out+=','; const nc=next&&next.t==='c'&&!next.nl; if(!nc) newline(); continue; }
      if(tk.t===':'){ out=out.replace(/\s+$/,''); out+=': '; continue; }
      out+=tk.s;
    }
    out=out.replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
    return out;
  }

  function commentRanges(text,state){
    const out=[]; let i=0, inStr=false;
    if(state.inBlock){ const j=text.indexOf('*/'); if(j<0){ out.push([0,text.length]); return out; } out.push([0,j+2]); i=j+2; state.inBlock=false; }
    for(;i<text.length;i++){
      const ch=text[i];
      if(inStr){ if(ch==='\\') i++; else if(ch==='"') inStr=false; continue; }
      if(ch==='"'){ inStr=true; continue; }
      if(ch==='/'&&text[i+1]==='/'){ out.push([i,text.length]); break; }
      if(ch==='/'&&text[i+1]==='*'){ const j=text.indexOf('*/',i+2); if(j<0){ out.push([i,text.length]); state.inBlock=true; break; } out.push([i,j+2]); i=j+1; }
    }
    return out;
  }

  /* -------------------------------------------------- JSON body lint (red marker at the error) */
  // Like Postman: when the raw JSON body does not parse, the line number turns red, the offending
  // character gets a red wavy underline and a message line under the editor says what is wrong
  // ("Line 5, column 3: Expected ',' or '}' …"). Comments (// and /* */) are allowed — they are
  // stripped when sending — so they never count as errors. The marker is an overlay inside the row
  // (contenteditable=false, no text), so typing, the caret and the body text are untouched.
  function blankComments(src){                       // same length & line breaks, comments → spaces
    let out='', i=0, inStr=false;
    while(i<src.length){
      const ch=src[i], nx=src[i+1];
      if(inStr){ out+=ch; if(ch==='\\'&&i+1<src.length){ out+=nx; i+=2; continue; } if(ch==='"') inStr=false; i++; continue; }
      if(ch==='"'){ inStr=true; out+=ch; i++; continue; }
      if(ch==='/'&&nx==='/'){ while(i<src.length&&src[i]!=='\n'){ out+=' '; i++; } continue; }
      if(ch==='/'&&nx==='*'){ out+='  '; i+=2; while(i<src.length&&!(src[i]==='*'&&src[i+1]==='/')){ out+=src[i]==='\n'?'\n':' '; i++; } if(i<src.length){ out+='  '; i+=2; } continue; }
      out+=ch; i++;
    }
    return out;
  }

  function jsonError(text){
    const blank=blankComments(text);
    if(!blank.trim()) return null;
    if(/^\s*\{\{[^}]+\}\}\s*$/.test(blank)) return null;          // the whole body is a {{variable}}
    // {{variables}} are substituted before sending: lint them as a JSON value of the same width
    // {{variables}} are substituted before sending: outside strings lint them as a value of the same
    // width; inside strings they are just text. (Walk the strings properly — V65: on one line,
    // '"n": {{count}}, "s": "…"' was read as a string from the colon on, and flagged.)
    let probe='', k=0;
    while(k<blank.length){
      const ch=blank[k];
      if(ch==='"'){ let e=k+1; while(e<blank.length&&blank[e]!=='"'&&blank[e]!=='\n'){ if(blank[e]==='\\') e++; e++; } probe+=blank.slice(k,e+1); k=e+1; continue; }
      if(ch==='{'&&blank[k+1]==='{'){ const e=blank.indexOf('}}',k+2); if(e>0){ probe+='0'.padEnd(e+2-k,' '); k=e+2; continue; } }
      probe+=ch; k++;
    }
    let res=scanJson(probe);
    if(res&&/\/\/|\/\*/.test(text)){
      // with comments in the body, a trailing comma left by commenting out the last line is removed on
      // send too (see cleanBody) — not an error then
      if(!scanJson(probe.replace(/,(\s*[}\]])/g,' $1'))) res=null;
    }
    if(!res) return null;
    const pos=Math.max(0,Math.min(res.pos,probe.length-1));
    const before=probe.slice(0,pos), line=(before.match(/\n/g)||[]).length, col=pos-before.lastIndexOf('\n')-1;
    return {line, col, len:Math.max(1,res.len||1), message:res.message};
  }

  // A small JSON checker that reports the exact position and a readable message (the browser's
  // JSON.parse messages vary and often carry no position at all).
  function scanJson(src){
    let i=0; const n=src.length;
    const ws=()=>{ while(i<n&&(src[i]===' '||src[i]==='\t'||src[i]==='\n'||src[i]==='\r')) i++; };
    const fail=(message,pos,len)=>{ throw {pos:pos==null?i:pos,len:len||1,message}; };
    const tokenAt=k=>{
      if(src[k]==='"'){ let j=k+1; while(j<n&&src[j]!=='"'&&src[j]!=='\n'){ if(src[j]==='\\') j++; j++; } return src.slice(k,Math.min(n,j+1)); }
      const m=/^[A-Za-z0-9_$.+-]+/.exec(src.slice(k)); return m?m[0]:(src[k]||'');
    };
    const value=()=>{
      ws(); if(i>=n) fail('Unexpected end of JSON — a value is missing', n-1);
      const c=src[i];
      if(c==='{') return object();
      if(c==='[') return array();
      if(c==='"') return string();
      if(c==='-'||(c>='0'&&c<='9')){ const m=/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(src.slice(i)); if(!m||!m[0]||m[0]==='-') fail('Invalid number',i,tokenAt(i).length); const after=src[i+m[0].length]; if(after&&/[A-Za-z0-9_.]/.test(after)) fail("Invalid number '"+tokenAt(i)+"'",i,tokenAt(i).length); i+=m[0].length; return; }
      const word=tokenAt(i);
      if(word==='true'||word==='false'||word==='null'){ i+=word.length; return; }
      if(/^[A-Za-z_$]/.test(word)) fail("Invalid value '"+word+"'"+(/^(tru|fals|nul|True|False|None|NULL|undefined)/.test(word)?' (true, false or null?)':' — strings need double quotes'),i,word.length);
      if(c==="'") fail('Strings must use double quotes (")',i,1);
      fail("Unexpected '"+c+"'",i,1);
    };
    const string=()=>{
      const start=i; i++;
      while(i<n){ const c=src[i];
        if(c==='"'){ i++; return; }
        if(c==='\n') fail('Unterminated string — missing closing "',start,Math.min(i-start,60));
        if(c==='\\'){ const e=src[i+1]; if(e==='u'){ if(!/^[0-9a-fA-F]{4}$/.test(src.slice(i+2,i+6))) fail('Invalid \\u escape',i,2); i+=6; continue; } if(!'"\\/bfnrt'.includes(e)) fail("Invalid escape '\\"+(e||'')+"'",i,2); i+=2; continue; }
        if(c<' ') fail('Control character in string',i,1);
        i++;
      }
      fail('Unterminated string — missing closing "',start,1);
    };
    const object=()=>{
      i++; ws();
      if(src[i]==='}'){ i++; return; }
      for(;;){
        ws();
        if(i>=n) fail("Unexpected end of JSON — missing '}'",n-1);
        if(src[i]==='}') fail('Trailing comma before }',lastComma,1);
        if(src[i]!=='"') fail(src[i]==="'"?'Property names must use double quotes (")':"Expected a property name in double quotes",i,tokenAt(i).length);
        string(); ws();
        if(src[i]!==':') fail("Expected ':' after the property name",i>=n?n-1:i,1);
        i++; value(); ws();
        if(src[i]===','){ lastComma=i; i++; continue; }
        if(src[i]==='}'){ i++; return; }
        if(i>=n) fail("Unexpected end of JSON — missing '}'",n-1);
        fail(src[i]==='"'?"Expected ',' between properties":"Expected ',' or '}' after the property value",i,tokenAt(i).length);
      }
    };
    const array=()=>{
      i++; ws();
      if(src[i]===']'){ i++; return; }
      for(;;){
        ws();
        if(src[i]===']') fail('Trailing comma before ]',lastComma,1);
        value(); ws();
        if(src[i]===','){ lastComma=i; i++; continue; }
        if(src[i]===']'){ i++; return; }
        if(i>=n) fail("Unexpected end of JSON — missing ']'",n-1);
        fail("Expected ',' or ']' after the array item",i,tokenAt(i).length);
      }
    };
    let lastComma=0;
    try{
      value(); ws();
      if(i<n) fail('Unexpected content after the JSON value',i,tokenAt(i).length);
      return null;
    }catch(e){ if(e&&e.message&&e.pos!=null) return e; return {pos:0,len:1,message:String(e)}; }
  }

  /* V63: XML bodies are checked too — the browser's own XML parser (DOMParser) reports the first
     error with its line and column ("Opening and ending tag mismatch: a line 2 and b"…). {{variables}}
     are text to XML, so they never count as errors; HTML is not checked (browsers accept almost anything). */
  function xmlError(text){
    if(!text.trim()) return null;
    if(/^\s*\{\{[^}]+\}\}\s*$/.test(text)) return null;
    let doc;
    try{ doc=new DOMParser().parseFromString(text.replace(/^\uFEFF/,''),'application/xml'); }catch(_){ return null; }
    const pe=doc.getElementsByTagName('parsererror')[0];
    if(!pe) return null;
    const msg=(pe.textContent||'').replace(/\s+/g,' ');
    const m=/line (\d+) at column (\d+):\s*(.*?)(?:\s*Below is a rendering.*)?$/i.exec(msg) || /line (\d+)[^\d]+(\d+)[^:]*:\s*(.*)$/i.exec(msg);
    const lines=text.split('\n');
    let line=m?Math.max(0,+m[1]-1):0, col=m?Math.max(0,+m[2]-1):0;
    if(line>=lines.length){ line=lines.length-1; col=lines[line].length; }
    // libxml reports the column AFTER the token; point at the token itself
    const L=lines[line]||''; if(col>=L.length) col=Math.max(0,L.replace(/\s+$/,'').length-1);
    let start=col; while(start>0&&!/[\s<>]/.test(L[start-1])) start--;
    const tok=/^<?\/?[^\s<>]*>?/.exec(L.slice(start)); const len=Math.max(1,tok?tok[0].length:1);
    let message=m?m[3].trim():'Invalid XML';
    message=message.replace(/^error on line.*?:\s*/i,'').replace(/\s*Below is a rendering of the page up to the first error\.?/i,'').trim()||'Invalid XML';
    // V113: one wording whatever the browser's XML parser says (newer Chromium: "Unexpected closing tag: b != a",
    // older: "Opening and ending tag mismatch: a line 2 and b")
    let mm=/^Unexpected closing tag:\s*([^\s!]+)\s*!=\s*(\S+)/i.exec(message);
    if(mm) message='Tag mismatch: </'+mm[1]+'> closes <'+mm[2]+'>';
    else if((mm=/^Opening and ending tag mismatch:\s*(\S+)\s+line\s+\d+\s+and\s+(\S+)/i.exec(message))) message='Tag mismatch: </'+mm[2]+'> closes <'+mm[1]+'>';
    return {line, col:start, len, message};
  }

  root.AEWEditor = Object.freeze({ version: 'v65', commentStyle, commentLines, commentRanges, formatJsonc, blankComments, scanJson, jsonError, xmlError });
})(typeof window !== 'undefined' ? window : globalThis);
