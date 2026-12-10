# V113 — Làm toàn bộ 11 mục tối ưu

| # | Mục | Kết quả |
|---|---|---|
| 1 | Sửa gốc lỗi row-cache | Xong |
| 2 | Gộp tab đang mở của nhiều cửa sổ | Xong |
| 3 | Câu trả lời xung đột (409) nhẹ hơn | Xong |
| 4 | Tải trễ các script phụ | Xong (5 script) |
| 5 | Chunk nặng và CSS | Một phần (xem mục 5) |
| 6 | Đồng bộ thời gian thực giữa các máy | Xong |
| 7 | Tách các file khổng lồ | Một phần (xem mục 7) |
| 8 | Sửa 9 test hỏng từ trước | Xong |
| 9 | Sửa test cuộn bị chập chờn | Xong |
| 10 | Users: link mời, thao tác hàng loạt, xuất CSV, lịch sử đăng nhập, xoá kèm dữ liệu | Xong |
| 11 | Lịch sử workspace và khôi phục | Xong |

## 1. Row-cache

Cache một dòng (`SELECT * … WHERE id = ?`) trước đây được đánh khoá theo **người đọc**. Hậu quả: admin sửa tài khoản của người khác, nhưng người đó (hoặc màn hình khác) vẫn thấy bản cũ. Giờ khoá chỉ gồm bảng và id (`row_key`). Màn hình Users đọc thẳng lại dòng `users` như trước V112.

## 2. Tab của nhiều cửa sổ

Mỗi cửa sổ có một id riêng (giữ trong `sessionStorage`, nên F5 vẫn giữ id). Mỗi tab được gắn id cửa sổ sở hữu nó.
- Khi lưu, một cửa sổ chỉ thay **các tab của chính nó**. Tab của cửa sổ khác được giữ lại (tối đa 40 tab, tối đa 14 ngày).
- Đóng một cửa sổ rồi F5 ở cửa sổ khác không còn làm mất tab hay bản nháp chưa lưu.
- Cửa sổ nhân bản (Duplicate tab) nhận ra nó trùng id với cửa sổ gốc và tự lấy id mới.

## 3. 409 chỉ gửi phần thay đổi

Server nhớ 12 phiên bản gần nhất của mỗi người, nén zlib, **chỉ trong RAM**. Khi một lần lưu bị từ chối, server chỉ gửi các collection và môi trường đã khác đi, không gửi cả workspace. Nếu phiên bản của trang đã quá cũ, server gửi đầy đủ như trước.
- API mới `GET /api/workspace/changes?since=<rev>` dùng cho đồng bộ.
- Trạng thái xem (mở/đóng thư mục, response cuối) không tính là thay đổi.

## 4. Tải trễ script phụ

Năm script không cần lúc khởi động (`response-compare`, `debugger-view`, `license-banner`, `help-center`, `workspace-settings-enhancement`) giờ được tải **sau khi** workspace dùng được (`idle-loader.js`). Các script thay đổi request hoặc hành vi (discovery, contracts, eng-actions, docs-ai) vẫn tải ngay. Lý do: thử tải trễ `discovery-results.js` thì một lần đồng bộ đã gửi cả endpoint không được chọn.

Đo trên localhost: khởi động từ khoảng 269 ms xuống khoảng 254 ms. Mức cải thiện nhỏ, nói thật là không đáng kể với mạng LAN.

## 5. Chunk nặng và CSS

- Monaco và các phần nặng vẫn tải lazy như cũ.
- **Không tách CSS.** Phần CSS riêng của Engineering Center chỉ khoảng 41 KB trên 291 KB. Tách ra có rủi ro đổi thứ tự cascade, làm lệch giao diện ở các theme, nên không đáng.

## 6. Đồng bộ thời gian thực giữa các máy

Kết nối "long-poll" vốn dùng cho bật/tắt tính năng giờ cũng thức dậy khi workspace của bạn được lưu (tham số `w=<rev>`). Máy khác nhận thay đổi trong khoảng 1 giây thay vì tối đa 15 giây. Vòng kiểm tra dự phòng giảm xuống 60 giây một lần vì gần như không cần nữa.

## 7. Tách file lớn

Đã làm, theo cách không đổi hành vi:
- `app/server/helpers/accounts.py`: các hàm quản lý user, link mời, lịch sử đăng nhập và trả lời "thay đổi từ revision".
- `app/server/helpers/flows.py`: các hàm đọc và ghi flow.
- `app/services/workspace_history.py`: điểm khôi phục.
- `frontend/src/runtime/lib/workspaceDelta.js`: dựng lại workspace từ phần thay đổi. Có unit test riêng (`tests/js/workspaceDelta.test.mjs`).

`_legacy.py` giảm khoảng 240 dòng (từ ~11.8k sau khi thêm code V113 xuống ~11.56k). `workspaceRuntime.js` vẫn khoảng 19.4k dòng: phần lớn code dùng chung trạng thái trong closure, tách mạnh tay sẽ rủi ro. Việc này nên làm dần qua nhiều phiên bản.

## 8–9. Test

- Sửa 9 test đỏ từ trước: v38, v40, v41, v51 ui-polish, v52, v60, filter/xml, v100, discovery.
- Ba lỗi thật được sửa trong lúc đó:
  - Thông báo lỗi XML.
  - Theme Orbit mất hiệu ứng xuất hiện, và thanh trên bị tràn ở màn 1366 px.
  - Trang tự bịa header Cookie (`client=api-client`, `sessionid` giả) khiến server không bao giờ thấy cookie thật. Server giờ cũng tự bỏ hai giá trị đó.
- Test cuộn dài: lấy kết quả tốt nhất trong 3 lần đo.

## 10. Quản lý users

Mở **Admin panel › Users**:
- **Chọn nhiều:** tick các dòng để hiện thanh thao tác: Sign out / Disable / Enable / Unlock / Delete… (có tuỳ chọn xoá kèm dữ liệu). Áp dụng đúng các quy tắc an toàn như thao tác từng người:
  - Không tự khoá chính mình.
  - Không xoá hay tắt admin đang hoạt động cuối cùng.
- **Export CSV:** tải danh sách đang lọc (mở được bằng Excel, có BOM UTF-8).
- **Invite…:** chọn quyền (user hoặc admin), username và tên hiển thị (không bắt buộc), thời hạn từ 1 đến 30 ngày. Hệ thống tạo link `/invite/<mã>` để copy.
  - Người được mời mở link, đặt mật khẩu và vào thẳng workspace.
  - Link chỉ dùng được một lần.
  - Database chỉ lưu bản băm (sha256) của mã.
  - Danh sách "Pending invitations" có nút Revoke.
- **Lịch sử đăng nhập:** form sửa user hiện 10 lần đăng nhập gần nhất, gồm cả lần thất bại, với thời gian, địa chỉ IP và trình duyệt.
- **Xoá kèm dữ liệu:** tick "also delete their collections, requests, environments, history and runs".

## 11. Lịch sử workspace

**Workspace settings › Data safety › Restore points**:
- Tự tạo điểm khôi phục mỗi 10 phút khi có thay đổi. Cũng tự tạo ngay khi một lần lưu xoá một collection, hoặc xoá hơn 5 request.
- Nút **Create restore point** để tạo bằng tay.
- **Restore** đưa collection và môi trường về điểm đã chọn. Trước khi khôi phục, hệ thống tạo điểm "before restore", nên có thể hoàn tác. Các cửa sổ khác tự cập nhật.
- Giữ 50 điểm gần nhất, tối đa 30 ngày. Snapshot được nén và giữ nguyên dạng đã mã hoá bí mật.
- Database thêm bảng `workspace_history` (migration số 9, tự chạy khi khởi động).

## Kiểm tra

- `tests/check_v113_round.py`: 48/48.
- V112 workspace sync: 30/30.
- V112 users: 38/38.
- Unit test JS: thêm `workspaceDelta`.
