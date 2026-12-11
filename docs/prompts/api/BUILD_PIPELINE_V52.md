# V52 — Bước 1: build frontend-dist từ source, bỏ cách vá tay

## Hiện trạng trước bước này
- `frontend-dist` được **vá trực tiếp** qua nhiều phiên. Bundle chính phải đổi tên tay (v70 → v79) để trình duyệt
  không dùng bản cũ.
- Trong dist còn sót bản cũ `index-v70.js` (959 KB, không còn dùng). Ba test build fail ngay từ bản gốc.
- **Source mới hơn dist ở nhiều chỗ.** Phần việc V95 (pipeline build, `pmSpec` / `isHttpCommand` cho
  `request-pro-next` / `ui-polish`, theme Apple, `theme-chibi` mới…) nằm trong source nhưng dist chưa từng được
  build lại. Ngược lại, có 4 file chỉ tồn tại trong dist.

## Đã làm trong bước này
1. **Đưa 4 file chỉ có trong dist về source** (`frontend/public/`): `aew-performance-v7.js` (kèm bản sửa F5 của
   V28), `aew-heavy-worker-v7.js`, `request-body-tab-isolation.js`, `commercial-1.0.js`. `frontend/index.html` nạp
   `request-body-tab-isolation.js` và `aew-performance-v7.js` đúng thứ tự như dist.
2. **Kiểm tra các bản vá dist trong phiên này đã có trong source:** payload, syncEditor, data-pm-script, JSONC,
   recolour, CSS khi xuất docs, cURL `--data`, export POST… đều có. `node --check` cho runtime source và toàn bộ
   `frontend/public/*.js` không báo lỗi cú pháp.
3. **Cache-busting tự động:** plugin V95 (`frontend/build/aewPublicAssets.mjs`) gắn `?v=<hash nội dung>` cho mọi
   helper script, ghi `aew-build.json`, và chép Monaco về máy (`monaco-editor` đã có trong lockfile), nên không cần
   CDN. Bundle và chunk do Vite đặt tên theo hash, **không còn đổi tên tay**.
4. **Công cụ mới `tools/build_frontend.py`:**
   - chạy `npm ci` khi cần, rồi `npm run build`;
   - **kiểm tra dist:**
     - chỉ có một entry `/assets/index-<hash>.js`, không có query string;
     - mọi chunk import đúng entry đó, nên không thể có 2 runtime;
     - mọi helper script tồn tại và có hash nội dung;
     - không còn file `*-v7x.js` / `index-v70.js`;
   - chạy ~50 test hồi quy trên bản vừa build và ghi `build-report.txt`.

   Đã chạy thử phần kiểm tra trên dist vá tay hiện tại: nó bắt đúng các lỗi (thiếu `aew-build.json`, key `?v=` viết
   tay…).
5. **Test không còn đọc file chết `index-v70.js`:** `check_v89`, `check_v91`, `check_v92` lấy bundle thật từ
   `index.html` (`tests/_bundle.py`). `npm run build:verify` và `npm run build:quick` gọi công cụ trên.

## Chưa làm được trong môi trường của mình
Môi trường này **không có internet**, nên không `npm ci` được (thiếu vite, tailwind, plugin-react…) và **chưa build
thử được**. Phần build và chạy test phải làm trên máy bạn.

## Bạn làm trên máy (Windows)
1. **Giữ bản đang chạy để quay lại nếu cần:** giữ file `aew-v51-…zip`, hoặc copy `frontend-dist` thành
   `frontend-dist.bak`. Lệnh build sẽ xoá sạch `frontend-dist` rồi tạo lại.
2. Cần Node.js 20 trở lên (`node -v`).
3. Trong thư mục dự án chạy:
   ```
   py tools\build_frontend.py --quick
   ```
   Lệnh này cài thư viện, build, kiểm tra dist và chạy 6 test nhanh. Nếu đều PASS, chạy bản đầy đủ (~50 test, có
   thể mất 30–60 phút):
   ```
   py tools\build_frontend.py --skip-install
   ```
4. Gửi mình file `build-report.txt`, hoặc phần log lỗi nếu build không qua. Nếu `tsc -b` báo lỗi kiểu dữ liệu, có
   thể thử `--no-tsc` để xem riêng bundle có build được không, rồi gửi lỗi cho mình sửa.

## Quy tắc từ giờ
- **Chỉ sửa trong `frontend/src` và `frontend/public`.** Không sửa `frontend-dist`; nó được tạo lại mỗi lần build.
- Phát hành bằng `py tools\build_frontend.py`. Chỉ phát hành khi `build-report.txt` toàn PASS.

# V57 — Sửa các lỗi trong lần build đầu tiên trên máy

Kết quả `--quick` lần đầu: `check_p0_p7_consolidated`, `check_v35_response_runtime` FAIL; `check_app_fixes`
(`No module named 'PIL'`) và `check_collection_tab` (khung chữ ╚═══ của Playwright) FAIL.

**1. P0–P7 và V35 fail vì test, không phải vì app**
- Các test này kiểm tra *cách viết* code bằng cách tìm chuỗi nguyên văn trong `frontend-dist/request-pro-next.js`,
  `script-sandbox.js`, `workspace-settings-enhancement.js`…, vd. `async function aiDebug()`,
  `if(!$q('#aewAiDebug',wrap))`, `P0–P7 runtime active`.
- Từ V53, bước build **nén** các script này nên tên hàm bên trong bị rút gọn, dấu `–` thành `\u2013`… và chuỗi không
  còn khớp.
- **Sửa:**
  - 10 test như vậy giờ đọc **bản gốc chưa nén** trong `frontend/public/` (`tests/_source.py: shipped_script`) và vẫn
    kiểm tra bản trong `frontend-dist` có tồn tại;
  - test kiểm tra bundle chính chấp nhận tên biến bị rút gọn (`\w+.st==="timing"`);
  - bước nén giữ nguyên ký tự Unicode (`charset: 'utf8'`).
- Trên bản hiện tại, cả 10 test đều pass.

**2. `check_app_fixes` / `check_collection_tab`: máy chưa có công cụ test**
- Các test giao diện cần Playwright, trình duyệt Chromium của nó và Pillow. Khung ╚═══ là thông báo của Playwright
  khi chưa cài Chromium.
- **Cài một lần:**
  ```
  py -m pip install -r tests\requirements.txt
  py -m playwright install chromium
  ```
- `tools/build_frontend.py` giờ **kiểm tra trước** các công cụ này. Thiếu thì báo đúng lệnh cần chạy, thay vì để
  hàng chục test fail khó hiểu.
- Test chạy với UTF-8 (`PYTHONUTF8=1`) nên thông báo lỗi tiếng Việt / ký tự khung hiện đúng trên console Windows.

# V80 — Một lệnh để build và gửi kết quả

```
py tools\build_and_report.py          (hoặc double-click tools\build_and_report.cmd)
py tools\build_and_report.py --quick  (chỉ vài test nhanh, ~5 phút)
py tools\build_and_report.py --restore  (quay lại bản đang chạy trước khi build)
```

**macOS / Linux:** dùng `python3 tools/build_and_report.py` (thêm `--quick` hoặc `--restore` như trên).

- Python của Homebrew và Python hệ thống trên Linux không cho `pip install` (báo lỗi "externally-managed-environment", PEP 668). Khi gặp lỗi này, lệnh tự tạo môi trường riêng `.venv-tests` trong thư mục dự án, cài Playwright và Pillow vào đó rồi chạy test bằng môi trường này. Python của hệ thống không bị đụng tới.
- Lần chạy sau sẽ dùng lại `.venv-tests`.
- `npm run build:verify` cũng tự dùng `.venv-tests` nếu thư mục này có sẵn.
- Nếu vẫn không cài được công cụ test, kết quả báo `BUILD OK — regression tests NOT run`, mã thoát 3. Đây không phải lỗi build: bản build vẫn dùng được.

**Lệnh này tự làm:**
1. Sao lưu `frontend-dist` thành `frontend-dist.bak` (chỉ lần đầu; bản sao lưu có sẵn được giữ nguyên).
2. Cài công cụ test nếu thiếu: Playwright, Chromium của Playwright, Pillow.
3. Chạy `tools/build_frontend.py`: `npm ci` khi cần, `npm run build`, kiểm tra dist, chạy cả bộ test.
4. Đóng gói vào **`build-result.zip`** ở thư mục dự án:
   - `build-log.txt`: toàn bộ log, kèm phiên bản OS / Python / Node / npm / git / java;
   - `test-report.md` / `.xml`, `build-report.txt`, `aew-build.json`.

   Báo cáo cũ được xoá trước khi chạy, nên file zip luôn là của **lần chạy này**.

**Gửi lại đúng một file `build-result.zip`.** Nếu build hỏng, `--restore` đưa `frontend-dist.bak` về, rồi khởi động lại
`py app.py` là app chạy như trước.

Đã thử trên máy này (không có internet, nên `npm ci` thất bại như dự kiến): công cụ vẫn ghi log, đóng gói zip, và
`--restore` khôi phục đúng bản sao lưu.
