# Flow debugger v2 + Flow Studio

Cần `npm run build` (runtime + CSS đổi). Ảnh: `docs/screenshots/flow-debugger-v2.png`.

## Phần bạn báo
- **F9**: trước đây chỉ chạy khi đã *click chọn* một bước, và không có phản hồi nếu chưa chọn. Giờ F9 áp dụng cho
  bước **đang rê chuột lên** (hoặc bước đang chọn); không có bước nào thì hiện hướng dẫn. Mỗi bước có **chấm breakpoint**
  ở đầu thẻ (hiện khi rê chuột, đỏ khi bật) — bấm là bật/tắt, không cần nhớ phím.
- **Previous response / Response**: JSON được **format và tô màu** key / chuỗi / số / true-false / null (cả tab Request,
  History, Watch).
- **Panel debug**: **kéo** bằng thanh tiêu đề tới bất kỳ đâu, **kéo giãn** từ góc dưới phải, vị trí + kích thước được
  **nhớ** (double-click tiêu đề để đặt lại), luôn giữ trong màn hình.
- **Flow Studio**: lớp phủ React Flow cũ chỉ di chuyển ô, không chạy/debug được, và nút Save của nó **ghi lại graph
  chỉ còn id/x/y/edges — làm mất cấu hình bước** (saveAs, env override, điều kiện…). Đã bỏ. "⤢ Studio" giờ là chế độ
  **toàn màn hình của canvas thật**: kéo thả tự do, nối dây, thêm block, ghi chú, minimap, Run, Debug và panel debug đều
  dùng được; vị trí kéo được lưu. Esc để thoát.
- **Nút Save (💾) lệch**: ô chọn environment (được đổi thành dropdown lúc chạy) và nút 💾 bị kích thước field của theme
  (36px) đẩy tràn ra ngoài thẻ. Giờ cả hai 26px, căn giữa, nằm trong thẻ trên mọi theme.

## Phần mình đề xuất (đã làm)
- **Break on error**: dừng **sau** bước lỗi (HTTP ≥ 400 / lỗi mạng), mở sẵn tab Response của chính bước đó.
- **Breakpoint có điều kiện**: menu ⋮ của bước → "Breakpoint condition / logpoint…", biểu thức JS dùng `vars`, `status`,
  `json`, `body`, `res` (của response trước đó), ví dụ `json.order.id == 42`. Lý do dừng hiện trên panel.
- **Logpoint**: ghi `order ${json.order.id} → {{token}}` mà không dừng (hiện toast, lưu trong danh sách log).
  Chấm trên thẻ: tròn = breakpoint, ◆ = có điều kiện, ◇ = logpoint.
- **Sửa request trước khi gửi** (tab Request): method, URL, header, body — áp dụng **một lần** cho lần gửi này, request đã
  lưu không bị đổi.
- **Giả lập response** (tab Mock): trả status + body tự nhập thay vì gọi API — thử nhánh Fail không cần backend lỗi.
- **Watch**: ghim biểu thức (lưu lại), tính ở mỗi lần dừng. **Biến đổi so với lần dừng trước** được tô (● đổi, + mới).
- **History**: mọi request đã chạy trong lượt (status, thời gian, body JSON có màu, đánh dấu mocked).
- Hiện số **nhánh song song đang chờ**.

## Chưa làm
Chạy lại từ một bước trong History; dừng ở node điều kiện / delay / script; xuất báo cáo debug.

## Test
- `tests/check_flow_debugger_ui.py` — **21/21** trên runtime hiện tại (app server thật + Chromium): F9 khi rê chuột, chấm
  breakpoint, Debug dừng, kéo/giãn/nhớ panel, override (và request đã lưu không đổi), break on error, JSON có màu, mock,
  điều kiện sai không dừng / đúng thì dừng kèm lý do, logpoint, Studio toàn màn hình, kéo node và **được lưu**, Esc, nút
  💾 nằm trong thẻ trên 6 theme, không lỗi JS.
- `tests/js/flowDebugger.test.mjs` — 9 unit test (điều kiện, logpoint, break on error, mock, JSON highlight…).
- **Mới: dev harness** (`tools/devharness/`, `tests/_harness.py`): đóng gói runtime hiện tại bằng esbuild và chạy trên
  khung React đã build, để test giao diện chạy được **trước** khi `npm run build`. Trước đây mọi thay đổi runtime chỉ được
  kiểm tra sau khi bạn build.
