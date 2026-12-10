/* V100 Save request → "Save to" picker.
 *
 * The dialog used a plain <select> with every collection and folder flattened into one long list (folders
 * indented with spaces and an emoji), no search, and the native dropdown drawn over the dialog. This replaces
 * it, Postman-style, with:
 *   - a search box (collections and folders, any depth; matches show their path, the match is highlighted),
 *   - a tree: collections and folders with expand arrows, request counts, the current location opened and
 *     selected,
 *   - "Saving to: Collection › Folder" above the list,
 *   - "+ New collection" at the bottom (shows the name field the dialog already has).
 * The <select> stays in the DOM (hidden) and keeps holding the value, so the dialogs' own Save handlers
 * (#sCol in the runtime, #hxSaveTarget in history-pro.js) are unchanged. Keyboard: type to search, ↑/↓ to move,
 * → / ← to open / close a folder, Enter to pick, Ctrl+Enter to Save.
 */
(function(){
  'use strict';
  if(window.AEWSaveLocation) return;
  const TARGETS='select#sCol, select#hxSaveTarget';
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const isFolder=it=>!!it&&(!!it.folder||(Array.isArray(it.items)&&(!it.req||(!it.req.method&&!it.req.url))));
  const ICON={
    col:'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5.5 6h5M5.5 8.5h5M5.5 11h3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
    dir:'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 4.2c0-.4.3-.7.7-.7h3.6l1.4 1.6h5.6c.4 0 .7.3.7.7v6.5c0 .4-.3.7-.7.7H2.7c-.4 0-.7-.3-.7-.7z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    chev:'<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    search:'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
    check:'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    plus:'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
  };

  /* collections → flat node list with parent links */
  function model(){
    const A=window.__AEW, cols=(A&&A.state&&A.state.collections)||[];
    const nodes=[], byId={};
    const add=(it,parent,depth,kind)=>{
      const kids=(it.items||[]);
      const n={id:String(it.id),name:String(it.name||(kind==='col'?'Collection':'Folder')),kind,depth,parent,
               children:[],requests:kids.filter(k=>!isFolder(k)).length};
      nodes.push(n); byId[n.id]=n; if(parent) parent.children.push(n);
      kids.forEach(k=>{ if(isFolder(k)) add(k,n,depth+1,'dir'); });
      return n;
    };
    cols.forEach(c=>add(c,null,0,'col'));
    return {nodes,byId,roots:nodes.filter(n=>!n.parent)};
  }
  const pathOf=n=>{ const p=[]; for(let x=n;x;x=x.parent) p.unshift(x.name); return p; };

  function enhance(sel){
    if(sel.__aewSaveLoc) return;
    sel.__aewSaveLoc=true;
    const M=model();
    const st={value:sel.value, open:new Set(), q:'', active:null};
    // open the way down to the current location
    for(let n=M.byId[st.value]; n; n=n.parent) st.open.add(n.id);
    const row=sel.closest('.row');
    const box=document.createElement('div');
    box.className='sl-picker';
    box.innerHTML=`<div class="sl-top">
        <label class="sl-search">${ICON.search}<input type="text" class="sl-q" data-aew-plain placeholder="Search collections and folders" autocomplete="off" spellcheck="false" aria-label="Search collections and folders"></label>
      </div>
      <div class="sl-path" aria-live="polite"></div>
      <div class="sl-list" role="tree" tabindex="-1" aria-label="Save to"></div>
      <button type="button" class="sl-newcol" data-id="__new">${ICON.plus}<span>New collection</span></button>`;
    sel.style.display='none';
    sel.setAttribute('aria-hidden','true'); sel.tabIndex=-1;
    if(row){ row.classList.add('sl-row-host'); }
    // an older runtime may already have wrapped it in the generic .cselect dropdown: hide that too
    const wrap=sel.closest('.cselect');
    if(wrap){ wrap.style.display='none'; wrap.insertAdjacentElement('afterend',box); }
    else sel.insertAdjacentElement('afterend',box);
    const modal=sel.closest('#modal'); if(modal) modal.classList.add('sl-modal');
    const $q=box.querySelector('.sl-q'), $list=box.querySelector('.sl-list'), $path=box.querySelector('.sl-path'), $new=box.querySelector('.sl-newcol');
    $new.addEventListener('click',()=>choose('__new'));

    const ensureOption=id=>{
      if([...sel.options].some(o=>o.value===id)) return true;
      const n=M.byId[id]; if(!n) return false;
      const o=document.createElement('option'); o.value=id; o.textContent=pathOf(n).join(' / '); sel.insertBefore(o,sel.querySelector('option[value="__new"]'));
      return true;
    };
    function choose(id,{focusName}={}){
      if(id!=='__new'&&!ensureOption(id)) return;
      st.value=id; sel.value=id;
      sel.dispatchEvent(new Event('change',{bubbles:true}));
      render();
      if(id==='__new'){
        const f=document.getElementById('sNewCol')||document.getElementById('hxNewCol');
        if(f&&focusName!==false) setTimeout(()=>{ f.focus(); f.select&&f.select(); },0);
      }
    }
    const hl=(text,q)=>{
      if(!q) return esc(text);
      const i=text.toLowerCase().indexOf(q); if(i<0) return esc(text);
      return esc(text.slice(0,i))+'<mark>'+esc(text.slice(i,i+q.length))+'</mark>'+esc(text.slice(i+q.length));
    };
    function visible(){
      const q=st.q;
      if(q){
        return M.nodes.filter(n=>n.name.toLowerCase().includes(q)||pathOf(n).join(' / ').toLowerCase().includes(q))
          .sort((a,b)=>(b.name.toLowerCase().includes(q))-(a.name.toLowerCase().includes(q)))
          .slice(0,200).map(n=>({n,flat:true}));
      }
      const out=[];
      const walk=list=>list.forEach(n=>{ out.push({n}); if(st.open.has(n.id)) walk(n.children); });
      walk(M.roots);
      return out;
    }
    function render(){
      const sel_=M.byId[st.value];
      $path.innerHTML=st.value==='__new'
        ? '<span class="sl-path-lbl">Saving to</span><span class="sl-crumb sl-new">New collection</span>'
        : sel_ ? '<span class="sl-path-lbl">Saving to</span>'+pathOf(sel_).map(p=>`<span class="sl-crumb">${esc(p)}</span>`).join('<span class="sl-sep">›</span>')
        : '<span class="sl-path-lbl">Pick a collection or folder</span>';
      const rows=visible(), q=st.q;
      if(!rows.some(r=>r.n.id===st.active)) st.active=(rows.find(r=>r.n.id===st.value)||rows[0]||{n:{}}).n.id||null;
      let html=rows.map(({n,flat})=>{
        const hasKids=n.children.length>0, open=st.open.has(n.id), on=n.id===st.value;
        const pad=flat?10:10+n.depth*18;
        const sub=flat&&n.parent?`<span class="sl-sub">${esc(pathOf(n.parent).join(' › '))}</span>`:'';
        return `<div class="sl-item${on?' sel':''}${n.id===st.active?' act':''}" role="treeitem" aria-selected="${on}" ${hasKids&&!flat?`aria-expanded="${open}"`:''}
            data-id="${esc(n.id)}" style="padding-left:${pad}px" title="${esc(pathOf(n).join(' / '))}">
          <span class="sl-chev${hasKids&&!flat?'':' none'}${open?' open':''}" data-toggle="${esc(n.id)}">${hasKids&&!flat?ICON.chev:''}</span>
          <span class="sl-ico ${n.kind}">${n.kind==='col'?ICON.col:ICON.dir}</span>
          <span class="sl-name"><span class="sl-nm">${hl(n.name,q)}</span>${sub}</span>
          <span class="sl-count" title="${n.requests} request${n.requests===1?'':'s'} here">${n.requests||''}</span>
          <span class="sl-tick">${on?ICON.check:''}</span>
        </div>`;
      }).join('');
      if(!rows.length) html=`<div class="sl-empty">${q?'No collection or folder matches “'+esc(st.q)+'”':'No collections yet'}</div>`;
      $list.innerHTML=html;
      $new.classList.toggle('sel',st.value==='__new');
      const a=$list.querySelector('.sl-item.act'); if(a&&a.scrollIntoView) a.scrollIntoView({block:'nearest'});
    }
    const order=()=>[...$list.querySelectorAll('.sl-item')].map(e=>e.getAttribute('data-id'));
    function move(step){
      const ids=order(); if(!ids.length) return;
      let i=ids.indexOf(st.active); i=i<0?0:Math.max(0,Math.min(ids.length-1,i+step));
      st.active=ids[i]; render();
    }

    $list.addEventListener('mousedown',e=>{ if(e.target.closest('.sl-item')) e.preventDefault(); });   // keep focus in the search box
    $list.addEventListener('click',e=>{
      const tog=e.target.closest('[data-toggle]');
      const item=e.target.closest('.sl-item'); if(!item) return;
      const id=item.getAttribute('data-id');
      if(tog&&!tog.classList.contains('none')){ st.open.has(id)?st.open.delete(id):st.open.add(id); st.active=id; render(); return; }
      st.active=id;
      if(st.q&&id!=='__new'){ for(let n=M.byId[id]; n; n=n.parent) st.open.add(n.id); }
      choose(id);
    });
    $list.addEventListener('dblclick',e=>{
      const item=e.target.closest('.sl-item'); if(!item) return;
      const id=item.getAttribute('data-id'), n=M.byId[id];
      if(n&&n.children.length&&!st.q){ st.open.has(id)?st.open.delete(id):st.open.add(id); render(); }
    });
    $q.addEventListener('input',()=>{ st.q=$q.value.trim().toLowerCase(); st.active=null; render(); });
    $q.addEventListener('keydown',e=>{
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); move(e.key==='ArrowDown'?1:-1); }
      else if((e.key==='ArrowRight'||e.key==='ArrowLeft')&&!st.q&&st.active&&M.byId[st.active]&&$q.selectionStart===$q.value.length){
        const n=M.byId[st.active];
        if(e.key==='ArrowRight'&&n.children.length&&!st.open.has(n.id)){ e.preventDefault(); st.open.add(n.id); render(); }
        else if(e.key==='ArrowLeft'){ e.preventDefault(); if(st.open.has(n.id)) st.open.delete(n.id); else if(n.parent) st.active=n.parent.id; render(); }
      }
      else if(e.key==='Enter'&&!(e.ctrlKey||e.metaKey)){
        e.preventDefault(); e.stopPropagation();
        if(st.active){ if(st.q&&st.active!=='__new'){ for(let n=M.byId[st.active]; n; n=n.parent) st.open.add(n.id); } choose(st.active); }
      }
      else if(e.key==='Escape'&&st.q){ e.preventDefault(); e.stopPropagation(); $q.value=''; st.q=''; render(); }
    });
    // Ctrl+Enter anywhere in the dialog saves
    if(modal&&!modal.__slSaveKey){
      modal.__slSaveKey=true;
      modal.addEventListener('keydown',e=>{
        if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&modal.querySelector('.sl-picker')){
          const b=modal.querySelector('#doSave, #hxDoSave'); if(b){ e.preventDefault(); e.stopPropagation(); b.click(); }
        }
      });
    }
    // Enter in the Name field saves (as it always felt like it should)
    const name=modal&&modal.querySelector('#sName, #hxSaveName');
    if(name&&!name.__slEnter){
      name.__slEnter=true;
      name.addEventListener('keydown',e=>{ if(e.key==='Enter'&&!e.isComposing){ const b=modal.querySelector('#doSave, #hxDoSave'); if(b){ e.preventDefault(); b.click(); } } });
    }
    // keep in step if something else changes the select
    sel.addEventListener('change',()=>{ if(sel.value!==st.value){ st.value=sel.value; render(); } });
    render();
  }


  const CSS=`
#modal.sl-modal{width:min(600px,94vw);max-width:94vw}
#modal.sl-modal .mbody{display:flex;flex-direction:column;gap:2px}
#modal.sl-modal .row.sl-row-host{align-items:flex-start;flex-wrap:nowrap}
#modal.sl-modal .row.sl-row-host>label{padding-top:9px}
#modal.sl-modal .mbody>.row>label{min-width:64px}
.sl-picker{flex:1;min-width:0;display:flex;flex-direction:column;border:1px solid var(--line2,#3d3d3d);border-radius:8px;background:var(--input,var(--bg,#1a1a1a));overflow:hidden}
.sl-top{padding:8px 8px 6px;border-bottom:1px solid var(--line,#333)}
.sl-search{display:flex;align-items:center;gap:8px;height:30px;padding:0 10px;border-radius:6px;background:var(--bg3,#262626);color:var(--fg3,#6f6f6f);border:1px solid transparent;cursor:text}
.sl-search:focus-within{border-color:var(--choice,#3b9dfd);box-shadow:0 0 0 2px var(--choice-soft,rgba(59,157,253,.3))}
/* V102: the field opts out of the themes' generic input styling with data-aew-plain (no specificity contest) */
#modal .sl-picker .sl-search input.sl-q{background-image:none!important;transition:none!important;flex:1;min-width:0;width:auto;height:28px;min-height:0;margin:0;border:0!important;outline:0!important;background:transparent!important;box-shadow:none!important;border-radius:0!important;color:var(--fg,#e6e6e6);font:inherit;font-size:13px;padding:0!important}
.sl-search input::placeholder{color:var(--fg3,#6f6f6f)}
.sl-path{display:flex;align-items:center;flex-wrap:wrap;gap:4px;padding:7px 12px;font-size:12px;color:var(--fg2,#a6a6a6);border-bottom:1px solid var(--line,#333);min-height:30px;box-sizing:border-box}
.sl-path-lbl{color:var(--fg3,#6f6f6f);margin-right:4px}
.sl-crumb{color:var(--fg,#e6e6e6);font-weight:600;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sl-crumb.sl-new{color:var(--accent,#ff6c37)}
.sl-sep{color:var(--fg3,#6f6f6f)}
.sl-list{height:min(300px,42vh);overflow:auto;padding:4px;outline:0;scrollbar-width:thin}
.sl-item{display:flex;align-items:center;gap:6px;height:30px;padding-right:8px;border-radius:6px;cursor:pointer;color:var(--fg,#e6e6e6);font-size:13px;user-select:none;box-sizing:border-box}
.sl-item:hover{background:var(--hover,#2d2d2d)}
.sl-item.act{background:var(--hover,#2d2d2d);box-shadow:inset 0 0 0 1px var(--line2,#3d3d3d)}
.sl-item.sel{background:var(--choice-soft,rgba(59,157,253,.22));box-shadow:none}
.sl-item.sel .sl-nm{font-weight:600}
.sl-chev{flex:none;width:18px;height:18px;display:inline-flex;align-items:center;justify-content:center;border-radius:4px;color:var(--fg3,#6f6f6f);transition:transform .12s var(--ease,ease)}
.sl-chev:not(.none):hover{background:var(--bg3,#262626);color:var(--fg,#e6e6e6)}
.sl-chev.open{transform:rotate(90deg)}
.sl-ico{flex:none;display:inline-flex;color:var(--fg2,#a6a6a6)}
.sl-ico.col{color:var(--fg2,#a6a6a6)}
.sl-ico.dir{color:var(--warn,#e5b454)}
.sl-ico.plus{color:var(--choice,#3b9dfd)}
.sl-name{flex:1;min-width:0;display:flex;align-items:baseline;gap:8px;overflow:hidden}
.sl-nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sl-nm mark{background:transparent;color:var(--choice,#3b9dfd);font-weight:700}
.sl-sub{flex:1;min-width:0;font-size:11.5px;color:var(--fg3,#6f6f6f);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sl-count{flex:none;min-width:18px;text-align:right;font-size:11px;color:var(--fg3,#6f6f6f);font-variant-numeric:tabular-nums}
.sl-tick{flex:none;width:16px;display:inline-flex;color:var(--choice,#3b9dfd)}
.sl-newcol{display:flex;align-items:center;gap:8px;height:34px;padding:0 14px;border:0;border-top:1px solid var(--line,#333);background:transparent;color:var(--choice,#3b9dfd);font:inherit;font-size:13px;cursor:pointer;text-align:left}
.sl-newcol:hover{background:var(--hover,#2d2d2d)}
.sl-newcol.sel{background:var(--choice-soft,rgba(59,157,253,.22));font-weight:600}
.sl-empty{padding:18px 12px;text-align:center;color:var(--fg3,#6f6f6f);font-size:12.5px}
`;
  function injectCss(){ if(document.getElementById('aew-save-location-css')) return; const st=document.createElement('style'); st.id='aew-save-location-css'; st.textContent=CSS; (document.head||document.documentElement).appendChild(st); }
  function scan(root){ (root||document).querySelectorAll(TARGETS).forEach(enhance); }
  function start(){
    injectCss();
    scan();
    const onMuts=muts=>{
      for(const m of muts) for(const n of m.addedNodes){
        if(n.nodeType!==1) continue;
        if(n.matches&&n.matches(TARGETS)) enhance(n);
        else if(n.querySelector&&n.querySelector(TARGETS)) scan(n);
      }
    };   // V102: via AEWDom
    (window.AEWDom?window.AEWDom.observe(onMuts,{scope:'body'}):new MutationObserver(onMuts).observe(document.body,{childList:true,subtree:true}));
  }
  window.AEWSaveLocation={enhance,scan};
  if(document.body) start(); else document.addEventListener('DOMContentLoaded',start);
})();
