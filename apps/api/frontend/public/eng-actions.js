/* Engineering Center actions: busy state and the error next to the button (V72).
 *
 * Most buttons of the Engineering Center (Operations, Integrations, Auth, Team, Tests, Contracts, AI…)
 * call the API without their own error handling: a failure only reached the shared red bar at the top
 * (far from the button) or nowhere, and nothing showed that the click was being processed, so it was
 * easy to click twice. For every button click inside the Engineering Center this file:
 *   • follows the /api/ requests the click starts (directly or after its first awaits, ~1.5 s window),
 *   • shows the button as busy (spinner, aria-busy, further clicks ignored) until they have finished,
 *   • writes the error message of a failed request right under the button (cleared on the next click),
 *   • and keeps that failure out of the shared red bar at the top (no duplicate).
 * Navigation, tabs, closing and pure UI toggles that start no request are not affected.
 */
(function () {
  'use strict';
  if (window.AEWEngActions) return;
  const WINDOW_MS = 1500;
  let current = null;                       // the action whose requests are being collected
  const scope = el => el && el.closest && el.closest('.engineering-overlay');
  const SKIP = '.eng-nav button,.eng-nav-child,.engineering-header button,[aria-label^="Close"],.eng-dr-bar *,.eng-file-input,.eng-chip-x,summary,[data-no-busy]';

  const nativeFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const action = current && Date.now() - current.at < WINDOW_MS && /\/api\//.test(url) ? current : null;
    const p = nativeFetch(input, init);
    if (!action) return p;
    action.pending++;
    busy(action, true);
    p.then(async res => {
      if (!res.ok) {
        let text = 'HTTP ' + res.status;
        try { const d = await res.clone().json(); if (d && (d.error || d.message)) text = d.error || d.message; } catch (_) { }
        action.error = text; remember(text);
      } else {
        try { const d = await res.clone().json(); if (d && d.ok === false && d.error) { action.error = d.error; remember(d.error); } } catch (_) { }
      }
    }, err => { action.error = (err && err.message) || 'Network error'; remember(action.error); })
      .finally(() => { action.pending--; if (!action.pending) setTimeout(() => finish(action), 0); });
    return p;
  };

  function busy(action, on) {
    const b = action.button; if (!b || !b.isConnected) return;
    b.classList.toggle('eng-busy', on);
    if (on) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
  }
  function finish(action) {
    if (action.pending) return;
    busy(action, false);
    const b = action.button; if (!b || !b.isConnected) return;
    clearError(b);
    if (action.error) {
      const msg = document.createElement('div');
      msg.className = 'eng-action-error'; msg.setAttribute('role', 'alert');
      msg.textContent = action.error;
      const x = document.createElement('button'); x.type = 'button'; x.className = 'eng-action-error-x'; x.setAttribute('aria-label', 'Dismiss'); x.textContent = '✕';
      x.addEventListener('click', e => { e.stopPropagation(); msg.remove(); });
      msg.appendChild(x);
      const host = b.closest('.row,.eng-actions,.eng-discovery-bar,footer,.eng-card,form,section') || b.parentElement;
      (b.parentElement === host ? b : host.lastElementChild || b).after(msg);
      b.__engError = msg;
    }
  }
  function clearError(b) { if (b.__engError) { b.__engError.remove(); b.__engError = null; } }

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button');
    if (!b || !scope(b) || b.matches(SKIP) || b.closest('.eng-action-error')) return;
    if (b.classList.contains('eng-busy')) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // no double submit
    clearError(b);
    current = { button: b, at: Date.now(), pending: 0, error: '' };
  }, true);

  // the same failure is not repeated in the shared red bar at the top (it is shown under its button);
  // registered before the Engineering Center's own listener, so it runs first
  const recent = [];
  const remember = text => { recent.push({ text, at: Date.now() }); while (recent.length > 10) recent.shift(); };
  addEventListener('unhandledrejection', e => {
    const r = e.reason, text = r && r.message;
    if (!text) return;
    const hit = recent.find(x => x.text === text && Date.now() - x.at < 5000) || (current && current.error === text);
    if (hit) { e.preventDefault(); e.stopImmediatePropagation(); }
  });
  const st = document.createElement('style');
  st.textContent = `.engineering-overlay button.eng-busy{position:relative;pointer-events:none;opacity:.75}
.engineering-overlay button.eng-busy::after{content:"";display:inline-block;width:11px;height:11px;margin-left:7px;vertical-align:-1px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:engspin .7s linear infinite}
@keyframes engspin{to{transform:rotate(360deg)}}
.eng-action-error{display:flex;align-items:flex-start;gap:8px;margin:6px 0;padding:6px 10px;border-radius:8px;font-size:12px;line-height:1.45;color:var(--err,#f2555a);background:color-mix(in srgb,var(--err,#f2555a) 10%,transparent);border:1px solid color-mix(in srgb,var(--err,#f2555a) 35%,transparent);white-space:pre-wrap;word-break:break-word}
.eng-action-error-x{margin-left:auto;border:0;background:transparent;color:inherit;cursor:pointer;font-size:11px}`;
  (document.head || document.documentElement).appendChild(st);
  window.AEWEngActions = { current: () => current };
})();
