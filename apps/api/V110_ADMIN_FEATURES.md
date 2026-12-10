# V110 — Admin panel: bật/tắt toàn bộ chức năng, cập nhật realtime

## Mở Admin panel

Chỉ tài khoản **admin** mới thấy. Có ba cách mở:

- Menu tài khoản (avatar góc trên bên phải) › **Admin panel…**
- **Ctrl+K** › gõ *Open Admin Panel*
- Mở trang với địa chỉ `/#admin`. Tiện khi muốn để admin panel ở một cửa sổ riêng, cạnh cửa sổ đang làm việc.

## Danh sách chức năng: 206 mục, 14 nhóm

Mỗi nhóm có một công tắc tổng. Tắt công tắc nhóm thì mọi chức năng con tắt theo. Chức năng con vẫn giữ trạng thái riêng của nó, nên khi bật lại nhóm, mục nào trước đó đã tắt thì vẫn tắt.

| Nhóm | Số mục | Ví dụ |
|---|---|---|
| Request builder | 36 | Send, Save, tabs, Params / Auth (từng kiểu auth) / Headers / Body (từng kiểu body, SOAP, beautify) / Scripts (pre, post) / Schema / Settings, code snippets, docs, offline, proxy, cURL paste, biến động, gợi ý biến |
| Response viewer | 21 | Pretty / Tree / Table / Raw / Preview, Cookies, Headers, Test results, Timing, tìm kiếm, JSONPath, copy, tải về, examples, earlier responses, diff |
| Collections | 24 | Tạo, đổi tên, nhân bản, xoá, kéo thả, tìm kiếm, share, tab collection (docs / auth / scripts / runs), biến, import (Postman, OpenAPI, WSDL, cURL), export (Postman, OpenAPI), version history, docs generator, contract tests |
| Environments | 5 | Chọn môi trường, Quick Look, sửa biến, tạo / đổi tên / xoá |
| History | 6 | Tìm và lọc, xoá, lưu vào collection, export, run history |
| Collection runner | 10 | Performance run, data file, lịch chạy, lệnh CLI, cài đặt nâng cao, export kết quả, All runs, comments, console |
| Flows | 9 | Tạo, sửa, xoá, import, chạy, debugger, Flow Studio, run logs |
| Knowledge | 5 | Ghi chú, graph, vault sync, liên kết với request |
| AI | 10 | Assistant chat, lịch sử hội thoại, providers và API key, activity log và undo, automation, AI Debug, AI Tests, AI docs, privacy |
| Workspace tools | 5 | Search, Metrics, Mock server (kể cả `/mock/…`), Monitors |
| Engineering Center | 30 | Cả 28 mục: Discovery, Health, Traces, Kafka/RabbitMQ, GraphQL, WebSocket, SSE, gRPC, RBAC, Audit… và DB tools, backups |
| Workspace settings | 8 | Sidebar sections, Storage, Backups, Retention, License, Diagnostics |
| Interface | 30 | Command palette, global search, notifications, console, footer, help, bảng phím tắt, ẩn rail, menu theme và từng theme (20 theme) |
| Accounts | 7 | Đổi mật khẩu, quản lý user, access log, *View as* |

Hai mục **luôn bật**, không tắt được để admin không tự khoá mình: *Admin panel* và *Sign in / sign out*.

## Khi một chức năng bị tắt

Có hiệu lực ngay với mọi người dùng và mọi tab đang mở, không cần reload. Đo trong test: trang của user khác đổi trong khoảng **0,1–0,3 giây**.

**Trên giao diện**
- Nút, menu, mục, tab cài đặt và lựa chọn trong dropdown của chức năng đó biến mất.
- Click, phím tắt và lệnh Ctrl+K của chức năng đó bị chặn, kèm thông báo ngắn.
- Phần đang mở được xử lý ngay lúc tắt:
  - Panel bên phải tự đóng.
  - Sidebar chuyển sang mục khác.
  - Mục Params / Body… và view của response chuyển sang mục còn bật.
  - Theme đang dùng bị tắt thì đổi sang theme khác.
  - Engineering Center ẩn mục đó, hoặc tự đóng nếu tắt cả nhóm.
  - Hộp thoại liên quan tự đóng.
  - Tab runner, flow, knowledge, collection đang mở hiện thông báo *"… is turned off"*. Dữ liệu trong tab không mất; bật lại là nội dung hiện lại.
- Request đang dùng kiểu auth hoặc kiểu body đã bị tắt thì không gửi được, và có thông báo nói rõ lý do.
- Script pre-request / post-response bị tắt thì không chạy.

**Trên server**
- API của chức năng trả về `403 {"featureDisabled": "<key>"}`. Nhờ vậy không gọi vòng được bằng script hay công cụ ngoài.
- `/mock/…` bị chặn khi tắt Mock server.
- WebSocket và SSE được chặn riêng theo từng loại kết nối.

**Những thứ không đổi**
- Dữ liệu không bị xoá.
- Giá trị biến (environment, collection, global) vẫn được dùng khi gửi request; chỉ phần chỉnh sửa biến bị tắt.
- Lưu workspace và crash recovery luôn chạy.

## Tuỳ chọn trong Admin panel

- **Admins keep every feature:** admin vẫn dùng được chức năng đã tắt, user thường vẫn bị chặn. Mặc định **tắt**, nên admin thấy đúng những gì user thấy.
- **Turn everything back on:** bấm 2 lần để xác nhận.
- **Tìm kiếm** theo tên, mô tả hoặc key.
- Mỗi dòng hiện số API route bị chặn kèm theo; rê chuột lên để xem danh sách route.
- **Recent changes:** ai đã bật/tắt gì và lúc nào (40 thay đổi gần nhất).
- Nút **Users…** và **Access log…** mở hai hộp thoại quản trị sẵn có của app.

## Realtime hoạt động thế nào

- Trang giữ một long-poll tới `GET /api/feature-flags/watch?v=<version>`. Server trả lời ngay khi admin đổi trạng thái; nếu không có thay đổi thì trả về sau 25 giây.
- **Mỗi trình duyệt chỉ giữ 1 kết nối** dù mở nhiều tab:
  - Một tab giữ kết nối, chọn bằng Web Locks.
  - Khi mở app qua `http://<IP LAN>` (không có Web Locks), tab giữ kết nối được bầu qua localStorage.
  - Các tab còn lại nhận trạng thái qua BroadcastChannel.
  - Nhờ vậy không chiếm hết giới hạn 6 kết nối mỗi server của trình duyệt.
- Trạng thái lưu ở `workspace_settings` (`admin:feature-flags`), nên còn nguyên sau khi restart.
- Trang cũng lưu trạng thái cuối vào localStorage để áp dụng ngay trước lần vẽ đầu tiên.
- Khi không có chức năng nào bị tắt, hầu như không tốn gì: các bộ lắng nghe sự kiện thoát ngay.

## API

| Route | Ai dùng | Mô tả |
|---|---|---|
| `GET /api/feature-flags` | mọi user đã đăng nhập | Trạng thái cho user này. Thêm `?registry=1` để lấy cả danh sách chức năng. |
| `GET /api/feature-flags/watch?v=&wait=` | mọi user đã đăng nhập | Long-poll, giữ tối đa 30 s. |
| `GET /api/admin/feature-flags` | chỉ admin | Danh sách chức năng, trạng thái và lịch sử thay đổi. |
| `POST /api/admin/feature-flags` | chỉ admin | Body ví dụ: `{"set": {"history": false, "ai.chat": false}}`, `{"adminBypass": true}`, `{"enableAll": true}` |

Key không tồn tại hoặc tắt mục *luôn bật* sẽ bị từ chối với lỗi 400.

## Thêm chức năng mới về sau

Mọi chức năng khai báo trong một nơi duy nhất: `app/services/feature_registry.py`. Mỗi mục gồm `ui` (selector), `views` (panel, mục, theme, tab, lệnh, phím tắt, dialog) và `api` (route). Server và trình duyệt cùng đọc file này.

`tests/check_v110_feature_flags.py` kiểm tra rằng **mọi API route** trong server (179 route) đều thuộc một chức năng, hoặc nằm trong danh sách core. Thêm route mới mà quên khai báo thì test báo FAIL.

## File thay đổi

- **Mới**
  - `app/services/feature_registry.py`: danh sách chức năng.
  - `app/services/feature_flags.py`: lưu trạng thái, chặn API, long-poll.
  - `app/server/routes/featureflags.py`
  - `frontend/public/feature-flags.js`: áp dụng trên trình duyệt và realtime.
  - `frontend/public/feature-admin.js`: Admin panel, chỉ tải khi mở.
  - `frontend/src/studio/featureFlags.ts`
  - `tests/check_v110_feature_flags.py`
- **Sửa**
  - `app/_legacy.py`: chặn API ở GET, POST, DELETE và mock.
  - `app/server/routes/__init__.py`
  - `frontend/index.html`
  - `frontend/src/runtime/workspaceRuntime.js`: Send, script, panel, tab, dialog, Ctrl+K, menu tài khoản, xử lý khi trạng thái đổi.
  - `EngineeringCenter.tsx` và các panel Operations / Integrations / Protocols / Auth / Team / Tests / Discovery.
  - `tools/build_frontend.py`

## Cập nhật bản đang chạy

Giống V109:

1. Dừng `py app.py`.
2. Xoá thư mục `frontend-dist` cũ. Bước này không bắt buộc, chỉ để dọn file build cũ.
3. Giải nén đè lên thư mục hiện tại. Gói không chứa `node_modules`, `workspace.db`, `config/`, `backups/` hay khoá license.
4. Chạy lại `py app.py` và bấm Ctrl+F5 một lần.

Không có package npm mới.

## Kiểm thử

- `tests/check_v110_feature_flags.py`: **49/49 PASS**. Đã thêm test này vào danh sách FULL của `tools/build_frontend.py`.
  - **Registry:** hợp lệ, và mọi API route đều thuộc một chức năng.
  - **Phân quyền:** user thường không đọc hay sửa được trạng thái.
  - **Chặn API:** GET, POST, DELETE, `/mock/`, và kết nối WebSocket/SSE theo từng loại.
  - **Ngoại lệ:**
    - Route core vẫn chạy khi chức năng tương ứng tắt.
    - Mục *luôn bật* không tắt được, kể cả khi tắt cả nhóm của nó.
    - Key lạ bị từ chối.
    - Admin bypass hoạt động đúng.
  - **Realtime:** long-poll trả lời ngay khi có thay đổi; trạng thái còn nguyên sau restart.
  - **Hai trình duyệt (admin và user):**
    - History ẩn đi rồi hiện lại, khoảng 0,1–0,3 giây.
    - Tắt Send thì Ctrl+Enter không gửi gì.
    - Tab runner đang mở chuyển sang placeholder, bật lại thì trở về bình thường.
    - Panel AI tự đóng; theme đang dùng tự đổi.
    - Lệnh của chức năng đã tắt biến mất khỏi Ctrl+K.
    - Engineering Center ẩn mục đó, rồi tự đóng khi tắt cả nhóm.
    - Menu chuột phải đang mở mất mục *Delete* ngay lập tức.
    - Phím tắt Alt+Shift+3 của mục đã tắt không có tác dụng.
    - *Turn everything back on* đến được trang bên kia.
    - Không có lỗi JS nào.
- `tools/run_checks.py`: **142/151 đạt**. 9 script còn lại cũng fail y hệt trên mã gốc, đúng danh sách đã ghi ở V109.
- **Sửa thêm `check_body_var_suggest`:** test nhấn Enter / Escape khi phím cuối còn chưa xử lý xong, nên thỉnh thoảng fail. Giờ nó chờ mọi phím đã vào editor rồi mới nhấn; điều kiện kiểm tra giữ nguyên.
- `npm run test:unit` 58/58, `tsc -b` sạch.
- **Kiểm tra độ phủ giao diện:**
  - Crawler mở 66 trạng thái giao diện và liệt kê mọi control đang hiện.
  - Mọi control đều thuộc một chức năng có thể tắt, trừ nút avatar mở menu tài khoản (nơi chứa Admin panel) và nút đóng toast.
