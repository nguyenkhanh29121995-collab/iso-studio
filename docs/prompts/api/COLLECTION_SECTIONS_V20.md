# V20 — Cuộn ổn định, Search docs ghim cố định, làm lại Authorization / Scripts / Variables, sửa lỗi treo app

## Lỗi nghiêm trọng: app bị treo sau nhiều thông báo liên tiếp
Trong `ui-polish.js` có đoạn chỉ giữ tối đa 4 toast:
```js
while (stack.children.length > 4) dismissToast(stack.firstElementChild);
```
`dismissToast()` chỉ *bắt đầu* hiệu ứng ẩn: toast vẫn nằm trong DOM thêm 160 ms với class `.leaving`, và gọi lại
lần nữa thì không làm gì. Vì vậy khi có từ 5 toast trở lên, vòng lặp chạy mãi và **toàn bộ app đứng hình**. Lỗi
xảy ra mỗi khi vài thao tác liên tiếp cùng hiện thông báo (lưu, đổi auth, lưu biến…).

Sửa: chỉ đếm các toast chưa `.leaving` và ẩn bớt phần dư. Áp dụng cho `public` và `dist`.

Test mới `tests/check_toast_burst.py` bắn 10 toast liên tiếp rồi kiểm tra trang vẫn phản hồi. Chạy test này với
`ui-polish.js` của v19 thì trang bị treo (test bị ngắt sau 60 giây); với bản đã sửa thì pass.

## Thanh cuộn "nhảy"
Trước đây cả `#specialPane` cuộn, nên:
- header và tab phải dùng `sticky` với các khoảng cách top cố định;
- chuyển tab thì thanh cuộn hiện/ẩn làm nội dung giật ngang;
- bảng rộng có thể làm cả trang cuộn ngang, nội dung bị đẩy lệch sang trái (ảnh 3).

Giờ:
- `#specialPane` không cuộn nữa. Header và thanh tab đứng yên; chỉ `.ct-body` cuộn, với `scrollbar-gutter: stable`
  và `overflow-x: hidden`.
- Mỗi lần vẽ lại, `scrollLeft` được đưa về 0. Vị trí cuộn được giữ khi vẽ lại cùng một tab, và về đầu trang khi
  đổi tab.

## Documentation: Search docs ghim ở trên cùng
Trang tài liệu chia thành 2 vùng cuộn riêng:
- Mục lục: ô **Search docs** cố định ở trên, chỉ danh sách bên dưới cuộn.
- Nội dung: cuộn độc lập; Example request/response dính theo nội dung.

Không còn phụ thuộc chiều cao header (trước đây `top:96px` bị sai khi header của app cao hơn). Theo dõi mục đang
đọc (scroll-spy) và tải Example response khi cuộn tới đều theo vùng nội dung.

## Authorization (làm lại)
- Tiêu đề và mô tả rõ ràng.
- **Hai thẻ:**
  - **Type:** dropdown của app, kèm giải thích của loại đang chọn (gửi header gì) và ghi chú về biến.
  - **Trường nhập theo loại:** Token / Username + Password / Key + Value + Add to. Trường bí mật có nút 👁 để
    hiện/ẩn. Có **Preview** những gì request kế thừa sẽ gửi (đã thay biến của environment đang dùng); giá trị bị
    che, bấm *Show values* để xem. Cảnh báo khi có `{{biến}}` chưa được định nghĩa.
- **Danh sách request:**
  - Mỗi dòng có method, tên (bấm để mở), "inherits · Bearer Token" hoặc "own: …".
  - Nút **Inherit / Use No Auth** cho từng request, và nút *Make all inherit*.

## Scripts (làm lại)
Bố cục 3 cột:
- **Điều hướng:** Pre-request / Post-response, kèm mô tả, chấm xanh khi có nội dung và số dòng.
- **Trình soạn:** có cột số dòng (cuộn đồng bộ), Tab để thụt lề, trạng thái *Saving… / Saved*, nút *Clear*.
- **Snippets:** 7 mẫu cho pre-request (set/get biến, timestamp, request id, log, sendRequest) và 8 mẫu cho
  post-response (status 200 / 2xx, response time, JSON value, body contains, Content-Type, lưu giá trị từ
  response, log). Bấm để chèn vào vị trí con trỏ; Undo hoạt động.

## Variables (làm lại)
- Bảng toàn chiều rộng như bảng tính: cột Bật/tắt | Variable | Value | **Type** (default/secret) | **Usage** (số
  request đang dùng `{{name}}`) | Xoá.
- Dòng "Add a variable" luôn ở cuối; gõ vào sẽ tự tạo dòng mới. Dòng bị tắt hiện mờ và gạch ngang.
- Biến secret hiện dạng che, có nút 👁.
- Ô lọc biến. Trạng thái *Unsaved changes / All changes saved*; nút **Discard** và **Save** (Enter hoặc Ctrl+S).

## Kiểm thử (`tests/check_collection_tab.py`)
- **Authorization:** hiện "1 of 2 inherit"; preview che giá trị, sau *Show values* thì hiện `Bearer UAT1`; bấm
  Inherit / Use No Auth trên một request thì số đếm và dữ liệu đổi theo.
- **Cuộn:** cuộn `.ct-body` thì thanh tab không xê dịch, và `#specialPane.scrollTop` luôn bằng 0.
- **Scripts:** có snippet; cột số dòng đúng; bấm snippet *Status code is 200* thì chèn đúng đoạn mã.
- **Variables:** cột Usage hiện "1 use"; chuyển sang secret thì ô giá trị thành password; Discard đưa về trạng thái
  đã lưu.
- **Docs:** cuộn hết nội dung mà ô Search docs không đổi vị trí.

Toàn bộ test khác vẫn pass.
