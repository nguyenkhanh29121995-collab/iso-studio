/* V103 AEWDialog — themed confirm / prompt / alert, instead of the browser's window.confirm() / prompt() / alert().
 *
 * The native dialogs ignore the theme, block the whole page (timers, polling, animations stop), look like an
 * OS error, can be suppressed by the browser ("prevent this page from creating additional dialogs") — after
 * which confirm() silently returns false and a Delete button just stops working — and cannot say which
 * button is the dangerous one. These return Promises:
 *
 *   await AEWDialog.confirm({title, message, ok:'Delete', cancel:'Cancel', danger:true})   -> true | false
 *   await AEWDialog.prompt({title, message, value, placeholder, ok, multiline})              -> string | null
 *   await AEWDialog.alert({title, message})                                                  -> undefined
 *   await AEWDialog.choose({title, message, buttons:[{id, label, kind:'danger'|'primary'|''}], cancel})
 *                                                       -> the id of the button, or null (Esc / Cancel)
 *   (a plain string is accepted as the message)
 *
 * One dialog at a time (later calls queue). Esc / Cancel / clicking outside = cancel; Enter = OK (Ctrl+Enter in a
 * multi-line prompt); focus stays inside and returns to where it was. It sits above every other layer,
 * including #modal and the Engineering Center, so it can be raised from inside them.
 */
(function () {
  'use strict';
  if (window.AEWDialog) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CSS = `
.aew-dlg-back{position:fixed;inset:0;z-index:2147482000;display:grid;place-items:center;padding:24px;background:rgba(5,8,14,.48);animation:aewDlgIn .12s ease-out}
.aew-dlg{width:min(440px,94vw);max-height:86vh;display:flex;flex-direction:column;background:var(--bg2,#212121);color:var(--fg,#e6e6e6);
  border:1px solid var(--line2,#3d3d3d);border-radius:var(--r-lg,10px);box-shadow:var(--shadow,0 12px 40px rgba(0,0,0,.5));font:13px/1.5 var(--sans,system-ui,sans-serif);overflow:hidden}
.aew-dlg-h{display:flex;align-items:center;gap:10px;padding:14px 16px 4px;font-size:14px;font-weight:600}
.aew-dlg-ico{flex:none;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb,var(--choice,#3b9dfd) 16%,transparent);color:var(--choice,#3b9dfd)}
.aew-dlg.danger .aew-dlg-ico{background:color-mix(in srgb,var(--err,#f0483e) 16%,transparent);color:var(--err,#f0483e)}
.aew-dlg-b{padding:6px 16px 14px 54px;color:var(--fg2,#a6a6a6);white-space:pre-wrap;overflow:auto}
.aew-dlg-b b{color:var(--fg,#e6e6e6)}
.aew-dlg-in{display:block;width:100%;margin-top:10px;box-sizing:border-box;padding:7px 10px;border-radius:6px;border:1px solid var(--line2,#3d3d3d);
  background:var(--input,#1a1a1a);color:var(--fg,#e6e6e6);font:12.5px/1.45 var(--mono,monospace);outline:0}
.aew-dlg-in:focus{border-color:var(--choice,#3b9dfd);box-shadow:0 0 0 2px var(--choice-soft,rgba(59,157,253,.3))}
textarea.aew-dlg-in{min-height:84px;resize:vertical}
.aew-dlg-f{display:flex;justify-content:flex-end;gap:8px;padding:10px 16px 14px;border-top:1px solid var(--line,#333)}
.aew-dlg-btn{height:32px;padding:0 14px;border-radius:6px;border:1px solid var(--line2,#3d3d3d);background:var(--bg3,#262626);color:var(--fg,#e6e6e6);font:inherit;font-weight:500;cursor:pointer}
.aew-dlg-btn:hover{background:var(--hover,#2d2d2d)}
.aew-dlg-btn:focus-visible{outline:2px solid var(--choice,#3b9dfd);outline-offset:2px}
.aew-dlg-btn.ok{background:var(--choice,#3b9dfd);border-color:transparent;color:#fff}
.aew-dlg.danger .aew-dlg-btn.ok{background:var(--err,#f0483e)}
.aew-dlg-btn.dng{color:var(--err,#f0483e);border-color:color-mix(in srgb,var(--err,#f0483e) 45%,transparent)}
.aew-dlg-btn.dng:hover{background:color-mix(in srgb,var(--err,#f0483e) 12%,transparent)}
.aew-dlg-f .cancel{margin-right:auto}
.aew-dlg-f:has(> .aew-dlg-btn:nth-child(2):last-child) .cancel{margin-right:0}
.aew-dlg-btn.ok:hover{filter:brightness(1.08)}
@keyframes aewDlgIn{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.aew-dlg-back{animation:none}}`;
  const ICON = {
    q: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17.5h.01"/></svg>',
    warn: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5h.01"/></svg>',
    info: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/></svg>',
    edit: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>'
  };
  function css() { if (document.getElementById('aew-dialog-css')) return; const s = document.createElement('style'); s.id = 'aew-dialog-css'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }

  let chain = Promise.resolve();
  const queue = fn => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

  function open(kind, o) {
    o = typeof o === 'string' ? { message: o } : Object.assign({}, o);
    return queue(() => new Promise(resolve => {
      css();
      const before = document.activeElement;
      const danger = !!o.danger;
      const back = document.createElement('div');
      back.className = 'aew-dlg-back';
      const title = o.title || (kind === 'prompt' ? 'Enter a value' : kind === 'alert' ? 'Notice' : 'Are you sure?');
      const field = kind !== 'prompt' ? '' : (o.multiline
        ? `<textarea class="aew-dlg-in" spellcheck="false" placeholder="${esc(o.placeholder || '')}">${esc(o.value || '')}</textarea>`
        : `<input class="aew-dlg-in" type="text" spellcheck="false" autocomplete="off" placeholder="${esc(o.placeholder || '')}" value="${esc(o.value || '')}">`);
      back.innerHTML = `<div class="aew-dlg${danger ? ' danger' : ''}" role="${kind === 'alert' ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-labelledby="aewDlgT" aria-describedby="aewDlgM">
        <div class="aew-dlg-h"><span class="aew-dlg-ico">${danger ? ICON.warn : kind === 'prompt' ? ICON.edit : kind === 'alert' ? ICON.info : ICON.q}</span><span id="aewDlgT">${esc(title)}</span></div>
        <div class="aew-dlg-b" id="aewDlgM">${o.html ? o.html : esc(o.message || '')}${field}</div>
        <div class="aew-dlg-f">${kind === 'alert' ? '' : `<button type="button" class="aew-dlg-btn cancel">${esc(o.cancel || 'Cancel')}</button>`}
          ${kind === 'choose'
            ? (o.buttons || []).map((b, i) => `<button type="button" class="aew-dlg-btn ${b.kind === 'primary' ? 'ok' : b.kind === 'danger' ? 'dng' : ''}" data-choice="${i}">${esc(b.label)}</button>`).join('')
            : `<button type="button" class="aew-dlg-btn ok">${esc(o.ok || (kind === 'alert' ? 'OK' : danger ? 'Delete' : 'OK'))}</button>`}</div></div>`;
      document.body.appendChild(back);
      const dlg = back.firstElementChild, input = back.querySelector('.aew-dlg-in');
      const okBtn = back.querySelector('.ok') || back.querySelector('[data-choice]'), cancelBtn = back.querySelector('.cancel');
      let choice = null;
      let done = false;
      const finish = ok => {
        if (done) return; done = true;
        document.removeEventListener('keydown', onKey, true);
        back.remove();
        try { if (before && before.focus && document.contains(before)) before.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
        resolve(kind === 'prompt' ? (ok ? input.value : null) : kind === 'alert' ? undefined
          : kind === 'choose' ? (ok ? choice : null) : !!ok);
      };
      const onKey = e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); return; }
        if (e.key === 'Enter' && !e.isComposing) {
          if (input && input.tagName === 'TEXTAREA' && !(e.ctrlKey || e.metaKey)) return;
          if (document.activeElement === cancelBtn) return;      // Enter on Cancel cancels (native button click)
          if (kind === 'choose') { const b = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-choice]'); if (!b) return; }
          e.preventDefault(); e.stopPropagation();
          if (kind === 'choose') { const b = document.activeElement.closest('[data-choice]'); choice = o.buttons[+b.dataset.choice].id; }
          finish(true); return;
        }
        if (e.key === 'Tab') {                                     // keep focus inside
          const f = [...dlg.querySelectorAll('input,textarea,button')];
          const i = f.indexOf(document.activeElement);
          if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
        }
        e.stopPropagation();                                       // the page's own shortcuts wait
      };
      document.addEventListener('keydown', onKey, true);
      if (kind === 'choose') back.querySelectorAll('[data-choice]').forEach(b => b.addEventListener('click', () => { choice = o.buttons[+b.dataset.choice].id; finish(true); }));
      else okBtn.addEventListener('click', () => finish(true));
      if (cancelBtn) cancelBtn.addEventListener('click', () => finish(false));
      back.addEventListener('mousedown', e => { if (e.target === back) finish(kind === 'alert'); });
      setTimeout(() => {
        if (input) { input.focus(); if (input.select) input.select(); }
        else if (kind === 'choose') (back.querySelector('[data-choice].ok') || cancelBtn || okBtn).focus();
        else (danger && cancelBtn ? cancelBtn : okBtn).focus();      // a dangerous action never defaults to OK
      }, 0);
    }));
  }
  window.AEWDialog = {
    confirm: o => open('confirm', o),
    prompt: o => open('prompt', o),
    alert: o => open('alert', o),
    choose: o => open('choose', o),
    isOpen: () => !!document.querySelector('.aew-dlg-back'),
    version: 'v103'
  };
})();
