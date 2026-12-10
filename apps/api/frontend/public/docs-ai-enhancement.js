(function(){
  'use strict';
  if(window.__API_WORKSPACE_DOCS_AI_ENHANCEMENT__) return;
  window.__API_WORKSPACE_DOCS_AI_ENHANCEMENT__=true;

  function cleanText(value){ return String(value||'').replace(/\s+/g,' ').trim(); }
  function rowDescription(row){
    const cells=row&&row.children?Array.from(row.children):[];
    const cell=cells[cells.length-1];
    if(!cell) return '';
    const input=cell.querySelector('input,textarea');
    const value=input?String(input.value||'').trim():cleanText(cell.textContent);
    return value==='—'?'':value;
  }
  function rowType(row){
    const cells=row&&row.children?Array.from(row.children):[];
    if(cells.length<2) return '';
    // Parameter tables have Name/In/Type/Description; schema tables Name/Type/Description.
    return cleanText(cells.length>=4?cells[2].textContent:cells[1].textContent);
  }
  function fieldRows(table,bucket,prefix,output){
    const tbody=table&&table.tBodies&&table.tBodies[0];
    if(!tbody) return;
    const rows=Array.from(tbody.children);
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(row.classList.contains('sw-nest')) continue;
      const nameEl=row.querySelector(':scope > .sw-fname, :scope > td.sw-fname');
      if(!nameEl) continue;
      const name=cleanText(nameEl.textContent);
      if(!name) continue;
      const type=rowType(row);
      const key=prefix?prefix+name:name;
      output.push({bucket,key,name,type,in:bucket==='responseFields'?'response':'body',description:rowDescription(row)});
      const next=rows[i+1];
      if(next&&next.classList.contains('sw-nest')){
        const nested=next.querySelector('table.sw-table');
        if(nested){
          const childPrefix=key+(/\barray\b/i.test(type)?'[].':'.');
          fieldRows(nested,bucket,childPrefix,output);
        }
      }
    }
  }
  function sectionHeading(table,opBody){
    let node=table;
    while(node&&node!==opBody){
      let prev=node.previousElementSibling;
      while(prev){
        if(prev.classList&&prev.classList.contains('sw-h')) return cleanText(prev.textContent).toLowerCase();
        prev=prev.previousElementSibling;
      }
      node=node.parentElement;
    }
    return '';
  }
  function collectOperation(op){
    const head=op.querySelector('.sw-op-head');
    const id=(op.getAttribute('data-doc-op')||(head&&head.getAttribute('data-op'))||'').trim();
    if(!id) return null;
    const body=op.querySelector('.sw-op-body');
    const targets=[];
    if(body){
      // New renderer exposes exact semantic keys. Prefer them when available.
      const semantic=body.querySelectorAll('[data-doc-bucket][data-doc-key]');
      if(semantic.length){
        semantic.forEach(row=>targets.push({
          bucket:row.getAttribute('data-doc-bucket')||'',
          key:row.getAttribute('data-doc-key')||'',
          name:row.getAttribute('data-doc-name')||'',
          type:row.getAttribute('data-doc-type')||'',
          in:row.getAttribute('data-doc-in')||'',
          description:rowDescription(row)
        }));
      }else{
        // Compatibility with the already-built production bundle.
        Array.from(body.querySelectorAll(':scope > table.sw-table')).forEach(table=>{
          const heading=sectionHeading(table,body);
          const rows=Array.from((table.tBodies[0]&&table.tBodies[0].children)||[]).filter(r=>!r.classList.contains('sw-nest'));
          if(heading.indexOf('parameters')===0){
            rows.forEach(row=>{
              const cells=Array.from(row.children);
              if(cells.length<4) return;
              const name=cleanText(cells[0].textContent), location=cleanText(cells[1].textContent).toLowerCase();
              if(!name) return;
              targets.push({bucket:location==='header'?'headers':'params',key:name,name,type:cleanText(cells[2].textContent),in:location,description:rowDescription(row)});
            });
          }else if(heading.indexOf('request body')===0){
            const headerNames=Array.from(table.querySelectorAll('thead th')).map(th=>cleanText(th.textContent).toLowerCase());
            if(headerNames[1]==='value'){
              rows.forEach(row=>{
                const cells=Array.from(row.children); const name=cleanText(cells[0]&&cells[0].textContent);
                if(name) targets.push({bucket:'bodyForm',key:name,name,type:'string',in:'body',description:rowDescription(row)});
              });
            }else fieldRows(table,'bodyFields','',targets);
          }else if(heading.indexOf('responses')===0){
            fieldRows(table,'responseFields','',targets);
          }
        });
      }
    }
    return {
      id,
      method:op.getAttribute('data-doc-method')||cleanText(op.querySelector('.sw-method')?.textContent),
      url:op.getAttribute('data-doc-url')||cleanText(op.querySelector('.sw-path')?.textContent),
      name:op.getAttribute('data-doc-name')||cleanText(op.querySelector('.sw-op-sum')?.textContent),
      summary:cleanText(op.querySelector('.sw-op-sum')?.textContent),
      description:cleanText(op.querySelector('.sw-op-desc')?.textContent),
      targets
    };
  }
  function collectDocsOut(){
    const root=document.getElementById('docsOut');
    if(!root) return null;
    const operations=Array.from(root.querySelectorAll('.sw-op')).map(collectOperation).filter(Boolean);
    if(!operations.length) return null;
    return {
      sourceElementId:'docsOut',
      collection:{
        title:cleanText(root.querySelector('.sw-title')?.textContent),
        description:cleanText(root.querySelector('.sw-info-desc')?.textContent)
      },
      operations
    };
  }

  function moveApiKeyBelowModel(){
    const pane=document.getElementById('aiPane');
    if(!pane) return;
    const rows=Array.from(pane.querySelectorAll('.drawer-body > .row'));
    const model=rows.find(r=>cleanText(r.querySelector('label')?.textContent).toLowerCase()==='model');
    const key=rows.find(r=>cleanText(r.querySelector('label')?.textContent).toLowerCase()==='api key');
    if(!model||!key||model.nextElementSibling===key) return;
    let keyHint=key.nextElementSibling;
    if(!(keyHint&&keyHint.classList&&keyHint.classList.contains('hint')&&/get .*key|runs entirely/i.test(cleanText(keyHint.textContent)))) keyHint=null;
    model.insertAdjacentElement('afterend',key);
    if(keyHint) key.insertAdjacentElement('afterend',keyHint);
  }

  function installJqueryHooks(){
    const $=window.jQuery;
    if(!$||!$.ajaxPrefilter) return false;
    if(window.__API_WORKSPACE_DOCS_AI_PREFILTER__) return true;
    window.__API_WORKSPACE_DOCS_AI_PREFILTER__=true;
    $.ajaxPrefilter(function(options){
      try{
        if(!/\/api\/docs\/ai\//.test(String(options.url||''))) return;
        const method=String(options.type||options.method||'GET').toUpperCase();
        if(method!=='POST') return;
        let body=options.data;
        if(typeof body==='string') body=JSON.parse(body||'{}');
        if(!body||typeof body!=='object'||!body.preview||body.proposal||body.domContract) return;
        const contract=collectDocsOut();
        if(!contract) return;
        body.domContract=contract;
        options.data=JSON.stringify(body);
        options.contentType=options.contentType||'application/json';
      }catch(err){ console.warn('[AI Docs] Could not attach #docsOut contract',err); }
    });
    return true;
  }

  const observer=new MutationObserver(function(){ moveApiKeyBelowModel(); });
  function start(){
    moveApiKeyBelowModel();
    if(window.AEWDom) window.AEWDom.observe(moveApiKeyBelowModel,{batch:true});   // V102: once per frame, via AEWDom
    else observer.observe(document.documentElement,{subtree:true,childList:true});
    let tries=0;
    const timer=setInterval(function(){
      tries++;
      if(installJqueryHooks()||tries>120) clearInterval(timer);
    },100);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
