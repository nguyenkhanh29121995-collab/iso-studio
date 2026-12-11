# V93 — Script editor: chữ bị "đổ bóng"

## Nguyên nhân gốc
Editor Pre-request / Post-response / AI Tests là 2 lớp chồng nhau: `<pre class="hl">` (tô màu)
nằm dưới, `<textarea>` trong suốt nằm trên (chỉ để caret + selection).

Ở theme Chibi, lớp Studio có rule toàn cục
`*:not(.logo b){-webkit-text-fill-color:currentColor!important}` — specificity (2,2,2) cao hơn rule
giữ textarea trong suốt (2,1,1). Thêm rule `#reqPanel .editor textarea{color:#1b2230}` → chữ thật của
textarea hiện ra đè lên bản tô màu, lệch 1px (textarea `border:0`, `.hl` border 1px) → trông như
mỗi ký tự có một lớp bóng đậm.

## Thay đổi (`frontend/public/theme-chibi.js`, `theme-orbit.js`)
- Studio: ép textarea overlay (`#preScript`, `#testScript`, `.editor textarea.raw`, `#aewGeneratedTests`)
  `color` + `-webkit-text-fill-color: transparent`, placeholder giữ màu riêng.
- `text-shadow:none` cho `.hl` và mọi token con (cả Chibi dark và Orbit).
- Căn 2 lớp trùng pixel: `border:0` cho cả `.hl` và textarea trong script editor.
- Cache key: `theme-chibi.js?v=v93`, `theme-orbit.js?v=v93`.

Cần `npm run build` lại để `frontend-dist` nhận `theme-chibi.js` (bản dist trong archive vẫn là build cũ).

## V93b — Chữ script quá nhạt sau khi bỏ bóng
Sau khi bỏ lớp chữ textarea đè lên, lộ ra lỗi thật bên dưới: Studio (nền sáng) vẫn dùng bảng màu
token của Chibi tối.
- Lớp tối hard-code `.s-identifier #e6edf7`, `.s-property #79b8ff`, `.s-function #56d4dd`,
  `.s-operator #d5deeb`; Studio chỉ override keyword/string/number/comment → code thường gần như trắng trên trắng.
- Biến `--j-*` / `--code-*` ở root Studio là màu pastel dành cho khối code tối → mọi nơi nền trắng dùng
  các biến này (body/mock editor, AI Tests dock + modal, headers kv, JSON diff, timing, flow run logs, code panel) đều nhạt.

Sửa (`theme-chibi.js`, lớp `${S}`):
- Root: bảng màu tối-trên-nền-sáng cho `--j-*`, `--code-*`; bảng pastel chỉ còn trong các khối thực sự tối
  (`#resPanel .code/pre/.out`, `.res-body`, `#resPanel>.res-tree`).
- Màu rõ ràng cho mọi token script `.s-*`, JSON `.j-*` trong `.editor .hl`, và `tk-*` của AI Tests.
- Đã kiểm tra computed style bằng Chromium: token đậm, textarea trong suốt, khối response tối giữ màu pastel.
- Cache key: `theme-chibi.js?v=v93b`.

## V93c — Code laboratory: dropdown lệch, border không đều, ô không đều
- **Viền kép / lệch:** Studio áp style field chung cho `.cselect-btn` (border 1.5px, radius 14, focus ring,
  specificity cấp ID do `:is(... #resSearch)`), nên nút bên trong `.code-language` thành ô thứ hai. Thêm
  `min-height:36px` của lớp tối làm nút cao hơn wrapper 34px, `overflow:hidden` cắt mất cạnh phải/dưới.
  Sửa: `.code-language` là ô duy nhất (36px, border 1.5px, radius 12, focus/open ring), nút bên trong
  không border; icon button cũng 36px, cùng border/radius. Orbit + base CSS cũng bỏ min-height gây tràn.
- **Menu lệch:** `openCSelectMenu` neo menu theo nút bên trong (bỏ qua icon). Giờ picker nằm trong
  `.code-language` neo theo cả ô: mép trái và min-width khớp với field
  (`workspaceRuntime.js`, `postman-clone.html`).
- **Monaco chữ nhạt + khung đen dòng 1:** Chibi không nằm trong danh sách theme sáng nên Monaco dùng `vs-dark`
  trên nền trắng (CSS ép `background:var(--input)`). Thêm `frontend/src/studio/editorTheme.ts`
  (`useMonacoTheme`): theme sáng đã biết + tự nhận nền sáng theo độ sáng của `--input`; dùng cho
  Code laboratory và Engineering Center.
- Cache key: `?v=v93c`. Cần `npm run build`.
