# V92 — Ctrl+Enter không gửi được; Alt+1…8 đổi nhầm phần Params/Auth… thay vì tab request

## Ctrl+Enter không gửi (bản build từ source)
- **Nguyên nhân (lỗi do V75):** Ctrl+Enter bấm nút Send bằng script (`btn.click()`). Bộ kiểm tra trước khi gửi
  (`beforeSend` trong `request-pro-next.js`) chặn cú click đó, kiểm tra xong thì tự bấm Send lại.
  - Trước V75 bước kiểm tra luôn phải chờ (`await`), nên cú bấm lại xảy ra sau.
  - Từ V75, request không có body JSON (GET, body rỗng) thì **không phải chờ gì**, nên cú bấm lại nằm **bên trong**
    cú click đầu. Trình duyệt bỏ qua `click()` lồng trên cùng một nút đang được click → **không gửi gì**.
  - Bấm chuột vẫn chạy được vì cú click thật không phải lời gọi `click()`, nên lỗi chỉ lộ ra với Ctrl+Enter.
- **Sửa:** bấm lại Send **sau khi** cú click đầu kết thúc (`resendClick`, `setTimeout 0`).
- Dựng lại được trên bản build cục bộ: trước sửa Ctrl+Enter gửi 0 request; sau sửa gửi đúng 1.

## Alt+1…8
- **Trước:** Alt+1…8 chuyển giữa các phần của request (Params · Authorization · Headers · Body · Scripts · Schema ·
  Settings · Knowledge).
- **Giờ (`ui-polish.js`):**
  - **Alt+1…8** chuyển tới **tab request** thứ 1…8; **Alt+9** tới tab cuối (như phím tab của trình duyệt). Dùng được
    cả khi tab đang mở là tab collection / runner.
  - Các phần Params / Authorization / … chuyển sang **Alt+Shift+1…8**.
  - Bảng phím tắt (Ctrl+/) đã cập nhật.

## Kiểm thử (`tests/check_keyboard_send_tabs.py`, mới)
- Ctrl+Enter từ thanh URL và từ chỗ khác trên trang → **đúng 1** request mỗi lần (trên dist đang chạy và trên bản
  build từ source).
- Alt+1 / Alt+3 / Alt+9 / Alt+2 chọn đúng tab, không đổi phần Params…; Alt+Shift+3 → Headers.
- `v42_optimizations` (Ctrl+Enter qua nút Send), `v62_request_tabs`, `v69_ux`, `help_center`, `app_fixes`: PASS.
