# V84 — Sửa theo báo cáo build đầu tiên trên Windows (34 FAIL)

**Kết luận chung:** `tsc -b` và `vite build` đều qua, nên **source build được**.

**Mới: `tools/devbuild/build_local.py`.** Build gần giống thật bằng esbuild sẵn trên máy, không cần mạng; các package
còn thiếu được thay bằng bản giả lập (`tools/devbuild/shims`). Nhờ vậy dựng lại được các lỗi của bản build và kiểm
lại sau khi sửa. Chỉ dùng để kiểm tra, **không dùng để phát hành**.

## 1. Lỗi do môi trường Windows — đã sửa test
- **`WinError 32`:** Windows không cho xoá file đang mở → 88 test dọn thư mục tạm với `ignore_cleanup_errors=True`.
- **`WinError 193`:** dev harness gọi `node_modules/.bin/esbuild` (script POSIX) → trên Windows dùng `esbuild.cmd` /
  `@esbuild/win32-*/esbuild.exe`.
- **`check_curl_snippet` và unit test:** `bash` chỉ là trình khởi động WSL chưa cài Linux → kiểm tra bash **chạy được**
  không (`echo ok`), nếu không thì bỏ qua.

## 2. Test viết theo dist vá tay — đã sửa test
- **Lõi app là chunk riêng:** bản build đặt lõi vào `assets/workspaceRuntime-*.js`, nên các kiểm tra code giờ đọc
  **mọi** file JS của bản build (`tests/_bundle.py: all_bundles_text`): v35, v43, v44, v51, v91, v92, P0–P7.
- **Script phụ bị nén:**
  - kiểm tra "cách viết code" đọc **bản source** (v37, v42, v43);
  - "giống hệt bản source" chấp nhận bản nén khi `aew-build.json` khớp mã nội dung của source (v37, v45);
  - key `?v=` lấy theo source (v95);
  - tên hàm chỉ kiểm tra ở source (v44).
- **v40:** tìm chunk Monaco và hàm vẽ gốc theo cấu trúc, không theo tên rút gọn của một lần build.
- **v38:** chấp nhận tab Settings của bản build (`.ws-settings-tabs`).
- **v91 / v92 / v43:** kiểm tra "dist đã vá" chỉ áp cho dist vá tay; bản build thì kiểm tra source.

## 3. Lỗi thật của app khi build từ source — đã sửa
- **Body bị ghi đè:** mỗi lần vẽ lại, `flushBodyEditorOwner()` chép nội dung **đang hiện** trong editor vào dữ liệu
  request. Thay đổi do code (Beautify, import cURL, script, test…) bị ghi đè bằng nội dung cũ.
  - **Sửa:** ghi nhớ nội dung editor được điền; nếu dữ liệu đã đổi sau đó thì dữ liệu thắng.
  - (`check_body_enter_color`.)
- **JSON có comment bị chặn khi Send:** "Request body is not valid JSON" vì kiểm tra chặt **trước** khi bỏ comment.
  - **Sửa:** kiểm tra sau `AEWShared.cleanBody`, giống hệt nội dung thật sự được gửi.
  - (`check_code_comments`.)
- **Mất phần nhập license offline:** bản build có Workspace settings riêng nên phần nhập offline (V43: file / dán /
  Copy device ID) bị tắt.
  - **Sửa:** phần này được thêm vào tab License của Settings.
  - (`check_license_offline`.)

## Kết quả trên bản build cục bộ
Sau khi sửa, các test sau **PASS**: `body_enter_color`, `code_comments`, `contracts_view`, `license_offline`,
`v35`, `v37`, `v42`, `v44_response_tools_splitter`, `v45`, `v51_vault`, `v91`, `v92`, `p0_p7`.

## Còn lại (cần xem tiếp)
- **`check_debugger_view`:** request gửi mới không hiện trong danh sách khi panel đang mở.
- **`check_v43_startup`:** "response lớn được lưu dạng cắt bớt, không lỗi quota".
- **`check_v38_ui`:** các tab Storage / Data Safety / License / Diagnostics của bản build.
- **`check_v40_error_boundary`:** cách nạp lazy của bản build.
- **`check_v41_response_tools`:** editor của Engineering Center đổi theme theo app. Cần Monaco thật; bản build cục bộ
  dùng bản giả lập.
- **`radio_geometry`, `runner_console`:** PASS trên máy này; trên Windows cần xem log lần chạy tới.

# V85 — Lần build thứ hai trên Windows: 34 → 9 FAIL

| Lỗi | Nguyên nhân | Trạng thái |
|---|---|---|
| `check_contracts_view`, `check_v38_ui` (Code Laboratory / Engineering Center không có Monaco) | Bản build **đóng gói Monaco** (`frontend-dist/monaco`), nên chặn CDN không còn giả lập được "mất mạng"; editor là Monaco thật, không có ô textarea | **Sửa test:** chặn cả `/monaco/**` |
| `check_debugger_view` | Request gửi mới không hiện trong danh sách khi panel đang mở (dựng lại được trên bản build cục bộ) | đang tìm nguyên nhân |
| `check_v70_p4` | Dán lệnh cURL vào thanh URL: request được nhập **vào tab hiện tại** thay vì mở tab nháp mới | lỗi thật, cần sửa |
| `check_runner_console` | Run không có `started_at` / `finished_at` (chỉ trên Windows) | cần xem server log |
| `check_history_pro_api` | Server đóng kết nối giữa chừng khi gửi liên tiếp (lần này mới bị) | có thể chập chờn, xem lại lần tới |
| `check_v40_error_boundary` | Kiểm tra cách nạp lazy / Retry sau lỗi tải chunk | cần xem |
| `check_v41_response_tools` | Editor Engineering Center đổi theme theo app (Monaco thật) | cần xem |
| `check_radio_geometry` | 1 lệch hình học radio ở 1 theme / mức zoom | cần xem log chi tiết |
