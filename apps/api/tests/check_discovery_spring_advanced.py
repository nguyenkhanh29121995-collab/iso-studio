#!/usr/bin/env python3
"""V70 API Discovery reads more real-world Spring code:
 (a) a Spring Boot FAT jar — the service's own controllers in BOOT-INF/classes and its model library as a
     nested BOOT-INF/lib jar (framework jars inside are skipped);
 (b) generic models — ResponseEntity<BaseResponse<PageResult<OrderDto>>> fills T / E with the real types,
     from source and from class files;
 (c) controllers inheriting mappings from a base class (BaseCrudController<T>) under their own path."""
import base64, io, pathlib, shutil, subprocess, sys, tempfile, zipfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT)); sys.path.insert(0, str(ROOT / 'tests'))
from app.engineering.discovery import scan_sources  # noqa: E402
import check_discovery_jar as fx  # noqa: E402

ANN = dict((k, v) for k, v in fx.LIB.items() if k.startswith(('org/', 'com/fasterxml', 'javax/')))
ANN['org/springframework/web/bind/annotation/RestController.java'] = 'package org.springframework.web.bind.annotation; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface RestController { }'
MODEL = {
 'com/acme/model/BaseResponse.java': 'package com.acme.model; public class BaseResponse<T> { private String returnCode; private String returnMessage; private T result; }',
 'com/acme/model/ItemDto.java': 'package com.acme.model; public class ItemDto { private Long id; private String name; }',
}
SVC = {
 'com/acme/svc/FatController.java': '''package com.acme.svc; import org.springframework.web.bind.annotation.*; import com.acme.model.*;
   @RestController @RequestMapping("/fat") public class FatController {
     @GetMapping("/{id}") public BaseResponse<ItemDto> get(@PathVariable("id") Long id) { return null; } }''',
}
def compile_to(tmp, sources, classpath_dirs=()):
    src, out = tmp / ('src%d' % len(list(tmp.iterdir()))), tmp / ('out%d' % len(list(tmp.iterdir())))
    for rel, code in sources.items():
        f = src / rel; f.parent.mkdir(parents=True, exist_ok=True); f.write_text(code)
    out.mkdir()
    (tmp / 'Compile.java').write_text(fx.COMPILER.replace('List.of("-parameters", "-d", a[0])', 'List.of("-parameters", "-d", a[0], "-cp", a[2])'))
    r = subprocess.run(['java', str(tmp / 'Compile.java'), str(out), str(src), ':'.join(str(d) for d in classpath_dirs) or '.'], capture_output=True, text=True, timeout=180)
    assert r.returncode == 0, r.stdout + r.stderr
    return out
def zip_dir(d, prefix='', extra=None):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        for f in d.rglob('*.class'):
            if not f.relative_to(d).as_posix().startswith(('org/', 'javax/', 'com/fasterxml/')):
                z.write(f, prefix + f.relative_to(d).as_posix())
        for name, data in (extra or {}).items(): z.writestr(name, data)
    return buf.getvalue()

if not shutil.which('java'):
    print('spring advanced: skipped (no java)'); sys.exit(0)
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as t:
    tmp = pathlib.Path(t)
    ann = compile_to(tmp, ANN)
    model = compile_to(tmp, MODEL, [ann])
    svc = compile_to(tmp, SVC, [ann, model])
    model_jar = zip_dir(model)
    spring_jar = zip_dir(ann, extra={'org/dummy/Readme.txt': 'framework'})       # stands in for spring-web
    fat = zip_dir(svc, 'BOOT-INF/classes/', {'BOOT-INF/lib/acme-model-1.0.jar': model_jar, 'BOOT-INF/lib/spring-web-6.1.0.jar': spring_jar,
                                             'META-INF/MANIFEST.MF': 'Main-Class: org.springframework.boot.loader.JarLauncher\n'})
    # ---- (a) only the fat jar is selected
    res = scan_sources([{'path': 'build/libs/svc-1.0.jar', 'content': '', 'binary': base64.b64encode(fat).decode()}], 'Svc')
    eps = {(e['method'], e['path']): e for e in res['endpoints']}
    assert ('GET', '/fat/{id}') in eps, sorted(eps)
    lib = res['libraries'][0]
    assert lib.get('nestedJars') == 1 and lib.get('controllers') == 1, lib                     # spring-web-*.jar skipped
    props = eps[('GET', '/fat/{id}')]['responseSchema']['properties']
    assert set(props) == {'returnCode', 'returnMessage', 'result'}, props
    assert set(props['result'].get('properties') or {}) == {'id', 'name'}, props['result']     # (b) T = ItemDto, from class files
    # ---- (b) generics from source, nested, and (c) inherited mappings
    files = [
        {'path': 'src/BaseResponse.java', 'content': 'public class BaseResponse<T> { private String code; private T data; }'},
        {'path': 'src/PageResult.java', 'content': 'public class PageResult<E> { private List<E> items; private int total; }'},
        {'path': 'src/OrderDto.java', 'content': 'public class OrderDto { private Long id; private String status; }'},
        {'path': 'src/Pair.java', 'content': 'public class Pair<A, B> { private A left; private B right; }'},
        {'path': 'src/BaseCrudController.java', 'content': '''public abstract class BaseCrudController<T> {
            @GetMapping("/{id}") public ResponseEntity<BaseResponse<T>> get(@PathVariable Long id) { return null; }
            @PostMapping public T create(@RequestBody T body) { return body; } }'''},
        {'path': 'src/OrderController.java', 'content': '''@RestController @RequestMapping("/api/orders")
            public class OrderController extends BaseCrudController<OrderDto> {
            @GetMapping("/search") public ResponseEntity<BaseResponse<PageResult<OrderDto>>> search() { return null; }
            @GetMapping("/pair") public Pair<OrderDto, String> pair() { return null; } }'''},
    ]
    res = scan_sources(files, 'Orders')
    eps = {(e['method'], e['path']): e for e in res['endpoints']}
    assert {('GET', '/api/orders/search'), ('GET', '/api/orders/pair'), ('GET', '/api/orders/{id}'), ('POST', '/api/orders')} <= set(eps), sorted(eps)
    assert eps[('GET', '/api/orders/{id}')].get('inheritedFrom') == 'BaseCrudController'
    assert not [k for k in eps if k[1].startswith('/{id}') or k[1] == '/'], sorted(eps)        # not without the prefix
    search = eps[('GET', '/api/orders/search')]['responseSchema']
    data = search['properties']['data']
    assert data['properties']['total']['type'] == 'integer', data
    assert set(data['properties']['items']['items']['properties']) == {'id', 'status'}, data   # E = OrderDto inside List<E>
    pair = eps[('GET', '/api/orders/pair')]['responseSchema']['properties']
    assert set(pair['left']['properties']) == {'id', 'status'} and pair['right']['type'] == 'string', pair
    print('spring advanced: ok')
