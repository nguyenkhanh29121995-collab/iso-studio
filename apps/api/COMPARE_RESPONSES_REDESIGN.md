# History ▸ Compare responses — thiết kế lại

## Vấn đề
- Hộp thoại cố định **1120×760px** dù nội dung ít → quá to; ở Orbit/Chibi phần đầu còn bị thanh trên che.
- Hai ô chọn là `<select>` với nhãn dài kiểu `GET https://…/rất-dài · 3m ago` nằm trong `<label>Left …</label>` →
  lệch hàng; thu nhỏ cửa sổ thì nhãn **xuống dòng**, hai ô cao thấp khác nhau.
- Diff body là một danh sách dòng dài, giá trị dài kéo giãn cả hộp thoại.

## Mới
- Hộp thoại **co theo nội dung** (rộng tối đa 980px, cao tối đa 86% màn hình), nằm **trên** thanh trên ở mọi theme.
- Tiêu đề kèm **tóm tắt thay đổi**: `Status 200 → 500`, `Headers ~3`, `Body +1 ~3`.
- Hai thẻ **Base** ⇄ **Compare with** trên một lưới cố định: chip method, tên + đường dẫn (cắt bằng "…", không xuống
  dòng), badge status màu; dưới là `status · kích thước · số header`. Dưới 720px hai thẻ xếp dọc, nút đổi chiều xoay dọc.
- Bộ chọn mới thay `<select>`: danh sách **nhóm theo nguồn** (This request / Saved examples / History), mỗi dòng có method,
  đường dẫn, status, "3m ago"; có **ô tìm** (method, path, status); điều khiển bằng ↑ ↓ Enter Esc.
- Header và Body hiển thị dạng **bảng 3 cột** Path | Base | Compare: ô bị xoá nền đỏ nhạt, ô thêm/đổi nền xanh nhạt, giá
  trị JSON có màu, giá trị dài **gói trong ô** (tối đa 4 dòng, rê chuột xem đủ), bấm path để copy JSONPath; tuỳ chọn
  "Show unchanged".

## Test
`tests/check_compare_responses_ui.py` — 11/11 trên runtime hiện tại (dev harness): kích thước hộp thoại; hai bộ chọn cùng
hàng, cùng chiều cao, chữ một dòng ở **4 theme × 1440 / 1024 / 760px**; xếp dọc dưới 720px; bảng diff không tràn ngang;
tóm tắt; danh sách nhóm + tìm kiếm; chọn → so sánh lại; đổi chiều; giá trị dài bị giới hạn trong ô; không lỗi JS.
Cần `npm run build`.
