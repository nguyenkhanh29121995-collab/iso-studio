# V102 — Nhóm B: dọn nền móng

Mục tiêu: một tính năng chỉ còn MỘT chỗ cài đặt, để một bản sửa áp dụng ở mọi nơi (loại lỗi của v98–v99b).

## B4. Một bản `pm` duy nhất
- Trước: script chạy bằng 3 bản `pm` khác nhau (Worker sandbox, hai bản dự phòng tự viết trong runtime).
  Mỗi tính năng mới (`replaceIn`, `collectionVariables`…) phải thêm 3 lần, thường sót.
- Giờ: chỉ `frontend/public/script-sandbox.js`. Khi trình duyệt không tạo được Worker (không có Worker, hoặc CSP
  chặn blob: worker) thì CHÍNH mã nguồn Worker đó chạy trong trang, qua cùng các thông điệp
  (`window.__AEW_FORCE_INLINE_SANDBOX__=true` để thử). Hai bản `pm` trong runtime và ~110 dòng hàm phụ đi kèm
  đã bị xoá. Nếu sandbox không tải được: báo rõ "the script sandbox did not load… Ctrl+F5".
- Sửa kèm: `pm.request.headers.add({key, value})` (cú pháp Postman) trước đây tạo ra hai header tên "key" và "value".
- Test: `check_pm_parity.py` — cùng một script dùng gần hết API `pm` cho kết quả GIỐNG HỆT ở Worker và trong trang;
  bề mặt API giống nhau; runtime không còn `new Function('pm'…)`.

## B5. Một hàm thay `{{biến}}`
- Trước: ≥6 bản (runtime `resolve`, sandbox `replaceIn`, collection-tab `fill`, `AEWShared.fillVars`,
  flow logpoint, server `substitute`) với quy tắc khác nhau: server không hỗ trợ biến lồng nhau, dynamic-vars cho
  `$biến` thắng biến người dùng, runtime coi `{{constructor}}` là biến đã định nghĩa…
- Giờ: `AEWDynamicVars.substitute(text, vars)` (dynamic-vars.js; chạy cả trong Worker) cho mọi chỗ ở trình duyệt;
  `app/_legacy.py substitute()` theo đúng quy tắc đó:
  biến tự định nghĩa › biến động `{{$…}}` › giữ nguyên; giá trị chứa `{{khác}}` được thay tiếp tối đa 8 tầng;
  `null` → rỗng; chỉ tính thuộc tính riêng của object.
- Test: `check_substitute_rules.py` + `tests/fixtures/substitute_cases.json` (19 ca) — trình duyệt == Worker == server.

## B6. Gợi ý / tô màu biến thống nhất
(Một editor dùng chung hoàn toàn cho Body/Script/Flow là việc lớn hơn nhiều; lần này thống nhất phần người dùng
thấy hằng ngày.)
- Gợi ý `{{` có ở: trình soạn request của Flow (URL, params, headers, body), Collection › Authorization, và mọi ô
  có `data-var-suggest` — ngoài URL/params/headers/body/script như trước.
- Danh sách liệt kê cả biến collection (gắn nhãn "collection"), không chỉ environment; trong Flow dùng environment
  riêng của block.
- Danh sách nổi trên Flow toàn màn hình (trước bị che).
- Body của Flow dùng cùng bộ tô màu với Body chính; lớp tô màu hiện ĐÚNG văn bản đang gõ (trước tự định dạng lại
  JSON nên màu lệch khỏi chữ và con trỏ).
- Test: `check_var_suggest_everywhere.py`.

## B7. Một MutationObserver cho cả trang
- Trước: 15 helper mỗi cái tự theo dõi toàn bộ DOM — mỗi thay đổi bị xử lý 15 lần; vài cái quét lại toàn trang
  sau MỖI thay đổi.
- Giờ: `window.AEWDom` (aew-shared.js) — một observer, lọc bản ghi theo từng nơi đăng ký (`scope:'body'`,
  thuộc tính chỉ khi xin), giữ nguyên thời điểm gọi; ba helper nặng chuyển sang chạy tối đa một lần mỗi khung hình.
  Nếu aew-shared.js chưa tải, mỗi helper tự quay về observer riêng như cũ.
- Test: `check_dom_hub.py` (lọc, gom theo khung hình, đếm observer thật trên trang, và kiểm mã nguồn không còn
  observer toàn trang nào đi vòng qua hub).

## B8. Theme
- 3 theme có ~710 quy tắc `!important` đổi bố cục; viết lại toàn bộ sẽ đổi diện mạo người dùng chọn.
  Lần này xử lý gốc của lỗi hay gặp nhất và đặt chốt chặn:
  - Quy tắc chung kiểu "mọi input trong modal/overlay" của Orbit, Chibi, Apple giờ bỏ qua phần tử có
    `data-aew-plain` → thành phần tự vẽ ô nhập (vd. ô tìm kiếm của hộp thoại Save) không còn phải "đấu" độ ưu tiên.
  - `check_theme_geometry.py`: trên 8 theme, thanh URL (method / URL / Send) cùng đường giữa, method và URL cùng
    chiều cao, tab request trên một hàng, ô `data-aew-plain` không bị theme vẽ khung; và "ratchet": số quy tắc
    `!important` đổi bố cục và số selector `:not(#…)` trong file theme chỉ được giảm
    (`tests/theme_layout_baseline.json`; `--write-baseline` sau khi giảm).

## Sửa test cũ
- `check_eng_list_paging`: dùng ngày cố định 30/09/2026 nên tự hỏng sau 30 ngày — giờ dùng ngày hiện tại.
- `check_v45_header_api`, `check_no_ui_stall`, `check_v89…`: theo cấu trúc mới (một `pm`, khoá cache mới).
