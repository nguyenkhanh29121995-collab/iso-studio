# Engineering Center — phân biệt rõ trạng thái (completed / error / cảnh báo / đang chạy)

## Trước
Trạng thái chỉ là chữ cùng màu với phần còn lại ("request · completed · 120 ms"), nên trace lỗi và
trace thành công trông giống nhau; tương tự ở run bị gián đoạn, snapshot debugger, sự kiện queue,
network timeline, thành viên, comment.

## Giờ
- Một bộ quy tắc chung (`engineering/status.ts` → `statusTone`): thành công = **xanh lá**, lỗi = **đỏ**,
  cần chú ý = **hổ phách**, đang chạy = **xanh dương**, còn lại trung tính. Mã HTTP: 2xx/3xx xanh, 4xx/5xx
  và 0 (không có response) đỏ.
- `StatusBadge`: nhãn tròn có chấm màu + chữ; dòng trong danh sách có **viền trái màu + nền nhạt** theo
  trạng thái, icon đổi màu theo dòng.
- Áp dụng: Operations → **Traces** (badge trạng thái + badge `HTTP 200/500`, **bộ lọc All / Errors /
  Completed** có đếm số), **Error knowledge** (Open/Resolved), **Workspace health** (error/warning/ignored),
  **Workflow debugger** (run gián đoạn, snapshot before/after/error), Integrations → **Queues** (sự kiện),
  Debug → **Network timeline**, Team → **Members** và **Comments** (Resolved).

## Test
- `tests/js/statusTone.test.mjs`: completed và error luôn khác tone; cảnh báo, đang chạy, trung tính.
  Chạy thẳng file `.ts` bằng Node 22 (type stripping) — CI dùng Node 22.
- `tests/check_eng_status_colors.py` (Playwright, 18 theme): chữ trên mọi badge ≥ 4.5:1, badge completed
  **thực sự xanh lá** và error **thực sự đỏ** (kiểm tra hue), dòng lỗi và dòng thành công có viền khác nhau,
  chip lọc đọc được. Kết quả: 0 lỗi. Parity form control vẫn 0 khác biệt; tương phản syntax 0 lỗi.
Cần `npm run build`.
