// V95 — pure parsers for "copied request" text, extracted from workspaceRuntime.js so they can be
// unit-tested (tests/js/httpCommand.test.mjs) and reused. No DOM, no jQuery, no app state.
//
// Every parser returns the same neutral shape, or null when the text is not that kind of command:
//   { source:'curl'|'fetch'|'powershell', method, url, headers:[[name,value]…],
//     datas:[string…], forms:[string…], urlencs:[string…], user:string|null }
// method is always set (explicit, or POST when there is a body, else GET).

/* The old approach split on whitespace and only handled single quotes — so anything real-world
   broke it: line continuations, double-quoted arguments, multi-line JSON bodies. This walks the
   string once with real quote handling instead. */
export function tokenizeCurl(text) {
  const src = String(text || '')
    .replace(/\\\r?\n/g, ' ')      // bash continuation
    .replace(/\^\r?\n/g, ' ')      // cmd.exe continuation
    .replace(/`\r?\n/g, ' ')       // PowerShell continuation
    /* "Copy as cURL (cmd)" escapes every special character with a caret (^" ^& ^% ^^).
       Once line continuations are gone, a caret only ever means "the next char is literal". */
    .replace(/\^([\s\S])/g, (m, c, off, all) => (/\^["&%^<>|!]/.test(all) ? c : m))
    .replace(/\r?\n/g, ' ');
  const out = []; let i = 0;
  while (i < src.length) {
    if (/\s/.test(src[i])) { i++; continue; }
    let token = '', quote = null, started = false;
    while (i < src.length) {
      const c = src[i];
      if (quote) {
        if (c === '\\' && quote === '"' && i + 1 < src.length) { token += src[i + 1]; i += 2; continue; }
        if (c === quote) { quote = null; i++; continue; }
        token += c; i++; continue;
      }
      /* Outside quotes, a backslash before any non-whitespace character is bash's escape for that
         one character — '\''can'\''t' is close-quote, escaped-quote, reopen-quote, one word. */
      if (c === '\\' && i + 1 < src.length && !/\s/.test(src[i + 1])) { token += src[i + 1]; started = true; i += 2; continue; }
      if (c === "'" || c === '"') { quote = c; started = true; i++; continue; }
      if (/\s/.test(c)) break;
      /* A backslash before whitespace ended the line in the original command; flattened onto one
         line the backslash survives, and treating it as an escape glued it to the next flag. */
      if (c === '\\' && /\s/.test(src[i + 1] || ' ')) { if (!started) { i += 2; break; } i += 2; continue; }
      token += c; started = true; i++;
    }
    if (started || token) out.push(token);
  }
  return out;
}

export const CURL_VALUE_FLAGS = ['-o', '--output', '-e', '--referer', '--max-time', '--connect-timeout',
  '-w', '--write-out', '-x', '--proxy', '--cert', '--key', '--cacert', '-T', '--upload-file',
  '--retry', '--resolve', '--interface'];

function finish(r) {
  if (!r || !r.url) return null;
  if (!/^[a-z][\w+.-]*:\/\//i.test(r.url) && !r.url.startsWith('{{')) {
    r.url = (/^(localhost|127\.|0\.0\.0\.0|\[::1\])/i.test(r.url) ? 'http://' : 'https://') + r.url;
  }
  const hasBody = r.datas.length || r.forms.length || r.urlencs.length;
  r.method = String(r.method || (hasBody ? 'POST' : 'GET')).toUpperCase();
  return r;
}
const blank = source => ({ source, method: null, url: '', headers: [], datas: [], forms: [], urlencs: [], user: null });
const pushHeader = (r, line) => { const i = String(line).indexOf(':'); if (i > 0) r.headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); };

export function parseCurlCommand(text) {
  const tok = tokenizeCurl(text);
  if (!tok.length || !/^curl(\.exe)?$/i.test(tok[0])) return null;
  tok.shift();
  const r = blank('curl'); let getData = false, jsonFlag = false;
  for (let i = 0; i < tok.length; i++) {
    const a = tok[i], n = tok[i + 1] || '';
    if (a === '-X' || a === '--request') { r.method = n.toUpperCase(); i++; }
    else if (a === '-H' || a === '--header') { pushHeader(r, n); i++; }
    else if (a === '-A' || a === '--user-agent') { r.headers.push(['User-Agent', n]); i++; }
    else if (a === '-b' || a === '--cookie') { r.headers.push(['Cookie', n]); i++; }
    else if (a === '-d' || a === '--data' || a === '--data-raw' || a === '--data-binary' || a === '--data-ascii') { r.datas.push(n); i++; }
    else if (a === '--json') { r.datas.push(n); jsonFlag = true; i++; }
    else if (a === '--data-urlencode') { r.urlencs.push(n); i++; }
    else if (a === '-F' || a === '--form' || a === '--form-string') { r.forms.push(n); i++; }
    else if (a === '-u' || a === '--user') { r.user = n; i++; }
    else if (a === '--url') { r.url = n; i++; }
    else if (a === '-G' || a === '--get') { getData = true; }
    else if (a === '-I' || a === '--head') { r.method = r.method || 'HEAD'; }
    else if (a.startsWith('-')) { if (CURL_VALUE_FLAGS.includes(a)) i++; }   // -k -L -s --compressed …
    else if (!r.url) r.url = a;
  }
  if (jsonFlag && !r.headers.some(h => /^content-type$/i.test(h[0]))) r.headers.push(['Content-Type', 'application/json']);
  if (getData && r.datas.length) { r.url += (r.url.includes('?') ? '&' : '?') + r.datas.join('&'); r.datas = []; }
  return finish(r);
}

/* Chrome/Edge/Firefox "Copy as fetch" (browser and Node.js variants): fetch("url", { …JSON… }); */
export function parseFetchCommand(text) {
  const m = String(text || '').trim().match(/^(?:await\s+)?fetch\(\s*(["'`])((?:\\.|(?!\1)[\s\S])*)\1\s*(?:,\s*(\{[\s\S]*\}))?\s*\)\s*;?\s*$/);
  if (!m) return null;
  const r = blank('fetch');
  r.url = m[2].replace(/\\(["'`\\])/g, '$1');
  if (m[3]) {
    let opts;
    try { opts = JSON.parse(m[3]); } catch { return null; }   // DevTools always emits JSON here
    Object.entries(opts.headers || {}).forEach(([k, v]) => r.headers.push([k, String(v)]));
    if (opts.body != null && opts.body !== '') r.datas.push(String(opts.body));
    if (opts.method) r.method = String(opts.method);
  }
  return finish(r);
}

/* PowerShell: Invoke-WebRequest / Invoke-RestMethod (DevTools "Copy as PowerShell" included). */
function readPs(src, i) {
  const q = src[i];
  if (q !== '"' && q !== "'") { const m = src.slice(i).match(/^[^\s`]+/); return m ? [m[0], i + m[0].length] : ['', i]; }
  let out = ''; i++;
  while (i < src.length) {
    const c = src[i];
    if (q === "'" && c === "'" && src[i + 1] === "'") { out += "'"; i += 2; continue; }
    if (q === '"' && c === '`' && i + 1 < src.length) {
      const n = src[i + 1]; out += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'r' ? '\r' : n; i += 2; continue;
    }
    if (q === '"' && c === '"' && src[i + 1] === '"') { out += '"'; i += 2; continue; }
    if (c === q) return [out, i + 1];
    out += c; i++;
  }
  return [out, i];
}
export function parsePowerShellCommand(text) {
  const src = String(text || '');
  const at = src.search(/\b(Invoke-WebRequest|Invoke-RestMethod|iwr|irm)\b/i);
  if (at < 0) return null;
  const r = blank('powershell');
  const ua = src.match(/\$session\.UserAgent\s*=\s*(["'])/);
  if (ua) r.headers.push(['User-Agent', readPs(src, ua.index + ua[0].length - 1)[0]]);
  const cookies = [];
  const cookieRx = /New-Object\s+System\.Net\.Cookie\(\s*/g; let cm;
  while ((cm = cookieRx.exec(src))) {
    let i = cm.index + cm[0].length; const [name, j] = readPs(src, i); i = src.indexOf(',', j) + 1;
    while (/\s/.test(src[i])) i++;
    const [value] = readPs(src, i); if (name) cookies.push(name + '=' + value);
  }
  const body = src.slice(at).replace(/`\r?\n/g, ' ');
  const flag = name => { const m = new RegExp('\\s-' + name + '\\s+', 'i').exec(body); return m ? m.index + m[0].length : -1; };
  let i;
  if ((i = flag('Uri')) >= 0) r.url = readPs(body, i)[0];
  else { const m = body.match(/^\S+\s+(["']?)(https?:\/\/[^\s"']+)\1/i); if (m) r.url = m[2]; }
  if ((i = flag('Method')) >= 0) r.method = readPs(body, i)[0];
  if ((i = flag('ContentType')) >= 0) r.headers.push(['Content-Type', readPs(body, i)[0]]);
  if ((i = flag('Headers')) >= 0 && body.slice(i, i + 2) === '@{') {
    let k = i + 2;
    while (k < body.length && body[k] !== '}') {
      while (k < body.length && /[\s;]/.test(body[k])) k++;
      if (body[k] === '}') break;
      const [name, a] = readPs(body, k); k = body.indexOf('=', a) + 1; if (k <= 0) break;
      while (/\s/.test(body[k])) k++;
      const [value, b] = readPs(body, k); k = b;
      if (name && !/^(authority|method|path|scheme)$/i.test(name)) r.headers.push([name, value]);
    }
  }
  if ((i = flag('Body')) >= 0) r.datas.push(readPs(body, i)[0]);
  if (cookies.length && !r.headers.some(h => /^cookie$/i.test(h[0]))) r.headers.push(['Cookie', cookies.join('; ')]);
  return finish(r);
}

/** Detect and parse any supported copied-request format. */
export function parseHttpCommand(text) {
  const t = String(text || '').trim();
  if (/^curl(\.exe)?\s/i.test(t)) return parseCurlCommand(t);
  if (/^(?:await\s+)?fetch\(/.test(t)) return parseFetchCommand(t);
  if (/\b(Invoke-WebRequest|Invoke-RestMethod)\b/i.test(t) || /^\$session\s*=/.test(t) || /^(iwr|irm)\s/i.test(t)) return parsePowerShellCommand(t);
  return null;
}
export const isHttpCommand = text => {
  const t = String(text || '').trim();
  return /^curl(\.exe)?\s/i.test(t) || /^(?:await\s+)?fetch\(/.test(t)
    || /\b(Invoke-WebRequest|Invoke-RestMethod)\b/i.test(t) || /^(iwr|irm)\s/i.test(t);
};

/** Basic credentials → base64 (UTF-8 safe). */
export function basicToken(user) {
  const s = user.includes(':') ? user : user + ':';
  const bytes = new TextEncoder().encode(s);
  let bin = ''; bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin);
}
