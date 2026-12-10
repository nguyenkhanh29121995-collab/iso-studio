/* V112: three-way merge of a workspace (collections, folders, requests, environments).

   A page saves its whole workspace. When another window, another device or a server-side action changed the
   workspace since this page loaded it, the server refuses the save (409) and sends the current version; the
   page then merges, per item:

     base   = what this page loaded / last saved (the common starting point)
     mine   = what this page has now
     theirs = what the server has now

   - changed on one side only            -> that side's version
   - changed on both sides, differently  -> mine (the person is looking at it), reported as a conflict
   - deleted on one side, edited on the other -> the edit is kept (no work is ever lost), reported
   - added on either side                -> kept, where it was added
   - an item added / edited inside a folder or collection the other side deleted brings that parent back
   - the order inside each folder / collection is merged the same way; environments per environment.

   Only data fields are compared: a folder being open, saved examples and the last response are view state.
   Pure function, no DOM: window.AEWWorkspaceMerge in the page, module.exports in Node (tests). */
(function (root) {
  'use strict';
  var VIEW_KEYS = { items: 1, open: 1, examples: 1, lastResponse: 1 };

  function stable(v) {
    if (v === undefined) return 'undefined';
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    var keys = Object.keys(v).filter(function (k) { return v[k] !== undefined; }).sort();
    return '{' + keys.map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
  }
  function isFolder(it) {
    var spec = (it && it.req) || {};
    return !!(it && (it.folder || (!('method' in spec) && !('url' in spec))));
  }
  function sig(entry) {
    if (!entry) return undefined;
    var o = entry.obj, out = {};
    Object.keys(o).forEach(function (k) { if (!VIEW_KEYS[k] && k.charAt(0) !== '_') out[k] = o[k]; });
    return entry.kind + stable(out);
  }
  function index(ws) {
    var nodes = new Map(), order = new Map();
    var cols = (ws && Array.isArray(ws.collections)) ? ws.collections : [];
    function walk(items, pid) {
      var ids = [];
      (items || []).forEach(function (it) {
        if (!it || typeof it !== 'object' || !it.id || nodes.has(it.id)) return;
        ids.push(it.id);
        var folder = isFolder(it);
        nodes.set(it.id, { obj: it, parent: pid, kind: folder ? 'f' : 'r' });
        if (folder) walk(it.items, it.id);
      });
      order.set(pid, ids);
    }
    var rootIds = [];
    cols.forEach(function (c) {
      if (!c || !c.id || nodes.has(c.id)) return;
      rootIds.push(c.id);
      nodes.set(c.id, { obj: c, parent: '', kind: 'c' });
      walk(c.items, c.id);
    });
    order.set('', rootIds);
    return { nodes: nodes, order: order };
  }
  function nameOf(entry) {
    var o = entry && entry.obj;
    return (o && (o.name || (o.req && o.req.name))) || '';
  }

  function merge(base, mine, theirs) {
    var B = index(base), M = index(mine), T = index(theirs);
    var conflicts = [];
    var chosen = new Map();            // id -> {entry, from:'m'|'t'}
    var all = new Set();
    [B, M, T].forEach(function (x) { x.nodes.forEach(function (_, id) { all.add(id); }); });

    all.forEach(function (id) {
      var b = B.nodes.get(id), m = M.nodes.get(id), t = T.nodes.get(id);
      var sb = sig(b), sm = sig(m), st = sig(t);
      var pick;
      if (sm === st) pick = m ? 'm' : null;
      else if (sb === sm) pick = t ? 't' : null;          // only theirs changed (or deleted)
      else if (sb === st) pick = m ? 'm' : null;          // only mine changed (or deleted)
      else if (!m) { pick = 't'; conflicts.push({ id: id, name: nameOf(t), kind: t.kind, type: 'kept-their-edit' }); }
      else if (!t) { pick = 'm'; conflicts.push({ id: id, name: nameOf(m), kind: m.kind, type: 'kept-your-edit-of-deleted' }); }
      else { pick = 'm'; conflicts.push({ id: id, name: nameOf(m), kind: m.kind, type: 'both-changed' }); }
      if (!pick) return;
      var e = pick === 'm' ? m : t;
      // where it lives: the same three-way rule on its parent
      var pb = b && b.parent, pm = m && m.parent, pt = t && t.parent, parent;
      if (pm !== undefined && pm === pt) parent = pm;
      else if (pb === pm && pt !== undefined) parent = pt;
      else if (pm !== undefined) parent = pm;
      else parent = pt;
      chosen.set(id, { entry: e, from: pick, parent: parent, changed: !b || sig(e) !== sb });
    });

    // an item that survives inside a parent that does not brings the parent back (never orphan someone's work)
    var revived = [];
    chosen.forEach(function (c, id) {
      var pid = c.parent, guard = 0;
      while (pid && !chosen.has(pid) && guard++ < 1000) {
        var pe = M.nodes.get(pid) || T.nodes.get(pid) || B.nodes.get(pid);
        if (!pe) break;
        var b = B.nodes.get(pid), m = M.nodes.get(pid), t = T.nodes.get(pid);
        var pp = m ? m.parent : (t ? t.parent : (b ? b.parent : ''));
        chosen.set(pid, { entry: pe, from: M.nodes.has(pid) ? 'm' : 't', parent: pp, changed: false });
        revived.push({ id: pid, name: nameOf(pe), kind: pe.kind, type: 'brought-back' });
        pid = pp;
      }
    });
    conflicts = conflicts.concat(revived);

    function orderFor(pid) {
      var bo = B.order.get(pid), mo = M.order.get(pid), to = T.order.get(pid);
      var sb = stable(bo || []), sm = stable(mo || []), st = stable(to || []);
      var first;
      if (mo && sm === st) first = mo;
      else if (sb === sm && to) first = to;
      else if (mo) first = mo;
      else first = to || bo || [];
      var out = [], seen = new Set();
      function add(list) {
        (list || []).forEach(function (id) {
          var c = chosen.get(id);
          if (c && c.parent === pid && !seen.has(id)) { seen.add(id); out.push(id); }
        });
      }
      add(first); add(mo); add(to); add(bo);
      chosen.forEach(function (c, id) { if (c.parent === pid && !seen.has(id)) { seen.add(id); out.push(id); } });
      return out;
    }
    function build(id) {
      var c = chosen.get(id), src = c.entry.obj, out = {};
      Object.keys(src).forEach(function (k) { if (k !== 'items') out[k] = src[k]; });
      var mineEntry = M.nodes.get(id);
      if (mineEntry && 'open' in mineEntry.obj) out.open = mineEntry.obj.open;     // view state: this page's
      if (c.entry.kind !== 'r') out.items = orderFor(id).map(build);
      return out;
    }
    var collections = orderFor('').map(build);

    // environments: per name, the same rule
    var be = (base && base.envs) || {}, me = (mine && mine.envs) || {}, te = (theirs && theirs.envs) || {};
    var envs = {}, names = [];
    [me, te, be].forEach(function (o) { Object.keys(o).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); }); });
    names.forEach(function (n) {
      var sb = n in be ? stable(be[n]) : undefined, sm = n in me ? stable(me[n]) : undefined, st = n in te ? stable(te[n]) : undefined;
      if (sm === st) { if (n in me) envs[n] = me[n]; }
      else if (sb === sm) { if (n in te) envs[n] = te[n]; }
      else if (sb === st) { if (n in me) envs[n] = me[n]; }
      else if (!(n in me)) { envs[n] = te[n]; conflicts.push({ id: 'env:' + n, name: n, kind: 'e', type: 'kept-their-edit' }); }
      else { envs[n] = me[n]; if (n in te) conflicts.push({ id: 'env:' + n, name: n, kind: 'e', type: 'both-changed' }); }
    });
    var bEnv = base && base.env, mEnv = mine && mine.env, tEnv = theirs && theirs.env, env;
    if (mEnv === tEnv) env = mEnv; else if (bEnv === mEnv) env = tEnv; else env = mEnv;
    if (env && !(env in envs)) env = (mEnv in envs) ? mEnv : ((tEnv in envs) ? tEnv : (Object.keys(envs)[0] || null));

    return { collections: collections, envs: envs, env: env === undefined ? null : env, conflicts: conflicts };
  }

  /* What changed between two versions, for the "synced from another window" message. */
  function summary(before, after) {
    var A = index(before), Z = index(after), added = 0, removed = 0, changed = 0;
    Z.nodes.forEach(function (e, id) { var a = A.nodes.get(id); if (!a) added++; else if (sig(a) !== sig(e)) changed++; });
    A.nodes.forEach(function (_, id) { if (!Z.nodes.has(id)) removed++; });
    return { added: added, removed: removed, changed: changed };
  }

  var api = { merge: merge, summary: summary, stable: stable };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.AEWWorkspaceMerge = api;
})(typeof window !== 'undefined' ? window : null);
