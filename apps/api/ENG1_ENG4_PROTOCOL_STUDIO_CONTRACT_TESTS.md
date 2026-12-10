# Engineering Center — bước 1 (Protocol Studio) và bước 4 (Discovery → contract tests)

Cần `cd frontend && npm run build` như V95 (có file TSX mới).

## 1. Protocol Studio — WebSocket / SSE qua server, GraphQL có schema explorer
**Vấn đề cũ:** panel Protocol mở `new WebSocket()` / `new EventSource()` ngay trong trình duyệt → không gửi được
`Authorization`, `X-API-KEY`, `Cookie`; không dùng `{{biến}}`; không lưu; log chỉ là một chuỗi text.

**Backend** `app/engineering/protocols.py` (stdlib, không thêm thư viện):
- WebSocket client RFC 6455: header tuỳ ý, subprotocol, frame có mask, ghép frame phân mảnh, tự trả `pong`,
  text + binary, báo mã/lý do đóng, báo handshake bị từ chối kèm HTTP status + body.
- SSE client: header tuỳ ý, GET/POST, event có tên + id + data nhiều dòng, `retry:`, **tự kết nối lại với
  `Last-Event-ID`** (tối đa 20 lần).
- Mỗi kết nối là một session theo user (user khác không đọc được), log 2000 sự kiện, message > 256 KB bị cắt
  trong log, tự đóng sau 15 phút không ai xem, tối đa 20 kết nối/user. Tôn trọng `--insecure`.
- Route: `POST /api/proto/connect|send|close`, `GET /api/proto/events` (long-poll ≤ 25 s),
  `GET /api/proto/sessions`, `POST /api/graphql/introspect`. Có ghi audit log.

**Frontend** `frontend/src/studio/engineering/ProtocolStudio.tsx` (module đầu tiên tách khỏi EngineeringCenter.tsx):
- URL + bảng header (bật/tắt từng dòng) + `{{biến}}` resolve theo environment đang chọn; cảnh báo biến chưa định nghĩa.
- Log dạng danh sách: chiều ↓/↑, giờ tới ms, kích thước, tên event/id; lọc theo chữ và chiều; bấm để mở,
  JSON tự format; Copy; Follow; Clear. Trạng thái + đếm message/bytes.
- Composer WebSocket: Ctrl+Enter gửi, Format JSON.
- GraphQL: query + variables, Execute (Ctrl+Enter) qua `/api/send`, **Load schema** (introspection qua server
  với header của bạn) → danh sách query/mutation/subscription có tìm kiếm; bấm field để chèn khung query kèm biến.
- "Saved connections": lưu URL, header, subprotocol, query… (localStorage).
- gRPC: vẫn chỉ kiểm tra runtime (cần `grpcio` + `.proto`/reflection) — chưa làm.

## 4. Source discovery → collection → contract tests
- Request sinh từ quét source trước đây có Post-response **rỗng** dù discovery đã biết schema response.
  Giờ mỗi endpoint có script `// @generated contract-tests` (`app/engineering/contract_tests.py`):
  "Status is 2xx" + "Body matches the <DTO> contract" — kiểm tra field bắt buộc (`@NotNull/@NotBlank/@NotEmpty`),
  kiểu, enum, object lồng, phần tử list, báo lỗi theo đường dẫn (`$.plans[0].planCode: required field is missing`).
  Void/Object/Map không có contract body. Validator là JS thuần, chạy trong worker sandbox.
- Test được thêm **sau** khi tính fingerprint → Smart Sync không báo mọi endpoint là "đã đổi".
- **Sửa bug discovery có sẵn:** annotation cùng dòng (`@NotNull private String code;`) bị gắn nhầm sang field kế
  tiếp → field bị mất hoặc bị đánh dấu bắt buộc sai. Regex giờ đọc từng annotation (hỗ trợ tham số nhiều dòng).
  Các check discovery cũ vẫn qua.

## Test
- `tests/check_eng1_protocol_proxy.py` — 17 check với server WS/SSE thật chạy local.
- `tests/check_eng1_protocol_http.py` — 7 check qua app server thật (đăng nhập, long-poll, phân quyền).
- `tests/check_eng4_contract_tests.py` — 8 check, chạy script sinh ra trong worker sandbox thật.

## Còn lại theo thứ tự đề xuất
4b. Source watch báo endpoint đổi so với collection đã lưu · 2. Workflow debugger (breakpoint, từng bước) ·
3. Contract drift tự động mỗi lần Send (metadata `discoveryResponseSchema` đã có sẵn trên item) ·
5. Visual tests / Data runner nối vào Runner + JUnit · 6. Tách tiếp các panel còn lại.
Protocol: WebSocket/SSE thành loại tab lưu trong collection (hiện là Saved connections).

---

# Engineering Center — bước 2, 3, 5 (và phần tiếp của 4, 6)

## 2. Flow debugger (làm lại, chạy thật)
Bản cũ ghi snapshot qua backend, nhưng flow chạy **trong trình duyệt**, nên breakpoint không bao giờ dừng được.
Debugger giờ nằm ngay trong bộ chạy flow (`workspaceRuntime.js`, khối "Engineering 2: Flow debugger"):
- Breakpoint: **F9** trên node đang chọn, hoặc menu ⋮ → "Add breakpoint". Chấm đỏ trên node; nút **Debug**
  trên toolbar hiện số breakpoint. Breakpoint là trạng thái debug cá nhân, lưu trong trình duyệt (localStorage).
- **Debug** = chạy như Run nhưng dừng trước mọi request.
- Khi dừng: bảng nổi trên canvas với Variables (**sửa được**, áp dụng cho bước đang chờ và các bước sau),
  Request (đã resolve `{{biến}}`), Previous response.
- Continue (F8) · Step (F10) · Skip (bỏ qua bước này) · Stop (Shift+F5, huỷ cả các nhánh song song).
- Nhánh song song: chỉ dừng một chỗ tại một thời điểm, các nhánh khác xếp hàng.
- Engineering Center → Workflow debugger: bảng theo dõi và điều khiển tương ứng (`engineering/FlowDebugger.tsx`),
  danh sách breakpoint theo flow. Phần "Server runs · time-travel snapshots" cũ vẫn giữ bên dưới.

## 3. Contract drift ngay khi Send
Request sinh từ Source discovery mang schema response của DTO (`metadata.discoveryResponseSchema`). Mỗi response
2xx được kiểm tra và hiện nhãn **Contract ✓** / **Contract · N issues** cạnh status (rê chuột để xem đường dẫn lỗi).
Field có trong response mà DTO chưa khai báo → "+N new" (thông tin, không tính là lỗi). Kết quả cache theo response.
Logic: `frontend/src/runtime/lib/contract.js` (cùng quy tắc với test sinh ra ở bước 4).

## 4 (tiếp). Smart Sync với test sinh ra
`generatedSpec` (gốc so sánh three-way merge) giờ **có** test sinh ra, còn fingerprint thì không. Nhờ vậy:
test bạn sửa tay được giữ; test chưa sửa được cập nhật khi DTO đổi; không có cảnh báo "manual field" giả.
Collection quét trước bản này chưa có test cho tới khi source thay đổi hoặc quét lại.

## 5. Export báo cáo Runner kèm từng pm.test
Run Results → **Export results** ▾: **JUnit XML** (mỗi `pm.test` là một testcase, mỗi iteration một testsuite,
lỗi mạng là `<error>`, test fail là `<failure>`), **HTML report** tự chứa, **JSON** (bản ghi đầy đủ như cũ).
Trước đây chỉ có JSON; JUnit của CLI chỉ có HTTP status vì test script chạy trong trình duyệt.
Logic: `frontend/src/runtime/lib/reports.js`.

## 6. Tách module
Đã tách `engineering/ProtocolStudio.tsx`, `engineering/FlowDebugger.tsx` và các module thuần
`lib/contract.js`, `lib/reports.js`. Các panel lớn còn lại (Operations, Integrations, Discovery, Auth) nên tách
khi có `tsc` thật chạy trong CI.

## Test
- `tests/js/contract.test.mjs` (3), `tests/js/flowDebugger.test.mjs` (5), `tests/js/reports.test.mjs` (3);
  tổng unit test 22/22.
- Check trình duyệt/backend: tương phản theme 0 lỗi, sandbox 6/6, protocol HTTP 7/7, contract tests 8/8.
- 3 check chỉ fail vì `frontend-dist` cũ: `check_server`, `check_v37_build_integrity`, `check_v95_build_pipeline`
  → `cd frontend && npm ci && npm run build`.

## Chưa làm
- gRPC gọi thật (cần `grpcio` + `.proto`/reflection).
- WebSocket/SSE thành loại tab lưu trong collection (hiện là Saved connections).
- Giao diện mới mới được typecheck với type giả lập; cần `npm run build` + mở thử.
