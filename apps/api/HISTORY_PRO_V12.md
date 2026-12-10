# V12 — History kiểu Postman (tải theo trang, tìm kiếm, chọn nhiều)

Giao diện giữ nguyên các class hiện có (`hist-head`, `hist-day`, `hist-count`, `hist-fails`, `hist-item`,
`hist-score`, nhãn `RUN`, nút ⇄ compare). Vì vậy mọi theme vẫn nhìn như cũ. Phần mới là ô tìm kiếm cố định
dưới tiêu đề, bộ lọc, thanh chọn nhiều và trạng thái tải.

## Nguyên nhân gốc (trước V12)

- **Mất dòng khi phân trang.** `created_at` chỉ chính xác đến giây, cursor lại là `created_at < before`.
  Runner ghi hàng chục request trong cùng một giây, nên các dòng trùng giây ở ranh giới trang bị bỏ qua.
- **`/api/history?limit=500` luôn trả `hasMore=false`.** `limit+1` bị kẹp về 500.
- **Mỗi lần tải thêm trang đều vẽ lại cả app.** `aew-runtime-v8.js` nối trang vào `state.history` rồi gọi
  `renderAll()`. Sidebar dựng lại toàn bộ danh sách (O(n)), cộng thêm observer theo dõi cả document và polling.
- **Collection runs không phân trang.** Chỉ lấy 200 runs mới nhất rồi trộn vào. Số đếm theo ngày chỉ tính
  phần đã tải.
- **Không có** tìm kiếm, lọc, chọn nhiều, xoá ngày, Save to collection, bàn phím. Mỗi lần bấm lại mở thêm tab.

## Backend (`app/_legacy.py`)

| Endpoint | Mô tả |
|---|---|
| `GET /api/history/days?q&method&status&kind` | Danh sách ngày, kèm `total`, `failed`, `requests`, `runs` thật (tối đa 400 ngày). |
| `GET /api/history/timeline?day&limit&cursor&q&method&status&kind` | Request và runs chung một dòng thời gian. Dùng keyset cursor `(created_at, id)`, mặc định 50 dòng, tối đa 200. |
| `POST /api/history/bulk-delete` | Nhận `{ids, runIds}` hoặc `{day, filter}`, xoá theo user. |

Các thay đổi khác:

- `status` nhận các giá trị `2xx`, `3xx`, `4xx`, `5xx`, `ok`, `failed`. `kind` nhận `all`, `send`, `run`.
- Tìm kiếm dùng `LIKE … ESCAPE '!'`, nên `%` và `_` được hiểu là ký tự thường.
- `created_at` của history được lưu đến micro giây, nên các request ghi dồn dập vẫn đúng thứ tự.
- Sửa lỗi `hasMore` của `/api/history` khi `limit=500`.

## Frontend (`frontend/public/history-pro.js`, đã copy sang `frontend-dist/`)

**Cách gắn vào app**

- `renderSidebar()` (source và `index-v71.js`) gọi `AEWHistoryPro.mount(el)`. DOM của panel chỉ dựng một lần,
  sau đó chỉ gắn lại. Vị trí cuộn được giữ nguyên.
- Nếu bundle chưa có hook này, script tự thay markup cũ qua một observer chỉ theo dõi `#sideBody`.

**Tải theo trang**

- Header của mọi ngày hiện ngay, kèm số đếm thật.
- Dòng của từng ngày được tải 50 dòng một lần khi sentinel cuối ngày vào gần viewport (`IntersectionObserver`).
- Các ngày được tải đúng thứ tự thời gian: ngày bên dưới chờ ngày bên trên tải xong.
- Ngày đang thu gọn thì không tải gì.
- Có skeleton khi tải lần đầu, dòng “Loading more…”, và nút Retry khi lỗi.

**Mở request**

- Bấm một lần: mở **tab preview** (chữ nghiêng). Lần bấm sau thay đúng tab đó nếu bạn chưa sửa gì.
- Bấm đúp hoặc Enter: mở và giữ tab.
- Ctrl+Enter, chuột giữa hoặc menu: mở tab mới.
- Mục đã có tab thì chỉ chuyển sang tab đó.

**Chọn nhiều**

- Ctrl/Cmd+click để chọn từng mục, Shift+click để chọn theo khoảng, Ctrl+A để chọn tất cả mục đã tải.
- Thanh “N selected” có Save, Delete và ✕.

**Menu chuột phải và nút ⋯ khi hover**

- Request: Open, Open in new tab, Save to collection…, Copy URL, Copy as cURL, Compare response…, Delete.
- Ngày: Collapse/Expand, Select loaded items, Save loaded requests…, Delete cả ngày (theo bộ lọc đang chọn).

**Bàn phím**

- ↑/↓ di chuyển, ←/→ thu gọn hoặc mở ngày, Enter mở, Space chọn, Del xoá, Esc bỏ chọn, Ctrl+F tìm kiếm.

**Tự cập nhật**

- Mục mới tự xuất hiện sau Send hoặc Run, không reset danh sách.
- Runs đang chạy được cập nhật số `ok/total`.
- Mục vừa xoá không bị một lần refresh chạy song song đưa trở lại.

**Tương thích với code cũ**

- `aew-runtime-v8.js` tắt phân trang cũ khi có `window.AEWHistoryPro`.
- `history-fix.js` bỏ qua các dòng nằm trong `.hx-root`.

## Kiểm thử

- `tests/check_history_pro_api.py`: 137 request ghi song song, phân trang 10 dòng/trang, đủ 137, không trùng,
  đúng thứ tự. Kiểm tra thêm số đếm theo ngày, lọc, tìm kiếm có ký tự `%`, xoá hàng loạt, xoá theo ngày,
  và `hasMore` cũ.
- `tests/check_history_pro_ui.py` (Playwright, chạy trên `frontend-dist` thật) kiểm tra:
  - header ngày đúng số đếm; lần đầu chỉ tải 50 dòng; cuộn thì tải đủ 159 mục, không trùng;
  - 17 theme: header ngày dính vẫn đặc và nằm trên cùng;
  - tab preview được dùng lại, bấm đúp thì giữ tab; tìm kiếm và lọc chạy ở server;
  - chọn nhiều, xoá hàng loạt và xoá bằng bàn phím khớp với server; Save to collection;
  - một lần Send mới hiện ở đầu danh sách, thứ tự trên sidebar trùng với server;
  - không có lỗi JavaScript.

`npm run build` sẽ tạo lại dist từ source. Source đã có hook và `frontend/index.html` đã nạp `history-pro.js`.
