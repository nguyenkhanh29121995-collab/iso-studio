# V36 — API Discovery đọc thư viện model (.jar); Engineering Center resize như textarea; progress có màu

## 1. Scan project dùng thư viện model build từ service khác
**Vì sao trước đây không ra endpoint nào:**
- Discovery chỉ đọc source code. DTO, enum, hằng số đường dẫn (`ApiPaths.BASE`…) và có khi cả interface API
  (`@RequestMapping` trên interface mà controller `implements`) nằm trong file .jar, nên không đọc được.
- Mapping dùng hằng số không resolve được (`@RequestMapping(ApiPaths.BASE)`) thì route **bị bỏ qua hoàn
  toàn**, dẫn tới 0 endpoint.
- Request/response body không có schema vì không thấy DTO.

**Sửa:**
- **`app/engineering/jar_index.py` (mới):** bộ đọc class file Java viết thuần Python, không cần JDK. Đọc constant
  pool, field, method, chữ ký generic, annotation RUNTIME (Spring mapping, `@PathVariable`/`@RequestBody`/
  `@RequestParam`, Jackson `@JsonProperty`, `@NotNull`/`@Size`…), record, enum, `MethodParameters`.
- **Mỗi class trong jar được chuyển thành một "source stub" tương đương** rồi đưa vào chính các bộ phân tích
  source hiện có (hằng số, model, route Spring). Thư viện vì vậy được xử lý y như khi có source. Nếu jar có kèm
  `.java` (sources jar) thì dùng source thật thay cho stub.
- **Route trong thư viện chỉ được tính khi service có `@RestController` `implements` interface đó.** Feign
  client (`@FeignClient`) và các interface không được implement đều bị bỏ qua, vì đó là lời gọi ra ngoài chứ
  không phải endpoint của service.
- **Hằng số không tìm thấy ở đâu cả:** route vẫn được giữ, với placeholder `{ApiPaths.AUDIT}` và đánh dấu
  `inferred`, thay vì biến mất. Kèm cảnh báo: "N route(s) use path constants that were not found — add the
  library jar…".
- **Kết quả scan có thêm `libraries`** và dòng tóm tắt, ví dụ: "Library acme-common-model-1.4.jar: 9 classes
  indexed (6 models, 1 constant holders, 1 API interfaces, 1 Feign clients ignored)".
- **Giao diện:**
  - Nút mới **Add library (.jar)** thêm jar vào phần đã chọn (chọn từ `libs/` hoặc `~/.m2/repository/...`).
  - "Choose project folder" cũng nhận các .jar nằm trong project (vd. `libs/`).
  - File jar được gửi lên dạng base64.
- **Project đăng ký (Local Source Agent / Watch):** các file .jar trong thư mục cũng được đọc. Jar không tính vào
  giới hạn dung lượng source.

## 2. Bỏ nút "Resize" (`engineering-resizer`)
- Đã xoá nút (source TSX và bản dist). Panel Engineering Center giờ có `resize: both`, tức góc kéo mặc định ở góc
  dưới phải giống một textarea, với kích thước tối thiểu 680×480 và tối đa là màn hình.
- Panel vốn được căn giữa. Khi bắt đầu kéo góc, panel được ghim tại vị trí trên-trái hiện tại, nên chỉ mép
  dưới-phải di chuyển, đúng như textarea.

## 3. Progress bar khi scan không có màu
- Thanh chạy dùng `linear-gradient(var(--accent), var(--accent2))`; theme nào không định nghĩa `--accent2` thì cả
  gradient không hợp lệ và thanh không có màu.
- **Sửa:**
  - luôn có màu nền `--accent`;
  - gradient chuyển dần từ màu accent sang xanh lá theo % (biến `--p` gắn trên thanh);
  - có sọc chuyển động trong lúc chạy; chuyển màu đỏ khi lỗi; thanh dày 8px.
  - Tôn trọng tuỳ chọn `prefers-reduced-motion`.

## Bundle
Chunk Engineering Center thay đổi nên bundle core và các chunk được đổi tên từ `*-v72.js` sang `*-v73.js`
(`/assets/` được cache immutable), và vẫn tải bằng đúng một URL.

## Kiểm thử
- **`tests/check_discovery_jar.py` (mới):** biên dịch thật một thư viện model (bằng `javax.tools` của JDK) gồm
  ApiPaths, ProductDto (`@JsonProperty`, `@NotNull`, `@Size`, List/Map/enum/inner class), BaseDto/ItemDto (kế
  thừa), record PriceView, interface ProductApi (`@RequestMapping(ApiPaths.PRODUCTS)`) và một Feign client; đóng
  thành jar rồi scan một service dùng nó.
  - **Có jar:** đủ 5 route (gồm 3 route từ interface, gắn cho ProductController), schema đúng (`sku` bắt buộc,
    `maxLength` 20, enum, list và map lồng nhau, record), Feign bị bỏ qua.
  - **Không có jar:** vẫn ra route kèm placeholder và cảnh báo.
- **`tests/check_discovery_ui.py` (mới):**
  - không còn nút Resize, `resize: both`; kéo góc thì góc trên-trái đứng yên;
  - chọn source + Add library rồi Scan: thanh tiến trình có nền màu, gradient và hiệu ứng sọc;
  - hiện dòng tóm tắt thư viện và 6 endpoint.
- Các test Discovery / Engineering hiện có cùng các test chung đều pass.

**Ghi chú:**
- Thông báo "[object Event]" thấy trong ảnh chụp test là do môi trường test không có internet nên Monaco không tải
  được từ CDN; không liên quan bản sửa này.
- Annotation chỉ có ở mức SOURCE / CLASS (vd. Lombok) không tồn tại trong class file. Các annotation cần thiết
  (Spring, Jackson, Bean Validation) đều là RUNTIME.

# V37 — Kéo góc resize Engineering Center làm nội dung tự cuộn xuống

**Nguyên nhân:** vùng nội dung (`main`) và menu (`nav`) kéo dài tới tận mép dưới của panel, nên góc kéo resize
(góc dưới-phải) nằm **đè lên đầu dưới thanh cuộn** của vùng nội dung. Trên Windows, chỗ đó là nút ▼ của
scrollbar: bấm giữ để kéo thực ra là bấm nút ▼, và nội dung cứ thế cuộn xuống. Đo trên bản v36: thanh cuộn của
`main` kết thúc cách góc panel 1px.

**Sửa:**
- Panel có một dải 16px ở dưới cùng (`padding-bottom: 16px`) dành riêng cho góc kéo. Các vùng cuộn giờ kết thúc
  cách mép dưới 17px, không còn chạm góc kéo.
- Góc dưới-phải bo nhỏ lại (10px) để góc kéo không bị cắt mất.
- Có thêm ký hiệu 3 vạch chéo mờ ở góc (giống textarea), rõ hơn khi rê chuột vào panel.

**Kiểm thử (`check_discovery_ui.py`):**
- không vùng cuộn nào chạm vào ô 14×14px ở góc dưới-phải;
- cuộn `main` và `nav` tới giữa rồi kéo góc resize thì `scrollTop` không đổi;
- góc trên-trái vẫn đứng yên khi kéo.

# V38 — Route `/{Constants.PATH.FAS_API_…}`: không lấy được giá trị hằng số

Discovery tìm ra route nhưng path vẫn là `{Constants.PATH.X}`, tức không tìm thấy giá trị của hằng số. Có hai
nguyên nhân.

**1. Bộ đọc hằng số bỏ sót cách khai báo phổ biến (đã sửa):**
- Chỉ nhận đúng thứ tự `public static final String`. Thứ tự **`public final static String`**, `final public
  static` và `java.lang.String` đều bị bỏ qua, nên hằng số "không tồn tại".
- Giá trị viết trên nhiều dòng (`FAS_API_V1\n    + "/app-fields";`) chỉ đọc được dòng đầu, cho path sai
  (`/fas/api/v1` thay vì `/fas/api/v1/app-fields`).

Giờ modifier theo thứ tự nào cũng nhận, giá trị được đọc tới dấu `;` (bỏ qua `;` nằm trong chuỗi), và Kotlin
`const val X: String = …` cũng đọc được. Class lồng (`Constants.PATH.X`) đọc được từ cả source lẫn jar.

**2. Class `Constants` không nằm trong phần đã chọn** (module khác, hoặc jar chưa được thêm). Giờ:
- Kết quả có danh sách **`unresolvedConstants`**, kèm cảnh báo rõ ràng, vd. "Path constants not found in the
  selection: Constants.PATH (24 routes). Select the module/folder that declares Constants, add the library jar…".
- Có ô **"Unresolved path constants"**: mỗi hằng số một ô nhập giá trị, rồi bấm **Rescan with these values**.
  - Giá trị được gửi kèm lần scan (`constants`) và ghi đè theo cả tên đầy đủ lẫn tên lá.
  - Giá trị được lưu (`localStorage aew.discovery.constants`) để các lần scan sau tự dùng.

**Kiểm thử:**
- **`check_discovery_jar.py`:**
  - nested `Constants.PATH` khai báo bằng `public final static`, `final public static java.lang.String`, giá trị
    nhiều dòng, và tham chiếu `Constants.PATH.FAS_API_V1` → đúng `/fas/api/v1/app-fields` và
    `/fas/api/v1/upload`;
  - `unresolvedConstants` = `['ApiPaths.AUDIT']`; truyền giá trị cho nó thì route resolve.
- **`check_discovery_ui.py`:** ô nhập hiện cho `ApiPaths.AUDIT`; nhập `/api/v1/audit` rồi Rescan thì ô nhập biến
  mất và giá trị được lưu.

# V39 — Thêm file .jar sau khi đã scan làm mất kết quả API Discovery

**Nguyên nhân:** nút *Add library (.jar)* (thêm ở V36) xoá kết quả scan hiện tại (`setResult(null)`) mỗi khi thêm
jar. Scan xong rồi thêm jar thì toàn bộ endpoint, cảnh báo và tóm tắt biến mất.

**Sửa:**
- **Thêm jar không xoá kết quả nữa.** Phía trên kết quả hiện thông báo: "Library **x.jar** added after this scan
  — the results below do not include it yet", kèm nút **Rescan with library**. Rescan xong thì thông báo tự mất.
- **Danh sách thư viện đã chọn** hiện dạng chip (`JAR acme-common-model-1.4.jar ×`) ngay dưới các nút chọn
  source; bấm × để bỏ.
- **Chọn lại project folder hoặc source files thì vẫn giữ các jar đã thêm tay**, không phải thêm lại.

**Kiểm thử (`check_discovery_ui.py`):**
- scan service khi chưa có jar → 3 endpoint;
- thêm jar → kết quả vẫn còn đúng 3 endpoint, có chip và thông báo;
- bấm Rescan with library → có dòng tóm tắt thư viện, thông báo mất;
- chọn lại source thì chip vẫn còn; bấm × thì chip biến mất và số file giảm.

# V40 — Màu cho method trong danh sách API Discovery

Nhãn method trong danh sách endpoint đã có sẵn class `method get` / `method post` / …, nhưng Engineering Center không
có CSS cho các class đó, nên mọi method cùng một màu chữ.

**Sửa:**
- Nhãn method dùng đúng biến màu method của theme đang dùng (`--get`, `--post`, `--put`, `--patch`, `--delete`,
  `--head`, `--options`), giống các nơi khác trong app.
- Nhãn có nền nhạt, viền cùng màu, font mono, độ rộng cố định.
- Mỗi dòng endpoint có vạch màu bên trái theo method.

Áp dụng cho mọi nhãn `.method` trong Engineering Center.

**Kiểm thử (`check_discovery_ui.py`):** GET và POST khác màu, mỗi method một màu riêng. Các test màu, độ tương
phản theme và giao diện Engineering vẫn pass.

# V41 — Chọn biến base URL và environment cho các request được discover

Khi đã chọn project folder, source files hoặc jar, dưới khung "Choose source code to scan" xuất hiện khối
**API base URL**:

| Ô | Ý nghĩa |
|---|---|
| **Variable name** | Tên biến trong URL. Mặc định `baseUrl`; ví dụ đặt `losMaster` thì mọi request được tạo là `{{losMaster}}/api/...` |
| **Environment** | Danh sách environment hiện có trong workspace, và **+ New environment…** (hiện thêm ô tên environment mới) |
| **Base URL** | Giá trị của biến. Chọn environment / biến nào thì tự điền giá trị environment đó đang có. URL bạn tự gõ sẽ được giữ, không bị ghi đè khi đổi environment |
| **Make it the active environment after the sync** | Chuyển sang environment đó sau khi apply |

Dòng xem trước: `{{losMaster}}/… → https://uat-los.example.com/…`. Các lựa chọn được nhớ cho lần sau
(`localStorage aew.discovery.baseUrl`).

**Cách hoạt động:**
- **Khi scan:** `/api/engineering/discovery/scan/start` nhận thêm `baseUrl: {variable, value, environment}`.
  Backend tạo URL request dạng `{{variable}}/path`, và environment trả về mang đúng tên và giá trị đó.
- **Khi Apply sync:** biến được ghi vào environment đã chọn.
  - Nếu biến đã có thì cập nhật giá trị (không tạo dòng trùng), chưa có thì thêm.
  - Environment mới thì được tạo; có tick thì đặt làm environment đang dùng.
  - Workspace được lưu ngay.

Phần xử lý nằm ở `AEWDiscoveryBase` (`frontend/public/app-fixes.js`); khối giao diện có trong cả source TSX
(`DiscoveryBaseUrl`) và bản dist. Bundle được cache-bust sang `*-v76.js`.

**Kiểm thử (`tests/check_discovery_baseurl.py`, mới):**
- Khối chỉ hiện sau khi đã chọn file. Danh sách environment có UAT, DEV và "+ New…".
- **Environment có sẵn:** biến `losMaster` + UAT tự điền `https://uat-old…`; gõ `https://uat-los…`, scan, Preview
  smart sync, Apply sync.
  - Mọi request là `{{losMaster}}/api/v1/orders…`.
  - UAT có đúng một dòng `losMaster = https://uat-los…`.
  - Environment đang dùng là UAT.
- **Environment mới:** STAGING, bỏ tick active → STAGING được tạo với biến; environment đang dùng vẫn là UAT.

# V42 — Dropdown Environment trong khối API base URL không hiện gì khi bấm

**Nguyên nhân:**
- Dropdown của app (`cselect`) đưa danh sách lựa chọn ra `<body>` với `z-index: 1000`.
- Engineering Center là lớp phủ `z-index: 1600`, nên danh sách mở ra nhưng **nằm dưới** Engineering Center. Bấm
  vào thì không thấy gì.

Mọi dropdown kiểu này đặt trong Engineering Center đều bị.

**Sửa:**
- Danh sách đang mở (`.cselect-menu.open`) có `z-index: 10050`, nằm trên Engineering Center nhưng dưới hộp
  thoại / bảng phím tắt.
- Bỏ mục **"No environment"** khỏi danh sách: đó là lựa chọn "không chọn environment" của workspace, không phải
  nơi lưu biến.

**Kiểm thử (`check_discovery_baseurl.py`):**
- chọn environment bằng chính dropdown;
- tại tâm mục "UAT", phần tử trên cùng đúng là mục đó (không bị che);
- chọn xong thì nhãn hiện "UAT" và ô Base URL tự điền;
- "+ New environment…" cũng chọn qua dropdown;
- danh sách không có "No environment".

# V67 — Giá trị đã nhập trong API Discovery được nhớ RIÊNG từng project

**Lỗi (từ V38 / V41):**
- Giá trị nhập cho hằng số không tìm thấy (vd. `Constants.PATH.X`) và khối API base URL được lưu **chung một chỗ**
  (`localStorage aew.discovery.constants` / `aew.discovery.baseUrl`).
- Scan project B **tự dùng giá trị của project A**, nên đường dẫn và biến base URL có thể sai mà không hề báo.

**Giờ (`frontend/public/discovery-project.js`, `AEWDiscoveryProject`):**
- **Mỗi project một chỗ lưu:** `aew.discovery.constants@<project>`, `aew.discovery.baseUrl@<project>`.
- **Project được xác định là:**
  - thư mục chọn bằng "Choose project folder" (phần đầu đường dẫn tương đối của file, vd. `los-master-api`), file jar
    không tính;
  - nếu chỉ chọn file lẻ thì theo **tên collection**.
- **Hiện rõ chỗ lưu:** khối API base URL và khung "Unresolved path constants" ghi **"Saved for project: …"**.
- **Đổi project:** khối base URL được tạo lại với giá trị của đúng project đó. Quay lại project cũ thì giá trị của nó
  tự trở lại.
- **Giá trị lưu từ trước V67** (chung cho mọi project) **không bao giờ được áp tự động**, mà chỉ được đề xuất:
  - base URL: dòng "A setting saved before settings were per project: … · Use previous setting · Discard";
  - hằng số: nút **"Use previous: /…"** cạnh ô trống;
  - dùng hoặc bỏ thì giá trị cũ được xoá khỏi chỗ lưu chung.

**Thay đổi trong lõi** (`EngineeringCenter.tsx` + chunk đang chạy → `*-v82.js`):
- khi scan, đặt project trước khi đọc giá trị;
- khung hằng số đọc / ghi qua `AEWDiscoveryProject`;
- khối base URL có `key` theo project nên được tạo lại khi đổi project.

`discovery-base-url.js` đọc / ghi qua `AEWDiscoveryProject`.

**Kiểm thử (`tests/check_discovery_per_project.py`, mới):** có sẵn giá trị kiểu cũ (`/legacy`, `oldVar`).
- **Project A:**
  - biến không bị điền `oldVar`, có dòng đề xuất; bấm "Use previous setting" thì giá trị thành của A;
  - scan ra `/{Constants.PATH.X}` (không áp `/legacy`), có nút "Use previous: /legacy";
  - nhập `/a-path` → `/a-path`; đặt biến `aUrl`.
- **Project B:** ô trống, biến `baseUrl`; nhập `/b-path` → `/b-path`.
- **Quay lại A:** biến `aUrl` và đường dẫn `/a-path` tự trở lại.
- Mỗi project có chỗ lưu riêng đúng giá trị.

`check_discovery_ui` cập nhật theo chỗ lưu mới. Các test Discovery / Engineering khác và test chung vẫn pass.

# V68 — Thanh lỗi của Engineering Center, và lọc / nhóm / chọn endpoint để sync

## 1. "[object Event]"
**Nguyên nhân:**
- Engineering Center bắt **mọi** promise bị reject không được xử lý của **toàn app**, rồi in thẳng `String(reason)`.
- Một script không tải được (vd. Monaco từ CDN khi không có mạng) reject bằng chính `Event` lỗi, nên in ra thành
  "[object Event]".

**Giờ (`rejectionMessage` trong `EngineeringCenter.tsx` và chunk đang chạy):**
- **Script không tải được:**
  - Monaco → "The code editor could not be loaded (no internet?) — code fields use plain text until it can.";
  - file khác → "A component could not be loaded (assets/…js)".
- **Lỗi có stack trace thuộc phần khác của app** (không phải EngineeringCenter / engineering / studio) → **không
  hiện** trên thanh lỗi của Engineering Center.
- **Lỗi của chính Engineering Center** → hiện nội dung lỗi như trước.

## 4. Danh sách endpoint (`frontend/public/discovery-results.js`)
**Thanh công cụ mới phía trên danh sách endpoint:**
- ô chọn **All** (chọn / bỏ chọn tất cả endpoint đang hiện);
- ô **lọc** (đường dẫn, method, controller, framework; phải khớp mọi từ);
- **Group by controller**;
- dòng đếm, vd. "12 of 57 selected · 3 shown".

**Trên từng endpoint và nhóm:**
- **Ô chọn ở mỗi endpoint.** Bấm vào ô không mở / đóng dòng.
- **Nhóm theo controller** (theo file khai báo, kể cả `implementedBy` khi route lấy từ thư viện):
  - mỗi nhóm có ô chọn cả nhóm (có trạng thái chọn một phần), nút ▾ / ▸ để thu gọn, và "3 / 3 selected";
  - nhóm được làm bằng `order` của CSS. Các dòng do React quản lý **không bị di chuyển** khỏi chỗ của chúng, nên không
    ảnh hưởng React khi vẽ lại.

**Khi sync:**
- **Preview smart sync (N)** chỉ đưa các endpoint **đang chọn** vào bản xem trước / Apply. Collection gửi đi chỉ giữ
  các request đó; folder trống bị bỏ.
- Không chọn gì thì nút bị tắt.
- Scan mới thì chọn lại tất cả.

**Thay đổi trong lõi:**
- danh sách đưa `window.__aewDiscoveryEndpoints` ra ngoài;
- mỗi dòng có `data-ep`;
- chunk → `*-v83.js`.

## Kiểm thử (`tests/check_discovery_results.py`, mới)
- **(1)** Monaco bị chặn mạng: không còn "[object Event]". Lỗi của phần khác app không hiện. Script Monaco / chunk
  không tải được thì hiện câu dễ hiểu.
- **(4)** Hai controller, 5 endpoint:
  - "5 of 5 selected"; lọc `orders delete` → 1 dòng;
  - nhóm → `CustomerController`, `OrderController`, các dòng vẫn ở chỗ cũ;
  - bỏ chọn cả nhóm Customer và endpoint DELETE → "2 of 5 selected", nút "Preview smart sync (2)";
  - Apply → collection chỉ có `GET /api/v1/orders/{id}` và `POST /api/v1/orders`.
- Các test Discovery / Engineering khác và test chung: 15 / 15 PASS.
