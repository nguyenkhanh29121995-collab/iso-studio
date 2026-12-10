#!/usr/bin/env python3
"""V43 offline licensing: the owner signs license files with tools/license_admin.py; a workspace whose
trial ended (read-only, every save rejected with 402) imports the file in Settings › License and is
writable again — pending edits are saved without a reload. Tampered / other-device / expired files are
rejected, and deleting license.json no longer restarts the trial."""
import json, os, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.request, urllib.error
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.services import ed25519_pure  # noqa: E402
LOGIN = """() => fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'smoke',password:'temporary123'})})"""

# pure-Python Ed25519 interoperates with `cryptography` (used when that package is missing)
try:
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    sk = os.urandom(32); msg = b'payload'
    assert ed25519_pure.sign(sk, msg) == Ed25519PrivateKey.from_private_bytes(sk).sign(msg)
except ImportError:
    pass

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='aew-lic-') as tmp:
    p = pathlib.Path(tmp); app = p / 'app'; keys = p / 'keys'; markers = p / 'markers'; markers.mkdir()
    for d in ['app', 'plugins', 'tools', 'frontend-dist']:
        shutil.copytree(ROOT / d, app / d, ignore=shutil.ignore_patterns('__pycache__', 'license_public_key.txt'))
    for f in ['app.py', 'postman-clone.html']: shutil.copy2(ROOT / f, app / f)
    env = dict(os.environ, API_WORKSPACE_TRIAL_MARKER_DIR=str(markers))
    run = lambda *a: subprocess.run([sys.executable, *a], cwd=app, env=env, capture_output=True, text=True, timeout=60)
    r = run('tools/license_admin.py', 'keygen', '--out', str(keys), '--install'); assert r.returncode == 0, r.stderr
    assert (app / 'app' / 'services' / 'license_public_key.txt').exists() and (keys / 'license-private.key').exists()
    subprocess.run([sys.executable, 'app.py', '--sqlite', '--create-user', 'smoke:temporary123'], cwd=app, env=env, capture_output=True, check=True, timeout=60)
    # the trial started 30 days ago (all markers agree) → read-only
    start = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
    (app / 'config').mkdir(exist_ok=True)
    (app / 'config' / 'license.json').write_text(json.dumps({'trialStartedAt': start, 'trialExpiresAt': start}))
    (app / '.trial').write_text(start); (markers / '.com.apiengineering.workspace.trial').write_text(start)
    device = run('tools/license_admin.py', 'device-id').stdout.strip()
    assert len(device) == 64, device
    def issue(*extra):
        out = p / ('lic-%d.aewlic' % time.time_ns())
        r = run('tools/license_admin.py', 'issue', '--key', str(keys / 'license-private.key'), '--customer', 'Owner', '--out', str(out), *extra)
        assert r.returncode == 0, r.stderr
        return out.read_text()
    good = issue('--days', '365', '--device', device)
    assert run('tools/license_admin.py', 'verify', '--file', str(next(p.glob('lic-*.aewlic')))).returncode == 0
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    base = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen([sys.executable, '-u', 'app.py', str(port), '--sqlite'], cwd=app, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    errors = []
    try:
        for _ in range(150):
            try: urllib.request.urlopen(base + '/api/ping', timeout=1); break
            except Exception: time.sleep(.1)
        with sync_playwright() as pw:
            br = pw.chromium.launch(); page = br.new_page(viewport={'width': 1440, 'height': 900})
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + '/'); page.evaluate(LOGIN); page.goto(base + '/')
            page.wait_for_function("!!(window.__AEW && window.AEWAppFixes)", timeout=20000)
            api = lambda path, body: page.evaluate("([p,b])=>fetch(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}).then(async r=>[r.status, await r.json()])", [path, body])
            st = page.evaluate("fetch('/api/license/status').then(r=>r.json())")['license']
            assert st['mode'] == 'trial-expired' and st['readOnly'], st
            # the banner explains it (instead of only "could not save" toasts)
            page.wait_for_selector('#aewLicenseBar', timeout=5000)
            assert 'trial has ended' in page.text_content('#aewLicenseBar')
            # an edit made while read-only is rejected
            page.fill('#url', '{{baseUrl}}/edited-while-readonly'); page.wait_for_timeout(1500)
            code, _ = api('/api/workspace', {'collections': []})
            assert code == 402
            # rejected files
            tampered = good.replace(good.strip().splitlines()[-1][:20], good.strip().splitlines()[-1][:19] + ('A' if good.strip().splitlines()[-1][19] != 'A' else 'B'), 1)
            code, body = api('/api/license/import', {'license': tampered}); assert code == 400 and 'invalid' in body['error'].lower(), body
            code, body = api('/api/license/import', {'license': issue('--days', '30', '--device', 'f' * 64)}); assert code == 400 and 'another device' in body['error'], body
            code, body = api('/api/license/import', {'license': issue('--expires', '2020-01-01', '--grace-days', '0')}); assert code == 400 and 'expired' in body['error'], body
            # import through Settings › License (file chooser)
            lic_file = p / 'owner.aewlic'; lic_file.write_text(good)
            page.click('#openWorkspaceSettings') if page.locator('#openWorkspaceSettings').count() else page.click('#aewLicenseBar [data-lic-open]')
            # (the built app has its own settings tabs: data-ws-settings-tab; the older one data-aew-ws-tab)
            page.wait_for_selector('[data-aew-ws-tab="license"], [data-ws-settings-tab="license"]'); page.click('[data-aew-ws-tab="license"], [data-ws-settings-tab="license"]')
            page.wait_for_function("(document.getElementById('aewWsDeviceId')||{}).textContent===%s" % json.dumps(device), timeout=5000)
            page.locator('#aewWsLicenseFile').set_input_files(str(lic_file))
            page.wait_for_function("document.getElementById('aewWsLicenseStatus').textContent.includes('License imported')", timeout=8000)
            assert 'LICENSED' in page.text_content('#aewWsLicenseCard') and 'Owner' in page.text_content('#aewWsLicenseCard')
            page.wait_for_function("!document.getElementById('aewLicenseBar')", timeout=5000)
            # the edit made while read-only is saved now, without a reload
            page.wait_for_timeout(1500)
            saved = page.evaluate("fetch('/api/workspace').then(r=>r.json()).then(d=>JSON.stringify(d))")
            assert 'edited-while-readonly' in saved, 'pending edit was not saved after the license import'
            code, _ = api('/api/workspace/patch', {'ui': {}}); assert code != 402
            # deleting license.json does not hand out a new trial (when the license is removed)
            api('/api/license/deactivate', {})
            (app / 'config' / 'license.json').unlink()
            st = page.evaluate("fetch('/api/license/status').then(r=>r.json())")['license']
            assert st['mode'] == 'trial-expired', st
            # owner machine: a machine-wide license (no device binding) covers every data folder
            owner = issue('--perpetual')
            (p / 'owner-any.aewlic').write_text(owner)
            r = run('tools/license_admin.py', 'install', '--file', str(p / 'owner-any.aewlic')); assert r.returncode == 0, r.stderr
            assert (markers / '.com.apiengineering.workspace.license').exists()
            st = page.evaluate("fetch('/api/license/status').then(r=>r.json())")['license']
            assert st['mode'] == 'licensed' and not st['readOnly'] and st['expiresAt'] is None, st
            assert not errors, errors
            print('license offline: ok')
            br.close()
    finally:
        proc.terminate()
