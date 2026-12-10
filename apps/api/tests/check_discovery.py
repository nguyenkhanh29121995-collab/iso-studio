#!/usr/bin/env python3
"""Framework fixtures for source API discovery."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.engineering.discovery import scan_sources


FILES = [
    {"path": "src/UserController.java", "content": '''
        @RestController
        @RequestMapping("/api/users")
        class UserController {
          @GetMapping("/{id}") User one(@PathVariable String id) { return null; }
          @PostMapping User create(@RequestBody User body) { return body; }
        }
    '''},
    {"path": "src/orders.ts", "content": '''
        @Controller('orders') export class Orders {
          @Get(':id') find() {}
          @Delete(':id') remove() {}
        }
    '''},
    {"path": "routes/api.php", "content": "Route::post('/payments', [PaymentController::class, 'store']);"},
    {"path": "app/main.py", "content": '''
        @app.get('/health')
        def health(): pass
        @app.post('/items/{item_id}')
        def create(): pass
    '''},
    {"path": "urls.py", "content": "urlpatterns = [path('teams/<int:id>/', views.team)]"},
    {"path": "src/ApiPaths.java", "content": '''
        public final class ApiPaths {
          public static final String API = "/api";
          public static final String V1 = API + "/v1";
          public static final String CUSTOMER = V1 + "/customers";
        }
    '''},
    {"path": "src/CustomerResource.java", "content": '''
        @RestController
        @RequestMapping(path = ApiPaths.CUSTOMER)
        public class CustomerResource {
          @RequestMapping(value = {"/{id}", "/by-id/{id}"}, method = RequestMethod.GET)
          Object find() { return null; }
          @PostMapping(
            value = "/search",
            consumes = MediaType.APPLICATION_JSON_VALUE
          ) Object search(@RequestBody Object body) { return null; }
        }
    '''},
    {"path": "src/main/resources/application.properties", "content": "server.servlet.context-path=/gateway\n"},
    {"path": "src/CreateCustomerRequest.java", "content": '''
        public class CreateCustomerRequest {
          @NotBlank
          @Size(min = 3, max = 80)
          @JsonProperty("full_name")
          private String fullName;
          @Min(18)
          private Integer age;
          @Email
          private String email;
          private CustomerStatus status;
          @JsonIgnore
          private String internalNote;
        }
    '''},
    {"path": "src/CustomerStatus.java", "content": '''
        public enum CustomerStatus { ACTIVE, SUSPENDED, DELETED }
    '''},
    {"path": "src/DtoController.java", "content": '''
        @RestController
        @RequestMapping("/dto")
        class DtoController {
          @PostMapping("/customers")
          Object create(@RequestBody CreateCustomerRequest request, @RequestParam("dryRun") boolean dryRun,
                        @RequestHeader("X-Tenant-ID") String tenantId) { return null; }
        }
    '''},
    {"path": "src/CreateOrderRequest.java", "content": '''
        public class CreateOrderRequest {
          @NotNull
          private Customer customer;
          @NotEmpty
          private List<Item> items;
          public static class Customer {
            @NotBlank
            private String name;
            private Address address;
          }
          public static class Address {
            private String city;
            private String postalCode;
          }
          public static class Item {
            @NotBlank
            private String sku;
            @Min(1)
            private Integer quantity;
          }
        }
    '''},
    {"path": "src/OrderController.java", "content": '''
        @RestController
        @RequestMapping("/orders")
        class OrderController {
          @PostMapping Object create(@RequestBody CreateOrderRequest request) { return null; }
        }
    '''},
]


def main():
    result = scan_sources(FILES, "Backend")
    pairs = {(item["method"], item["path"]) for item in result["endpoints"]}
    expected = {("GET", "/gateway/api/users/{id}"), ("POST", "/gateway/api/users"),
                ("GET", "/orders/{id}"), ("DELETE", "/orders/{id}"),
                ("POST", "/payments"), ("GET", "/health"),
                ("POST", "/items/{item_id}"), ("GET", "/teams/{id}")}
    expected |= {("GET", "/gateway/api/v1/customers/{id}"),
                 ("GET", "/gateway/api/v1/customers/by-id/{id}"),
                 ("POST", "/gateway/api/v1/customers/search")}
    expected.add(("POST", "/gateway/dto/customers"))
    expected.add(("POST", "/gateway/orders"))
    missing = expected - pairs
    assert not missing, "missing endpoints: %r (found %r)" % (missing, pairs)
    assert result["collection"]["items"]
    assert result["environment"]["variables"][0]["k"] == "baseUrl"
    assert result["basePath"] == "/gateway"
    assert result["constantsResolved"] >= 3
    dto = next(item for item in result["endpoints"] if item["path"] == "/gateway/dto/customers")
    assert dto["requestBodyType"] == "CreateCustomerRequest"
    assert "full_name" in dto["requestSchema"]["properties"]
    assert "internalNote" not in dto["requestSchema"]["properties"]
    assert dto["requestSchema"]["properties"]["status"]["enum"] == ["ACTIVE", "SUSPENDED", "DELETED"]
    assert dto["requestSchema"]["properties"]["age"]["minimum"] == 18
    assert any(param["k"] == "dryRun" for param in dto["request"]["params"])
    assert any(header["k"] == "X-Tenant-ID" for header in dto["request"]["headers"])
    assert any(header["k"] == "Content-Type" for header in dto["request"]["headers"])
    order = next(item for item in result["endpoints"] if item["path"] == "/gateway/orders")
    order_schema = order["requestSchema"]["properties"]
    assert order_schema["customer"]["properties"]["address"]["properties"]["city"]["type"] == "string"
    assert order_schema["items"]["items"]["properties"]["sku"]["type"] == "string"
    assert order_schema["items"]["items"]["properties"]["quantity"]["minimum"] == 1
    assert order["request"]["body"]["raw"]
    for endpoint in result["endpoints"]:
        assert endpoint["fingerprint"] and endpoint["sourceKey"]
    print("API discovery: %d endpoints across %s" %
          (len(result["endpoints"]), ", ".join(result["frameworks"])))


if __name__ == "__main__":
    main()
