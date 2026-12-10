// V95 unit tests — run with: node --test tests/js/   (no npm install needed)
import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeCurl, parseCurlCommand, parseFetchCommand, parsePowerShellCommand, parseHttpCommand, isHttpCommand }
  from '../../frontend/src/runtime/lib/httpCommand.js';

const SVAS = `curl --location 'https://uat-svas-service.sfinance.com.vn/insurance-loan/get-specific-insurance' \\
--header 'Content-Type: application/json' \\
--header 'X-API-KEY: LOS-SVAS-2026-ABC123' \\
--header 'Cookie: pm_sys_sys={"sys_sys": "shbf"}; singleSignOn=0' \\
--data '{
    "requestId": "REQ-004",
    "body": {"type": "DRAFT"}
}'`;

test('bash multi-line cURL: url, headers (Cookie kept), JSON body, POST inferred', () => {
  const r = parseCurlCommand(SVAS);
  assert.equal(r.url, 'https://uat-svas-service.sfinance.com.vn/insurance-loan/get-specific-insurance');
  assert.equal(r.method, 'POST');
  assert.deepEqual(r.headers.map(h => h[0]), ['Content-Type', 'X-API-KEY', 'Cookie']);
  assert.equal(r.headers[2][1], 'pm_sys_sys={"sys_sys": "shbf"}; singleSignOn=0');
  assert.deepEqual(JSON.parse(r.datas[0]), { requestId: 'REQ-004', body: { type: 'DRAFT' } });
});

test('cmd.exe "Copy as cURL (cmd)" caret escapes', () => {
  const r = parseCurlCommand('curl ^"https://api.x.com/v1/items?page=1^" ^\n  -H ^"authorization: Bearer abc^" ^\n  --data-raw ^"^{^\\^"name^\\^":^\\^"a b^\\^"^}^"');
  assert.equal(r.url, 'https://api.x.com/v1/items?page=1');
  assert.deepEqual(r.headers, [['authorization', 'Bearer abc']]);
  assert.equal(r.datas[0], '{"name":"a b"}');
});

test("bash '\\'' quoting, curl.exe, --json, -G, -I, scheme default", () => {
  assert.deepEqual(tokenizeCurl(`curl 'it'\\''s'`), ['curl', "it's"]);
  const j = parseCurlCommand(`curl.exe --json '{"a":1}' api.test/x`);
  assert.equal(j.url, 'https://api.test/x');
  assert.deepEqual(j.headers, [['Content-Type', 'application/json']]);
  const g = parseCurlCommand(`curl -G https://h/s -d q=1 -d n=2`);
  assert.equal(g.url, 'https://h/s?q=1&n=2'); assert.equal(g.method, 'GET'); assert.equal(g.datas.length, 0);
  assert.equal(parseCurlCommand('curl -I localhost:8080/health').url, 'http://localhost:8080/health');
  assert.equal(parseCurlCommand('curl -I localhost:8080/health').method, 'HEAD');
});

test('"Copy as fetch" (Chrome) → method, headers, body', () => {
  const r = parseFetchCommand(`fetch("https://api.x.com/v1/orders", {
  "headers": {"accept": "application/json", "content-type": "application/json"},
  "referrer": "https://app.x.com/",
  "body": "{\\"id\\":7}",
  "method": "POST",
  "mode": "cors",
  "credentials": "include"
});`);
  assert.equal(r.method, 'POST');
  assert.equal(r.url, 'https://api.x.com/v1/orders');
  assert.deepEqual(r.headers, [['accept', 'application/json'], ['content-type', 'application/json']]);
  assert.equal(r.datas[0], '{"id":7}');
  assert.equal(parseFetchCommand('fetch("https://h/x");').method, 'GET');
  assert.equal(parseFetchCommand('fetch("https://h/x", {not json})'), null);
});

test('PowerShell Invoke-WebRequest (DevTools) → session UA + cookies, headers, body; pseudo headers dropped', () => {
  const ps = [
    '$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession',
    '$session.UserAgent = "Mozilla/5.0 Test"',
    '$session.Cookies.Add((New-Object System.Net.Cookie("sid", "abc123", "/", "api.x.com")))',
    'Invoke-WebRequest -UseBasicParsing -Uri "https://api.x.com/v1/orders" `',
    '-Method "POST" `',
    '-WebSession $session `',
    '-Headers @{',
    '"authority"="api.x.com"',
    '  "method"="POST"',
    '  "accept"="application/json"',
    `  "x-trace"='it''s'`,
    '} `',
    '-ContentType "application/json" `',
    '-Body "{`"id`":7}"',
  ].join('\n');
  const r = parsePowerShellCommand(ps);
  assert.equal(r.url, 'https://api.x.com/v1/orders');
  assert.equal(r.method, 'POST');
  const h = Object.fromEntries(r.headers);
  assert.equal(h['User-Agent'], 'Mozilla/5.0 Test');
  assert.equal(h.accept, 'application/json');
  assert.equal(h['x-trace'], "it's");
  assert.equal(h['Content-Type'], 'application/json');
  assert.equal(h.Cookie, 'sid=abc123');
  assert.ok(!('authority' in h) && !('method' in h));
  assert.equal(r.datas[0], '{"id":7}');
});

test('dispatcher + detector', () => {
  assert.equal(parseHttpCommand(SVAS).source, 'curl');
  assert.equal(parseHttpCommand('fetch("https://h/x")').source, 'fetch');
  assert.equal(parseHttpCommand('irm https://h/x').source, 'powershell');
  assert.equal(parseHttpCommand('https://h/x'), null);
  assert.ok(isHttpCommand('curl https://x') && isHttpCommand('await fetch("u")') && !isHttpCommand('GET https://x'));
});
