# V19 — Overview, Changelog, dropdown và nút đồng bộ theme

## Dropdown bị lỗi CSS
Bộ lọc ở tab Runs dùng `<select>` gốc, nên danh sách mở ra là của hệ điều hành: nền trắng, chữ xanh, lệch vị trí và
không theo theme.

Giờ các bộ lọc dùng `select.sel`. App tự đổi loại select này thành dropdown `cselect` của nó (cùng giao diện với
mọi dropdown khác và theo theme). Lựa chọn được đọc qua jQuery, giống cách đã sửa ô Authorization ở v17.

## Nút, tab, segmented control theo theme
Trước đây có bộ style riêng (`.ct-btn`, `.md-modes button`, `.rx-btn`, `.cx-seg`…) với màu tự đặt. Giờ dùng đúng
class của app, nên mọi theme (dark, light, chibi, orbit, apple…) tự áp dụng:
- Nút thường: `.btn`.
- Nút chính: `.btn.primary`. Theme có gradient riêng (vd. Studio) thì nút chính cũng theo.
- Nút nhỏ và nút trong segmented control (Write/Split/Preview, Functional/Scheduled/Performance, cURL/HTTP,
  bộ lọc Changelog, Pretty/Raw, ↑/↓ trong Compare): `.mini`, trạng thái đang chọn là `.mini.on`.
- Thanh tab của collection: `.subtab` / `.active`.

CSS riêng chỉ còn phần bố cục (khoảng cách, căn hàng); màu, viền và bo góc lấy từ theme. Áp dụng cho
`collection-tab.js`, `runner-console.js` và `response-compare.js`.

## Overview
- **Dải 6 chỉ số trải hết chiều rộng:**
  - Requests: kèm số lượng theo method.
  - Folders: kèm số request đã có tài liệu.
  - Last run: trạng thái và thời gian.
  - Pass rate: x trên y run.
  - Avg. response.
  - Variables.

  Bấm chỉ số để mở tab tương ứng. Màn hình hẹp hơn 1200px thì xếp 3 cột, hẹp hơn 700px thì 2 cột.
- **Cột trái:**
  - *About this collection*. Khi chưa có mô tả, chỉ còn một dòng ngắn kèm nút *Write description*.
  - **Run history (mới):** biểu đồ cột cho 30 run functional gần nhất. Chiều cao là thời gian chạy, màu là trạng
    thái; bấm vào cột để mở kết quả.
  - Requests.
- **Cột phải (320–400px):**
  - Details: Authorization, Scripts, Created by, Last updated, Monitors (link sang tab Scheduled), Mocks.
  - Pinned environments.
  - Recent activity.
- Nội dung rộng tối đa 1680px và căn giữa, nên màn hình 2K không còn hai bên trống.

## Changelog
- Tiêu đề lớn hơn. Ô tìm kiếm, nút *Expand all / Collapse all*. Bộ lọc dạng pill có số đếm cho từng loại (server
  trả về `counts`).
- Mỗi ngày có tiêu đề kèm số thay đổi.
- **Mỗi mục là một thẻ:**
  - Avatar chữ cái đầu, màu theo người sửa.
  - Câu đầy đủ: "**Admin** edited request **GET PRODUCT**".
  - Badge loại thay đổi.
  - Method + URL của request (lấy từ request hiện tại nếu bản ghi cũ chưa có) và đường dẫn folder.
  - "was …" khi đổi tên.
  - Ghi chú của các bản ghi cũ, vd. "request body or settings differ".
  - Chip các phần đã đổi và *View N changes*.
  - Cột phải: giờ (rê chuột xem ngày giờ đầy đủ), thời gian tương đối, nút *Open*.
- Cuối danh sách: "That’s everything — N changes in total", hoặc nút *Load older changes*.
- Kích thước chữ 13–14px thay vì 11–12px.

## Documentation
Nội dung được căn giữa trong vùng rộng tối đa 1400px, không còn dồn sang trái trên màn hình rộng. Các nút dùng
class theme như trên.

## Kiểm thử (`tests/check_collection_tab.py`)
- 6 chỉ số đúng thứ tự, dải chỉ số rộng bằng phần hai cột bên dưới và nằm phía trên.
- Sau khi chạy: biểu đồ có cột xanh (Passed), Last run = Passed, Pass rate = x%.
- Changelog: dòng mô tả có tên người sửa và động từ; có method + URL `{{base}}/plain/v2` và folder "Folder A";
  avatar "S".
- Bộ lọc Runs có 4 dropdown `cselect`; chọn *Failed* qua dropdown của app thì lọc đúng.

Toàn bộ test khác vẫn pass.
