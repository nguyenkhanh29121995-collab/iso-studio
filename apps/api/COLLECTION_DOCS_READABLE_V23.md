# V23 — Documentation dễ đọc: tô màu, ẩn giá trị nhạy cảm, thu gọn bảng dài

## Vấn đề (ảnh)
- Toàn bộ chữ cùng một màu trắng: tên header, giá trị, lệnh cURL đều giống nhau.
- Header copy từ trình duyệt (Cookie hàng nghìn ký tự, `sec-ch-ua`, `Sec-Fetch-*`…) làm bảng dài cả màn hình.
- **Token `Authorization: Bearer …` và Cookie phiên đăng nhập hiện nguyên văn** trong tài liệu và ví dụ cURL.

## Sửa
**Tô màu theo cú pháp** (dùng màu của theme; class `dk-*` riêng để không trùng class của app):
- **cURL:** `curl` (tím), các cờ `--header` (xám), tên header (màu accent), giá trị, dấu nháy và `\` (mờ), method,
  biến `{{…}}` (xanh, có nền).
- **HTTP:** dòng đầu (method, path, `HTTP/1.1`), tên và giá trị header, body JSON.
- **JSON** của Body và Example response: key, chuỗi, số, true/false/null.

**Bảng Params / Headers / Body form:**
- Tên đậm; giá trị monospace màu phụ, biến `{{…}}` được tô màu.
- Giá trị dài hơn 140 ký tự chỉ hiện 2 dòng, kèm *Show more* / *Show less*.
- Hiện 8 dòng đầu; các dòng còn lại gom vào *Show N more*.

**Ẩn giá trị nhạy cảm:**
- Áp dụng cho `Authorization`, `Cookie`, `Set-Cookie`, `X-API-Key`, `*token*`, `*secret*`, `*password*`, `*session*`.
- Mặc định hiện `Bearer ••••••••` / `••••••••` trong bảng, cURL và HTTP, kèm nhãn 🔒 *hidden*. Giá trị chỉ là biến
  `{{…}}` thì không bị ẩn.
- Nút *Show N sensitive values* trên đầu bảng để xem tạm, và *Hide* để ẩn lại.
- Nút **Copy** của Example request luôn copy **giá trị thật**, để dán vào terminal dùng được ngay.

## Kiểm thử (`tests/check_collection_tab.py`)
Request "No auth" được thêm Cookie dài, `Authorization: Bearer realtoken…` và 9 header nhiễu, rồi kiểm tra:
- mặc định không thấy `abc123secret` / `realtoken` ở đâu trong thẻ, cURL hiện `Bearer ••••••••`, có 2 nhãn nhạy cảm;
- bảng 12 header hiện nút "Show 4 more";
- cURL có các span tô màu cho cờ và tên header;
- bấm *Show sensitive values* thì token hiện trong cURL, và Cookie dài được thu gọn 2 dòng.

# V24 — Body JSON trong cURL được tô màu key/value

**Vấn đề.** Phần `--data-raw '{ … }'` trong Example request chạy qua nhiều dòng. Bộ tô màu cURL xử lý từng dòng
một và chỉ nhận ra chuỗi `'…'` nằm trọn trên một dòng. Vì vậy toàn bộ JSON body hiện một màu, không phân biệt
được key và value.

**Sửa.**
- `hlCurl()` tách riêng phần `--data-raw '…'` ở cuối lệnh. Nếu là JSON (kể cả JSON không hợp lệ nhưng bắt đầu
  bằng `{` hoặc `[`), phần này được tô màu như JSON:
  - key màu accent;
  - chuỗi màu xanh lá;
  - số màu vàng;
  - true/false/null màu tím;
  - biến `{{…}}` có nền.
- Body không phải JSON hiện như một chuỗi.
- Phần header phía trên tô màu như cũ.

**Kiểm thử.** Request "No auth" có body JSON lồng nhau:
- `"appUid"` và `"saleDecision"` là key;
- `"APPROVE"` là chuỗi, `1000` là số;
- màu của key khác màu của value.
