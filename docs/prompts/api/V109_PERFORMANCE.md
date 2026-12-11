# V109 — Tối ưu hiệu năng toàn bộ (backend + giao diện)

Mục tiêu: nhanh hơn ở những thao tác làm hằng ngày — mở app, F5, bấm Send, mở request ở thanh bên, gõ body —
mà **không đổi giao diện, dữ liệu hay hành vi**. Mỗi thay đổi đều được đo trước/sau trên workspace thật
(7 collection, 192 request, ~1 MB) bằng Chromium thật.

## Kết quả đo (trước → sau)

| Thao tác | Trước | Sau |
|---|---|---|
| Send tới API nội bộ trả nhanh (bấm → thấy response) | ~300 ms | ~55 ms |
| Send, response JSON ~200 KB / ~1,2 MB | ~390 / ~470 ms | ~165 / ~330 ms |
| Mở app lần đầu (workspace thật, tới khi thanh bên hiện) | ~660 ms | ~505 ms |
| F5 (đã có cache) | ~430 ms | ~320 ms |
| Script helper tải lại mỗi lần F5 | ~240 KB, 45 file | 0 (cache theo hash nội dung) |
| Mở 12 request liên tiếp ở thanh bên: dữ liệu gửi lên server | 20 lần lưu, ~21 MB | 1 lưu đầy đủ + 9 lưu UI + 1 snapshot, ~2,4 MB |
| … thời gian luồng chính của trình duyệt | ~2,2 s | ~1,0 s |
| `GET /api/workspace` (xử lý trên server) | ~24 ms | ~8 ms |
| Lưu workspace đầy đủ (server) | ~47 ms | ~28 ms |
| Lưu khi chỉ UI đổi (server) | ~47 ms (lưu đầy đủ) | <1 ms |
| Mỗi request tới server (ping, cùng kết nối) | ~2 ms + 13 dòng log console | ~0,2 ms |
| Gõ phím trong body 5.400 dòng (JS mỗi phím) | ~72 ms | ~41 ms |
| Theme Orbit khi đứng yên: raster lại nền | ~450 ms/giây | 0 |
| Theme Chibi khi đứng yên: CPU luồng chính | ~120 ms/giây | ~47 ms/giây |

(Đo trên Linux, Chromium headless không GPU; máy Windows chậm hơn nên chênh lệch tuyệt đối thường còn lớn hơn —
nhất là phần log console và truy cập file.)

## Backend (Python)

1. **Tắt log `[PERF]` mặc định.** Mỗi request in 13 dòng ra console; trên cmd/PowerShell của Windows ghi console
   rất chậm và tuần tự, nên một lần mở app (~70 request) và mỗi lần poll của Send đều phải trả giá này.
   Bật lại khi cần chẩn đoán: `API_PERF_LOG=1`.
2. **HTTP/1.1 keep-alive** (trước là HTTP/1.0: mỗi request mở một kết nối TCP + một thread mới). An toàn cho mọi
   route mà không phải sửa từng route: response không có `Content-Length` tự đóng kết nối; body request mà route
   không đọc thì được đọc bỏ (≤ 1 MB) hoặc đóng kết nối; bật `TCP_NODELAY`. Kết nối rảnh tự đóng sau 75 giây.
   Tắt: `API_WORKSPACE_HTTP_KEEPALIVE=0`.
3. **File tĩnh phục vụ ngay đầu hàng route** (trước đi qua ~40 nhánh route, kể cả tạo `EngineeringService` có truy
   vấn DB). File được giữ trong RAM (theo mtime + size), có `ETag` → trình duyệt nhận `304` thay vì tải lại.
   Script helper có `?v=<hash 10 ký tự>` (do bản build ghi vào index.html) được cache vĩnh viễn (`immutable`).
   Content-Type cố định theo đuôi file (mimetypes trên Windows đọc registry, có máy trả `text/plain` cho `.js`).
4. **Bỏ truy vấn DB thừa ở mỗi request:** `EngineeringPlatform` chỉ ghi phiên bản schema một lần cho mỗi store
   (trước: một `SELECT` mỗi GET/POST, mỗi request gửi đi, mỗi trace — với PostgreSQL là một vòng mạng).
5. **Kiểm tra license khi ghi:** trước mỗi POST tạo `LicenseService` → ~30 lệnh hệ thống file (mkdir 8 thư mục,
   đọc khóa công khai, 3 file trial…). Giờ trạng thái "được ghi" dùng lại 10 giây; trạng thái read-only luôn kiểm
   tra lại, nên kích hoạt/nhập license có hiệu lực ngay. **Sửa lỗi kèm theo:** khi nhiều request ghi đến cùng lúc
   (UI gửi lưu + Send song song), các luồng cùng đọc/ghi `config/license.json`; luồng nào đọc trúng file đang ghi
   dở sẽ hiểu là "không có trial" và trả **"License is read-only"** cho request đó. Giờ chỉ một luồng đánh giá
   license tại một thời điểm và file được ghi nguyên tử (file tạm + replace).
6. **Sao chép dữ liệu nhanh hơn ~5 lần:** `copy.deepcopy` và `json.loads(json.dumps())` trên cây workspace được
   thay bằng hàm sao chép chuyên cho dữ liệu JSON (kết quả giống hệt); bỏ lần deep-copy thứ hai cho từng request
   khi đã có bản sao toàn cục; khi tải workspace không sao chép nữa (dữ liệu vừa đọc từ DB). Cache RAM sao chép
   ngoài lock nên một bản ghi lớn không chặn các luồng khác.
7. **Lưu "chỉ UI" (`uiOnly`)**: khi collections/environments không đổi so với lần lưu thành công trước, trang chỉ
   gửi phần UI; server ghi đúng dòng UI (vẫn qua bước cất credential vào vault) và giữ nguyên collections. Lần lưu
   bị từ chối vì cũ (stale) giờ trả `stale: true` để trang gửi lại đầy đủ lần sau.
8. **Send: poll được "giữ" (`GET /api/send/job/<id>?wait=1500`)** — server trả ngay khi request xong thay vì
   trình duyệt hỏi lại mỗi 250 ms. Tối đa 2 poll giữ cùng lúc (Send, Flow, `pm.sendRequest` dùng chung), nên vẫn
   còn ≥ 4 kết nối cho phần còn lại của UI (`check_no_ui_stall` vẫn đạt: ping 2–4 ms khi 8 request chậm đang chạy).
9. **JSON lớn gửi cho máy khác trong LAN được nén gzip** (workspace ~1 MB → ~0,6 MB). Localhost không nén
   (chỉ tốn CPU).

## Giao diện

1. **Font tự host** (`frontend/src/styles/fonts.css` + `fonts/*.woff2`, từ @fontsource — chính file của Google
   Fonts, giấy phép OFL). Stylesheet Google trước đây chặn render và chặn mọi script defer: offline, sau proxy hoặc
   firewall chặn thì phải chờ hết timeout; bản desktop (CSP) thì không bao giờ tải được. Cùng họ font và độ đậm
   (Inter, JetBrains Mono, IBM Plex Sans, Lora dạng variable như Google; IBM Plex Mono, Space Mono dạng tĩnh);
   chỉ tải subset khi trang thật sự dùng.
2. **`<link rel="modulepreload">` cho chunk runtime (~700 KB)** — trước chỉ bắt đầu tải sau khi entry và các
   script defer chạy xong (~0,4 s). Plugin `aewPreloadRuntime()` trong `frontend/build/aewPublicAssets.mjs`.
3. **Lưu workspace:** chuỗi JSON được dựng theo 2 phần (collections | UI) để biết có cần gửi collections không;
   payload đầy đủ vẫn giống từng byte như trước. Snapshot phục hồi chỉ serialize 1 lần (trước 3 lần ~1 MB) và
   bỏ qua nếu không đổi; "lưu ngay" (mở/chuyển request, tab mới…) vẫn ghi DB ngay nhưng snapshot phục hồi đi
   theo nhịp 2 giây như mọi thay đổi khác (trước: ~1 MB mỗi cú bấm). Lưu cuối khi đóng/F5 (`pagehide`) dùng bản
   "chỉ UI" nên giờ lọt giới hạn 64 KB của keepalive cả với workspace lớn.
4. **Body editor:** đọc text/đánh số dòng/tìm dòng chứa con trỏ bằng DOM gốc thay vì jQuery `.children('.cl')`
   (khớp selector từng dòng), chỉ ghi `data-n` khi số dòng đổi, đặt con trỏ bằng một `collapse()`. Bộ tô màu
   comment (`body-editor-ui.js`) bỏ qua ngay body không có `//` hoặc `/*`, và kiểm tra từng dòng bằng
   `textContent` trước khi dùng TreeWalker.
5. **`popup-keys.js`:** sau mỗi thay đổi DOM nó gọi `getComputedStyle` + `getClientRects` (ép layout toàn trang,
   ~50 ms lúc khởi động) — giờ dùng `checkVisibility()` và chỉ ghi `aria-expanded` khi giá trị đổi.
6. **Theme Orbit:** sao trôi bằng `transform` của layer (dịch theo modulo kích thước ô ảnh — hình giống hệt) thay vì
   đổi `background-position` mỗi khung hình (làm raster lại ~1,5 màn hình sao mỗi frame); các lớp chuyển động có
   layer riêng (`will-change`); vòng cập nhật giới hạn ~60–75 lần/giây trên màn 120/144 Hz. Chuyển động vẫn liên
   tục, không reset (V76/V78 giữ nguyên).
7. **Theme Chibi:** SMIL `<animate>` liên tục trong SVG mascot (chớp mắt, thở, chữ "z") làm Chrome vẽ lại mỗi
   frame; giờ là chuỗi `<set>` theo đúng nhịp cũ (chớp mắt bước 42 ms, "z" 200 ms, thở 300 ms —
   `tools/stepsmil.py`), và `k-bob` có layer riêng.

## Không đổi

- Định dạng dữ liệu, DB schema, API cũ (`/api/send`, `/api/send/start`, poll không có `wait` vẫn như trước).
- Ngữ nghĩa lưu: lưu đầy đủ vẫn là lần đầu sau khi mở trang, sau lỗi, sau stale, và mọi lúc collections đổi.
- `/classic` (postman-clone.html) giữ nguyên.

## Cập nhật bản đang chạy

Không có package npm mới — `node_modules` hiện có dùng tiếp được. `frontend-dist` trong gói đã build sẵn.
Gói **không** chứa `frontend/node_modules`, dữ liệu chạy (`config/`, `backups/`, `cache/`, `recovery/`, `logs/`,
`diagnostics/`, `knowledge_vault/`, `.trial`, `workspace.db`) và file khóa license trong `tools/` — nên giải nén
**đè lên thư mục hiện tại**: các file đó được giữ nguyên.

1. Dừng `py app.py`.
2. Xoá thư mục `frontend-dist` cũ (tên file build có hash, file cũ không bị ghi đè mà nằm lại bên cạnh).
3. Giải nén đè vào thư mục `api-engineering-workspace` hiện có.
4. Chạy lại `py app.py`. Trình duyệt còn giữ bản cũ thì Ctrl+F5 một lần.

Muốn build lại: `cd frontend && npm run build` (hoặc `py tools\build_frontend.py`).

## Kiểm thử

- Mới: `tests/check_v109_performance.py` (24 kiểm tra: cache tĩnh/ETag/304, keep-alive + body không đọc,
  poll giữ, lưu chỉ UI/stale, hàm sao chép == deepcopy/json, wiring frontend, Send < 200 ms trên Chromium).
  Đã thêm vào danh sách FULL của `tools/build_frontend.py` cùng `check_no_ui_stall`.
- Sửa test cũ đã lỗi thời (fail cả trên mã gốc): `check_v35_response_runtime` (V102 đã chuyển `pm`/`expect` sang
  `script-sandbox.js`), `check_v95_build_pipeline` (V101 thêm `frontend_source_hash()` mà test không nạp).
  `check_body_var_suggest` đọc danh sách gợi ý ngay sau phím cuối, trước `setTimeout(0)` làm mới danh sách —
  giờ chờ danh sách cuối cùng (điều kiện kiểm tra giữ nguyên).
- `tools/run_checks.py`: **141/150 đạt**. 9 test còn fail đều fail **y hệt trên mã gốc** (đã chạy đối chứng trên
  cùng máy, cùng bản build): `check_discovery_ui`, `check_filter_and_xml_lint`, `check_v100_no_fake_cookie`,
  `check_v38_ui`, `check_v40_error_boundary`, `check_v41_response_tools`, `check_v51_ui_polish`,
  `check_v52_theme_orbit`, `check_v60_sky_performance` (vd. V78 đã bỏ dừng sky khi cuộn chuột nhưng test V60 vẫn
  đòi). `check_v69_ux` thỉnh thoảng fail ở cả hai bản (kéo splitter phụ thuộc thời gian).
- `npm run test:unit` 58/58, `tsc -b` sạch. `npm test` (vitest): 4 test trong `workspace.test.tsx` fail giống hệt
  mã gốc.
- Giao diện: ảnh chụp theme Dark giống từng pixel với bản gốc; Chibi khác 0,01% (nhịp chớp mắt); Orbit chỉ khác vị
  trí ngẫu nhiên của bầu trời. Lớp sao Orbit luôn phủ kín màn hình ở mọi độ dịch (kiểm tra 1440×900, 1920×1080,
  900×700).
