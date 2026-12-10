# V29 — Ctrl+/ để comment code (không còn mở danh sách phím tắt)

## Vấn đề
`ui-polish.js` bắt `Ctrl+/` ở mọi nơi để mở danh sách phím tắt, nên trong các ô soạn code không comment được.

## Sửa (`app-fixes.js`)
Phím được bắt ở pha capture của `window`, tức trước `ui-polish`.
- **Đang ở trong ô soạn code:** `Ctrl+/` (⌘+/ trên macOS) bật/tắt comment cho các dòng đang chọn, hoặc dòng có con
  trỏ nếu không chọn gì.
  - Áp dụng cho: Scripts của request (Pre-request, Post-response), Scripts của collection, Body raw
    (`#bodyEditor`), các textarea `.raw` / `.json-editor` khác (mock body, schema), trình soạn Markdown.
  - Nếu mọi dòng có nội dung đều đã được comment thì bỏ comment; ngược lại thì comment tất cả.
  - Comment được chèn ở mức thụt lề nhỏ nhất của các dòng nên vẫn thẳng hàng; dòng trống giữ nguyên.
  - Kiểu comment theo ngôn ngữ: `// …` cho JS / JSON / TS…, `# …` cho text, YAML, GraphQL, shell, Python, và
    `<!-- … -->` cho XML / HTML / Markdown.
  - **Undo hoạt động:** textarea dùng `execCommand('insertText')`; Body editor đi qua stack undo riêng của editor.
- **Ở ngoài ô soạn code:** `Ctrl+/` vẫn mở danh sách phím tắt như trước.

## Body JSON có comment
Comment `// …` và `/* … */` trong body JSON được **bỏ khi gửi**, giống Postman: áp dụng cho Send và Runner (jQuery
prefilter trên `/api/send`, `/api/send/start`, `/api/run`).
- Chỉ bỏ khi body là JSON không hợp lệ nhưng thành JSON hợp lệ sau khi bỏ comment, nên mọi body khác được gửi
  nguyên văn.
- `//` nằm trong chuỗi (vd. `"http://x//y"`) không bị coi là comment.
- Dấu phẩy thừa còn lại khi comment dòng cuối của một object cũng được bỏ.

## Help Center
Bảng phím tắt ghi rõ `Ctrl+/` mở danh sách phím tắt khi ở ngoài ô soạn code, và comment / bỏ comment khi ở trong
ô script hay body (EN / VI).

## Kiểm thử (`tests/check_code_comments.py`, mới)
- **Pre-request:**
  - chọn 2 dòng, `Ctrl+/` → `// const a = 1;` và `//   pm.environment.set(...)`; danh sách phím tắt không mở;
    request nhận nội dung mới;
  - nhấn lần nữa → bỏ comment;
  - chỉ có con trỏ → comment đúng dòng đó và giữ thụt lề;
  - `Ctrl+Z` → hoàn tác.
- **Ngoài ô soạn code:** `Ctrl+/` mở danh sách phím tắt, `Esc` đóng.
- **Body JSON có `// "debug": true` và `/* keep url */`:** server nhận đúng `{"a":1,"b":"http://x//y"}`.
- **Body editor:** bấm vào dòng 2, `Ctrl+/` → `  // "a": 1,`; nhấn lần nữa → khôi phục.
- **Script của collection** → `// console.log(1);`.
- **Trình soạn Markdown** → `<!-- Draft note -->`.

Các test khác vẫn pass.

# V30 — JSON có comment dùng được như Postman

**Vấn đề (so với Postman):**
- Dòng đã comment trong Body vẫn được tô màu như key/string JSON, trông không giống comment.
- **Beautify** từ chối với thông báo "Body isn't valid JSON — nothing to beautify".

**Sửa:**
- **Tô màu comment** (`app-fixes.js`): `// …` (cả dòng hoặc cuối dòng) và `/* … */` (kể cả nhiều dòng) trong Body
  editor hiện màu xám nghiêng.
  - Áp dụng ngay khi bấm `Ctrl+/`, khi Beautify và khi gõ tay; con trỏ giữ nguyên vị trí.
  - `//` nằm trong chuỗi (URL) không bị coi là comment.
- **Beautify giữ comment:** `formatJsonc()` tách token JSON kèm comment và thụt lề lại. Comment ở dòng riêng vẫn ở
  dòng riêng; comment cuối dòng vẫn ở cuối dòng; giữ `{}` / `[]` rỗng. Runtime (source và `index-v71.js`) gọi
  formatter này khi `JSON.parse` thất bại. Body sai thật (vd. `{"bad": }`) vẫn báo lỗi như cũ.
- **Khi gửi:** comment vẫn được bỏ như ở V29.

**Kiểm thử (`tests/check_jsonc_body.py`, mới):**
- **Formatter:** comment ở dòng riêng, cuối dòng, block; URL có `//`; dòng cuối bị comment; JSON sai trả về
  `null`.
- **Body editor:** dòng 2 có span `.j-c`; Beautify ra đúng kết quả và giữ cả `// …` lẫn `/* v2 */`; `Ctrl+/` tô
  màu ngay; gõ ` // note` tô màu trong lúc gõ và con trỏ vẫn đúng chỗ.
- **Bản gửi đi** chỉ còn `{"schemeProduct":"CHS_04"}`.

# V31 — Dán (paste) trong Body editor không còn nhân đôi giá trị

**Triệu chứng:** chọn một giá trị (vd. `CHS_04`) rồi dán `CHS_011` thì ra `CHS_011CHS_04`; dán thêm lần nữa thì
thành `CHS_0CHS_011CHS_0CHS_011`.

**Nguyên nhân:** hàm `pasteIntoBodyEditor()` của Body editor chèn nội dung clipboard tại con trỏ nhưng **bỏ qua
vùng đang chọn**, trừ khi vùng chọn là toàn bộ body (Ctrl+A).

**Sửa (`app-fixes.js`, bắt sự kiện paste ở pha capture trước handler của editor):**
- **Có vùng chọn (không phải toàn bộ body):** xoá vùng chọn trước bằng `execCommand('delete')`. Lệnh này đi qua
  đường xử lý input của chính editor nên dữ liệu body và undo cập nhật đúng. Sau đó paste chạy bình thường trên
  con trỏ.
- **Không có vùng chọn:** bắn một sự kiện input không đổi gì để mở mốc undo trước khi dán, vì trước đây Ctrl+Z
  nhảy lùi quá cả lần dán.
- **Ctrl+A rồi dán:** giữ nguyên như cũ (thay toàn bộ body).

**Kiểm thử (`tests/check_body_paste.py`, mới):**
- dán đè giá trị đã chọn, rồi dán lại lần nữa → vẫn chỉ `CHS_011`;
- dán đè một phần giá trị (`AA` trong `AAA` → `BBA`);
- vùng chọn qua nhiều dòng được thay và các dòng nối lại đúng;
- dán tại con trỏ rồi Ctrl+Z → chỉ hoàn tác lần dán;
- Ctrl+A rồi dán → thay toàn bộ body.

# V44 — Bấm Enter trong Body JSON làm dòng chuyển sang chữ trắng

**Nguyên nhân:**
- Body editor tự xử lý phím Enter: tách dòng hiện tại thành hai dòng mới, tạo bằng text thuần.
- Editor chỉ tô màu lại dòng có con trỏ khi gõ, còn tô lại toàn bộ thì phải đợi tới lúc rời khỏi editor. Dòng
  vừa rời (vd. `"appCode": "…"`) vì vậy mất màu cho tới khi click ra ngoài.
- Backspace ở đầu dòng (nối hai dòng) cũng bị y như vậy.

**Sửa (source `workspaceRuntime.js` + bundle dist):**
- Hàm mới `recolourBodyRows()` tô màu lại các dòng vừa được tạo lại, rồi đặt con trỏ về đúng chỗ.
- Áp dụng cho: Enter cuối dòng, Enter giữa dòng, Enter giữa `{}` / `[]` (mở thêm dòng mới), và Backspace nối dòng.
- Bundle core được đổi tên thành `index-v77.js` (và các chunk `*-v77.js`) để trình duyệt không dùng bản cache cũ.

**Kiểm thử (`tests/check_body_enter_color.py`, mới):** sau mỗi thao tác Enter cuối dòng, Enter giữa dòng,
Backspace nối dòng, Enter giữa `{}`, không còn dòng nào có chữ mà thiếu màu. Text gõ tiếp vào đúng chỗ và body
lưu đúng (vd. `{"a": {"b": 2}}` được thụt lề đúng).

# V45 — Đánh dấu đỏ chỗ lỗi trong Body JSON (như Postman)

Khi body raw JSON sai cú pháp (kiểm tra sau mỗi lần gõ, chờ ~0,35 s sau phím cuối):
- **Số dòng chuyển đỏ** và dòng lỗi có nền đỏ nhạt.
- **Gạch chân lượn sóng đỏ** dưới đúng ký tự / token gây lỗi, ví dụ cả chuỗi `"type"` khi thiếu dấu phẩy ở dòng
  trước. Rê chuột lên dòng lỗi thì hiện tooltip có nội dung lỗi.
- **Dòng thông báo dưới editor**, vd. `✕ Line 4, column 3: Expected ',' between properties`.
- Sửa xong thì mọi đánh dấu tự biến mất.

**Thông báo dễ hiểu và đúng vị trí:**
- Thông báo lỗi của `JSON.parse` trong trình duyệt thay đổi theo phiên bản và thường không có vị trí (vd. với
  `tru`), nên app dùng một bộ kiểm tra JSON riêng (`scanJson`).
- Các lỗi được báo:
  - thiếu `,` giữa các thuộc tính hoặc giữa các phần tử mảng;
  - thiếu `:`;
  - tên thuộc tính không có nháy kép, hoặc dùng nháy đơn;
  - giá trị sai (`tru` → gợi ý true/false/null), số sai;
  - chuỗi chưa đóng, escape sai;
  - dấu phẩy thừa (trỏ đúng vào dấu phẩy);
  - thiếu `}` / `]`; còn nội dung thừa sau JSON.

**Không bị coi là lỗi:**
- comment `//` và `/* */` (bỏ khi gửi, xem V29);
- dấu phẩy thừa còn lại khi comment dòng cuối;
- biến `{{var}}`, kể cả khi đứng làm giá trị không có nháy (`"n": {{count}}`) hoặc cả body là `{{payload}}`;
- body rỗng; ngôn ngữ khác JSON thì không kiểm tra.

**An toàn khi đang gõ:** gạch chân là một phần tử phủ lên trong dòng, không có chữ và `contenteditable=false`, nên
nội dung body, con trỏ và undo không bị ảnh hưởng.

**Kiểm thử (`tests/check_json_lint.py`, mới):**
- **Bộ kiểm tra:** JSON hợp lệ, comment, dấu phẩy thừa khi có comment và biến đều không bị báo lỗi. Thiếu dấu phẩy
  được báo đúng dòng / cột; dấu phẩy thừa trỏ vào dấu phẩy; `tru` gạch chân đủ 3 ký tự; JSON chưa đóng cũng được
  báo.
- **Trong editor:**
  - có dòng thông báo "Line 4, column 3", dòng 4 có đánh dấu, gạch chân phủ cả `"type"`, text body không đổi;
  - gõ thêm dấu phẩy thì đánh dấu biến mất; gõ sai lại thì đánh dấu quay lại đúng dòng;
  - đổi sang Text thì không kiểm tra nữa.

# V48 — Lệnh cURL được tạo ra chạy lỗi trong terminal

**Nguyên nhân:**
1. **Dùng `--data-raw`:** bản cURL cũ trên một số máy (và một số công cụ) không nhận option này. Postman tạo
   `--data`.
2. **Escape sai dấu nháy:**
   - trong chuỗi `'…'`, dấu `'` được nhân đôi thành `''`. Đó là cách của SQL / PowerShell; bash / zsh / Git Bash
     hiểu thành hai chuỗi ghép lại nên lệnh hỏng (vd. `"name": "O'Brien"`);
   - chế độ nháy kép không escape `"` / `$` / `` ` ``;
   - URL không được escape gì.
3. **Comment `//` trong body JSON** bị đưa nguyên vào lệnh, nên server nhận JSON sai. Khi bấm Send thì comment đã
   được bỏ.

**Sửa (Code laboratory › cURL, source + dist):**
- Dùng **`--data`**. Chỉ khi body bắt đầu bằng `@` mới giữ `--data-raw`, vì `--data` sẽ hiểu `@…` là tên file.
- Quote theo chuẩn POSIX:
  - nháy đơn: `'` → `'\''`;
  - nháy kép: escape `\ " $ `` ` ``;
  - áp dụng cho URL, header, body, form.
- Bỏ comment trong body JSON giống như khi Send (`AEWAppFixes.cleanBody`).
- Các chỗ khác sinh lệnh cURL cũng chuyển sang `--data`: Copy cURL trong History, Runner console, log của Flow,
  ví dụ request trong trang Documentation của collection (vẫn tô màu JSON), Trace detail (source).
- Bundle core đổi tên thành `index-v79.js`.

**Kiểm thử (`tests/check_curl_snippet.py`, mới):**
- Request có comment trong JSON, `"O'Brien"`, `"say \"hi\" $HOME `id`"`, header `X-Quote: it's` và URL có `%25`.
- Lấy lệnh cURL từ Code laboratory ở cả hai chế độ nháy đơn / nháy kép và **chạy thật bằng bash** tới một echo
  server:
  - trả về 200;
  - path, body JSON và header nhận được đúng hệt;
  - trong lệnh có `--data`, không có `--data-raw` và không còn comment.

# V49 — Code snippet không cập nhật khi sửa request

**Nguyên nhân:** snippet trong Code laboratory chỉ được tạo khi mở panel, đổi ngôn ngữ hoặc chuyển tab. Sửa method,
URL, params, headers, auth hay body khi panel đang mở thì snippet giữ nguyên nội dung cũ.

**Sửa (`app-fixes.js`):**
- Khi panel Code đang mở, mọi thay đổi trên request (gõ, chọn dropdown, tick / xoá dòng trong bảng, gõ trong Body
  editor) sẽ tạo lại snippet sau khoảng 0,2 s, bằng chính hàm tạo snippet của app. Áp dụng cho mọi ngôn ngữ, không
  riêng cURL.
- Thay đổi ở ô tìm kiếm, trong Engineering Center, trong hộp thoại hoặc trong chính panel Code thì bỏ qua.
- Panel đóng thì không tốn công tạo lại; mở lên luôn là bản mới nhất.

**Kiểm thử (`tests/check_snippet_live.py`, mới):** khi panel đang mở, snippet tự cập nhật lần lượt sau khi:
- gõ URL;
- chọn method PUT trong menu method;
- gõ header `X-Trace-Id: abc-123` trong bảng Headers;
- gõ `"live": true` trong Body editor.

Đóng panel, sửa URL rồi mở lại thì snippet có URL mới.

# V61 — Comment trong body XML hoạt động như JSON

**Trước đây:**
- Ctrl+/ chỉ bọc **một dòng** bằng `<!-- … -->`. Comment dòng mở tag (vd. `<ns3:PHHoiTin …>`) thì thẻ đóng
  `</ns3:PHHoiTin>` vẫn còn, nên XML sai.
- Phần comment **vẫn được gửi** lên server (với JSON thì comment bị bỏ khi gửi).

**Giờ:**
- **Ctrl+/ trên dòng mở tag** (không bôi đen gì) tắt **cả element**, từ dòng đó tới dòng thẻ đóng tương ứng (đếm cả
  thẻ cùng tên lồng nhau), nên body luôn đúng cú pháp. Nhấn Ctrl+/ lần nữa trên dòng đó thì bật lại cả khối, đúng y
  nguyên.
- **Dòng lá** (`<a>1</a>`) hoặc **vùng đang bôi đen**: comment đúng những dòng đó, như trước.
- **Khi gửi:**
  - `<!-- … -->` bị **bỏ** (`AEWShared.cleanBody`), giống `//` trong JSON;
  - comment đứng riêng một dòng thì bỏ luôn dòng đó;
  - `<![CDATA[ … ]]>` giữ nguyên, kể cả khi bên trong có `<!--`;
  - comment chưa đóng thì body gửi nguyên văn.
- **HTML** (`<!DOCTYPE html>` / `<html>`) và text không phải XML **giữ nguyên comment**.
- **Lệnh cURL / snippet** cũng gửi đúng phần XML đang bật.

**Kiểm thử:**
- **`tests/check_xml_comments.py` (mới), với body SOAP thật:**
  - Ctrl+/ trên `<ns3:PHHoiTin …>` → dòng 3–7 thành comment; phần còn lại vẫn là XML hợp lệ (`ElementTree`);
  - Send: server nhận XML **không còn** PHHoiTin / comment, CDATA giữ nguyên, XML hợp lệ; snippet cURL cũng vậy;
  - Ctrl+/ lần nữa → body trở lại y nguyên;
  - dòng lá chỉ comment dòng đó; vùng bôi đen 2 dòng → đúng 2 dòng;
  - HTML giữ comment.
- **`tests/js/aew-shared.test.mjs`:** thêm test `cleanBody` cho XML / CDATA / comment chưa đóng / HTML / JSON / cURL
  (10/10 pass).
- Các test Ctrl+/, JSONC, cURL, màu XML, Enter và test chung vẫn pass.

# V62 — Sửa hai lỗi của V61 khi comment XML

Bạn báo: comment một dòng thì cả đoạn bên dưới bị comment, còn chính dòng đó lại hiện màu trắng như chưa comment.
Đã dựng lại đúng trường hợp này trên bản V61: **5 dòng** bị comment, và dòng đầu **không còn chút màu comment nào**.

1. **Comment cả element:** V61 cố ý mở rộng Ctrl+/ trên dòng mở tag thành cả element, nhưng đó không phải điều bạn
   muốn. **Đã bỏ.** Giờ Ctrl+/ comment **đúng dòng có con trỏ**, hoặc đúng các dòng đang bôi đen, giống VS Code và
   Postman. Muốn tắt cả element thì bôi đen từ thẻ mở tới thẻ đóng rồi bấm Ctrl+/.
2. **Dòng comment bị trắng:**
   - Bộ tô màu comment của **JSON** (`//`, `/* */`, từ V30) cũng chạy trên body XML. Dòng có
     `xmlns:ns2="http://www.endpoint…"` chứa `//` nên bị coi là bắt đầu comment JSON.
   - Bộ này gỡ màu comment XML của cả dòng rồi tô lại sai, nên dòng hiện trắng.
   - **Sửa:** bộ tô comment JSON giờ **chỉ chạy khi body là JSON**. Dòng `<!-- … -->` trong XML xám nghiêng từ đầu tới
     cuối.

**Vẫn giữ từ V61:** phần `<!-- … -->` được bỏ khi gửi (CDATA giữ nguyên, HTML giữ comment), cURL / snippet cũng vậy.
Lưu ý: nếu chỉ comment thẻ mở mà không comment thẻ đóng thì XML gửi đi sẽ sai, như khi comment dòng `"a": {` trong
JSON.

**Kiểm thử (`tests/check_xml_comments.py`, cập nhật):**
- Ctrl+/ trên dòng mở tag có xmlns URL → **chỉ 1 dòng** bị comment, và lớp màu comment phủ **toàn bộ** chữ của dòng
  (nghiêng).
- Bấm lần nữa → trở lại y nguyên.
- Bôi đen dòng 3–7 → cả element bị comment; Send → server nhận XML hợp lệ không có element đó; cURL cũng vậy.
- Chạy cùng kiểm tra trên bản V61 thì thấy đúng 2 lỗi bạn báo: 5 dòng bị comment, không có màu comment.
