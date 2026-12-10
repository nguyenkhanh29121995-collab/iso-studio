#!/usr/bin/env python3
"""V36 API Discovery with a model library jar.

A service whose DTOs, enums, path constants and API interface live in a jar built by another
service used to scan to ZERO endpoints. This compiles a small library (with RUNTIME annotations
named like Spring / Jackson / Bean Validation), jars it, and scans a service that uses it:
  • with the jar: routes from the implemented library interface + constant-based paths resolve,
    request/response schemas come from the library DTOs, Feign clients are ignored;
  • without the jar: routes are still listed (placeholder for the unknown constant) instead of none.
Needs a JDK with jdk.compiler (the test is skipped otherwise)."""
import base64, io, json, pathlib, shutil, subprocess, sys, tempfile, zipfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.engineering.discovery import scan_sources  # noqa: E402

LIB = {
 # stand-ins for the real framework annotations (same package/name, RUNTIME retention)
 'org/springframework/web/bind/annotation/RequestMapping.java': 'package org.springframework.web.bind.annotation; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface RequestMapping { String[] value() default {}; String[] path() default {}; RequestMethod[] method() default {}; }',
 'org/springframework/web/bind/annotation/RequestMethod.java': 'package org.springframework.web.bind.annotation; public enum RequestMethod { GET, POST, PUT, PATCH, DELETE }',
 'org/springframework/web/bind/annotation/GetMapping.java': 'package org.springframework.web.bind.annotation; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface GetMapping { String[] value() default {}; String[] path() default {}; String[] produces() default {}; }',
 'org/springframework/web/bind/annotation/PostMapping.java': 'package org.springframework.web.bind.annotation; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface PostMapping { String[] value() default {}; String[] consumes() default {}; }',
 'org/springframework/web/bind/annotation/PathVariable.java': 'package org.springframework.web.bind.annotation; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface PathVariable { String value() default ""; }',
 'org/springframework/web/bind/annotation/RequestBody.java': 'package org.springframework.web.bind.annotation; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface RequestBody { }',
 'org/springframework/web/bind/annotation/RequestParam.java': 'package org.springframework.web.bind.annotation; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface RequestParam { String value() default ""; boolean required() default true; }',
 'org/springframework/cloud/openfeign/FeignClient.java': 'package org.springframework.cloud.openfeign; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface FeignClient { String value() default ""; }',
 'com/fasterxml/jackson/annotation/JsonProperty.java': 'package com.fasterxml.jackson.annotation; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface JsonProperty { String value() default ""; }',
 'javax/validation/constraints/NotNull.java': 'package javax.validation.constraints; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface NotNull { }',
 'javax/validation/constraints/Size.java': 'package javax.validation.constraints; import java.lang.annotation.*; @Retention(RetentionPolicy.RUNTIME) public @interface Size { int min() default 0; int max() default 2147483647; }',
 # --- the actual model library -------------------------------------------------------------
 'com/acme/common/api/ApiPaths.java': 'package com.acme.common.api; public interface ApiPaths { String BASE = "/api/v1"; String PRODUCTS = BASE + "/products"; }',
 'com/acme/common/dto/Status.java': 'package com.acme.common.dto; public enum Status { ACTIVE, INACTIVE }',
 'com/acme/common/dto/BaseDto.java': 'package com.acme.common.dto; public class BaseDto { private Long id; }',
 'com/acme/common/dto/ItemDto.java': 'package com.acme.common.dto; public class ItemDto extends BaseDto { private String name; private int qty; }',
 'com/acme/common/dto/ProductDto.java': '''package com.acme.common.dto; import java.util.*; import java.math.BigDecimal;
   import com.fasterxml.jackson.annotation.JsonProperty; import javax.validation.constraints.*;
   public class ProductDto { @JsonProperty("sku") @NotNull @Size(min = 3, max = 20) private String code;
     private List<ItemDto> items; private Status status; private BigDecimal price; private Map<String, Meta> meta;
     public static class Meta { private String label; } }''',
 'com/acme/common/dto/PriceView.java': 'package com.acme.common.dto; public record PriceView(String currency, java.math.BigDecimal amount) {}',
 'com/acme/common/api/ProductApi.java': '''package com.acme.common.api; import org.springframework.web.bind.annotation.*; import com.acme.common.dto.*;
   @RequestMapping(ApiPaths.PRODUCTS) public interface ProductApi {
     @GetMapping("/{id}") ProductDto get(@PathVariable("id") Long id);
     @PostMapping ProductDto create(@RequestBody ProductDto body);
     @GetMapping(value = "/{id}/price", produces = "application/json") PriceView price(@PathVariable("id") Long id, @RequestParam(value = "currency", required = false) String currency); }''',
 'com/acme/common/client/InventoryClient.java': '''package com.acme.common.client; import org.springframework.cloud.openfeign.FeignClient; import org.springframework.web.bind.annotation.*;
   @FeignClient("inventory") public interface InventoryClient { @GetMapping("/inventory/{sku}") String stock(@PathVariable("sku") String sku); }''',
}
SERVICE = {
 'svc/src/main/java/com/acme/svc/ProductController.java': '''package com.acme.svc;
   import com.acme.common.api.ProductApi; import com.acme.common.dto.*;
   @RestController public class ProductController implements ProductApi {
     public ProductDto get(Long id) { return service.get(id); }
     public ProductDto create(ProductDto body) { return service.save(body); }
     public PriceView price(Long id, String currency) { return null; } }''',
 'svc/src/main/java/com/acme/svc/OrderController.java': '''package com.acme.svc;
   import com.acme.common.api.ApiPaths; import com.acme.common.dto.ProductDto;
   @RestController @RequestMapping(ApiPaths.BASE + "/orders") public class OrderController {
     @GetMapping("/{id}") public ResponseEntity<ProductDto> get(@PathVariable Long id) { return null; }
     @PostMapping public ProductDto create(@RequestBody ProductDto dto) { return dto; } }''',
 'svc/src/main/java/com/acme/svc/AuditController.java': '''package com.acme.svc;
   import com.acme.common.api.ApiPaths;
   @RestController public class AuditController {
     @GetMapping(ApiPaths.AUDIT) public String audit() { return ""; } }''',
}
COMPILER = '''import javax.tools.*; import java.util.*; import java.nio.file.*;
public class Compile { public static void main(String[] a) throws Exception {
  JavaCompiler c = ToolProvider.getSystemJavaCompiler(); List<String> args = new ArrayList<>(List.of("-parameters", "-d", a[0]));
  try (var s = Files.walk(Path.of(a[1]))) { s.filter(p -> p.toString().endsWith(".java")).forEach(p -> args.add(p.toString())); }
  System.exit(c.run(null, null, null, args.toArray(new String[0]))); } }'''

def build_jar(tmp):
    src, out = tmp / 'lib-src', tmp / 'classes'
    for rel, code in LIB.items():
        f = src / rel; f.parent.mkdir(parents=True, exist_ok=True); f.write_text(code)
    out.mkdir()
    (tmp / 'Compile.java').write_text(COMPILER)
    r = subprocess.run(['java', str(tmp / 'Compile.java'), str(out), str(src)], capture_output=True, text=True, timeout=180)
    if r.returncode != 0:
        raise SystemExit('compile failed: ' + r.stdout + r.stderr)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as z:
        z.writestr('META-INF/MANIFEST.MF', 'Manifest-Version: 1.0\n')
        for f in out.rglob('*.class'):
            if 'com/acme' in f.as_posix():                      # the jar only carries the model library
                z.write(f, f.relative_to(out).as_posix())
    return buf.getvalue()

def scan(with_jar, jar_bytes):
    files = [{'path': p, 'content': c} for p, c in SERVICE.items()]
    if with_jar:
        files.append({'path': 'svc/libs/acme-common-model-1.4.jar', 'content': '', 'binary': base64.b64encode(jar_bytes).decode()})
    return scan_sources(files, 'Svc')

def main():
  if not shutil.which('java'):
    print('discovery jar: skipped (no java)'); return
  with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
      jar = build_jar(pathlib.Path(tmp))
      res = scan(True, jar)
      eps = {(e['method'], e['path']): e for e in res['endpoints']}
      want = {('GET', '/api/v1/products/{id}'), ('POST', '/api/v1/products'), ('GET', '/api/v1/products/{id}/price'),
              ('GET', '/api/v1/orders/{id}'), ('POST', '/api/v1/orders')}
      assert want <= set(eps), sorted(eps)
      assert not [k for k in eps if 'inventory' in k[1]], 'Feign client routes must not be listed'
      # library interface routes are attributed to the implementing controller
      assert eps[('GET', '/api/v1/products/{id}')].get('implementedBy', '').endswith('ProductController.java')
      # request schema from the library DTO: @JsonProperty name, @NotNull required, @Size, enum, nested list
      body = eps[('POST', '/api/v1/orders')].get('requestSchema') or {}
      props = body.get('properties') or {}
      assert 'sku' in props and 'code' not in props, props.keys()
      assert 'sku' in (body.get('required') or []) and props['sku'].get('maxLength') == 20, props['sku']
      assert props['status'].get('enum') == ['ACTIVE', 'INACTIVE'], props['status']
      assert props['items']['type'] == 'array' and set(props['items']['items']['properties']) >= {'id', 'name', 'qty'}, props['items']
      assert props['meta']['additionalProperties']['properties'].get('label'), props['meta']
      price = eps[('GET', '/api/v1/products/{id}/price')].get('responseSchema') or {}
      assert set((price.get('properties') or {})) >= {'currency', 'amount'}, price           # record components
      lib = res['libraries'][0]
      assert lib['apiInterfaces'] == 1 and lib['feignClients'] == 1 and lib['models'] >= 5, lib
      assert any('acme-common-model-1.4.jar' in w for w in res['warnings'])
      # the constant missing everywhere (ApiPaths.AUDIT) still yields a route, as a placeholder
      assert ('GET', '/{ApiPaths.AUDIT}') in eps, sorted(eps)
      # ---- without the jar: no longer zero endpoints
      res2 = scan(False, jar)
      eps2 = {(e['method'], e['path']) for e in res2['endpoints']}
      assert ('POST', '/orders') in eps2 and ('GET', '/{ApiPaths.AUDIT}') in eps2, sorted(eps2)
      assert any('library jar' in w for w in res2['warnings']), res2['warnings']
        # ---- the missing constant is reported, and a value typed for it resolves the route on rescan
      assert [c['name'] for c in res['unresolvedConstants']] == ['ApiPaths.AUDIT'], res['unresolvedConstants']
      files = [{'path': p, 'content': c} for p, c in SERVICE.items()] + [{'path': 'libs/x.jar', 'content': '', 'binary': base64.b64encode(jar).decode()}]
      res3 = scan_sources(files, 'Svc', None, {'ApiPaths.AUDIT': '/api/v1/audit'})
      assert ('GET', '/api/v1/audit') in {(e['method'], e['path']) for e in res3['endpoints']} and not res3['unresolvedConstants']
      # ---- constants declared in SOURCE: any modifier order, nested classes, expressions over several lines
      const_src = '''package com.acme.common;
public final class Constants {
  public final static String API_PREFIX = "/fas";
  public static final class PATH {
    public static final String FAS_API_V1 =
        API_PREFIX + "/api/v1";
    final public static java.lang.String FAS_API_V1_APP_FIELDS = FAS_API_V1
        + "/app-fields";
    public static final String FAS_API_V1_UPLOAD = Constants.PATH.FAS_API_V1 + "/upload";
  }
}'''
      ctrl = '''@RestController public class FasController {
   @GetMapping(Constants.PATH.FAS_API_V1_APP_FIELDS) public Object a(){return null;}
   @PostMapping(value = Constants.PATH.FAS_API_V1_UPLOAD) public Object b(){return null;} }'''
      res4 = scan_sources([{'path': 'common/Constants.java', 'content': const_src}, {'path': 'svc/FasController.java', 'content': ctrl}], 'x')
      got = {(e['method'], e['path']) for e in res4['endpoints']}
      assert got == {('GET', '/fas/api/v1/app-fields'), ('POST', '/fas/api/v1/upload')}, got
      print('discovery jar: ok (%d endpoints with the library, %d without)' % (len(eps), len(eps2)))


if __name__ == '__main__':
    main()
