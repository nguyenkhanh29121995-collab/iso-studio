# Engineering Center — contract workflow hoàn chỉnh (Discovery → Collection → Test → Kiểm tra)

Cần `cd frontend && npm run build` (file TSX mới). Bản này đã gồm sửa lỗi TS2322 ở `MonacoSnippet.tsx`.

## 1. "Generate contract tests" cho collection (menu chuột phải collection)
- Viết script contract (Status 2xx + Body matches contract) vào Post-response của mọi request sinh từ Source
  discovery — kể cả collection quét **trước** khi có tính năng này.
- An toàn với bản sửa tay: chỉ ghi khi script đang trống hoặc **y hệt** bản sinh lần trước
  (`metadata.discoveryGeneratedTests`); script bạn đã sửa được giữ và được đếm. Tab đang mở chưa sửa sẽ
  nhận script mới; tab đang có thay đổi chưa lưu không bị động tới.
- Backend: `POST /api/engineering/contracts/tests` (`contract_tests.scripts_for`). Quét mới giờ lưu sẵn
  `discoveryGeneratedTests` và `discoveryPath` trong metadata.

## 2. Contracts → "Contracts from your collections" (`engineering/CollectionContracts.tsx`)
- Liệt kê mọi request có contract từ source, lọc theo tên/collection/DTO.
- Kiểm tra **response mới nhất** của request (tab đang mở) hoặc **body dán vào**; báo từng lỗi theo đường dẫn,
  field lạ (chưa khai báo trong DTO) hiện riêng, không tính là lỗi.
- Nút "Generate tests · <collection>" cho từng collection có request từ discovery.
- Phần so sánh hai phiên bản schema/OpenAPI cũ vẫn giữ bên dưới.

## 3. Visual assertion builder → "Add to active request"
Code sinh ra được nối vào Post-response của request đang mở (tab chuyển sang chưa lưu; Ctrl+S để giữ).

## Test
- `tests/js/contractTools.test.mjs` (3): quy tắc ghi/giữ khi regenerate, tab sạch/bẩn, kiểm tra response mới
  nhất / body dán, nối vào tests. Tổng unit test 25/25.
- Backend `scripts_for` kiểm tra thủ công; check cũ: contract 8/8, protocol HTTP 7/7, tương phản theme 0 lỗi.

## Chưa làm
- gRPC gọi thật: cần `grpcio` + reflection; môi trường của mình không có gói này để kiểm tra.
- WebSocket/SSE thành tab trong collection; file trong `formdata` của `pm.sendRequest`.
