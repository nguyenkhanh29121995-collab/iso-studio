# V112 — Quản lý users mới và sửa toàn bộ lỗi lưu đè workspace

## 1. Lưu workspace không còn ghi đè

### Các lỗi đã sửa

| # | Lỗi | Hậu quả trước đây |
|---|---|---|
| 1 | Mỗi lần lưu, trang gửi **toàn bộ** workspace và server thay hết bằng bản đó | Mở 2 cửa sổ (hoặc 2 máy) cùng tài khoản: cửa sổ cũ lưu sẽ **xoá** collection, request, môi trường vừa tạo hoặc sửa ở nơi kia |
| 2 | Bản vá nhanh (write-behind) ghi **bản nháp trong tab** vào request đã lưu | Sửa URL/body mà chưa Ctrl+S, đóng trang đúng lúc → bản nháp thành bản chính thức |
| 3 | Token/mật khẩu trong tab nháp dùng chung ô lưu trong kho bí mật với request đã lưu | Gõ token mới vào tab (không Ctrl+S) → token của request đã lưu bị thay |
| 4 | Bản vá nhanh lưu token **dạng chữ thường** vào database | Token nằm trong `workspace.db` thay vì kho bí mật của hệ điều hành |
| 5 | Bản vá đổi môi trường không bỏ "active" của môi trường cũ | Hai môi trường cùng active, F5 xong không biết môi trường nào được chọn |
| 6 | Lưu bị coi là "cũ" (stale) vì cửa sổ khác vừa lưu | Thay đổi của cửa sổ chậm hơn bị bỏ và không thử lại |
| 7 | Xoá hết collection/môi trường rồi F5 | Dữ liệu mẫu (Demo collection, Sandbox) hiện lại và bị lưu lại |

### Cách hoạt động bây giờ

- **Revision:** mỗi workspace có một số phiên bản, tăng mỗi khi dữ liệu thật thay đổi (collection, thư mục, request, môi trường). Trang nhớ nó đang dựa trên phiên bản nào.
- **Phát hiện xung đột:** khi lưu, nếu nơi khác đã lưu bản mới hơn, server **không ghi gì cả** và trả về bản mới nhất (`409`).
- **Gộp 3 chiều:** trang tự gộp, từng mục một, dựa trên *bản gốc* (lúc trang tải/lưu lần cuối), *bản của mình* và *bản trên server*:
  - Chỉ một bên sửa → lấy bên đó.
  - Thêm mới ở bất kỳ bên nào → giữ, đúng vị trí đã thêm.
  - Một bên xoá, bên kia sửa → **giữ bản sửa** (không mất công sức của ai).
  - Thêm request vào thư mục mà nơi khác vừa xoá → thư mục được giữ lại.
  - Cả hai bên sửa cùng một request → giữ bản ở cửa sổ đang lưu, và có thông báo nêu tên mục đó.
  - Thứ tự trong thư mục và việc kéo-thả di chuyển cũng được gộp.
  - Trạng thái xem (thư mục mở/đóng, response cuối, ví dụ) không tính là thay đổi dữ liệu.
- **Tự đồng bộ:** các cửa sổ cùng trình duyệt nhận thay đổi của nhau gần như tức thì. Máy khác nhận khi quay lại cửa sổ, hoặc sau tối đa 15 giây. Tab đang mở của request đã lưu tự cập nhật nếu không có bản nháp; request bị xoá ở nơi khác thì tab vẫn giữ nội dung dưới dạng bản nháp chưa lưu.
- **Đóng trang ngay sau khi sửa:** nếu lúc đó nơi khác vừa lưu bản mới hơn, server giữ cả hai (không xoá gì) vì không còn ai để hỏi.
- Lưu chỉ giao diện (tab đang mở, độ rộng cột…) vẫn nhẹ như V109, không bị ảnh hưởng.

## 2. Quản lý users (Admin panel › **Users**)

Mở bằng menu tài khoản › **Manage users…**, hoặc Admin panel › tab **Users**.

**Danh sách**
- Tìm theo tên hoặc username. Lọc: Tất cả / Admins / Online / Disabled / Needs attention (bị khoá vì đăng nhập sai, hoặc phải đổi mật khẩu).
- Mỗi người có: chấm xanh khi online, số cửa sổ đang mở, lần hoạt động gần nhất, lần đăng nhập gần nhất, số collection/request, và nhãn Admin / You / Disabled / Locked / Must change password.
- Danh sách tự làm mới mỗi 15 giây khi không có form nào đang mở.

**Thao tác**
- **New user:** username, tên hiển thị, vai trò, mật khẩu (nút **Generate** tạo mật khẩu mạnh, **Show**/**Copy**), và tuỳ chọn *bắt đổi mật khẩu ở lần đăng nhập đầu*.
- **Edit:**
  - Đổi tên hiển thị và vai trò; bật/tắt tài khoản; đặt mật khẩu mới.
  - Tắt tài khoản, đặt mật khẩu mới hoặc hạ xuống user thường → mọi cửa sổ của người đó về màn hình đăng nhập ngay.
- **Sign out:** đăng xuất một người khỏi mọi cửa sổ.
- **Unlock:** mở khoá ngay cho người bị khoá vì đăng nhập sai nhiều lần.
- **View:** xem workspace của người đó ở chế độ chỉ đọc (như trước).
- **Delete:** phải gõ đúng username để xác nhận. Collection của họ vẫn còn trong database.
- Lỗi được hiện ngay cạnh ô nhập sai (username trùng, mật khẩu ngắn…).
- Mọi thay đổi về user được ghi vào *Recent changes* (ai làm, lúc nào).

**Quy tắc và an toàn**
- **Username:** 3–32 ký tự (chữ, số, `.`, `-`, `_`), không trùng nhau kể cả khác hoa/thường. Khi đăng nhập không phân biệt hoa/thường.
- **Mật khẩu:** ít nhất 8 ký tự, không trùng username. Khi tự đổi phải khác mật khẩu cũ, và các cửa sổ khác của chính mình bị đăng xuất.
- **Không tự khoá mình:** admin không thể tự hạ vai trò, tự tắt hay tự xoá tài khoản. Admin đang hoạt động cuối cùng không thể bị hạ/tắt/xoá.
- **Chống dò mật khẩu:**
  - Sai 5 lần trong 15 phút → username đó phải chờ 5 phút.
  - Sai 30 lần từ một địa chỉ → địa chỉ đó phải chờ 5 phút.
  - Admin có thể Unlock ngay.
- **Mật khẩu tạm:** người dùng đăng nhập bằng mật khẩu do admin đặt sẽ thấy hộp thoại *Choose a new password* (không đóng được, chỉ có thể đăng xuất). Server cũng từ chối mọi thay đổi khác cho tới khi họ đổi mật khẩu.

## 3. Sửa thêm

- **Cache dữ liệu (có từ trước):** đọc `SELECT * FROM users WHERE id = ?` có thể trả bản cũ sau khi sửa. Lần sửa thứ hai của cùng một user (ví dụ bật lại tài khoản vừa tắt) báo thành công nhưng không có tác dụng. Màn hình Users mới không còn đi qua đường đó.

## 4. API

```http
GET  /api/workspace              # có thêm "rev"
GET  /api/workspace/rev          # {"rev": n} — nhẹ, để kiểm tra có gì mới không
POST /api/workspace              # gửi kèm "baseRev"; lệch → 409 {"conflict":true,"rev":n,"data":{…}}

GET  /api/admin/users            # thêm sessions, online, lastActive, requestCount, mustChangePassword, failures, lockedFor, isSelf
POST /api/admin/users {"username","displayName","password","role","mustChangePassword"}     # tạo
POST /api/admin/users {"id", "displayName"|"role"|"enabled"|"password"|"mustChangePassword"} # sửa
POST /api/admin/users {"delete": id, "confirm": "<username>"}
POST /api/admin/users {"action": "signOut"|"unlock", "id": id}
```

Giá trị sai trả `400` kèm `field` để giao diện biết ô nào sai. Đăng nhập bị khoá trả `429`.

## 5. Kiểm thử

- `tests/check_v112_workspace_sync.py`: **30 kiểm tra**.
  - Các ca gộp chạy bằng Node.
  - Revision, 409, giữ cả hai khi đóng trang, seq theo từng trang.
  - Bản vá nhanh: token vào kho bí mật, một môi trường active.
  - Token của tab nháp.
  - Trình duyệt với 2 cửa sổ và 2 thiết bị: thêm/sửa/xoá/di chuyển ở mỗi bên đều còn; cửa sổ kia tự cập nhật; xung đột có thông báo; bản nháp không lọt vào request đã lưu; đóng trang ngay sau khi sửa; xoá hết rồi F5.
- `tests/check_v112_users.py`: **38 kiểm tra** (server và trình duyệt).
- Toàn bộ `tools/run_checks.py`: 143/154 đạt, 1 bỏ qua. Ngoài 9 test đã lỗi từ trước (bản gốc cũng lỗi y hệt) có thêm 2 test:
  - `check_v51_vault_unavailable_save` dò đúng chuỗi mã nguồn của lệnh lưu. Đã cập nhật theo tham số mới, giờ đạt.
  - `check_discovery_long_scroll` đo thời gian khung hình, bị chậm khi máy đang tải nặng. Chạy riêng thì đạt (40 ms/khung).

## 6. Cập nhật

1. Tắt Python, sao lưu thư mục.
2. Giải nén đè lên thư mục, **giữ nguyên** `workspace.db` và `config/`.
3. Chạy `python app.py`, rồi bấm Ctrl+F5 một lần.

Không cần đổi cấu trúc database: revision và cài đặt tài khoản nằm trong bảng `workspace_settings` có sẵn.
