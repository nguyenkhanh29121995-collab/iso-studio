# V17 — Collection › Runs (Functional / Scheduled / Performance) và sửa tab Authorization

## Authorization: chọn kiểu auth không có tác dụng

**Nguyên nhân.** App tự biến mọi `<select class="sel">` thành dropdown riêng (`cselect`). Khi người dùng chọn
một mục, dropdown này báo thay đổi bằng `$(select).trigger('change')` của jQuery, mà `addEventListener('change')`
gốc của trình duyệt không bao giờ nhận được sự kiện đó. Vì vậy chọn Bearer / Basic / API Key thì không có gì xảy ra:
không lưu, không hiện ô nhập.

Test cũ không bắt được lỗi vì dùng `select_option`, cách này bắn sự kiện gốc. Mình đã kiểm tra lại: chạy test
mới trên bản v16 thì test fail đúng ở bước này.

**Sửa.**
- Mọi sự kiện `change` trong tab collection giờ được nghe qua jQuery. jQuery nhận được cả `.trigger()` lẫn sự kiện
  thật của trình duyệt.
- Panel Authorization của request khi để **Inherit auth from parent** giờ hiển thị đầy đủ:
  - kiểu auth và tên collection;
  - header sẽ được gửi (`Authorization: Bearer …`, `Basic …`, hoặc tên header/query của API key);
  - giá trị: biến `{{…}}` hiện nguyên văn, giá trị thật bị che;
  - link "Edit collection authorization".
- Khi request chưa nằm trong collection nào, panel ghi rõ là không có gì để kế thừa.

## Runs: giống Postman

**Ba chế độ xem**, mỗi chế độ ghi kèm số lượng run:
- **Functional:** run từ Collection Runner và CLI.
- **Scheduled:** các thẻ monitor của collection (lịch chạy, environment, lần chạy cuối và trạng thái, lần chạy kế
  tiếp; công tắc tạm dừng/tiếp tục; nút *Run now*), bên dưới là các run do monitor tạo.
- **Performance:** cột Virtual users, Duration, Requests, Errors, Error rate, Avg. Resp. Time.

**Bộ lọc** (dropdown gốc nên luôn hoạt động):
- Show: Last 25 / 50 / 100 / 500 runs.
- Run by.
- Run status: Passed / Failed / Stopped / Running.
- Source (trong Functional).
- Nút *Clear filters*.

**Bảng trải hết chiều rộng trang**, với các cột: Status, Start time (ngày + giờ), Source (kèm environment),
Duration, All tests, Passed, Failed, Skipped, Avg. Resp. Time, Run by, Comments.
- Bấm một dòng (hoặc Enter) để mở kết quả run.
- Bấm ô *Comments* để ghi chú ngay trên dòng (Enter lưu, Esc huỷ); thao tác này không mở run.
- Run đang chạy được tự làm mới mỗi 2,5 giây.

**Trạng thái trống** cho từng chế độ, kèm nút mở thẳng Runner:
- Functional: chế độ chạy thủ công;
- Scheduled: chế độ *Schedule*;
- Performance: tab *Performance*.

## Backend

- **Migration 7:** thêm `runs.status` (done/stopped) và `runs.comment`.
  - `finish_run(..., status=)` ghi trạng thái kết thúc.
  - Performance run chỉ bị coi là *stopped* khi dừng trước hạn ít nhất 1 giây. Các luồng virtual user luôn nhận
    tín hiệu stop khi hết thời gian, nên trước đây mọi performance run đều hiện "Stopped".
- **`GET /api/runs?collection=`** trả các dòng gọn (không kèm config của request) và thêm:
  - `mode` (functional/performance), `status` (passed/failed/stopped/running), `source`/`sourceKind`;
  - `runBy` (tên người chạy), `comment`, `skipped` (số request chưa chạy của run bị dừng);
  - `vus`, `perfDuration`;
  - với performance run: `avg_time_ms` tính từ `metrics_samples`.
- **`POST /api/run-comment/<id>`** lưu ghi chú cho run.
- **Run do monitor tạo** giờ được ghi `collectionId` và `environmentName`. Trước đây các run này không gắn với
  collection nào, nên không thể hiện trong collection.

## Kiểm thử

`tests/check_collection_tab.py`:
- **Authorization:** chọn Bearer qua dropdown thật của app thì ô Token hiện ra và giá trị được lưu. Panel của
  request hiện `Bearer Token`, `{{tok}}`, `Authorization: Bearer`.
- **Functional:**
  - có đủ ba chế độ xem và đúng thứ tự cột;
  - dòng run hiện Passed / Runner / DEV / smoke;
  - bảng rộng hơn 85% trang;
  - lọc Failed ra trạng thái trống, *Clear filters* đưa về như cũ;
  - ghi chú lưu xuống server và không mở thêm tab.
- **Scheduled:** thẻ monitor "Nightly · Every 1 hour"; *Run now* tạo một run monitor trong bảng; công tắc tạm dừng
  được monitor.
- **Performance:** performance run chỉ nằm trong Performance, có đủ cột, hiện Passed, 2 VUs, 0.0%, có thời gian
  phản hồi trung bình.
- Functional không lẫn run của monitor hay performance.

Toàn bộ các test khác vẫn pass.
