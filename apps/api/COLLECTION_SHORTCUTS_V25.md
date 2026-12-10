# V25 — Collection tab: thanh action và phím tắt

## Thanh action trên header
- **Add request**: mở một request nháp cho collection, giống *Add request* ở menu chuột phải trong sidebar. Bấm
  Save thì request được lưu vào collection.
- **Run** và **Export** như trước.
- **⋯ More actions** (menu, điều hướng bằng ↑ ↓ và Esc), chia nhóm:
  - Add request, Add folder;
  - Run collection, Schedule runs, Performance test;
  - Edit description, Rename collection, Duplicate collection, Share;
  - Export collection, Export as OpenAPI…, Generate contract tests;
  - **Delete collection** (màu đỏ).

  Mỗi mục ghi phím tắt bên phải.
- **Nút ⌨** mở bảng phím tắt.

Các mục này gọi đúng handler của app (`data-node-action`, `data-run`, `data-exp`), nên hành vi giống menu chuột phải
trong sidebar, kể cả các hộp xác nhận.

## Phím tắt (khi tab collection đang mở)
| Phím | Tác dụng |
|---|---|
| `O` `D` `A` `S` `V` `R` `C` | Chuyển sang Overview / Documentation / Authorization / Scripts / Variables / Runs / Changelog |
| `N` | Add request |
| `Shift+N` | Add folder |
| `Ctrl/⌘+Enter` | Run collection |
| `Shift+R` | Schedule runs (mở Runner ở chế độ Schedule) |
| `Shift+P` | Performance test |
| `E` | Soạn mô tả collection |
| `F2` | Đổi tên collection |
| `/` | Focus ô tìm kiếm của tab đang xem (Requests, Docs, Variables, Changelog) |
| `Ctrl/⌘+Shift+E` | Export collection |
| `Ctrl/⌘+S` | Lưu (Variables, trình soạn tài liệu) |
| `?` | Bảng phím tắt |
| `Esc` | Đóng menu, bảng phím tắt, trình soạn |

- Phím đơn **chỉ có tác dụng khi bạn không gõ trong ô nhập**, và không có tác dụng khi đang mở dialog của app hoặc
  một menu.
- Shortcut được bắt ở pha capture. Vì vậy `Ctrl+Enter` khi tab collection đang mở sẽ chạy collection, không bị
  phím Send của request xử lý.
- Trên macOS hiển thị `⌘` thay cho `Ctrl`.

## Kiểm thử (`tests/check_collection_tab.py`)
- `D` / `C` / `O` chuyển đúng tab; `/` focus ô lọc Requests.
- `?` mở bảng phím tắt, `Esc` đóng.
- Menu ⋯ có đủ các mục, theo đúng thứ tự.
- `N` mở một request nháp mới; `F2` mở ô đổi tên; `Ctrl+Enter` mở Runner.
- Gõ chữ "docs" trong ô lọc không làm đổi tab.
