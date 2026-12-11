/* AEW Help Center (V26) — onboarding for new users.
 *
 *  • "?" button in the top bar (and F1) opens the Help Center in the app's own modal: searchable topics
 *    (getting started, sending requests, environments & variables, collections, scripts & tests,
 *    runner, history & compare, docs & changelog, shortcuts, troubleshooting), in English or
 *    Vietnamese, each with a "Show me" link into the guided tour.
 *  • Guided tour: a spotlight walks through the real UI (sidebar, URL bar, Send, environment, request
 *    tabs, response, history, collections, runner, quick actions, help). ← → / Enter / Esc work; steps
 *    whose element is not on screen are skipped.
 *  • First visit: a small, non-blocking "New here?" card offers the tour (never on automated runs).
 */
(function(){
  'use strict';
  if(window.AEWHelp) return;
  const LS_DONE='aew.onboarding.v1', LS_LANG='aew.help.lang';
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const MOD=/Mac|iPhone|iPad/.test(navigator.platform||'')?'⌘':'Ctrl';
  const k=(...keys)=>keys.map(x=>`<kbd>${esc(x)}</kbd>`).join('');
  const lang=()=>{ try{ return localStorage.getItem(LS_LANG)||((navigator.language||'').startsWith('vi')?'vi':'en'); }catch(_){ return 'en'; } };

  /* ------------------------------------------------------------------ tour */
  const STEPS=[
    {id:'sidebar',el:()=>document.querySelector('[data-left-panel="collections"]'),
      en:['Collections','Your saved requests live here, grouped in collections and folders. Click a collection name to open its page (docs, auth, scripts, variables, runs, changelog).'],
      vi:['Collections','Các request đã lưu nằm ở đây, nhóm theo collection và folder. Bấm tên collection để mở trang của nó (tài liệu, auth, scripts, biến, lịch sử chạy, changelog).']},
    {id:'tabs',el:()=>document.getElementById('tabstrip'),
      en:['Tabs','Every request, collection page or run opens as a tab. Italic tabs are previews and get replaced by the next one you open.'],
      vi:['Tab','Mỗi request, trang collection hay lần chạy mở ra thành một tab. Tab chữ nghiêng là tab xem trước, sẽ được thay khi bạn mở mục khác.']},
    {id:'url',el:()=>document.getElementById('url'),
      en:['Method & URL','Pick the method and type the URL. Use {{variables}} from the active environment — the line below shows the resolved URL.'],
      vi:['Method & URL','Chọn method và nhập URL. Dùng {{biến}} của environment đang chọn — dòng bên dưới hiện URL sau khi thay biến.']},
    {id:'send',el:()=>document.getElementById('send'),
      en:['Send',`Sends the request (${MOD}+Enter). ${MOD}+S saves it into its collection.`],
      vi:['Send',`Gửi request (${MOD}+Enter). ${MOD}+S để lưu vào collection.`]},
    {id:'env',el:()=>document.getElementById('envPicker')||document.getElementById('envButton'),
      en:['Environment','Switch between DEV / UAT / … here. Variables resolve environment first, then collection, then global.'],
      vi:['Environment','Chuyển giữa DEV / UAT / … ở đây. Biến được lấy theo thứ tự: environment → collection → global.']},
    {id:'reqtabs',el:()=>document.getElementById('reqTabs'),
      en:['Request details','Params, Authorization (incl. “Inherit auth from parent”), Headers, Body, Scripts (pre-request & tests), Settings.'],
      vi:['Chi tiết request','Params, Authorization (có “Inherit auth from parent”), Headers, Body, Scripts (pre-request & test), Settings.']},
    {id:'response',el:()=>document.querySelector('.res-head')||document.getElementById('resPanel'),
      en:['Response','Body (Pretty/Tree/Table/Raw), Cookies, Headers, Test results and Timing. History ▾ shows earlier responses of this request; Diff compares them.'],
      vi:['Response','Body (Pretty/Tree/Table/Raw), Cookies, Headers, kết quả Test và Timing. History ▾ xem các response trước của request; Diff để so sánh.']},
    {id:'history',el:()=>document.querySelector('[data-left-panel="history"]'),
      en:['History','Everything you sent, by day, with search and filters. Click to open, ⇄ to compare, right-click for more.'],
      vi:['History','Mọi request đã gửi, theo ngày, có tìm kiếm và bộ lọc. Bấm để mở, ⇄ để so sánh, chuột phải để có thêm thao tác.']},
    {id:'runner',el:()=>document.querySelector('#sideBody [data-run]')||document.querySelector('[data-left-panel="collections"]'),
      en:['Collection Runner','▶ on a collection runs all its requests with iterations, data files and tests; results keep a full console log.'],
      vi:['Collection Runner','▶ trên collection để chạy toàn bộ request, có iterations, file dữ liệu và test; kết quả có console log đầy đủ.']},
    {id:'quick',el:()=>{ const e=[...document.querySelectorAll('button,[role="button"],div,span')].filter(x=>/Quick actions/.test(x.textContent||'')&&x.offsetParent).sort((a,b)=>a.textContent.length-b.textContent.length)[0]; return e?(e.closest('button,[role="button"]')||e.parentElement||e):null; },
      en:['Quick actions',`${MOD}+K finds any request, collection or command. ${MOD}+/ lists all shortcuts.`],
      vi:['Quick actions',`${MOD}+K để tìm request, collection hay lệnh bất kỳ. ${MOD}+/ xem toàn bộ phím tắt.`]},
    {id:'help',el:()=>document.getElementById('aewHelpBtn'),
      en:['Help is here','Open this Help Center any time with the ? button or F1.'],
      vi:['Trợ giúp ở đây','Mở Help Center bất cứ lúc nào bằng nút ? hoặc phím F1.']}
  ];
  let tour=null;
  function startTour(fromId){
    closeWelcome(); closeModal();
    const steps=STEPS.filter(s=>{ const e=s.el(); return e&&e.getClientRects().length; });
    if(!steps.length) return;
    let i=Math.max(0,steps.findIndex(s=>s.id===fromId));
    const root=document.createElement('div'); root.className='aew-tour'; root.innerHTML='<div class="aew-tour-dim" data-d="t"></div><div class="aew-tour-dim" data-d="b"></div><div class="aew-tour-dim" data-d="l"></div><div class="aew-tour-dim" data-d="r"></div><div class="aew-tour-spot"></div><div class="aew-tour-card" role="dialog" aria-live="polite"></div>';
    document.body.appendChild(root);
    const spot=root.querySelector('.aew-tour-spot'), card=root.querySelector('.aew-tour-card');
    const show=()=>{
      const s=steps[i], el=s.el(); if(!el){ return next(); }
      el.scrollIntoView({block:'nearest',inline:'nearest'});
      const r=el.getBoundingClientRect(), pad=6;
      const L=r.left-pad, T=r.top-pad, W=r.width+pad*2, H=r.height+pad*2;
      Object.assign(spot.style,{left:L+'px',top:T+'px',width:W+'px',height:H+'px'});
      // four dim panels around the hole (a huge box-shadow spread is not painted reliably)
      const d=k=>root.querySelector(`.aew-tour-dim[data-d="${k}"]`);
      Object.assign(d('t').style,{left:'0',top:'0',width:'100vw',height:Math.max(0,T)+'px'});
      Object.assign(d('b').style,{left:'0',top:(T+H)+'px',width:'100vw',height:Math.max(0,innerHeight-T-H)+'px'});
      Object.assign(d('l').style,{left:'0',top:T+'px',width:Math.max(0,L)+'px',height:H+'px'});
      Object.assign(d('r').style,{left:(L+W)+'px',top:T+'px',width:Math.max(0,innerWidth-L-W)+'px',height:H+'px'});
      const [title,text]=s[lang()]||s.en;
      card.innerHTML=`<div class="aew-tour-step">${i+1} / ${steps.length}</div><h4>${esc(title)}</h4><p>${esc(text)}</p>
        <div class="aew-tour-actions"><button type="button" class="mini" data-tour="skip">${lang()==='vi'?'Bỏ qua':'Skip tour'}</button><span style="flex:1"></span>
        ${i?`<button type="button" class="mini" data-tour="back">${lang()==='vi'?'Quay lại':'Back'}</button>`:''}
        <button type="button" class="btn primary" data-tour="next">${i===steps.length-1?(lang()==='vi'?'Xong':'Done'):(lang()==='vi'?'Tiếp':'Next')}</button></div>`;
      card.classList.remove('in'); void card.offsetWidth; card.classList.add('in');
      const cw=card.offsetWidth||320, ch=card.offsetHeight||160;
      let left=r.left, top=r.bottom+14;
      if(top+ch>innerHeight-12) top=Math.max(12,r.top-ch-14);
      if(top<12) { top=Math.min(innerHeight-ch-12,r.top); left=r.right+14; }
      left=Math.max(12,Math.min(left,innerWidth-cw-12));
      Object.assign(card.style,{left:left+'px',top:top+'px'});
      const b=card.querySelector('[data-tour="next"]'); if(b) b.focus({preventScroll:true});
    };
    const next=()=>{ if(i<steps.length-1){ i++; show(); } else end(true); };
    const back=()=>{ if(i>0){ i--; show(); } };
    const end=done=>{ root.remove(); document.removeEventListener('keydown',onKey,true); removeEventListener('resize',show); tour=null; markDone(); if(done) toast(lang()==='vi'?'Hoàn tất hướng dẫn — nhấn ? hoặc F1 để xem lại.':'Tour finished — press ? or F1 to see help again.'); };
    const onKey=e=>{ if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); end(false); } else if(e.key==='ArrowRight'||e.key==='Enter'){ e.preventDefault(); e.stopPropagation(); next(); } else if(e.key==='ArrowLeft'){ e.preventDefault(); e.stopPropagation(); back(); } };
    card.addEventListener('click',e=>{ const a=e.target.closest('[data-tour]'); if(!a) return; if(a.dataset.tour==='next') next(); else if(a.dataset.tour==='back') back(); else end(false); });
    document.addEventListener('keydown',onKey,true); addEventListener('resize',show);
    tour={next,back,end}; show();
  }

  /* --------------------------------------------------------------- topics */
  const TOPICS=[
    {id:'start',tour:'sidebar',en:['Getting started',`
      <p>API Studio sends HTTP requests, keeps them organised and documents them — like Postman, running locally.</p>
      <ol><li><b>Left rail</b>: Collections, Environments, History, Flows, Knowledge.</li>
      <li><b>Sidebar</b>: the tree for the selected rail item.</li>
      <li><b>Tabs</b>: requests, collection pages and run results.</li>
      <li><b>Request</b> (top) and <b>Response</b> (bottom), with Console / Monitor log in the footer.</li></ol>
      <p><b>Your first request:</b> ${k(MOD,'T')} or <b>+</b> for a new tab → type a URL → ${k(MOD,'Enter')} → ${k(MOD,'S')} to save it into a collection.</p>`],
      vi:['Bắt đầu',`
      <p>API Studio dùng để gửi HTTP request, sắp xếp và viết tài liệu cho chúng — giống Postman nhưng chạy trên máy bạn.</p>
      <ol><li><b>Thanh bên trái</b>: Collections, Environments, History, Flows, Knowledge.</li>
      <li><b>Sidebar</b>: cây thư mục của mục đang chọn.</li>
      <li><b>Tab</b>: request, trang collection và kết quả chạy.</li>
      <li><b>Request</b> (trên) và <b>Response</b> (dưới); Console / Monitor log ở chân trang.</li></ol>
      <p><b>Request đầu tiên:</b> ${k(MOD,'T')} hoặc <b>+</b> để mở tab mới → nhập URL → ${k(MOD,'Enter')} → ${k(MOD,'S')} để lưu vào collection.</p>`]},
    {id:'send',tour:'url',en:['Sending requests',`
      <ul><li>Choose the <b>method</b>, type the <b>URL</b>; query params sync with the <b>Params</b> table.</li>
      <li><b>Authorization</b>: Bearer, Basic, API key, OAuth 2.0 — or <b>Inherit auth from parent</b> to use the collection's.</li>
      <li><b>Body</b>: raw JSON/XML/text, form-data (files), x-www-form-urlencoded.</li>
      <li><b>Code</b> generates cURL and other snippets; <b>Docs</b> documents the request.</li>
      <li>Send with ${k(MOD,'Enter')}; the response shows status, time and size. <b>History ▾</b> on the response lists earlier responses of this request.</li></ul>`],
      vi:['Gửi request',`
      <ul><li>Chọn <b>method</b>, nhập <b>URL</b>; query params đồng bộ với bảng <b>Params</b>.</li>
      <li><b>Authorization</b>: Bearer, Basic, API key, OAuth 2.0 — hoặc <b>Inherit auth from parent</b> để dùng auth của collection.</li>
      <li><b>Body</b>: raw JSON/XML/text, form-data (có file), x-www-form-urlencoded.</li>
      <li><b>Code</b> sinh lệnh cURL và đoạn mã khác; <b>Docs</b> để viết tài liệu cho request.</li>
      <li>Gửi bằng ${k(MOD,'Enter')}; response hiện status, thời gian, dung lượng. <b>History ▾</b> trên response liệt kê các response trước của request.</li></ul>`]},
    {id:'env',tour:'env',en:['Environments & variables',`
      <ul><li>Create environments (DEV, UAT…) in the <b>Environments</b> rail; pick one in the top bar.</li>
      <li>Use <code>{{name}}</code> anywhere. Green = resolved, red = missing. Edit a value directly on the resolved-URL line.</li>
      <li>Precedence: <b>environment › collection › global</b>. Collection variables live in the collection page › Variables.</li>
      <li>Scripts can set values: <code>pm.environment.set("token", …)</code>.</li></ul>`],
      vi:['Environment & biến',`
      <ul><li>Tạo environment (DEV, UAT…) ở mục <b>Environments</b> bên trái; chọn trên thanh trên cùng.</li>
      <li>Dùng <code>{{tên}}</code> ở bất kỳ đâu. Xanh = có giá trị, đỏ = chưa định nghĩa. Có thể sửa giá trị ngay trên dòng URL đã resolve.</li>
      <li>Thứ tự ưu tiên: <b>environment › collection › global</b>. Biến collection nằm ở trang collection › Variables.</li>
      <li>Script có thể gán giá trị: <code>pm.environment.set("token", …)</code>.</li></ul>`]},
    {id:'collections',tour:'sidebar',en:['Collections',`
      <ul><li>Group requests in collections and folders (right-click for Add request / folder, Rename, Duplicate, Export, Delete).</li>
      <li>Click a collection's name for its page: <b>Overview</b>, <b>Documentation</b>, <b>Authorization</b> (inherited by requests), <b>Scripts</b> (run for every request), <b>Variables</b>, <b>Runs</b>, <b>Changelog</b>.</li>
      <li>On that page press ${k('?')} for its shortcuts (${k('O')} ${k('D')} ${k('A')} ${k('S')} ${k('V')} ${k('R')} ${k('C')}, ${k('N')} new request, ${k(MOD,'Enter')} run).</li></ul>`],
      vi:['Collections',`
      <ul><li>Nhóm request theo collection và folder (chuột phải để Thêm request / folder, Đổi tên, Nhân bản, Export, Xoá).</li>
      <li>Bấm tên collection để mở trang: <b>Overview</b>, <b>Documentation</b>, <b>Authorization</b> (request kế thừa), <b>Scripts</b> (chạy cho mọi request), <b>Variables</b>, <b>Runs</b>, <b>Changelog</b>.</li>
      <li>Trên trang đó nhấn ${k('?')} để xem phím tắt (${k('O')} ${k('D')} ${k('A')} ${k('S')} ${k('V')} ${k('R')} ${k('C')}, ${k('N')} request mới, ${k(MOD,'Enter')} chạy).</li></ul>`]},
    {id:'scripts',tour:'reqtabs',en:['Scripts & tests',`
      <p><b>Pre-request</b> runs before sending; <b>Post-response</b> after. Type <code>pm.</code> for suggestions, use the Snippets on the collection page.</p>
      <pre>pm.test("Status is 200", () =&gt; pm.response.to.have.status(200));
const json = pm.response.json();
pm.environment.set("token", json.token);</pre>
      <p>Collection scripts run before each request's own script, in Send and in the Runner.</p>`],
      vi:['Scripts & test',`
      <p><b>Pre-request</b> chạy trước khi gửi; <b>Post-response</b> chạy sau. Gõ <code>pm.</code> để có gợi ý, dùng Snippets ở trang collection.</p>
      <pre>pm.test("Status is 200", () =&gt; pm.response.to.have.status(200));
const json = pm.response.json();
pm.environment.set("token", json.token);</pre>
      <p>Script của collection chạy trước script riêng của từng request, cả khi Send lẫn trong Runner.</p>`]},
    {id:'runner',tour:'runner',en:['Collection Runner',`
      <ul><li>▶ on a collection (or ${k(MOD,'Enter')} on its page) opens the Runner: pick requests, iterations, delay, a CSV/JSON data file.</li>
      <li><b>Advanced settings</b>: keep variable values, stop on error, cookies, persist responses, logs.</li>
      <li>Results: per-request tests, a full <b>Console Log</b>, Run Again, export. <b>Schedule</b> creates a monitor; <b>Performance</b> simulates virtual users.</li>
      <li>All runs are listed on the collection page › Runs (Functional / Scheduled / Performance).</li></ul>`],
      vi:['Collection Runner',`
      <ul><li>▶ trên collection (hoặc ${k(MOD,'Enter')} ở trang collection) để mở Runner: chọn request, số iterations, delay, file dữ liệu CSV/JSON.</li>
      <li><b>Advanced settings</b>: giữ giá trị biến, dừng khi lỗi, cookie, lưu response, log.</li>
      <li>Kết quả: test từng request, <b>Console Log</b> đầy đủ, Run Again, export. <b>Schedule</b> tạo monitor; <b>Performance</b> giả lập nhiều người dùng.</li>
      <li>Mọi lần chạy nằm ở trang collection › Runs (Functional / Scheduled / Performance).</li></ul>`]},
    {id:'history',tour:'history',en:['History & comparing responses',`
      <ul><li>The <b>History</b> rail lists every request by day — search, filter by method/status, multi-select (${k(MOD,'Click')} / ${k('Shift','Click')}), delete, save to a collection.</li>
      <li>Single click opens a preview tab; double click keeps it.</li>
      <li>⇄ or <b>Diff</b> compares two responses side by side (JSON/XML beautified, unchanged lines folded).</li></ul>`],
      vi:['History & so sánh response',`
      <ul><li>Mục <b>History</b> liệt kê mọi request theo ngày — tìm kiếm, lọc theo method/status, chọn nhiều (${k(MOD,'Click')} / ${k('Shift','Click')}), xoá, lưu vào collection.</li>
      <li>Bấm một lần mở tab xem trước; bấm đúp để giữ tab.</li>
      <li>⇄ hoặc <b>Diff</b> so sánh hai response song song (tự format JSON/XML, gập các dòng giống nhau).</li></ul>`]},
    {id:'docs',tour:'sidebar',en:['Documentation & changelog',`
      <ul><li>Collection page › <b>Documentation</b>: write Markdown for the collection, folders and requests (toolbar, Split preview, ${k(MOD,'B')} ${k(MOD,'K')}…). Each request shows example request (cURL/HTTP) and its latest response.</li>
      <li>Tokens, cookies and keys are hidden in docs until you reveal them.</li>
      <li><b>Changelog</b> records every edit with before/after diffs.</li></ul>`],
      vi:['Tài liệu & changelog',`
      <ul><li>Trang collection › <b>Documentation</b>: viết Markdown cho collection, folder và request (thanh công cụ, xem Split, ${k(MOD,'B')} ${k(MOD,'K')}…). Mỗi request có ví dụ request (cURL/HTTP) và response gần nhất.</li>
      <li>Token, cookie, key được ẩn trong tài liệu cho tới khi bạn bấm hiện.</li>
      <li><b>Changelog</b> ghi lại mọi chỉnh sửa kèm so sánh trước/sau.</li></ul>`]},
    {id:'keys',tour:'quick',en:['Keyboard shortcuts',`
      <table class="aew-help-keys"><tbody>
      <tr><td>Send request</td><td>${k(MOD,'Enter')}</td></tr><tr><td>Save request</td><td>${k(MOD,'S')}</td></tr>
      <tr><td>Quick actions</td><td>${k(MOD,'K')}</td></tr><tr><td>All shortcuts (outside code editors)</td><td>${k(MOD,'/')}</td></tr>
      <tr><td>Toggle comment (in scripts / body editors)</td><td>${k(MOD,'/')}</td></tr>
      <tr><td>Focus URL</td><td>${k(MOD,'L')}</td></tr><tr><td>Switch request tabs</td><td>${k('Alt','1–8')}</td></tr>
      <tr><td>Collection page shortcuts</td><td>${k('?')} on the page</td></tr><tr><td>This help</td><td>${k('F1')}</td></tr></tbody></table>`],
      vi:['Phím tắt',`
      <table class="aew-help-keys"><tbody>
      <tr><td>Gửi request</td><td>${k(MOD,'Enter')}</td></tr><tr><td>Lưu request</td><td>${k(MOD,'S')}</td></tr>
      <tr><td>Quick actions</td><td>${k(MOD,'K')}</td></tr><tr><td>Toàn bộ phím tắt (ngoài ô soạn code)</td><td>${k(MOD,'/')}</td></tr>
      <tr><td>Comment / bỏ comment (trong ô script, body)</td><td>${k(MOD,'/')}</td></tr>
      <tr><td>Nhảy tới URL</td><td>${k(MOD,'L')}</td></tr><tr><td>Chuyển tab request</td><td>${k('Alt','1–8')}</td></tr>
      <tr><td>Phím tắt trang collection</td><td>${k('?')} trên trang đó</td></tr><tr><td>Trợ giúp này</td><td>${k('F1')}</td></tr></tbody></table>`]},
    {id:'trouble',tour:'url',en:['Troubleshooting',`
      <ul><li><b>Unresolved variable</b> (red <code>{{…}}</code>): define it in the active environment or the collection's Variables.</li>
      <li><b>Network / TLS errors</b>: check Proxy settings (gear in the top bar) or the request's Settings tab; the Console shows the exact error.</li>
      <li><b>“Could not be stored in the OS credential vault”</b>: install the OS keyring; until then secrets are not kept after reload.</li>
      <li><b>Huge responses</b> open in Raw view; use Search body or Download.</li></ul>`],
      vi:['Xử lý sự cố',`
      <ul><li><b>Biến chưa resolve</b> (<code>{{…}}</code> màu đỏ): định nghĩa trong environment đang chọn hoặc Variables của collection.</li>
      <li><b>Lỗi mạng / TLS</b>: kiểm tra Proxy settings (bánh răng trên thanh trên cùng) hoặc tab Settings của request; Console hiện lỗi chi tiết.</li>
      <li><b>“Could not be stored in the OS credential vault”</b>: cài keyring của hệ điều hành; tới lúc đó token không được giữ sau khi tải lại.</li>
      <li><b>Response rất lớn</b> mở ở chế độ Raw; dùng Search body hoặc Download.</li></ul>`]}
  ];
  const UI={en:{title:'Help & getting started',search:'Search help',tour:'Take the guided tour',show:'Show me',close:'Close',none:'No topic matches.'},
            vi:{title:'Trợ giúp & bắt đầu',search:'Tìm trong trợ giúp',tour:'Xem hướng dẫn từng bước',show:'Chỉ cho tôi',close:'Đóng',none:'Không có chủ đề phù hợp.'}};
  let state={topic:'start',q:''};
  function openHelp(topic){
    closeWelcome();
    if(topic) state.topic=topic;
    const modal=document.getElementById('modal'), overlay=document.getElementById('overlay');
    if(!modal||!overlay) return;
    modal.className='modal wide aew-help-modal'; modal.style.width=''; modal.style.height='';
    modal.setAttribute('data-modal-feature','help');
    renderHelp(modal);
    overlay.classList.add('show');
    setTimeout(()=>{ const s=modal.querySelector('[data-help-q]'); if(s) s.focus(); },60);
  }
  function renderHelp(modal){
    const L=lang(), ui=UI[L], q=state.q.trim().toLowerCase();
    const list=TOPICS.filter(t=>!q||(t[L][0]+' '+t[L][1]).toLowerCase().replace(/<[^>]+>/g,' ').includes(q));
    // searching: jump to the topic whose title matches, else keep the current one if it still matches
    const titleHit=q&&list.find(t=>t[L][0].toLowerCase().includes(q));
    if(titleHit&&state.lastQ!==q) state.topic=titleHit.id;
    else if(!list.find(t=>t.id===state.topic)&&list.length) state.topic=list[0].id;
    state.lastQ=q;
    const cur=TOPICS.find(t=>t.id===state.topic);
    modal.innerHTML=`<h3 class="aew-help-h"><span>${esc(ui.title)}</span><span style="flex:1"></span>
        <span class="aew-help-lang">${['en','vi'].map(x=>`<button type="button" class="mini${L===x?' on':''}" data-help-lang="${x}">${x.toUpperCase()}</button>`).join('')}</span></h3>
      <div class="mbody aew-help-body">
        <nav class="aew-help-nav"><input class="field" data-help-q placeholder="${esc(ui.search)}" value="${esc(state.q)}">
          ${list.map(t=>`<button type="button" class="aew-help-topic${t.id===state.topic?' on':''}" data-help-topic="${t.id}">${esc(t[L][0])}</button>`).join('')||`<div class="hint">${esc(ui.none)}</div>`}
        </nav>
        <article class="aew-help-content">${cur&&list.includes(cur)?`<h4>${esc(cur[L][0])}</h4>${cur[L][1]}
          <p><button type="button" class="mini" data-help-tour="${cur.tour}">▶ ${esc(ui.show)}</button></p>`:''}</article>
      </div>
      <div class="mfoot"><button type="button" class="btn primary" data-help-tour="">${esc(ui.tour)}</button><span style="flex:1"></span><button type="button" class="btn" data-close-modal>${esc(ui.close)}</button></div>`;
  }
  function closeModal(){ const o=document.getElementById('overlay'); const m=document.getElementById('modal'); if(o&&m&&m.classList.contains('aew-help-modal')) o.classList.remove('show'); }
  document.addEventListener('click',e=>{
    const t=e.target; if(!t.closest) return;
    if(t.closest('#aewHelpBtn')){ e.preventDefault(); openHelp(); return; }
    const m=t.closest('.aew-help-modal'); if(!m) return;
    const tp=t.closest('[data-help-topic]'); if(tp){ state.topic=tp.dataset.helpTopic; renderHelp(m); return; }
    const lg=t.closest('[data-help-lang]'); if(lg){ try{ localStorage.setItem(LS_LANG,lg.dataset.helpLang); }catch(_){ } renderHelp(m); return; }
    const tr=t.closest('[data-help-tour]'); if(tr){ const id=tr.dataset.helpTour; document.getElementById('overlay').classList.remove('show'); setTimeout(()=>startTour(id||null),180); }
  });
  document.addEventListener('input',e=>{ const s=e.target; if(!s.matches||!s.matches('[data-help-q]')) return; state.q=s.value; const m=s.closest('.aew-help-modal'); const pos=s.selectionStart; renderHelp(m); const n=m.querySelector('[data-help-q]'); n.focus(); n.setSelectionRange(pos,pos); });
  document.addEventListener('keydown',e=>{
    if(e.key==='F1'&&!tour){ e.preventDefault(); openHelp(); }
  });

  /* ------------------------------------------------------------ welcome */
  function markDone(){ try{ localStorage.setItem(LS_DONE,'1'); }catch(_){ } }
  function closeWelcome(){ document.querySelectorAll('.aew-welcome').forEach(n=>n.remove()); }
  function welcome(force){
    try{ if(!force&&localStorage.getItem(LS_DONE)) return; }catch(_){ }
    if(!force&&navigator.webdriver) return;                     // never interrupt automated runs
    closeWelcome();
    const L=lang();
    const c=document.createElement('div'); c.className='aew-welcome'; c.setAttribute('role','dialog');
    c.innerHTML=L==='vi'
      ?`<b>Mới dùng API Studio?</b><p>Xem hướng dẫn 1 phút về các phần chính, hoặc mở Trợ giúp bất cứ lúc nào bằng <kbd>?</kbd> / <kbd>F1</kbd>.</p><div><button type="button" class="btn primary" data-welcome="tour">Xem hướng dẫn</button><button type="button" class="mini" data-welcome="help">Mở Trợ giúp</button><button type="button" class="mini" data-welcome="dismiss">Để sau</button></div>`
      :`<b>New to API Studio?</b><p>Take a 1-minute tour of the main parts, or open Help any time with <kbd>?</kbd> / <kbd>F1</kbd>.</p><div><button type="button" class="btn primary" data-welcome="tour">Take the tour</button><button type="button" class="mini" data-welcome="help">Open Help</button><button type="button" class="mini" data-welcome="dismiss">Not now</button></div>`;
    document.body.appendChild(c);
    c.addEventListener('click',e=>{ const b=e.target.closest('[data-welcome]'); if(!b) return; markDone(); closeWelcome();
      if(b.dataset.welcome==='tour') startTour(); else if(b.dataset.welcome==='help') openHelp(); });
  }
  function toast(msg){ const el=document.getElementById('toast'); if(!el) return; el.textContent=msg; el.style.borderLeftColor='var(--ok)'; el.classList.add('show'); clearTimeout(window.__helpToast); window.__helpToast=setTimeout(()=>el.classList.remove('show'),2600); }

  /* -------------------------------------------------------------- wiring */
  const ICON='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6"/><path d="M12 17h.01"/></svg>';
  function ensureButton(){
    if(document.getElementById('aewHelpBtn')) return true;
    const bell=document.querySelector('.bell-wrap')||document.getElementById('setBtn'); if(!bell) return false;
    const b=document.createElement('button'); b.className='iconbtn'; b.id='aewHelpBtn'; b.type='button'; b.title='Help & getting started (F1)'; b.setAttribute('aria-label','Help'); b.innerHTML=ICON;
    bell.parentNode.insertBefore(b,bell);
    return true;
  }
  (function boot(){ let n=0; const iv=setInterval(()=>{ if(ensureButton()&&window.__AEW){ clearInterval(iv); setTimeout(()=>welcome(false),1500); } else if(++n>400) clearInterval(iv); },50); })();
  // The top bar is re-rendered when switching views (e.g. Flows) — put the button back each time.
  let helpQueued=false;
  const helpCheck=()=>{ if(helpQueued) return; helpQueued=true; requestAnimationFrame(()=>{ helpQueued=false; if(!document.getElementById('aewHelpBtn')) ensureButton(); }); };   // V102: via AEWDom
  (window.AEWDom?window.AEWDom.observe(helpCheck,{}):new MutationObserver(helpCheck).observe(document.documentElement,{childList:true,subtree:true}));

  const css=`
.aew-help-modal{width:min(980px,94vw)!important;height:min(680px,86vh)}
.aew-help-h{display:flex;align-items:center;gap:8px}
.aew-help-lang{display:inline-flex;gap:4px}
.aew-help-body{display:grid!important;grid-template-columns:230px minmax(0,1fr);gap:0;padding:0!important;min-height:0;flex:1;overflow:hidden}
.aew-help-nav{display:flex;flex-direction:column;gap:2px;padding:12px;border-right:1px solid var(--line);overflow:auto}
.aew-help-nav .field{margin-bottom:8px;width:100%;box-sizing:border-box;min-width:0}
.aew-help-topic{text-align:left;border:0;background:transparent;color:var(--fg2);padding:8px 10px;border-radius:7px;cursor:pointer;font-size:13px}
.aew-help-topic:hover{background:var(--hover);color:var(--fg)}
.aew-help-topic.on{background:color-mix(in srgb,var(--accent) 14%,transparent);color:var(--fg);font-weight:600}
.aew-help-content{padding:18px 24px;overflow:auto;line-height:1.65;font-size:13.5px;color:var(--fg)}
.aew-help-content h4{margin:0 0 10px;font-size:17px}
.aew-help-content li{margin:6px 0}.aew-help-content ol,.aew-help-content ul{padding-left:1.3em}
.aew-help-content code{font:12px var(--mono,monospace);background:color-mix(in srgb,var(--fg) 7%,transparent);padding:1px 5px;border-radius:4px}
.aew-help-content pre{font:12px/1.6 var(--mono,monospace);background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:10px 12px;overflow:auto}
.aew-help-keys{border-collapse:collapse;width:100%}.aew-help-keys td{padding:8px 4px;border-bottom:1px solid var(--line)}.aew-help-keys td:last-child{text-align:right}
.aew-help-modal kbd,.aew-welcome kbd,.aew-tour kbd{font:600 10.5px/1 var(--mono,monospace);border:1px solid var(--line2,var(--line));border-bottom-width:2px;border-radius:4px;padding:2px 5px;background:var(--bg);margin:0 1px}
@media (max-width:720px){.aew-help-body{grid-template-columns:1fr}.aew-help-nav{flex-direction:row;flex-wrap:wrap;border-right:0;border-bottom:1px solid var(--line)}}
.aew-tour{position:fixed;inset:0;z-index:10090;pointer-events:none}
.aew-tour-dim{position:fixed;background:rgba(0,0,0,.62);pointer-events:auto;transition:all .22s var(--ease,ease)}
.aew-tour-spot{position:fixed;border-radius:10px;box-shadow:0 0 0 2px var(--accent),0 0 18px color-mix(in srgb,var(--accent) 40%,transparent);transition:left .22s var(--ease,ease),top .22s var(--ease,ease),width .22s var(--ease,ease),height .22s var(--ease,ease);pointer-events:none}
.aew-tour-card{position:fixed;width:320px;pointer-events:auto;background:var(--bg3,var(--bg2));border:1px solid var(--line2,var(--line));border-radius:var(--r-lg,12px);box-shadow:var(--shadow,0 18px 50px rgba(0,0,0,.4));padding:14px 16px;color:var(--fg)}
.aew-tour-card.in{animation:popIn .16s var(--ease,ease)}
.aew-tour-card h4{margin:2px 0 6px;font-size:14.5px}.aew-tour-card p{margin:0 0 12px;color:var(--fg2);font-size:13px;line-height:1.55}
.aew-tour-step{font-size:11px;color:var(--fg3)}
.aew-tour-actions{display:flex;align-items:center;gap:6px}
.aew-welcome{position:fixed;left:84px;bottom:46px;z-index:9000;width:max-content;min-width:320px;max-width:min(420px,calc(100vw - 100px));background:var(--bg3,var(--bg2));border:1px solid var(--line2,var(--line));border-radius:var(--r-lg,12px);box-shadow:var(--shadow,0 18px 50px rgba(0,0,0,.4));padding:14px 16px;color:var(--fg);animation:popInUp .18s var(--ease,ease)}
.aew-welcome p{margin:6px 0 12px;color:var(--fg2);font-size:12.5px;line-height:1.5}.aew-welcome div{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.aew-welcome div button{white-space:nowrap;flex:0 0 auto}
`;
  const st=document.createElement('style'); st.id='aew-help-style'; st.textContent=css; (document.head||document.documentElement).appendChild(st);

  window.AEWHelp={version:'v26-help-center',open:openHelp,tour:startTour,welcome:()=>welcome(true),_steps:STEPS};
})();
