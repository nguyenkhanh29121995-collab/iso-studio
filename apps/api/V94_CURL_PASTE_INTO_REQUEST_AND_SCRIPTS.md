# V94 — Dán cURL vào request và vào script

## 1. Dán cURL vào ô URL → điền vào CHÍNH request đang mở
- Trước đây (V69) dán cURL vào URL bar mở một tab nháp mới, request đang mở không đổi.
- Giờ `applyCurlToTab` ghi đè method, URL, params, headers, auth, body của tab hiện tại, **giữ nguyên**
  Pre-request / Post-response script, tên (request đã lưu), settings, docs.
- Tab chỉ chuyển sang dirty, chưa ghi DB cho tới Ctrl+S. **Ctrl+Z trong ô URL** ngay sau khi dán
  khôi phục request y như trước. Sửa URL bằng tay thì Ctrl+Z trở lại undo text bình thường.
- Toast cho biết đã nhận gì và script nào được giữ.
- Tab đặc biệt (Runner, Flow…) vẫn dùng hành vi cũ: mở tab mới.

## 2. Dán cURL vào Pre-request / Post-response → `pm.sendRequest`
- Dán cURL vào `#preScript` / `#testScript` sẽ chèn lệnh `pm.sendRequest({...}, (err, res) => {...})`
  chạy được, thay vì chữ shell gây lỗi cú pháp. Ctrl+Z trả lại dán thường.
- Giữ **tất cả** header (kể cả Cookie), `-u` → `Authorization: Basic`, body JSON thành
  `JSON.stringify({...})` dễ sửa, `-d a=1&b=2` → `urlencoded`, `-F` → `formdata`.

## 3. `pm.sendRequest` thật sự chạy được với cú pháp Postman
`pmRequestSpec` dùng chung cho worker sandbox (`script-sandbox.js`) và fallback trên main thread:
- `header` dạng mảng `[{key,value,disabled}]`, chuỗi `"K: V\n…"` hoặc object → object header backend cần
  (trước đây mảng bị gửi thẳng lên `/api/send` → lỗi server).
- `body.mode`: `raw` (+ `options.raw.language` → Content-Type), `urlencoded`, `formdata`, `graphql`.
  Trước đây urlencoded/formdata bị gửi dưới dạng chuỗi JSON.
- `{{biến}}` được resolve theo `pm.variables` của script rồi tới environment đang chọn.
- Sửa bug cũ: fallback `pmSendRequestSync` gọi `resolveValue` không tồn tại ở scope global.

## 4. Parser cURL
- Hỗ trợ "Copy as cURL (cmd)" của Chrome/Edge (escape `^"`, `^&`, `^%`), `curl.exe`, `--json`,
  `-G/--get`, `-I/--head`.
- **Cookie** trong lệnh cURL giờ được giữ thành header thật (trước đây bị gộp vào auto-header và mất
  giá trị — request cần session sẽ fail).

## File
`frontend/src/runtime/workspaceRuntime.js`, `frontend/public/script-sandbox.js`, `frontend/public/ui-polish.js`,
cache key `script-sandbox.js?v=v94`, `ui-polish.js?v=v94`. Cần `npm run build`.
`postman-clone.html` (classic) chưa được port tính năng này.

Đã test bằng Node: cURL bash nhiều dòng (JSON + Cookie), cmd `^"`, `-u` + urlencoded, `-F` file,
`curl.exe --json`, và round-trip script sinh ra → `pmRequestSpec` → payload `/api/send`.
