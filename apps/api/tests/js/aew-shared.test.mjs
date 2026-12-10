// V54 unit tests for frontend/public/aew-shared.js (node --test tests/js/aew-shared.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ctx = { console };
ctx.window = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync(join(HERE, '../../frontend/public/aew-shared.js'), 'utf8'), ctx);
const S = ctx.AEWShared;

const TRICKY = ["plain", "O'Brien", 'say "hi"', '$HOME `id` \\n', "it's \"both\" $x", '', 'multi\nline'];
const bash = (() => { try { return execFileSync('bash', ['-c', 'echo ok']).toString().trim() === 'ok'; } catch { return false; } })();

test('shellQuote round-trips through bash, single and double', { skip: !bash }, () => {
  for (const quote of ['single', 'double']) for (const v of TRICKY) {
    const out = execFileSync('bash', ['-c', 'printf %s ' + S.shellQuote(v, quote)]).toString();
    assert.equal(out, v, `${quote}: ${JSON.stringify(v)}`);
  }
});

test('curlCommand: --data, headers, skip host/content-length, multiline', () => {
  const cmd = S.curlCommand({ method: 'post', url: 'https://x/a?q=1', headers: { 'Content-Type': 'application/json', Host: 'x', 'X-A': "it's" }, body: '{"a":1}' });
  assert.match(cmd, /^curl --location --request POST 'https:\/\/x\/a\?q=1' \\\n  --header 'Content-Type: application\/json' \\\n  --header 'X-A: it'\\''s' \\\n  --data '\{"a":1\}'$/);
  assert.ok(!/Host:/.test(cmd));
  assert.equal(S.curlCommand({ url: 'u', multiline: false, longOptions: false, headers: [['A', '1']] }), "curl --location --request GET 'u' -H 'A: 1'");
});

test('curlCommand: a body starting with @ keeps --data-raw; JSON comments are stripped', () => {
  assert.match(S.curlCommand({ url: 'u', body: '@not-a-file' }), /--data-raw '@not-a-file'/);
  const cmd = S.curlCommand({ url: 'u', body: '{\n  // x\n  "a": 1, /* c */ "b": "http://x//y"\n}' });
  assert.ok(!cmd.includes('// x') && !cmd.includes('/* c */') && cmd.includes('http://x//y'), cmd);
});

test('curlCommand: form fields and files, disabled rows skipped', () => {
  const cmd = S.curlCommand({ method: 'POST', url: 'u', form: [{ k: 'a', v: '1' }, { k: 'f', type: 'file', fileName: 'x.png' }, { k: 'off', v: '2', on: false }] });
  assert.ok(cmd.includes("--form 'a=1'") && cmd.includes("--form 'f=@x.png'") && !cmd.includes('off='), cmd);
});

test('generated command runs in bash and sends exactly the request', { skip: !bash }, () => {
  const body = '{"name":"O\'Brien","note":"$HOME `id` \\"q\\""}';
  const cmd = S.curlCommand({ method: 'POST', url: 'http://127.0.0.1:9/never', headers: { 'X-Q': "it's" }, body });
  // replace curl with a printer of its arguments to check what the shell passes
  const args = execFileSync('bash', ['-c', 'curl(){ for a in "$@"; do printf "%s\\0" "$a"; done; }; ' + cmd]).toString().split('\0').slice(0, -1);
  assert.deepEqual(args, ['--location', '--request', 'POST', 'http://127.0.0.1:9/never', '--header', "X-Q: it's", '--data', body]);
});

test('curlCommand: x-www-form-urlencoded', () => {
  const cmd = S.curlCommand({ method: 'POST', url: 'u', urlencoded: [{ k: 'a', v: 'x y' }, { k: 'b', v: "it's" }] });
  assert.ok(cmd.includes("--data-urlencode 'a=x y'") && cmd.includes("--data-urlencode 'b=it'\\''s'"), cmd);
});

test('stripJsonComments / cleanJsonBody', () => {
  assert.equal(S.stripJsonComments('{"a":1, // c\n"u":"http://x//y" /* d */}'), '{"a":1, \n"u":"http://x//y" }');
  assert.deepEqual(JSON.parse(S.cleanJsonBody('{\n "a": 1,\n // "b": 2\n}')), { a: 1 });
  assert.equal(S.cleanJsonBody('not json // keep'), 'not json // keep');
  assert.equal(S.cleanJsonBody('{"a": 1}'), '{"a": 1}');
});

test('fillVars', () => {
  assert.equal(S.fillVars('{{base}}/x/{{ id }}/{{missing}}', { base: 'https://h', id: 7 }), 'https://h/x/7/{{missing}}');
});

test('highlightMarkup: classes per token, text unchanged, nothing unescaped', () => {
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<soap:Envelope xmlns:soap="http://x" a=1 disabled>',
    '  <name>Tom &amp; Jerry</name>', '<!-- note -->', '<br/>', '<![CDATA[a<b]]>', 'a < b && c', "<div class='x' onclick=\"alert('<x>')\">", '</root>', ''];
  const unescape = h => h.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  for (const l of lines) {
    const h = S.highlightMarkup(l);
    assert.equal(unescape(h), l, l);                                     // the text is exactly the input
    assert.ok(!/<(?!\/?span)/.test(h), 'raw markup leaked: ' + h);        // only our own <span> tags
  }
  const h = S.highlightMarkup('<item id="1">x</item>');
  assert.ok(h.includes('<span class="j-k">item</span>') && h.includes('<span class="j-b">id</span>') && h.includes('<span class="j-s">&quot;1&quot;</span>'), h);
  assert.ok(S.highlightMarkup('<!-- c -->').startsWith('<span class="j-c">'));
});

test('cleanBody: XML comments removed before sending, CDATA and HTML untouched', () => {
  const x = '<a>\n  <!-- <b>1</b> -->\n  <c>2</c> <!-- note -->\n  <d><![CDATA[ x <!-- y --> ]]></d>\n</a>';
  assert.equal(S.cleanBody(x), '<a>\n  <c>2</c> \n  <d><![CDATA[ x <!-- y --> ]]></d>\n</a>');
  assert.equal(S.cleanBody('<a><!-- unterminated </a>'), '<a><!-- unterminated </a>');
  assert.equal(S.cleanBody('<!DOCTYPE html><html><!-- k --></html>'), '<!DOCTYPE html><html><!-- k --></html>');
  assert.equal(S.cleanBody('text with <!-- not xml'), 'text with <!-- not xml');
  assert.deepEqual(JSON.parse(S.cleanBody('{\n "a": 1, // x\n "b": 2\n}')), { a: 1, b: 2 });   // JSON still handled
  assert.ok(!S.curlCommand({ url: 'u', body: '<a><!-- off --><b/></a>' }).includes('off'));
});
