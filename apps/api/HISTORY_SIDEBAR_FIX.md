# History sidebar — thanh trên bị đè, thu gọn theo ngày khó dùng

## Nguyên nhân
- Thanh "History · Clear" là thanh **dính** (sticky) ở đầu danh sách. Theme Apple đặt nền của nó **trong suốt**
  (`background:none`) nên khi cuộn, các dòng chạy *xuyên qua* chữ "History" — đúng như ảnh của bạn. Lỗi do bản theme
  Apple của mình.
- Dòng ngày chỉ là một chữ nhỏ có mũi tên ▸ rất mờ, không dính khi cuộn, không có số lượng; mỗi lượt chạy collection
  lại có biểu tượng ▶ trông giống hệt mũi tên thu gọn → không phân biệt được đâu là nhóm, đâu là mục.

## Sửa
- Thanh "History" và các dòng ngày đều **dính và có nền đặc** trên cả 20 theme; dòng ngày dính ngay dưới thanh History,
  ngày mới trượt lên che ngày cũ.
- Dòng ngày là một nút thu gọn thật: mũi tên xoay ▶/▼, **số mục** của ngày, số **lượt lỗi** (đỏ), bấm hoặc
  Enter/Space để mở/đóng, có `aria-expanded`; trạng thái được lưu.
- Thêm **Collapse all / Expand all** cạnh Clear.
- Lượt chạy collection có nhãn **RUN** thay cho ▶; kết quả `ok/total` thành nhãn xanh/đỏ; request gửi lẻ giữ method và
  status.

## Test
`tests/check_history_sidebar.py` (runtime hiện tại, dev harness): trên **20 theme**, khi cuộn — thanh History và dòng ngày
đang dính đều có nền đặc và nằm trên cùng (không bị nhìn xuyên); bấm thu gọn một ngày → ẩn đúng 6 mục, `aria-expanded`
= false, mũi tên không xoay; Enter mở lại; Collapse all / Expand all; không còn ▶; mọi lượt chạy có nhãn RUN. 0 lỗi.
Cần `npm run build`.
