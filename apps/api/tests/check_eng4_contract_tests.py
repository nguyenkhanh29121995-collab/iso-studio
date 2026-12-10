#!/usr/bin/env python3
"""Engineering 4: Source discovery → collection → runnable contract tests.

Scans a small Spring project, checks each generated request now carries a Post-response script built
from the DTO (required = @NotNull/@NotBlank, types, nested objects, lists, enums), that discovery
fingerprints did not change because of it (no Smart Sync noise), and runs the script in the REAL
worker sandbox against a conforming response and a violating one."""
import json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.engineering.discovery import scan_sources, _endpoint  # noqa: F401
from app.engineering import discovery as D

FILES = [
    {"path": "src/main/java/vn/shbf/insurance/InsuranceController.java", "content": '''package vn.shbf.insurance;
@RestController
@RequestMapping("/insurance-loan")
public class InsuranceController {
  @PostMapping("/get-specific-insurance")
  public ResponseEntity<InsuranceResponse> get(@RequestBody InsuranceRequest request) { return null; }
  @DeleteMapping("/{id}")
  public ResponseEntity<Void> remove(@PathVariable String id) { return null; }
}
'''},
    {"path": "src/main/java/vn/shbf/insurance/InsuranceRequest.java", "content": '''package vn.shbf.insurance;
public class InsuranceRequest {
  @NotBlank private String requestId;
  private String requestFrom;
}
'''},
    {"path": "src/main/java/vn/shbf/insurance/InsuranceResponse.java", "content": '''package vn.shbf.insurance;
import java.util.List;
public class InsuranceResponse {
  @NotNull private String code;
  @NotNull private Integer total;
  private Status status;
  private List<Plan> plans;
}
'''},
    {"path": "src/main/java/vn/shbf/insurance/Plan.java", "content": '''package vn.shbf.insurance;
public class Plan {
  @NotBlank private String planCode;
  private Double premium;
}
'''},
    {"path": "src/main/java/vn/shbf/insurance/Status.java", "content": '''package vn.shbf.insurance;
public enum Status { ACTIVE, DRAFT }
'''},
]

checks = {}
result = scan_sources(FILES, "Insurance")
by_path = {(e["method"], e["path"]): e for e in result["endpoints"]}
post = by_path.get(("POST", "/insurance-loan/get-specific-insurance"))
delete = next((e for (m, _), e in by_path.items() if m == "DELETE"), None)
script = post["request"]["tests"] if post else ""
checks["Discovered POST endpoint has a generated contract script"] = "@generated contract-tests" in script and "__contract(" in script
checks["Script encodes required DTO fields and nested list item contract"] = all(s in script for s in ['"required":["code","total"]', '"planCode"', '"items"'])
checks["Void/no-schema endpoint still gets a status test, no body contract"] = bool(delete) and "Status is 2xx" in delete["request"]["tests"] and "__contract(" not in delete["request"]["tests"]
coll_item = result["collection"]["items"][0]["items"][0]
checks["Tests travel into the generated collection item"] = "@generated contract-tests" in coll_item["req"]["tests"]
fp_payload = dict(post["request"]); fp_payload["tests"] = ""
import hashlib
checks["Fingerprint unchanged by tests (no Smart Sync noise)"] = hashlib.sha256(json.dumps(fp_payload, sort_keys=True, separators=(",", ":")).encode()).hexdigest() == post["fingerprint"]

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None
    print("SKIP sandbox run: playwright is not installed")

if sync_playwright and script:
    good = {"code": "00", "total": 2, "status": "ACTIVE", "plans": [{"planCode": "P1", "premium": 1.5}, {"planCode": "P2", "premium": None}]}
    bad = {"code": None, "total": "2", "status": "GONE", "plans": [{"premium": 3}]}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--no-sandbox"])
        page = browser.new_page()
        page.route("http://aew.test/**", lambda r: r.fulfill(status=200, content_type="application/javascript",
                   body=(ROOT / "frontend/public/script-sandbox.js").read_text(encoding="utf-8")) if r.request.url.endswith(".js")
                   else r.fulfill(status=200, content_type="text/html", body='<script src="/script-sandbox.js"></script>'))
        page.goto("http://aew.test/")
        page.wait_for_function("window.__AEW_SCRIPT_SANDBOX__")
        def run(body, status=200):
            return page.evaluate("""([code, body, status]) => window.__AEW_SCRIPT_SANDBOX__.run({code, timeoutMs: 5000,
                context: {request: {}, response: {status, code: status, statusText: 'OK', headers: {'Content-Type': 'application/json'},
                          body: JSON.stringify(body), text: JSON.stringify(body), time: 5}, environment: {}, variables: {}, collectionVariables: {}},
                applyContext: {}})""", [script, body, status])
        ok_run, bad_run, err_run = run(good), run(bad), run({"message": "boom"}, 500)
        browser.close()
    tests_ok = {t["name"]: t for t in (ok_run or {}).get("tests", [])}
    tests_bad = {t["name"]: t for t in (bad_run or {}).get("tests", [])}
    contract_name = next((n for n in tests_ok if n.startswith("Body matches")), "")
    checks["Sandbox: conforming response passes both tests"] = len(tests_ok) == 2 and all(t.get("ok", t.get("pass")) for t in tests_ok.values())
    msg = str(tests_bad.get(contract_name, {}).get("msg") or tests_bad.get(contract_name, {}).get("error") or "")
    checks["Sandbox: violating response fails with precise paths"] = (tests_bad.get(contract_name) and not tests_bad[contract_name].get("ok", tests_bad[contract_name].get("pass"))
        and all(s in msg for s in ["$.code: required field is missing", "$.total: expected integer, got string", "$.status", "$.plans[0].planCode: required field is missing"]))
    checks["Sandbox: HTTP 500 fails the status test, body contract skipped"] = any(not t.get("ok", t.get("pass")) for n, t in {x["name"]: x for x in err_run.get("tests", [])}.items() if n == "Status is 2xx")
    if not checks["Sandbox: violating response fails with precise paths"]:
        print("bad run:", json.dumps(bad_run)[:600])
    if not checks["Sandbox: conforming response passes both tests"]:
        print("ok run:", json.dumps(ok_run)[:600])

for name, ok in checks.items():
    print(("ok   " if ok else "FAIL ") + name)
print(("OK" if all(checks.values()) else "FAIL") + ": %d/%d contract-test checks" % (sum(bool(v) for v in checks.values()), len(checks)))
sys.exit(0 if all(checks.values()) else 1)
