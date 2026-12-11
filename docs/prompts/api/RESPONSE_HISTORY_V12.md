# V12 — Response › History (giống Postman)

Nút **History** nằm ở **bên phải** thanh Response: sau status/Time/Size và các nút Diff/AI, ngay trước nút lưu response (⇩). Menu mở ra canh theo mép phải của nút. Bấm vào sẽ mở danh sách các
response trước đây của **chính request đang mở**:

- **Danh sách:**
  - Dòng đầu là **Current**, kèm status của response hiện tại.
  - Tiếp theo là các response cũ, mới nhất trước. Mỗi dòng có ngày giờ dạng `07 Oct 2026, 10:16 AM`
    (giờ Việt Nam) và status có màu: 2xx xanh, 3xx vàng, 4xx/5xx/lỗi đỏ.
  - Di chuột lên một dòng để xem method, URL, thời gian và dung lượng.
- **Tải theo trang:** mỗi lần 30 dòng, tự tải thêm khi cuộn xuống cuối.
- **Xem response cũ:** chọn một dòng thì response đó hiện trong khung Response bình thường (Body, Headers,
  Cookies, Timing đều dùng được).
  - Nút History đổi thành ngày giờ của response đang xem.
  - Thanh trạng thái hiện "Past response · Back to current".
- **Quay lại:** chọn **Current** (hoặc "Back to current") để về response hiện tại.
- **Send lại:** response mới luôn thay chỗ response cũ đang xem.
- **Bàn phím:** ↓ / Enter / Space để mở menu; ↑ ↓ Home End để di chuyển; Esc để đóng.

## Cách nhận biết response thuộc request nào

- Mỗi lần **Send** được gắn một `requestKey` (qua jQuery prefilter trên `/api/send/start`):
  - request đã lưu: `saved:<id>`;
  - tab chưa lưu: `tab:<id>`.
- Migration 5 thêm cột `history.request_key` cùng index `(user_id, request_key, created_at)`.
- `GET /api/history/request?key=&method=&url=&limit=&cursor=` trả về các dòng có `request_key` khớp. Các dòng
  gửi trước V12 (chưa có key) được khớp theo method và URL đã resolve, nên lịch sử cũ vẫn hiện.
- Response cũ đang xem không bị lưu vào workspace: bản sao response hiện tại được giữ trong thuộc tính ẩn.

## Kiểm thử

`tests/check_response_history.py`, chạy trên `frontend-dist` thật:

- Nút nằm bên phải status và Diff/AI, ngay trước ⇩; menu canh theo mép phải của nút.

- Hai lần Send đều được gắn key. Danh sách mở đầu bằng "Current 200", các dòng sau đúng định dạng Postman.
- Cuộn tải đủ 47 dòng: 2 dòng có key và 45 dòng cũ khớp theo URL. Request khác không lẫn vào.
- Chọn dòng 500 thì body và header cũ hiện trong khung Response, nút History đổi thành ngày giờ.
- Current khôi phục đúng response hiện tại.
- Send khi đang xem response cũ: response mới thay chỗ, và lần gửi đó được ghi thêm vào lịch sử.
- Tab mới có danh sách riêng (rỗng). Esc đóng menu.
- Không có gì lọt vào workspace đã lưu, không có lỗi JavaScript.
