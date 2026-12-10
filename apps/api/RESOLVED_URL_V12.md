# V12 — Dòng URL đã resolve (`→ https://…`) không còn khoảng trống

**Nguyên nhân.** Giá trị của biến `{{…}}` trên dòng `→` được hiển thị trong một ô nhập có thể sửa trực tiếp,
và ô này luôn rộng cố định **180px**:
- giá trị ngắn hơn 180px để lại một khoảng trống lớn trước phần path, như `https://…vn/   uw/i/v1/…`;
- giá trị dài hơn thì bị cắt.

**Sửa (source + `index-v71.js` + CSS).**
- Ô nhập có độ rộng theo đúng giá trị: `calc((số ký tự + 1)ch + 10px)` (font monospace). Ô không rộng quá
  dòng, và tự co giãn khi bạn sửa giá trị ngay trên dòng `→`.
- Lề và padding được thu nhỏ (`margin 0 1px`, `padding 1px 4px`), nên base và path liền nhau như một URL.
- `index.html` thêm `?v=` cho file CSS, vì `/assets/` được cache "immutable" một năm.

**Kiểm thử.** `tests/check_resolved_url.py` kiểm tra:
- với `{{host}}` = `https://uat-los-uw.sfinance.com.vn/`: ô không bị cắt, và phần thừa sau giá trị < 24px;
- giá trị ngắn không còn khoảng trống 180px;
- gõ thêm thì ô tự rộng ra.

## Lần 2: thu nhỏ thêm khoảng cách

Khoảng trống còn đó vì `ui-polish.js` (chỉ nạp trong app thật) tự tính lại độ rộng của ô và ghi đè bằng
`!important`:
- Nó đo chữ bằng canvas **trước khi** font JetBrains Mono tải xong, nên số đo theo font dự phòng rộng hơn.
  Ô bị rộng thừa và không được đo lại.
- Độ rộng tối thiểu 48px.
- Có thêm `gap:2px` giữa ô và phần path.

Đã sửa:
- `ui-polish.js` (`public` và `dist`) tính độ rộng bằng `ch`. Đơn vị này tự theo font trình duyệt đang hiển thị,
  kể cả khi web font tải xong sau đó.
- Bỏ mức tối thiểu 48px. `gap` = 0.
- Padding của ô còn `0 1px`, viền trong suốt (chỉ hiện khi hover/focus).
- Khoảng còn lại giữa ký tự cuối của biến và đầu path là khoảng 3px.

Test: phần thừa sau giá trị < 6px; khoảng cách từ ô tới path trong khoảng -1 đến 3px; giá trị ngắn không còn bị
kéo rộng 48px.

# History sidebar: nút "⋯" của ngày (sửa)

Sau khi bấm thu gọn một ngày, header vẫn giữ focus, nên nút "⋯" (hiện bằng `:focus-within`) cứ hiển thị và
chen vào hàng flex, đẩy "1 failed" và số đếm lệch sang trái. Dòng request có lỗi tương tự: bấm xong thì status
bị ẩn.

Đã sửa:
- Nút "⋯" giờ nằm đè lên mép phải (absolute) nên không đẩy chữ, và chỉ hiện khi hover, focus bằng bàn phím
  (`:focus-visible`) hoặc khi menu đang mở.
- Dòng request: nút thao tác thay chỗ status chỉ khi hover hoặc focus bằng bàn phím.

Test (`check_history_pro_ui.py`): sau khi thu gọn và đưa chuột ra ngoài, nút "⋯" ẩn; khi hover, vị trí tên ngày,
"failed" và số đếm không xê dịch.
