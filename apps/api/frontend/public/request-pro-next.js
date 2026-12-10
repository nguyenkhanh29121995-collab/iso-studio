(function(){
'use strict';
if(window.__AEW_REQUEST_NEXT_LOADED__)return;
window.__AEW_REQUEST_NEXT_LOADED__=true;
const $q=(s,r=document)=>r.querySelector(s);
const api=async(url,body,method)=>{const r=await fetch(url,{method:method||(body?'POST':'GET'),headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});const d=await r.json().catch(()=>({}));if(!r.ok||d.ok===false)throw new Error(d.error||('HTTP '+r.status));return d;};
const rawCtx=()=>window.__AEW&&window.__AEW.T?window.__AEW.T():null;
function ctx(){
  let t=rawCtx();
  if((!t||!t.req)&&window.__AEW&&window.__AEW.state){const st=window.__AEW.state;t=(st.tabs||[]).find(x=>x.id===st.active)||t;}
  return t||null;
}
function responseSnapshot(t){
  if(t&&t.res)return t.res;
  if(!t)return null;
  let arr=[];try{arr=JSON.parse(localStorage.getItem(keyFor(t))||'[]')}catch(_){ }
  const x=arr[0];return x?{status:x.status,statusText:x.statusText||'',time:x.time||0,headers:x.headers||{},text:x.text||'',finalUrl:(t.req||{}).url||''}:null;
}
function ctxWithResponse(){const t=ctx();if(!t)return null;if(t.res)return t;const r=responseSnapshot(t);return r?Object.assign({},t,{res:r}):t;}
window.__aewPmCookies=function(){var map={};String(document.cookie||'').split(';').forEach(function(p){var i=p.indexOf('=');if(i>0)map[p.slice(0,i).trim()]=decodeURIComponent(p.slice(i+1));});return {get:function(k){return map[String(k)]},has:function(k){return Object.prototype.hasOwnProperty.call(map,String(k))},toObject:function(){return Object.assign({},map)}}};
function aewHeaderList(input){var src=input||{},entries=[];if(Array.isArray(src)){src.forEach(function(h){if(!h)return;var k=h.key!=null?h.key:(h.k!=null?h.k:h.name),v=h.value!=null?h.value:h.v;if(k!=null)entries.push({key:String(k),value:v==null?'':String(v)})})}else if(typeof src==='object'){Object.keys(src).forEach(function(k){var v=src[k];(Array.isArray(v)?v:[v]).forEach(function(x){entries.push({key:String(k),value:x==null?'':String(x)})})})}function m(k){return entries.filter(function(h){return h.key.toLowerCase()===String(k).toLowerCase()})}var api={get:function(k){var a=m(k);return a.length?a[a.length-1].value:undefined},has:function(k){return m(k).length>0},all:function(){return entries.map(function(h){return{key:h.key,value:h.value}})},toObject:function(){var o={};entries.forEach(function(h){var k=h.key.toLowerCase();o[k]=o[k]===undefined?h.value:(Array.isArray(o[k])?o[k].concat(h.value):[o[k],h.value])});return o},each:function(fn){if(typeof fn==='function')entries.forEach(function(h,i){fn({key:h.key,value:h.value},i)});return api},count:function(){return entries.length},one:function(k){var a=m(k);return a.length?{key:a[a.length-1].key,value:a[a.length-1].value}:undefined}};return api}
/* Legacy shim (no callers in the current runtime). It used a SYNCHRONOUS XMLHttpRequest that froze the UI; now delegates to the runtime's async pm.sendRequest path. */window.__aewPmSendRequest=function(input,callback){var A=window.__AEW;if(!A||typeof A.pmSpec!=='function'||typeof A.sendJob!=='function'){if(typeof callback==='function')callback(new Error('Workspace runtime not ready'),null);return Promise.reject(new Error('Workspace runtime not ready'));}var p=A.pmSpec(input);p.settings={timeoutSeconds:30};return A.sendJob(p).then(function(d){if(d&&d.error)throw new Error(d.error);var res={code:d.status,status:d.statusText,responseTime:d.time,headers:d.headers||{},text:function(){return d.body||'';},json:function(){return JSON.parse(d.body||'null');}};if(typeof callback==='function')callback(null,res);return res;},function(e){if(typeof callback==='function')callback(e,null);throw e;});};

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function highlightCodeFallback(source){
  const kw=new Set(['const','let','var','function','return','if','else','for','while','do','switch','case','break','continue','try','catch','finally','throw','new','class','extends','async','await','true','false','null','undefined','typeof','instanceof','in','of','this']);
  return String(source??'').split('\n').map(line=>{
    let out='',i=0;
    while(i<line.length){
      if(line.slice(i,i+2)==='//'){out+='<span class="code-comment">'+esc(line.slice(i))+'</span>';break;}
      const ch=line[i];
      if(ch==='"'||ch==="'"||ch==='`'){
        const q=ch;let j=i+1,escaped=false;
        while(j<line.length){const c=line[j];if(!escaped&&c===q){j++;break;}escaped=!escaped&&c==='\\';if(c!=='\\')escaped=false;j++;}
        out+='<span class="code-string">'+esc(line.slice(i,j))+'</span>';i=j;continue;
      }
      const nm=line.slice(i).match(/^(?:\d+(?:\.\d+)?)/);
      if(nm){out+='<span class="code-number">'+nm[0]+'</span>';i+=nm[0].length;continue;}
      const id=line.slice(i).match(/^[A-Za-z_$][\w$]*/);
      if(id){const word=id[0],before=line.slice(0,i).trimEnd(),after=line.slice(i+word.length).trimStart();let cls='';
        if(kw.has(word))cls='code-keyword';else if(before.endsWith('.'))cls='s-property';else if(after.startsWith('('))cls='s-function';
        out+=cls?'<span class="'+cls+'">'+esc(word)+'</span>':esc(word);i+=word.length;continue;}
      out+=esc(ch);i++;
    }
    return out;
  }).join('\n');
}
const highlightCode=s=>{
  if(typeof window.__AEW_HIGHLIGHT_SNIPPET__==='function')return window.__AEW_HIGHLIGHT_SNIPPET__(String(s??''));
  return highlightCodeFallback(s);
};
function markdownFallback(source){
  const blocks=[];
  let text=String(source??'').replace(/```([\w+-]*)\s*\n?([\s\S]*?)```/g,(_,lang,code)=>{const i=blocks.length;blocks.push({lang:lang||'text',code});return '\u0000AEWCB'+i+'\u0000';});
  text=esc(text);
  const spans=[];
  text=text.replace(/`([^`\n]+)`/g,(_,c)=>{const i=spans.length;spans.push(c);return '\u0000AEWSP'+i+'\u0000';});
  text=text.replace(/^######\s+(.+)$/gm,'<h6>$1</h6>').replace(/^#####\s+(.+)$/gm,'<h5>$1</h5>').replace(/^####\s+(.+)$/gm,'<h4>$1</h4>').replace(/^###\s+(.+)$/gm,'<h4>$1</h4>').replace(/^##\s+(.+)$/gm,'<h3>$1</h3>').replace(/^#\s+(.+)$/gm,'<h3>$1</h3>');
  text=text.replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g,'<i>$1</i>').replace(/~~([^~]+)~~/g,'<del>$1</del>');
  text=text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>');
  const lines=text.split('\n'),out=[];let i=0,list=null;
  const close=()=>{if(list){out.push('</'+list+'>');list=null;}};
  const cells=l=>l.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(c=>c.trim());
  while(i<lines.length){
    const line=lines[i],sep=lines[i+1]||'';
    if(line&&line.includes('|')&&/^[\s|:-]+$/.test(sep)&&sep.includes('-')&&sep.includes('|')){
      close();const heads=cells(line),aligns=cells(sep).map(c=>c.startsWith(':')&&c.endsWith(':')?'center':c.endsWith(':')?'right':c.startsWith(':')?'left':'');
      let j=i+2,rows=[];while(j<lines.length&&lines[j].trim()&&lines[j].includes('|')){rows.push(cells(lines[j]));j++;}
      const sty=k=>aligns[k]?' style="text-align:'+aligns[k]+'"':'';
      out.push('<div class="ai-table-wrap"><table class="ai-table"><thead><tr>'+heads.map((c,k)=>'<th'+sty(k)+'>'+c+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((c,k)=>'<td'+sty(k)+'>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>');i=j;continue;
    }
    const ul=line.match(/^\s*[-*+]\s+(.+)$/),ol=line.match(/^\s*\d+[.)]\s+(.+)$/);
    if(ul||ol){const type=ul?'ul':'ol';if(list!==type){close();list=type;out.push('<'+type+'>');}out.push('<li>'+(ul||ol)[1]+'</li>');i++;continue;}
    close();
    if(/^\s*&gt;\s?/.test(line)){out.push('<blockquote>'+line.replace(/^\s*&gt;\s?/,'')+'</blockquote>');i++;continue;}
    if(/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)){out.push('<hr>');i++;continue;}
    if(/^\u0000AEWCB\d+\u0000$/.test(line.trim())||/^<h[3-6]>/.test(line.trim())||/^<div class="ai-table-wrap">/.test(line.trim()))out.push(line.trim());
    else if(line.trim())out.push('<p>'+line+'</p>');
    i++;
  }
  close();
  let html=out.join('');
  html=html.replace(/\u0000AEWSP(\d+)\u0000/g,(_,i)=>'<code class="ai-inline-code">'+spans[Number(i)]+'</code>');
  html=html.replace(/\u0000AEWCB(\d+)\u0000/g,(_,i)=>{const b=blocks[Number(i)];return '<div class="ai-code"><div class="ai-code-head"><span class="ai-code-lang">'+esc(b.lang)+'</span></div><pre class="ai-code-body"><code>'+(/^(js|javascript|ts|typescript|jsx|tsx)$/i.test(b.lang)?highlightTests(b.code.replace(/\n$/,'')):highlightCode(b.code.replace(/\n$/,'')))+'</code></pre></div>';});
  return html;
}
const renderMarkdown=s=>typeof window.__AEW_RENDER_MARKDOWN__==='function'?window.__AEW_RENDER_MARKDOWN__(String(s??'')):markdownFallback(s);
/* ===================== V39 AI Test dock =====================
   Split view inside the response pane: response stays on the left, the generated
   tests (editable, highlighted, runnable) on the right. Replaces the V36 modal. */
const TK_KW=new Set(['const','let','var','function','return','if','else','for','while','do','switch','case','break','continue','try','catch','finally','throw','new','class','extends','async','await','typeof','instanceof','in','of','this','delete','void','yield']);
const TK_LIT=new Set(['true','false','null','undefined','NaN','Infinity']);
const TK_CHAIN=new Set(['to','be','been','is','that','which','and','has','have','with','at','of','same','but','does','still','also','deep','nested','own','ordered','any','all','itself']);
const TK_PM_API=new Set(['response','request','environment','variables','collectionVariables','globals','cookies','iterationData','info','expect','test','sendRequest','json','text','headers','get','set','has','unset','clear','toObject','code','status','responseTime','responseSize','reason','url','body','method','execution','setNextRequest','skipRequest']);
const TK_TITLE_FN=new Set(['test','it','describe']);
/* Tokenise JavaScript test code into semantic classes. Returns {html, error}.
   error = {line, message} for the first unbalanced bracket (cheap, catches truncated AI output). */
function tokenizeTests(src){
  src=String(src??'');
  const out=[];let i=0,line=1;const n=src.length;
  const stack=[];let error=null;
  let prevSig='';           // previous significant token text
  let prevSigType='';       // previous significant token type
  let afterDot=false,chainRoot='',assertDepth=-1,titleNext=false,depth=0;
  const push=(cls,text)=>{out.push(cls?'<span class="'+cls+'">'+esc(text)+'</span>':esc(text));};
  const nextNonSpace=k=>{while(k<n&&/[ \t]/.test(src[k]))k++;return src[k]||'';};
  while(i<n){
    const ch=src[i],two=src.slice(i,i+2);
    if(ch==='\n'){out.push('\n');line++;i++;continue;}
    if(ch===' '||ch==='\t'||ch==='\r'){let j=i;while(j<n&&(src[j]===' '||src[j]==='\t'||src[j]==='\r'))j++;out.push(src.slice(i,j));i=j;continue;}
    if(two==='//'){let j=src.indexOf('\n',i);if(j<0)j=n;push('tk-comment',src.slice(i,j));i=j;continue;}
    if(two==='/*'){let j=src.indexOf('*/',i+2);j=j<0?n:j+2;const t=src.slice(i,j);line+=(t.match(/\n/g)||[]).length;
      t.split('\n').forEach((part,k)=>{if(k)out.push('\n');if(part)push('tk-comment',part);});i=j;continue;}
    if(ch==='"'||ch==="'"||ch==='`'){
      let j=i+1;while(j<n){const c=src[j];if(c==='\\'){j+=2;continue;}if(c===ch){j++;break;}if(c==='\n'&&ch!=='`')break;j++;}
      const t=src.slice(i,j),cls=titleNext?'tk-title':'tk-str';line+=(t.match(/\n/g)||[]).length;
      t.split('\n').forEach((part,k)=>{if(k)out.push('\n');if(part)push(cls,part);});
      titleNext=false;prevSig=t;prevSigType='str';afterDot=false;i=j;continue;}
    if(ch==='/'&&(!prevSig||/[(,=:[!&|?{};]$/.test(prevSig)||prevSigType==='kw')){
      let j=i+1,inClass=false;while(j<n&&src[j]!=='\n'){const c=src[j];if(c==='\\'){j+=2;continue;}if(c==='[')inClass=true;else if(c===']')inClass=false;else if(c==='/'&&!inClass){j++;break;}j++;}
      while(j<n&&/[a-z]/i.test(src[j]))j++;push('tk-str',src.slice(i,j));prevSig='/re/';prevSigType='str';i=j;continue;}
    const num=src.slice(i).match(/^(?:0[xX][\da-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/);
    if(num&&!(afterDot)){push('tk-num',num[0]);i+=num[0].length;prevSig=num[0];prevSigType='num';titleNext=false;continue;}
    const id=src.slice(i).match(/^[A-Za-z_$][\w$]*/);
    if(id){
      const w=id[0],callNext=nextNonSpace(i+w.length)==='(';let cls='tk-var';
      if(afterDot){
        if(assertDepth>=0&&depth===assertDepth){cls=w==='not'?'tk-not':TK_CHAIN.has(w)?'tk-chain':'tk-assert';}
        else if(w==='to'||w==='not'){assertDepth=depth;cls=w==='not'?'tk-not':'tk-chain';}
        else if(chainRoot==='pm'&&TK_PM_API.has(w))cls='tk-pm';
        else cls=callNext?'tk-fn':'tk-field';
      }else if(TK_KW.has(w))cls='tk-kw';
      else if(TK_LIT.has(w))cls='tk-lit';
      else if(w==='pm'){cls='tk-pm';chainRoot='pm';}
      else{chainRoot=w;cls=callNext?'tk-fn':'tk-var';}
      titleNext=callNext&&TK_TITLE_FN.has(w)&&(afterDot?chainRoot==='pm'||!chainRoot:true);
      push(cls,w);afterDot=false;prevSig=w;prevSigType=cls==='tk-kw'?'kw':'id';i+=w.length;continue;}
    if(ch==='.'&&src[i+1]!=='.'){push('tk-punc','.');afterDot=true;i++;continue;}
    if('([{'.includes(ch)){stack.push({ch,line});depth++;push('tk-punc',ch);prevSig=ch;prevSigType='punc';if(ch!=='(')titleNext=false;i++;continue;}
    if(')]}'.includes(ch)){
      const want={')':'(',']':'[','}':'{'}[ch],top=stack.pop();
      if(!error&&(!top||top.ch!==want))error={line,message:top?`'${ch}' does not match '${top.ch}' opened on line ${top.line}`:`Unexpected '${ch}'`};
      depth=Math.max(0,depth-1);if(assertDepth>depth)assertDepth=-1;
      push('tk-punc',ch);prevSig=ch;prevSigType='punc';afterDot=false;i++;
      if(src[i]!=='.'&&nextNonSpace(i)!=='.'&&depth===0)chainRoot='';continue;}
    if(ch===';'||ch===','){push('tk-punc',ch);if(ch===';'){assertDepth=-1;chainRoot='';}prevSig=ch;prevSigType='punc';afterDot=false;if(ch===';')titleNext=false;i++;continue;}
    const op=src.slice(i).match(/^(?:=>|===|!==|==|!=|<=|>=|&&|\|\||\?\?|\+\+|--|[=+\-*/%<>!?:&|^~])/);
    if(op){push(op[0]==='=>'?'tk-kw':'tk-op',op[0]);prevSig=op[0];prevSigType='op';afterDot=false;i+=op[0].length;continue;}
    push('',ch);prevSig=ch;i++;
  }
  if(!error&&stack.length){const top=stack[stack.length-1];error={line:top.line,message:`'${top.ch}' opened on line ${top.line} is never closed`};}
  return {html:out.join(''),error};
}
function highlightTests(src){return tokenizeTests(src).html;}
/* Split code into top-level statements (keeps leading comments with the statement that follows). */
function splitStatements(code){
  const s=String(code||''),parts=[];let depth=0,start=0,i=0,q='';
  while(i<s.length){
    const c=s[i];
    if(q){if(c==='\\'){i+=2;continue;}if(c===q)q='';i++;continue;}
    if(c==='"'||c==="'"||c==='`'){q=c;i++;continue;}
    if(c==='/'&&s[i+1]==='/'){const e=s.indexOf('\n',i);i=e<0?s.length:e;continue;}
    if(c==='/'&&s[i+1]==='*'){const e=s.indexOf('*/',i+2);i=e<0?s.length:e+2;continue;}
    if('([{'.includes(c))depth++;
    else if(')]}'.includes(c))depth=Math.max(0,depth-1);
    else if(depth===0&&c===';'){parts.push(s.slice(start,i+1));start=i+1;}
    else if(depth===0&&c==='\n'){
      const before=s.slice(start,i).trim(),after=s.slice(i+1).trimStart();
      if(before&&!/^\/\//.test(before.split('\n').pop().trim())&&/[)}\]\w"'`]$/.test(before)&&!/^[.?:+\-*/&|=,)]/.test(after)){parts.push(s.slice(start,i+1));start=i+1;}
    }
    i++;
  }
  if(s.slice(start).trim())parts.push(s.slice(start));
  return parts.map(p=>p.replace(/^\n+/,'')).filter(p=>p.trim());
}
const TEST_TITLE_RX=/pm\.test\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/;
const DECL_RX=/^\s*(?:(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/)\s*)*(?:const|let|var)\s+([A-Za-z_$][\w$]*)/;
function testTitles(code){const out=new Set();const rx=new RegExp(TEST_TITLE_RX.source,'g');let m;while((m=rx.exec(String(code||''))))out.add(m[2]);return out;}
function topDecls(code){const out=new Set();for(const st of splitStatements(code)){const m=st.match(DECL_RX);if(m)out.add(m[1]);}return out;}
/* Returns {ok, code, message, line} after checking brackets, blocked APIs and JS syntax. */
function validateTestScript(code){
  const tk=tokenizeTests(code);
  if(tk.error)return {ok:false,line:tk.error.line,message:'Line '+tk.error.line+': '+tk.error.message};
  try{const sb=window.__AEW_SCRIPT_SANDBOX__;if(sb&&sb.validateCode)sb.validateCode(code);}catch(e){return {ok:false,message:e.message};}
  try{const AF=Object.getPrototypeOf(async function(){}).constructor;new AF('pm','postman','xml2Json','console',String(code||''));}   /* V103: scripts run as async functions — top-level await is valid */catch(e){return {ok:false,message:'Syntax error: '+e.message};}
  return {ok:true};
}
function mergeTests(existing,generated){
  const titles=testTitles(existing),decls=topDecls(existing),kept=[],skipped=[];
  for(const st of splitStatements(generated)){
    const t=st.match(TEST_TITLE_RX),d=st.match(DECL_RX);
    if(t&&titles.has(t[2])){skipped.push('test "'+t[2]+'"');continue;}
    if(d&&decls.has(d[1])){skipped.push('declaration '+d[1]);continue;}
    kept.push(st.replace(/\s+$/,''));
  }
  const base=String(existing||'').replace(/\s+$/,'');
  const add=kept.join('\n');
  return {code:base&&add?base+'\n\n'+add:(base||add),added:kept.filter(s=>TEST_TITLE_RX.test(s)).length,addedAny:kept.length>0,skipped};
}
function tabKey(t){return t?String(t.id||t.savedId||(t.req&&t.req.url)||''):'';}
function responseSig(t){const r=t&&t.res;return r?[r.status,r.time,(r.text||'').length,(r.text||'').slice(0,64)].join('|'):'';}
function envMapForPreview(){try{const st=window.__AEW&&window.__AEW.state;const arr=(st&&st.envs&&st.envs[st.env])||[];const m={};arr.forEach(x=>{if(x&&x.k&&x.on!==false)m[x.k]=x.v;});return m;}catch(_){return {};}}
const dock={el:null,pane:null,key:'',cache:new Map(),seq:0,runSeq:0,timer:0,lastSig:'',collapsedTool:''};
function dockOpen(){return !!(dock.el&&dock.el.isConnected);}
function dockStatus(kind,text){const s=dock.el&&dock.el.querySelector('#aewDockStatus');if(!s)return;s.className='aew-dock-status'+(kind?' '+kind:'');s.textContent=text||'';s.hidden=!text;}
function dockSetBusy(b){if(!dock.el)return;dock.el.classList.toggle('busy',!!b);dock.el.querySelectorAll('[data-panel="tests"] [data-dock-act]').forEach(x=>{x.disabled=!!b;});}
function dockEditor(){return dock.el&&dock.el.querySelector('#aewGeneratedTests');}
function dockPaint(){
  const ta=dockEditor();if(!ta)return;const code=ta.value,tk=tokenizeTests(code);
  dock.el.querySelector('.aew-generated-highlight code').innerHTML=tk.html+(code.endsWith('\n')?'\n ':'');
  const lines=code.split('\n').length,g=dock.el.querySelector('.aew-dock-gutter');
  let h='';for(let k=1;k<=lines;k++)h+='<div'+(tk.error&&tk.error.line===k?' class="err"':'')+'>'+k+'</div>';g.innerHTML=h;
  const c=dock.cache.get(dock.key);if(c)c.code=code;
  const count=testTitles(code).size,cnt=dock.el.querySelector('#aewDockCount');if(cnt)cnt.textContent=count?String(count):'';cnt.title=count?count+' test'+(count>1?'s':''):'';
  if(tk.error)dockStatus('error','Line '+tk.error.line+': '+tk.error.message);else if(dock.el.querySelector('#aewDockStatus.error'))dockStatus('','');
}
function dockSync(){const ta=dockEditor();if(!ta)return;const hl=dock.el.querySelector('.aew-generated-highlight'),g=dock.el.querySelector('.aew-dock-gutter');hl.scrollTop=ta.scrollTop;hl.scrollLeft=ta.scrollLeft;g.scrollTop=ta.scrollTop;}
function dockSetCode(code){const ta=dockEditor();if(!ta)return;ta.value=String(code||'');ta.scrollTop=0;dockPaint();dockSync();}
function dockResults(res){
  const box=dock.el&&dock.el.querySelector('#aewDockResults');if(!box)return;
  if(!res){box.hidden=true;box.innerHTML='';return;}
  const tests=res.tests||[],pass=tests.filter(x=>x.ok).length,fail=tests.length-pass;
  box.hidden=false;const showAll=box.dataset.expanded==='1';
  const rows=tests.filter(x=>showAll||!x.ok);
  box.innerHTML='<button type="button" class="aew-dock-summary" data-dock-act="toggle-results" aria-expanded="'+showAll+'"><span class="'+(fail||res.error?'bad':'good')+'">'+pass+' passed'+(fail?' · '+fail+' failed':'')+'</span><span class="aew-dock-hint">against the current response</span><span class="aew-dock-more">'+(showAll?'Hide passed':'Show all')+'</span></button>'
    +(res.error?'<div class="aew-dock-row bad"><i>✗</i><b>Script error</b><span>'+esc(res.error)+'</span></div>':'')
    +rows.map(x=>'<div class="aew-dock-row '+(x.ok?'good':'bad')+'"><i>'+(x.ok?'✓':'✗')+'</i><b>'+esc(x.name)+'</b>'+(x.ok?'':'<span>'+esc(x.msg||x.error||'')+'</span>')+'</div>').join('');
  box._last=res;
}
async function dockRun(){
  const ta=dockEditor(),t=ctxWithResponse();if(!ta||!t||!t.res)return;
  dock.lastSig=responseSig(t);
  const code=ta.value,v=validateTestScript(code);
  if(!v.ok){dockStatus('error',v.message);dockResults(null);return;}
  const sb=window.__AEW_SCRIPT_SANDBOX__;if(!sb||!sb.run){dockStatus('info','Script sandbox is not available; tests can still be appended.');return;}
  const seq=++dock.runSeq,r=t.res,hdrs={};(t.req.headers||[]).forEach(h=>{if(h&&h.k&&h.on!==false)hdrs[h.k]=String(h.v||'');});
  dockStatus('info','Running tests…');
  try{
    const res=await sb.run({code,timeoutMs:3000,maxRequests:0,context:{request:JSON.parse(JSON.stringify(t.req)),response:r,
      requestBody:t.req.body&&typeof t.req.body.raw==='string'?t.req.body.raw:'',requestHeaders:hdrs,responseBody:typeof r.text==='string'?r.text:'',
      responseCode:r.status,responseHeaders:r.headers||{},responseTime:r.time||0,variables:{},environment:envMapForPreview(),collectionVariables:{},
      cookies:window.__aewPmCookies?window.__aewPmCookies().toObject():{}}});
    if(seq!==dock.runSeq||!dockOpen())return;
    dockStatus('','');dockResults(res);dock.lastSig=responseSig(t);
    const c=dock.cache.get(dock.key);if(c)c.results=res;
  }catch(e){if(seq===dock.runSeq){dockStatus('error',e.message||String(e));dockResults(null);}}
}
async function dockGenerate(){
  const t=ctxWithResponse();if(!dock.el)return;
  if(!t||!t.res){dockSetCode('');dockResults(null);dockStatus('info','Send the request first; tests are generated from its response.');return;}
  const seq=++dock.seq,key=dock.key;dockSetBusy(true);dockResults(null);dockStatus('info','Generating tests from the current response…');
  try{
    const text=await aiAsk('Generate ONLY JavaScript Postman-style tests using pm.test and pm.expect. Use pm.response.code/json/text/headers. Prefer 4-8 useful assertions based strictly on the supplied response. Declare shared variables once at top level. Do not include markdown explanations.',JSON.stringify(requestContext(t)));
    if(seq!==dock.seq||key!==dock.key||!dockOpen())return;
    const code=extractCode(text);dock.cache.set(key,{code,results:null});dockSetCode(code);dockStatus('','');dockSetBusy(false);dockRun();
  }catch(e){if(seq===dock.seq){dockSetBusy(false);dockStatus('error',e.message||String(e));}}
}
function dockLoadForCurrentTab(){
  const t=ctx();dock.key=tabKey(t);dock.testsKey=dock.key;
  const c=dock.cache.get(dock.key);
  if(c){dockSetCode(c.code);dockResults(c.results);dockStatus('info','Draft restored. Regenerate to start over.');const tr=ctxWithResponse();if(responseSig(tr)!==dock.lastSig)dockRun();}
  else dockGenerate();
}
async function dockApply(mode){
  const ta=dockEditor(),owner=ctx();if(!ta||!owner||!owner.req)return;
  const generated=ta.value.trim();if(!generated){dockStatus('error','Nothing to add.');return;}
  const v0=validateTestScript(generated);if(!v0.ok){dockStatus('error',v0.message);return;}
  let finalCode,msg;
  if(mode==='replace'){finalCode=generated;msg='Replaced Post-response tests with '+testTitles(generated).size+' test(s).';}
  else{const m=mergeTests(owner.req.tests||'',generated);
    if(!m.addedAny){dockStatus('info','Nothing new to add: every test is already in Post-response.');return;}
    finalCode=m.code;msg='Added '+m.added+' test(s) to Post-response'+(m.skipped.length?' · skipped '+m.skipped.length+' already present ('+m.skipped.slice(0,3).join(', ')+(m.skipped.length>3?', …':'')+')':'')+'.';}
  const v=validateTestScript(finalCode);if(!v.ok){dockStatus('error','The combined Post-response script would not run: '+v.message);return;}
  const live=owner;live.req.tests=finalCode;live.dirty=true;
  const openScripts=()=>{const s=$q('#reqTabs [data-rt="scripts"]');if(s)s.click();setTimeout(()=>{const p=$q('[data-script="post"]');if(p&&!p.classList.contains('active'))p.click();
    setTimeout(()=>{const x=$q('#testScript');if(x){x.value=live.req.tests;x.dispatchEvent(new Event('input',{bubbles:true}));}},30);},30);};
  openScripts();dockStatus('ok',msg);
}
function dockHeaderSub(){
  const sub=dock.el&&dock.el.querySelector('#aewDockSub');if(!sub)return;const t=ctx(),r=t&&t.req;
  sub.textContent=r?((r.method||'GET')+' '+String(r.url||'').replace(/^https?:\/\/[^/]+/,'')):'';sub.title=r?r.url||'':'';
}
/* ---------- AI Debug panel ---------- */
const DEBUG_PROMPT='You are an API debugging assistant. Diagnose concrete causes from the supplied request/response. Prioritize protocol, authentication, validation, schema, headers, payload and backend clues. Do not invent unseen facts. Return concise Markdown with: Findings, Likely causes, Checks, Suggested fix.';
function debugStatus(kind,text){const s=dock.el&&dock.el.querySelector('#aewDebugStatus');if(!s)return;s.className='aew-dock-status'+(kind?' '+kind:'');s.textContent=text||'';s.hidden=!text;}
function debugLoad(){
  const out=dock.el.querySelector('#aewAiDebugOut'),t=ctxWithResponse(),key=tabKey(ctx());dock.debugKey=key;
  if(!t||!t.res){out.innerHTML='';debugStatus('info','Send the request first; the analysis uses its response.');return;}
  const c=dock.debugCache.get(key);
  if(c){out.innerHTML=renderMarkdown(c.text);debugStatus(c.sig===responseSig(t)?'':'info',c.sig===responseSig(t)?'':'The response changed since this analysis. Re-analyze to update it.');return;}
  debugGenerate();
}
async function debugGenerate(){
  const t=ctxWithResponse(),out=dock.el&&dock.el.querySelector('#aewAiDebugOut');if(!out)return;
  if(!t||!t.res){debugLoad();return;}
  const seq=++dock.debugSeq,key=tabKey(ctx()),sig=responseSig(t);
  dock.el.classList.add('debug-busy');out.innerHTML='';debugStatus('info','Analyzing request and response…');
  try{
    const text=await aiAsk(DEBUG_PROMPT,JSON.stringify(requestContext(t)));
    if(seq!==dock.debugSeq||!dockOpen())return;
    dock.debugCache.set(key,{text,sig});if(dock.debugKey===key){out.innerHTML=renderMarkdown(text);debugStatus('','');}
  }catch(e){if(seq===dock.debugSeq)debugStatus('error',e.message||String(e));}
  finally{if(seq===dock.debugSeq&&dock.el)dock.el.classList.remove('debug-busy');}
}
/* ---------- Diff panel ---------- */
function diffValue(v){if(v===undefined)return '<span class="aew-diff-none">—</span>';return '<code>'+esc(JSON.stringify(v))+'</code>';}
function diffRender(){
  const out=dock.el&&dock.el.querySelector('#aewDiffOut');if(!out)return;const t=ctx();
  dock.diffSig=responseSig(ctxWithResponse());
  if(!t||!t.res){out.innerHTML='<div class="aew-dock-empty">Send the request first.</div>';return;}
  let arr=[];try{arr=JSON.parse(localStorage.getItem(keyFor(t))||'[]');}catch(_){}
  if(arr.length<2){out.innerHTML='<div class="aew-dock-empty">No earlier response to compare yet. Send this request again and the differences appear here.</div>';return;}
  const cur=arr[0],prev=arr[1],changes=jsonDiff(parseMaybe(prev.text),parseMaybe(cur.text));
  const truncated=[cur,prev].some(x=>x&&x.truncated);
  const count=k=>changes.filter(x=>x.kind===k).length;
  const chips=['changed','added','removed','type'].filter(k=>count(k)).map(k=>'<span class="aew-diff-kind '+k+'">'+count(k)+' '+k+'</span>').join('');
  const head='<div class="aew-diff-summary"><b>'+esc(prev.status)+' → '+esc(cur.status)+'</b><span>'+(changes.length?changes.length+' change'+(changes.length>1?'s':''):'No differences')+'</span>'+chips+(truncated?'<span class="aew-diff-kind changed" title="Only the first 256 KB of a large body is kept, so deep differences may be missing">body truncated</span>':'')+'<span class="aew-diff-at" title="'+esc(prev.at||'')+'">vs previous · '+esc((()=>{const d=new Date(prev.at);return isNaN(d)?String(prev.at||''):d.toLocaleString();})())+'</span></div>';
  if(!changes.length){out.innerHTML=head+'<div class="aew-dock-empty">The body is identical to the previous response.</div>';return;}
  const rows=changes.slice(0,500).map(x=>'<tr class="'+x.kind+'"><td class="aew-diff-path">'+esc(x.path)+'</td><td><span class="aew-diff-kind '+x.kind+'">'+esc(x.kind)+'</span></td><td class="before">'+diffValue(x.before)+'</td><td class="after">'+diffValue(x.after)+'</td></tr>').join('');
  out.innerHTML=head+'<div class="aew-diff-table-wrap"><table class="aew-diff-table"><thead><tr><th>Path</th><th>Kind</th><th>Before</th><th>After</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+(changes.length>500?'<div class="aew-dock-empty">Showing the first 500 of '+changes.length+' changes.</div>':'');
}
/* ---------- dock shell ---------- */
const DOCK_TOOLS={tests:'#aewAiTests',debug:'#aewAiDebug',diff:'#aewDiffBtn'};
function dockMarkButtons(){
  for(const [tool,sel] of Object.entries(DOCK_TOOLS)){const b=$q(sel);if(!b)continue;const on=dockOpen()&&dock.tool===tool&&!(dock.pane&&dock.pane.classList.contains('aew-show-res'));
    b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));}
}
function dockSelect(tool){
  if(!dockOpen())return;dock.tool=tool;
  dock.el.querySelectorAll('[data-panel]').forEach(p=>{p.hidden=p.dataset.panel!==tool;});
  dock.el.querySelectorAll('[data-tool]').forEach(b=>{const on=b.dataset.tool===tool;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;});
  dock.el.setAttribute('aria-label',{tests:'AI tests',debug:'AI debug',diff:'Response diff'}[tool]);
  if(dock.pane)dock.pane.classList.remove('aew-show-res');
  dockHeaderSub();dockMarkButtons();
  if(tool==='tests'){if(dock.testsKey!==tabKey(ctx()))dockLoadForCurrentTab();const ta=dockEditor();if(ta)ta.focus();}
  else if(tool==='debug'){if(dock.debugKey!==tabKey(ctx()))debugLoad();dock.el.querySelector('section[data-panel="debug"]').focus();}
  else{diffRender();dock.el.querySelector('section[data-panel="diff"]').focus();}
}
function dockLayout(){
  if(!dock.pane)return;const w=dock.pane.clientWidth,narrow=w<720;dock.pane.classList.toggle('aew-split-narrow',narrow);
  /* Too narrow for side-by-side: the dock and the response share the area and the user switches between them. */
  if(!narrow)dock.pane.classList.remove('aew-show-res');
  const sw=dock.el&&dock.el.querySelector('[data-dock-act="show-response"]');if(sw)sw.hidden=!narrow;
  /* A dock shorter than ~240px is unusable: give the response area more room while the dock is open (never persisted). */
  const main=$q('.main');
  if(main&&dock.el&&!main.classList.contains('aew-dock-max')&&!main.classList.contains('aew-row-resizing')&&!main.classList.contains('aew-dock-user-sized')&&dock.el.getBoundingClientRect().height<240){main.classList.add('aew-dock-max');dock.autoMax=true;
    const ex=dock.el.querySelector('[data-dock-act="expand"]');if(ex)ex.setAttribute('aria-pressed','true');}
  let px=Number(localStorage.getItem('aew:test-dock-width')||0);if(!px||px<280)px=Math.round(w*.46);
  px=Math.max(280,Math.min(px,w-280));dock.pane.style.setProperty('--aew-dock-w',px+'px');
}
function dockTeardown(preserveSelection,focusToolbar){
  if(!dockOpen())return;const tool=dock.tool;
  if(preserveSelection)dock.collapsedTool=tool;else dock.collapsedTool='';
  dock.el.remove();const sp=$q('#aewDockSplitter');if(sp)sp.remove();
  if(dock.pane){dock.pane.classList.remove('aew-split','aew-split-narrow','aew-show-res');dock.pane.style.removeProperty('--aew-dock-w');dockReleaseResponseStack(dock.pane);}
  const main=$q('.main');if(main)main.classList.remove('aew-dock-max','aew-dock-user-sized','aew-row-resizing');dock.autoMax=false;
  clearInterval(dock.timer);dockMarkButtons();
  if(focusToolbar){const b=$q(DOCK_TOOLS[tool]||'#aewAiTests');if(b)b.focus();}
  dock.seq++;dock.runSeq++;dock.debugSeq++;dock.testsKey='';dock.debugKey='';
}
function dockCollapse(){dockTeardown(true,false);}
function dockClose(){dockTeardown(false,true);}
function dockKeydown(e){
  const ta=dockEditor();
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dockClose();return;}
  const tab=e.target.closest&&e.target.closest('[role="tab"]');
  if(tab&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){e.preventDefault();const tabs=[...dock.el.querySelectorAll('[role="tab"]')],i=tabs.indexOf(tab),n=tabs[(i+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length];dockSelect(n.dataset.tool);n.focus();return;}
  if(e.target!==ta)return;
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();dockRun();return;}
  if(e.key==='Tab'){
    e.preventDefault();const s=ta.selectionStart,en=ta.selectionEnd,v=ta.value;
    if(s===en&&!e.shiftKey){ta.setRangeText('  ',s,en,'end');}
    else{const ls=v.lastIndexOf('\n',s-1)+1,block=v.slice(ls,en),lines=block.split('\n');
      const nb=lines.map(l=>e.shiftKey?l.replace(/^ {1,2}/,''):'  '+l).join('\n');ta.setRangeText(nb,ls,en,'select');}
    ta.dispatchEvent(new Event('input'));return;}
  if(e.key==='Enter'&&!e.shiftKey&&!e.altKey){
    const s=ta.selectionStart,v=ta.value,ls=v.lastIndexOf('\n',s-1)+1,ind=(v.slice(ls,s).match(/^\s*/)||[''])[0],extra=/[{([]\s*$/.test(v.slice(ls,s))?'  ':'';
    e.preventDefault();ta.setRangeText('\n'+ind+extra,s,ta.selectionEnd,'end');ta.dispatchEvent(new Event('input'));}
}
function dockStartResize(e){
  if(!dock.pane)return;e.preventDefault();const sp=e.currentTarget;sp.setPointerCapture(e.pointerId);
  const rect=dock.pane.getBoundingClientRect();
  const move=ev=>{const px=Math.max(280,Math.min(rect.right-ev.clientX,rect.width-280));dock.pane.style.setProperty('--aew-dock-w',px+'px');localStorage.setItem('aew:test-dock-width',String(Math.round(px)));};
  const up=()=>{sp.removeEventListener('pointermove',move);sp.removeEventListener('pointerup',up);};
  sp.addEventListener('pointermove',move);sp.addEventListener('pointerup',up);
}
function dockEnsureResponseStack(pane){
  let stack=$q('#aewResponseStack',pane);if(stack)return stack;
  const res=$q('#resPanel',pane),saved=$q('#savedResPanel',pane);
  if(!res&&!saved)return null;
  stack=document.createElement('div');stack.id='aewResponseStack';stack.className='aew-response-stack';
  const anchor=res||saved;pane.insertBefore(stack,anchor);
  if(res)stack.appendChild(res);if(saved)stack.appendChild(saved);
  return stack;
}
function dockReleaseResponseStack(pane){
  const stack=$q('#aewResponseStack',pane);if(!stack)return;
  const before=stack.nextSibling;
  while(stack.firstChild)pane.insertBefore(stack.firstChild,before);
  stack.remove();
}
function dockCreate(){
  const pane=$q('.pane-res');if(!pane)return false;
  dock.pane=pane;dockEnsureResponseStack(pane);pane.classList.add('aew-split');
  if(!dock.debugCache)dock.debugCache=new Map();dock.debugSeq=dock.debugSeq||0;
  const sp=document.createElement('div');sp.id='aewDockSplitter';sp.setAttribute('role','separator');sp.setAttribute('aria-orientation','vertical');sp.title='Drag to resize · double-click to reset';
  sp.addEventListener('pointerdown',dockStartResize);sp.addEventListener('dblclick',()=>{localStorage.removeItem('aew:test-dock-width');dockLayout();});
  const el=document.createElement('aside');el.id='aewTestDock';el.setAttribute('role','region');
  el.innerHTML='<header class="aew-dock-head"><div class="aew-dock-tabs" role="tablist" aria-label="Response tools">'
    +'<button type="button" role="tab" data-tool="tests">AI Tests<span id="aewDockCount" class="aew-dock-count"></span></button>'
    +'<button type="button" role="tab" data-tool="debug">AI Debug</button>'
    +'<button type="button" role="tab" data-tool="diff">Diff</button></div>'
    +'<span id="aewDockSub" class="aew-dock-sub"></span>'
    +'<div class="aew-dock-actions" data-panel="tests"><button class="mini" data-dock-act="run" title="Run against the current response (Ctrl+Enter)">Run</button><button class="mini" data-dock-act="regen" title="Generate again from the current response">Regenerate</button><button class="mini" data-dock-act="copy" title="Copy code">Copy</button></div>'
    +'<div class="aew-dock-actions" data-panel="debug" hidden><button class="mini" data-dock-act="debug-regen" title="Analyze the current response again">Re-analyze</button><button class="mini" data-dock-act="debug-copy" title="Copy the analysis">Copy</button></div>'
    +'<div class="aew-dock-actions" data-panel="diff" hidden><button class="mini" data-dock-act="diff-refresh" title="Compare again">Refresh</button></div>'
    +'<div class="aew-dock-actions"><button class="mini" data-dock-act="show-response" hidden title="Show the response (the tool button brings this panel back)">Response</button><button class="mini" data-dock-act="expand" aria-pressed="false" title="Give the response area more height">⤢</button><button class="mini aew-dock-x" data-dock-act="close" title="Close (Esc)" aria-label="Close response tools">×</button></div></header>'
    +'<section class="aew-dock-panel" data-panel="tests" role="tabpanel"><div class="aew-dock-body"><div class="aew-generated-editor aew-dock-editor"><div class="aew-dock-gutter" aria-hidden="true"></div><div class="aew-dock-code"><pre class="aew-generated-highlight" aria-hidden="true"><code></code></pre>'
    +'<textarea id="aewGeneratedTests" wrap="off" spellcheck="false" autocorrect="off" autocapitalize="off" autocomplete="off" aria-label="Generated Postman tests"></textarea></div></div>'
    +'<div id="aewDockStatus" class="aew-dock-status" role="status" hidden></div><div id="aewDockResults" class="aew-dock-results" hidden></div></div>'
    +'<footer class="aew-dock-foot"><div class="aew-dock-legend" aria-label="Colour legend"><span class="tk-str">value</span><span class="tk-field">field</span><span class="tk-assert">assertion</span><span class="tk-pm">pm API</span><span class="tk-kw">syntax</span></div>'
    +'<button class="btn" data-dock-act="replace" title="Replace all Post-response tests">Replace</button><button class="btn primary" id="aewApplyTests" data-dock-act="append">Append to Tests</button></footer></section>'
    +'<section class="aew-dock-panel aew-dock-scroll" data-panel="debug" role="tabpanel" tabindex="-1" hidden><div id="aewDebugStatus" class="aew-dock-status" role="status" hidden></div><div id="aewAiDebugOut" class="aew-ai-markdown ai-msg-text"></div></section>'
    +'<section class="aew-dock-panel aew-dock-scroll" data-panel="diff" role="tabpanel" tabindex="-1" hidden><div id="aewDiffOut"></div></section>';
  pane.appendChild(el);pane.insertBefore(sp,el);
  dock.el=el;dockLayout();
  const ta=dockEditor();ta.addEventListener('input',dockPaint);ta.addEventListener('scroll',dockSync);
  el.addEventListener('keydown',dockKeydown);
  let replaceArmed=0;
  el.addEventListener('click',e=>{
    const tabBtn=e.target.closest&&e.target.closest('[role="tab"][data-tool]');if(tabBtn){dockSelect(tabBtn.dataset.tool);return;}
    const b=e.target.closest&&e.target.closest('[data-dock-act]');if(!b||b.disabled)return;const a=b.dataset.dockAct;
    if(a==='toggle-results'){const box=el.querySelector('#aewDockResults');box.dataset.expanded=box.dataset.expanded==='1'?'0':'1';dockResults(box._last);return;}
    if(a==='expand'){dock.autoMax=false;const main=$q('.main'),on=!(main&&main.classList.contains('aew-dock-max'));if(main){main.classList.toggle('aew-dock-max',on);main.classList.toggle('aew-dock-user-sized',!on);}b.setAttribute('aria-pressed',String(on));b.title=on?'Restore the request area':'Give the response area more height';return;}
    if(a==='show-response'){dock.pane.classList.add('aew-show-res');dockMarkButtons();const t=$q(DOCK_TOOLS[dock.tool]);if(t)t.focus();return;}
    if(a==='close')dockClose();else if(a==='run')dockRun();else if(a==='regen'){dock.cache.delete(dock.key);dockGenerate();}
    else if(a==='copy'){navigator.clipboard&&navigator.clipboard.writeText(ta.value).then(()=>dockStatus('ok','Copied to clipboard.'),()=>dockStatus('error','Clipboard is not available.'));}
    else if(a==='debug-regen'){dock.debugCache.delete(tabKey(ctx()));debugGenerate();}
    else if(a==='debug-copy'){const c=dock.debugCache.get(tabKey(ctx()));if(c&&navigator.clipboard)navigator.clipboard.writeText(c.text).then(()=>debugStatus('ok','Copied to clipboard.'),()=>debugStatus('error','Clipboard is not available.'));}
    else if(a==='diff-refresh')diffRender();
    else if(a==='append')dockApply('append');
    else if(a==='replace'){if(Date.now()-replaceArmed<4000){replaceArmed=0;b.textContent='Replace';dockApply('replace');}else{replaceArmed=Date.now();b.textContent='Confirm replace';setTimeout(()=>{if(b.isConnected)b.textContent='Replace';},4000);}}});
  clearInterval(dock.timer);
  dock.timer=setInterval(()=>{if(!dockOpen()){clearInterval(dock.timer);return;}
    if(!dock.pane.isConnected||!dock.pane.contains(dock.el)){dockClose();return;}
    const key=tabKey(ctx());
    if(dock.tool==='tests'&&key!==dock.testsKey){dockHeaderSub();dockLoadForCurrentTab();return;}
    if(dock.tool==='debug'&&key!==dock.debugKey){dockHeaderSub();debugLoad();return;}
    const t=ctxWithResponse(),sig=responseSig(t);
    if(dock.tool==='diff'&&(key!==dock.diffKey||sig!==dock.diffSig)){dock.diffKey=key;dockHeaderSub();setTimeout(diffRender,150);return;}
    if(dock.tool==='debug'&&t&&t.res){const c=dock.debugCache.get(key);if(c&&c.sig!==sig&&!dock.el.classList.contains('debug-busy'))debugStatus('info','The response changed since this analysis. Re-analyze to update it.');}
    if(dock.tool==='tests'&&t&&t.res&&sig!==dock.lastSig&&!dock.el.classList.contains('busy')&&dockEditor().value.trim())dockRun();},700);
  if(window.ResizeObserver){const ro=new ResizeObserver(()=>{if(dockOpen())dockLayout();else ro.disconnect();});ro.observe(pane);}
  return true;
}
/* Entry point for the three response-toolbar buttons. Same tool again closes; another tool switches. */
function openDockTool(tool){
  if(dockOpen()){
    const showingResponse=dock.pane&&dock.pane.classList.contains('aew-show-res');
    if(dock.tool===tool&&!showingResponse){dockClose();return;}
    dockSelect(tool);return;
  }

  // If the vertical request/response splitter collapsed an open AI tool, the
  // response pane is intentionally in its real header-only state. Reopen it
  // before recreating the dock and restore the split from immediately before
  // the collapse instead of inheriting the temporary near-100% request size.
  const t=ctx();
  if(t&&t.responsePaneOpen===false){
    const main=$q('.main'),pane=$q('.pane-res'),req=$q('.pane-req');
    if(main)main.classList.remove('res-collapsed');
    if(pane)pane.classList.remove('collapsed');
    const restore=Number(t._aiDockRestoreRequestPaneHeight||t.requestPaneHeight||0);
    if(restore>0&&req)req.style.height=restore+'px';
    if(restore>0)t.requestPaneHeight=restore;
    t.responsePaneOpen=true;
  }
  dock.collapsedTool='';
  if(!dockCreate())return;
  dock.diffKey=tabKey(ctx());dockSelect(tool);
}
async function aiTests(){openDockTool('tests');}
function modal(title,html){let x=$q('#aewProModal');if(x)x.remove();x=document.createElement('div');x.id='aewProModal';x.style.cssText='position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.52);display:grid;place-items:center;padding:24px';x.innerHTML='<div style="width:min(900px,94vw);max-height:86vh;overflow:auto;background:var(--bg2,#17191f);color:var(--fg,#eee);border:1px solid var(--bd,#333);border-radius:12px;box-shadow:0 20px 60px #0008"><div style="display:flex;align-items:center;padding:14px 16px;border-bottom:1px solid var(--bd,#333)"><b style="flex:1">'+esc(title)+'</b><button id="aewProClose" class="btn">×</button></div><div style="padding:16px">'+html+'</div></div>';x.setAttribute('role','dialog');x.setAttribute('aria-modal','true');x.setAttribute('aria-label',title);document.body.appendChild(x);const prev=document.activeElement;const close=()=>{if(!x.isConnected)return;x.remove();document.removeEventListener('keydown',onKey,true);if(prev&&prev.focus&&prev.isConnected)prev.focus();};const onKey=e=>{if(e.key==='Escape'&&x.isConnected){e.preventDefault();e.stopPropagation();close();}};document.addEventListener('keydown',onKey,true);let downOut=false;x.addEventListener('pointerdown',e=>{downOut=e.target===x;});x.addEventListener('click',e=>{if(downOut&&e.target===x)close();downOut=false;});$q('#aewProClose',x).onclick=close;$q('#aewProClose',x).setAttribute('aria-label','Close');setTimeout(()=>{const c=$q('#aewProClose',x);if(c&&x.isConnected)c.focus();},0);return x;}
function jsonDiff(a,b,path='$',out=[]){if(a===b)return out;const ta=Array.isArray(a)?'array':a===null?'null':typeof a,tb=Array.isArray(b)?'array':b===null?'null':typeof b;if(ta!==tb){out.push({path,kind:'type',before:a,after:b});return out;}if(ta==='object'){const keys=new Set([...Object.keys(a||{}),...Object.keys(b||{})]);for(const k of keys){if(!(k in (a||{})))out.push({path:path+'.'+k,kind:'added',after:b[k]});else if(!(k in (b||{})))out.push({path:path+'.'+k,kind:'removed',before:a[k]});else jsonDiff(a[k],b[k],path+'.'+k,out);}return out;}if(ta==='array'){const n=Math.max(a.length,b.length);for(let i=0;i<n;i++){if(i>=a.length)out.push({path:path+'['+i+']',kind:'added',after:b[i]});else if(i>=b.length)out.push({path:path+'['+i+']',kind:'removed',before:a[i]});else jsonDiff(a[i],b[i],path+'['+i+']',out); }return out;}out.push({path,kind:'changed',before:a,after:b});return out;}
function parseMaybe(s){try{return JSON.parse(s||'');}catch(_){return s||'';}}
const keyFor=t=>'aew:response-history:'+(t.savedId||t.req.url||t.id);
/* Response history lives in localStorage (about 5 MB for the whole origin), so one large
   response must not break it: bodies are capped, oversized ones are kept as metadata only,
   and a quota error drops older entries — here first, then across other requests — instead
   of throwing out of the microtask and killing Diff. */
const SNAPSHOT_MAX_BODY=256*1024,SNAPSHOT_KEEP=5;
function snapshotEntry(res,body){return {at:new Date().toISOString(),status:res.status,statusText:res.statusText||'',time:res.time||0,headers:res.headers||{},text:body,truncated:body.length<((res.text||'').length),bytes:(res.text||'').length};}
function snapshotStore(key,arr){
  for(let keep=arr.length;keep>=1;keep--){
    try{localStorage.setItem(key,JSON.stringify(arr.slice(0,keep)));return keep;}
    catch(e){
      if(keep>1)continue;
      /* Still no room with a single entry: reclaim space from other requests' history. */
      const others=Object.keys(localStorage).filter(k=>k.startsWith('aew:response-history:')&&k!==key);
      if(!others.length)break;
      others.forEach(k=>localStorage.removeItem(k));
      try{localStorage.setItem(key,JSON.stringify(arr.slice(0,1)));return 1;}catch(_){break;}
    }
  }
  try{localStorage.removeItem(key);}catch(_){ }
  return 0;
}
function snapshotCurrent(){
  const t=ctx();if(!t||!t.res||t.res.status===undefined)return;
  const sig=[t.res.status,t.res.time,t.res.text&&t.res.text.length,t.res.text&&t.res.text.slice(0,80)].join('|');
  if(t.__proRes===t.res||(t.__proSig===sig&&!t.__proRes))return;
  t.__proRes=t.res;t.__proSig=sig;
  const key=keyFor(t);let arr=[];
  try{arr=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(arr))arr=[];}catch(_){arr=[];}
  const full=typeof t.res.text==='string'?t.res.text:'';
  arr.unshift(snapshotEntry(t.res,full.length>SNAPSHOT_MAX_BODY?full.slice(0,SNAPSHOT_MAX_BODY):full));
  snapshotStore(key,arr.slice(0,SNAPSHOT_KEEP));
}
function addToolbar(){const head=$q('.res-head');if(!head)return;const mk=(id,text,title)=>{const b=document.createElement('button');b.className='mini pro-action';b.id=id;b.textContent=text;b.title=title||text;return b};let wrap=$q('.response-pro-actions',head);if(!wrap){wrap=document.createElement('div');wrap.className='response-pro-actions';const menu=$q('#resMenu',head);if(menu)head.insertBefore(wrap,menu);else head.appendChild(wrap);}if(!$q('#aewDiffBtn',wrap))wrap.appendChild(mk('aewDiffBtn','Diff','Compare with the previous response'));if(!$q('#aewAiDebug',wrap))wrap.appendChild(mk('aewAiDebug','AI Debug','Analyze the current request and response with AI'));if(!$q('#aewAiTests',wrap))wrap.appendChild(mk('aewAiTests','AI Tests','Generate Postman-compatible tests with AI'));}
function showDiff(){openDockTool('diff');}
function requestContext(t){const r=t.req||{};return {name:r.name,method:r.method,url:r.url,headers:(r.headers||[]).filter(x=>x.on!==false&&x.k).map(x=>({key:x.k,value:/authorization|cookie|token|secret|password|api[-_]?key/i.test(x.k)?'<redacted>':x.v})),body:r.body&&r.body.mode==='raw'?r.body.raw:'',response:t.res?{status:t.res.status,statusText:t.res.statusText,headers:t.res.headers,body:(t.res.text||'').slice(0,16000),time:t.res.time}:null};}
async function aiAsk(system,user){const d=await api('/api/ai/chat',{feature:'chat',messages:[{role:'system',content:system},{role:'user',content:user}]});return d.text||'';}
async function aiDebug(){openDockTool('debug');}
function extractCode(s){const m=String(s||'').match(/```(?:javascript|js)?\s*([\s\S]*?)```/i);return (m?m[1]:s).trim();}
/* Every send validates against the saved request schema, so cache the lookup per saved
   request for a short while instead of an extra round trip on each send. The cache is
   dropped whenever the schema is saved, and bypassed with force=true by the Schema panel. */
const SCHEMA_CACHE=new Map(),SCHEMA_TTL_MS=30000;
function invalidateSchemaCache(id){if(id)SCHEMA_CACHE.delete(id);else SCHEMA_CACHE.clear();}
async function loadRequestSchema(t,force){if(!t||!t.savedId)return null;const key=t.savedId,hit=SCHEMA_CACHE.get(key);
  if(!force&&hit&&Date.now()-hit.at<SCHEMA_TTL_MS)return hit.value;
  let value=null;
  try{const d=await api('/api/schemas?request='+encodeURIComponent(key));const row=(d.schemas||[]).find(x=>x.kind==='request');
    if(row){try{value={row,schema:JSON.parse(row.spec)}}catch(_){value=null;}}}
  catch(e){SCHEMA_CACHE.delete(key);throw e;}
  if(SCHEMA_CACHE.size>50)SCHEMA_CACHE.clear();
  SCHEMA_CACHE.set(key,{at:Date.now(),value});return value;}
function exampleFromSchema(s,depth=0){
  if(!s||typeof s!=='object'||depth>8)return null;
  if(Object.prototype.hasOwnProperty.call(s,'example'))return s.example;
  if(Object.prototype.hasOwnProperty.call(s,'default'))return s.default;
  if(Array.isArray(s.enum)&&s.enum.length)return s.enum[0];
  const type=Array.isArray(s.type)?s.type.find(x=>x!=='null'):s.type;
  if(type==='object'||s.properties){const o={};for(const [k,v] of Object.entries(s.properties||{}))o[k]=exampleFromSchema(v,depth+1);return o;}
  if(type==='array')return [exampleFromSchema(s.items||{},depth+1)];
  if(type==='integer'||type==='number')return s.minimum??0;
  if(type==='boolean')return false;
  if(type==='null')return null;
  return '';
}
function schemaFromValue(value,depth=0){
  if(depth>12)return {};
  if(value===null)return {type:'null'};
  if(Array.isArray(value)){
    if(!value.length)return {type:'array',items:{}};
    const samples=value.slice(0,20).map(v=>schemaFromValue(v,depth+1));
    const first=JSON.stringify(samples[0]);
    const same=samples.every(x=>JSON.stringify(x)===first);
    return {type:'array',items:same?samples[0]:samples[0]};
  }
  if(typeof value==='object'){
    const properties={};const required=[];
    for(const [k,v] of Object.entries(value)){properties[k]=schemaFromValue(v,depth+1);required.push(k);}
    const out={type:'object',properties};if(required.length)out.required=required;return out;
  }
  if(typeof value==='boolean')return {type:'boolean'};
  if(typeof value==='number')return {type:Number.isInteger(value)?'integer':'number'};
  if(typeof value==='string'){
    const out={type:'string'};
    if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/.test(value))out.format='date-time';
    else if(/^\d{4}-\d{2}-\d{2}$/.test(value))out.format='date';
    else if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))out.format='email';
    else if(/^https?:\/\//i.test(value))out.format='uri';
    if(value.length<=120)out.example=value;
    return out;
  }
  return {};
}
function setReqSchemaStatus(html,isError=false){const st=$q('#aewReqSchemaStatus');if(st){st.innerHTML=html;st.style.color=isError?'var(--err)':'';}}
function readReqSchemaEditor(){
  const el=$q('#aewReqSchemaText');if(!el)throw new Error('Request schema editor is not available.');
  const raw=String(el.value||'').trim();if(!raw)throw new Error('Request schema is empty.');
  let schema;try{schema=JSON.parse(raw);}catch(e){throw new Error('Request schema is not valid JSON: '+e.message);}
  if(!schema||Array.isArray(schema)||typeof schema!=='object')throw new Error('Request schema must be a JSON object.');
  return {el,raw,schema};
}
function readCurrentRequestJson(t){
  if(!t||!t.req||!t.req.body)throw new Error('There is no request body.');
  if(t.req.body.mode!=='raw')throw new Error('Current request body must use Raw mode.');
  if((t.req.body.lang||'json')!=='json')throw new Error('Current request body must use JSON language.');
  const raw=String(t.req.body.raw||'').trim();if(!raw)throw new Error('Current request body is empty.');
  let body;try{body=JSON.parse(raw);}catch(e){throw new Error('Current request body is not valid JSON: '+e.message);}
  return {raw,body};
}
function bindSchemaPanelButtons(box){
  if(!box||box.dataset.aewSchemaBound==='1')return;box.dataset.aewSchemaBound='1';
  box.addEventListener('click',handleRequestPanelAction);
}
function enhanceSchemaPanel(){
  const p=$q('#reqPanel');const t=ctx();if(!p||!t||t.rt!=='schema'||$q('#aewRequestSchema',p))return;
  const box=document.createElement('div');box.id='aewRequestSchema';box.style.cssText='margin-top:20px;padding-top:16px;border-top:1px solid var(--bd,#333)';
  box.innerHTML='<h4 style="margin:0 0 8px">Request body schema</h4><textarea id="aewReqSchemaText" class="raw json-editor" rows="7" spellcheck="false" placeholder="{&quot;type&quot;:&quot;object&quot;}"></textarea><div class="row" style="margin-top:10px;flex-wrap:wrap"><button class="btn primary" id="aewSaveReqSchema">Save request schema</button><button class="btn" id="aewValidateReq">Validate current body</button><button class="btn" id="aewSchemaFromBody">Generate schema from body</button><button class="btn" id="aewApplySchemaExample">Generate body from schema</button></div><div id="aewReqSchemaStatus" class="hint" style="padding:8px 0"></div>';
  p.appendChild(box);bindSchemaPanelButtons(box);
  if(t.savedId)api('/api/schemas?request='+encodeURIComponent(t.savedId)).then(d=>{const r=(d.schemas||[]).find(x=>x.kind==='request');const el=$q('#aewReqSchemaText');if(r&&el&&!el.value)el.value=r.spec||'';}).catch(e=>setReqSchemaStatus(esc(e.message),true));
}
async function saveReqSchema(){
  const t=ctx();if(!t||!t.savedId)throw new Error('Save the request first.');
  const el=$q('#aewReqSchemaText');if(!el)throw new Error('Request schema editor is not available.');
  const raw=String(el.value||'').trim();if(raw)readReqSchemaEditor();
  const r=await api('/api/schemas',{requestId:t.savedId,kind:'request',spec:raw});invalidateSchemaCache(t.savedId);return r;
}
async function validateReq(show=true,preferEditor=false){
  const t=ctx();if(!t)return true;
  let schema=null;
  const editor=$q('#aewReqSchemaText');
  if(preferEditor&&editor&&String(editor.value||'').trim())schema=readReqSchemaEditor().schema;
  if(!schema){const loaded=await loadRequestSchema(t,preferEditor);if(loaded)schema=loaded.schema;}
  if(!schema){if(show)setReqSchemaStatus('No request schema is available. Enter a schema or save one first.',true);return true;}
  let bodyInfo;try{bodyInfo=readCurrentRequestJson(t);}catch(e){if(show)setReqSchemaStatus(esc(e.message),true);return false;}
  const d=await api('/api/validate',{body:bodyInfo.raw,schema:JSON.stringify(schema)});
  if(show)setReqSchemaStatus(d.valid?'<span style="color:var(--ok)">Request body matches schema.</span>':'<span style="color:var(--err)">'+(d.errors||[]).map(esc).join('<br>')+'</span>');
  return !!d.valid;
}
function generateSchemaFromBody(){
  const t=ctx();const body=readCurrentRequestJson(t).body;const schema=schemaFromValue(body);const el=$q('#aewReqSchemaText');
  if(!el)throw new Error('Request schema editor is not available.');el.value=JSON.stringify(schema,null,2);el.dispatchEvent(new Event('input',{bubbles:true}));
  setReqSchemaStatus('<span style="color:var(--ok)">Schema generated from the current request body. Review it, then save if needed.</span>');
}
function generateBodyFromSchema(){
  const t=ctx();if(!t||!t.req)throw new Error('No active request.');const schema=readReqSchemaEditor().schema;const ex=JSON.stringify(exampleFromSchema(schema),null,2);
  t.req.body=t.req.body||{};t.req.body.mode='raw';t.req.body.lang='json';t.req.body.raw=ex;t.dirty=true;
  setReqSchemaStatus('<span style="color:var(--ok)">Generated JSON body applied to the request. Open the Body tab to review it.</span>');
  window.dispatchEvent(new CustomEvent('aew:request-body-generated',{detail:{body:ex}}));
}
function enhanceOAuth(){const t=ctx(),p=$q('#reqPanel');if(!t||!p||t.rt!=='auth'||!t.req.auth||t.req.auth.type!=='oauth2'||$q('#aewPkce',p))return;const a=t.req.auth;const d=document.createElement('div');d.id='aewPkce';d.innerHTML='<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--bd,#333)"><div class="row"><label>Authorization URL</label><input class="field" style="flex:1" data-auth="authorizationUrl" value="'+esc(a.authorizationUrl||'')+'" placeholder="https://issuer/oauth/authorize"></div><div class="row"><label>Redirect URI</label><input class="field" style="flex:1" data-auth="redirectUri" value="'+esc(a.redirectUri||'')+'" placeholder="http://127.0.0.1/callback"></div><div class="row"><label>Refresh token</label><input class="field" style="flex:1" type="password" data-auth="refreshToken" value="'+esc(a.refreshToken||'')+'"></div><div class="row"><label>Authorization code</label><input class="field" style="flex:1" data-auth="code" value="'+esc(a.code||'')+'"></div><div class="row"><button class="btn" id="aewPkceGenerate">Generate PKCE URL</button><button class="btn" id="aewRefreshOauth">Refresh token</button><span class="hint" id="aewOauthProStatus"></span></div><div class="hint">Authorization Code + PKCE and refresh_token are supported. Access tokens can refresh automatically before Send after an expiry has been learned.</div></div>';p.appendChild(d);}
async function pkce(){const t=ctx(),a=t.req.auth,s=$q('#aewOauthProStatus');try{const d=await api('/api/oauth/pkce',{authorizationUrl:a.authorizationUrl||a.authUrl||'',clientId:a.clientId||'',redirectUri:a.redirectUri||'',scope:a.scope||''});a.codeVerifier=d.verifier;a.authorizationUrlGenerated=d.authorizationUrl;s.textContent='PKCE URL generated and copied.';navigator.clipboard&&navigator.clipboard.writeText(d.authorizationUrl).catch(()=>{});t.dirty=true;}catch(e){s.textContent=e.message;}}
async function refreshOauth(){const t=ctx(),a=t.req.auth,s=$q('#aewOauthProStatus');if(!a.refreshToken){s.textContent='Refresh token is empty.';return;}try{const d=await api('/api/oauth/token',{tokenUrl:a.tokenUrl,grantType:'refresh_token',clientId:a.clientId||'',clientSecret:a.clientSecret||'',scope:a.scope||'',refreshToken:a.refreshToken});const tok=d.token||{};a.token=tok.access_token||tok.id_token||a.token;if(tok.refresh_token)a.refreshToken=tok.refresh_token;if(tok.expires_in)a.expiresAt=Date.now()+Number(tok.expires_in)*1000;t.dirty=true;s.textContent='Token refreshed.';}catch(e){s.textContent=e.message;}}
let bypass=false;
/* V92: send the real click AFTER the current click has finished. When the pre-send checks need no await
   (a GET, an empty body) the whole check runs inside the first click; a nested btn.click() on the same
   button is then ignored by the browser ("click in progress"), so Ctrl+Enter (which clicks Send from
   script) sent nothing. A mouse click hid this because a real click is not a click() call. */
function resendClick(btn){setTimeout(()=>{bypass=true;try{btn.click();}finally{bypass=false;}},0);}
async function beforeSend(ev){if(bypass)return;const btn=ev.target&&ev.target.closest&&ev.target.closest('#send');if(!btn)return;const t=ctx();if(!t)return;ev.preventDefault();ev.stopImmediatePropagation();try{const a=t.req.auth||{};if(a.type==='oauth2'&&a.refreshToken&&a.expiresAt&&Date.now()>Number(a.expiresAt)-30000)await refreshOauth();/* V75: the request-body schema only applies to a request that sends a JSON body — a GET (or an empty / non-JSON body) used to be blocked with "Request validation failed" */const b=t.req.body||{},hasJson=b.mode==='raw'&&(b.lang||'json')==='json'&&String(b.raw||'').trim()!=='';const valid=hasJson?await validateReq(false):true;if(!valid){modal('Request validation failed','The JSON request body does not match its saved request schema. Open <b>Schema</b> → <b>Request body schema</b> to see the validation errors.');return;}resendClick(btn);}catch(e){/* Fail open: a schema/OAuth service problem must never stop the user from sending. */console.warn('[AEW] pre-send check skipped:',e);resendClick(btn);}}
let snapshotQueued=false;
function scheduleSnapshot(){if(snapshotQueued)return;snapshotQueued=true;queueMicrotask(()=>{snapshotQueued=false;snapshotCurrent();});}
/* V68: state classes instead of has-selectors. A has-selector anchored on a big container makes every
   DOM change inside it (each keystroke re-renders highlight layers) re-check and restyle that subtree. */
function syncReqPanelFlags(){const p=$q('#reqPanel');if(!p)return;
  const sc=!!p.querySelector('#preScript,#testScript'),sh=!!p.querySelector('#schemaText');
  if(p.classList.contains('aew-rp-script')!==sc)p.classList.toggle('aew-rp-script',sc);
  if(p.classList.contains('aew-rp-schema')!==sh)p.classList.toggle('aew-rp-schema',sh);}
function enhanceRequestPanel(){syncReqPanelFlags();enhanceSchemaPanel();enhanceOAuth();ensureEditorGrips();}
/* V51 linked editor grips.
   A grip under an editor is a second handle for the request/response split:
   - mode "textarea" (Schema editors): the editor grows/shrinks by the drag and
     .pane-req grows/shrinks by the same amount, so .pane-res follows the grip.
     When the split cannot move any further, the editor keeps resizing inside
     the panel's scroll area and the panel scrolls so the grip stays in view.
   - mode "pane" (Pre-request / Post-response): the editor fills the panel, so
     the grip only moves the split and the editor follows it.
   The final split is written to the tab's requestPaneHeight exactly like the
   main splitter does, so renderAll()/tab switches keep it. */
const EDGRIP_MIN_EDITOR=96,EDGRIP_MIN_REQUEST=120;
const EDGRIP_TARGETS=[['#reqPanel>#schemaText','textarea'],['#aewRequestSchema>#aewReqSchemaText','textarea'],['#reqPanel>.editor','pane']];
function edgripKey(el){return 'aew:editor-height:'+(el.id||'editor');}
/* Inline !important is required: it is the only layer above the stylesheet !important heights. */
function edgripSetHeight(el,h){el.style.setProperty('height',Math.round(h)+'px','important');}
function ensureEditorGrips(){
  const panel=$q('#reqPanel');if(!panel)return;
  for(const [sel,mode] of EDGRIP_TARGETS){
    const el=$q(sel);if(!el)continue;
    const next=el.nextElementSibling;
    if(next&&next.classList.contains('aew-edgrip'))continue;
    const g=document.createElement('div');g.className='aew-edgrip';g.dataset.mode=mode;
    g.setAttribute('role','separator');g.setAttribute('aria-orientation','horizontal');
    g.title=mode==='pane'?'Drag to resize the request and response panes':'Drag to resize this editor · double-click to reset';
    g.addEventListener('pointerdown',edgripStart);
    if(mode==='textarea'){
      g.addEventListener('dblclick',()=>{try{localStorage.removeItem(edgripKey(el));}catch(_){ }el.style.removeProperty('height');});
      let saved=0;try{saved=Number(localStorage.getItem(edgripKey(el)))||0;}catch(_){ }
      if(saved>=EDGRIP_MIN_EDITOR&&!el.style.height)edgripSetHeight(el,saved);
    }
    el.after(g);
  }
}
function edgripStart(e){
  if(e.button!==0)return;
  const grip=e.currentTarget,target=grip.previousElementSibling,mode=grip.dataset.mode;
  if(!target)return;
  const req=$q('.pane-req'),res=$q('.pane-res'),main=$q('.main'),panel=$q('#reqPanel');
  const collapsed=!req||!res||res.classList.contains('collapsed')||(main&&main.classList.contains('res-collapsed'));
  if(mode==='pane'&&collapsed)return;
  e.preventDefault();
  const linked=!collapsed;
  const startY=e.clientY,startEditor=target.getBoundingClientRect().height,startScroll=panel?panel.scrollTop:0;
  const startReq=linked?req.getBoundingClientRect().height:0,startRes=linked?res.getBoundingClientRect().height:0;
  const head=linked?res.querySelector('.res-head'):null;
  const wantMinRes=linked?Math.max(head?head.getBoundingClientRect().height:0,parseFloat(getComputedStyle(res).minHeight)||0):0;
  // Never force a jump: if the response pane is already below its usual
  // minimum (AI dock max mode), the current size is the floor for this drag.
  const minRes=Math.min(wantMinRes,startRes),available=startReq+startRes;
  const hadMax=!!(main&&main.classList.contains('aew-dock-max')),dockPresent=!!$q('#aewTestDock');
  let started=false,raf=0,latestY=startY,finalReq=startReq;
  const begin=()=>{
    started=true;grip.classList.add('active');document.body.classList.add('aew-edgrip-dragging');
    if(!$q('#aewDragShield')){const sh=document.createElement('div');sh.id='aewDragShield';document.body.appendChild(sh);}
    if(!linked)return;
    // Same freeze as the main splitter: live pixels are the source of truth,
    // transitions off, and the AI dock must not re-maximize mid-drag.
    if(main){main.classList.add('aew-row-resizing');if(dockPresent)main.classList.add('aew-dock-user-sized');}
    req.classList.add('dragging');res.classList.add('dragging');
    req.style.height=startReq+'px';
    if(hadMax&&main){main.classList.remove('aew-dock-max');const x=$q('#aewTestDock [data-dock-act="expand"]');if(x){x.setAttribute('aria-pressed','false');x.title='Give the response area more height';}}
  };
  const frame=()=>{
    raf=0;const dy=latestY-startY;
    if(!started){if(Math.abs(dy)<2)return;begin();}
    let editorDelta=dy;
    if(mode==='textarea'){
      const h=Math.max(EDGRIP_MIN_EDITOR,startEditor+dy);editorDelta=h-startEditor;edgripSetHeight(target,h);
    }
    let paneDelta=0;
    if(linked){
      const r=Math.max(EDGRIP_MIN_REQUEST,Math.min(available-minRes,startReq+editorDelta));
      paneDelta=r-startReq;finalReq=r;req.style.height=r+'px';
    }
    // Whatever the split could not absorb is absorbed by the panel's scroll,
    // which keeps the grip glued to the bottom of the request pane.
    if(mode==='textarea'&&panel)panel.scrollTop=Math.max(0,startScroll+(editorDelta-paneDelta));
  };
  const move=ev=>{if(ev.pointerId!==e.pointerId)return;latestY=ev.clientY;if(!raf)raf=requestAnimationFrame(frame);};
  const finish=ev=>{
    if(ev&&ev.pointerId!==undefined&&ev.pointerId!==e.pointerId)return;
    if(raf){cancelAnimationFrame(raf);raf=0;}
    if(latestY!==startY)frame();
    grip.removeEventListener('pointermove',move);grip.removeEventListener('pointerup',finish);
    grip.removeEventListener('pointercancel',finish);grip.removeEventListener('lostpointercapture',finish);
    try{if(grip.hasPointerCapture&&grip.hasPointerCapture(e.pointerId))grip.releasePointerCapture(e.pointerId);}catch(_){ }
    grip.classList.remove('active');document.body.classList.remove('aew-edgrip-dragging');
    {const sh=$q('#aewDragShield');if(sh)sh.remove();}
    if(!started)return;
    if(mode==='textarea'){const h=Math.round(target.getBoundingClientRect().height);try{localStorage.setItem(edgripKey(target),String(h));}catch(_){ }}
    if(linked){
      req.classList.remove('dragging');res.classList.remove('dragging');
      if(main)main.classList.remove('aew-row-resizing');
      const t=ctx();const h=Math.round(finalReq);req.style.height=h+'px';
      if(t){t.requestPaneHeight=h;t.responsePaneOpen=true;}
      try{const A=window.__AEW;if(A&&typeof A.queueSave==='function')A.queueSave();}catch(_){ }
    }
  };
  try{grip.setPointerCapture(e.pointerId);}catch(_){ }
  grip.addEventListener('pointermove',move);grip.addEventListener('pointerup',finish);
  grip.addEventListener('pointercancel',finish);grip.addEventListener('lostpointercapture',finish);
}
function handleRequestPanelAction(e){const action=e.target&&e.target.closest?e.target.closest('#aewSaveReqSchema,#aewValidateReq,#aewSchemaFromBody,#aewApplySchemaExample,#aewPkceGenerate,#aewRefreshOauth'):null;if(!action)return;e.preventDefault();e.stopPropagation();const id=action.id;if(id==='aewSaveReqSchema')saveReqSchema().then(r=>setReqSchemaStatus('<span style="color:var(--ok)">'+(r.removed?'Request schema removed.':'Request schema saved.')+'</span>')).catch(x=>setReqSchemaStatus(esc(x.message),true));if(id==='aewValidateReq')validateReq(true,true).catch(x=>setReqSchemaStatus(esc(x.message),true));if(id==='aewSchemaFromBody'){try{generateSchemaFromBody();}catch(x){setReqSchemaStatus(esc(x.message),true);}}if(id==='aewApplySchemaExample'){try{generateBodyFromSchema();}catch(x){setReqSchemaStatus(esc(x.message),true);}}if(id==='aewPkceGenerate')pkce();if(id==='aewRefreshOauth')refreshOauth();}
function bindStaticAction(id,handler){const el=$q(id);if(!el||el.dataset.aewReactAction||el.dataset.aewBound==='1')return;el.dataset.aewBound='1';el.addEventListener('click',e=>{e.preventDefault();handler();});}
function ensureResponseTabs(){const tabs=$q('#resTabs');if(!tabs)return;let timing=$q('[data-st="timing"]',tabs);if(!timing){timing=document.createElement('button');timing.className='subtab';timing.dataset.st='timing';timing.textContent='Timing';tabs.appendChild(timing);}}
function renderTimingFallback(){
  const live=ctx();if(!live||live.st!=='timing')return;
  const t=ctxWithResponse(),p=$q('#resPanel');if(!t||!t.res||!p)return;
  const r=t.res,rows=r.timeline||[],net=r.net||{},redirects=r.redirects||[];
  const total=Number(r.time||0),finalUrl=r.finalUrl||r.sentUrl||(t.req||{}).url||'';
  const primitive=v=>v===null?'<span class="timing-null">null</span>':typeof v==='boolean'?'<span class="timing-bool">'+v+'</span>':typeof v==='number'?'<span class="timing-number">'+v+'</span>':'<span class="timing-string">'+esc(String(v))+'</span>';
  const flatten=(value,prefix='',out=[])=>{if(value&&typeof value==='object')Object.entries(value).forEach(([k,v])=>{const key=prefix?prefix+'.'+k:k;if(v&&typeof v==='object')flatten(v,key,out);else out.push([key,v]);});return out;};
  const kv=obj=>'<div class="timing-kv">'+flatten(obj).map(([k,v])=>'<div class="timing-kv-row"><div class="timing-key">'+esc(k)+'</div><div class="timing-value">'+primitive(v)+'</div></div>').join('')+'</div>';
  p.classList.remove('panel-flex');
  p.innerHTML='<div class="timing-panel"><div class="timing-summary"><div class="timing-summary-item timing-url"><span>Final URL</span><strong class="mono">'+esc(finalUrl)+'</strong></div><div class="timing-summary-item"><span>Total</span><strong>'+esc(total)+' <small>ms</small></strong></div></div>'+
    '<section class="timing-section"><div class="timing-section-title">Network timing</div>'+
    (rows.length?'<div class="timing-table-wrap"><table class="timing-table"><thead><tr><th>Hop</th><th>DNS</th><th>Connect</th><th>TTFB</th><th>Download</th><th>Total</th></tr></thead><tbody>'+rows.map((x,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(x.dnsMs||0)+' ms</td><td>'+esc(x.connectMs||0)+' ms</td><td>'+esc(x.ttfbMs||0)+' ms</td><td>'+esc(x.downloadMs||0)+' ms</td><td>'+esc(x.totalMs||0)+' ms</td></tr>').join('')+'</tbody></table></div>':'<div class="timing-empty">Detailed DNS / connect / TTFB timing is not available for this response.</div>')+'</section>'+
    (redirects.length?'<section class="timing-section"><div class="timing-section-title">Redirect chain</div>'+kv(redirects)+'</section>':'')+
    (Object.keys(net).length?'<section class="timing-section"><div class="timing-section-title">Connection</div>'+kv(net)+'</section>':'')+'</div>';
}

function bindTiming(){const b=$q('#resTabs [data-st="timing"]');if(!b||b.dataset.aewTimingBound==='1')return;b.dataset.aewTimingBound='1';b.addEventListener('click',()=>{const t=ctx();if(t)t.st='timing';setTimeout(renderTimingFallback,0);setTimeout(renderTimingFallback,40);});}
function ensureV36Styles(){
  if($q('#aewV36ResponseStyles'))return;
  const st=document.createElement('style');st.id='aewV36ResponseStyles';st.textContent=`
:is(#aewProModal,#aewTestDock) .aew-ai-markdown{font-size:13px;line-height:1.65;color:var(--fg2)}
:is(#aewProModal,#aewTestDock) .ai-table-wrap{overflow:auto;margin:10px 0 14px;border:1px solid var(--line);border-radius:8px}:is(#aewProModal,#aewTestDock) .ai-table{width:100%;border-collapse:collapse;font-size:12.5px}:is(#aewProModal,#aewTestDock) .ai-table th,:is(#aewProModal,#aewTestDock) .ai-table td{padding:7px 9px;border-right:1px solid var(--line);border-bottom:1px solid var(--line);vertical-align:top}:is(#aewProModal,#aewTestDock) .ai-table th{font-weight:700;color:var(--fg);background:var(--bg3)}:is(#aewProModal,#aewTestDock) .ai-table tr:last-child td{border-bottom:0}:is(#aewProModal,#aewTestDock) .ai-table th:last-child,:is(#aewProModal,#aewTestDock) .ai-table td:last-child{border-right:0}:is(#aewProModal,#aewTestDock) .aew-ai-markdown blockquote{margin:10px 0;padding:8px 12px;border-left:3px solid var(--accent);background:var(--bg2);color:var(--fg2)}
:is(#aewProModal,#aewTestDock) .aew-ai-markdown p{margin:0 0 10px}:is(#aewProModal,#aewTestDock) .aew-ai-markdown h3{font-size:15px;margin:15px 0 8px;color:var(--fg)}:is(#aewProModal,#aewTestDock) .aew-ai-markdown h4{font-size:13.5px;margin:12px 0 6px;color:var(--fg)}
:is(#aewProModal,#aewTestDock) .aew-ai-markdown ul,:is(#aewProModal,#aewTestDock) .aew-ai-markdown ol{margin:0 0 10px;padding-left:22px}:is(#aewProModal,#aewTestDock) .aew-ai-markdown li{margin:3px 0}:is(#aewProModal,#aewTestDock) .aew-ai-markdown a{color:var(--choice,var(--accent))}
#aewProModal .aew-generated-editor{position:relative;height:min(46vh,420px);min-height:220px;overflow:hidden;border:1px solid var(--line2);border-radius:9px;background:var(--input)}
#aewProModal .aew-generated-highlight,#aewProModal #aewGeneratedTests{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:12px 14px;border:0;box-sizing:border-box;overflow:auto;white-space:pre;tab-size:2;font:12.5px/1.65 var(--mono);letter-spacing:0;background:transparent}
#aewProModal .aew-generated-highlight{pointer-events:none;color:var(--fg);z-index:1;overflow:hidden}#aewProModal #aewGeneratedTests{z-index:2;resize:none;outline:none;color:transparent;-webkit-text-fill-color:transparent;caret-color:var(--accent);background:transparent}
#aewProModal #aewGeneratedTests::selection{background:color-mix(in srgb,var(--accent) 42%,transparent);color:transparent;-webkit-text-fill-color:transparent}#aewProModal .aew-generated-actions{display:flex;justify-content:flex-end;margin-top:10px}
/* ---------- V39 AI Tests split dock ---------- */
.pane-res.aew-split.special-hidden{display:none!important}
.pane-res.aew-split{display:grid!important;grid-template-columns:minmax(0,1fr) 6px var(--aew-dock-w,46%);grid-template-rows:auto minmax(0,1fr)}
.pane-res.aew-split>.res-head{grid-column:1/-1;grid-row:1}
/* Keep the whole response side in one grid cell. #resPanel and #savedResPanel
   remain a flex column inside this stack, so dragging the vertical AI-tool
   splitter resizes both sections together and cannot distort only the lower row. */
.pane-res.aew-split>#aewResponseStack{grid-column:1;grid-row:2;display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden}
.pane-res.aew-split>#aewResponseStack>#resPanel{flex:1 1 auto;min-width:0;min-height:0}
.pane-res.aew-split>#aewResponseStack>#savedResPanel{flex:0 1 auto;min-width:0;min-height:0;max-width:100%;max-height:min(160px,45%);overflow:auto}
.pane-res.aew-split>#aewDockSplitter{grid-column:2;grid-row:2;cursor:col-resize;background:var(--line);touch-action:none;min-height:0}
.pane-res.aew-split>#aewDockSplitter:hover{background:var(--accent)}
.pane-res.aew-split>#aewTestDock{grid-column:3;grid-row:2;min-width:0;min-height:0}
.pane-res.aew-split.aew-split-narrow{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
.pane-res.aew-split.aew-split-narrow>#aewDockSplitter{display:none}
.pane-res.aew-split.aew-split-narrow>#aewTestDock{grid-column:1;grid-row:2;border-left:0}
.pane-res.aew-split.aew-split-narrow:not(.aew-show-res)>#aewResponseStack{display:none!important}
.pane-res.aew-split.aew-split-narrow.aew-show-res>#aewTestDock{display:none}
#aewTestDock{display:flex;flex-direction:column;background:var(--bg2);border-left:1px solid var(--line);overflow:hidden}
#aewTestDock .aew-dock-head{display:flex;align-items:center;gap:8px;padding:6px 8px 6px 12px;border-bottom:1px solid var(--line);flex:0 0 auto;min-width:0}
#aewTestDock .aew-dock-title{display:flex;align-items:baseline;gap:8px;min-width:0;flex:1}
#aewTestDock .aew-dock-title b{font-size:12.5px;color:var(--fg);white-space:nowrap}
#aewTestDock .aew-dock-count{font-size:11px;color:var(--fg2);white-space:nowrap}
#aewTestDock .aew-dock-sub{font:11px/1.3 var(--mono);color:var(--fg3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
#aewTestDock .aew-dock-actions{display:flex;gap:4px;flex:0 0 auto}
#aewTestDock .aew-dock-x{font-size:15px;line-height:1;padding-left:8px;padding-right:8px}
#aewTestDock .aew-dock-body{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;padding:8px;gap:6px;overflow:auto}
#aewTestDock .aew-dock-editor{position:relative;flex:1 1 auto;min-height:90px;display:flex;border:1px solid var(--line2);border-radius:8px;background:var(--input);overflow:hidden}
#aewTestDock .aew-dock-gutter{flex:0 0 auto;min-width:34px;padding:10px 6px 10px 0;overflow:hidden;text-align:right;font:12px/1.6 var(--mono);color:var(--fg3);border-right:1px solid var(--line);user-select:none;box-sizing:border-box}
#aewTestDock .aew-dock-gutter .err{color:var(--err);background:color-mix(in srgb,var(--err) 16%,transparent)}
#aewTestDock .aew-dock-code{position:relative;flex:1 1 auto;min-width:0}
#aewTestDock .aew-generated-highlight,#aewTestDock #aewGeneratedTests{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:10px 12px;border:0;box-sizing:border-box;white-space:pre;tab-size:2;font:12px/1.6 var(--mono);letter-spacing:0;background:transparent}
#aewTestDock .aew-generated-highlight{pointer-events:none;color:var(--fg);z-index:1;overflow:hidden}
#aewTestDock .aew-generated-highlight code{display:block;font:inherit;line-height:inherit;letter-spacing:inherit;padding:0;margin:0;border:0;background:none;color:inherit;white-space:inherit}
#aewTestDock .aew-generated-highlight span,#aewTestDock .aew-dock-gutter div{font:inherit;line-height:inherit}
#aewTestDock .aew-dock-gutter div{height:calc(12px * 1.6)}
#aewTestDock #aewGeneratedTests{z-index:2;resize:none;outline:none;overflow:auto;color:transparent;-webkit-text-fill-color:transparent;caret-color:var(--accent)}
#aewTestDock #aewGeneratedTests::selection{background:color-mix(in srgb,var(--accent) 38%,transparent);color:transparent;-webkit-text-fill-color:transparent}
#aewTestDock.busy .aew-dock-editor{opacity:.55}
#aewTestDock .aew-dock-status{flex:0 0 auto;font-size:11.5px;line-height:1.45;padding:6px 9px;border-radius:6px;background:var(--bg3);color:var(--fg2)}
#aewTestDock .aew-dock-status.error{color:var(--err);background:color-mix(in srgb,var(--err) 12%,var(--bg2))}
#aewTestDock .aew-dock-status.ok{color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,var(--bg2))}
#aewTestDock .aew-dock-results{flex:0 0 auto;max-height:38%;overflow:auto;border:1px solid var(--line);border-radius:8px;font-size:11.5px}
#aewTestDock .aew-dock-summary{position:sticky;top:0;display:flex;gap:8px;align-items:baseline;width:100%;padding:5px 9px;background:var(--bg3);border:0;border-bottom:1px solid var(--line);color:inherit;font:inherit;text-align:left;cursor:pointer}
#aewTestDock .aew-dock-more{margin-left:auto;color:var(--fg2)}
#aewTestDock .aew-dock-results>.aew-dock-summary:last-child{border-bottom:0}
.main.aew-dock-max:not(.aew-row-resizing):not(.aew-dock-user-sized) .pane-req{height:112px!important;min-height:112px!important;flex:0 0 112px!important}
#aewTestDock .aew-dock-summary .good{color:var(--ok)}#aewTestDock .aew-dock-summary .bad{color:var(--err)}
#aewTestDock .aew-dock-hint{color:var(--fg3)}
#aewTestDock .aew-dock-row{display:grid;grid-template-columns:14px minmax(0,1fr);gap:2px 6px;padding:4px 9px;border-top:1px solid var(--line)}
#aewTestDock .aew-dock-row:first-of-type{border-top:0}
#aewTestDock .aew-dock-row i{font-style:normal;grid-row:1/3}
#aewTestDock .aew-dock-row.good i{color:var(--ok)}#aewTestDock .aew-dock-row.bad i,#aewTestDock .aew-dock-row.bad b{color:var(--err)}
#aewTestDock .aew-dock-row b{font-weight:500;color:var(--fg);overflow-wrap:anywhere}
#aewTestDock .aew-dock-row span{grid-column:2;color:var(--fg2);font-family:var(--mono);font-size:11px;overflow-wrap:anywhere}
#aewTestDock .aew-dock-foot{display:flex;align-items:center;gap:6px;padding:6px 8px;border-top:1px solid var(--line);flex:0 0 auto}
#aewTestDock .aew-dock-legend{display:flex;flex-wrap:wrap;gap:4px 8px;flex:1;min-width:0;font:10.5px/1.3 var(--mono)}
#aewTestDock .aew-dock-foot .btn{padding:5px 11px;font-size:12px}
#aewAiTests.active{background:color-mix(in srgb,var(--accent) 18%,transparent);border-color:var(--accent);color:var(--fg)}
/* Semantic test-code tokens (no font-weight changes: textarea and highlight must keep identical glyph widths) */
.tk-str,.tk-num,.tk-lit{border-radius:3px;background:color-mix(in srgb,currentColor 11%,transparent)}
.tk-str{color:var(--code-string)}.tk-num,.tk-lit{color:var(--code-number)}
.tk-title{color:var(--fg2);font-style:italic}
.tk-kw{color:var(--code-keyword)}
.tk-pm,.tk-fn{color:var(--code-key)}
.tk-assert{color:var(--choice);text-decoration:underline;text-decoration-color:color-mix(in srgb,var(--choice) 45%,transparent);text-underline-offset:3px}
.tk-chain,.tk-punc{color:var(--fg3)}
.tk-not{color:var(--warn);background:color-mix(in srgb,var(--warn) 16%,transparent);border-radius:3px}
.tk-field,.tk-var{color:var(--fg)}
.tk-field{text-decoration:underline dotted;text-decoration-color:var(--fg3);text-underline-offset:3px}
.tk-op{color:var(--fg2)}
.tk-comment{color:var(--code-comment);font-style:italic}
/* ---------- V41 multi-tool dock ---------- */
#aewTestDock .aew-dock-panel{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;outline:none}
#aewTestDock .aew-dock-panel[hidden],#aewTestDock .aew-dock-actions[hidden],#aewTestDock [data-dock-act][hidden]{display:none!important}
#aewTestDock .aew-dock-scroll{display:block;overflow:auto;padding:10px 12px}
#aewTestDock .aew-dock-head{flex-wrap:wrap;row-gap:4px}
#aewTestDock .aew-dock-tabs{display:flex;gap:2px;flex:0 0 auto;padding:2px;border-radius:8px;background:var(--bg3)}
#aewTestDock .aew-dock-tabs [role=tab]{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border:0;border-radius:6px;background:transparent;color:var(--fg2);font:500 12px/1.3 var(--sans);cursor:pointer;white-space:nowrap}
#aewTestDock .aew-dock-tabs [role=tab]:hover{color:var(--fg)}
#aewTestDock .aew-dock-tabs [role=tab].active{background:var(--bg2);color:var(--fg);box-shadow:0 0 0 1px var(--line2)}
#aewTestDock .aew-dock-tabs [role=tab]:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
#aewTestDock .aew-dock-tabs .aew-dock-count:not(:empty){min-width:16px;padding:0 5px;border-radius:8px;background:var(--bg3);color:var(--fg2);font-size:10.5px;line-height:16px;text-align:center}
#aewTestDock .aew-dock-tabs [role=tab].active .aew-dock-count:not(:empty){background:var(--bg3)}
#aewTestDock .aew-dock-sub{flex:1 1 40px}
#aewTestDock #aewDebugStatus{margin-bottom:8px}
#aewTestDock.debug-busy #aewAiDebugOut{opacity:.55}
#aewTestDock .aew-dock-empty{padding:18px 6px;color:var(--fg3);font-size:12.5px;line-height:1.55;text-align:center}
#aewTestDock .aew-diff-summary{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 10px;margin:0 0 10px;font-size:12.5px;color:var(--fg2)}
#aewTestDock .aew-diff-summary b{color:var(--fg);font:600 12.5px var(--mono)}
#aewTestDock .aew-diff-at{margin-left:auto;color:var(--fg3);font-size:11px}
#aewTestDock .aew-diff-kind{display:inline-block;padding:1px 7px;border-radius:9px;font:500 10.5px/1.5 var(--sans);background:var(--bg3);color:var(--fg2)}
#aewTestDock .aew-diff-kind.added{color:var(--ok);background:color-mix(in srgb,var(--ok) 14%,transparent)}
#aewTestDock .aew-diff-kind.removed{color:var(--err);background:color-mix(in srgb,var(--err) 14%,transparent)}
#aewTestDock .aew-diff-kind.changed{color:var(--warn);background:color-mix(in srgb,var(--warn) 14%,transparent)}
#aewTestDock .aew-diff-kind.type{color:var(--choice);background:color-mix(in srgb,var(--choice) 14%,transparent)}
#aewTestDock .aew-diff-table-wrap{border:1px solid var(--line);border-radius:8px;overflow:auto}
#aewTestDock .aew-diff-table{width:100%;border-collapse:collapse;font-size:12px}
#aewTestDock .aew-diff-table th{position:sticky;top:0;z-index:1;padding:6px 8px;background:var(--bg3);color:var(--fg2);font-weight:500;text-align:left;border-bottom:1px solid var(--line)}
#aewTestDock .aew-diff-table td{padding:5px 8px;border-top:1px solid var(--line);vertical-align:top}
#aewTestDock .aew-diff-table tbody tr:first-child td{border-top:0}
#aewTestDock .aew-diff-path{font:12px/1.5 var(--mono);color:var(--fg);overflow-wrap:anywhere}
#aewTestDock .aew-diff-table code{font:12px/1.5 var(--mono);white-space:pre-wrap;overflow-wrap:anywhere;background:none;padding:0}
#aewTestDock .aew-diff-table td.before code{color:var(--err)}
#aewTestDock .aew-diff-table td.after code{color:var(--ok)}
#aewTestDock .aew-diff-none{color:var(--fg3)}
#aewAiDebug.active,#aewDiffBtn.active{background:color-mix(in srgb,var(--accent) 18%,transparent);border-color:var(--accent);color:var(--fg)}
#aewProModal .aew-generated-highlight .code-string{color:var(--code-string)}#aewProModal .aew-generated-highlight .code-keyword{color:var(--code-keyword);font-weight:500}#aewProModal .aew-generated-highlight .code-number{color:var(--code-number)}#aewProModal .aew-generated-highlight .code-comment{color:var(--code-comment);font-style:italic}:is(#aewProModal,#aewTestDock) .aew-ai-markdown ul,:is(#aewProModal,#aewTestDock) .aew-ai-markdown ol{margin:6px 0 10px;padding-left:22px}:is(#aewProModal,#aewTestDock) .aew-ai-markdown ul{list-style:disc outside}:is(#aewProModal,#aewTestDock) .aew-ai-markdown ol{list-style:decimal outside}:is(#aewProModal,#aewTestDock) .aew-ai-markdown li{display:list-item;margin:3px 0}:is(#aewProModal,#aewTestDock) .aew-ai-markdown li::marker{color:var(--fg3)}:is(#aewProModal,#aewTestDock) #aewAiDebugOut>:first-child{margin-top:0!important;padding-top:0!important}
#resPanel .timing-panel{min-width:0;max-width:100%;padding:2px 0 10px;box-sizing:border-box;isolation:isolate}.timing-summary{display:grid;grid-template-columns:minmax(0,1fr) max-content;gap:10px;margin-bottom:12px}
.timing-summary-item{min-width:0;border:1px solid var(--line2);border-radius:8px;background:var(--bg2);padding:10px 12px}.timing-summary-item>span{display:block;color:var(--fg3);font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;margin-bottom:5px}.timing-summary-item>strong{display:block;color:var(--fg);font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.timing-summary-item>strong small{color:var(--fg3);font-size:10px;font-weight:500}
.timing-section{border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--bg2);margin:0 0 10px;position:relative}.timing-section-title{position:static!important;display:block;height:auto!important;padding:8px 11px!important;margin:0!important;border:0!important;border-bottom:1px solid var(--line)!important;background:var(--bg3)!important;color:var(--fg2)!important;font-size:11px!important;font-weight:600!important;text-transform:uppercase;letter-spacing:.04em;box-shadow:none!important;backdrop-filter:none!important}
.timing-empty{padding:12px;color:var(--fg3);font-size:12px;line-height:1.55}.timing-table-wrap{overflow:auto;max-width:100%}.timing-table{width:100%;border-collapse:collapse;font:11.5px/1.45 var(--mono);color:var(--fg2)}.timing-table th{padding:7px 10px;text-align:left;color:var(--fg3);font-weight:500;border-bottom:1px solid var(--line);background:var(--bg2);white-space:nowrap}.timing-table td{padding:8px 10px;border-top:1px solid var(--line);white-space:nowrap}.timing-table tbody tr:first-child td{border-top:0}
.timing-kv{display:block;min-width:0}.timing-kv-row{display:grid;grid-template-columns:minmax(150px,32%) minmax(0,1fr);border-top:1px solid var(--line);font:12px/1.5 var(--mono)}.timing-kv-row:first-child{border-top:0}.timing-key{min-width:0;padding:8px 11px;color:var(--code-key);background:color-mix(in srgb,var(--bg3) 44%,transparent);word-break:break-word}.timing-value{min-width:0;padding:8px 11px;color:var(--fg2);word-break:break-word;overflow-wrap:anywhere}.timing-string{color:var(--code-string)}.timing-number{color:var(--code-number)}.timing-bool{color:var(--code-keyword)}.timing-null{color:var(--fg3);font-style:italic}
@media(max-width:760px){.timing-summary{grid-template-columns:1fr}.timing-kv-row{grid-template-columns:1fr}.timing-key{border-bottom:1px dotted var(--line)}}`;
  document.head.appendChild(st);
}
/* The helper loads before React renders the shell, so these elements may not exist at boot.
   Attach lazily and idempotently (dataset flags) whenever the DOM changes. Before V41 they were
   attached only at boot, which silently disabled response history (Diff), the Timing re-render,
   request validation/OAuth refresh on Send and the Schema/OAuth panel enhancements. */
function attachObservers(){
  /* Ctrl/Cmd+Enter used to reach the runtime directly and skip the pre-send checks.
     Route it through the Send button so both paths behave identically. */
  if(document.body&&document.body.dataset.aewSendShortcutBound!=='1'){document.body.dataset.aewSendShortcutBound='1';
    document.addEventListener('keydown',e=>{
      if(e.key!=='Enter'||!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey||bypass)return;
      const btn=$q('#send');if(!btn||btn.disabled)return;
      const el=e.target;if(el&&el.closest&&el.closest('#aewTestDock,#aewProModal,.engineering-overlay'))return;
      e.preventDefault();e.stopImmediatePropagation();btn.click();
    },true);}
  const send=$q('#send');if(send&&send.dataset.aewValidationBound!=='1'){send.dataset.aewValidationBound='1';send.addEventListener('click',beforeSend,true);}
  const reqPanel=$q('#reqPanel');if(reqPanel&&reqPanel.dataset.aewProObserved!=='1'){reqPanel.dataset.aewProObserved='1';reqPanel.addEventListener('click',handleRequestPanelAction);new MutationObserver(enhanceRequestPanel).observe(reqPanel,{subtree:true,childList:true});}
  const resHead=$q('.res-head');if(resHead&&resHead.dataset.aewControlsObserved!=='1'){resHead.dataset.aewControlsObserved='1';new MutationObserver(()=>{ensureResponseTabs();bindTiming();addToolbar();bindStaticAction('#aewDiffBtn',showDiff);bindStaticAction('#aewAiDebug',aiDebug);bindStaticAction('#aewAiTests',aiTests);}).observe(resHead,{subtree:true,childList:true});}
  const resPanel=$q('#resPanel');if(resPanel&&resPanel.dataset.aewProObserved!=='1'){resPanel.dataset.aewProObserved='1';new MutationObserver(()=>{scheduleSnapshot();const current=ctx();if(current&&current.st==='timing'&&$q('.timing-panel .side-head',resPanel))queueMicrotask(renderTimingFallback);}).observe(resPanel,{subtree:true,childList:true,characterData:true});}
  const resStat=$q('#resStat');if(resStat&&resStat.dataset.aewProObserved!=='1'){resStat.dataset.aewProObserved='1';new MutationObserver(scheduleSnapshot).observe(resStat,{subtree:true,childList:true,characterData:true});}
}
function boot(){
  ensureV36Styles();
  ensureResponseTabs();bindTiming();addToolbar();
  bindStaticAction('#aewDiffBtn',showDiff);bindStaticAction('#aewAiDebug',aiDebug);bindStaticAction('#aewAiTests',aiTests);
  attachObservers();
  enhanceRequestPanel();scheduleSnapshot();
  if(document.body&&document.body.dataset.aewResponseControlsWatch!=='1'){
    document.body.dataset.aewResponseControlsWatch='1';
    const onDom=()=>{
      if(!$q('#resTabs')&&!$q('.res-head'))return;
      attachObservers();
      ensureResponseTabs();bindTiming();addToolbar();
      bindStaticAction('#aewDiffBtn',showDiff);
      bindStaticAction('#aewAiDebug',aiDebug);
      bindStaticAction('#aewAiTests',aiTests);
    };   // V102: via AEWDom (body only, as before)
    (window.AEWDom?window.AEWDom.observe(onDom,{scope:'body'}):new MutationObserver(onDom).observe(document.body,{subtree:true,childList:true}));
  }
  document.documentElement.dataset.aewRequestNext='ready';
}
window.__AEW_PRO_ACTIONS__={diff:showDiff,aiDebug:aiDebug,aiTests:aiTests,collapseDock:dockCollapse};
window.__AEW_REQUEST_PRO_TEST__={invalidateSchemaCache,schemaFromValue,exampleFromSchema};
window.__AEW_TEST_DOCK__={tokenizeTests,splitStatements,mergeTests,validateTestScript,testTitles,open:()=>{if(!dockOpen())aiTests();},close:dockClose};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
window.addEventListener('workspace:react-ready',()=>{attachObservers();scheduleSnapshot();});
})();

if(!window.__AEW_EDITOR_VIEWPORT_FIX__){
window.__AEW_EDITOR_VIEWPORT_FIX__=true;
/* P7 editor viewport fix: native scroll does not bubble reliably, so delegated
   jQuery scroll handlers can move the textarea scrollbar without moving the
   syntax-highlight mirror. Capture the native event and keep both layers locked. */
function aewEditorSyncScroll(ta){
  if(!ta||!ta.matches||!ta.matches('.editor textarea.json-editor'))return;
  const ed=ta.closest('.editor'),hl=ed&&ed.querySelector('.hl');
  if(hl){hl.scrollTop=ta.scrollTop;hl.scrollLeft=ta.scrollLeft;}
}
function aewEditorSelection(ta){
  if(!ta||!ta.matches||!ta.matches('.editor textarea.json-editor'))return;
  const ed=ta.closest('.editor');if(ed)ed.classList.remove('has-text-selection');
}
document.addEventListener('scroll',e=>aewEditorSyncScroll(e.target),true);
(function(){
  const st=document.createElement('style');st.id='aew-script-editor-viewport-fix';
  st.textContent=`
    /* V51: Scripts — the editor is the panel's only scroller and always FITS the
       panel. It no longer carries its own clamp()/min-height/max-height, which
       made it taller than a short request pane: #reqPanel (overflow:hidden)
       then clipped the editor and cut the textarea's scrollbar off halfway.
       Size is owned by the request/response split (splitter or grip). */
    #reqPanel.aew-rp-script{display:flex!important;flex-direction:column!important;overflow:hidden!important;min-height:0!important;container:aew-script-panel/size}
    #reqPanel.aew-rp-script>.editor{flex:1 1 0!important;height:auto!important;min-height:0!important;max-height:none!important;resize:none!important;overflow:hidden!important}
    #reqPanel.aew-rp-script>.subtabs,#reqPanel.aew-rp-script>.hint,#reqPanel>.aew-edgrip{flex:none!important}
    /* Short pane: the helper hints go first; at the runtime's minimum request
       height the Pre/Post row goes too, so the editor (never the pane) keeps the
       space and its textarea can never be taller than the editor box. */
    @container aew-script-panel (max-height:250px){#reqPanel>.hint{display:none!important}}
    @container aew-script-panel (max-height:110px){#reqPanel>.subtabs{display:none!important}#reqPanel>.editor>textarea.raw,#reqPanel>.editor>.hl{padding-top:4px!important;padding-bottom:4px!important}}
    /* The global textarea.raw{min-height:150px} also applies to the transparent
       textarea layered inside .editor. Whenever the editor is shorter than 150px
       the textarea overflowed it and .editor{overflow:hidden} cut its scrollbar
       in the middle. Inside an editor both layers are exactly the editor box. */
    #reqPanel>.editor>textarea.raw,#reqPanel>.editor>.hl{min-height:0!important;max-height:none!important;height:100%!important}
    /* V51: Schema — the stylesheets pin these editors with !important heights
       (the built CSS even has height:150px!important), which silently beat the
       plain inline height a native resize writes, so the grip did nothing.
       The heights below are only defaults; the grip under each editor writes an
       inline !important height (the one layer that outranks them) AND moves the
       request/response split by the same amount, so .pane-res follows. */
    #reqPanel.aew-rp-schema{display:flex!important;flex-direction:column!important;overflow:auto!important;min-height:0!important}
    #reqPanel.aew-rp-schema>#schemaText{flex:none!important;width:100%!important;height:clamp(140px,24vh,300px)!important;min-height:96px!important;max-height:none!important;resize:none!important;overflow:auto!important;box-sizing:border-box!important}
    #aewRequestSchema{display:flex!important;flex-direction:column!important;gap:10px!important;min-height:0!important;flex:none!important}
    #aewRequestSchema #aewReqSchemaText{flex:none!important;width:100%!important;height:clamp(140px,22vh,280px)!important;min-height:96px!important;max-height:none!important;resize:none!important;overflow:auto!important;box-sizing:border-box!important}
    #aewRequestSchema>.aew-edgrip{margin:-8px 0 -4px!important}
    #aewRequestSchema .row{flex:none!important}
    .aew-edgrip{flex:none;height:12px;margin:1px 0 3px;display:flex;align-items:center;justify-content:center;cursor:row-resize;touch-action:none;user-select:none;-webkit-user-select:none;border-radius:6px}
    .aew-edgrip::before{content:"";width:44px;height:3px;border-radius:3px;background:var(--line2,var(--line));transition:background .12s,width .12s}
    .aew-edgrip:hover::before,.aew-edgrip.active::before{background:var(--accent);width:64px}
    .main.res-collapsed #reqPanel .aew-edgrip[data-mode="pane"]{display:none}
    /* V68: a full-window shield carries the drag cursor (the grip keeps pointer capture); a universal
       'body.x *' rule re-styled the whole document at the start and end of every drag */
    #aewDragShield{position:fixed;inset:0;z-index:2147483646;cursor:row-resize;background:transparent}
    .editor{border-radius:var(--r)!important;outline:1px solid var(--line)!important;outline-offset:-1px!important}
    .editor:focus-within{outline-color:var(--accent)!important;box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 28%,transparent)!important}
    .editor .hl{user-select:none!important;-webkit-user-select:none!important;border-color:transparent!important;visibility:visible!important}
    .editor textarea.raw{background:transparent!important;color:transparent!important;-webkit-text-fill-color:transparent!important}
    .editor textarea.raw::selection{background:color-mix(in srgb,var(--accent) 42%,transparent)!important;color:transparent!important;-webkit-text-fill-color:transparent!important}
  `;
  if(!document.getElementById(st.id))document.head.appendChild(st);
})();

}
