// V95 — pm.sendRequest request shape + "copied command → pm.sendRequest" code generator.
// Pure module (no DOM/jQuery/state); unit-tested in tests/js/pmRequest.test.mjs.
import { basicToken, parseHttpCommand } from './httpCommand.js';

const clone = v => (v == null ? v : JSON.parse(JSON.stringify(v)));

/* Postman scripts pass header as [{key,value,disabled}], a "K: V" string, or an object, and body as
   {mode:'raw'|'urlencoded'|'formdata'|'graphql', …}. The backend (/api/send) expects a header OBJECT
   plus raw/form. resolve() substitutes {{variables}}. */
export function pmRequestSpec(input, resolve) {
  const R = typeof resolve === 'function' ? resolve : (v => v);
  const spec = typeof input === 'string' ? { url: input } : (clone(input) || {});
  const headers = {};
  const put = (k, v, off) => { if (off || k == null || String(k).trim() === '') return; headers[R(String(k).trim())] = R(String(v == null ? '' : v)); };
  const h = spec.header !== undefined ? spec.header : spec.headers;
  if (typeof h === 'string') h.split(/\r?\n/).forEach(line => { const i = line.indexOf(':'); if (i > 0) put(line.slice(0, i), line.slice(i + 1).trim()); });
  else if (Array.isArray(h)) h.forEach(x => { if (x) put(x.key ?? x.k ?? x.name, x.value ?? x.v, x.disabled === true || x.on === false); });
  else if (h && typeof h === 'object') Object.keys(h).forEach(k => put(k, h[k]));
  const hasType = () => Object.keys(headers).some(k => k.toLowerCase() === 'content-type');
  const rawUrl = spec.url && typeof spec.url === 'object' && spec.url.raw !== undefined ? spec.url.raw : (spec.url || '');
  const out = { method: String(spec.method || 'GET').toUpperCase(), url: R(String(rawUrl)), headers, raw: null, bodyMode: 'raw' };
  const b = spec.body;
  const live = a => (Array.isArray(a) ? a : []).filter(x => x && x.disabled !== true && x.on !== false && (x.key ?? x.k));
  if (b == null) { /* no body */ }
  else if (typeof b !== 'object') out.raw = R(String(b));
  else if (b.mode === 'urlencoded') {
    out.raw = live(b.urlencoded).map(x => encodeURIComponent(R(String(x.key ?? x.k))) + '=' + encodeURIComponent(R(String(x.value ?? x.v ?? '')))).join('&');
    if (!hasType()) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  } else if (b.mode === 'formdata') {
    out.bodyMode = 'form';
    out.form = live(b.formdata).filter(x => x.type !== 'file').map(x => ({ k: R(String(x.key ?? x.k)), v: R(String(x.value ?? x.v ?? '')) }));
    Object.keys(headers).forEach(k => { if (k.toLowerCase() === 'content-type') delete headers[k]; });   // boundary is generated
  } else if (b.mode === 'graphql') {
    const g = b.graphql || {}; let vars = g.variables;
    if (typeof vars === 'string') { try { vars = JSON.parse(R(vars) || '{}'); } catch { vars = {}; } }
    out.raw = JSON.stringify({ query: R(String(g.query || '')), variables: vars || {} });
    if (!hasType()) headers['Content-Type'] = 'application/json';
  } else if (b.mode === 'raw' || b.raw !== undefined) {
    out.raw = R(typeof b.raw === 'string' ? b.raw : JSON.stringify(b.raw));
    const lang = b.options && b.options.raw && b.options.raw.language;
    if (!hasType() && lang) headers['Content-Type'] = { json: 'application/json', xml: 'application/xml', html: 'text/html', text: 'text/plain', javascript: 'application/javascript' }[lang] || 'text/plain';
  } else if (b.mode === 'file' || b.mode === 'none') { /* nothing sendable */ }
  else { out.raw = JSON.stringify(b); if (!hasType()) headers['Content-Type'] = 'application/json'; }
  if (out.raw === '') out.raw = null;
  return out;
}

/* Copied command (cURL / fetch / PowerShell) → runnable pm.sendRequest code. Every header is kept
   (a script call has no auto-header section); -u becomes Authorization: Basic. */
export function commandToPmSendRequest(text) {
  const c = parseHttpCommand(text); if (!c) return null;
  const headers = c.headers.slice();
  if (c.user && !headers.some(h => /^authorization$/i.test(h[0]))) headers.push(['Authorization', 'Basic ' + basicToken(c.user)]);
  const q = v => JSON.stringify(String(v));
  const ind = (str, pad) => str.split('\n').map((l, i) => (i ? pad + l : l)).join('\n');
  const kvs = (rows, pad) => rows.map(([k, v]) => `${pad}{ key: ${q(k)}, value: ${q(v)} }`).join(',\n');
  const split = x => { const i = x.indexOf('='); return i < 0 ? [x, ''] : [x.slice(0, i), x.slice(i + 1)]; };
  const out = ['pm.sendRequest({', `  url: ${q(c.url)},`, `  method: ${q(c.method)},`];
  if (headers.length) out.push('  header: [', kvs(headers, '    '), '  ],');
  const ctype = ((headers.find(h => /^content-type$/i.test(h[0])) || [])[1] || '').toLowerCase();
  const joined = c.datas.join('&');
  const looksForm = !ctype && /=/.test(joined) && !/^\s*[{[]/.test(joined) && !/\s/.test(joined);
  if (c.forms.length) {
    out.push('  body: {', "    mode: 'formdata',", '    formdata: [',
      c.forms.map(f => { const [k, v] = split(f); return v.startsWith('@')
        ? `      { key: ${q(k)}, src: ${q(v.slice(1))}, type: 'file' }`
        : `      { key: ${q(k)}, value: ${q(v)}, type: 'text' }`; }).join(',\n'),
      '    ]', '  }');
  } else if (c.urlencs.length || (c.datas.length && (ctype.includes('x-www-form-urlencoded') || looksForm))) {
    const dec = x => { try { return decodeURIComponent(String(x).replace(/\+/g, ' ')); } catch { return x; } };
    const rows = c.urlencs.map(split).concat(joined.split('&').filter(Boolean).map(p => split(p).map(dec)));
    out.push('  body: {', "    mode: 'urlencoded',", '    urlencoded: [', kvs(rows, '      '), '    ]', '  }');
  } else if (c.datas.length) {
    let json = null; try { json = JSON.parse(joined); } catch { json = null; }
    const rawExpr = json !== null && typeof json === 'object' ? `JSON.stringify(${ind(JSON.stringify(json, null, 2), '    ')})` : q(joined);
    const lang = json !== null || ctype.includes('json') ? 'json' : ctype.includes('xml') ? 'xml' : 'text';
    out.push('  body: {', "    mode: 'raw',", `    raw: ${rawExpr},`, `    options: { raw: { language: '${lang}' } }`, '  }');
  }
  if (out[out.length - 1].endsWith(',')) out[out.length - 1] = out[out.length - 1].slice(0, -1);
  out.push('}, (err, res) => {', '  if (err) { console.log(err); return; }', '  console.log(res.code, res.text());', '});');
  return out.join('\n');
}
