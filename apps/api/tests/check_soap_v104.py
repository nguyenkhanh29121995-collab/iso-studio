#!/usr/bin/env python3
"""V104 SOAP, end to end on the CURRENT runtime (dev harness) against a mock SOAP server:
1. Import from a WSDL URL (?wsdl): a folder per SOAP 1.1 / 1.2 port, a request per operation, the imported XSD
   (common.xsd) is read, the envelope sample, SOAPAction and headers are right; a pasted WSDL imports too.
2. Body › raw › SOAP: the SOAP bar (version, SOAPAction, envelope); sending gives the server text/xml + SOAPAction
   (1.1) or application/soap+xml; action=… (1.2); switching version rewrites the envelope namespace and headers;
   leaving SOAP removes its headers; a new SOAP request starts with an envelope; cURL import of a SOAP call keeps it SOAP.
3. Scripts: xml2Json(...) and pm.response.xml() (Postman's shape: $ attributes, _ text, repeated → array).
4. A SOAP Fault (HTTP 500) is shown with its code and reason."""
import json, pathlib, re, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP soap v104:', e); raise SystemExit(0)

FIX = ROOT / 'tests/fixtures/wsdl'
seen = []
class Soap(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, code, body, ctype='text/xml; charset=utf-8'):
        b = body.encode(); self.send_response(code); self.send_header('Content-Type', ctype); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        if self.path.startswith('/svc') and 'wsdl' in self.path.lower():
            w = (FIX / 'customer.wsdl').read_text().replace('https://uat.bank.example/CustomerService.asmx', 'http://127.0.0.1:%d/svc' % PORT)
            return self._send(200, w)
        if self.path == '/common.xsd':
            return self._send(200, (FIX / 'common.xsd').read_text())
        self._send(404, 'no')
    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0); body = self.rfile.read(n).decode()
        ct = self.headers.get('Content-Type', ''); act = self.headers.get('SOAPAction')
        seen.append({'ct': ct, 'action': act, 'body': body})
        v12 = 'soap+xml' in ct
        env = 'http://www.w3.org/2003/05/soap-envelope' if v12 else 'http://schemas.xmlsoap.org/soap/envelope/'
        if not v12 and not (ct.startswith('text/xml') and act is not None):
            return self._send(415, 'SOAP 1.1 needs text/xml and SOAPAction', 'text/plain')
        if '>missing<' in body:
            return self._send(500, '<s:Envelope xmlns:s="%s"><s:Body><s:Fault><faultcode>s:Client</faultcode><faultstring>Customer missing was not found</faultstring><detail><code>E404</code></detail></s:Fault></s:Body></s:Envelope>' % env)
        return self._send(200, '<s:Envelope xmlns:s="%s"><s:Body><GetCustomerResponse xmlns="http://bank.example/customer"><customer kind="person"><name>An</name><accounts><number>1</number></accounts><accounts><number>2</number></accounts></customer></GetCustomerResponse></s:Body></s:Envelope>' % env,
                          'application/soap+xml; charset=utf-8' if v12 else 'text/xml; charset=utf-8')
srv = ThreadingHTTPServer(('127.0.0.1', 0), Soap); PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d' % PORT

with harness_app() as base:
    with sync_playwright() as pw:
        br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1440, 'height': 900})
        native = []; page.on('dialog', lambda d: (native.append(d.message), d.dismiss()))
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        open_harness(page, base)
        page.wait_for_function("!!window.AEWXml && !!window.__AEW_SCRIPT_SANDBOX__", timeout=20000)
        js = lambda c, a=None: page.evaluate(c, a)

        # ---- 1. WSDL import by URL ----
        js("()=>{ $('#importCol').trigger('click'); }"); page.wait_for_selector('#openWsdlImport', timeout=5000)
        page.click('#openWsdlImport'); page.wait_for_selector('#wsdlUrl')
        page.fill('#wsdlUrl', BASE + '/svc?wsdl'); page.click('#wsdlGo')
        page.wait_for_function("__AEW.state.collections.some(c=>c.name==='CustomerService')", timeout=15000)
        col = js("__AEW.state.collections.find(c=>c.name==='CustomerService')")
        assert [f['name'] for f in col['items']] == ['CustomerServiceSoap', 'CustomerServiceSoap12'], [f['name'] for f in col['items']]
        get11 = col['items'][0]['items'][0]['req']
        assert get11['url'] == BASE + '/svc' and get11['body']['soap'] == {'version': '1.1', 'action': 'http://bank.example/customer/GetCustomer'}, get11['body'].get('soap')
        assert '<ns2:page>0</ns2:page>' in get11['body']['raw'], get11['body']['raw']                       # common.xsd was read
        assert {h['k']: h['v'] for h in get11['headers'] if h['k']}['SOAPAction'] == '"http://bank.example/customer/GetCustomer"'
        upd12 = col['items'][1]['items'][1]['req']
        assert 'application/soap+xml' in upd12['headers'][0]['v'] and 'action="http://bank.example/customer/UpdateCustomer"' in upd12['headers'][0]['v']

        # ---- 2. send a SOAP 1.1 request from the collection ----
        def open_req(req):
            js("r=>{const t=__AEW.T(); t.req=JSON.parse(JSON.stringify(r)); t.savedId=null; t.rt='body'; __AEW.renderAll();}", req)
            page.wait_for_timeout(250)
        def send():
            n = len(seen); js("()=>{__AEW.T().res=null}"); page.click('#send')
            page.wait_for_function("(()=>{const t=__AEW.T(); return t.res&&!t.loading})()", timeout=15000); page.wait_for_timeout(300)
            assert len(seen) == n + 1, 'not sent'
            return seen[-1]
        open_req(get11)
        assert js("document.getElementById('rawLang').value") == 'soap' and js("!!document.querySelector('.soap-bar')")
        assert js("document.getElementById('soapAction').value") == 'http://bank.example/customer/GetCustomer'
        got = send()
        assert got['ct'].startswith('text/xml') and got['action'] == '"http://bank.example/customer/GetCustomer"', got
        assert js("__AEW.T().res.status") == 200
        # ---- 3. scripts: pm.response.xml() and xml2Json ----
        js("""()=>{const t=__AEW.T(); t.req.tests=`const x = pm.response.xml();
const c = x['s:Envelope']['s:Body'].GetCustomerResponse.customer;
pm.test('name', () => pm.expect(c.name).to.equal('An'));
pm.test('kind attr', () => pm.expect(c.$.kind).to.equal('person'));
pm.test('repeated', () => pm.expect(c.accounts.map(a => a.number)).to.deep.equal(['1','2']));
pm.test('xml2Json', () => pm.expect(xml2Json('<a x="1">t</a>')).to.deep.equal({a:{_:'t',$:{x:'1'}}}));`; }""")
        send()
        page.wait_for_function("(__AEW.T().testResults||__AEW.T().tests||[]).length>=4 || document.querySelectorAll('.test-row,.tr-row').length>=4", timeout=8000) if False else page.wait_for_timeout(600)
        results = js("(__AEW.T().tests||[]).map(x=>[x.name,x.ok!==undefined?x.ok:x.passed,x.msg||x.error||''])")
        assert results and all(r[1] for r in results) and len(results) >= 4, results
        js("()=>{__AEW.T().req.tests='';}")
        # ---- 4. SOAP Fault ----
        js("()=>{const b=__AEW.T().req.body; b.raw=b.raw.replace('<ns1:customerId>?</ns1:customerId>','<ns1:customerId>missing</ns1:customerId>'); __AEW.renderAll();}")
        send()
        assert js("__AEW.T().res.status") == 500
        js("()=>{const t=__AEW.T(); t.resTab='body'; __AEW.renderAll();}"); page.wait_for_selector('.soap-fault', timeout=5000)
        fault = js("document.querySelector('.soap-fault').innerText")
        assert 's:Client' in fault and 'Customer missing was not found' in fault and 'E404' in fault, fault
        # ---- version switch 1.1 → 1.2 ----
        page.select_option('#soapVersion', '1.2') if js("getComputedStyle(document.getElementById('soapVersion')).display!=='none'") else js("()=>{const s=document.getElementById('soapVersion'); s.value='1.2'; s.dispatchEvent(new Event('change',{bubbles:true}));}")
        page.wait_for_timeout(250)
        req = js("__AEW.T().req")
        hk = {h['k']: h['v'] for h in req['headers'] if h['k']}
        assert 'SOAPAction' not in hk and hk['Content-Type'].startswith('application/soap+xml') and 'action="http://bank.example/customer/GetCustomer"' in hk['Content-Type'], hk
        assert 'http://www.w3.org/2003/05/soap-envelope' in req['body']['raw'] and 'schemas.xmlsoap.org/soap/envelope' not in req['body']['raw']
        got = send()
        assert 'soap+xml' in got['ct'] and got['action'] is None, got
        # ---- edit SOAPAction ----
        page.fill('#soapAction', 'urn:Other'); page.wait_for_timeout(100)
        assert 'action="urn:Other"' in {h['k']: h['v'] for h in js("__AEW.T().req.headers") if h['k']}['Content-Type']
        # ---- leaving SOAP removes its headers ----
        js("()=>{const s=document.getElementById('rawLang'); s.value='xml'; s.dispatchEvent(new Event('change',{bubbles:true}));}"); page.wait_for_timeout(200)
        req = js("__AEW.T().req")
        assert 'soap' not in req['body'] and not [h for h in req['headers'] if h.get('d') == 'SOAP'], req['headers']
        # ---- a new SOAP request starts with an envelope ----
        js("()=>{const t=__AEW.T(); t.req.body={mode:'raw',lang:'json',raw:''}; t.req.headers=[{on:true,k:'',v:'',d:''}]; __AEW.renderAll();}")
        js("()=>{const s=document.getElementById('rawLang'); s.value='soap'; s.dispatchEvent(new Event('change',{bubbles:true}));}"); page.wait_for_timeout(200)
        req = js("__AEW.T().req")
        assert req['body']['soap']['version'] == '1.1' and '<soap:Envelope' in req['body']['raw'], req['body']
        assert {h['k']: h['v'] for h in req['headers'] if h['k']} == {'Content-Type': 'text/xml; charset=utf-8', 'SOAPAction': '""'}, req['headers']
        # ---- cURL import keeps SOAP ----
        curl = "curl -X POST '%s/svc' -H 'Content-Type: text/xml; charset=utf-8' -H 'SOAPAction: \"urn:GetX\"' --data-raw '<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Body><x/></soap:Body></soap:Envelope>'" % BASE
        js("c=>{ $('#importCol').trigger('click'); }", curl); page.wait_for_selector('#importText'); page.fill('#importText', curl); page.wait_for_timeout(1200)
        b = js("__AEW.T().req.body")
        assert b.get('soap') == {'version': '1.1', 'action': 'urn:GetX'} and b['lang'] == 'xml', b
        # ---- pasted WSDL text imports ----
        n0 = js("__AEW.state.collections.length")
        js("()=>{ $('#importCol').trigger('click'); }"); page.wait_for_selector('#importText')
        page.fill('#importText', (FIX / 'calc-rpc.wsdl').read_text()); page.wait_for_timeout(1500)
        assert js("__AEW.state.collections.length") == n0 + 1 and js("__AEW.state.collections.at(-1).name") == 'CalcService'
        assert not native, native
        assert not errors, errors
        br.close()
print('soap v104: ok')
