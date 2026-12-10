/* API Discovery — settings remembered PER PROJECT (V67).
 *
 * The values typed for unresolved path constants (V38) and the base-URL block (V41) were stored once for
 * every project, so scanning project B silently reused project A's values (Constants.PATH.X of one
 * service applied to another). Both now live under the project being scanned:
 *
 *   localStorage "aew.discovery.<kind>@<project>"     kind: constants | baseUrl
 *
 * The project is the folder chosen with "Choose project folder" (the first segment of the files'
 * relative paths, e.g. "los-master-api"), or — when single files were chosen — the collection name.
 * Values saved before V67 (not tied to any project) are never applied automatically; the forms offer
 * them with a "Use previous value" action instead.
 */
(function () {
  'use strict';
  if (window.AEWDiscoveryProject) return;
  const PREFIX = 'aew.discovery.';
  const LEGACY = { constants: 'aew.discovery.constants', baseUrl: 'aew.discovery.baseUrl' };
  let current = '', label = '';

  const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 120);
  function fromPaths(paths, collectionName) {
    const firsts = {};
    (paths || []).forEach(p => {
      const parts = String(p || '').replace(/\\/g, '/').split('/').filter(Boolean);
      if (parts.length > 1 && !/\.jar$/i.test(parts[parts.length - 1])) firsts[parts[0]] = (firsts[parts[0]] || 0) + 1;
    });
    const top = Object.entries(firsts).sort((a, b) => b[1] - a[1])[0];
    if (top) return { key: 'folder:' + norm(top[0]), label: top[0] };
    const name = String(collectionName || '').trim() || 'Discovered APIs';
    return { key: 'collection:' + norm(name), label: name };
  }
  function use(paths, collectionName) {
    const p = fromPaths(paths, collectionName);
    current = p.key; label = p.label;
    return current;
  }
  const keyFor = kind => PREFIX + kind + '@' + (current || 'collection:discovered apis');
  function read(k) { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v && typeof v === 'object' ? v : null; } catch (_) { return null; } }
  function load(kind) { return read(keyFor(kind)) || {}; }
  function save(kind, value) {
    try {
      const empty = !value || (typeof value === 'object' && !Object.keys(value).length);
      if (empty) localStorage.removeItem(keyFor(kind)); else localStorage.setItem(keyFor(kind), JSON.stringify(value));
    } catch (_) { }
  }
  function legacy(kind) { return read(LEGACY[kind]); }
  function dropLegacy(kind) { try { localStorage.removeItem(LEGACY[kind]); } catch (_) { } }
  function projects(kind) {
    const out = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(PREFIX + kind + '@')) out.push(k.slice((PREFIX + kind + '@').length));
      }
    } catch (_) { }
    return out.sort();
  }
  window.AEWDiscoveryProject = { use, key: () => current, label: () => label, load, save, legacy, dropLegacy, projects, fromPaths };

  // The "Unresolved path constants" form: say which project the values are saved for, and offer a
  // value typed before V67 (not tied to a project) instead of applying it silently.
  function decorate() {
    const form = document.querySelector('.eng-const-form'); if (!form) return;
    const head = form.querySelector('header');
    if (head && !head.querySelector('.eng-bu-project')) {
      const n = document.createElement('span'); n.className = 'eng-bu-project'; n.textContent = 'Saved for project: ' + (label || '—'); head.appendChild(n);
    }
    const old = legacy('constants'); if (!old) return;
    form.querySelectorAll('.eng-const-input').forEach(input => {
      const name = input.getAttribute('data-name'), v = old[name];
      if (!v || input.value || input.parentElement.querySelector('.eng-const-legacy')) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mini eng-const-legacy';
      b.textContent = 'Use previous: ' + v; b.title = 'Value saved before values were per project';
      b.addEventListener('click', () => {
        input.value = v; b.remove();
        const rest = Object.assign({}, old); delete rest[name];
        try { Object.keys(rest).length ? localStorage.setItem(LEGACY.constants, JSON.stringify(rest)) : localStorage.removeItem(LEGACY.constants); } catch (_) { }
      });
      input.after(b);
    });
  }
  const hook = () => { if (window.AEWAppFixes && window.AEWAppFixes.onDomChange) window.AEWAppFixes.onDomChange(decorate); else setTimeout(hook, 100); };
  hook();
  const st = document.createElement('style');
  st.textContent = '.eng-bu-project{font:11px var(--font,inherit)!important;color:var(--fg3)!important;text-transform:none!important;letter-spacing:0!important}' +
    '.eng-bu-legacy{display:flex;align-items:center;gap:8px;padding:6px 10px;border:1px dashed var(--line2);border-radius:8px;font-size:11.5px;color:var(--fg2)}.eng-bu-legacy span{flex:1}' +
    '.eng-const-legacy{font:11px var(--mono,monospace);white-space:nowrap;max-width:220px;overflow:hidden;text-overflow:ellipsis}' +
    '.eng-const-rows label{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) auto auto!important}';
  (document.head || document.documentElement).appendChild(st);
})();
