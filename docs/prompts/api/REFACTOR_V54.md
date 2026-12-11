# V54 — Bước 3: cấu trúc code (gom logic trùng, bắt đầu tách file lớn)

## 1. Một nơi cho logic dùng chung: `frontend/public/aew-shared.js` (mới, nạp đầu tiên)
| Hàm | Thay cho |
|---|---|
| `curlCommand(spec)` | **6 bản tự viết** tạo lệnh cURL: Code laboratory, Copy cURL trong History, Runner console, ví dụ trong Documentation của collection, log Flow, Trace detail |
| `shellQuote(v, quote)` | các bản quote riêng (có bản từng sai: `''` thay vì `'\''`) |
| `stripJsonComments` / `cleanJsonBody` | bản trong `app-fixes.js` (giữ lại làm wrapper cho `AEWAppFixes`) |
| `fillVars(text, vars)` | thay `{{biến}}` |
| `copyText(text)` | copy vào clipboard, có cách dự phòng |

- **Hành vi thống nhất** cho mọi chỗ tạo cURL:
  - quote chuẩn POSIX, nháy đơn hoặc kép;
  - dùng `--data` (riêng body bắt đầu bằng `@` mới dùng `--data-raw`);
  - hỗ trợ form-data, `--data-urlencode`;
  - bỏ header `Host` / `Content-Length` khi cần;
  - bỏ comment JSON như khi Send;
  - một hoặc nhiều dòng.
- **Đã chuyển sang dùng hàm chung:**
  - `history-pro.js`, `runner-console.js`, `collection-tab.js` (vẫn che giá trị bí mật trước khi tạo lệnh),
    `app-fixes.js`;
  - trong source: `curl()` và `flowCurlFromLog()` của `workspaceRuntime.js`, `TraceDetail.tsx` (vẫn bỏ header bị
    che `••••`).
  - Phần trong source có hiệu lực sau khi build (V52); bản dist hiện tại vẫn dùng bản cURL đã sửa ở V48.
- **Unit test (`tests/js/aew-shared.test.mjs`, `node --test`):** 8 test.
  - quote chạy qua **bash thật** với `O'Brien`, `"`, `$HOME`, `` ` ``, xuống dòng, chuỗi rỗng — cả nháy đơn lẫn
    kép;
  - lệnh tạo ra truyền **đúng y nguyên** từng tham số cho curl;
  - `--data-raw` khi body bắt đầu bằng `@`; bỏ comment JSON nhưng giữ `//` trong URL;
  - form, urlencoded, `fillVars`.
- `tools/build_frontend.py` chạy các unit test này trước các test giao diện.

## 2. Bắt đầu tách `app/_legacy.py` (12.700 dòng)
- **Đã tách:** phần export Postman (`_postman_auth`, `_postman_events`, `export_collection`, ~120 dòng) sang
  **`app/services/postman_export.py`**.
  - `_legacy.py` import lại các tên đó, nên mọi chỗ gọi cũ vẫn chạy.
  - `check_collection_export` và `check_collection_oauth2` vẫn pass.
- **Bản đồ `_legacy.py` để tách tiếp** (theo các khối comment trong file):

| Dòng | Kích thước | Khối | Nên chuyển về |
|---|---|---|---|
| 211 | 141 | Accounts | `app/services/accounts.py` |
| 397 | **3.184** | Storage (Store, cache, migration, workspace, changelog…) | `app/storage/` theo nhóm: store core, workspace, changelog, history |
| 3581 | 211 | HTTP call | `app/services/http_call.py` |
| 3792 | 1.156 | AI assistant | `app/services/ai/` |
| 4997 | 151 | Console / terminal | `app/services/console.py` |
| 5148 | 512 | Variables + collection runner | `app/services/runner.py` |
| 5738 | 820 | YAML reader / OpenAPI | `app/services/openapi.py` |
| 6558 | 364 | Variables, schemas, versions, mocks, metrics, docs, monitors | mỗi nhóm một module |
| 6922 | 430 | So sánh hai phiên bản | `app/services/compare.py` |
| 7352 | 1.058 | Structured API docs | `app/services/docs.py` |
| 8410 | 216 | Global search | `app/services/search.py` |
| 8626 | 388 | Monitors | `app/services/monitors.py` |
| 9014 | **3.589** | HTTP server (bảng route) | `app/server/routes/*.py`, một file mỗi nhóm `/api/...` |

- **Cách tách tiếp an toàn**, mỗi lần một khối:
  - chuyển nguyên code sang module mới;
  - `_legacy.py` import lại để không phải sửa chỗ gọi;
  - chạy test của khối đó;
  - khi không còn ai gọi qua `_legacy` thì bỏ dòng import lại.
- **Ưu tiên:**
  - **HTTP server:** tách route theo nhóm, vì file này là nơi hay sửa nhất và dễ xung đột nhất.
  - **Storage:** tách workspace, changelog và history ra khỏi `Store`.

## 3. `workspaceRuntime.js` (18.400 dòng)
- Cách làm: chuyển từng tính năng thành module ES trong `frontend/src/runtime/`, giống như cURL đã chuyển sang
  `aew-shared`. Bước này chỉ kiểm chứng được sau khi build chạy được (V52).
- Thứ tự đề xuất:
  1. **Body editor:** tô màu, phím Enter / Backspace, dán, undo — nơi gần đây lỗi nhiều nhất;
  2. **codegen:** các ngôn ngữ trong Code laboratory;
  3. **auth panel:** request và collection dùng chung một bộ tạo header, kể cả OAuth 2.0;
  4. **lưu workspace.**

## Kiểm thử
- Unit test `node --test tests/js/aew-shared.test.mjs`: 8/8 pass.
- Các test giao diện liên quan đều pass: `check_curl_snippet` (lệnh chạy thật trong bash), `check_runner_console`,
  `check_history_pro_ui`, `check_collection_tab`, `check_collection_export`, `check_collection_oauth2`,
  `check_jsonc_body`, `check_code_comments`, `check_app_fixes`, P0–P7, P3, `test_commercial_services`.
