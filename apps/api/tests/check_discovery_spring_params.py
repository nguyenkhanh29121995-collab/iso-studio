#!/usr/bin/env python3
"""V71 API Discovery: optional @RequestParam / @RequestHeader come in switched off (defaults filled in),
MultipartFile / @RequestPart become a multipart form body, `import static` picks the right class for a bare
constant, and Kotlin controllers / data classes are read like Java."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ROOT))
from app.engineering.discovery import scan_sources  # noqa: E402

files = [
 {'path': 'a/Paths.java', 'content': 'package a; public class Paths { public static final String BASE = "/api/a"; }'},
 {'path': 'b/Paths.java', 'content': 'package b; public class Paths { public static final String BASE = "/api/b"; }'},
 {'path': 'c/UploadDto.java', 'content': 'public class UploadDto { private String title; private Integer year; }'},
 {'path': 'c/FileController.java', 'content': '''package c; import static b.Paths.BASE;
   @RestController @RequestMapping(BASE) public class FileController {
     @GetMapping("/search") public Object search(@RequestParam("q") String q, @RequestParam(value = "page", defaultValue = "1") int page,
        @RequestParam(name = "sort", required = false) String sort, @RequestHeader("X-Tenant") String tenant,
        @RequestHeader(value = "X-Trace", required = false) String trace) { return null; }
     @PostMapping(value = "/upload", consumes = "multipart/form-data")
     public Object upload(@RequestPart("file") MultipartFile file, @RequestPart("meta") UploadDto meta,
        @RequestParam(value = "attachments", required = false) List<MultipartFile> attachments) { return null; } }'''},
 {'path': 'k/OrderController.kt', 'content': '''package k
   @RestController
   @RequestMapping(KPaths.ORDERS)
   class OrderController(private val service: OrderService) {
       @GetMapping("/{id}")
       fun get(@PathVariable id: Long): ResponseEntity<KResponse<OrderDto>> = ResponseEntity.ok(service.get(id))
       @PostMapping
       fun create(@RequestBody body: OrderDto): OrderDto { return service.save(body) }
       @GetMapping("/search")
       fun search(@RequestParam(required = false) q: String?, @RequestHeader("X-Trace") trace: String): List<OrderDto> = listOf()
   }
   data class OrderDto(@field:NotNull val id: Long, val status: String?, val items: List<ItemDto> = emptyList())
   data class ItemDto(val sku: String, val qty: Int)
   data class KResponse<T>(val code: String, val data: T?)
   object KPaths { const val ORDERS = "/api/orders" }'''},
]
res = scan_sources(files, 'P')
eps = {(e['method'], e['path']): e for e in res['endpoints']}
# static import: BASE is b.Paths.BASE, not a.Paths.BASE
assert ('GET', '/api/b/search') in eps and ('GET', '/api/a/search') not in eps, sorted(eps)
r = eps[('GET', '/api/b/search')]['request']
params = {p['k']: (p['on'], p['v']) for p in r['params']}
assert params == {'q': (True, ''), 'page': (True, '1'), 'sort': (False, '')}, params
headers = {h['k']: h['on'] for h in r['headers']}
assert headers.get('X-Tenant') is True and headers.get('X-Trace') is False, headers
# multipart
up = eps[('POST', '/api/b/upload')]['request']
assert up['body']['mode'] == 'form', up['body']
form = {f['k']: f for f in up['body']['form']}
assert form['file']['type'] == 'file' and form['file']['on'] is True
assert form['attachments']['type'] == 'file' and form['attachments']['on'] is False and 'several' in form['attachments']['d']
assert form['meta']['type'] == 'text' and '"title"' in form['meta']['v'], form['meta']
assert not [h for h in up['headers'] if h['k'].lower() == 'content-type'], up['headers']
assert 'attachments' not in {p['k'] for p in up['params']}
# Kotlin
assert {('GET', '/api/orders/{id}'), ('POST', '/api/orders'), ('GET', '/api/orders/search')} <= set(eps), sorted(eps)
g = eps[('GET', '/api/orders/{id}')]['responseSchema']
assert set(g['properties']) == {'code', 'data'} and set(g['properties']['data']['properties']) == {'id', 'status', 'items'}, g
assert set(g['properties']['data']['properties']['items']['items']['properties']) == {'sku', 'qty'}
assert 'id' in (g['properties']['data'].get('required') or []), g['properties']['data']          # @field:NotNull
body = eps[('POST', '/api/orders')]['requestSchema']; assert set(body['properties']) == {'id', 'status', 'items'}, body
ks = eps[('GET', '/api/orders/search')]['request']
assert {p['k']: p['on'] for p in ks['params']} == {'q': False} and any(h['k'] == 'X-Trace' and h['on'] for h in ks['headers'])
print('spring params / multipart / static import / kotlin: ok')
