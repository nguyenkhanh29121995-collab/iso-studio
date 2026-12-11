# V28 — Sửa lỗi toàn app: hai runtime chạy song song, F5 mất trạng thái, autofill, vạch kép, active tab, Workflow toolbar

## 1. Hai bản app chạy cùng lúc (nguyên nhân gốc của nhiều lỗi)
Các chunk tải khi cần (`WorkflowStudio-…`, `EngineeringCenter-…`, `MetricsStudio-…`, `index-BD3M2ndz-…`,
`index-DJbHTR0B-…`, `shield-check-…`) đều có `import … from "./index-v70.js"`, tức **bản core cũ**. Vì vậy khi mở
Flows / Workflow Studio, Engineering Center hay Metrics, trình duyệt tải và chạy thêm một bản runtime cũ cạnh
`index-v71.js`. Hệ quả:
- hai bản React và hai bộ handler jQuery cùng tồn tại → một số click bị xử lý hai lần (tab không giữ được trạng
  thái active), Workflow Studio hiển thị sai;
- `window.__AEW` bị bản cũ ghi đè, mất các API mới (`newSpecialTab`, `syncEditor`, …).

**Sửa:**
- Các chunk giờ import `./index-v71.js`. Danh sách export của hai bản giống hệt nhau nên không ảnh hưởng gì khác.
- Các chunk được đổi tên `*-v70.js` → `*-v71.js`, và mọi tham chiếu trong `index-v71.js` được cập nhật. Thư mục
  `/assets/` được cache "immutable" một năm, nên đổi tên là cách duy nhất để trình duyệt không dùng lại chunk cũ.

**Test:** mở Flows thì không có request nào tới `index-v70.js`, và `__AEW` vẫn có `newSpecialTab` / `payload`.

## 2. F5 không giữ trạng thái workspace
**Nguyên nhân:** `aew-performance-v7.js` (cơ chế lưu nhanh giao diện) gửi bản tab **rút gọn** (id, kind, trạng thái
hiển thị) và server ghi đè bản đầy đủ. Vì vậy:
- tab collection, flow, runner, run results mất `collectionId` / `flowId` / `runId` → sau F5 hiện "This collection
  is no longer in the workspace";
- tab request mới chưa lưu mất nội dung request.

**Sửa:**
- **Client:** bản rút gọn mang theo định danh của tab đặc biệt, và mang `req` của tab chưa lưu.
- **Server:** `_merge_fast_ui()` gộp từng tab theo id thay vì ghi đè. Với tab của request đã lưu, bỏ bản `req`
  cũ để dùng nội dung mới nhất của request.
- **Lưu lần cuối khi F5 hoặc đóng app:** gửi workspace bằng `fetch keepalive` khi kích thước ≤ 60 KB. Hàm
  `__AEW.payload()` được mở ra cho việc này (source và dist).
- **Tab collection:** nhớ mục đang xem, chế độ xem Runs, script đang mở, bộ lọc… theo từng collection
  (localStorage). Có thêm bản đồ tab → collection để khôi phục tab do bản cũ lưu thiếu.

**Test:** F5 sau 50ms, 300ms và 1,5 giây đều giữ chỉnh sửa URL, tab collection đúng collection và đúng mục
Variables.

## 3. Ô search sidebar tự điền "admin"
**Nguyên nhân:** khi trang có ô password (ví dụ chọn Basic Auth / Bearer ở tab collection), trình quản lý mật khẩu
của Chrome điền tên đăng nhập đã lưu vào ô chữ gần nhất, tức `#collectionSearch`.

**Sửa (`app-fixes.js`):**
- Mọi `input[type=password]` được đặt `autocomplete="new-password"`, kèm cờ bỏ qua cho LastPass / 1Password.
- Các ô Search / Filter được đặt `autocomplete="off"` và tên riêng.
- Nếu trình duyệt vẫn tự điền vào một ô không phải ô đăng nhập (bắt qua `:-webkit-autofill`), giá trị đó bị xoá.

## 4. Hai vạch giữa request và response
Thanh kéo (`.splitter`) đã vẽ vạch 1px, và `.pane-res` vẽ thêm `border-top` ngay dưới. Đã bỏ border của
`.pane-res`; đo trên ảnh chụp chỉ còn đúng một vạch.

## 5. Trạng thái active
Đã rà các nhóm tab: request, response, rail trái và phải, tab collection, Runner. Lỗi cụ thể tìm được: nút
**Console** ở rail phải không sáng khi ngăn console đang mở. Giờ nút có class `aew-foot-on` và `aria-pressed`. Các
trường hợp active "lúc có lúc không" khác nhiều khả năng do lỗi số 1.

## 6. Thanh công cụ Workflow
Các nút là ký tự rộng cố định 32px nên chồng lên nhau ("+ Block❓", "↔/").
- Undo, Redo, Zoom −/+, Fit, History: thay bằng icon SVG.
- "Block", "If / else", "Note": nút có icon kèm chữ, rộng theo nội dung.
- Nút Run có icon ▶ thật.

**Test:** không có nút nào đè lên nhau.

## 7. Lỗi phát hiện thêm
Nút **?** (Help) biến mất sau khi chuyển sang Flows, vì thanh trên cùng được vẽ lại. Giờ nút được gắn lại mỗi lần
thanh trên cùng đổi.

## Build (`tsc: command not found`)
`typescript` nằm trong devDependencies. Cần cài trước khi build:
```
cd frontend
npm install        # hoặc npm ci
npm run build
```

## Kiểm thử
`tests/check_app_fixes.py` (mới) kiểm tra:
- chỉ còn một vạch phân cách;
- ô password có `autocomplete="new-password"` và ô search trống;
- tab collection nhớ mục Authorization sau F5;
- nút Console sáng / tắt theo ngăn console;
- trên Flows: nút Help còn, không tải `index-v70.js`, `__AEW` đầy đủ, thanh công cụ có icon và không chồng
  nhau;
- F5 nhanh giữ đủ tab.

Toàn bộ test khác vẫn pass. Ba test `check_v37_build_integrity`, `check_v95_build_pipeline` và
`check_v91_response_pretty_reload` đã fail giống hệt trên bản v15 gốc. Lý do: dist không có `aew-build.json` và
môi trường test không chạy được `npm ci`.

# V47 — Nút "+" và "⌄" trên thanh tab chưa có hiệu ứng hover
- Hai nút "+" (request mới) và "⌄" (danh sách tab đang mở) cạnh thanh tab trước đây chỉ đổi nền rất nhẹ (vd.
  `#212121` → `#2d2d2d`), gần như không thấy, và một số theme không đổi gì.
- **Giờ, trên mọi theme:**
  - **Rê chuột:** nền tối hoặc sáng lên khoảng 14% theo màu chữ của theme, có viền mờ, chữ sáng hơn; riêng nút "+"
    chuyển sang màu accent.
  - **Khi bấm:** nút thu nhỏ nhẹ.
  - **Khi dùng bàn phím:** có viền focus.
  - Danh sách tab đang mở thì nút "⌄" giữ trạng thái sáng.
- **Kiểm thử (`tests/check_tab_buttons_hover.py`, mới):** trên 11 theme, so ảnh chụp mỗi nút trước và khi rê
  chuột; vùng nút phải thay đổi rõ.
