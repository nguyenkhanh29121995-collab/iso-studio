# Trace explorer — tải theo trang, cuộn xuống thì lấy tiếp

## Trước
`GET /api/engineering/traces` trả về tối đa 200 trace một lần; bộ lọc Errors/Completed và số đếm tính
trên số trace đã tải (nên số đếm sai khi có hơn 200 trace).

## Giờ
- **Backend** (`app/engineering/platform.py → _trace_page`): `?limit=` (mặc định 50, tối đa 200),
  `?cursor=` (keyset theo `started_at DESC, id DESC` — trace mới phát sinh giữa hai lần tải không làm lặp hay
  sót dòng), `?status=error|ok` lọc ở server, `counts` = tổng All / Errors / Completed của toàn bộ trace.
  Thêm index `(user_id, started_at, id)`.
- **Giao diện**: tải 50 trace đầu; khi cuối danh sách cuộn tới gần (IntersectionObserver, cách 240px) tự lấy
  trang tiếp. Dòng cuối hiện "Loading more traces…", "Load more" (dự phòng), lỗi + Retry, hoặc "End of traces",
  kèm "Showing N of M". Chip All/Errors/Completed đổi bộ lọc ở server và đếm đúng tổng thật. Đổi bộ lọc khi một
  trang đang tải dở: kết quả cũ bị bỏ qua.
- **Sidebar**: chuyển tab bên trong (health → traces…) giờ đổi luôn mục được tô ở sidebar (trước đây vẫn tô
  "Workspace health"). Áp dụng cho Operations và Git & Queues. Bấm lại mục đang chọn sẽ mở lại đúng tab đó.

## Test
`tests/check_eng_trace_paging.py` (SQLite thật, 130 trace): trang 50 + cursor, tổng theo trạng thái, đi hết các
trang không lặp/không sót khi có trace mới chen vào, mới nhất trước, lọc lỗi/hoàn thành ở server, không lẫn trace
của user khác, giới hạn limit. 8/8.
Cần `npm run build`.
