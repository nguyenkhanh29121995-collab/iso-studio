# V12 — Compare responses: Body hiển thị song song trái/phải

## Trước đây

- **Body là văn bản thường:** hiện dạng unified, các dòng `−` và `+` xếp chồng trên/dưới trong cùng một cột.
- **Body là JSON:** mỗi path một dòng kiểu `~~before~~ → after`.
- Không có số dòng và không thấy ngữ cảnh xung quanh, nên khó biết dòng nào thuộc bên nào.

## Bây giờ (`frontend/public/response-compare.js`)

Runtime (cả source lẫn `index-v71.js`) chuyển phần Body sang `AEWCompare.body(...)`. Status và Headers giữ nguyên.

**Side by side (mặc định)**
- Base nằm bên trái, Compare bên phải. Body được format (JSON tự pretty-print), mỗi bên có số dòng riêng.
- Các hàng được căn thẳng hàng:
  - Dòng chỉ có ở một bên thì bên kia để ô trống có vạch chéo.
  - Dòng thay đổi được ghép đúng với dòng tương ứng: cùng key JSON, hoặc dòng văn bản giống nhất.
  - Một field JSON bị xoá không bao giờ bị ghép cạnh một field khác.
- Chỉ phần ký tự khác nhau được tô đỏ/xanh.
- Đoạn không đổi được thu gọn, chừa 3 dòng ngữ cảnh. Bấm "⋯ N unchanged lines — show" để mở ra.
- Header cột dính khi cuộn; dòng dài tự xuống dòng trong cột của nó.

**Thanh công cụ**
- Số dòng `+thêm −xoá ~đổi`.
- **Sort keys:** bỏ qua thứ tự key JSON.
- **Show full body:** hiện toàn bộ body, không thu gọn.
- Nút ↑ / ↓, hoặc phím `n` / `p`, để nhảy giữa các thay đổi.

**Changed fields (chỉ với JSON):** bảng 4 cột: dấu thay đổi | Path | Base | Compare.

**Swap** đổi chỗ hai cột.

**Thuật toán:** cắt phần đầu/cuối giống nhau, rồi chạy Myers diff O((N+M)·D).
- 50.000 dòng gần như giống nhau xử lý trong khoảng 25 ms.
- Hai body khác nhau hoàn toàn được giới hạn D ≤ 2000, nên không treo trình duyệt.

## Kiểm thử

- **Fuzz test bằng Node, 3000 ca ngẫu nhiên.** Kiểm tra:
  - diff tối thiểu (bằng LCS);
  - thứ tự dòng hai bên được giữ nguyên sau khi căn hàng.
- **`tests/check_response_compare.py`** (Playwright, trên `frontend-dist` thật). Kiểm tra:
  - header cột Base/Compare;
  - `"ACTIVE"` và `"SUSPENDED"` nằm cùng hàng, chỉ phần chữ khác nhau được tô;
  - field bị xoá để ô trống bên phải, field mới nằm bên phải;
  - số dòng có ở cả hai bên, mở đoạn thu gọn được, nút điều hướng chạy đúng;
  - Show full body, Sort keys, chế độ Changed fields và Swap hoạt động đúng;
  - body văn bản thường cũng hiện song song (`row 7` | `row seven`, dòng bị xoá chỉ ở bên trái);
  - không có lỗi JavaScript.

## Tự động beautify Body (bổ sung)

**Trước đây:** chỉ JSON hợp lệ mới được format. Các trường hợp sau vẫn hiện thành một dòng rất dài:
- JSON bị cắt giữa chừng, do giới hạn preview hoặc vì History chỉ lưu 200.000 ký tự đầu của response;
- JSON có BOM hoặc tiền tố XSSI (`)]}'`, `while(1);`);
- JSON bị encode hai lần (JSON nằm trong một chuỗi);
- NDJSON;
- XML/SOAP và HTML.

**Bây giờ:**
- **JSON hợp lệ:** bỏ BOM và tiền tố XSSI, giải mã JSON nằm trong chuỗi, rồi format bằng `JSON.stringify(v, null, 2)`.
  Có thể bật **Sort keys**.
- **JSON không hợp lệ hoặc bị cắt:** thụt lề theo từng token, không cần parse. Với JSON hợp lệ, kết quả giống hệt
  `JSON.stringify`. Nhờ vậy phần đầu giống nhau của hai bên vẫn khớp từng dòng, và tiêu đề cột cảnh báo
  "Not valid JSON (possibly truncated)".
- **NDJSON:** format từng giá trị JSON.
- **XML/SOAP và HTML:** thụt lề theo thẻ.
  - Thẻ chỉ chứa đoạn chữ ngắn giữ trên một dòng.
  - Nội dung `script`, `style`, `pre` giữ nguyên.
- Tiêu đề mỗi cột hiện định dạng nhận ra được: JSON, NDJSON, XML, HTML, Text.
- Nút **Pretty / Raw** để xem body đúng như đã nhận.

**Kiểm thử:**
- Unit test bằng Node cho từng định dạng, gồm cả kiểm tra JSON bị cắt được format giống `JSON.stringify` trên phần còn lại.
- `tests/check_response_compare.py` kiểm tra thêm:
  - JSON rút gọn có BOM so với chính nó bị cắt một nửa: cả hai bên đều được format, phần chung khớp nhau,
    và bên bị cắt có cảnh báo;
  - nút Raw hiện đúng body gốc;
  - XML/SOAP được thụt lề, và dòng `<Code>00</Code>` nằm cùng hàng với `<Code>01</Code>`.

## Base không hiển thị request (sửa)

**Nguyên nhân.** Nút ⇄ trong History mở so sánh `history:<id>` với `current`. Danh sách chọn của hộp thoại
chỉ dựng từ `state.history`: bản build lấy 30 dòng mới nhất, source lấy 40.

Từ khi History tải theo trang, bạn có thể so sánh **bất kỳ** dòng nào, kể cả dòng cũ hơn 30/40 dòng mới nhất.
Dòng đó không có trong danh sách, nên ô Base hiện "Pick a response…" thay vì request đã chọn, dù phần body
vẫn được so sánh đúng.

**Sửa (source và `index-v71.js`).**
- Bộ đọc response trả thêm `method`, `url`, `at`. Response hiện tại trả thêm `current`.
- Bên nào đang được chọn mà không có trong danh sách thì được thêm vào, mô tả theo response đã tải. Ô Base hiện
  đúng `GET https://… · 7s ago`.
- Tiêu đề cột Base / Compare của bảng body hiện thêm dòng request: method + URL + thời điểm, hoặc
  "Current response".

**Kiểm thử.**
- `tests/check_response_compare.py` thêm 40 request mới hơn, để dòng được so sánh nằm ngoài 30 dòng mới nhất.
- Test kiểm tra ô Base hiện `loan/42?v=1`, và hai cột hiện `GET https://api.example.test/loan/42?v=1` và
  `Current response`.
- Đã thử bỏ phần sửa: test fail với `Pick a response…`. Khôi phục phần sửa thì test pass.
