# V95 — Nền móng, test/CI, hiệu năng

## BẮT BUỘC sau khi giải nén
```
cd frontend
npm ci
npm run build          # tạo frontend-dist mới + aew-build.json + monaco/
npm run test:unit      # 11 unit test (không cần npm ci)
cd ..
python tools/run_checks.py
```
`frontend-dist` trong zip vẫn là bản v70 vá tay. Trước khi build, 3 check fail **đúng như thiết kế**:
`check_v95_build_pipeline` (dist cũ), `check_server` và `check_v37_build_integrity` (entry `index-v70.js?v=…`
vá tay). Server cũng in cảnh báo "frontend-dist is out of date" khi khởi động.

## 1. Nền móng
**Pipeline build** — `frontend/build/aewPublicAssets.mjs` (Vite plugin):
- Script helper trong `index.html` tự nhận `?v=<sha256 10 ký tự của nội dung>`, cả dev lẫn build.
  `frontend/index.html` không còn `?v=` viết tay — đừng thêm lại.
- `index.html` trỏ tới file không có trong `public/` → build **fail** (trước đây 404 lúc chạy).
- Ghi `frontend-dist/aew-build.json` (file → hash). Server so với `frontend/public` khi khởi động và cảnh báo nếu lệch.
- Copy Monaco (`node_modules/monaco-editor/min/vs`) vào `frontend-dist/monaco/vs` nếu package có bản AMD;
  `src/studio/monacoLoader.ts` khi đó dùng bản local → Code laboratory / Engineering Center chạy offline.

**Server** (`app/_legacy.py`): `is_frontend_root_asset()` phục vụ mọi file 1 cấp trong `frontend-dist`
(đuôi UI) + `/monaco/*`, thay danh sách viết tay. Kiểm tra realpath vẫn chặn traversal.

**Một nguồn sự thật cho runtime**: `npm run extract` từng ghi đè `workspaceRuntime.js` từ `postman-clone.html`
(đã lệch 860 dòng → xoá fix V89–V94). Giờ mặc định chỉ báo độ lệch; ghi đè cần
`--overwrite-runtime --i-know-this-reverts-runtime-only-fixes`. `/classic` coi như đóng băng.

**Tách module thuần** khỏi runtime 17k dòng: `src/runtime/lib/httpCommand.js`, `src/runtime/lib/pmRequest.js`.
Thêm import **"Copy as fetch"** và **PowerShell `Invoke-WebRequest`/`Invoke-RestMethod`** (kèm UserAgent + cookie
của `$session`) — dùng được ở ô URL, hộp Import và ô script.

**Hợp đồng màu token `--syn-*`** (ident prop fn pm kw str num lit comment op punc assert chain not title,
`--syn-tint`, `--syn-not-bg`): 76 rule token ở lớp tối Chibi/Orbit đọc biến có fallback; Chibi Studio chỉ
khai báo biến. Theme mới chỉ cần khai báo biến.

**Vì sao không dùng `@layer`**: trong cascade layer, `!important` đảo thứ tự — base CSS (dày `!important`)
sẽ thắng theme. Hợp đồng biến + test tương phản đạt cùng mục tiêu, an toàn hơn.

## 2. Test / CI
- `tests/js/*.test.mjs` — 11 unit test (`node --test`), chạy được cả Windows không cần cài gì.
- `tests/check_v95_theme_contrast.py` — 792 token × 18 theme: tương phản WCAG ≥ 3:1 (comment ≥ 2.2),
  không text-shadow, textarea overlay không tự vẽ chữ/không che highlight, ô Code lab một viền. **Bắt được và
  đã sửa 2 bug thật**: viền kép Code lab trong Orbit; Mock body mất highlight (Orbit) / mất hẳn chữ (Chibi —
  do V93 gây ra). Thử xoá fix V93b → test báo 39 lỗi.
- `tests/check_v95_script_sandbox.py` — chạy worker sandbox thật trong Chromium, chặn `/api/send`.
- `tests/check_v95_build_pipeline.py` — cache key, server, extract guard, không sync XHR, **độ tươi của dist**.
- `.github/workflows/ci.yml` — Ubuntu: unit → npm ci → tsc → vitest → build → toàn bộ check (có Playwright),
  upload `frontend-dist`. Windows: unit → build → check nhanh.
- Check cũ v37/v43/v44/v89/workspace-settings được cập nhật theo cơ chế hash mới / build thật.

## 3. Hiệu năng / hành vi script
- Bỏ `$.ajax({async:false})`: `pm.sendRequest` ở đường fallback là async (callback + Promise); runner chờ hết
  request (kể cả request sinh từ callback) trước khi đọc biến / kết quả test. UI không còn đơ tới 30 s.
- Worker sandbox: `{{biến}}` trong `pm.sendRequest` thấy ngay giá trị `pm.environment.set` / `pm.variables.set`
  gọi trước đó trong cùng script (trước đây chỉ áp dụng sau khi script kết thúc).

## 4. Tính năng
- **Revert to Saved**: menu chuột phải trên tab (khi request đã lưu và đang sửa) hoặc **Ctrl+Alt+Z** — hoàn tác
  mọi loại sửa đổi, không riêng dán cURL. Bỏ qua AltGr+Z.

## Chưa làm (có lý do)
- File trong `formdata` của `pm.sendRequest` (`src` là đường dẫn đĩa): backend đọc file theo đường dẫn do script
  cung cấp là rủi ro với collection import từ nguồn lạ; cần thiết kế thư mục làm việc được phép như Postman.
- Tách `_legacy.py` (~11k dòng): nên làm từng module sau khi CI xanh.
- Bỏ hẳn `/classic`: cần bạn quyết định; 341 dòng chỉ có ở bản classic chưa được rà.
