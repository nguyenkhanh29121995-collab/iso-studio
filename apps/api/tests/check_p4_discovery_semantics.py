#!/usr/bin/env python3
import json
import os
import sys
import tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.engineering.discovery import scan_sources
from app.engineering.platform import _project_inventory

FILES = [
    {"path":"src/main/resources/application.yml","content":"""
spring:
  profiles:
    active: local
server:
  servlet:
    context-path: ${SERVER_SERVLET_CONTEXT_PATH:/fallback}
"""},
    {"path":"src/main/resources/application-local.properties","content":"""
server.servlet.context-path=${SERVER_SERVLET_CONTEXT_PATH:/bpm}
spring.mvc.servlet.path=${SERVLET_PREFIX:/rest}
"""},
    {"path":"src/main/java/demo/ApiPath.java","content":"""
package demo;
public interface ApiPath { String ROOT = "/customers"; String CREATE = "/create"; }
"""},
    {"path":"src/main/java/demo/BaseRequest.java","content":"""
package demo;
public class BaseRequest {
  @NotBlank
  @JsonProperty("tenant_id")
  private String tenantId;
}
"""},
    {"path":"src/main/java/demo/Status.java","content":"""
package demo; public enum Status { NEW, ACTIVE, CLOSED }
"""},
    {"path":"src/main/java/demo/LineItem.java","content":"""
package demo;
public record LineItem(@NotBlank String sku, @Min(1) Integer quantity) {}
"""},
    {"path":"src/main/java/demo/CreateRequest.java","content":r'''
package demo;
public class CreateRequest extends BaseRequest {
  @NotBlank
  @Pattern(regexp = "[A-Z]{2}[0-9]{4}")
  private String customerCode;
  @NotEmpty
  @Size(min = 1, max = 20)
  private List<LineItem> items;
  private Optional<Status> status;
  @JsonIgnore
  private String internalSecret;
}
'''},
    {"path":"src/main/java/demo/CreateResponse.java","content":"""
package demo;
public record CreateResponse(String id, Status status) {}
"""},
    {"path":"src/main/java/demo/CustomerController.java","content":"""
package demo;
@RestController
@RequestMapping(ApiPath.ROOT)
public class CustomerController {
  private CustomerService customerService;
  @PostMapping(ApiPath.CREATE)
  public ResponseEntity<CreateResponse> create(@Valid @RequestBody CreateRequest request,
                                                @RequestHeader("X-Trace-ID") String traceId) {
    if (request == null) throw new IllegalArgumentException();
    CreateResponse result = customerService.create(request);
    return ResponseEntity.ok(result);
  }
}
"""},
]

def main():
    # Ensure deterministic placeholder-default behavior even if host has similarly named vars.
    os.environ.pop("SERVER_SERVLET_CONTEXT_PATH", None)
    os.environ.pop("SERVLET_PREFIX", None)
    result = scan_sources(FILES, "P4")
    assert result["basePath"] == "/bpm/rest", result["springConfig"]
    assert result["springConfig"]["activeProfiles"] == ["local"]
    endpoint = next(e for e in result["endpoints"] if e["method"] == "POST")
    assert endpoint["path"] == "/bpm/rest/customers/create", endpoint["path"]
    assert endpoint["requestBodyType"] == "CreateRequest", endpoint["requestBodyType"]
    req = endpoint["requestSchema"]
    assert req["properties"]["tenant_id"]["type"] == "string", req
    assert "tenant_id" in req["required"]
    assert req["properties"]["customerCode"]["pattern"] == "[A-Z]{2}[0-9]{4}"
    assert req["properties"]["items"]["minItems"] == 1
    assert req["properties"]["items"]["maxItems"] == 20
    assert req["properties"]["items"]["items"]["properties"]["quantity"]["minimum"] == 1
    assert req["properties"]["status"]["enum"] == ["NEW", "ACTIVE", "CLOSED"]
    assert "internalSecret" not in req["properties"]
    assert endpoint["responseBodyType"] == "CreateResponse", endpoint["responseBodyType"]
    resp = endpoint["responseSchema"]
    assert resp["properties"]["id"]["type"] == "string", resp
    assert resp["properties"]["status"]["enum"] == ["NEW", "ACTIVE", "CLOSED"]
    logic = endpoint["logic"]
    assert "customerService.create" in logic["calls"], logic
    assert logic["conditions"] >= 1
    assert "IllegalArgumentException" in logic["throws"]
    meta = result["collection"]["items"][0]["items"][0]["metadata"]
    assert meta["discoveryRequestSchema"]
    assert meta["discoveryResponseSchema"]

    unresolved = scan_sources([
        {"path":"src/main/resources/application.properties","content":"server.servlet.context-path=${UNRESOLVED_CONTEXT}\n"},
        {"path":"src/main/java/demo/PingController.java","content":"@RestController @RequestMapping(\"/ping\") class PingController { @GetMapping String ping(){ return \"ok\"; } }"}
    ], "Unresolved")
    assert unresolved["basePath"] == "/${UNRESOLVED_CONTEXT}"
    unresolved_ep = unresolved["endpoints"][0]
    assert unresolved_ep["request"]["url"].startswith("{{baseUrl}}/{{UNRESOLVED_CONTEXT}}/ping")
    assert any(v["k"] == "UNRESOLVED_CONTEXT" for v in unresolved["environment"]["variables"])

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        root = Path(tmp)
        (root / "application-local.yml").write_text("server:\n  port: 8080\n", encoding="utf-8")
        (root / "target").mkdir()
        (root / "target" / "Ignored.java").write_text("class Ignored {}", encoding="utf-8")
        entries, _, ignored = _project_inventory(root)
        rel = {item[1] for item in entries}
        assert "application-local.yml" in rel
        assert not any("target" in item for item in rel)
    print(json.dumps({
        "basePath": result["basePath"],
        "profile": result["springConfig"]["activeProfiles"],
        "requestType": endpoint["requestBodyType"],
        "responseType": endpoint["responseBodyType"],
        "calls": logic["calls"]
    }, indent=2))
    print("P4 discovery semantics: PASS")

if __name__ == "__main__":
    main()
