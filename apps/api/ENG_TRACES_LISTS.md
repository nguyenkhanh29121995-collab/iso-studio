# Engineering Center — Trace explorer thành công cụ điều tra + phân trang cho các danh sách

Cần `npm run build`. **Bước 0** (chạy thử thật) vẫn do bạn làm: build, mở Traces / Error knowledge, báo lỗi nếu có.

## 1. Trace explorer
- **Chi tiết trace**: bấm một dòng để mở ngay bên dưới — tab Response (HTTP status, header, body đã format),
  Request (method, URL, header, body), Timing (thanh DNS / connect / TTFB / download theo từng hop).
  Request/response được **lưu kèm trace** khi gửi (đã che giá trị nhạy cảm như Authorization, Cookie, API key;
  body tối đa 16 KB request / 64 KB response). Console trước đây chỉ giữ 200 lượt gần nhất trong RAM.
  Trace tạo trước bản này không có phần này (hiện thông báo).
- **Hành động**: Open as request (mở tab mới; header bị che để trống và tắt, kèm ghi chú cần điền),
  Send again, Copy as cURL, và với trace lỗi: **Find in Error knowledge** (mở Error knowledge đã lọc theo URL).
- **Tìm & lọc** (server-side, tổng số theo đúng bộ lọc): chữ trong URL/tên/correlation ID, method, chậm hơn
  N ms, khoảng thời gian (15 phút / 1 giờ / 24 giờ / 7 ngày). Gõ tới đâu lọc tới đó (debounce).
- **Dọn dẹp**: "Clean up…" → xoá trace cũ hơn 7 / 30 ngày hoặc tất cả (có xác nhận; xoá cả span).

## 2. Phân trang dùng chung
- Backend `app/engineering/paging.py` (`keyset_page`): cursor theo thời gian + id, không lặp/không sót khi có dòng
  mới, có giới hạn `limit`. Gọi **không** có `limit/cursor` vẫn trả như cũ (tương thích).
- Áp dụng: **Error knowledge** (`?q=`, `?state=open|resolved`, tổng All/Open/Resolved), **Audit log**
  (`/api/audit?limit=`), **Queue events** (`/api/engineering/message-queues/events`).
- Giao diện: hook `engineering/paging.tsx` (`usePagedList` + `PagedFooter`). Error knowledge đã dùng: ô tìm, chip
  All/Open/Resolved có đếm, tự tải trang tiếp khi cuộn. Audit log và Queue events: **API đã sẵn**, giao diện chưa
  chuyển sang hook (bước tiếp theo).

## Test
`tests/check_eng_list_paging.py` (SQLite thật) 18/18: phân trang + tổng + tìm kiếm Error knowledge, audit,
queue events, cách ly theo user, tìm/lọc trace (URL, method, chậm hơn, since UTC so với giờ local), chi tiết trace
có request/response + timing, dọn trace cũ/tất cả kèm span. `check_eng_trace_paging.py` 8/8 vẫn qua.
