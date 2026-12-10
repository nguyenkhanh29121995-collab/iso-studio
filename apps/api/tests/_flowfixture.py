"""Create a demo flow (3 request steps, the middle one failing with 500) for harness UI tests."""
import json

def make_flow(page, base, slow_url_ok, slow_url_fail):
    """Adds two requests to the first collection through the API and a flow Start -> A -> B -> C."""
    ids = page.evaluate("""async ([okUrl, failUrl]) => {
      const st = window.__AEW.state; const col = st.collections[0];
      const mk = (name, url) => ({id: 'req_' + Math.random().toString(36).slice(2, 9), name, req: {name, method: 'GET', url,
        params: [], headers: [{on: true, k: 'X-Debug', v: '{{token}}', d: ''}], body: {mode: 'none', raw: ''}, auth: {type: 'none'}}});
      const a = mk('Get order', okUrl), b = mk('Pay order', failUrl), c = mk('Notify', okUrl);
      col.items.push(a, b, c);
      if (!st.envs.Sandbox) st.envs.Sandbox = [];
      st.envs.Sandbox.push({on: true, k: 'token', v: 'abc', d: ''});
      window.__AEW.saveNow && await window.__AEW.saveNow();
      return [a.id, b.id, c.id]; }""", [slow_url_ok, slow_url_fail])
    page.wait_for_timeout(800)
    graph = {"nodes": [{"id": "n1", "type": "request", "requestId": ids[0], "x": 330, "y": 40, "enabled": True, "saveAs": []},
                       {"id": "n2", "type": "request", "requestId": ids[1], "x": 620, "y": 40, "enabled": True, "saveAs": []},
                       {"id": "n3", "type": "request", "requestId": ids[2], "x": 910, "y": 40, "enabled": True, "saveAs": []}],
             "edges": [{"from": "start", "to": "n1", "branch": None}, {"from": "n1", "to": "n2", "branch": None}, {"from": "n2", "to": "n3", "branch": None}],
             "startPos": {"x": 60, "y": 80}}
    fid = page.evaluate("""async g => (await (await fetch('/api/flows', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({name: 'Debug demo', graph: g, requestIds: g.nodes.map(n => n.requestId)})})).json()).id""", graph)
    page.evaluate("async () => await window.__AEW.flows.reload()")
    page.evaluate("id => window.__AEW.flows.open(id)", fid)
    page.wait_for_timeout(1200)
    return fid, ids
