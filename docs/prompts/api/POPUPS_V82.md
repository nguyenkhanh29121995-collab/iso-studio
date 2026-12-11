# V82 — Rà toàn bộ popup: phím tắt và khả năng truy cập

## Rà soát (mở lần lượt mọi popup trên thanh trên cùng và thanh bên phải, bằng trình duyệt thật)
| Popup | Esc đóng | Focus vào popup | Vai trò (role) | Nằm trong màn hình |
|---|---|---|---|---|
| Environment (`#envMenu`) | **không** | **không** | listbox | ✓ |
| Notifications (`#bellMenu`) | **không** | **không** | **thiếu** | ✓ |
| Theme (`#themeMenu`) | **không** | **không** | **thiếu** | ✓ |
| Account (`#acctMenu`) | **không** | **không** | **thiếu** | ✓ |
| Engineering Center | **không** | **không** | **thiếu** (không phải dialog) | ✓ |

**Các lỗi chồng lớp đã sửa trước đó:**
- thanh Find đè lên menu theme (V78);
- hộp chọn thư mục bị Engineering Center che (V79);
- thanh lọc endpoint bị nhân đôi (V76).

## Sửa (`frontend/public/popup-keys.js`)
- **Esc** đóng menu đang mở và **trả focus về nút đã mở nó**.
- **Mở menu:** focus nhảy vào mục đang chọn (vd. environment hiện tại), không có thì vào mục đầu tiên.
- **Di chuyển:** ↑ / ↓ / Home / End giữa các mục; Enter / Space để chọn; Tab rời đi và đóng menu.
- **Khả năng truy cập:** nút mở có `aria-haspopup` / `aria-expanded`, menu có `role="menu"` (Environment giữ
  `listbox`) và nhãn ("Environment", "Notifications", "Theme", "Account"); viền focus rõ khi dùng bàn phím.
- **Engineering Center:**
  - là `role="dialog"` `aria-modal="true"`, focus vào bên trong khi mở;
  - **Esc** đóng nó và trả focus về chỗ cũ;
  - nếu đang gõ dở trong một ô thì Esc **lần đầu chỉ rời ô** (không mất chữ), lần sau mới đóng;
  - hộp con đang mở (chọn thư mục, xác nhận…) tự xử lý Esc trước.

## Kiểm thử (`tests/check_popup_keys.py`, mới)
- Với 4 menu:
  - mở → `aria-expanded="true"`, có role;
  - focus vào menu (Environment / Theme / Account) và ↓ chuyển mục;
  - Esc → đóng, focus về đúng nút.
  - Riêng menu thông báo tự đặt focus vào công tắc "bật thông báo desktop" của nó.
- Engineering Center: role dialog + aria-modal, focus bên trong, Esc đóng.
- Các test popup khác (Engineering actions, chọn thư mục, Contracts, Debugger, app fixes, help center) vẫn pass.

## Còn có thể làm thêm
- **Giữ Tab bên trong** Engineering Center (focus trap) khi đang mở.
- **Hộp thoại xác nhận** (Delete, Discard…): rà cùng tiêu chí; mình chưa mở hết vì cần dữ liệu mẫu cho từng loại.

# V83 — Giữ bàn phím bên trong hộp thoại, và hộp thoại chung của app

- **Giữ Tab trong hộp thoại (focus trap)** cho:
  - hộp thoại chung của app (`#modal`: Import, Settings, Schema…);
  - Engineering Center;
  - hộp chọn thư mục.

  Tab / Shift+Tab đi vòng trong các nút / ô của hộp thoại, không nhảy ra phần giao diện phía sau. Nếu focus đang ở
  ngoài thì Tab đưa nó vào hộp thoại.
- **Hộp thoại chung (`#modal`):**
  - khi mở: `role="dialog"`, `aria-modal="true"`, nhãn lấy từ tiêu đề;
  - focus vào ô nhập đầu tiên (hoặc nút chính);
  - khi đóng (Esc, click ra ngoài, nút đóng): focus **quay về nút đã mở nó**.
- **Hộp xác nhận Delete / Discard / Replace…** (12 chỗ) đang dùng `confirm()` có sẵn của trình duyệt: Enter / Esc / Tab
  đã dùng được, nên không cần sửa phím. Chỉ có giao diện là khác phong cách app; có thể thay bằng hộp xác nhận cùng
  theme nếu bạn muốn.

**Kiểm thử (`tests/check_popup_keys.py`, mở rộng):**
- Mở Import → role dialog + aria-modal, focus bên trong; 25 lần Tab và 5 lần Shift+Tab vẫn ở trong hộp; Esc đóng,
  focus về nút Import.
- Engineering Center: 40 lần Tab vẫn ở bên trong.
- Các test liên quan (chọn thư mục, Engineering actions, schema, app fixes, export) vẫn pass.
