#!/usr/bin/env python3
"""V80 collection-level credentials (a collection's Authorization: Bearer token, Basic password, API-key
value, OAuth 2.0 client secret / refresh token / code) go to the OS credential vault like a request's — what
is saved holds only a marker — and come back when the workspace is loaded. Request secrets are unchanged."""
import json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ROOT))
from app import _legacy  # noqa: E402

class FakeVault:
    def __init__(self): self.data = {}
    def set_many(self, ns, values): self.data.update({(ns, k): v for k, v in values.items()})
    def get_many(self, ns, keys): return {k: self.data.get((ns, k)) for k in keys}
    def delete_many(self, ns, keys): [self.data.pop((ns, k), None) for k in keys]
vault = FakeVault()
_legacy._request_secret_vault = lambda: vault
MARKER = _legacy.REQUEST_SECRET_MARKER
SECRETS = {'token': 'tok-SECRET-123', 'pass': 'p@ss-SECRET', 'val': 'key-SECRET', 'clientSecret': 'cs-SECRET', 'refreshToken': 'rt-SECRET', 'code': 'code-SECRET'}
ws = {'collections': [{'id': 'c1', 'name': 'insurance', 'auth': dict({'type': 'oauth2', 'tokenUrl': 'https://idp/token', 'clientId': 'cid'}, **SECRETS),
                       'items': [{'id': 'r1', 'name': 'x', 'req': {'method': 'GET', 'url': 'u', 'auth': {'type': 'bearer', 'token': 'req-SECRET'}}}]},
                      {'id': 'c2', 'name': 'no auth', 'items': []}],
      'ui': {'tabs': []}}
saved = _legacy._secure_workspace_payload(ws, 'u1')
text = json.dumps(saved)
assert not [v for v in list(SECRETS.values()) + ['req-SECRET'] if v in text], text          # nothing in what is saved
auth = saved['collections'][0]['auth']
assert all(auth[k] == MARKER for k in SECRETS) and auth['clientId'] == 'cid' and auth['tokenUrl'] == 'https://idp/token', auth
assert 'auth' not in saved['collections'][1]                                                  # untouched
assert ws['collections'][0]['auth']['token'] == 'tok-SECRET-123'                               # the input is not modified
loaded = _legacy._hydrate_workspace_payload(saved, 'u1')
back = loaded['collections'][0]['auth']
assert all(back[k] == v for k, v in SECRETS.items()), back
assert loaded['collections'][0]['items'][0]['req']['auth']['token'] == 'req-SECRET'
# a cleared value is removed from the vault; another user cannot read this one
saved['collections'][0]['auth'] = dict(back, token='')
again = _legacy._secure_workspace_payload(saved, 'u1')
assert again['collections'][0]['auth']['token'] == '' and not any('tok-SECRET-123' == v for v in vault.data.values())
other = _legacy._hydrate_workspace_payload(_legacy._secure_workspace_payload(ws, 'u1'), 'u2')['collections'][0]['auth']
assert other.get('token') != 'tok-SECRET-123', other
print('collection auth vault: ok (%d collection secrets + request secret)' % len(SECRETS))
# a value that is only a {{variable}} reference is not a secret: kept as written (works without a vault)
ref = _legacy._secure_workspace_payload({'collections': [{'id': 'c3', 'auth': {'type': 'bearer', 'token': '{{tok}}'}, 'items': []}]}, 'u1')
assert ref['collections'][0]['auth']['token'] == '{{tok}}', ref
print('variable reference kept: ok')
