# V100 — Header `Cookie` tự động: lấy từ cookie jar, không tự bịa

## Triệu chứng
Gọi lại cùng một API sau khi đổi body (ví dụ bỏ `partnerCode`) nhưng vẫn nhận kết quả cũ. Server có trạng thái
(session, cookie định tuyến của OpenShift/HAProxy, cache theo session/pod) luôn thấy một "phiên" giống nhau.

## Nguyên nhân
Header ẩn `Cookie` (danh sách *auto headers*, giống Postman) bị frontend **tự sinh**:
1. lấy `document.cookie` của chính trang AEW (cookie localhost bị gửi sang API bên ngoài), hoặc
2. một chuỗi giả cố định `sessionid=<uuid>; client=api-client` lưu vĩnh viễn trong localStorage — **mọi API,
   mọi tab, mọi lần gửi** đều nhận cùng giá trị này.

Server chỉ gắn cookie jar thật khi request **chưa có** header `Cookie`. Vì header giả luôn có, cookie thật mà
server trả về (`Set-Cookie`: session, sticky route…) **không bao giờ được gửi lại**.

## Sửa
- `frontend/src/runtime/workspaceRuntime.js`: `autoValue('Cookie')` trả về rỗng; khi gửi, header `Cookie` tự
  động được bỏ qua để server điền từ cookie jar của đúng domain (Postman). Bảng auto headers hiển thị
  "cookies stored for this domain, added when sent". Xoá khoá localStorage `api-client-cookie` cũ.
- `frontend-dist` (bản đang chạy bằng `py app.py`): vá tương tự trong bundle; **đổi tên `*-v86.js` → `*-v100.js`**
  vì `/assets/*` được cache `immutable` 1 năm — giữ tên cũ thì trình duyệt tiếp tục chạy bundle lỗi.
  `app-fixes.js` (cache key `?v=v100`) xoá khoá localStorage cũ.
- `app/_legacy.py`: `_strip_fake_client_cookie()` bỏ header cookie giả nếu vẫn được gửi lên (trình duyệt còn bundle
  cũ, request/flow cũ). Cookie người dùng tự gõ giữ nguyên.

## Hành vi sau khi sửa
- Lần gửi đầu: không có `Cookie` (trừ khi bạn tự thêm header).
- Lần sau: gửi lại đúng cookie server đã `Set-Cookie` cho domain đó.
- Muốn mỗi lần gọi như một client mới (không cookie): request → **Settings → Disable cookie jar**.
- Cookie bạn tự gõ trong tab Headers thay thế cookie jar.

## Test
`tests/check_v100_no_fake_cookie.py` — tĩnh (source + mọi bundle), unit server, và trình duyệt thật (lần 1 không
cookie, lần 2–3 gửi lại `Set-Cookie`, khoá localStorage cũ bị xoá): **7/7 PASS**.
Hồi quy: `check_server` 8/8, `check_v40_error_boundary` 10/10, `check_request_workspace_pro`, `check_app_fixes`,
`check_eng_api_smoke`, `check_history_pro_api`, `check_runner_advanced`: PASS.
