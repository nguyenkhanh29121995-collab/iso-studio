#!/usr/bin/env python3
"""V108: an admin who views another user's workspace and goes back must get THEIR OWN workspace back.

The old page's last writes (write-behind /api/workspace/patch + its pagehide beacon, /api/variables, …) reached
the server after "Back to my own workspace" and were applied to the admin — open tabs, environments and
variables of the viewed user replaced the admin's. Every write now names its workspace; the server refuses a
mismatch (409), and DELETEs are read-only while viewing."""
import http.cookiejar, json, pathlib, sys, urllib.request, urllib.error
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
from _harness import harness_app  # noqa: E402

def client(base):
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def call(method, path, body=None, headers=None):
        req = urllib.request.Request(base + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                     headers=dict({'Content-Type': 'application/json'}, **(headers or {})))
        try:
            with op.open(req, timeout=15) as r: return r.status, json.loads(r.read() or b'{}')
        except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
    return call

with harness_app(user='boss', password='temporary123:admin') as base:
    a = client(base)
    assert a('POST', '/api/login', {'username': 'boss', 'password': 'temporary123'})[0] == 200
    me = a('GET', '/api/me')[1]; admin_id = me['user']['id']; assert me['user']['role'] == 'admin', me
    st, r = a('POST', '/api/admin/users', {'username': 'alice', 'password': 'alicepass123', 'role': 'user'})
    assert st == 200, (st, r)
    alice_id = [u for u in a('GET', '/api/admin/users')[1]['users'] if u['username'] == 'alice'][0]['id']
    own = {'X-AEW-Workspace-Owner': admin_id}

    def ws(): return a('GET', '/api/workspace')[1]['data']
    admin_ws = {'collections': [], 'envs': {'AdminEnv': [{'k': 'who', 'v': 'admin', 'on': True}]}, 'env': 'AdminEnv',
                'tabs': [], 'ui': {'side': 'collections'}}
    st, r = a('POST', '/api/workspace', admin_ws, own); assert st == 200, (st, r)
    st, r = a('POST', '/api/variables', {'scope': 'global', 'variables': [{'name': 'g', 'value': 'admin'}]}, own); assert st == 200, (st, r)

    # view alice …
    assert a('POST', '/api/admin/view-as', {'userId': alice_id})[0] == 200
    assert a('GET', '/api/me')[1]['viewingAs']['id'] == alice_id
    # … read-only: POST and DELETE both refused
    assert a('POST', '/api/variables', {'scope': 'global', 'variables': []}, {'X-AEW-Workspace-Owner': alice_id})[0] == 403
    assert a('DELETE', '/api/history')[0] == 403, 'DELETE while viewing must be refused'
    # … and back
    assert a('POST', '/api/admin/view-as', {'userId': None})[0] == 200

    # the old (alice) page's late writes arrive now, under the admin's session
    alice_ui = {'ui': {'side': 'history', 'tabs': [{'id': 'alice-tab', 'kind': None}]}}
    late = [
        ('POST', '/api/workspace/patch?owner=' + alice_id, alice_ui, None),                          # pagehide beacon
        ('POST', '/api/workspace/patch', {'environment': {'name': 'AdminEnv', 'vars': [{'k': 'who', 'v': 'alice', 'on': True}], 'active': True}},
         {'X-AEW-Workspace-Owner': alice_id}),
        ('POST', '/api/variables', {'scope': 'global', 'variables': [{'name': 'g', 'value': 'alice'}]}, {'X-AEW-Workspace-Owner': alice_id}),
        ('POST', '/api/workspace', {'collections': [], 'envs': {}, 'tabs': []}, {'X-AEW-Workspace-Owner': alice_id}),
        ('DELETE', '/api/history', None, {'X-AEW-Workspace-Owner': alice_id}),
    ]
    for method, path, body, hdr in late:
        st, r = a(method, path, body, hdr)
        assert st == 409 and r.get('stale'), (path, st, r)

    d = ws()
    assert 'AdminEnv' in d['envs'] and d['envs']['AdminEnv'][0]['v'] == 'admin', d['envs']
    assert (d.get('ui') or {}).get('side') != 'history', d.get('ui')
    g = a('GET', '/api/variables?scope=global')[1]
    vals = {v['name']: v['value'] for v in (g.get('global') or [])}
    assert vals.get('g') == 'admin', g
    # the admin's own page still writes normally
    st, r = a('POST', '/api/workspace/patch?owner=' + admin_id, {'ui': {'side': 'environments'}}); assert st == 200, (st, r)
    st, r = a('POST', '/api/workspace/patch', {'ui': {'side': 'collections'}}); assert st == 200, 'a write without an owner is not checked'
print('check_view_as_isolation: OK')
