# V95 — Flow: icon bị vỡ, không sửa được body của block request

## Icon
- **Trước:** card, khối Start, nút Debug và menu dùng emoji / ký tự đặc biệt (`▣ ⊞ 📡 💾 📁 ⇥ 🐛 🗑`). Mỗi font, mỗi
  theme vẽ chúng khác cỡ, lệch dòng, có cái thành ô vuông.
- **Giờ:** icon SVG nét mảnh theo màu chữ của theme (`FLOW_SVG` / `ficon()` trong `workspaceRuntime.js`):
  - request ⇄, sửa ✎ (nút sửa request, thay ⊞), Send ✈;
  - lưu biến ⤓, folder, Start ⇥, Debug (con bọ), xoá.

## Sửa request ngay trong flow
- **Body:** trước chỉ sửa được khi body sẵn là raw; còn lại (kể cả request mới tạo, body "none") chỉ báo "Open the
  full request tab…". Giờ có ô chọn loại body:
  - **none / JSON / XML / Text:** ô soạn có tô màu;
  - **x-www-form-urlencoded, form-data:** bảng key / value bật-tắt, `+ Add field`, xoá. Trường file của form-data
    vẫn sửa ở tab request đầy đủ.
  - Chọn JSON / XML / Text / urlencoded thì tự thêm `Content-Type` nếu request chưa có.
  - Đổi loại body không làm mất nội dung raw đã gõ.
- **Thêm / xoá dòng** (params, headers, body) giữ nguyên những gì đã gõ; trước đây bấm "+ Add" là mất phần chưa lưu.
- **Save:** ghi vào request đã lưu; tab request đó (nếu đang mở và chưa sửa dở) cũng cập nhật theo.
- Khung sửa nổi **trên** thanh công cụ của canvas (trước bị thanh công cụ che mất dòng Label).

## Kiểm thử (`tests/check_flow_request_editor.py`, mới, chạy trên runtime hiện tại qua dev harness)
- Card / Start / Debug không còn emoji hay ký tự cũ, có ≥ 4 icon SVG.
- Khung sửa nằm trên thanh công cụ.
- Body none → JSON → lưu đúng body và `Content-Type: application/json`.
- Mở lại thấy body cũ; urlencoded thêm 2 dòng, xoá dòng 1, lưu còn đúng `grant_type=client_credentials`; nội dung raw
  vẫn giữ.
- `check_flow_debugger_ui`: 21 / 21.

**Cần build lại** (`py tools\build_and_report.py`), vì phần flow nằm trong lõi app.

# V96 — Nút trên card flow vẫn lệch, không đều

**Đo** (5 theme):
- Nút sửa 20 px, nút ⋮ 19 px (là ký tự `⋮`, không phải icon), nút lưu biến 26 px.
- Nút × "Remove" ẩn (chỉ hiện khi rê chuột) vẫn chiếm chỗ ở mép phải, nên nút ⋮ cách mép 38 px, còn nút lưu biến
  ngay dưới chỉ cách 12 px.

**Sửa:**
- Ba nút trên card (sửa, ⋮, lưu biến) cùng **26 px**, cùng kiểu icon SVG. Nút ⋮ giờ là icon.
- **Bỏ nút × ẩn** ở đầu card: Delete nằm trong menu ⋮. Nút ⋮ giờ thẳng mép phải với nút lưu biến (cùng cách mép 12 px)
  trên mọi theme.
- Menu ⋮ (hàng chấm màu, Duplicate, breakpoint, Delete) không đổi.

**Test:** `check_flow_request_editor.py` kiểm thêm trên Dark / Apple Dark / Chibi / Orbit / Paper:
- 3 nút cùng kích thước;
- nút ⋮ và nút lưu biến cùng mép phải;
- không còn nút × trong đầu card.

`check_flow_debugger_ui`: 21 / 21.
