"""Regression guard for the model-resolution freeze reported on large Spring projects."""
from __future__ import annotations
import time
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from app.engineering.discovery import scan_sources

files = []
count = 500
for i in range(count):
    # Cross-linked DTOs exercise nested reference expansion without relying on
    # external fixture repositories.
    fields = "\n".join(f"  private Dto{(i + j + 1) % count} field{j};" for j in range(5))
    files.append({"path": f"src/main/java/example/Dto{i}.java",
                  "content": f"package example; public class Dto{i} {{\n{fields}\n}}"})
files.append({"path": "src/main/java/example/Controller.java", "content": """
package example;
@RestController
@RequestMapping("/api")
class Controller {
  @PostMapping("/items")
  public void create(@RequestBody Dto1 body) {}
}
"""})
progress = []
started = time.perf_counter()
result = scan_sources(files, progress=lambda item: progress.append(dict(item)))
elapsed = time.perf_counter() - started
model_events = [item for item in progress if item.get("phase") == "models"]
assert len(result["endpoints"]) == 1, result["endpoints"]
assert result["modelsResolved"] >= count, result["modelsResolved"]
assert model_events and max(int(item.get("processedFiles") or 0) for item in model_events) >= count
# Generous CI guard; the old repeated brace rescans can grow dramatically on
# nested/large files while the linear scanner stays far below this threshold.
assert elapsed < 8.0, f"Discovery model phase is too slow: {elapsed:.2f}s"
print(f"Discovery performance: {count} DTOs in {elapsed:.3f}s with live model progress")
