# Body mode: bấm radio không còn làm giao diện nhảy

## Nguyên nhân (đo trên app thật)
1. **Nhảy dọc (mọi theme):** chọn `raw` thì cùng hàng xuất hiện ô chọn ngôn ngữ, Beautify và Editor/Table/Preview
   (cao ~36px) cạnh các radio 14px → hàng cao thêm **22px** (29,5 → 51,5px): radio tụt xuống 11px và toàn bộ editor
   bên dưới bị đẩy xuống; bấm lại none/form-data thì co về.
2. **Nhảy ngang (Chibi):** nhãn của radio đang chọn được in **đậm** → nhãn rộng ra, các radio phía sau dịch 2–9px.

## Sửa
- `workspace.css`: hàng Body mode luôn giữ chiều cao của trường hợp `raw` (`min-height:52px`, căn giữa), nên radio và
  nội dung bên dưới đứng yên dù chọn chế độ nào.
- `theme-chibi.js`: nhãn đang chọn chỉ đổi màu, không đổi độ đậm.

## Test
`tests/check_body_mode_no_jump.py` (app thật, Chromium): bấm lần lượt none → form-data → urlencoded → raw → none →
raw → urlencoded trên dark, light, orbit, chibi, apple, apple-dark; kiểm tra vị trí từng radio, chiều cao hàng và vị
trí editor không đổi. 0 lỗi (test đã bắt được lỗi nhảy ngang của Chibi trong lần chạy đầu).
Cần `npm run build` (sửa `workspace.css`).
