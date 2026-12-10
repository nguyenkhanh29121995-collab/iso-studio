# V27 — Export collection không còn lỗi "too long", và file export đầy đủ hơn

## Nguyên nhân
Nút Export (header của tab collection, menu ⋯ › Export collection, chuột phải trong sidebar) chạy:
```js
window.location = '/api/export?c=' + base64(JSON.stringify(collection))
```
Tức là **toàn bộ collection** được mã hoá base64 và nhét vào URL. Server HTTP giới hạn dòng request ở 64 KB, nên
collection lớn bị báo "URI too long".

Collection càng có nhiều request, body dài, và giờ thêm cả tài liệu Markdown (từ v16) thì càng nhanh vượt giới
hạn. Test tái hiện bằng một collection 253 KB: cách GET cũ thất bại.

## Sửa
- **Frontend** (source và `index-v71.js`): gửi collection bằng `POST /api/export` trong body JSON, nhận file về
  rồi tải xuống bằng Blob, giữ đúng tên file server trả. Có thông báo "Exported …"; lỗi sẽ hiện thông báo đỏ chứ
  không ra trang lỗi.
- **Backend:**
  - Thêm `POST /api/export`, nhận `{collection}` hoặc `{collectionId}`.
  - `GET /api/export?id=<cid>` xuất bản đã lưu trong cơ sở dữ liệu, tiện để dán link.
  - `GET ?c=` cũ vẫn giữ để tương thích với các bản cũ.

## File export (định dạng Postman v2.1) giờ có thêm
- `info.description`: mô tả Markdown của collection.
- `auth` của collection; `event` gồm pre-request và test script của collection.
- `variable`: biến của collection. Biến **secret được xuất với giá trị rỗng**, kèm `type: "secret"`.
- `description` của từng request và của folder (từ Documentation).
- **Request đặt "No Auth" được ghi rõ `{"type":"noauth"}`.** Trước đây phần auth bị bỏ trống, nên khi import vào
  Postman các request này lại kế thừa auth của collection. Request đặt "Inherit" thì để trống như Postman.

## Kiểm thử (`tests/check_collection_export.py`, mới)
Collection 253 KB gồm 60 request (body và tài liệu dài), 1 folder, có auth, scripts và 2 biến (1 secret):
- cách GET cũ thất bại với collection này;
- bấm Export ở header thì tải được `Big_LOS.postman_collection.json`;
- file có: description, auth bearer `{{tok}}`, event prerequest/test, biến (biến secret có giá trị rỗng),
  60 request, `noauth` cho request No Auth, không có auth cho request inherit, mô tả request và folder;
- menu ⋯ › Export collection tải được cùng file;
- `GET /api/export?id=cBig` hoạt động.

## Hai sửa lỗi của v26 được kiểm tra lại
- **Menu ⋯ không tự đóng:** `check_collection_tab.py` mở menu và kiểm tra nó vẫn còn sau click.
  `check_collection_export.py` bấm một mục trong menu và mục đó chạy được.
- **Lớp làm tối của tour:** `check_help_center.py` giờ đo trực tiếp trên ảnh chụp màn hình. Các điểm ngoài vùng
  khoanh tối đi hơn 40% (vd. độ sáng 29 → 11).
