import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from app.engineering.discovery import scan_sources

files = [
    {"path":"src/main/resources/application.properties","content":"server.servlet.context-path=/bpm\n"},
    {"path":"src/main/java/com/acme/ApiPath.java","content":'''package com.acme;
public interface ApiPath {
  String API = "/api/1.0";
  String APP = API + "/application";
}
'''},
    {"path":"src/main/java/com/acme/ApplicationPath.java","content":'''package com.acme;
public final class ApplicationPath {
  public static final String INIT = "/init";
  public static final String UPDATE = "/{id}";
  public static final String LOOKUP = "/lookup";
}
'''},
    {"path":"src/main/java/com/acme/ApplicationController.java","content":'''package com.acme;
@RestController
@RequestMapping(path = ApiPath.APP)
public class ApplicationController {
  @PostMapping(
    path = ApplicationPath.INIT
  )
  public Object init(@RequestBody InitRequest request) { return null; }

  @PutMapping(ApplicationPath.UPDATE)
  public Object update(@PathVariable("id") String id, @RequestBody InitRequest request) { return null; }

  @RequestMapping(value = ApplicationPath.LOOKUP, method = RequestMethod.GET)
  public Object lookup(@RequestParam(name = "code") String code) { return null; }
}
'''},
    {"path":"target/generated-sources/BadController.java","content":'''@RestController class BadController { @GetMapping("/should-not-exist") Object bad(){return null;} }'''},
]

result = scan_sources(files)
paths = sorted((e['method'], e['path']) for e in result['endpoints'])
expected = [
    ('GET','/bpm/api/1.0/application/lookup'),
    ('POST','/bpm/api/1.0/application/init'),
    ('PUT','/bpm/api/1.0/application/{id}'),
]
assert paths == expected, (paths, expected)
assert all('target/' not in e['source'] for e in result['endpoints'])
assert all(e['parserEngine'] == 'spring-structural' for e in result['endpoints'])
print('Spring constant discovery PASS:', paths)
