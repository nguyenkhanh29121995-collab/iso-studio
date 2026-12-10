# P4 — Discovery 2.0 Implementation

## Scope

P4 upgrades Spring Boot discovery from route extraction to project-semantic discovery while preserving the P0–P3 runtime hardening.

## Implemented

### Spring configuration resolution

Discovery now reads:

- `application.properties`
- `application.yml` / `application.yaml`
- `application-{profile}.properties`
- `application-{profile}.yml` / `.yaml`

It resolves:

- `spring.profiles.active`
- `server.servlet.context-path`
- `spring.mvc.servlet.path`
- `${KEY}`
- `${KEY:default}`
- environment values when the same key is available to the workspace process

Precedence is base config followed by active profile config. Unresolved placeholders are preserved instead of silently becoming an empty string. They are also added to the generated environment so the user can provide the runtime value.

Registered-project scanning now includes profile config files and still excludes build/output folders such as `target`, `build`, `dist`, `.gradle`, `.git`, `node_modules`, `.next`, `coverage`, and `out`.

### DTO graph and schema extraction

Java/Kotlin model discovery now understands:

- nested DTOs
- superclass inheritance (`extends`)
- Java records
- Kotlin/data-class style constructor fields
- `List<T>`, `Set<T>`, `Collection<T>`, arrays
- `Map<K,V>`
- `Optional<T>`
- enums
- scalar/date/UUID types
- recursive references with expansion limits

Jackson support includes:

- `@JsonProperty`
- `@JsonIgnore`

Validation metadata includes:

- `@NotNull`
- `@NotBlank`
- `@NotEmpty`
- `@Size`
- `@Min`
- `@Max`
- `@DecimalMin`
- `@DecimalMax`
- `@Pattern`
- `@Email`

### Request and response contracts

Spring method signatures are used to infer:

- request body Java type
- request JSON Schema
- request example
- response Java type
- response JSON Schema
- response example
- query/header/path parameter metadata
- parameter Java type
- `required=false`
- `defaultValue`
- `consumes`
- `produces`

Discovery collection metadata retains both request and response contracts so later syncs do not discard semantic information.

### Lightweight endpoint logic metadata

Discovery records deterministic, non-executing signals from each Spring handler:

- called qualified methods such as `customerService.create`
- branch/control-flow count
- explicitly thrown exception types
- return-statement count

This is intended as context for documentation and AI debugging, not as a claim of full Java semantic execution.

## Example

For:

```properties
spring.profiles.active=local
```

```properties
# application-local.properties
server.servlet.context-path=${SERVER_SERVLET_CONTEXT_PATH:/bpm}
spring.mvc.servlet.path=${SERVLET_PREFIX:/rest}
```

and:

```java
@RestController
@RequestMapping(ApiPath.ROOT)
class CustomerController {
    @PostMapping(ApiPath.CREATE)
    ResponseEntity<CreateResponse> create(@RequestBody CreateRequest request) { ... }
}
```

Discovery generates:

```text
POST /bpm/rest/customers/create
Request  : CreateRequest + JSON Schema + example
Response : CreateResponse + JSON Schema + example
```

## Regression coverage

Added `tests/check_p4_discovery_semantics.py`, covering:

- profile precedence
- `${KEY:default}` resolution
- unresolved placeholder preservation
- profile config inclusion in project inventory
- ignored `target` directory
- constant routes
- DTO inheritance
- Java records
- nested collection DTOs
- enums
- validation constraints
- response schema extraction
- logic-call extraction
- schema retention in collection metadata

## Known boundaries

P4 is still static source analysis. It does not execute Spring, Maven, Gradle, annotation processors, or application code. Complex runtime-only route registration, custom Jackson serializers, Lombok-generated behavior, generic type substitution across deep inheritance hierarchies, or externally imported config may still require future AST/compiler-level enrichment.
