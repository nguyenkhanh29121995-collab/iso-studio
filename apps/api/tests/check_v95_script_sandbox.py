#!/usr/bin/env python3
"""V95: pm.sendRequest inside the worker sandbox (the path every Pre-request / Post-response script uses).

- Postman-style header arrays and urlencoded bodies reach /api/send in the backend's shape;
- {{vars}} set earlier in the SAME script (pm.environment.set / pm.variables.set) are already
  resolved in the request (before V95 the worker only applied them after the script finished);
- the callback's pm.environment.set() lands in the script result.
Uses the real frontend/public/script-sandbox.js and frontend/src/runtime/lib/pmRequest.js; /api/send
is intercepted, so no backend or build is needed."""
import json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
try:
    from playwright.sync_api import sync_playwright
except ImportError:
    print('SKIP script sandbox: playwright is not installed'); raise SystemExit(0)

ORIGIN = 'http://aew.test'
FILES = {
    '/script-sandbox.js': ROOT / 'frontend/public/script-sandbox.js',
    '/lib/pmRequest.js': ROOT / 'frontend/src/runtime/lib/pmRequest.js',
    '/lib/httpCommand.js': ROOT / 'frontend/src/runtime/lib/httpCommand.js',
}
PAGE = """<!doctype html><html><body>
<script type="module">
import { pmRequestSpec } from '/lib/pmRequest.js';
const env = { base: 'https://api.test' };
const resolveWith = vars => v => String(v).replace(/\\{\\{\\s*([\\w.$-]+)\\s*\\}\\}/g, (m, k) => (vars && k in vars) ? vars[k] : (k in env ? env[k] : m));
window.__AEW = { pmSpec: (x, vars) => pmRequestSpec(x, resolveWith(vars)) };
window.__ready = true;
</script>
<script src="/script-sandbox.js"></script></body></html>"""
CODE = r"""
pm.environment.set('orderId', '42');
pm.variables.set('trace', 't-1');
pm.sendRequest({
  url: '{{base}}/orders/{{orderId}}',
  method: 'POST',
  header: [{ key: 'X-Trace', value: '{{trace}}' }, { key: 'X-Off', value: 'no', disabled: true }],
  body: { mode: 'urlencoded', urlencoded: [{ key: 'q', value: 'a b' }] }
}, (err, res) => {
  pm.environment.set('status', String(res.code));
  pm.environment.set('echo', res.json().ok ? 'yes' : 'no');
});
"""

checks, sent = {}, []
with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--no-sandbox'])
    page = browser.new_page()
    def handle(route):
        path = route.request.url[len(ORIGIN):].split('?')[0]
        if path == '/api/send':
            sent.append(json.loads(route.request.post_data or '{}'))
            return route.fulfill(status=200, content_type='application/json',
                                 body=json.dumps({'status': 201, 'statusText': 'Created', 'time': 5, 'headers': {}, 'body': '{"ok":true}'}))
        if path in FILES:
            return route.fulfill(status=200, content_type='application/javascript', body=FILES[path].read_text(encoding='utf-8'))
        return route.fulfill(status=200, content_type='text/html', body=PAGE)
    page.route(ORIGIN + '/**', handle)
    page.goto(ORIGIN + '/')
    page.wait_for_function('window.__ready && window.__AEW_SCRIPT_SANDBOX__')
    result = page.evaluate("""code => window.__AEW_SCRIPT_SANDBOX__.run({code, timeoutMs: 5000, maxRequests: 5,
        context: {request: {}, environment: {base: 'https://api.test'}, variables: {}, collectionVariables: {}, cookies: {}},
        applyContext: {}})""", CODE)
    browser.close()

req = sent[0] if sent else {}
checks['Exactly one request reached /api/send'] = len(sent) == 1
checks['Variables set earlier in the script are resolved in the URL'] = req.get('url') == 'https://api.test/orders/42'
checks['Header array became an object; disabled row dropped; {{var}} resolved'] = req.get('headers', {}).get('X-Trace') == 't-1' and 'X-Off' not in req.get('headers', {})
checks['urlencoded body is encoded with its Content-Type'] = req.get('raw') == 'q=a%20b' and req.get('headers', {}).get('Content-Type') == 'application/x-www-form-urlencoded'
checks['Callback ran and its pm.environment.set() is in the result'] = (result or {}).get('environment', {}).get('status') == '201' and result['environment'].get('echo') == 'yes'
checks['No script error'] = not (result or {}).get('error')

for name, ok in checks.items():
    print(('ok   ' if ok else 'FAIL ') + name)
if not all(checks.values()):
    print('sent:', json.dumps(sent)[:400]); print('result:', json.dumps(result)[:400])
print(('OK' if all(checks.values()) else 'FAIL') + f': {sum(checks.values())}/{len(checks)} sandbox checks')
sys.exit(0 if all(checks.values()) else 1)
