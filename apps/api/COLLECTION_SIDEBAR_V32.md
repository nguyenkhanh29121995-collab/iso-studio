# V32 — Mở trang collection bằng double-click, menu chuột phải có Overview, chevron rõ ràng

## Hành vi click trong sidebar
**Trước đây:** một click vào collection vừa mở trang collection vừa giữ collection ở trạng thái mở rộng. Vì vậy
không thể thu gọn collection bằng một click (click bị "đè" lên thao tác collapse); double-click lại là đổi tên
inline.

**Bây giờ:**
- **Một click:** chỉ mở rộng / thu gọn collection, như mọi node khác trong cây.
- **Double-click:** mở trang collection, và collection được để ở trạng thái mở rộng.
  - Double-click được tự nhận diện theo thời gian (≤ 450 ms) và vị trí con trỏ (lệch < 8 px), không dựa vào
    element. Lý do: click đầu làm cây vẽ lại và có thể dịch các dòng, nên `dblclick` gốc của trình duyệt không bắn,
    hoặc click thứ hai rơi vào dòng khác. Click thứ hai bị chặn, nên không vô tình mở request nằm dưới con trỏ.
  - Đổi tên inline bằng double-click được bỏ. Vẫn đổi tên được qua chuột phải › *Rename collection* hoặc `F2` trên
    trang collection.

## Menu chuột phải của collection
Thêm vào đầu menu: **Overview** (in đậm), **Documentation**, **Runs**, **Changelog**, rồi một đường kẻ ngăn với các
mục có sẵn (Add request, Rename, Duplicate, Run, Export, …). Mỗi mục mở trang collection ở đúng tab đó.

## Chevron trong cây
Ký tự `▸` 10px được thay bằng chevron vẽ bằng viền: vùng bấm 18 × 18 px, sáng lên khi rê chuột vào dòng, có nền khi
rê vào chính chevron. Hiệu ứng xoay khi mở rộng giữ như cũ.

## Kiểm thử (`tests/check_collection_tab.py`)
- Double-click mở trang collection và không bật đổi tên inline.
- Một click đảo trạng thái mở rộng mà không mở tab mới; click lần nữa thì trở lại như cũ.
- Menu chuột phải có Overview / Documentation / Runs / Changelog; chọn *Runs* thì mở đúng tab Runs và đóng menu.
- Chevron rộng ≥ 16 px.

# V33 — Double-click vào menu, collection, tab… không còn bôi đen chữ

**Nguyên nhân.** Double-click (và triple-click) là thao tác chọn từ / chọn dòng mặc định của trình duyệt, nên
double-click vào collection, mục menu, tab hay nút đều bôi đen chữ.

**Sửa (`app-fixes.js`):**
- **Chặn chọn chữ khi double/triple-click trên các phần giao diện:** `mousedown` có `detail ≥ 2` bị
  `preventDefault()` khi không nằm trong vùng nội dung. Sự kiện click / dblclick vẫn chạy bình thường, nên
  double-click mở collection, ghim tab preview… vẫn hoạt động.
- **Vùng nội dung vẫn chọn chữ như cũ:** input, textarea, Body editor, ô soạn script, response, tài liệu (Docs và
  Markdown), diff, changelog, console, bảng dữ liệu, Help, các khối `pre` / `code`. Kéo chuột để chọn vẫn dùng được
  ở mọi nơi.
- **Thêm `user-select: none`** cho các phần chắc chắn không cần copy chữ: dòng trong cây sidebar, rail, tab strip,
  sub-tab, menu, nút, dropdown, thanh công cụ, mục lục docs, snippets, chỉ số Overview, dòng History.
- **Dọn vùng chọn còn sót** nếu double-click vẫn tạo được (vd. trên dòng vừa được vẽ lại).

**Kiểm thử (`tests/check_dblclick_select.py`, mới):**
- double-click vào sub-tab request, tab ở tab strip, nút Send, sub-tab response, request trong sidebar, collection
  (mở trang collection), tab của trang collection, tiêu đề collection, mục trong menu chuột phải → không có chữ
  nào bị chọn;
- double-click trong ô URL và trên tiêu đề tài liệu → vẫn chọn được từ.

# V34 — Click mở collection, đóng bằng chevron; chevron không lệch khi hover

**Hành vi click (giống Postman):**
- **Click vào tên / dòng collection:** mở rộng collection nếu đang thu gọn. Nếu collection đã mở thì click không làm
  gì, **không thu gọn**.
- **Click vào chevron bên trái:** mở rộng / thu gọn.
- **Double-click:** mở trang collection, như V32.

**Chevron bị lệch khi hover (lỗi của V32):** app xoay cả hộp `.caret` 90° khi mở rộng (`.node.open .caret
{transform: rotate(90deg)}`). Hộp 18px có `margin-left` âm và nền khi hover, nên khi xoay thì nền hover và mũi tên bị
lệch khỏi tâm.

**Sửa:**
- Hộp `.caret` không xoay nữa (`transform: none`).
- Chỉ mũi tên (`::before`) xoay giữa `rotate(-45deg)` (đóng) và `rotate(45deg)` (mở), có hiệu ứng chuyển động và bù
  1px để luôn nằm giữa hộp.
- Hộp 20 × 20 px, bo góc 5px, có nền khi hover vào chevron.

**Kiểm thử (`tests/check_collection_tab.py`):**
- click vào tên khi đang đóng → mở, không mở tab; click lần nữa → vẫn mở;
- chevron → đóng; chevron → mở;
- vị trí và kích thước hộp chevron không đổi khi hover; `transform` của hộp là `none`.

# V35 — Double-click vào chevron mở nhầm tab; app vẫn chạy 2 runtime sau khi mở Flows

## Double-click vào chevron
**Triệu chứng:** bấm nhanh 2 lần vào mũi tên thu gọn thì mở ra một tab (trang collection hoặc một request).

**Nguyên nhân:**
1. Cơ chế nhận diện double-click của V32 tính cả click vào chevron.
2. Khi thu gọn / mở rộng, cây vẽ lại và **vị trí cuộn của sidebar bị lệch** (dòng vừa bấm trôi khoảng 30px).
   Click thứ hai vì thế rơi vào dòng khác — thường là một request — và mở request đó.

**Sửa:**
- Click vào chevron không bao giờ được tính là double-click. Click thứ hai ở cùng chỗ trong vòng 450 ms sau một
  click chevron được chuyển cho chính chevron đó (thu gọn / mở rộng lần nữa), dù cây có dịch dưới con trỏ.
- **Giữ nguyên vị trí dòng khi thu gọn / mở rộng (`app-fixes.js`):** sau mỗi click vào một node, `scrollTop` của
  sidebar được bù sao cho dòng vừa bấm đứng yên ở chỗ cũ.
- Native `dblclick` trên chevron bị chặn, nên không bật đổi tên và không mở trang collection.

## App vẫn chạy 2 runtime sau khi mở Flows (sót lại từ V28)
V28 đã cho các chunk (Workflow Studio, Engineering Center…) import `./index-v71.js` thay vì bản cũ. Nhưng
`index.html` tải `/assets/index-v71.js?v=…`. Có query string nên URL khác nhau, và trình duyệt coi đó là **2 module
khác nhau**: mở Flows là runtime chạy lần thứ hai, với state riêng. Đã xác nhận trên bản v34: `window.__AEW` bị gán
2 lần sau khi mở Flows. Hệ quả là các lỗi kiểu "Cannot read properties of undefined (reading 'open')", click bị xử
lý hai lần, active tab chập chờn.

**Sửa:**
- Bundle core đổi tên thành **`index-v72.js`** và được tải **không có query string**, nên chunk và trang dùng đúng
  một URL. Các chunk cũng đổi tên `*-v72.js` để không bị cache cũ.
- **Quy tắc từ nay:** khi sửa bundle core thì đổi tên file (v73, …) và cập nhật import trong các chunk; không dùng
  `?v=` cho bundle core.

## Kiểm thử
- **`check_collection_tab.py`:** double-click chevron không đổi số tab hay tab đang mở, trạng thái mở rộng trở lại
  như cũ (2 lần đảo), không bật đổi tên.
- **`check_app_fixes.py`:**
  - sidebar có 13 collection và đã cuộn; click chevron thì dòng không xê dịch; double-click chevron không mở gì;
  - mở Flows thì `window.__AEW` vẫn là cùng một đối tượng (chỉ một runtime).

# V50 — Thanh tab của trang collection (Overview … Changelog) thiếu scrollbar

**Nguyên nhân:**
- Thanh tab cuộn ngang được (`overflow-x: auto`) nhưng scrollbar bị ẩn (`scrollbar-width: none`).
- Theme lại có rule `* { scrollbar-width: thin }` đè lên. Thêm vào đó, mỗi tab có `margin-bottom: -1px` làm hàng
  tab cao hơn khung 1px, nên xuất hiện một **scrollbar dọc bị bẹp** ở mép phải (hai mũi tên ▲▼ nhỏ trong ảnh), còn
  scrollbar ngang thì không thấy.

**Sửa:**
- Hàng tab **không bao giờ cuộn dọc** (`overflow-y: hidden`), bỏ margin âm.
- Khi trang hẹp, có **scrollbar ngang mảnh**, màu theo theme; trang đủ rộng thì không có gì để cuộn.
- **Lăn chuột** trên hàng tab thì cuộn ngang.
- Chọn một tab đang khuất thì hàng tab tự cuộn cho tab đó hiện ra.

**Kiểm thử (`tests/check_ct_tabs_scroll.py`, mới):**
- **Trang rộng:** không cuộn dọc, không có gì để cuộn ngang.
- **Trang hẹp (440px):** cuộn ngang được, scrollbar mảnh (không bị ẩn), lăn chuột cuộn ngang, chọn Changelog thì tab
  đó nằm trong vùng nhìn thấy.

# V51 — Authorization của collection có OAuth 2.0 như ở request

Trước đây collection chỉ có No Auth / Bearer Token / Basic Auth / API Key, ít hơn request (request có thêm
**OAuth 2.0**).

**Thêm OAuth 2.0 vào Collection › Authorization:**
- **Các ô:**
  - Access token (ô bí mật, có nút 👁);
  - Token URL;
  - Grant type: Client credentials / Refresh token / Authorization code;
  - Client ID, Client secret, Scope;
  - Refresh token (chỉ khi grant là refresh token);
  - Authorization code, Redirect URI, PKCE code verifier (chỉ khi grant là authorization code).

  Mọi ô dùng được `{{biến}}`, lấy giá trị từ environment đang dùng rồi tới biến của collection.
- **Get new access token:** gọi `/api/oauth/token` (cùng cơ chế với request), lưu access token và refresh token
  (nếu có) vào collection, rồi hiện "Token fetched …". Lỗi thì hiện ngay cạnh nút.
- **Request đặt "Inherit auth from parent"** gửi `Authorization: Bearer <access token>`, cả khi Send lẫn trong
  Collection Runner. Phần Preview hiện đúng header đó.
- **Export Postman** ghi `auth.type = "oauth2"` (accessToken, accessTokenUrl, grant_type, clientId, clientSecret,
  scope, redirect_uri).

**Kiểm thử (`tests/check_collection_oauth2.py`, mới):** dùng một identity provider giả.
- Chọn OAuth 2.0 bằng dropdown; nhập Token URL `{{idp}}/oauth/token` và Client secret `{{clientSecret}}`.
- Bấm Get new access token:
  - IdP nhận `grant_type=client_credentials`, đúng scope, client ID và secret đã thay biến;
  - collection lưu `tok-123` và `r-1`, Preview hiện `Bearer tok-123`.
- Send một request inherit: server nhận `Authorization: Bearer tok-123`.
- File export có `oauth2` với accessToken và accessTokenUrl.
