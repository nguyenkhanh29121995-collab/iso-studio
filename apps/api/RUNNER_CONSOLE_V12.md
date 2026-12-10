# V12 — Console Log của Run Results (mở từ History) đầy đủ như Postman

## Nguyên nhân console hiển thị rất ít

1. **Run có test script bị treo ở "Loading…".**
   `scoreItem()` gọi `runScript()` theo kiểu đồng bộ, nhưng từ khi có Worker sandbox thì `runScript()` là hàm async.
   Kết quả là `promise.filter(...)` ném `TypeError`. Run Results mở từ History vì thế không bao giờ có dữ liệu, và
   Console Log trống. Lỗi này có ở cả source lẫn bản build.
2. **Run đã lưu mất gần hết thông tin.**
   `run_items` chỉ lưu các trường cơ bản: method, URL, status, header/body. Những thứ footer Console có đều không được lưu:
   - status text;
   - header thật đã gửi đi (Host, Cookie từ cookie jar, Content-Type tự thêm);
   - network: địa chỉ remote/local, TLS, certificate;
   - timing DNS/Connect/TTFB/Download;
   - redirect;
   - execution id;
   - thời điểm gọi.
3. **Source và bản build lệch nhau.**
   Bản console V11 chỉ được vá thẳng vào `index-v71.js`. Source vẫn là console một dòng/request, nên `npm run build`
   sẽ làm mất V11.

## Sửa

**Backend**

- Migration 4 thêm cột `run_items.details` (JSON). Mỗi bước của Runner lưu thêm:
  - `statusText`, `sentHeaders` (header thật đã gửi), `network`, `timeline`, `redirects`, `finalUrl`;
  - `executionId`, `at` (thời điểm, đến mili giây), `bodyTruncated`, `contentType`, `preRequest`.
- `perform()` trả về `requestHeaders`, tức các header đã thực sự gửi lên mạng.
- `POST /api/run-scripts/<runId>` lưu kết quả test và output `console.log` của script, mỗi bước một lần.
  Mở lại run từ History sẽ dùng kết quả đã lưu, không chạy lại script (và các side effect như `pm.sendRequest`).
- `run_items()` đọc lại `details` và đánh dấu `storedBodyTruncated` khi body bị cắt ở 200.000 ký tự.

**Frontend: `frontend/public/runner-console.js`**

Cả source và `index-v71.js` đều gọi sang module này cho `scoreItem` và `rvConsole`, nên source và bản build
không còn lệch nhau.

Chấm test:
- Chạy bất đồng bộ trong Worker sandbox, tối đa 2 bước cùng lúc.
- Không thay đổi environment khi xem lại run.
- Hiện spinner "Running tests" trong lúc chấm.

Mỗi request là một dòng có thể mở rộng:
- **Dòng tóm tắt:** giờ (mili giây), METHOD, tên request và URL, số test đạt/tổng, số log, số lần retry, lỗi schema,
  status kèm status text, thời gian, dung lượng.
- **Các nút thao tác:** Open in tab, Copy as cURL, Copy response, Copy URL.
- **Phần chi tiết khi mở:**
  - Overview: URL, final URL, iteration/step, thời điểm, status, dung lượng và content-type, số lần thử,
    địa chỉ remote/local, TLS, kết nối mới hay keep-alive, execution id.
  - Error và gợi ý khắc phục (khi request lỗi).
  - Timing dạng thanh (DNS, Connect + TLS, TTFB, Download), tách theo từng hop nếu có redirect; danh sách Redirects.
  - Request Headers (header thật đã gửi), Request Body (JSON được format và tô màu) hoặc form-data.
  - Response Headers, Response Body. Body lớn chỉ hiện 200 KB đầu, có nút "Show all", kèm ghi chú khi bị cắt.
  - Tests (PASS/FAIL kèm thông báo lỗi), Console (output `console.log`/`warn`/`error` của script).
  - Schema validation, Iteration Data, Certificate, Pre-request Script, Test Script.

Thanh công cụ:
- Ô lọc theo URL, status, tên test, log hoặc nội dung body.
- Nhóm All/Errors/Failed/Passed kèm số lượng.
- Expand all / Collapse all.
- Hiển thị 200 dòng đầu, rồi "Show more".

Hành vi khác:
- Phần thân của mỗi dòng chỉ được dựng khi mở.
- Khi Run Results vẽ lại (poll trong lúc run đang chạy, hoặc khi chấm test xong), các dòng và mục đang mở,
  ô tìm kiếm đang gõ và vị trí cuộn đều được giữ nguyên.
- Run ghi trước V12 hiện một dòng thông báo rằng network, timing và sent headers không được lưu cho run đó.

## Kiểm thử

`tests/check_runner_console.py` (Playwright, chạy trên `frontend-dist` thật):
- Chạy 3 iteration × 3 request, gồm request có test, request 404 và host chết. Sau đó **restart server** và mở run từ History.
- Run Results không còn bị treo.
- Có 9 dòng chia theo 3 iteration. Dòng tóm tắt đúng: `1/1 tests`, `200 OK`, `404 Not Found`, `ERR`.
- Phần chi tiết có đủ Remote address, Execution ID, Timing, header thật (Host), body JSON, Tests kèm thông báo lỗi,
  và `console.log` của script.
- Kết quả test được lưu vào server.
- Các bộ lọc chạy đúng; ô tìm kiếm giữ focus.
- Expand all, Collapse all hoạt động; vị trí cuộn và các dòng đang mở được giữ sau khi vẽ lại.
- Open in tab dựng lại đúng request.
- Không có lỗi JavaScript.

## Duration của run hiện `0ms`

**Nguyên nhân.** `runs.started_at` và `runs.finished_at` chỉ được lưu đến giây (`now_iso()`). Phần lớn collection run
xong trong cùng một giây, nên `finished − started = 0`. Các run dài hơn thì luôn lệch tới ±1 giây.

**Sửa.**

- Run mới lưu `started_at` và `finished_at` đến mili giây (`run_clock()`).
- `GET /api/run/<id>` và `GET /api/runs` trả thêm `duration_ms`, do `run_duration_ms()` tính.
- Run cũ có hai mốc thời gian rơi vào cùng một giây sẽ lấy tổng thời gian của các request làm duration
  (ví dụ 120 + 85 = 205 ms), thay vì 0.
- Run Results và bảng "View all runs" dùng `duration_ms`. Khi run đang chạy, ô Duration hiện thời gian đã trôi qua
  và tự cập nhật.

**Kiểm thử.** `tests/check_runner_console.py` kiểm tra:
- mốc thời gian đến mili giây;
- `duration_ms > 0`, và ô Duration hiện đúng giá trị đó (không còn `0ms`);
- run cũ giả lập trả về 205 ms;
- danh sách `/api/runs` có `duration_ms` cho mọi run.
