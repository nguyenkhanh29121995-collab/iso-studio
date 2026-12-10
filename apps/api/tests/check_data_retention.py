#!/usr/bin/env python3
"""V103 Settings › Data Safety › Data retention.
Service (real SQLite): the admin's choice is stored and used (environment variable still wins), 0 = keep
forever, Collection Runner results (runs + run_items) are cleaned for the first time — only the old ones —
and stats give rows + oldest per category; bad values are refused.
UI (dev harness): the Data Safety tab lists the categories with counts; a regular user sees them read-only;
an admin gets a period picker, Save stores it, Clean up now asks in a themed dialog first."""
import datetime as dt, json, os, pathlib, sqlite3, sys, tempfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
from app.services.retention import RetentionService

class SQLiteStore:
    kind = "sqlite"
    def __init__(self, path):
        self.db = sqlite3.connect(path, check_same_thread=False); self.db.row_factory = sqlite3.Row
    def all(self, sql, params=()):
        return [dict(r) for r in self.db.execute(sql, params).fetchall()]
    def run(self, sql, params=(), **_):
        self.db.execute(sql, params); self.db.commit()

for k in list(os.environ):
    if k.startswith('API_WORKSPACE_RETENTION_') and k.endswith('_DAYS'):
        del os.environ[k]
tz = dt.timezone(dt.timedelta(hours=7))
old = (dt.datetime.now(tz) - dt.timedelta(days=200)).isoformat(timespec='seconds')
new = (dt.datetime.now(tz) - dt.timedelta(days=2)).isoformat(timespec='seconds')
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    st = SQLiteStore(os.path.join(tmp, 'r.db'))
    for ddl in ("CREATE TABLE workspace_settings(name TEXT PRIMARY KEY, value TEXT, updated_at TEXT, user_id TEXT)",
                "CREATE TABLE runs(id TEXT PRIMARY KEY, started_at TEXT)", "CREATE TABLE run_items(id TEXT PRIMARY KEY, run_id TEXT)",
                "CREATE TABLE history(id TEXT PRIMARY KEY, created_at TEXT)"):
        st.run(ddl)
    for rid, when in (('rOld', old), ('rNew', new)):
        st.run("INSERT INTO runs VALUES(?,?)", (rid, when))
        for i in range(3): st.run("INSERT INTO run_items VALUES(?,?)", (rid + str(i), rid))
    st.run("INSERT INTO history VALUES('h1', ?)", (old,))
    svc = RetentionService(st)
    assert svc._days('runs') == 0 and svc._days('history') == 30
    r = svc.run_once()
    assert r['deleted']['runs'] == 0 and len(st.all("SELECT * FROM runs")) == 2, r          # default: runs kept forever
    assert r['deleted']['history'] == 1
    svc.save_policy({'runs': 90, 'history': 0, 'bogus': 5})
    assert svc.stored_policy() == {'runs': 90, 'history': 0}, svc.stored_policy()
    st.run("INSERT INTO history VALUES('h2', ?)", (old,))
    r = svc.run_once()
    assert r['deleted']['runs'] == 1 and [x['id'] for x in st.all("SELECT id FROM runs")] == ['rNew'], r
    assert {x['run_id'] for x in st.all("SELECT run_id FROM run_items")} == {'rNew'}                 # items of old runs gone
    assert r['deleted']['history'] == 0 and len(st.all("SELECT * FROM history")) == 1                 # 0 = keep forever
    try:
        svc.save_policy({'runs': -1}); raise AssertionError('negative accepted')
    except ValueError:
        pass
    os.environ['API_WORKSPACE_RETENTION_RUNS_DAYS'] = '7'
    stats = {c['key']: c for c in svc.stats()}
    assert stats['runs']['days'] == 7 and stats['runs']['env'] and stats['runs']['rows'] == 1, stats['runs']
    assert stats['history']['rows'] == 1 and stats['history']['oldest'] == old, stats['history']
    del os.environ['API_WORKSPACE_RETENTION_RUNS_DAYS']

try:
    from playwright.sync_api import sync_playwright
    from _harness import harness_app, open_harness
except ImportError as e:
    print('SKIP data retention (browser part):', e); raise SystemExit(0)

def ui(admin):
    user, pw_ = ('boss', 'temporary123') if admin else ('smoke', 'temporary123')
    with harness_app(user=user, password=pw_ + (':admin' if admin else '')) as base:
        with sync_playwright() as pw:
            br = pw.chromium.launch(args=['--no-sandbox']); page = br.new_page(viewport={'width': 1440, 'height': 900})
            native = []; page.on('dialog', lambda d: (native.append(d.message), d.dismiss()))
            errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
            open_harness(page, base, user=user, password=pw_)
            js = lambda c, a=None: page.evaluate(c, a)
            opened = js("()=>{ const b=document.getElementById('openWorkspaceSettings'); if(b){ b.click(); return true; } $('<button id=\"openWorkspaceSettings\" hidden>').appendTo('body').trigger('click'); return 'synthetic'; }")
            page.wait_for_timeout(600)
            if not js("!!document.querySelector('[data-ws-settings-tab=\"data\"]')"):
                raise AssertionError('Settings did not open (%s)' % opened)
            page.click('[data-ws-settings-tab="data"]')
            page.wait_for_selector('.retention-grid', timeout=8000)
            labels = js("[...document.querySelectorAll('.retention-grid tbody tr td:first-child')].map(t=>t.textContent)")
            assert 'Collection runs (results)' in labels and 'Request history' in labels, labels
            pickers = js("document.querySelectorAll('[data-retention]').length")
            if not admin:
                assert pickers == 0 and js("document.getElementById('retentionSave').hidden"), pickers
                assert 'Only an admin' in js("document.getElementById('retentionStatus').textContent")
            else:
                assert pickers >= 7, pickers
                js("()=>{ const s=document.querySelector('[data-retention=\"runs\"]'); s.value='90'; s.dispatchEvent(new Event('change',{bubbles:true})); }")
                page.click('#retentionSave'); page.wait_for_timeout(600)
                d = js("fetch('/api/maintenance/retention').then(r=>r.json())")
                runs = [c for c in d['categories'] if c['key'] == 'runs'][0]
                assert runs['days'] == 90 and d['canEdit'], runs
                page.click('#retentionRunNow'); page.wait_for_selector('.aew-dlg', timeout=3000)
                page.click('.aew-dlg .cancel'); page.wait_for_timeout(200)
                page.click('#retentionRunNow'); page.wait_for_selector('.aew-dlg'); page.click('.aew-dlg .ok'); page.wait_for_timeout(800)
                assert 'Remove' in js("document.getElementById('retentionStatus').textContent") or 'Nothing' in js("document.getElementById('retentionStatus').textContent")
            # a regular user cannot change it through the API either
            if not admin:
                r = js("fetch('/api/maintenance/retention/policy',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({policyDays:{runs:1}})}).then(r=>r.status)")
                assert r == 403, r
            assert not native, native
            assert not errors, errors
            br.close()
ui(admin=False)
ui(admin=True)
print('data retention: ok')
