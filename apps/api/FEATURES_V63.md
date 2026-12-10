# V63 — Phần 5: Filter JSONPath cho response và báo lỗi XML trong body

## 1. "Filter using JSONPath" (`frontend/public/response-filter.js`)
**Mở / đóng:**
- Bấm nút **phễu** trên thanh công cụ của response JSON (cạnh 🔍), hoặc **Ctrl+Shift+F** khi chuột / focus đang ở
  vùng response.
- Esc hoặc ✕ để đóng.

**Cách dùng:**
- Gõ biểu thức vào ô "Filter using JSONPath". Body chỉ hiện phần được chọn: Pretty, có màu, dùng chế độ chỉ dựng dòng
  đang nhìn khi kết quả dài (V59).
- Thanh filter báo **"3 matches" / "No match"**.
- Biểu thức sai thì báo lý do màu đỏ (vd. "Missing ]"), và **kết quả hợp lệ gần nhất vẫn được giữ** trên màn hình.
- Đường dẫn trỏ đúng một chỗ (`$.result.items[0]`) thì hiện chính giá trị đó; các biểu thức khác hiện mảng kết quả.
- **Copy result** copy JSON đã lọc. Copy / Download / Save của response vẫn dùng **toàn bộ** body.
- Biểu thức được **nhớ theo tab**, kể cả khi đổi Pretty / Raw hay gửi lại request.
- Find (Ctrl+F, V56) tìm trong kết quả đã lọc.

**Cú pháp hỗ trợ:**
- `$`, `.name`, `['name']`, `["a","b"]`, `[n]`, `[-n]`, `[n,m]`, `[start:end:step]`
- `[*]`, `.*`, `..name`, `..*`
- filter `[?(@.x)]`, `[?(@.x == 'v')]` với `== != > >= < <=`, `=~ /regex/i`, `&&`, `||`, `@.a.b`, `@.items.length`

Bộ lọc tự viết, **không dùng `eval`**.

## 2. Báo lỗi XML trong body (`app-fixes.js`, cùng giao diện với lỗi JSON ở V45)
- Body `xml` sai cú pháp: **số dòng đỏ**, nền dòng đỏ nhạt, **gạch chân lượn sóng** dưới tag gây lỗi, và dòng thông
  báo dưới editor, vd. `✕ Line 3, column 12: Opening and ending tag mismatch: a line 3 and b`. Rê chuột lên dòng thì
  thấy "XML error: …".
- Dùng bộ đọc XML có sẵn của trình duyệt (`DOMParser`), nên báo đúng như trình phân tích XML thật.
- **Không bị coi là lỗi:**
  - comment `<!-- -->` (vốn hợp lệ trong XML);
  - `{{biến}}` nằm trong text;
  - body rỗng;
  - body chỉ gồm `{{payload}}`.
- **HTML không bị kiểm tra**, vì trình duyệt chấp nhận gần như mọi HTML.

## Kiểm thử
- **`tests/js/response-filter.test.mjs` (mới, 4 nhóm test):** tên / ngoặc / index / slice / wildcard / tìm sâu (`..`)
  / các kiểu filter (so sánh, `&&`, `||`, regex, field lồng nhau, `.length`) / báo lỗi / không có kết quả.
- **`tests/check_filter_and_xml_lint.py` (mới):**
  - **filter:** `$.result.items[?(@.price > 15)].name` → "3 matches" và đúng 3 tên có màu; body gốc bị ẩn trong lúc
    lọc; đường dẫn trỏ một chỗ → hiện đúng object; biểu thức sai → báo lỗi, giữ kết quả cũ; `$..price` → 6; Copy
    result → clipboard đúng mảng; Find trong kết quả; đổi chế độ xem vẫn giữ filter; đóng → body đầy đủ trở lại;
    Ctrl+Shift+F mở lại với biểu thức cũ;
  - **XML lint:** thẻ đóng sai → báo dòng 3, có đánh dấu dòng, tooltip "XML error"; sửa lại thì đánh dấu mất; comment
    và `{{value}}` không bị báo lỗi.
- Find bỏ qua thanh filter khi chọn vùng để tìm.
- Các test response, body và test chung vẫn pass; `node --test`: 14 / 14.
