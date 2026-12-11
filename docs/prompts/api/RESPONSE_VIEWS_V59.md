# V59 — Response lớn: Tree và Pretty nhanh hơn nhiều lần

## Đo (`tools/bench_response_views.py`, mới)
Response JSON lồng nhau 1,2 MB (2.000 hồ sơ) và một mảng 20.000 phần tử (642 KB → 80.000 dòng khi Pretty).

| | Trước | Sau |
|---|---|---|
| Chuyển sang **Tree** | 1.077 ms | **58 ms** |
| HTML mà Tree tạo ra | **20 MB** | **1 KB** |
| Mở một nút có 2.000 con | 1.227 ms | **71 ms** (hiện 300 đầu, xem dưới) |
| Pretty → **Show all** (80.000 dòng) | 4.780 ms | **476 ms** |
| Cuộn hết 80.000 dòng (20 bước) | 14.584 ms (~730 ms / khung hình) | **1.081 ms** (~54 ms / khung hình) |
| Số dòng thật sự nằm trong trang sau Show all | 80.002 | **200–600** |

## Tree (`frontend/public/response-tree.js`)
**Nguyên nhân chậm:**
- Tree cũ dựng **mọi** nút ngay từ đầu, kể cả nút đang đóng.
- Mỗi object còn chép **toàn bộ** giá trị con của nó vào thuộc tính `data-res-value`: object cha chứa con, con lại
  chứa cháu…, nên HTML phình theo cấp số.
- Mỗi lần mở / đóng một nút lại vẽ lại cả cây.

**Giờ:**
- Chỉ dựng nút con **khi mở**. Mặc định vẫn như cũ: từ cấp 2 trở đi đóng.
- Mở / đóng **tại chỗ**, không vẽ lại cả cây. Trạng thái mở được nhớ khi đổi chế độ xem.
- Object / mảng lớn hiện **300 con mỗi lần**, kèm "Show 300 more · Show all N".
- Nhãn hiện số phần tử: `[2,000]`, `{3}` (thay cho `[…]` / `{…}`).
- Giá trị của một nút chỉ được lấy **khi cần** (menu chuột phải: Copy value, Create Variable, Add Assertion…), không
  lưu sẵn trong trang.
- Giữ nguyên class, định dạng JSONPath và `t.treeExpanded`, nên giao diện, menu chuột phải và Find chạy như cũ.

## Pretty / Raw rất dài (`frontend/public/response-virtual.js`)
**Nguyên nhân chậm:** "Show all" đưa 80.000 dòng vào trang. Dựng mất ~5 s, và mỗi khung hình khi cuộn lại phải tính
lại bố cục cả danh sách. Mọi đoạn code khác tìm kiếm trên trang (`querySelectorAll`) cũng chậm theo.

**Giờ:**
- Khi có hơn 3.000 dòng, các dòng được giữ dạng HTML theo **khối 200 dòng**. Một khối chỉ thành DOM khi gần vùng
  đang nhìn (IntersectionObserver, biên 1.200 px). Khi ra xa, nó trở lại thành khoảng trống đúng chiều cao đã đo.
- **Chạy được khi bật Wrap:** chiều cao ước tính trước, đo thật khi hiện.
- **Không xoá khối đang được dùng:** khối chứa vùng đang bôi đen hoặc đang có focus được giữ lại.
- **Gập / mở khối, "+N chars", Copy, Download** chạy như cũ (renderer vẫn tạo dòng như trước, chỉ không đưa hết vào
  trang).
- **Find (V56) trên chế độ này:**
  - đếm trên **toàn bộ** nội dung, kể cả dòng chưa hiện;
  - chuyển tới kết quả nào thì khối đó được dựng ra và cuộn tới;
  - tô sáng các kết quả đang nằm trong trang.

**Thay đổi trong lõi app** (`workspaceRuntime.js`, cũng đã áp vào bundle đang chạy → `index-v80.js`):
- `renderResponseTree` dùng `AEWResponseTree` khi có;
- trình vẽ code giữ thêm text của từng dòng và gọi `AEWVirtualCode.mount` khi có nhiều dòng.

## Kiểm thử
- **`tests/check_response_big_views.py` (mới):**
  - **Tree:** HTML < 50 KB; mở nút tại chỗ (cây không bị vẽ lại); 300 → 600 → 2.000 con; nhãn `[2,000]`; trạng
    thái nhớ khi đổi chế độ xem; chuột phải lấy đúng giá trị `{"page": 1}`.
  - **Pretty:** 80.002 dòng nhưng < 1.500 dòng trong trang; cuộn tới cuối thấy dòng 80002.
  - **Find:** `"value 19999"` → "1 of 1" và kết quả ở cuối được dựng ra; `value 1999` → 11 kết quả, chuyển kết quả
    có tô sáng.
- **Test cũ được cập nhật:**
  - `check_v44_large_response`: đếm dòng qua `AEWVirtualCode` và kiểm tra thêm "ít dòng trong trang";
  - `check_tree_long_values`: bấm "Show all" vì object có 302 trường.
- Các test response khác (V35, V36, V91, V92, history, compare, find) và các test chung vẫn pass.

## Cuộn có bị khựng không? (đo thêm, V59b)
Đo trên 80.000 dòng sau "Show all":
- **Cuộn bằng con lăn / touchpad** (150 nấc × 120 px, khoảng 18.000 px):
  - khung hình trung vị **16,7 ms**, p95 **16,8 ms**, tức giữ ~60 fps;
  - khung dài nhất 50 ms; **không có khung nào > 50 ms**;
  - các khối được dựng sẵn khi còn cách vùng nhìn 1.200 px, nên khi cuộn bình thường dòng đã có trước khi tới nơi.
- **Nhảy xa** (kéo thanh cuộn tới 25 / 50 / 90 / 100%, Ctrl+End, Find nhảy tới kết quả xa):
  - bản đầu của V59 cần **2 khung hình** (~60–100 ms) mới có chữ, tức thấy một thoáng trống;
  - **đã sửa:** sự kiện `scroll` (chạy trước khi vẽ) dựng ngay các khối nằm trong vùng nhìn, tìm khối bằng tìm kiếm nhị
    phân, nên chữ có **ngay ở khung hình đầu tiên** (~30–45 ms cho khung đó).
- `check_response_big_views.py` kiểm tra thêm: cuộn bằng con lăn không có khung > 120 ms và p95 < 40 ms; nhảy tới 4
  vị trí thì ngay khung hình đầu đã có dòng ở giữa vùng nhìn.

# V60 — Màu cú pháp cho XML / HTML (body request và response)

**Trước đây:** chỉ JSON có màu. Body ở chế độ `xml` / `html` và response XML / HTML (Pretty) hiện toàn chữ trắng,
không phân biệt tag, thuộc tính, giá trị.

**Giờ:**
- **Bộ tô màu mới `AEWShared.highlightMarkup(line)`** (`frontend/public/aew-shared.js`) dùng chung class màu với JSON
  nên **theme nào cũng có màu**:

| Thành phần | Class (màu như JSON) |
|---|---|
| tên tag (`soap:Envelope`, `div`, `?xml`, `!DOCTYPE`) | `j-k` (màu key) |
| thuộc tính (`xmlns:soap`, `class`, `id`) | `j-b` |
| giá trị thuộc tính (`"200"`, `'x'`, `x`) | `j-s` (màu chuỗi) |
| `<` `</` `>` `/>` `=` `<![CDATA[` `]]>` | `j-p` |
| comment `<!-- … -->` | `j-c` (xám nghiêng) |
| entity `&amp;` `&#39;` | `j-n` |
| chữ giữa các tag | màu chữ thường |

- **Body editor** (`xml`, `html`):
  - có màu khi mở và khi đang gõ;
  - Enter / Backspace nối dòng vẫn giữ màu (như V44 cho JSON).
- **Response** XML / HTML ở **Pretty** có màu, gập / mở khối vẫn như cũ.
- **Không đổi:**
  - Raw vẫn hiện nguyên văn không tô màu (giống JSON);
  - Text không tô màu.
- Tô màu theo **từng dòng**: comment / CDATA trải nhiều dòng chỉ tô ở dòng đầu.
- Mọi ký tự đều được escape, chữ hiển thị đúng y nguyên.

**Thay đổi trong lõi** (`workspaceRuntime.js` + bundle đang chạy → `index-v81.js`):
- `hlFor(lang, text)`;
- `renderCode` nhận ngôn ngữ thay cho cờ JSON;
- Body editor, `recolourBodyRows` và hàm tô lại dòng khi gõ chấp nhận `json | xml | html`.

**Kiểm thử:**
- **`tests/check_markup_colors.py` (mới):**
  - response SOAP / XML (có `<?xml`, namespace, comment, entity) và HTML (`<!DOCTYPE`, `class`) ở Pretty có màu khác
    nhau cho tag / thuộc tính / giá trị / dấu `<>`; Raw không tô;
  - body `xml` có màu, gõ dòng mới bằng Enter vẫn có màu và lưu đúng; `html` có màu; `text` không tô.
- **`tests/js/aew-shared.test.mjs`:** thêm test bộ tô màu — chữ sau khi bỏ thẻ trùng y nguyên đầu vào (kể cả
  `<![CDATA[a<b]]>`, `a < b && c`, `onclick="alert('<x>')"`) và không lọt thẻ HTML lạ.
- Các test body (Enter, dán, JSONC, lint, Ctrl+/), response (find, big views, V35, V36) và test chung vẫn pass.
