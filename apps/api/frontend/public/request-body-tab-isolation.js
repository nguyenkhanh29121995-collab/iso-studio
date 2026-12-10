/* AEW v89 — Request body tab isolation hotfix.
   The body editor is a shared DOM surface that is recreated for each request tab.
   Older delegated handlers resolve the request through state.active, so a late
   blur/input/paste from the editor being removed during a tab switch can mutate
   the newly active request. Tag every editor with its owning tab and suppress
   stale editor events before they reach those legacy handlers. */
(function(){
  'use strict';

  function state(){ return window.__AEW && window.__AEW.state; }
  function bodyEditorFrom(target){
    if(!target) return null;
    if(target.nodeType===3) target=target.parentElement;
    if(target && target.closest) return target.closest('#bodyEditor');
    return null;
  }
  function tagEditor(editor){
    const s=state();
    if(!editor || !s || !s.active) return;
    if(!editor.dataset.tabId) editor.dataset.tabId=s.active;
  }
  function tagCurrent(){ tagEditor(document.getElementById('bodyEditor')); }
  function refreshTabVisual(activeId){
    document.querySelectorAll('.rtab[data-tab]').forEach(function(tab){
      tab.classList.toggle('active', String(tab.getAttribute('data-tab'))===String(activeId));
    });
  }
  function guardStaleBodyEvent(event){
    const editor=bodyEditorFrom(event.target);
    if(!editor) return;
    tagEditor(editor);
    const s=state();
    if(!s || !s.active) return;
    const owner=editor.dataset.tabId;
    if(!owner || owner===s.active) return;

    // A detached/previous editor must never be allowed to reach the legacy
    // document-delegated handler, because that handler writes through T()/active.
    event.stopPropagation();
    if(event.stopImmediatePropagation) event.stopImmediatePropagation();
    refreshTabVisual(s.active);
  }

  function install(){
    if(!state()) { setTimeout(install,25); return; }
    tagCurrent();

    // Capture phase runs before jQuery's document-level delegated body handlers.
    ['input','beforeinput','paste','keydown','mousedown','click','blur','focusout'].forEach(function(type){
      document.addEventListener(type,guardStaleBodyEvent,true);
    });

    const onRecords=function(records){
      for(const rec of records){
        for(const node of rec.addedNodes){
          if(node.nodeType!==1) continue;
          if(node.id==='bodyEditor') tagEditor(node);
          else if(node.querySelector){
            const editor=node.querySelector('#bodyEditor');
            if(editor) tagEditor(editor);
          }
        }
      }
      tagCurrent();
    };
    const observer=new MutationObserver(onRecords); observer.__cb=onRecords;
    if(window.AEWDom) window.AEWDom.observe(records=>observer.__cb(records));   // V102: via AEWDom
    else observer.observe(document.documentElement,{childList:true,subtree:true});

    window.__AEW_REQUEST_BODY_TAB_ISOLATION__={version:'v89',tagCurrent:tagCurrent};
  }

  install();
})();
