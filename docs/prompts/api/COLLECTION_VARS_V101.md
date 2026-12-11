# V101 — Nhóm A

## 1. Collection variables & globals trong script giống Postman

Trước:
- `pm.collectionVariables.set(...)` chỉ sống trong đúng lần Send đó, không lưu vào Collection › Variables,
  request sau không thấy.
- `pm.collectionVariables.get(...)` đọc nhầm environment; `pm.globals` chỉ là một bí danh của `pm.variables`.
- `pm.variables.get("x")` trong sandbox không thấy biến của environment / collection.
- Collection Runner không cho script đọc collection variables và không giữ lại giá trị script đặt.

Giờ:
- `pm.collectionVariables.set/unset/clear` → **lưu vào collection** của request (Collection › Variables),
  dùng ngay cho `{{name}}` trong lần Send đó và mọi request sau của collection. Chỉ biến được đặt thay đổi;
  các biến khác giữ nguyên (kể cả cờ secret / enabled).
- `pm.globals.set/unset` → lưu vào Globals.
- `pm.collectionVariables.get` đọc collection; `pm.environment.get` đọc environment;
  `pm.variables.get` đi qua thứ tự Postman: local › environment › collection › global.
- Thêm `has`, `unset`, `clear`, `toObject` cho mọi scope; `unset` của `pm.environment` xoá biến khỏi environment.
- Request chưa lưu vào collection: giá trị chỉ dùng cho lần Send đó (như trước).
- Thứ tự ưu tiên khi resolve `{{name}}` như Postman: environment thắng collection — nếu environment cũng có
  biến cùng tên thì `{{name}}` lấy giá trị environment.
- Collection Runner: script đọc được collection variables; "Keep variable values" (mặc định bật) lưu lại
  thay đổi collection variables và globals khi run kết thúc.

Code: `frontend/public/script-sandbox.js` (scopes, `layer`, `mapScope`), `frontend/public/collection-tab.js`
(`scopes`, `applyScriptVars`), `frontend/src/runtime/workspaceRuntime.js` (`scriptScopes`, `keepScriptVars`,
`envOnlyMap`, fallback `fallbackKeep`), `frontend/public/runner-advanced.js`, `app/_legacy.py`
(`patch_variables`, runner `collectionInitial/globalVars`), route `POST /api/variables/patch`.
Test: `tests/check_collection_vars_scripts.py`.

## 2. Cảnh báo khi bản giao diện cũ hơn mã nguồn

Trước: chỉ so file trong `frontend/public` và chỉ in một dòng log — sửa trong `frontend/src` (runtime, nơi phần
lớn bản sửa nằm) mà chưa build lại thì không ai biết.

Giờ:
- Lúc build, `aew-build.json` ghi thêm `sourceHash` (băm `frontend/src` + `index.html`, bỏ qua test, chuẩn hoá CRLF).
- `py app.py` so lại; nếu khác → khung cảnh báo nổi bật ở console và **banner ở góc dưới phải của app**
  (server chèn vào index.html, nên bản build cũ cũng hiện) với lệnh cần chạy và chi tiết file nào khác.
- Tắt banner: `AEW_STALE_BANNER=0` (trình chạy test tự tắt).
Test: `tests/check_stale_build_warning.py` (gồm so khớp hash Python ↔ plugin build).

## 3. Các lỗi còn mở từ báo cáo build trước
Cần `build-result.zip` mới (sau khi build bản này) để xử lý: editor Engineering Center theo theme (Monaco thật),
nút radio lệch, Retry v40, thời gian chạy collection trên Windows.
