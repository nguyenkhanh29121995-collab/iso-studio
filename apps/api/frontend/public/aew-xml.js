/* V104 AEWXml — a small XML reader that works without the DOM (inside the script Worker, which has no
 * DOMParser) and in the page.
 *
 *   AEWXml.toJson(xml)  — Postman's xml2Json(): the shape of xml2js with {explicitArray:false, trim:true}
 *       <a x="1">hi</a>          -> {a: {_: 'hi', $: {x: '1'}}}
 *       <a><b>1</b><b>2</b></a>  -> {a: {b: ['1', '2']}}
 *       <a/>                     -> {a: ''}
 *     element names keep their prefix ('soap:Envelope'); attributes (xmlns included) go under '$';
 *     text next to attributes or children goes under '_'; CDATA is text; comments / PIs / DOCTYPE are skipped.
 *   AEWXml.parse(xml)   — a tree: {name, local, attrs, children, text}
 *   AEWXml.soapFault(xml) — {version, code, reason, actor, detail} when the body is a SOAP 1.1 / 1.2 Fault, else null
 *
 * The factory's source is also put into the script Worker (script-sandbox.js), so it must not use the DOM.
 */
(function () {
  'use strict';
  function factory() {
    const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
    const decode = s => s.replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g, (m, e) =>
      e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e]);
    const local = n => { const i = n.indexOf(':'); return i < 0 ? n : n.slice(i + 1); };

    function parse(xml) {
      const s = String(xml == null ? '' : xml);
      let i = 0;
      const root = { name: '#document', children: [], text: '' };
      const stack = [root];
      const fail = msg => { const line = s.slice(0, i).split('\n').length; throw new Error('Invalid XML (line ' + line + '): ' + msg); };
      while (i < s.length) {
        const lt = s.indexOf('<', i);
        const top = stack[stack.length - 1];
        if (lt < 0) { top.text += decode(s.slice(i)); break; }
        if (lt > i) top.text += decode(s.slice(i, lt));
        i = lt;
        if (s.startsWith('<!--', i)) { const e = s.indexOf('-->', i + 4); if (e < 0) fail('unclosed comment'); i = e + 3; continue; }
        if (s.startsWith('<![CDATA[', i)) { const e = s.indexOf(']]>', i + 9); if (e < 0) fail('unclosed CDATA'); top.text += s.slice(i + 9, e); i = e + 3; continue; }
        if (s.startsWith('<?', i)) { const e = s.indexOf('?>', i + 2); if (e < 0) fail('unclosed <?'); i = e + 2; continue; }
        if (s.startsWith('<!', i)) {                 // DOCTYPE, possibly with an internal subset [...]
          let depth = 0, j = i + 2;
          for (; j < s.length; j++) { if (s[j] === '[') depth++; else if (s[j] === ']') depth--; else if (s[j] === '>' && depth <= 0) break; }
          i = j + 1; continue;
        }
        if (s[i + 1] === '/') {
          const e = s.indexOf('>', i); if (e < 0) fail('unclosed end tag');
          const name = s.slice(i + 2, e).trim();
          if (stack.length < 2) fail('unexpected </' + name + '>');
          const open = stack.pop();
          if (open.name !== name) fail('</' + name + '> closes <' + open.name + '>');
          i = e + 1; continue;
        }
        // start tag
        const m = /^<([A-Za-z_][\w.\-:]*)/.exec(s.slice(i, i + 256));
        if (!m) fail('bad tag');
        const el = { name: m[1], local: local(m[1]), attrs: {}, children: [], text: '' };
        i += m[0].length;
        let selfClose = false;
        for (;;) {
          while (i < s.length && /\s/.test(s[i])) i++;
          if (s.startsWith('/>', i)) { selfClose = true; i += 2; break; }
          if (s[i] === '>') { i++; break; }
          const a = /^([A-Za-z_][\w.\-:]*)\s*=\s*("([^"]*)"|'([^']*)')/.exec(s.slice(i, i + 65536));
          if (!a) fail('bad attribute in <' + el.name + '>');
          el.attrs[a[1]] = decode(a[3] != null ? a[3] : a[4]);
          i += a[0].length;
        }
        top.children.push(el);
        if (!selfClose) stack.push(el);
      }
      if (stack.length > 1) fail('<' + stack[stack.length - 1].name + '> is not closed');
      const els = root.children;
      if (!els.length) fail('no root element');
      return els[0];
    }

    function toValue(el) {
      const text = el.text.trim();
      const hasAttrs = Object.keys(el.attrs).length > 0;
      if (!el.children.length && !hasAttrs) return text;
      const o = {};
      if (hasAttrs) o.$ = Object.assign({}, el.attrs);
      el.children.forEach(c => {
        const v = toValue(c);
        if (Object.prototype.hasOwnProperty.call(o, c.name)) {
          if (!Array.isArray(o[c.name]) || !o[c.name].__multi) { o[c.name] = [o[c.name]]; Object.defineProperty(o[c.name], '__multi', { value: true }); }
          o[c.name].push(v);
        } else o[c.name] = v;
      });
      if (text) o._ = text;
      return o;
    }
    function toJson(xml) { const el = parse(xml); const out = {}; out[el.name] = toValue(el); return out; }

    const SOAP11 = 'http://schemas.xmlsoap.org/soap/envelope/', SOAP12 = 'http://www.w3.org/2003/05/soap-envelope';
    function find(el, localName) { if (el.local === localName) return el; for (const c of el.children) { const f = find(c, localName); if (f) return f; } return null; }
    const child = (el, n) => el && el.children.find(c => c.local === n);
    const deepText = el => !el ? '' : (el.text + el.children.map(deepText).join(' ')).replace(/\s+/g, ' ').trim();
    function soapFault(xml) {
      let doc;
      try { doc = parse(xml); } catch (e) { return null; }
      if (doc.local !== 'Envelope') return null;
      const fault = find(doc, 'Fault');
      if (!fault) return null;
      const ns = Object.keys(doc.attrs).map(k => doc.attrs[k]);
      const v12 = ns.indexOf(SOAP12) >= 0 || !!child(fault, 'Code');
      if (v12) {
        const code = child(fault, 'Code'), reason = child(fault, 'Reason');
        const sub = code && child(code, 'Subcode');
        return { version: '1.2', code: deepText(child(code, 'Value')) + (sub ? ' / ' + deepText(child(sub, 'Value')) : ''),
          reason: deepText(reason && (child(reason, 'Text') || reason)), actor: deepText(child(fault, 'Role') || child(fault, 'Node')),
          detail: deepText(child(fault, 'Detail')) };
      }
      return { version: '1.1', code: deepText(child(fault, 'faultcode')), reason: deepText(child(fault, 'faultstring')),
        actor: deepText(child(fault, 'faultactor')), detail: deepText(child(fault, 'detail')) };
    }
    return { parse, toJson, soapFault, SOAP11, SOAP12 };
  }
  const api = factory();
  api.factorySource = '(' + factory.toString() + ')';
  if (typeof window !== 'undefined') window.AEWXml = api;
})();
