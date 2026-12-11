# V18 — Documentation: bố cục lại cho dễ đọc (giống Postman)

## Vấn đề ở v16/v17
- Nội dung bị giới hạn khoảng 1000px, nên màn hình rộng bỏ trống cả nửa bên phải.
- Mỗi request là một chồng dài: URL → nút "Add request description" → auth → params, còn Example request bị
  đặt lẫn vào giữa.
- Viền nét đứt lặp lại ở mọi request trông rối.
- Không có ví dụ response.
- Request không có URL hiện một ô trống.
- Mục lục không cho biết đang đọc tới đâu.

## Bây giờ
- **Bố cục chung:** mục lục 260px dính bên trái; vùng nội dung rộng tối đa 1380px.
- **Mỗi request là một thẻ riêng:**
  - Header: badge method, tên request, đường dẫn folder (breadcrumb), nút *Open request*.
  - Thanh URL: biến `{{…}}` được tô màu, rê chuột để xem giá trị. Biến chưa được định nghĩa ở environment
    hoặc collection có màu đỏ. Có nút copy. Request không có URL thì ghi "No URL".
  - **Hai cột:**
    - Trái: mô tả (rê chuột hiện nút *Edit*; khi chưa có thì chỉ là một link nhỏ *+ Add description*),
      Authorization (ghi rõ nếu kế thừa từ collection), Query params, Headers (dạng bảng key / value / mô tả,
      đánh dấu dòng disabled), Body (JSON được format).
    - Phải, dính khi cuộn:
      - **Example request** với hai dạng *cURL* / *HTTP* và nút *Copy*. Content-Type được thêm tự động cho raw
        body. Token chỉ hiện nguyên nếu là biến `{{…}}`, giá trị thật được thay bằng chữ giữ chỗ.
      - **Example response**: response gần nhất của chính request đó, lấy từ Response History. Hiện status có
        màu, thời gian phản hồi, đã bao lâu, body được format; dài thì cắt ở 40 dòng kèm nút
        *Show full response*; có nút *Copy*. Chưa gửi lần nào thì ghi "No response yet…".
- **Folder:** tiêu đề có đường kẻ phân cách, mô tả soạn được.
- **Introduction:** tên collection, số request/folder, kiểu auth, các environment, mô tả.
- **Mục lục:** tự đánh dấu mục đang đọc khi cuộn. Ô tìm kiếm lọc cả mục lục lẫn nội dung, và folder không còn
  request nào khớp sẽ bị ẩn.
- **Hiệu năng:** Example response chỉ được tải khi thẻ request cuộn gần tới (IntersectionObserver), mỗi request
  gọi API một lần rồi lưu lại.
- **Màn hình hẹp:** dưới 1180px thì hai cột xếp chồng; dưới 900px thì mục lục chuyển lên trên.

## Kiểm thử (`tests/check_collection_tab.py`)
- Cột trái nằm bên trái cột phải và hai cột thẳng hàng ở mép trên.
- URL có 2 biến được tô màu, không biến nào bị báo thiếu.
- Dạng HTTP: bắt đầu bằng `GET /me?x={{colVar}} HTTP/1.1` và có `Authorization: Bearer {{tok}}`.
- Example response của request đã gửi hiện `200` và có body. Request chưa gửi (tải khi cuộn tới) hiện
  "No response yet".
- Các kiểm tra cũ (mục lục, auth kế thừa, cURL, soạn mô tả request và folder, tìm kiếm, lưu qua reload) vẫn pass.
