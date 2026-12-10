#!/usr/bin/env python3
"""Engineering Center 1: Protocol Studio proxy (app/engineering/protocols.py) against real local servers.

WebSocket: custom Authorization header + subprotocol reach the server, text/binary echo, server ping is
answered with pong, fragmented messages are reassembled, server close is reported, a 401 handshake is
reported with its status. SSE: custom header, named events + ids, automatic reconnect with Last-Event-ID.
GraphQL: introspection summary. No browser, no build needed."""
import base64, hashlib, json, pathlib, socket, socketserver, struct, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.engineering import protocols as P

GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
seen = {}

def frame(opcode, payload, fin=True):
    head = bytes([(0x80 if fin else 0) | opcode])
    n = len(payload)
    head += bytes([n]) if n < 126 else bytes([126]) + struct.pack('!H', n)
    return head + payload

def read_frame(sock):
    b1, b2 = sock.recv(2)
    n = b2 & 0x7F
    if n == 126: n = struct.unpack('!H', sock.recv(2))[0]
    mask = sock.recv(4); data = b''
    while len(data) < n: data += sock.recv(n - len(data))
    return b1 & 0x0F, bytes(c ^ mask[i % 4] for i, c in enumerate(data)), bool(b2 & 0x80)

class WS(socketserver.BaseRequestHandler):
    def handle(self):
        req = b''
        while b'\r\n\r\n' not in req: req += self.request.recv(4096)
        lines = req.decode().split('\r\n'); hdr = {l.split(':', 1)[0].lower(): l.split(':', 1)[1].strip() for l in lines[1:] if ':' in l}
        seen['ws'] = hdr
        if hdr.get('authorization') != 'Bearer T0K':
            self.request.sendall(b'HTTP/1.1 401 Unauthorized\r\nContent-Length: 12\r\n\r\nbad token!!!'); return
        acc = base64.b64encode(hashlib.sha1((hdr['sec-websocket-key'] + GUID).encode()).digest()).decode()
        self.request.sendall(('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                              'Sec-WebSocket-Accept: %s\r\nSec-WebSocket-Protocol: v1.chat\r\n\r\n' % acc).encode())
        self.request.sendall(frame(0x9, b'hb'))                           # server ping
        self.request.sendall(frame(0x1, b'hel', fin=False) + frame(0x0, b'lo'))  # fragmented "hello"
        while True:
            op, data, masked = read_frame(self.request)
            seen.setdefault('ws_ops', []).append((op, data, masked))
            if op == 0xA: continue
            if op == 0x8: return
            if data == b'bye':
                self.request.sendall(frame(0x8, struct.pack('!H', 4000) + b'done')); time.sleep(.2); return
            self.request.sendall(frame(op, data))                         # echo

class SSE(BaseHTTPRequestHandler):
    hits = 0
    def log_message(self, *a): pass
    def do_GET(self):
        SSE.hits += 1
        seen.setdefault('sse', []).append({k.lower(): v for k, v in self.headers.items()})
        self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
        if SSE.hits == 1:
            self.wfile.write(b'retry: 100\n: keep-alive\nevent: price\nid: 7\ndata: {"p":1}\ndata: line2\n\n'); self.wfile.flush()
        else:
            self.wfile.write(b'id: 8\ndata: resumed\n\n'); self.wfile.flush(); time.sleep(5)

def serve(server):
    threading.Thread(target=server.serve_forever, daemon=True).start(); return server.server_address[1]

class TS(socketserver.ThreadingTCPServer): allow_reuse_address = True; daemon_threads = True
ws_port = serve(TS(('127.0.0.1', 0), WS))
sse_port = serve(ThreadingHTTPServer(('127.0.0.1', 0), SSE))

def events_until(sid, pred, timeout=5):
    after, got, end = 0, [], time.time() + timeout
    while time.time() < end:
        payload, _ = P.handle_get('/api/proto/events', {'id': [sid], 'after': [str(after)], 'wait': ['1']}, 'u1')
        got += payload.get('events', []); after = payload.get('next', after)
        if pred(got, payload.get('session', {})): return got, payload.get('session', {})
    return got, payload.get('session', {})

checks = {}
# ---- WebSocket ----
r, st = P.handle_post('/api/proto/connect', {'kind': 'websocket', 'url': 'ws://127.0.0.1:%d/chat?x=1' % ws_port,
        'headers': [{'key': 'Authorization', 'value': 'Bearer T0K'}, {'key': 'X-Off', 'value': '1', 'disabled': True}],
        'protocols': ['v1.chat']}, 'u1')
sid = r['id']
ev, sess = events_until(sid, lambda e, s: any(x['type'] == 'text' and x['dir'] == 'in' for x in e))
checks['WS: Authorization header reached the server (browser WebSocket cannot do this)'] = seen['ws'].get('authorization') == 'Bearer T0K' and 'x-off' not in seen['ws']
checks['WS: subprotocol negotiated'] = sess.get('protocol') == 'v1.chat' and seen['ws'].get('sec-websocket-protocol') == 'v1.chat'
checks['WS: fragmented server message reassembled'] = any(x['type'] == 'text' and x['data'] == 'hello' for x in ev)
time.sleep(.2)
checks['WS: server ping answered with pong'] = any(op == 0xA and d == b'hb' for op, d, _ in seen.get('ws_ops', []))
checks['WS: client frames are masked'] = all(m for _, _, m in seen.get('ws_ops', []))
P.handle_post('/api/proto/send', {'id': sid, 'data': '{"a":1}'}, 'u1')
P.handle_post('/api/proto/send', {'id': sid, 'data': base64.b64encode(b'\x00\x01').decode(), 'binary': True}, 'u1')
ev, sess = events_until(sid, lambda e, s: sum(1 for x in e if x['dir'] == 'in' and x['type'] in ('text', 'binary')) >= 3)
checks['WS: text echo'] = any(x['dir'] == 'in' and x['data'] == '{"a":1}' for x in ev)
checks['WS: binary echo (base64 in the log)'] = any(x['dir'] == 'in' and x['type'] == 'binary' and x.get('encoding') == 'base64' and base64.b64decode(x['data']) == b'\x00\x01' for x in ev)
checks['WS: another user cannot read this connection'] = P.handle_get('/api/proto/events', {'id': [sid], 'after': ['0'], 'wait': ['0']}, 'intruder')[1] == 404
P.handle_post('/api/proto/send', {'id': sid, 'data': 'bye'}, 'u1')
ev, sess = events_until(sid, lambda e, s: s.get('state') == 'closed')
checks['WS: server close code + reason reported'] = sess.get('state') == 'closed' and any('4000 done' in str(x['data']) for x in ev)
checks['WS: stats counted'] = sess['stats']['out'] >= 3 and sess['stats']['in'] >= 3

r, _ = P.handle_post('/api/proto/connect', {'kind': 'websocket', 'url': 'ws://127.0.0.1:%d/' % ws_port, 'headers': {}}, 'u1')
ev, sess = events_until(r['id'], lambda e, s: s.get('state') == 'error')
checks['WS: rejected handshake shows HTTP status and body'] = sess.get('state') == 'error' and 'HTTP 401' in sess.get('error', '') and 'bad token' in sess.get('error', '')

# ---- SSE ----
r, _ = P.handle_post('/api/proto/connect', {'kind': 'sse', 'url': 'http://127.0.0.1:%d/stream' % sse_port,
        'headers': {'X-API-KEY': 'K1'}}, 'u1')
ev, sess = events_until(r['id'], lambda e, s: any(x.get('data') == 'resumed' for x in e), timeout=8)
first = next((x for x in ev if x['type'] == 'event'), {})
checks['SSE: custom header sent'] = seen['sse'][0].get('x-api-key') == 'K1' and seen['sse'][0].get('accept') == 'text/event-stream'
checks['SSE: named event, id and multi-line data parsed'] = first.get('event') == 'price' and first.get('id') == '7' and first.get('data') == '{"p":1}\nline2'
checks['SSE: reconnects with Last-Event-ID after the stream ends'] = len(seen['sse']) >= 2 and seen['sse'][1].get('last-event-id') == '7' and any(x.get('data') == 'resumed' for x in ev)
P.handle_post('/api/proto/close', {'id': r['id']}, 'u1')
_, sess = events_until(r['id'], lambda e, s: s.get('state') == 'closed')
checks['SSE: close stops the stream'] = sess.get('state') == 'closed'

# ---- GraphQL schema summary ----
sample = {'queryType': {'name': 'Query'}, 'mutationType': None, 'subscriptionType': None, 'types': [
    {'kind': 'OBJECT', 'name': 'Query', 'fields': [{'name': 'order', 'isDeprecated': False, 'description': 'one order',
      'args': [{'name': 'id', 'type': {'kind': 'NON_NULL', 'ofType': {'kind': 'SCALAR', 'name': 'ID'}}}],
      'type': {'kind': 'OBJECT', 'name': 'Order'}}]},
    {'kind': 'OBJECT', 'name': 'Order', 'fields': [{'name': 'items', 'args': [], 'type': {'kind': 'LIST', 'ofType': {'kind': 'NON_NULL', 'ofType': {'kind': 'OBJECT', 'name': 'Item'}}}}]},
    {'kind': 'OBJECT', 'name': '__Schema', 'fields': []}]}
summary = P.summarize_schema(sample)
checks['GraphQL: root fields with typed args'] = summary['query'][0]['name'] == 'order' and summary['query'][0]['args'][0]['type'] == 'ID!'
checks['GraphQL: wrapped types rendered, introspection types hidden'] = summary['types'][1]['fields'][0]['type'] == '[Item!]' and all(not t['name'].startswith('__') for t in summary['types'])

for name, ok in checks.items():
    print(('ok   ' if ok else 'FAIL ') + name)
print(('OK' if all(checks.values()) else 'FAIL') + ': %d/%d protocol proxy checks' % (sum(checks.values()), len(checks)))
sys.exit(0 if all(checks.values()) else 1)
