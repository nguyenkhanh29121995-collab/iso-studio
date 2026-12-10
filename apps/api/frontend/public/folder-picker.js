/* Choose a local folder from the web version (V79).
 *
 * The browser cannot give an absolute path, so "Browse repository" (Integrations › Git) and the
 * Local Source Agent folder button worked only in the desktop app. This dialog browses the folders of
 * the machine the API Studio server runs on (/api/engineering/fs/browse — folder names only):
 * starting points (Home, drives, Desktop, Documents, repos…), a path box you can type or paste into,
 * Up, Git repositories and source projects marked and listed first, double-click to open, and
 * "Select this folder". AEWFolderPicker.open(start) → Promise<absolute path | null>.
 */
(function () {
  'use strict';
  if (window.AEWFolderPicker) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LAST = 'aew.folderPicker.last';
  async function browse(path) {
    const r = await fetch('/api/engineering/fs/browse', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path }) });
    const d = await r.json().catch(() => ({ ok: false, error: 'HTTP ' + r.status }));
    if (!r.ok || !d.ok) throw new Error(d.error || 'HTTP ' + r.status);
    return d;
  }
  function open(start) {
    return new Promise(resolve => {
      const wrap = document.createElement('div');
      wrap.className = 'aew-fp'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', 'Choose a folder');
      wrap.innerHTML = '<div class="aew-fp-box"><header><b>Choose the service folder</b><span>on the machine running API Studio</span><button type="button" data-fp="close" aria-label="Close">✕</button></header>' +
        '<div class="aew-fp-path"><button type="button" data-fp="up" title="Up one level">↑</button><input type="text" spellcheck="false" aria-label="Folder path"><button type="button" data-fp="go">Go</button></div>' +
        '<div class="aew-fp-body"><nav class="aew-fp-roots"></nav><div class="aew-fp-list" role="listbox" tabindex="0"></div></div>' +
        '<footer><span class="aew-fp-msg"></span><button type="button" data-fp="cancel">Cancel</button><button type="button" class="primary" data-fp="select">Select this folder</button></footer></div>';
      document.body.appendChild(wrap);        // a dialog: above everything, the Engineering Center overlay included
      const $ = s => wrap.querySelector(s);
      let current = null, chosen = null;
      const done = v => { wrap.remove(); document.removeEventListener('keydown', onKey, true); if (v) try { localStorage.setItem(LAST, v); } catch (_) { } resolve(v); };
      const msg = (t, bad) => { const m = $('.aew-fp-msg'); m.textContent = t || ''; m.classList.toggle('bad', !!bad); };
      async function go(path) {
        msg('Loading…');
        try {
          const d = await browse(path);
          current = d; chosen = null;
          $('.aew-fp-path input').value = d.path;
          $('.aew-fp-roots').innerHTML = d.roots.map(r => '<button type="button" data-path="' + esc(r.path) + '">' + esc(r.name) + '</button>').join('');
          $('.aew-fp-list').innerHTML = d.entries.length ? d.entries.map(e => '<div role="option" class="aew-fp-row" data-path="' + esc(e.path) + '"><span class="aew-fp-ico">' + (e.git ? '⎇' : '📁') + '</span><span>' + esc(e.name) + '</span>' + (e.git ? '<em>Git</em>' : e.source ? '<em class="src">source</em>' : '') + '</div>').join('') : '<div class="aew-fp-empty">No sub-folders</div>';
          $('[data-fp="up"]').disabled = !d.parent;
          msg(d.git ? 'This folder is a Git repository' : d.source ? 'This folder looks like a source project' : '');
          $('[data-fp="select"]').textContent = 'Select ' + (d.path.split(/[\\/]/).filter(Boolean).pop() || d.path);
        } catch (err) { msg(err.message, true); }
      }
      wrap.addEventListener('click', e => {
        const b = e.target.closest('[data-fp],[data-path]'); if (!b) { if (e.target === wrap) done(null); return; }
        const act = b.dataset.fp;
        if (act === 'close' || act === 'cancel') return done(null);
        if (act === 'up') return current && current.parent && go(current.parent);
        if (act === 'go') return go($('.aew-fp-path input').value.trim());
        if (act === 'select') return done(chosen || (current && current.path));
        if (b.classList.contains('aew-fp-row')) {
          wrap.querySelectorAll('.aew-fp-row.on').forEach(r => r.classList.remove('on'));
          b.classList.add('on'); chosen = b.dataset.path;
          $('[data-fp="select"]').textContent = 'Select ' + b.textContent.replace(/(Git|source)$/, '').replace(/^\S+\s*/, '');
          return;
        }
        if (b.dataset.path) go(b.dataset.path);
      });
      wrap.addEventListener('dblclick', e => { const r = e.target.closest('.aew-fp-row'); if (r) go(r.dataset.path); });
      $('.aew-fp-path input').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(e.target.value.trim()); } });
      const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
      document.addEventListener('keydown', onKey, true);
      let last = ''; try { last = localStorage.getItem(LAST) || ''; } catch (_) { }
      go(start || last || '');
    });
  }
  const st = document.createElement('style');
  st.textContent = `.aew-fp{position:fixed;inset:0;z-index:12000;display:grid;place-items:center;background:rgba(0,0,0,.45)}
.aew-fp-box{width:min(760px,94vw);height:min(560px,86vh);display:flex;flex-direction:column;background:var(--bg2,#1f1f1f);color:var(--fg);border:1px solid var(--line2);border-radius:14px;box-shadow:0 24px 70px rgba(0,0,0,.45);overflow:hidden}
.aew-fp-box header{display:flex;align-items:baseline;gap:10px;padding:14px 16px;border-bottom:1px solid var(--line)}.aew-fp-box header span{color:var(--fg3);font-size:12px}
.aew-fp-box header button{margin-left:auto;border:0;background:transparent;color:var(--fg2);cursor:pointer}
.aew-fp-path{display:flex;gap:6px;padding:10px 16px}.aew-fp-path input{flex:1;height:30px;padding:0 10px;border:1px solid var(--line2);border-radius:8px;background:var(--bg);color:var(--fg);font:12.5px var(--mono,monospace)}
.aew-fp button{height:30px;padding:0 12px;border:1px solid var(--line2);border-radius:8px;background:var(--bg);color:var(--fg);cursor:pointer;font:12.5px var(--font,system-ui)}
.aew-fp button.primary{background:var(--accent);border-color:var(--accent);color:#fff}.aew-fp button:disabled{opacity:.4;cursor:default}
.aew-fp-body{flex:1;min-height:0;display:grid;grid-template-columns:170px 1fr;border-top:1px solid var(--line)}
.aew-fp-roots{display:flex;flex-direction:column;gap:2px;padding:8px;border-right:1px solid var(--line);overflow:auto}.aew-fp-roots button{border:0;background:transparent;text-align:left;height:28px}
.aew-fp-roots button:hover,.aew-fp-row:hover{background:color-mix(in srgb,var(--fg) 8%,transparent)}
.aew-fp-list{overflow:auto;padding:6px}.aew-fp-row{display:flex;align-items:center;gap:10px;padding:6px 10px;border-radius:8px;cursor:pointer;font-size:13px}
.aew-fp-row.on{background:color-mix(in srgb,var(--accent) 22%,transparent)}.aew-fp-row em{margin-left:auto;font:700 10px var(--mono,monospace);color:var(--ok,#22c55e)}.aew-fp-row em.src{color:var(--accent)}
.aew-fp-empty{padding:20px;color:var(--fg3)}
.aew-fp-box footer{display:flex;align-items:center;gap:8px;padding:12px 16px;border-top:1px solid var(--line)}.aew-fp-msg{flex:1;font-size:12px;color:var(--fg3)}.aew-fp-msg.bad{color:var(--err,#f2555a)}`;
  (document.head || document.documentElement).appendChild(st);
  window.AEWFolderPicker = { open, browse };
})();
