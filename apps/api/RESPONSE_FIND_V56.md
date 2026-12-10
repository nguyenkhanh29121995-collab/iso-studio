# V56 — Tìm kiếm trong response như Postman

## Cách dùng
- **Mở thanh tìm kiếm:**
  - bấm nút 🔍 trên thanh công cụ của response (cạnh Wrap); hoặc
  - **Ctrl+F** (⌘F trên Mac) khi đang ở trong vùng response hoặc chuột đang trỏ vào đó.

  Đang gõ ở chỗ khác (URL, Body…) thì Ctrl+F vẫn là tìm kiếm của trình duyệt.
- **Thanh tìm kiếm** nổi ở góc trên bên phải vùng response, giống Postman / VS Code:
  - ô tìm;
  - **Aa** phân biệt hoa thường (Alt+C), **ab** khớp nguyên từ (Alt+W), **.\*** biểu thức chính quy (Alt+R);
  - **"5 of 11"**;
  - ↑ / ↓ (Shift+Enter / Enter, Shift+F3 / F3) để chuyển kết quả, ✕ (Esc) để đóng.
- **Hiển thị kết quả:** mọi kết quả được tô vàng nhạt, kết quả đang chọn tô vàng đậm và tự cuộn tới. Biểu thức
  chính quy sai thì báo "Invalid regular expression".
- **Dùng được trong các chế độ** Pretty, Raw, Tree, Table. Đổi chế độ, gửi request mới, gập / mở khối hay bật Wrap
  thì kết quả tự tính lại, vị trí đang chọn được giữ.
- **Response rất dài** (chỉ hiện các dòng đầu, có "Show more"): app vẫn đếm cả phần chưa hiện, vd. "0 shown · 9 more
  in hidden lines · Show all". Bấm vào đó thì hiện toàn bộ và tìm trên tất cả.
- Bôi đen một đoạn trong response rồi bấm Ctrl+F thì đoạn đó được điền sẵn vào ô tìm.
- Nếu response được hiển thị bằng Monaco, nút 🔍 / Ctrl+F mở thanh tìm kiếm có sẵn của Monaco.

## Thay cho ô "Search body" cũ
Ô cũ vẽ lại toàn bộ response mỗi lần gõ phím (chèn `<mark>`). Thanh mới tô sáng bằng **CSS Custom Highlight API**,
**không sửa DOM của response**, nên không ảnh hưởng tới copy, gập / mở khối hay con trỏ. Test V44 (response lớn)
được cập nhật sang thanh mới.

## Kiểm thử (`tests/check_response_find.py`, mới)
Dùng response JSON thật từ một server giả lập:
- 🔍 mở thanh và đặt con trỏ vào ô tìm; ô cũ được ẩn;
- "return" → "1 of 5", đúng 5 vùng tô sáng; Enter / Shift+Enter đi vòng;
- Aa (bấm và Alt+C), nguyên từ, regex `\d{3}`, regex sai;
- sang Raw thì kết quả tự tính lại; Esc đóng và xoá tô sáng;
- Ctrl+F khi chuột ở response mở lại với từ khoá cũ; Ctrl+F khi đang gõ URL không bị chặn;
- response dài: đếm 9 kết quả trong phần ẩn, bấm "Show all" thì "1 of 9".

Các test response khác (V35, V44, V51, history, compare) và các test chung vẫn pass.

# V58 — Tree view bị mất phần cuối của giá trị dài

**Nguyên nhân:**
- Trong Tree, mỗi giá trị là một đoạn chữ liền. Giá trị **không có khoảng trắng** (vd. `creditInstitutionsPcb_label`
  = `["FC_EVN","FC_MIRAE_ASSET",…,"BANK_…"]`, hay JSON nằm trong chuỗi) không được xuống dòng, nên chạy tràn ra
  ngoài mép phải.
- Khung Tree lại không có thanh cuộn ngang cho phần tràn (`scrollWidth == clientWidth`), nên **phần cuối của giá trị
  biến mất**. Đo lại trường hợp này: chuỗi kéo dài tới x = 3451 px trong khi khung Tree kết thúc ở x = 1541 px.

**Sửa:**
- Giá trị trong Tree được ngắt dòng ở bất kỳ vị trí nào khi cần (`overflow-wrap: anywhere`), giống Pretty khi bật
  Wrap, nên mọi ký tự đều nằm trong khung.
- Giá trị có khoảng trắng vẫn xuống dòng như cũ.

Thay đổi nằm trong `frontend/src/styles/workspace.css` và `app-fixes.js` (bản đang chạy).

**Kiểm thử (`tests/check_tree_long_values.py`, mới):**
- Response có một chuỗi token rất dài không khoảng trắng, một mảng JSON nằm trong chuỗi, 300 trường khác và
  `LAST_KEY` ở cuối.
- Trong Tree, cả hai giá trị dài đều nằm trong khung và được ngắt thành nhiều dòng.
- Có đủ tới `LAST_KEY`, và cuộn xuống cuối thì thấy được `LAST_KEY`.

# V78 — Thanh Find nằm đè lên menu theme (lỗi giao diện)

**Lỗi:** mở thanh tìm kiếm trong response rồi mở menu chọn theme (hoặc menu environment / thông báo trên thanh trên
cùng) thì thanh Find **đè lên menu**, như ảnh bạn gửi.

**Nguyên nhân:**
- Thanh Find được gắn thẳng vào `<body>` với `z-index: 9000`.
- Toàn bộ app nằm trong `#root` (một lớp xếp chồng có `z-index: 1`); menu theme (`z-index: 80`) nằm trong thanh trên
  cùng (`z-index: 50`) **bên trong** `#root`.
- Vì vậy mọi thứ trong app, kể cả menu, đều nằm dưới thanh Find.

**Sửa (`response-find.js`):** thanh Find giờ được gắn **vào trong `#root`** với `z-index: 40`.
- Vẫn nổi trên nội dung response.
- Nằm **dưới** thanh trên cùng (50) cùng các menu của nó, và dưới mọi hộp thoại / popup (≥ 500).

**Kiểm thử (`tests/check_find_bar_layering.py`, mới):**
- Mở Find, mở menu theme, đặt thanh Find chồng dưới menu: ở 3 điểm chồng nhau, phần tử trên cùng đều là **menu**.
- Đóng menu thì thanh Find vẫn nằm **trên** response.
- Bản cũ (9000, gắn vào body) fail đúng ở kiểm tra này.
- Các test Find / response lớn / JSONPath filter vẫn pass.

# V91 — Find in response bị đơ khi gõ

**Đo (response JSON 1,2 MB, view Pretty, gõ "name"):** trước sửa một lần tìm mất ~1,2 s, chặn giao diện.
**Nguyên nhân:** với mỗi kết quả khớp, code gọi `Range.getClientRects()` để bỏ qua dòng bị gập; mỗi lần ~1,6 ms → 668
kết quả ≈ 1 s, và chạy lại ở **mỗi phím gõ**.
**Sửa (`response-find.js`):**
- Kiểm tra "dòng có đang hiện không" theo **phần tử chứa** (`checkVisibility`, có cache), không theo từng kết quả.
- Chỉ tìm khi ngừng gõ ~90 ms; Enter chạy ngay nếu còn đang chờ.
- Bản Pretty của toàn response (dùng để đếm "n of N") chỉ tính một lần cho mỗi response.
**Sau sửa:** một lần tìm "n" ≈ 60 ms; Raw / Show all / Tree vẫn < 40 ms.

# V97 — Kéo splitter lên / xuống thì thanh Find đứng yên một chỗ

**Nguyên nhân:**
- Thanh Find nổi (`position: fixed`) và chỉ được đặt lại vị trí khi cuộn trang hoặc đổi kích thước cửa sổ.
- Kéo splitter giữa request / response làm khung response di chuyển mà **không** sinh hai sự kiện đó, nên thanh Find
  nằm lại chỗ cũ, đè lên phần request.

**Sửa (`response-find.js`):** thanh Find được đặt lại (tối đa 1 lần mỗi khung hình) khi:
- khung response hoặc vùng chứa nó đổi kích thước (`ResizeObserver`);
- đang kéo chuột (splitter) và khi thả chuột;
- sau các hiệu ứng thu / mở pane.

**Test:** `tests/check_find_bar_follows_panel.py` (mới).
- Mở Find, kéo splitter lên 220 px rồi xuống 160 px: thanh Find giữ đúng khoảng cách 6 px với mép trên khung
  response.
- Bản V96 fail (thanh Find bị bỏ lại cách 275 px).
- Các test Find, response lớn, splitter vẫn pass.
