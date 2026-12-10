# V111 — Theme Isometric và Admin panel › System (bảo trì, thông báo, chỉ đọc, giới hạn…)

## 1. Theme Isometric

Chọn ở menu theme (biểu tượng bảng màu trên thanh trên cùng) › **Isometric**.

**Giao diện**
- Nền giấy màu kem, có lưới isometric mảnh. Các khối dùng màu pastel.
- Nút trông như khối nổi: bóng đổ đặc, lệch 2–3 px, không nhoè. Rê chuột thì khối nhấc lên, bấm thì lún xuống.
- Nút **Send** màu chàm, có mặt bên tối hơn.
- Thanh URL viền mực. Nút method màu vàng bơ.
- Mục đang chọn: rail màu mint, tab con màu tím lilac. Số đếm nằm trong chip vàng.
- Logo là một khối lập phương.
- Khung response trống có hình isometric: laptop → khối API → database trên một ô sàn.
- Menu, hộp thoại và Engineering Center hiện như những tấm thẻ nổi.

**Hiệu năng**
- File theme (~22 KB) chỉ tải khi có người chọn theme này.
- Hình vẽ là SVG nhúng sẵn, không tải ảnh ngoài.
- Theme chỉ đổi màu và bóng đổ, không đổi kích thước hay bố cục, nên layout giống hệt các theme khác. Test hình học theme kiểm tra điều này.
- Khi hệ điều hành bật *giảm chuyển động*, các hiệu ứng nhấc/lún được tắt.

**Liên quan tới admin**
- Có công tắc riêng: Admin panel › Features › Interface › *Isometric*.
- Admin có thể ép mọi người dùng theme này: System › Appearance.

## 2. Admin panel › tab System

Mở Admin panel (menu tài khoản › **Admin panel…**, Ctrl+K › *Open Admin Panel*, hoặc `/#admin`), rồi chọn tab **System**, nằm cạnh tab Features.

Đầu tab có các ô trạng thái: Maintenance, Read-only, Sign-ins, và số người đang đăng nhập (user / admin).

Mọi thay đổi đều realtime, giống công tắc chức năng ở V110: mọi trang đang mở nhận được trong khoảng 0,1–0,3 giây. Thay đổi được lưu vào database, nên vẫn giữ sau khi khởi động lại server. Mục *Recent changes* ghi lại ai đổi gì và lúc nào.

### 2.1 Maintenance mode (bảo trì)

| Trường | Ý nghĩa |
|---|---|
| Công tắc | Bật bảo trì: bắt đầu ngay, hoặc trong khung giờ bên dưới nếu có điền. |
| Message shown to users | Lời nhắn hiện trên màn hình bảo trì và khi user cố đăng nhập. |
| Starts / Ends (tuỳ chọn) | Khung giờ bảo trì. Đến giờ thì tự bắt đầu, hết giờ thì tự kết thúc. |
| Warn users before it starts | Số phút hiện banner báo trước *"Scheduled maintenance at 22:00 (in 15 min)"*. |
| Save maintenance / **Start now** / **End now** | Lưu cài đặt / bật ngay / tắt ngay. |

**User thường khi đang bảo trì**
- Màn hình *"We'll be right back"* che toàn bộ trang. Màn hình có lời nhắn, giờ dự kiến xong và link Sign out.
- Trước khi màn hình hiện, trang tự lưu phần chưa lưu (server cho 60 giây ân hạn để lưu).
- Hết bảo trì thì trang tự tải lại, không cần F5.
- Không đăng nhập mới được: server trả lời bằng lời nhắn bảo trì.
- API trả `503 {"maintenance": true}`. Mock server `/mock/…` cũng tạm dừng.

**Admin khi đang bảo trì**
- Làm việc bình thường.
- Có banner tím *"Maintenance mode is on"*, kèm nút mở Admin panel.

### 2.2 Announcement (thông báo)

- Banner trên đầu mọi cửa sổ đang mở, với ba mức: Info (xanh), Warning (cam), Critical (đỏ).
- User bấm *Dismiss* để ẩn. Khi admin đổi nội dung, thông báo mới hiện lại với mọi người.

### 2.3 Access (truy cập)

- **Sign-ins**: tắt để tạm dừng đăng nhập mới của user thường (trả 403). Ai đang đăng nhập vẫn làm việc bình thường. Admin luôn đăng nhập được.
- **Read-only mode** (chỉ đọc), cho user thường:
  - Vẫn xem và gửi request được, nhưng thay đổi không được lưu (server trả 423).
  - Trạng thái giao diện vẫn được lưu: tab đang mở, mục sidebar…
  - Thay đổi làm trong lúc chỉ đọc được giữ trong trang, và tự lưu ngay khi chế độ chỉ đọc tắt.
  - Có banner xám báo đang ở chế độ chỉ đọc.
- **Sign out after inactivity** (phút; 0 = không bao giờ):
  - Đăng xuất phiên không hoạt động quá thời gian này.
  - Áp dụng cho **mọi người, kể cả admin**, vì đây là cài đặt bảo mật.
  - Các lệnh trang tự gọi ngầm không tính là hoạt động.
  - Trang tự chuyển về màn hình đăng nhập.
- **Sign out all users now**: bấm hai lần để xác nhận. Mọi phiên của user thường kết thúc, và trang đang mở của họ chuyển ngay về màn hình đăng nhập. Admin không bị đăng xuất.

### 2.4 Network & limits (mạng và giới hạn)

Các giới hạn này áp dụng cho request của user thường: Send, runner, flows, monitors. Admin không bao giờ bị giới hạn.

- **Block private networks**: chặn localhost, 10.x, 172.16–31.x, 192.168.x, 169.254.x (gồm cả metadata cloud 169.254.169.254) và địa chỉ IPv6 nội bộ.
  - Kiểm tra sau khi phân giải DNS, nên tên miền trỏ về IP nội bộ cũng bị chặn.
  - Kiểm tra cả ở mỗi lần redirect và ở proxy.
- **Allowed hosts**: mỗi dòng một host, được dùng `*.example.com`. Để trống là cho phép mọi host.
- **Requests per minute per user**:
  - Send vượt giới hạn bị từ chối (429), kèm lời giải thích.
  - Runner, flows, monitors và performance run **không báo lỗi** mà tự chậm lại cho vừa giới hạn: chờ tới lượt rồi gửi tiếp.
  - Nút Stop vẫn dừng ngay. Admin bỏ giới hạn thì các run đang chờ chạy tiếp ngay.
- **Max response size (MB)**: response lớn hơn mức này bị cắt bớt và đánh dấu *truncated*.
- **Max timeout (seconds)**: trần thời gian chờ của mỗi request.

### 2.5 Logging (nhật ký)

- **Access log**: bật/tắt việc ghi nhật ký truy cập.
- **Performance log**: bật/tắt các dòng `[PERF]` trong cửa sổ Python, không cần khởi động lại.

### 2.6 Appearance (giao diện)

- **Force a theme**: ép một theme cho mọi cửa sổ đang mở, và menu theme bị ẩn trong lúc ép.
- Theme riêng của từng người vẫn được giữ. Khi bỏ ép, mỗi người quay về theme của mình.

## 3. Admin không bao giờ tự khoá mình

- Bảo trì, chỉ đọc, tạm dừng đăng nhập và các giới hạn mạng đều không áp dụng cho admin.
- *Admin panel* và *Sign in / sign out* luôn bật, giữ nguyên như V110.
- Ngoại lệ duy nhất là *Sign out after inactivity*: cài đặt này áp dụng cho cả admin. Bị đăng xuất thì admin chỉ cần đăng nhập lại.

## 4. API cho script

```http
GET  /api/admin/feature-flags          # có thêm "systemSettings" và "sessions"
POST /api/admin/system                 # đổi một phần cài đặt
     {"set": {"maintenance": {"enabled": true, "message": "Nâng cấp DB", "endAt": "2026-12-10T02:00:00+07:00"}}}
     {"set": {"announcement": {"enabled": true, "text": "Bản mới lúc 22:00", "level": "warning"}}}
     {"set": {"readOnly": true, "rateLimitPerMinute": 120, "network": {"blockPrivate": true, "allowHosts": ["*.example.com"]}}}
POST /api/admin/system                 # đăng xuất mọi user thường
     {"action": "signOutUsers"}
```

**Các khoá**
- `maintenance{enabled, message, startAt, endAt, noticeMinutes}`
- `announcement{enabled, text, level}`
- `readOnly`, `signIns`, `idleMinutes`
- `network{blockPrivate, allowHosts}`
- `rateLimitPerMinute`, `maxResponseMB`, `maxTimeoutSeconds`
- `accessLog`, `perfLog`, `forceTheme`

Giá trị sai (mức không có, giờ kết thúc trước giờ bắt đầu, theme không có, khoá lạ) bị từ chối với `400`.

**Mã trả về cho user thường**

| Mã | Khi nào |
|---|---|
| `503` | Đang bảo trì |
| `423` | Chế độ chỉ đọc |
| `403` | Tạm dừng đăng nhập, hoặc chức năng bị tắt |
| `429` | Vượt giới hạn request (Send) |

## 5. Sửa thêm

- Hộp thoại **Workspace settings**: các công tắc bên phải từng bị cắt ra ngoài khung hộp thoại. Lỗi này đã có từ trước, cả ở V110. Giờ hộp thoại tự rộng ra cho vừa nội dung.

## 6. Kiểm thử

- `tests/check_v111_system_controls.py`, mới, **53 kiểm tra**:
  - **Server:** quyền admin, kiểm tra giá trị, bảo trì (503, admin vẫn làm việc, chặn đăng nhập, ân hạn lưu, khung giờ, mock), chỉ đọc, tạm dừng đăng nhập, đăng xuất tất cả, đăng xuất khi không hoạt động (kể cả admin), mạng nội bộ và danh sách host, giới hạn request (Send 429; runner chờ, chạy tiếp khi bỏ giới hạn, Stop dừng ngay), trần kích thước và thời gian, công tắc log, giữ cài đặt sau khi khởi động lại.
  - **Trình duyệt, hai cửa sổ admin + user:** thông báo (hiện sau ~0,2 giây, ẩn rồi hiện lại khi đổi nội dung), màn hình bảo trì (~0,1 giây), banner cho admin, tự quay lại khi hết bảo trì, khung giờ hẹn trước, ép theme và trả lại theme riêng, chỉ đọc (không lưu, rồi tự lưu khi tắt), tab System, đăng xuất tất cả về màn hình đăng nhập, theme Isometric.
- Các test theme đã thêm Isometric: tương phản (924 token × 21 theme), form, radio, màu trạng thái, căn lề sidebar, tải theo nhu cầu, hình học theme. Tất cả đều đạt.
- `check_v110_feature_flags`: 49/49.
- Toàn bộ `tools/run_checks.py`: **143/152 đạt**, 1 bỏ qua (visual regression chưa có ảnh gốc cho máy chạy test).
  - 9 test còn lại đã lỗi từ trước, ở bản gốc cũng lỗi y hệt: `discovery_ui`, `filter_and_xml_lint`, `v100`, `v38`, `v40`, `v41`, `v51_ui_polish`, `v52`, `v60`.
  - V111 không thêm lỗi mới nào.

## 7. File thay đổi chính

| File | Thay đổi |
|---|---|
| `app/services/system_settings.py` | Mới: giá trị mặc định, kiểm tra giá trị, khung giờ bảo trì, giới hạn request, kiểm tra địa chỉ mạng |
| `app/services/feature_flags.py` | Cài đặt hệ thống, cổng 503/423, đăng nhập, idle, giới hạn, realtime |
| `app/server/routes/featureflags.py` | `POST /api/admin/system`. Watch trả 401 khi phiên đã bị đăng xuất |
| `app/_legacy.py`, `routes/accounts.py`, `routes/send.py`, `routes/workspace.py` | Áp dụng các cài đặt trên server |
| `frontend/public/feature-flags.js` | Màn hình bảo trì, banner, ép theme, lưu khi hết chỉ đọc |
| `frontend/public/feature-admin.js` | Tab System |
| `frontend/public/theme-isometric.js` | Theme mới |
| `frontend/src/runtime/workspaceRuntime.js` | Lưu theme riêng khi đang bị ép, xử lý 423, khai báo theme Isometric |
| `app/services/feature_registry.py` | Công tắc cho theme Isometric (207 chức năng) |

## 8. Cập nhật

Giống các lần trước:
1. Tắt Python và sao lưu thư mục hiện tại.
2. Giải nén đè lên thư mục.
3. **Giữ nguyên** `workspace.db` và thư mục `config/`.
4. Chạy `python app.py`, rồi bấm Ctrl+F5 một lần trong trình duyệt.
