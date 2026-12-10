# V65 — Phần 2, bước 1: tách logic editor ra khỏi `app-fixes.js`, có unit test

## Đã làm
- **Module mới `frontend/public/aew-editor-core.js`** (nạp ngay sau `aew-shared.js`): toàn bộ **logic thuần** của
  editor, không đụng tới trang (DOM). Trước đây các hàm này nằm lẫn trong `app-fixes.js`:

| Hàm | Dùng cho |
|---|---|
| `commentStyle(lang)`, `commentLines(lines, lang)` | Ctrl+/ cho JSON, JS, XML, HTML, YAML… |
| `commentRanges(text, state)` | tô màu comment `//` và `/* */` trong JSON |
| `formatJsonc(src)` | Beautify giữ nguyên comment |
| `blankComments`, `scanJson`, `jsonError` | báo lỗi JSON đúng dòng / cột / nội dung |
| `xmlError` | báo lỗi XML (DOMParser) |

- **`app-fixes.js` chỉ còn phần gắn vào trang** (phím tắt, con trỏ, đánh dấu lỗi…) và gọi các hàm trên:
  **63 KB → 50,7 KB**. `AEWAppFixes.formatJsonc / jsonError / xmlError` vẫn giữ nguyên để lõi app gọi như trước.
- **Unit test `tests/js/editor-core.test.mjs`** (6 nhóm): Ctrl+/ comment / bỏ comment giữ thụt lề và dòng trống
  (JSON, XML); báo lỗi JSON đúng dòng / cột / nội dung; comment và `{{biến}}` không bị báo lỗi; Beautify giữ comment;
  vị trí comment trong dòng có URL.

## Unit test bắt được một lỗi cũ (đã sửa)
- **Triệu chứng:** báo lỗi JSON (V45) báo **sai** khi trên cùng một dòng có cả biến không nháy lẫn chuỗi, vd.
  `{"n": {{count}}, "s": "{{x}}"}` bị báo "Expected a property name".
- **Nguyên nhân:** biểu thức tìm "chuỗi có chứa biến" bắt nhầm đoạn từ dấu `"` đóng của `"n"` tới dấu `"` mở của
  `"s"`, nên `{{count}}` không được thay.
- **Sửa:** duyệt đúng từng chuỗi JSON. Biến **ngoài chuỗi** được coi như một giá trị cùng độ rộng; biến **trong chuỗi**
  chỉ là chữ.

## Kiểm thử
- `node --test`: các unit test của editor core đều pass, cùng với unit test cURL / màu / bỏ comment / JSONPath.
- Test giao diện liên quan (`tools/run_tests.py json comment xml body paste lint jsonc …`): **12 / 12 PASS** — Enter
  giữ màu, dán, Ctrl+/, comment JSON, lint JSON, lint XML + JSONPath filter, comment XML, app fixes, P0–P7, P3,
  V89.

## Các bước tiếp theo của phần 2
1. **Tách phần còn lại của `app-fixes.js` theo tính năng**, mỗi tính năng một file có test riêng: `license-banner`,
   `discovery-base-url`, `snippet-live`, `body-editor-ui` (Ctrl+/, paste, đánh dấu lỗi), `ui-fixes` (dblclick,
   sidebar, chevron…). Làm và kiểm tra được ngay trên máy này.
2. **Đưa `body-editor-ui` vào lõi** (`workspaceRuntime.js`, gọi `AEWEditor`) để bỏ hẳn các bộ theo dõi DOM của
   body editor. **Cần bạn build và chạy `tools/build_frontend.py`** để xác nhận.

# V66 — Phần 2, bước 2: tách phần còn lại của `app-fixes.js` theo tính năng

| File (`frontend/public/`) | Nội dung | Kích thước |
|---|---|---|
| `app-fixes.js` | chỉ còn **sửa lỗi giao diện chung**: một đường kẻ phân cách, chống autofill, icon Flow, nút Console, ảnh chụp UI tối đa mỗi 300 ms, **bộ theo dõi trang dùng chung** (`AEWAppFixes.onDomChange`), sidebar giữ vị trí, không bôi đen khi double-click, resize Engineering Center, lưu lần cuối khi F5 | **63 KB → 23 KB** |
| `aew-editor-core.js` (V65) | logic editor thuần (comment, lỗi JSON / XML, Beautify), có unit test | 21 KB |
| `body-editor-ui.js` | gắn logic editor vào trang: Ctrl+/ ở mọi editor code, gửi JSON / XML không kèm comment, màu comment, dán đè vùng chọn, đánh dấu lỗi đỏ JSON / XML | 18 KB |
| `discovery-base-url.js` | khối "API base URL" của API Discovery (`AEWDiscoveryBase`) | 5 KB |
| `snippet-live.js` | code snippet cập nhật khi sửa request | 2 KB |
| `license-banner.js` | banner chỉ-đọc khi hết hạn license / dùng thử, và lưu lại thay đổi sau khi nhập license | 3,5 KB |

- **Cách tách:**
  - Chuyển **nguyên văn** từng khối của `app-fixes.js` sang file mới bằng script.
  - Kiểm tra bằng máy: các khối chỉ dùng chung đúng một thứ của `app-fixes.js` là bộ theo dõi trang (`onDomChange`);
    giờ chúng gọi qua `AEWAppFixes.onDomChange`.
  - API `window.AEWAppFixes` giữ nguyên (lintBody, jsonError, xmlError, formatJsonc, cleanBody…): mỗi file tự gắn
    thêm phần của mình.
- **Thứ tự nạp** (cả `frontend/index.html` và bản đang chạy): `aew-shared` → `aew-editor-core` → … → `app-fixes` →
  `body-editor-ui` → `discovery-base-url` → `snippet-live` → `license-banner`.

## Kiểm thử — cả bộ, sau khi tách
- **106 test.** Các test của đúng những tính năng vừa tách đều **PASS**: app fixes, Enter giữ màu, dán, Ctrl+/, comment
  JSON, lint JSON, lint XML + filter, comment XML, base URL Discovery, snippet, license offline, help center.
- **`check_v67_expand_long_line`, `check_v69_ux` chập chờn ngay cả khi chạy riêng**: lần 1 PASS 7/7, 10/10; lần 2
  fail ở một kiểm tra **khác** mỗi lần. Đây là test nhạy thời gian, không liên quan tới việc tách.
  `tools/run_tests.py` giờ chạy lại riêng tối đa **2 lần** (`--retries`) trước khi kết luận FAIL.
- KNOWN 5 (như V64), SKIP 3 (cần bản build).

## Bước còn lại của phần 2
Đưa `body-editor-ui.js` vào lõi (`workspaceRuntime.js` gọi thẳng `AEWEditor` khi vẽ và khi gõ), để bỏ các bộ theo
dõi DOM của body editor. **Cần bạn build và chạy `py tools\build_frontend.py`** để xác nhận.
