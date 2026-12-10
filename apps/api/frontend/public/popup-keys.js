/* Popups: keyboard and screen-reader basics (V82).
 *
 * Audit of every popup the top bar and the right rail open:
 *   Environment menu, Notifications, Theme, Account  → Escape did nothing, focus stayed on the page
 *                                                     behind, no arrow keys, no menu role / expanded state;
 *   Engineering Center                                → Escape did nothing, no dialog role, focus stayed
 *                                                     behind it.
 * Now:
 *   • Escape closes the open menu (or the Engineering Center when you are not typing in one of its
 *     fields) and gives focus back to the button that opened it;
 *   • opening a menu moves focus into it (the selected item, else the first); ↑ ↓ Home End move between
 *     items, Enter / Space choose, Tab leaves and closes;
 *   • triggers carry aria-haspopup / aria-expanded, menus role="menu" (the environment list keeps
 *     "listbox"), the Engineering Center role="dialog" aria-modal="true" with focus moved into it.
 * Inner dialogs (folder picker, find bar, smart-sync preview…) handle their own Escape first.
 */
(function () {
  'use strict';
  if (window.AEWPopupKeys) return;
  const MENUS = [['envButton', 'envMenu'], ['bellBtn', 'bellMenu'], ['themeBtn', 'themeMenu'], ['acctBtn', 'acctMenu']];
  const ITEMS = 'button:not([disabled]),[role="option"],[role="menuitem"],a[href],[tabindex]:not([tabindex="-1"]),.theme-opt,.env-opt';
  // V109: decorate() runs after every DOM change; getComputedStyle + getClientRects forced a full style and
  // layout pass each time (~50 ms during start-up alone). checkVisibility() answers the same question
  // (not display:none, no display:none ancestor) from style alone.
  const shown = el => {
    if (!el || el.hidden) return false;
    if (typeof el.checkVisibility === 'function') return el.checkVisibility();
    return getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;
  };
  const setAttr = (el, name, value) => { if (el.getAttribute(name) !== value) el.setAttribute(name, value); };
  const items = menu => [...menu.querySelectorAll(ITEMS)].filter(e => e.getClientRects().length && !e.closest('[hidden]'));
  const openMenu = () => MENUS.map(([b, m]) => [document.getElementById(b), document.getElementById(m)]).find(([, m]) => shown(m));
  function close(trigger, menu) {
    if (!menu) return;
    // the menus' own code toggles them from the trigger; a click keeps their state in step
    if (trigger && shown(menu)) trigger.click();
    if (shown(menu)) menu.hidden = true;
    if (trigger) { trigger.setAttribute('aria-expanded', 'false'); try { trigger.focus({ preventScroll: true }); } catch (_) { } }
  }
  function focusInto(menu) {
    const list = items(menu); if (!list.length) return;
    const sel = list.find(e => e.matches('[aria-selected="true"],[aria-checked="true"],.on,.active,.selected,[aria-current]')) || list[0];
    if (!sel.hasAttribute('tabindex') && !/^(BUTTON|A|INPUT)$/.test(sel.tagName)) sel.setAttribute('tabindex', '-1');
    try { sel.focus({ preventScroll: false }); } catch (_) { }
  }
  // roles / states
  function decorate() {
    MENUS.forEach(([b, m]) => {
      const trigger = document.getElementById(b), menu = document.getElementById(m);
      if (!trigger || !menu) return;
      if (!trigger.hasAttribute('aria-haspopup')) trigger.setAttribute('aria-haspopup', menu.getAttribute('role') === 'listbox' ? 'listbox' : 'menu');
      setAttr(trigger, 'aria-expanded', String(shown(menu)));
      if (!menu.getAttribute('role')) menu.setAttribute('role', 'menu');
      if (!menu.getAttribute('aria-label') || menu.getAttribute('aria-label') === 'Menu')
        menu.setAttribute('aria-label', trigger.getAttribute('title') || trigger.getAttribute('aria-label') || ({ envMenu: 'Environment', bellMenu: 'Notifications', themeMenu: 'Theme', acctMenu: 'Account' })[m] || 'Menu');
    });
    const ec = document.querySelector('.engineering-overlay');
    if (ec && !ec.dataset.aewDialog) {
      ec.dataset.aewDialog = '1';
      ec.setAttribute('role', 'dialog'); ec.setAttribute('aria-modal', 'true');
      if (!ec.getAttribute('aria-label')) ec.setAttribute('aria-label', 'Engineering Center');
      if (!ec.contains(document.activeElement)) {
        lastFocus = document.activeElement;
        const first = ec.querySelector('.eng-nav-child.active, .eng-nav-child, button:not([disabled]), [tabindex="0"]');
        if (first) try { first.focus({ preventScroll: true }); } catch (_) { }
      }
    }
  }
  let lastFocus = null;

  /* V83: dialogs keep the keyboard inside them (focus trap) — the app's own dialog (#modal: import,
     settings, schema, confirmations…), the Engineering Center and the folder picker. Tab / Shift+Tab cycle
     through the dialog's controls instead of wandering to the page behind it; #modal also gets its
     dialog role, focus on open and focus back to where you were when it closes. */
  const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';
  const focusables = root => [...root.querySelectorAll(FOCUSABLE)].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden],[inert]'));
  function activeDialog() {
    const fp = document.querySelector('.aew-fp'); if (fp) return fp.querySelector('.aew-fp-box') || fp;
    const ov = document.getElementById('overlay'); if (ov && ov.classList.contains('show')) return document.getElementById('modal');
    const ec = document.querySelector('.engineering-overlay'); if (ec && shown(ec)) return ec.querySelector(':scope > section') || ec;
    return null;
  }
  let modalWasOpen = false, modalReturn = null;
  function watchModal() {
    const ov = document.getElementById('overlay'), modal = document.getElementById('modal');
    const open = !!(ov && modal && ov.classList.contains('show'));
    if (open && !modalWasOpen) {
      modalReturn = document.activeElement;
      modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
      const title = modal.querySelector('h2,h3,.modal-title,header b');
      if (title && !modal.getAttribute('aria-label')) modal.setAttribute('aria-label', title.textContent.trim().slice(0, 80));
      setTimeout(() => {
        if (modal.contains(document.activeElement)) return;
        const list = focusables(modal);
        const pick = modal.querySelector('[autofocus]') || list.find(e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)) || list.find(e => e.matches('.primary,.btn.primary')) || list[0];
        if (pick) try { pick.focus({ preventScroll: true }); } catch (_) { }
      }, 30);
    } else if (!open && modalWasOpen) {
      modal && modal.removeAttribute('aria-label');
      if (modalReturn && modalReturn.isConnected && modalReturn.focus) try { modalReturn.focus({ preventScroll: true }); } catch (_) { }
      modalReturn = null;
    }
    modalWasOpen = open;
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Tab' || e.defaultPrevented) return;
    const dlg = activeDialog(); if (!dlg) return;
    const list = focusables(dlg); if (!list.length) return;
    const first = list[0], last = list[list.length - 1], a = document.activeElement;
    if (!dlg.contains(a)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return; }
    if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  }, true);
  // a menu that just opened gets focus
  document.addEventListener('click', e => {
    const pair = MENUS.find(([b]) => e.target.closest && e.target.closest('#' + b));
    if (!pair) return;
    // menus open in their own click handler, some after a frame: try for a moment
    let tries = 0;
    const attempt = () => { const menu = document.getElementById(pair[1]); decorate(); if (shown(menu)) focusInto(menu); else if (++tries < 8) setTimeout(attempt, 40); };
    setTimeout(attempt, 0);
  }, true);                                          // capture: some triggers stop the click from bubbling
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented) return;
    const open = openMenu();
    if (open) {
      const [trigger, menu] = open;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(trigger, menu); return; }
      if (!menu.contains(document.activeElement) && !(trigger && trigger.contains(document.activeElement))) return;
      const list = items(menu), i = list.indexOf(document.activeElement);
      const move = j => { const t = list[(j + list.length) % list.length]; if (t) { if (!t.hasAttribute('tabindex') && !/^(BUTTON|A|INPUT)$/.test(t.tagName)) t.setAttribute('tabindex', '-1'); t.focus(); } };
      if (e.key === 'ArrowDown') { e.preventDefault(); move(i < 0 ? 0 : i + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(i < 0 ? list.length - 1 : i - 1); }
      else if (e.key === 'Home') { e.preventDefault(); move(0); }
      else if (e.key === 'End') { e.preventDefault(); move(list.length - 1); }
      else if ((e.key === 'Enter' || e.key === ' ') && i >= 0 && !/^(BUTTON|A|INPUT)$/.test(list[i].tagName)) { e.preventDefault(); list[i].click(); }
      else if (e.key === 'Tab') { setTimeout(() => { if (!menu.contains(document.activeElement)) close(null, menu); }, 0); }
      return;
    }
    if (e.key === 'Escape') {
      const ec = document.querySelector('.engineering-overlay');
      if (!ec || !shown(ec)) return;
      if (document.querySelector('.aew-fp, #aewProModal, .modal-backdrop:not([hidden])')) return;   // an inner dialog is open
      const a = document.activeElement;
      if (a && ec.contains(a) && (a.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.value))) { a.blur(); return; }  // first Esc leaves the field
      const btn = ec.querySelector('[aria-label="Close Engineering Center"]');
      if (btn) { e.preventDefault(); btn.click(); if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (_) { } }
    }
  });
  const hook = () => { if (window.AEWAppFixes && window.AEWAppFixes.onDomChange) { window.AEWAppFixes.onDomChange(decorate); window.AEWAppFixes.onDomChange(watchModal); } else setTimeout(hook, 100); };
  hook();
  const st = document.createElement('style');
  st.textContent = '#envMenu :focus-visible,#bellMenu :focus-visible,#themeMenu :focus-visible,#acctMenu :focus-visible{outline:2px solid var(--accent);outline-offset:-2px;border-radius:6px}';
  (document.head || document.documentElement).appendChild(st);
  window.AEWPopupKeys = { decorate, activeDialog };
})();
