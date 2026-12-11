# V64 — Phần 1: bộ test cho kết quả đáng tin

## Trước
- 16 test fail sẵn, lẫn vào nhau nên không phân biệt được lỗi mới với lỗi cũ.
- Chạy song song thì fail ngẫu nhiên; chạy lần lượt mất ~40 phút.

## Công cụ chạy test mới: `tools/run_tests.py`
```
py tools\run_tests.py              # cả bộ, 4 test cùng lúc (~16 phút trên máy test)
py tools\run_tests.py response     # chỉ các test có chữ "response" trong tên
py tools\run_tests.py -j 2         # máy yếu hơn
```
- Mỗi `check_*.py` vốn tự dựng server riêng (cổng trống, dữ liệu tạm), nên **chạy song song an toàn**.
- Test nào fail khi chạy song song thì được **chạy lại riêng một lần** để phân loại:

| Kết quả | Nghĩa |
|---|---|
| **PASS** | đạt |
| **FLAKY** | fail khi chạy song song, đạt khi chạy riêng → nhạy thời gian, không phải lỗi app (vẫn hiện để theo dõi) |
| **FAIL** | fail cả hai lần → **lỗi thật**, mã thoát 1 |
| **KNOWN** | test fail sẵn từ trước, có ghi trong `tests/known_issues.txt` kèm lý do và việc cần làm; vẫn chạy, và báo ngay khi nó pass trở lại |
| **SKIP** | test kiểm tra "dist là bản build mới" (`tests/requires_build.txt`) khi `frontend-dist` chưa phải bản build |

- Chạy unit test JavaScript (`tests/js`) trước.
- Ghi **`test-report.md`** (bảng dễ đọc) và **`test-report.xml`** (JUnit, cho CI).
- `tools/build_frontend.py` (chạy không có `--quick`) giờ dùng công cụ này sau khi build.

## Phân loại 16 test fail sẵn
| Test | Nguyên nhân | Xử lý |
|---|---|---|
| `check_v43_startup` | 3 script mới (aew-shared, response-tree, response-virtual) chưa `defer`; test coi khai báo theme `type="aew/lazy"` là script | **Sửa:** thêm `defer` (khởi động không bị chặn); test bỏ qua khai báo lazy → **PASS** |
| `check_v44_response_tools_splitter` | test chờ `savedResPanel{flex:0 0 auto`, nhưng V95 đã cố ý đổi thành `0 1 auto` + giới hạn chiều cao; source index còn key `?v=` viết tay | **Sửa:** test chấp nhận `0 [01] auto`; bỏ key viết tay trong `frontend/index.html` (bước build tự gắn hash) |
| `check_v50_schema_tools` | ghi cứng `/usr/bin/chromium` | **Sửa:** dùng Chromium của Playwright khi không có → **PASS** (11/11) |
| `check_server`, `check_app_fixes`, `check_body_mode_no_jump`, `check_console_panel_themes`, `check_collection_tab`, `check_ct_tabs_scroll` | không có lỗi khi chạy đúng cách (cách đánh giá cũ đọc nhầm dòng cuối, hoặc fail do chạy song song) | **PASS** |
| `check_jsonc_body`, `check_v38_ui`, `check_v44_large_response`, `check_v67_expand_long_line`, `check_v69_ux` | chỉ fail khi máy bận | **FLAKY** |
| `check_v37_build_integrity`, `check_v95_build_pipeline`, `check_v44_response_tools_splitter` (phần dist) | dist hiện là bản vá tay, chưa build | **SKIP** ở đây; chạy đầy đủ sau `tools/build_frontend.py` |
| `check_v41_response_tools` | lần Send thứ hai ở bước kiểm tra schema: nút Send không bấm lại được | **KNOWN**, cần dựng lại trên trình duyệt thật |
| `check_v52_theme_orbit`, `check_v60_sky_performance` | các kiểm tra hiệu ứng / animation của theme Orbit trong Chromium chạy ngầm | **KNOWN**, cần xem trên trình duyệt desktop |
| `check_v65_ui_details` | Pretty / Tree / Raw / Preview phải cuộn trong khung code, thanh công cụ đứng yên | **KNOWN**, nhiều khả năng là lỗi thật |
| `check_visual_regression` | ảnh mẫu khác (font / bộ vẽ của máy) | **KNOWN**, tạo lại ảnh mẫu trên máy dùng thật |

## Kết quả chạy cả bộ (máy test, dist chưa build)
**106 test · 16 phút · FAIL 0** · PASS 93 · FLAKY 5 · KNOWN 5 · SKIP 3 → xem `test-report.md`.

Từ giờ, một dòng **FAIL** trong báo cáo là lỗi mới thật sự.

# V75 — Hai test "KNOWN" đã có kết luận

Để kiểm tra, mình chạy các test trên bản sao, trong đó các helper script là **bản trong source** (như sau khi build),
không phải bản cũ trong dist vá tay.

## `check_v65_ui_details` — không phải lỗi app (đã sửa test)
- **Thông báo lỗi 4xx / 5xx** ("400 · Bad request — …"): chỉ có trong `ui-polish.js` **bản source**. Dist vá tay đang
  chạy bản cũ chưa có tính năng này.
- **Ba kiểm tra fail vì test đo quá sớm:**
  - đổi view (Pretty / Tree / Raw / Preview) là vẽ lại panel, test đo sau đúng 300 ms;
  - khung code cuộn **mượt** nên sau 200 ms chưa kịp cuộn;
  - thông báo lỗi còn đang hiện dần.
- **Sửa test:** chờ đúng điều kiện (tối đa 2 s) thay cho khoảng chờ cố định → **6/6 PASS ba lần liên tiếp** với bản
  source.
- Chuyển sang `tests/requires_build.txt`.

## `check_v41_response_tools` — lỗi thật trong source (đã sửa)
- **Triệu chứng:** request đã lưu **request-body schema** thì `request-pro-next.js` (bản source) kiểm tra body trước
  khi Send cho **mọi** request, kể cả **GET không có body**. Kết quả là hiện hộp "Request validation failed" và
  **không gửi được**. Đây là lý do test không bấm được Send lần nữa.
- **Sửa:** chỉ kiểm tra khi request thật sự gửi **body JSON** (raw, json, không rỗng). GET / body rỗng / body không
  phải JSON thì gửi bình thường.
- **Với bản source: 12/12 PASS.** Chuyển sang `tests/requires_build.txt`, vì dist vá tay có bản cũ.

## Còn lại trong `known_issues.txt`
- `check_v52_theme_orbit`, `check_v60_sky_performance`: hiệu ứng / animation của theme Orbit.
- `check_visual_regression`: ảnh mẫu khác do font / bộ vẽ của máy.
- Cả ba cần xem trên trình duyệt thật.
