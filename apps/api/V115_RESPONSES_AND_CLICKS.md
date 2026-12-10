# V115 — Response lớn, click và chuyển tab

V115 nối tiếp V114 (workspace lớn). Đợt này xử lý ba mục đã đề xuất:

- Mở request vẫn bị vẽ lại nhiều.
- Có việc thừa mỗi lần gõ phím.
- Response lớn chưa được đo.

Như mọi lần, tôi đo trước rồi mới sửa. Script đo response nằm ở `tools/respbench115.py`.

## Kết quả đo

### Response lớn (gửi request thật tới một server trên cùng máy)

| Response | V114: tới khi thấy body | V115: tới khi thấy body | V114: lần đứng hình dài nhất | V115: lần đứng hình dài nhất |
|---|---|---|---|---|
| JSON 1,4 MB | ~460–510 ms | ~360–400 ms | 134–170 ms | 135–150 ms |
| JSON 5,4 MB (cắt còn 5 MB) | ~840–1.030 ms | **~380–400 ms** | 244–280 ms | ~130–150 ms |
| Log text 5 MB | ~870–920 ms | **~340–365 ms** | 207–255 ms | ~96 ms |
| HTML 2 MB | ~470–500 ms | ~310–350 ms | 151–171 ms | 128–160 ms |

Các phần khác trong lần gửi đó:

| Thao tác | V114 | V115 |
|---|---|---|
| Server giữ job lại (5,4 MB) | ~429 ms | ~90–120 ms |
| Lưu response cuối: dữ liệu gửi ngược lên server | 5.919 KB | ~1 KB |
| Chuyển lại tab đang có response 5 MB | 88–136 ms | **35–45 ms** |

### Click và gõ phím (workspace 6.300 request)

| Thao tác | V114 | V115 |
|---|---|---|
| Mở 1 request từ cây | 77 ms | ~69 ms |
| Mở / đóng collection | 71 ms | ~56 ms |
| Gõ 1 phím vào ô URL | ~3 ms xử lý | ~3 ms xử lý (không cần sửa) |

## Nguyên nhân và cách sửa

1. **Che mật khẩu trong Console làm chậm mọi response lớn.**
   - Console lưu mỗi request kèm body, sau khi đã che token và mật khẩu bằng 2 biểu thức regex. Với body 5 MB, việc này tốn khoảng **350–400 ms**. Đây là gần như toàn bộ thời gian server giữ response lại.
   - Bản mới chỉ chạy regex ở những chỗ có từ khoá (`password`, `token`, `bearer`, …). Các chỗ này được tìm bằng `str.find`, rất nhanh.
   - Kết quả che giống hệt bản cũ: đã thử 60.000 chuỗi ngẫu nhiên, gồm cả các ký tự Unicode lạ như `ſ`, `K` (ký hiệu Kelvin), `İ`, `ı`. Các trường hợp hiếm này vẫn được xử lý theo cách cũ.
2. **Trang gửi lại cả response lên server để lưu "response cuối".**
   - Trước đây, sau khi nhận 5 MB, trang đo kích thước bằng Blob, chuyển lại thành JSON rồi upload 5,9 MB. Phần này chiếm khoảng 2/3 thời gian xử lý trên trình duyệt.
   - Bây giờ trang chỉ gửi mã job. Server lấy body từ job nó vẫn còn giữ (job được giữ 15 phút).
   - Nếu job đã hết hạn, server trả `needBody` và trang tự gửi đầy đủ như trước.
   - Server chỉ đưa ra job của chính người dùng đó.
3. **jQuery biên dịch lại selector ở mỗi click.**
   - jQuery chỉ nhớ 50 selector đã biên dịch, trong khi trang có khoảng 470 selector được gắn vào document (340 handler click). Vì vậy, mỗi click làm rơi bộ nhớ đệm và phải biên dịch lại hàng trăm selector.
   - Đã tăng sức chứa lên 4.000.
4. **Mỗi lần vẽ lại response đều làm lại cả body.** Mỗi lần vẽ (kể cả mỗi lần quay lại tab), trang lại:
   - đo kích thước body (copy 5 MB vào Blob),
   - kiểm tra "có phải JSON không" (parse lại 5 MB),
   - format lại Pretty.

   Bây giờ:
   - Kích thước được nhớ trên chính response.
   - Kết quả kiểm tra JSON được nhớ cho 4 body gần nhất.
   - Bản Pretty được nhớ cho 3 response gần nhất, để không tốn bộ nhớ khi mở nhiều response lớn.

   Body đổi thì các giá trị nhớ không còn khớp và được tính lại.
5. **Cây collection:**
   - Xoá cây cũ bằng lệnh gốc của trình duyệt thay vì `empty()` của jQuery.
   - Chiều cao một dòng chỉ đo lại khi đổi theme hoặc zoom.

## Đã xem nhưng không sửa

- **Gõ phím:** chỉ còn khoảng 3 ms xử lý mỗi phím, nên không cần sửa.
- **Mở request:** mỗi lần mở vẫn tốn khoảng 8 ms để chuyển workspace 3,7 MB thành JSON, dùng để kiểm tra có gì cần lưu. Muốn bỏ phải theo dõi thay đổi trên toàn bộ runtime, rủi ro cao, nên chưa làm.
- **Response trên 5 MB** vẫn bị cắt thành bản xem trước 5 MB như trước. Đây là giới hạn có chủ đích.

## Kiểm tra

- Test mới `tests/check_v115_responses.py` (14/14) kiểm tra:
  - Kết quả che giống bản cũ, và đủ nhanh.
  - Console vẫn che token nằm trong body lớn.
  - `bodyFromJob`: lưu đúng body; job lạ hoặc job của người khác thì trả `needBody`.
  - Trình duyệt không upload lại body, và server có đủ body.
  - Kích thước và Pretty đúng sau khi chuyển tab, và cập nhật khi body đổi.
- Toàn bộ bộ test: `tools/run_checks.py`.


---

# V115.1 — "Mật khẩu admin không đúng" sau khi cập nhật

## Nguyên nhân

- Database (`workspace.db`) và thư mục `config/` nằm trong thư mục app, trừ khi chạy với `--data-dir`.
- Gói cập nhật cố ý không chứa hai thứ này, để không bao giờ ghi đè dữ liệu của bạn.
- Vì vậy, giải nén bản mới vào **thư mục mới** thì app chạy với database **trống**. App tạo một tài khoản `admin` mới với mật khẩu ngẫu nhiên, và trước đây chỉ in mật khẩu này một lần trong terminal.
- Khi chạy bằng ứng dụng desktop, terminal không hiện ra, nên không thấy được mật khẩu đó.
- Mật khẩu cũ và toàn bộ dữ liệu vẫn nằm nguyên ở thư mục cũ.

## Cách lấy lại dữ liệu cũ

Tắt app, rồi làm một trong hai cách:

1. Copy `workspace.db` (kèm `workspace.db-wal` và `workspace.db-shm` nếu có) cùng thư mục `config/` từ thư mục bản cũ sang thư mục bản mới, rồi chạy lại.
2. Hoặc chạy bản mới trỏ vào thư mục cũ:

   ```
   python3 app.py --data-dir "<thư mục bản cũ>"
   ```

   Trên Windows dùng `py` thay cho `python3`.

Nếu chỉ quên mật khẩu (database vẫn đúng):

```
python3 app.py --reset-admin-password MatKhauMoi123
```

## Thay đổi

- **File mật khẩu lần đầu.** Khi tạo database mới, mật khẩu admin lần đầu được ghi thêm vào `admin-initial-password.txt` trong thư mục dữ liệu.
  - Chỉ người dùng hiện tại đọc được file này (quyền 600).
  - File tự xoá khi mật khẩu đó được đổi, bằng bất kỳ cách nào: tự đổi, admin đặt lại, hoặc `--reset-admin-password`.
  - Gói cập nhật và `.gitignore` đều không chứa file này.
- **Terminal báo database mới.** Khi database còn mới (chưa ai đăng nhập), terminal in `NEW, EMPTY DATABASE`.
  - App tìm database của các bản cũ trong các thư mục bên cạnh và in ra (số tài khoản, số request, lần sửa cuối).
  - Kèm theo là lệnh `--data-dir` để dùng ngay.
- **Trang đăng nhập cũng báo database mới.** Thông báo hiện ngay trên trang đăng nhập.
  - Người mở trang trên cùng máy chạy server thấy đường dẫn file mật khẩu và các thư mục dữ liệu cũ.
  - Người vào từ máy khác trong mạng không thấy đường dẫn nào.
  - Thông báo tự biến mất sau lần đăng nhập đầu tiên.
- **Endpoint công khai mới `GET /api/login-help`.** Endpoint này được đăng ký vào phần core của feature registry.

## Kiểm tra

- Test mới `tests/check_v1151_first_run.py`: 11/11. Test dựng lại đúng tình huống: một thư mục bản cũ có dữ liệu nằm cạnh thư mục bản mới vừa giải nén.
- Chạy lại cùng các test V110, V111, V112 (users), V113.


## V115.1 — Lỗi tab Users trên PostgreSQL

**Triệu chứng:** Admin panel › Users chỉ hiện dòng `only '%s', '%b', '%t' are allowed as placeholders, got '%'`.

**Nguyên nhân:**
- Phần link mời (V113) liệt kê lời mời bằng câu SQL `LIKE 'invite:%'`.
- Driver PostgreSQL (psycopg) hiểu mọi dấu `%` là chỗ điền tham số. SQLite thì không, nên bộ test (chạy SQLite) không bắt được lỗi này.

**Cách sửa:**
- Lớp chuyển SQL sang PostgreSQL giờ nhân đôi mọi dấu `%` có sẵn trong câu lệnh, trước khi đổi `?` thành `%s`.
- Câu liệt kê lời mời giờ dùng tham số.
- Đã quét toàn bộ câu SQL của app: đây là câu duy nhất có dấu `%`.

**Lỗi thứ hai, có từ trước, tìm ra khi thử trên PostgreSQL:** một database PostgreSQL **mới hoàn toàn** không tạo được bảng.
- Migration 1 dùng `ALTER TABLE … ADD COLUMN` và bỏ qua lỗi "cột đã tồn tại".
- PostgreSQL huỷ cả transaction sau lỗi đó, nên mọi câu sau đều hỏng.
- Giờ mỗi `ALTER` trên PostgreSQL chạy trong một savepoint riêng. Database PostgreSQL đã có sẵn (như của bạn) không bị ảnh hưởng.

**Kiểm tra trên PostgreSQL 16 thật** (mỗi bộ test chạy trên một database mới):

| Bộ test | Kết quả |
|---|---|
| V112 users | 38/38 |
| V112 workspace sync | 30/30 |
| V113 | 47/47 |
| V114 perf | 26/26 |
| V115 responses | 14/14 |

Ngoài ra, chạy thử trực tiếp các thao tác của tab Users đều thành công: danh sách có lời mời, tạo và nhận lời mời, thao tác hàng loạt, xoá kèm dữ liệu.


## V115.1 — Chấm "có nội dung" trên tab request

**Triệu chứng:** trong theme Isometric, dấu chấm trên tab Body (và Authorization, Schema, Pre-request/Post-response) bị nhét vào một ô vàng nhỏ xíu, méo mó.

**Nguyên nhân:** theme Isometric (V111) đóng khung vàng cho mọi badge có nội dung. Khung này dành cho số đếm như "10", nên dấu chấm bị bóp lại. Theme Chibi cũng bọc dấu chấm trong một viên thuốc xanh.

**Cách sửa:**
- Các badge dạng chấm giờ mang class `is-dot`.
- Isometric và Chibi hiện chúng thành một chấm màu bình thường. Số đếm vẫn giữ khung, và khung trong Isometric được làm cân đối hơn.

**Kiểm tra:** test mới `tests/check_v1151_tab_dots.py` (63/63) chạy trên cả 21 theme. Trong mọi theme, chấm phải là chấm trơn, số đếm phải đọc được, và số đếm không bị nhận nhầm là chấm.


## V115.2 — Sidebar trái bị "nhảy" khi thu gọn / mở rộng

Có hai nguyên nhân riêng. Cả hai đều có từ trước V113, không phải do các bản tối ưu gần đây.

**1. Mở / đóng collection: cây giật một nhịp.**
- Từ V109, mỗi dòng của cây dùng `content-visibility: auto` với chiều cao tạm 30px (44px tính cả padding), để trình duyệt bỏ qua việc vẽ các dòng nằm ngoài màn hình.
- Dòng mới vì vậy được xếp ở chiều cao tạm trước, rồi khung hình sau mới co về chiều cao thật. Trong theme Isometric, dòng thật cao 38px.
- Kết quả là mở collection 6 request thì các dòng bên dưới nhảy quá 126px rồi giật ngược lại. Đóng collection cũng có một vị trí trung gian.
- **Cách sửa:** bỏ `content-visibility` cho các dòng của cây. Từ V114, cây lớn đã chỉ dựng các dòng gần vùng nhìn thấy, nên không còn cần nó. History và Console vẫn giữ.

**2. Thu gọn / mở cả sidebar (bấm icon trên thanh bên trái): bố cục co giãn từng khung hình.**
- Độ rộng sidebar được animate trong 180ms. Animate `width` buộc vùng làm việc chính xếp lại bố cục ở mọi khung hình: tab, nút, chữ dịch chuyển và bị cắt trong lúc trượt.
- Ngoài ra, nội dung sidebar biến mất ngay lập tức, để lại một dải trống co dần.
- **Cách sửa:** độ rộng đổi ngay trong một bước. Nội dung sidebar hiện ra bằng hiệu ứng mờ dần 0,14 giây, chỉ dùng opacity nên không phải xếp lại bố cục.
- Kéo thanh chia để đổi độ rộng vẫn như cũ.
- Sidebar phải cũng được áp dụng như vậy cho nhất quán.
- Nếu máy bật "giảm chuyển động" (reduced motion) thì không có hiệu ứng mờ.

**Đo lại** (theme Isometric, ghi vị trí theo từng khung hình):

| Thao tác | Trước | Sau |
|---|---|---|
| Mở collection: vị trí dòng bên dưới | 761 → **1127** → 1001 | 761 → 1001 |
| Đóng collection | 1001 → **851** → 761 | 1001 → 761 |
| Thu gọn sidebar (độ rộng qua các khung hình) | 270 → 246 → 202 → 149 → 60 → 54 → 50 | 270 → 50 |
| Mở sidebar | 50 → 55 → 74 → 171 → 234 → 260 → 266 → 270 | 50 → 270 |

**Kiểm tra:** test mới `tests/check_v1152_sidebar_no_jump.py` (20/20) chạy trên các theme Isometric, Light, Dark và Chibi.


## V115.3 — Thanh cuộn nhạt, chỉ đậm khi rê chuột

**Trước đây:**
- Mỗi theme tự tô thanh cuộn riêng. Nhiều theme dùng con trượt màu nhấn đậm (xanh navy, đỏ…) trên một rãnh xám, lúc nào cũng nổi.
- Chrome và Edge từ bản 121 bỏ qua kiểu cũ `::-webkit-scrollbar` khi phần tử có `scrollbar-color`, nên thứ hiện ra là thanh cuộn chuẩn tô bằng màu nhấn của theme.

**Bây giờ, trên cả 21 theme:**
- Lúc bình thường: con trượt mảnh, nhạt (độ đậm khoảng 34%), rãnh trong suốt.
- Khi rê chuột vào vùng có thanh cuộn (cây collection, response, editor…): con trượt đậm lên (khoảng 72%). Ở theme tối, con trượt sáng lên thay vì tối đi, để vẫn nổi trên nền tối.
- Safari dùng cách cũ, cũng nhạt và đậm lên theo cùng quy tắc. Riêng Safari còn đậm hơn nữa khi rê thẳng lên con trượt hoặc khi đang kéo.

**Giữ nguyên:**
- Độ rộng thanh cuộn của từng chỗ không đổi.
- Những thanh cuộn được ẩn có chủ đích (thanh tab request…) vẫn ẩn.

**Kiểm tra:** test mới `tests/check_v1153_scrollbars.py` (42/42) chạy trên cả 21 theme.


## V115.4 — Admin panel, Users, Manage users và Engineering Center theo style Isometric

Khi chọn theme **Isometric**, các màn hình quản trị trước đây vẫn dùng màu chung (nền phẳng, viền nhạt, tab xanh đặc), còn Engineering Center mở trên nền xanh đen. Bây giờ chúng vẽ giống phần còn lại của workspace isometric:

- **Admin panel** (Features, System, Users) là một tờ giấy kẻ lưới isometric, có viền mực và bóng đổ khối:
  - Tab đang chọn là khối tím nhạt (lilac) có viền mực.
  - Badge "Live" là khối xanh mint.
  - Nút là khối nổi: rê chuột thì nhấc lên, bấm thì lún xuống. Nút chính (New user, Create user, Save…) là khối xanh indigo; nút nguy hiểm màu hồng.
- **Users / Manage users** (menu tài khoản › Manage users mở tab này):
  - Bảng user, form New user/Edit là các tấm giấy viền mực có bóng.
  - Bộ lọc (All, Admins, Online…) là các khối nhỏ; bộ lọc đang chọn màu lilac.
  - Badge Admin, Online, cảnh báo, lỗi dùng màu pastel.
  - Thanh "N selected" màu vàng bơ.
- **Features / System:**
  - Nhóm tính năng và các thẻ cài đặt là tấm giấy có bóng.
  - Số đếm bên trái nằm trong ô nhỏ; nhóm có tính năng tắt thì ô màu hồng.
  - Chip trạng thái (Maintenance, Read-only…) là khối pastel.
- **Engineering Center:**
  - Nền phía sau là giấy kẻ lưới, không còn xanh đen.
  - Nút đóng và nút "Collapse menu" là khối.
  - Vùng "Choose source code to scan" là khối xanh da trời viền nét đứt.
  - Các khung Local Source Agent, mời thành viên, log GraphQL/WebSocket, trace detail là tấm giấy viền mực.
  - Chip lọc trạng thái là khối; chip đang chọn màu lilac, mint hoặc hồng theo loại.

Các theme khác không đổi. Chỉ đổi màu, viền và bóng; kích thước và vị trí giữ nguyên (đã đo: lệch không quá 1px).

### Hình isometric chuyển động khi đang gọi API

Ở theme Isometric, khi bấm Send, vòng xoay tròn được thay bằng chính cảnh isometric của khung Response (laptop, server, database), nhưng chuyển động:

- Gói dữ liệu màu indigo chạy từ laptop vào server rồi xuống database; gói màu xanh lá chạy ngược về (request đi, response về).
- Đường nối nét đứt chảy, đèn server nhấp nháy, khối trên cùng của server nhấp nhô nhẹ, mặt database sáng lên.

Hiệu ứng vẽ bằng CSS bên trong ảnh SVG, không dùng script. Có response là ảnh biến mất và không tốn gì thêm. Nếu máy bật "giảm chuyển động" (reduced motion) thì cảnh đứng yên.

**Co giãn theo khung, không vỡ** (áp dụng cho cả cảnh động lúc chờ và cảnh tĩnh lúc chưa gọi API):

- Khung lớn: kích thước đầy đủ (220px).
- Khung hẹp: không rộng quá khoảng 70% bề ngang khung, luôn giữ tỉ lệ.
- Khung thấp: thu nhỏ theo chiều cao, không đẩy chữ ra ngoài. Nút Cancel trong khung được ẩn vì nút Cancel cạnh URL vẫn còn.
- Khung quá thấp: cảnh tự ẩn, chỉ còn dòng "Waiting for a response…".

Các theme khác giữ vòng xoay cũ.

**Kiểm tra:** test mới `tests/check_v1154_iso_admin.py` (22/22) và `tests/check_v1154_iso_loading.py` (14/14, đo ở 4 kích thước cửa sổ). Ngoài ra, `check_discovery_long_scroll.py` giờ tự dừng và in vị trí bị kẹt sau 5 phút, thay vì treo cả bộ test.
