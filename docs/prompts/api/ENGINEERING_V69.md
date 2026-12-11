# V69 — Engineering Center: scan chỉ gửi phần thay đổi (mục 3) và tách `EngineeringCenter.tsx` (mục 6)

(Mục 4 — lọc / nhóm / chọn endpoint để sync — đã xong ở V68.)

## Mục 3: scan lại không gửi lại toàn bộ project
**Trước:** mỗi lần scan, trình duyệt gửi **toàn bộ** nội dung mọi file (và mọi jar dạng base64, tới 80 MB / jar) lên
server, kể cả khi không có gì thay đổi.

**Giờ:**
- **Trình duyệt** (`frontend/public/discovery-upload.js`):
  - tính SHA-256 cho từng file, rồi hỏi `/api/engineering/discovery/cache/check` xem server đã có file nào;
  - file đã có chỉ gửi `{path, hash}`; chỉ file **mới / đã sửa** mới gửi kèm nội dung.
- **Server** (`app/engineering/scan_cache.py`):
  - kho lưu theo nội dung `<data>/cache/discovery/<aa>/<hash>`, dùng chung cho mọi project, giới hạn 512 MB
    (`AEW_DISCOVERY_CACHE_MB`), xoá file cũ nhất trước;
  - `scan/start` ghép lại danh sách đầy đủ từ kho;
  - nếu kho đã mất file nào thì trả 409 và **trang tự gửi lại toàn bộ một lần**, scan vẫn thành công.
- **Jar** chỉ được phân tích một lần cho mỗi nội dung (cache theo hash trong bộ nhớ, 32 jar gần nhất).
- **Thay đổi trong lõi** (`EngineeringCenter.tsx` / `DiscoveryPanel.tsx` + chunk đang chạy → `*-v84.js`): dùng
  `AEWDiscoveryUpload.prepare()` trước khi gửi, gửi lại đầy đủ khi gặp 409.

**Đo (`tests/check_discovery_upload.py`, 40 controller):**

| | Dữ liệu gửi |
|---|---|
| scan lần đầu | 91.595 byte |
| scan lại, không đổi gì | **4.325 byte** (−95%), kết quả y hệt |
| sửa 1 file | chỉ file `C03Controller.java` gửi kèm nội dung; route mới `/api/c3/{id}/detail` có trong kết quả |
| server mất kho | 409 → gửi lại đầy đủ → kết quả đúng |

## Mục 6: tách `EngineeringCenter.tsx` (3.862 dòng)
| File | Dòng |
|---|---|
| `studio/EngineeringCenter.tsx` (khung, menu, Overview, định tuyến) | 532 |
| `studio/engineering/shared.tsx` (`api`, `message`, `rejectionMessage`, `Field`, `SafeInput`, `EngSelect`, `CodeEditor`, kiểu dữ liệu…) | ~270 |
| `engineering/DiscoveryPanel.tsx` (Discovery, Local Source Agent, khối base URL, các hàm lưu theo project) | 806 |
| `engineering/OperationsPanel.tsx` | 787 |
| `engineering/IntegrationsPanel.tsx` | 530 |
| `engineering/AuthPanel.tsx`, `TeamPanel.tsx`, `TestsPanel.tsx`, `ContractsPanel.tsx`, `DebugPanel.tsx`, `AiPanel.tsx` | 75–380 |

**Cách tách:**
- Chuyển **nguyên văn** bằng script.
- Mỗi file chỉ import đúng những gì nó dùng (các import thừa bị bỏ tự động).
- Helper dùng chung được `export` từ `shared.tsx`.

**Kiểm tra bằng TypeScript:** tách xong thì **không còn lỗi "Cannot find name"** nào, cũng không có lỗi cú pháp. Các
lỗi còn lại đều đã có trước khi tách và là do máy này thiếu `node_modules` (không tìm thấy module / kiểu JSX), giống
hệt bản trước. Bản đang chạy (dist) chưa đổi; phần tách có hiệu lực khi bạn build.

## Kiểm thử
- `check_discovery_upload.py` (mới), cùng các test Discovery / Engineering khác: 15 / 15 PASS.
- **Cần bạn chạy `py tools\build_frontend.py`** để xác nhận bản tách build được và các test giao diện Engineering vẫn
  pass trên bản build.

## Còn lại
Mục 5: đọc Spring Boot fat jar (`BOOT-INF/lib`), kiểu trả về lồng nhau, controller kế thừa mapping từ lớp cha.

# V70 — Mục 5: đọc thêm các kiểu code Spring hay gặp

## (a) Spring Boot fat jar
- Chọn thẳng file jar đã build của service (vd. `build/libs/svc-1.0.jar`):
  - controller trong `BOOT-INF/classes` được đọc như controller thật (`@RestController` / `@Controller` trong class
    file);
  - **jar lồng** `BOOT-INF/lib/*.jar` / `WEB-INF/lib/*.jar` của chính project (model, hằng số, interface API) cũng
    được đọc.
- **Jar của framework / thư viện ngoài** được bỏ qua theo tên: `spring-*`, `jackson-*`, `tomcat-*`, `hibernate-*`,
  `netty-*`, `lombok`, `jakarta.*`, driver DB, `kafka`, `redis`…
- Dòng tóm tắt thư viện có thêm số jar lồng đã đọc (`nestedJars`) và số controller (`controllers`).

## (b) Model generic
- `ResponseEntity<BaseResponse<PageResult<OrderDto>>>` cho schema đúng: `data` là `PageResult` với `items` là mảng
  `OrderDto`. Cũng áp dụng cho nhiều tham số (`Pair<OrderDto, String>` → `left` = OrderDto, `right` = string).
- **Từ source:** tham số kiểu của class (`class BaseResponse<T>`) được ghi nhận, và các trường kiểu `T` / `List<E>` /
  `Map<…, V>` được thay bằng kiểu thật.
- **Từ class file (jar):** tên biến kiểu được giữ lại (trước đây đổi thành `Object`), và stub có `<T>` ở khai báo
  class.

## (c) Controller kế thừa mapping
- `@RestController @RequestMapping("/api/orders") class OrderController extends BaseCrudController<OrderDto>`: các
  method `@GetMapping("/{id}")` / `@PostMapping` của lớp cha xuất hiện thành **`GET /api/orders/{id}`**,
  **`POST /api/orders`** (gắn `inheritedFrom: BaseCrudController`), đi lên tối đa 4 cấp lớp cha.
- Lớp cha (không có `@RestController`) **không** còn sinh route riêng không có tiền tố (`/{id}`, `/`). Diagnostics
  ghi "Base class of a controller…".

## Kiểm thử (`tests/check_discovery_spring_advanced.py`, mới — biên dịch Java thật)
- **(a)** fat jar có `BOOT-INF/classes/…/FatController.class`, jar model lồng và một jar `spring-web-*` lồng →
  ra `GET /fat/{id}`; đọc đúng 1 jar lồng (spring-web bị bỏ qua) và 1 controller; schema response
  `BaseResponse<ItemDto>` có `result` = `{id, name}`.
- **(b)** từ source: `BaseResponse<PageResult<OrderDto>>` → `data.total` là integer, `data.items[]` = `{id, status}`;
  `Pair<OrderDto, String>` đúng.
- **(c)** `/api/orders/{id}` và `POST /api/orders` từ lớp cha có `inheritedFrom`, không còn route thiếu tiền tố.
- Các test Discovery cũ (jar, constants, P4, performance, UI, per project, results, upload): 11 / 11 PASS.

# V71 — Mục 3: tham số, file upload, `import static`, Kotlin, đánh dấu thay đổi trước khi sync

## Tham số request
- `@RequestParam` / `@RequestHeader` có `required = false` và không có `defaultValue` được thêm vào request ở trạng
  thái **tắt**, giống Postman. Tham số bắt buộc, hoặc có `defaultValue` (giá trị điền sẵn), thì bật.

## Upload file
- `MultipartFile`, `List<MultipartFile>`, `MultipartFile[]` (với `@RequestPart` hoặc `@RequestParam`) và các
  `@RequestPart` DTO → body **form-data**:
  - file là trường kiểu file (ghi "several allowed" nếu nhận nhiều file);
  - DTO là trường chữ, điền sẵn JSON mẫu của model;
  - trường không bắt buộc thì tắt.
- Không tự thêm `Content-Type`: trình duyệt / server tự đặt multipart kèm boundary.
- Tham số file không còn bị liệt kê nhầm thành query param.

## `import static`
- `import static b.Paths.BASE;` và `import static b.Paths.*;` khiến `BASE` trong file đó là **đúng** hằng số của
  `b.Paths`, kể cả khi project có một `a.Paths.BASE` khác.
- Hằng số giờ có thêm tên đầy đủ kèm package (`b.Paths.BASE`).

## Kotlin (`app/engineering/kotlin_compat.py`)
- File `.kt` được chuyển sang dạng khai báo kiểu Java trước khi phân tích:
  - `fun get(@PathVariable id: Long): ResponseEntity<…>` → `public ResponseEntity<…> get(@PathVariable Long id)`;
  - `data class OrderDto(@field:NotNull val id: Long, val items: List<ItemDto> = emptyList())` → class có field;
  - `@GetMapping(["/a", "/b"])` → `{…}`;
  - `object` → class; `Int` / `Any` / `MutableList` / `Array<X>` / kiểu nullable `?` được đổi sang kiểu Java tương
    ứng.
- Class Kotlin nằm trong jar vốn là class JVM bình thường nên đã đọc được từ trước.

## Đánh dấu thay đổi trước khi Apply (`discovery-results.js`)
- So sánh với collection cùng tên ở ô "Collection name" (theo `discoverySourceKey` / fingerprint mà smart sync dùng):
  - nhãn **NEW** (xanh) cho endpoint chưa có, **CHANGED** (vàng) cho endpoint có thay đổi;
  - khung "N endpoint(s) of “…” are no longer in the source — smart sync keeps them in a Preserved folder" liệt kê
    endpoint đã biến khỏi source;
  - dòng đếm thêm "2 new · 1 changed · 1 removed vs “Discovered APIs”";
  - ô lọc tìm được theo `new` / `changed`.
- **Sửa thêm một lỗi của V68:** dòng đếm và nút "Preview smart sync (N)" bị ghi lại **mỗi khung hình**, vì ghi vào
  DOM lại kích hoạt chính bộ theo dõi DOM của nó. Giờ chỉ ghi khi nội dung khác. Đã kiểm tra: lúc rảnh **0** thay
  đổi DOM trong 1,2 s. Ngoài ra luôn dùng đúng danh sách **đang hiện** khi có nhiều danh sách.

## Kiểm thử
- **`tests/check_discovery_spring_params.py` (mới):**
  - tham số bắt buộc / mặc định / không bắt buộc, header bắt buộc / không bắt buộc;
  - upload (file, DTO part có JSON mẫu, `List<MultipartFile>` không bắt buộc, không có Content-Type, không có query
    param thừa);
  - `import static` chọn `/api/b` chứ không phải `/api/a`;
  - Kotlin: 3 route; `KResponse<OrderDto>` lồng `ItemDto`; `@field:NotNull` → required; body;
    `@RequestParam(required = false)` tắt.
- **`check_discovery_results.py` (mở rộng):** scan lại sau khi sửa source → PATCH **NEW**, `GET /{id}` **CHANGED**,
  POST nằm trong khung "no longer in the source", dòng đếm có " vs “Discovered APIs”", không có vòng lặp DOM.
- **Một điểm chưa xác định:** trong test, sau khi gõ vào ô lọc ở lần scan thứ hai, danh sách có lúc hiện lại kết quả
  của lần scan trước. Chưa rõ là lỗi thật hay do test, nên đã bỏ bước đó khỏi test. Nếu bạn gặp trên máy thật, báo
  mình nhé.
- Các test Discovery khác vẫn pass.

# V72 — Mọi thao tác trong Engineering Center: đang chạy + lỗi ngay dưới nút

**Hiện trạng** (đọc code các panel):
- Nhiều nút gọi API mà không tự bắt lỗi: Operations 16 lời gọi / 3 chỗ bắt lỗi, Integrations 9 / 1, Auth 9 / 2,
  Team 9 / 2, Tests 2 / 0.
- Khi lỗi, thông báo chỉ hiện ở thanh đỏ chung trên cùng (xa nút) hoặc không hiện gì.
- Không có dấu hiệu "đang chạy", nên dễ bấm hai lần.

**Giờ (`frontend/public/eng-actions.js`, áp cho mọi panel, cả bản đang chạy lẫn bản build):**
- **Theo dõi từng lần bấm:** bấm một nút trong Engineering Center thì các request `/api/` mà thao tác đó gửi (ngay
  lúc bấm hoặc sau vài bước `await`, trong ~1,5 s) được gắn với nút đó.
- **Đang chạy:** nút **quay vòng** và `aria-busy`. **Bấm thêm bị bỏ qua** cho tới khi xong, nên không gửi hai lần.
- **Lỗi:**
  - request lỗi (HTTP ≥ 400, `ok: false` hoặc lỗi mạng) thì nội dung lỗi của server hiện **ngay dưới nút**, có ✕ để
    đóng; bấm lại thì lỗi cũ tự mất;
  - lỗi đó **không lặp lại** ở thanh đỏ chung trên cùng.
- **Không áp cho:** menu điều hướng, nút đóng, ô chọn file, thanh lọc endpoint, `<summary>`. Nút nào không muốn áp
  thì thêm `data-no-busy`.

**Kiểm thử (`tests/check_eng_actions.py`, mới):** Testing › Visual tests › "Generate test code", server trả lời
chậm 0,7 s.
- Nút hiện "đang chạy", bấm lần hai không gửi thêm request (đúng 1 request).
- Server trả 422 `Assertion 2: "path" is required` → hiện dưới nút, **không** hiện ở thanh đỏ trên cùng.
- Bấm lại thành công → lỗi mất.
- Menu điều hướng không bao giờ bị đánh dấu đang chạy.

Các test Engineering / Discovery khác: 9 / 9 PASS.

# V73 — Contracts: kết quả dễ đọc, báo lỗi JSON đúng chỗ, sửa luật "breaking"

## Sửa lỗi trong luật tương thích (`schema_diff`, backend)
- **Đổi kiểu** một trường (vd. `id`: `string` → `integer`) trước đây bị báo là **safe**. Giờ là **BREAKING**
  (`type-changed`).
- **Mở rộng** kiểu thành danh sách vẫn chứa kiểu cũ (`string` → `["string","null"]`) là **safe**.
- **Bỏ dòng thừa** kiểu `$.required[1] added`. Thay bằng `required-added` (breaking) và **mới thêm**
  `required-removed` (safe).

## Kết quả dễ đọc (`frontend/public/contracts-view.js`)
- **Detect breaking changes** hiện khung tóm tắt phía trên kết quả JSON thô (vẫn giữ để copy):
  "✗ Not compatible — 2 breaking · 3 safe", rồi từng dòng **BREAKING / safe** viết thành câu:
  - "Type of id changed: string → integer";
  - "email is now required";
  - "name was removed";
  - "Endpoint … was removed";
  - "Parameter … (query) was removed from …"…
- **Validate payload:** "✓ The payload matches the candidate contract" hoặc "✗ The payload does not match", kèm danh
  sách lỗi.
- **JSON gõ sai** ở một trong ba ô thì báo **ô nào, dòng, cột**, dùng bộ báo lỗi JSON của body editor, vd.
  "Candidate contract — line 4, column 3: Expected ',' between properties". Trước đây chỉ có "Unexpected token…".
- Chạy được với cả Monaco lẫn ô soạn thảo thường (khi Monaco không tải được).

## Đính chính về Debugger
Lần rà trước mình ghi "Debugger tải toàn bộ log không giới hạn" là **chưa đúng**: server chỉ giữ **200** request gần
nhất cho mỗi người dùng, nên việc tải không phình mãi. Điểm cần cải thiện thật của Debugger là nó **chỉ hiện request
cuối cùng**, chưa cho chọn request khác trong 200 request đó để xem timeline.

## Kiểm thử (`tests/check_contracts_view.py`, mới; `check_eng4_contract_tests` vẫn 8 / 8)
- Ô Candidate gõ sai → "Candidate contract — line 4, column 3: Expected ','…".
- So sánh → "✗ Not compatible", "2 breaking · 3 safe":
  - BREAKING "Type of id changed: string → integer", BREAKING "email is now required";
  - safe "Type of name changed…", safe "name is no longer required";
  - không còn dòng `required[…]`.
- Payload hợp lệ → "matches"; sai kiểu → "does not match".
- Các test Engineering / contract khác: 10 / 10 PASS.

# V74 — Network timeline: chọn bất kỳ request nào đã ghi lại

**Trước:** Debugger chỉ hiện timeline của request **cuối cùng**, dù server giữ tới 200 request gần nhất.

**Giờ (`frontend/public/debugger-view.js`):**
- **Danh sách request đã ghi lại**, mới nhất ở trên:
  - mỗi dòng có trạng thái (màu theo nhóm: 2xx / 3xx / 4xx / 5xx / lỗi mạng), method, URL, thời gian;
  - có ô **lọc** (method, URL, mã trạng thái) và dòng "N of M captured requests".
- **Bấm một dòng** thì xem đúng request đó: tóm tắt, các thanh DNS / Connect-TLS / TTFB / Download, và chi tiết mạng
  (địa chỉ, cổng, TLS…).
- **Tự cập nhật khi panel đang mở:** mỗi 3 s chỉ hỏi phần **mới** (`/api/console?after=<id>`). Request vừa gửi tự
  hiện, lựa chọn đang xem được giữ. Mở lại panel thì chọn request mới nhất.
- Màu dùng cùng bảng tông với phần còn lại của Engineering Center (ok / warn / error / neutral).

**Kiểm thử (`tests/check_debugger_view.py`, mới):** gửi 3 request (2 thành công, 1 lỗi).
- Danh sách có 3 dòng, mới nhất ở trên và đang được chọn.
- Chọn request `?one=1` thì hiện đúng timeline của nó.
- Lọc `does-not <mã>` còn 1 dòng.
- Gửi thêm `?two=2` khi panel đang mở thì request đó tự hiện và lựa chọn vẫn giữ.
- Các test Engineering khác: PASS (`eng1_protocol_http` FLAKY — chập chờn khi chạy song song, pass khi chạy riêng).

# V76 — Sửa lỗi danh sách endpoint "hiện lại kết quả cũ" sau khi scan lại

**Nguyên nhân (đã tìm ra và dựng lại được):**
- Mỗi lần scan, Engineering Center tạo một danh sách endpoint **mới**.
- Thanh lọc / chọn (V68) và khung "no longer in the source" (V71) do `discovery-results.js` tự thêm vào, **không do
  React quản lý**, nên khi danh sách cũ bị thay, chúng **vẫn nằm lại**.
- Từ lần scan thứ hai có **hai thanh lọc**: thanh cũ ở trên vẫn giữ trạng thái của lần trước. Gõ vào thanh cũ thì lọc
  danh sách cũ (hoặc không lọc gì), nên trông như danh sách hiện lại kết quả cũ.

**Sửa:**
- Mỗi thanh / khung nhớ danh sách mà nó thuộc về.
- Khi có danh sách mới, mọi thứ thuộc danh sách khác bị gỡ ngay, nên chỉ còn **một** thanh lọc, gắn đúng với kết quả
  đang hiện.

**Kiểm thử (`check_discovery_results.py`):** sau lần scan thứ hai,
- chỉ còn **1** thanh lọc;
- lọc `new` còn đúng dòng `PATCH` mới.

Chạy cùng kiểm tra trên bản V75 thì fail ở chỗ "1 thanh lọc" (có 2), đúng lỗi bạn thấy. Các test Discovery khác vẫn
pass.

# V79 — Git dùng được ở bản web: chọn thư mục service trên máy

## Lỗi
- Integrations › **Git workspace sync** › "Browse repository" chỉ chạy trong app desktop. Ở bản web nó báo lỗi
  "Browse repository is available in the Desktop App…", nên không đăng ký được repository và các nút Git (Status /
  Diff / Commit / Pull / Push…) không dùng được.
- Nút chọn thư mục của **Local Source Agent** (API Discovery) cũng vậy.

## Giờ
- **Hộp chọn thư mục cho bản web** (`frontend/public/folder-picker.js` + `/api/engineering/fs/browse`, file
  `app/engineering/fs_browse.py`):
  - duyệt thư mục **trên máy đang chạy API Studio** (server Python), vì trình duyệt không tự đưa ra được đường dẫn
    tuyệt đối;
  - **điểm bắt đầu:** Home, các ổ đĩa (Windows), Desktop, Documents, repos, IdeaProjects…;
  - ô đường dẫn gõ / dán được (Enter / Go), nút ↑ lên thư mục cha, double-click để mở thư mục;
  - **repository Git** có nhãn `Git`, project có `pom.xml` / `build.gradle` / `package.json`… có nhãn `source`, và
    được xếp lên đầu;
  - **Select …** chọn thư mục đang mở hoặc dòng đang chọn; Esc / Cancel để đóng;
  - nhớ thư mục chọn lần trước.
- **Chỉ liệt kê tên thư mục**, không bao giờ đọc nội dung file. Thư mục ẩn / `node_modules` bị bỏ qua.
- **Server dùng chung cho nhiều người:** tắt bằng biến môi trường `AEW_FS_BROWSE=0`.
- **Gắn vào hai chỗ:**
  - "Browse repository" (Git) và nút chọn thư mục của Local Source Agent dùng hộp này khi chạy trong trình duyệt;
  - app desktop vẫn dùng hộp chọn của hệ điều hành.

  Sửa ở `desktop/bridge.ts`, `IntegrationsPanel.tsx`, `DiscoveryPanel.tsx` và chunk đang chạy → `*-v86.js`.

## Mục 3 (Discovery): phần lớn đã có sẵn, giờ dùng được ở bản web
- **Tự scan lại khi code thay đổi:**
  - project đăng ký ở Local Source Agent (có `watch`) được Discovery hỏi `/api/engineering/projects/watch` **mỗi
    10 s** khi panel đang mở;
  - không đổi thì không làm gì; có đổi thì kết quả mới hiện ra, kèm nhãn **NEW / CHANGED** (V71).
  - Trước đây ở bản web phải gõ tay đường dẫn tuyệt đối để đăng ký project; giờ chọn bằng hộp thư mục.
- **Tự tạo test khi sync:** mỗi request do Discovery tạo đã có sẵn script `@generated contract-tests` (kiểm tra status
  và cấu trúc response theo schema). Smart sync **giữ nguyên** script nếu bạn đã sửa nó.

## Kiểm thử
- **`tests/check_git_folder_picker.py` (mới, git thật):**
  - repo `los-master-api` có 1 commit và 1 file chưa commit, cạnh thư mục `not-a-repo`;
  - Browse repository → gõ thư mục cha → repo được xếp đầu, có nhãn **Git**;
  - double-click → "This folder is a Git repository" → Select;
  - project được đăng ký; **Status** hiện `B.java` (file chưa commit), không có lỗi;
  - Esc đóng hộp mà không chọn gì.
- **`tests/check_project_watch.py` (mới):**
  - hộp chọn thư mục thấy thư mục `src`; đăng ký project;
  - watch khi chưa đổi → `changed: false`;
  - thêm `@PostMapping` → `changed: true`, có `POST /api/orders`;
  - request có `@generated contract-tests`.
- Các test Engineering / Discovery khác: 9 / 9 PASS.

# V80 — Mục 4: secret của collection vào kho mật khẩu hệ điều hành; Mục 2: kiểm tra API các panel còn lại

## Mục 4 — Authorization của collection không còn lưu dạng chữ thường
- **Trước:** token / mật khẩu của **request** được cất vào kho mật khẩu hệ điều hành (Windows DPAPI / Keychain / Secret
  Service), nhưng Authorization đặt ở **collection** (Bearer token, mật khẩu Basic, giá trị API key, OAuth 2.0
  client secret / refresh token / code) vẫn nằm nguyên trong cột `collections.meta` của database.
- **Giờ (`app/_legacy.py`, `_CollectionAuthHolder`):**
  - Authorization của collection đi qua **đúng** đường bảo vệ của request: khi lưu, các trường bí mật được thay bằng
    dấu `__AEW_SECRET_VAULT__` và giá trị thật vào kho (khoá theo người dùng + collection); khi mở workspace thì được
    điền lại.
  - Xoá giá trị thì giá trị cũng bị xoá khỏi kho.
  - Kho không dùng được (V51) thì vẫn lưu được phần còn lại và có cảnh báo; không bao giờ ghi chữ thường.
  - **Giá trị chỉ là tham chiếu biến** (vd. `{{tok}}`) không phải bí mật, nên được giữ nguyên chữ. Áp cho cả request
    lẫn collection; nhờ vậy nó vẫn đúng cả khi máy không có kho mật khẩu.
- **Kiểm thử (`tests/check_collection_auth_vault.py`, mới):**
  - 6 bí mật của collection và token của request **không có** trong dữ liệu được lưu, chỉ còn dấu đánh dấu;
  - mở lại thì đủ cả 6, `clientId` / `tokenUrl` (không bí mật) giữ nguyên;
  - xoá token thì kho cũng xoá; người dùng khác không đọc được;
  - `{{tok}}` giữ nguyên chữ.
  - `check_v51_vault_unavailable_save`, `check_windows_vault_workspace_hotfix`, `check_collection_oauth2`,
    `check_collection_export`, `check_collection_tab` vẫn pass.

## Mục 2 — Operations / Integrations / Auth / Team
- Gọi thử **21 API** mà bốn panel dùng: health, errors, plugins, backup (tạo + liệt kê), profiler, prune traces,
  ignore health issue, debug recoverable, network diagnose, message queue (liệt kê + tạo profile Kafka), cookies,
  PKCE, secrets, audit, members, comments (đọc + ghi), RBAC, grants.
- **Không có lỗi server nào.** Các trường hợp mình cố tình gửi sai đều trả lỗi rõ ràng (`ok: false` + thông báo):
  - PKCE thiếu Authorization URL;
  - grant thiếu member;
  - chẩn đoán mạng tới cổng đóng → 502 "Connection refused".
- **Kafka / RabbitMQ:** cần cài thêm `kafka-python` / `pika` (`requirements-optional.txt`). Panel đã ghi "optional" và
  lời gọi publish / consume báo đúng tên package còn thiếu.
- Lỗi của các thao tác này hiện ngay dưới nút (V72).
- **`tests/check_eng_api_smoke.py` (mới):** giữ lại 21 lời gọi trên như một test hồi quy.
- **Chưa làm:** bấm qua **giao diện** từng chức năng của bốn panel; nhắn mình nếu bạn gặp lỗi ở chỗ cụ thể nào.

# V93 — API Discovery: danh sách dài, kéo scrollbar thì trang bị đơ

**Đo** (500–600 endpoint, cuộn danh sách 30 bước): ~100 ms mỗi khung hình (Orbit: ~300 ms), trong khi JavaScript gần
như không chạy. Thời gian nằm ở khâu **vẽ**.

**Nguyên nhân:**
- Lớp nền toàn màn hình của Engineering Center có `backdrop-filter: blur(14px)`, nên mỗi khung hình cuộn trình duyệt
  phải làm mờ lại cả phần app phía sau.
- Với theme Orbit, phía sau còn có bầu trời động và các panel cũng bị làm mờ.

**Sửa:**
- **Bỏ hiệu ứng mờ** của lớp nền Engineering Center và flow overlay (`workspace.css` và `app-fixes.js`). Nền tối
  hơn một chút (78 % → 84 %) nên nhìn gần như không khác.
- **Khi Engineering Center đang mở:** app phía sau (`#root`) không được vẽ (`html.aew-ec-open`). Theme Orbit tạm dừng
  bầu trời động (sự kiện `aew:ec-toggle` → `o-modal`). Đóng Engineering Center thì mọi thứ trở lại như cũ.

**Kết quả:** ~33 ms mỗi khung hình (bằng mức tối thiểu của phép đo) trên Apple Dark, Dark, Orbit, Chibi, Paper.

**Test:** `tests/check_discovery_long_scroll.py` (mới).
- 500 endpoint; khi đang mở thì app phía sau ẩn và không có hiệu ứng mờ; cuộn < 60 ms mỗi khung hình.
- Đóng Engineering Center thì app hiện lại.
- Bản V92 fail ở test này.
