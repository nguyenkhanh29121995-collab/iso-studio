# V12 — Tab Collection (giống Postman)

Bấm tên một collection ở sidebar sẽ mở tab của collection đó (icon 🗂, tên là tên collection). Collection cũng được
mở rộng trong cây. Bấm mũi tên ▸ chỉ thu/mở như cũ. Tiêu đề trong tab bấm vào để đổi tên. Nút **Run** mở Runner,
nút **Export** xuất file Postman.

| Tab | Nội dung |
|---|---|
| **Overview** | Description viết Markdown (bấm để sửa, Ctrl+Enter để lưu). Danh sách request theo folder (bấm để mở; request kế thừa auth có nhãn *inherits auth*). Cột phải: số request / folder / run, người tạo, lần cập nhật cuối; **Pinned Environments** (＋ để ghim, *Set default*, bỏ ghim, bấm để chuyển environment); **Recent changes**; **Monitors**; **Mocks**. |
| **Authorization** | No Auth / Bearer / Basic / API Key (Header hoặc Query). Dùng cho mọi request đặt **Inherit auth from parent**. Có nút chuyển hàng loạt các request "No Auth" sang kế thừa. |
| **Scripts** | Pre-request và Post-response của collection. Chạy **trước** script riêng của từng request. Tự lưu. |
| **Variables** | Biến của collection (bật/tắt, tên, giá trị), lưu vào kho biến sẵn có (`/api/variables`). Lưu bằng nút Save, Enter hoặc Ctrl+S. |
| **Runs** | Các lần chạy của collection: thời điểm, nguồn, environment, iterations, duration, số request/test đạt và lỗi. Bấm một dòng để mở kết quả. |

## Các tuỳ chọn được áp dụng thật khi gửi và khi chạy

- **Inherit auth from parent:** là lựa chọn mới trong tab Authorization của request. Panel ghi rõ "This request is
  using *Bearer Token* from collection *X*", có link mở tab collection.
  - Khi **Send**: header/query của auth collection được thêm vào request (jQuery prefilter trên `/api/send/start`).
  - Khi **Runner**: được thêm vào từng request trong `POST /api/run`.
- **Scripts của collection:**
  - Send: `runPreRequest` / `runTests` (source + `index-v71.js`) chạy `{collection script}` rồi `{request script}`,
    mỗi script trong một block riêng nên các khai báo `const` không đụng nhau.
  - Runner: script được ghép vào từng request. Chúng chạy qua cầu nối script của V12, nên test của collection có
    trong kết quả run.
- **Biến:**
  - `envMap()` của runtime xếp biến *global → collection → environment* (environment ưu tiên nhất), nên
    `{{colVar}}` được resolve, tô xanh trên URL và gửi đi đúng.
  - Runner nhận `collectionVariables` tách riêng khỏi `env`, nên "Keep variable values" chỉ ghi những thay đổi thật
    của environment.
- **Pinned environment mặc định:** mở một request của collection sẽ chọn environment DEFAULT. Bộ chọn
  environment trên header cập nhật theo.

## Backend

- Migration 6: cột `collections.meta` (JSON) lưu `description`, `auth`, `preRequest`, `tests`, `pinnedEnvs`,
  `defaultEnv`. Ghi khi lưu workspace, đọc lại trong `load_workspace` và `load_collection`.
- **Recent changes tự động:** mỗi lần lưu workspace, server so với trạng thái trước và ghi vào `changelog`:
  request thêm, sửa, đổi tên, chuyển đi, xoá; collection mới hoặc đổi tên. Các lần sửa liên tục trong 10 phút
  được gộp thành một dòng.
  - Giao diện nhóm theo ngày, rồi theo phút + người.
  - Bấm vào một nhóm để xem chi tiết. Nhóm *Renamed* có thêm "(was …)".
  - Mặc định hiện 3 nhóm, bấm *View all changes* để xem hết.
- `GET /api/collections/<id>/overview` trả về các số đếm, `changes` (kèm tên người), monitors, mocks, owner và
  `updatedAt`.
- `start_run` nhận `collectionVariables`; chúng có độ ưu tiên thấp nhất trong biến của run.

## Kiểm thử

`tests/check_collection_tab.py`, chạy trên `frontend-dist` thật với một echo server:
- Mở tab từ sidebar: tab đúng tên, đủ 5 tab con, collection được mở rộng.
- Overview hiện "2 requests" và "1 folder". Markdown hiển thị đúng heading, chữ đậm và danh sách.
- Ghim DEV và UAT; DEV thành DEFAULT. Mở request thì environment chuyển sang DEV và header cập nhật theo.
- Auth Bearer `{{tok}}`. Request kế thừa gửi `Bearer ABC`. Request "No Auth" không có header. Panel auth của
  request có lựa chọn kế thừa và tên collection.
- Biến collection `colVar=42` được lưu và gửi `?x=42`. Khi environment cũng định nghĩa `colVar`, giá trị của
  environment thắng.
- Test của collection chạy trước test của request khi Send.
- Runner: request nhận auth, biến và test của collection. Tab Runs liệt kê run đó.
- Đổi tên request thì Recent changes hiện "Renamed".
- Sau reload: description, auth, scripts, pinned environments, env mặc định và tab collection đều còn.

## Giới hạn

- Token/mật khẩu trong Authorization của collection lưu dạng chữ thường trong database. Token của request thì đã
  được đưa vào vault của hệ điều hành.
- Monitor và CLI dùng biến collection như trước, nhưng chưa áp auth và script của collection.
- Auth và script chỉ áp dụng ở cấp collection, chưa có cho folder.
- Fork và Share không làm, vì app chạy cục bộ.
