/* AEW shared helpers (V54) — one implementation of the things several modules used to re-implement.
 *
 *   AEWShared.shellQuote(value, quote)      POSIX shell quoting ('…' with '\'' or "…" with \ " $ `)
 *   AEWShared.curlCommand(spec)             a cURL command line (History, Runner console, collection
 *                                           docs, Code laboratory, Flow logs, Trace detail)
 *   AEWShared.stripJsonComments(text)       // and /* *\/ comments out of JSON (strings untouched)
 *   AEWShared.cleanJsonBody(text)           the body actually sent: comments stripped when that makes
 *                                           it valid JSON, otherwise unchanged
 *   AEWShared.fillVars(text, vars)          {{name}} → value (unknown names stay as they are)
 *   AEWShared.copyText(text) → Promise<boolean>   clipboard with a textarea fallback
 *   AEWShared.highlightMarkup(line)         XML / HTML syntax colours for one line (j-* classes)
 *
 * Loaded first (index.html) so every other script can rely on it. Pure functions, no DOM work at load.
 */
(function (root) {
  'use strict';
  if (root.AEWShared) return;

  function shellQuote(value, quote) {
    const v = String(value == null ? '' : value);
    if (quote === 'double') return '"' + v.replace(/[\\"$`]/g, '\\$&') + '"';
    return "'" + v.replace(/'/g, "'\\''") + "'";
  }

  function stripJsonComments(src) {
    src = String(src == null ? '' : src);
    let out = '', i = 0, inStr = false;
    while (i < src.length) {
      const ch = src[i], nx = src[i + 1];
      if (inStr) {
        out += ch;
        if (ch === '\\') { out += nx || ''; i += 2; continue; }
        if (ch === '"') inStr = false;
        i++; continue;
      }
      if (ch === '"') { inStr = true; out += ch; i++; continue; }
      if (ch === '/' && nx === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (ch === '/' && nx === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++; i += 2; continue; }
      out += ch; i++;
    }
    return out.replace(/,(\s*[}\]])/g, '$1');          // a trailing comma left by a commented-out last line
  }

  function cleanJsonBody(raw) {
    if (typeof raw !== 'string' || !/\/\/|\/\*/.test(raw) || !/^\s*[[{]/.test(raw)) return raw;
    try { JSON.parse(raw); return raw; } catch (_) { /* has comments */ }
    const s = stripJsonComments(raw);
    try { JSON.parse(s); return s; } catch (_) { return raw; }
  }

  /* V61: XML bodies — `<!-- … -->` is the XML way to switch a part of the body off (Ctrl+/ writes it).
     Like // in JSON it is removed before sending, so the server gets exactly the active part. CDATA is
     left untouched, and a comment that was alone on its line takes the line with it. */
  function stripXmlComments(src) {
    src = String(src == null ? '' : src);
    let out = '', i = 0;
    while (i < src.length) {
      if (src.startsWith('<![CDATA[', i)) {
        const end = src.indexOf(']]>', i + 9); const stop = end < 0 ? src.length : end + 3;
        out += src.slice(i, stop); i = stop; continue;
      }
      if (src.startsWith('<!--', i)) {
        const end = src.indexOf('-->', i + 4);
        if (end < 0) return src;                          // unterminated: leave the body as typed
        let next = end + 3;
        const lineStart = out.lastIndexOf('\n') + 1;
        let eol = src.indexOf('\n', next); if (eol < 0) eol = src.length;
        if (!out.slice(lineStart).trim() && !src.slice(next, eol).trim()) {
          out = out.slice(0, lineStart);                  // the comment was the whole line: drop the line
          next = eol < src.length ? eol + 1 : eol;
        }
        i = next; continue;
      }
      out += src[i]; i++;
    }
    return out;
  }
  function cleanXmlBody(raw) {
    if (typeof raw !== 'string' || raw.indexOf('<!--') < 0) return raw;
    const t = raw.replace(/^\uFEFF/, '').trimStart();
    if (!t.startsWith('<') || /^<!doctype\s+html|^<html[\s>]/i.test(t)) return raw;   // HTML keeps its comments
    return stripXmlComments(raw);
  }
  /** the body that is actually sent: JSON or XML comments removed (see above), anything else as typed */
  function cleanBody(raw) { return cleanXmlBody(cleanJsonBody(raw)); }

  function fillVars(text, vars) {
    if (typeof text !== 'string' || !vars) return text;
    const D = typeof window !== 'undefined' && window.AEWDynamicVars;          // V102: the shared substitution
    if (D && D.substitute) return D.substitute(text, vars);
    return text.replace(/\{\{\s*([^{}\s]+)\s*\}\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m));
  }

  /**
   * spec: { method, url, headers: {k: v} | [[k, v]] | [{k, v, on}], body, form: [{k, v, type, fileName}],
   *         urlencoded: [{k, v, on}],
   *         multiline=true, quote='single'|'double', longOptions=true, location=true, timeout,
   *         skipHeaders=['host','content-length'], cleanBody=true }
   * --data is used (as Postman does); only a body starting with "@" keeps --data-raw, because --data
   * would read it as a file name.
   */
  function curlCommand(spec) {
    spec = spec || {};
    const q = v => shellQuote(v, spec.quote);
    const join = spec.multiline === false ? ' ' : ' \\\n  ';
    const skip = (spec.skipHeaders || ['host', 'content-length']).map(h => String(h).toLowerCase());
    const H = spec.longOptions === false ? '-H' : '--header';
    let out = 'curl' + (spec.location === false ? '' : ' --location') + ' --request ' + String(spec.method || 'GET').toUpperCase() + ' ' + q(spec.url || '');
    let headers = spec.headers || [];
    if (!Array.isArray(headers)) headers = Object.entries(headers);
    headers.forEach(h => {
      const k = Array.isArray(h) ? h[0] : (h && (h.k != null ? h.k : h.key));
      const v = Array.isArray(h) ? h[1] : (h && (h.v != null ? h.v : h.value));
      if (!k || (h && h.on === false) || skip.includes(String(k).toLowerCase())) return;
      out += join + H + ' ' + q(k + ': ' + (v == null ? '' : v));
    });
    if (Array.isArray(spec.urlencoded) && spec.urlencoded.length) {
      spec.urlencoded.forEach(f => {
        if (!f || !f.k || f.on === false) return;
        out += join + '--data-urlencode ' + q(f.k + '=' + (f.v == null ? '' : f.v));
      });
    } else if (Array.isArray(spec.form) && spec.form.length) {
      spec.form.forEach(f => {
        if (!f || !f.k || f.on === false) return;
        out += join + '--form ' + q(f.k + '=' + (f.type === 'file' ? '@' + (f.fileName || f.v || 'file') : (f.v == null ? '' : f.v)));
      });
    } else if (spec.body != null && spec.body !== '') {
      const body = spec.cleanBody === false ? String(spec.body) : cleanBody(String(spec.body));
      out += join + (body.startsWith('@') ? '--data-raw ' : '--data ') + q(body);
    }
    if (spec.timeout > 0) out += join + '--max-time ' + spec.timeout;
    return out;
  }

  /**
   * Syntax colours for one line of XML / HTML (body editor, response Pretty / Raw). Uses the same
   * classes as JSON so every theme colours it: tag name j-k, attribute j-b, value j-s, < > / = j-p,
   * comment j-c, entity j-n. Text between tags stays plain. Works line by line (each row of the
   * editors is coloured on its own); a comment / CDATA that spans lines is coloured on its first line.
   */
  function highlightMarkup(line) {
    const e = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const span = (cls, s) => '<span class="' + cls + '">' + e(s) + '</span>';
    const text = String(line == null ? '' : line);
    let out = '', i = 0;
    const plain = s => s.replace(/&[#\w]+;|[^&]+|&/g, m => (/^&[#\w]+;$/.test(m) ? span('j-n', m) : e(m)));
    while (i < text.length) {
      const lt = text.indexOf('<', i);
      if (lt < 0) { out += plain(text.slice(i)); break; }
      if (lt > i) out += plain(text.slice(i, lt));
      i = lt;
      if (text.startsWith('<!--', i)) {
        const end = text.indexOf('-->', i + 4); const stop = end < 0 ? text.length : end + 3;
        out += span('j-c', text.slice(i, stop)); i = stop; continue;
      }
      if (text.startsWith('<![CDATA[', i)) {
        const end = text.indexOf(']]>', i); const stop = end < 0 ? text.length : end + 3;
        out += span('j-p', '<![CDATA[') + e(text.slice(i + 9, end < 0 ? stop : end)) + (end < 0 ? '' : span('j-p', ']]>')); i = stop; continue;
      }
      const m = /^<([\/?!]?)([A-Za-z_:][\w:.-]*)?/.exec(text.slice(i));
      if (!m || (!m[2] && m[1] !== '?' && m[1] !== '!')) { out += e('<'); i++; continue; }
      out += span('j-p', '<' + m[1]) + (m[2] ? span('j-k', m[2]) : '');
      i += m[0].length;
      // attributes until > or end of line
      while (i < text.length) {
        const rest = text.slice(i);
        let a;
        if ((a = /^\s+/.exec(rest))) { out += a[0]; i += a[0].length; continue; }
        if ((a = /^(\/?>|\?>)/.exec(rest))) { out += span('j-p', a[0]); i += a[0].length; break; }
        if ((a = /^([^\s=\/>"']+)(\s*=\s*)?/.exec(rest))) {
          out += span('j-b', a[1]); i += a[1].length;
          if (a[2]) {
            out += span('j-p', a[2]); i += a[2].length;
            const v = /^("[^"]*"?|'[^']*'?|[^\s>]+)/.exec(text.slice(i));
            if (v) { out += span('j-s', v[0]); i += v[0].length; }
          }
          continue;
        }
        if ((a = /^("[^"]*"?|'[^']*'?)/.exec(rest))) { out += span('j-s', a[0]); i += a[0].length; continue; }
        out += e(text[i]); i++;
      }
    }
    return out;
  }

  function copyText(text) {
    const value = String(text == null ? '' : text);
    const fallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = value; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;left:-9999px';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy'); ta.remove(); return ok;
      } catch (_) { return false; }
    };
    if (root.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(value).then(() => true, () => fallback());
    }
    return Promise.resolve(fallback());
  }

  /* V102 ONE page-wide MutationObserver (window.AEWDom). Fifteen helpers each watched the whole document
     (childList + subtree), so every DOM change was delivered fifteen times and several callbacks ran a full
     re-scan per mutation. They now subscribe here: one observer, the records filtered per subscriber
     ({scope:'body'} = only changes inside <body>; attributes only when asked for), delivered in the same
     microtask as before (no change in timing), or once per animation frame with {batch:true}. */
  const AEWDom = (() => {
    const subs = new Set();
    let mo = null, attrs = [];
    const deliver = recs => {
      if (!recs || !recs.length) return;
      for (const s of Array.from(subs)) {
        const mine = recs.filter(r => (r.type === 'childList' || (s.attrs && s.attrs.has(r.attributeName))) &&
          (!s.body || (document.body && (r.target === document.body || document.body.contains(r.target)))));
        if (!mine.length) continue;
        if (s.batch) { if (!s.queued) { s.queued = true; requestAnimationFrame(() => { s.queued = false; try { s.cb(); } catch (e) { console.warn('[AEWDom]', e); } }); } continue; }
        try { s.cb(mine); } catch (e) { console.warn('[AEWDom]', e); }
      }
    };
    const connect = () => {
      const rootEl = document.documentElement; if (!rootEl || typeof MutationObserver !== 'function') return;
      const want = Array.from(new Set([].concat(...Array.from(subs).map(s => (s.attrs ? Array.from(s.attrs) : []))))).sort();
      if (mo && want.join() === attrs.join()) return;
      if (mo) { deliver(mo.takeRecords()); mo.disconnect(); }
      attrs = want;
      mo = new MutationObserver(deliver);
      mo.observe(rootEl, Object.assign({ childList: true, subtree: true }, want.length ? { attributes: true, attributeFilter: want } : {}));
    };
    return {
      /** cb(records) — opts: {scope:'body'|'document', attributeFilter:[...], batch:boolean}. Returns unsubscribe(). */
      observe(cb, opts) {
        opts = opts || {};
        const s = { cb, body: opts.scope === 'body', attrs: opts.attributeFilter && opts.attributeFilter.length ? new Set(opts.attributeFilter) : null, batch: !!opts.batch, queued: false };
        subs.add(s); connect();
        return () => { subs.delete(s); };
      },
      size: () => subs.size,
      observers: () => (mo ? 1 : 0)
    };
  })();
  root.AEWDom = AEWDom;

  root.AEWShared = Object.freeze({ version: 'v61', shellQuote, curlCommand, stripJsonComments, cleanJsonBody, stripXmlComments, cleanXmlBody, cleanBody, fillVars, copyText, highlightMarkup });
})(typeof window !== 'undefined' ? window : globalThis);
