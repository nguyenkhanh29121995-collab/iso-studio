"""The Knowledge API end to end (a real server on SQLite): notes, links, the graph, the Markdown vault and
its sync, and deletion with tombstones. Written before the Knowledge routes moved out of _legacy.py into
their own layers, so it pins the answers they give."""
import http.cookiejar, json, pathlib, shutil, socket, subprocess, sys, tempfile, time, urllib.error, urllib.request

root = pathlib.Path(__file__).resolve().parents[1]
PY = sys.executable

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True, prefix='knowledge-api-') as tmp:
    p = pathlib.Path(tmp)
    shutil.copytree(root / 'app', p / 'app', ignore=shutil.ignore_patterns('__pycache__', 'knowledge_vault'))
    shutil.copytree(root / 'plugins', p / 'plugins')
    for f in ['app.py', 'postman-clone.html']:
        shutil.copy2(root / f, p / f)
    shutil.copytree(root / 'frontend-dist', p / 'frontend-dist')
    subprocess.run([PY, 'app.py', '--sqlite', '--create-user', 'kn:temporary123'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, check=True, timeout=60)
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    proc = subprocess.Popen([PY, '-u', 'app.py', str(port), '--sqlite'], cwd=p, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    base = 'http://127.0.0.1:%d' % port

    def req(path, data=None, expect=200):
        r = urllib.request.Request(base + path, data=json.dumps(data).encode() if data is not None else None, headers={'Content-Type': 'application/json'})
        try:
            res = opener.open(r, timeout=20); status, body = res.status, res.read()
        except urllib.error.HTTPError as e:
            status, body = e.code, e.read()
        assert status == expect, (path, status, body[:300])
        return json.loads(body.decode() or 'null')

    try:
        for _ in range(150):
            try:
                urllib.request.urlopen(base + '/', timeout=2); break
            except (OSError, urllib.error.URLError):
                time.sleep(.1)
        assert req('/api/login', {'username': 'kn', 'password': 'temporary123'})['ok']

        # notes: validation, create, update, list newest first
        assert req('/api/knowledge/notes', {'title': '  '}, 400) == {'ok': False, 'error': 'A note needs a title.'}
        assert req('/api/knowledge/notes', {'id': 'missing', 'title': 'x'}, 404)['error'] == 'No such note.'
        a = req('/api/knowledge/notes', {'title': 'Alpha', 'type': 'concept', 'body': 'see [[Beta]]', 'tags': ['t1']})['id']
        b = req('/api/knowledge/notes', {'title': 'Beta', 'body': 'plain'})['id']
        time.sleep(1.1)   # timestamps have whole seconds: the edit must be later than both creations
        assert req('/api/knowledge/notes', {'id': b, 'title': 'Beta', 'body': 'edited'}) == {'ok': True, 'id': b}
        notes = req('/api/knowledge/notes')['notes']
        assert [n['id'] for n in notes][:2] == [b, a], notes
        alpha = next(n for n in notes if n['id'] == a)
        assert alpha['tags'] == ['t1'] and alpha['type'] == 'concept' and alpha['file_path'].startswith('Concepts/'), alpha

        # links: both ends required, list in creation order
        assert req('/api/knowledge/links', {'fromKind': 'note'}, 400)['error'] == 'A link needs both ends.'
        l1 = req('/api/knowledge/links', {'fromKind': 'note', 'fromId': a, 'toKind': 'note', 'toId': b, 'relation': 'uses'})['id']
        links = req('/api/knowledge/links')['links']
        assert [l['id'] for l in links] == [l1] and links[0]['relation'] == 'uses'

        # graph: notes, the explicit link and the [[wiki link]]; scoped to one note
        g = req('/api/knowledge/graph')
        ids = {n['id'] for n in g['nodes']}
        assert {'note:' + a, 'note:' + b} <= ids
        rels = sorted((e['relation'], e['relType']) for e in g['edges'])
        assert rels == [('uses', 'EXPLICIT_REFERENCE'), ('wiki_link', 'WIKI_LINK')], rels
        scoped = req('/api/knowledge/graph?noteId=' + b)
        assert scoped['rootId'] == 'note:' + b and {n['id'] for n in scoped['nodes']} == {'note:' + a, 'note:' + b}
        assert req('/api/knowledge/graph?noteId=nope') == {'ok': True, 'nodes': [], 'edges': [], 'rootId': 'note:nope'}

        # vault: one Markdown file per note; sync imports an outside file and leaves unchanged notes alone
        vault = req('/api/knowledge/vault')
        assert sorted(f['path'].split('/')[0] for f in vault['files']) == ['Concepts', 'Documents'], vault['files']
        assert req('/api/knowledge/vault', {}, 400)['error'] == 'Use sync=true to import Markdown.'
        outside = pathlib.Path(vault['root']) / 'Ideas'
        outside.mkdir(exist_ok=True)
        (outside / 'Gamma.md').write_text('---\ntitle: Gamma\ntype: idea\ntags: [x]\n---\nfrom outside', encoding='utf-8')
        sync = req('/api/knowledge/vault', {'sync': True})
        assert (sync['created'], sync['updated'], sync['unchanged'], sync['skipped_deleted']) == (1, 0, 2, 0), sync
        again = req('/api/knowledge/vault', {'sync': True})
        assert (again['created'], again['unchanged']) == (0, 3), again
        gamma = next(n for n in req('/api/knowledge/notes')['notes'] if n['title'] == 'Gamma')
        assert gamma['type'] == 'idea' and gamma['tags'] == ['x'] and gamma['body'] == 'from outside', gamma

        # delete: the note, its links and its file go; a tombstone keeps sync from bringing it back
        assert req('/api/knowledge/notes', {'delete': 'nope'}, 404)['error'] == 'No such note.'
        assert req('/api/knowledge/notes', {'delete': a}) == {'ok': True, 'deletedId': a}
        assert a not in {n['id'] for n in req('/api/knowledge/notes')['notes']}
        assert req('/api/knowledge/links')['links'] == []
        assert not any(f['path'].endswith('--%s.md' % a[:12]) for f in req('/api/knowledge/vault')['files'])
        (pathlib.Path(vault['root']) / 'Concepts' / ('Alpha--%s.md' % a[:12])).write_text('---\nid: %s\ntitle: Alpha\n---\nback?' % a, encoding='utf-8')
        sync = req('/api/knowledge/vault', {'sync': True})
        assert sync['skipped_deleted'] == 1 and a not in {n['id'] for n in req('/api/knowledge/notes')['notes']}, sync

        # link delete
        l2 = req('/api/knowledge/links', {'fromKind': 'note', 'fromId': b, 'toKind': 'request', 'toId': 'r1'})['id']
        assert req('/api/knowledge/links')['links'][0]['relation'] == 'related_to'
        assert req('/api/knowledge/links', {'delete': l2}) == {'ok': True}
        assert req('/api/knowledge/links')['links'] == []
        print('check_knowledge_api: OK')
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=10)
        except subprocess.TimeoutExpired:
            proc.kill()
